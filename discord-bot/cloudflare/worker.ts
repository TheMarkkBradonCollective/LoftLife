import { DurableObject } from "cloudflare:workers";

const PORT = 8788;
const INACTIVITY_TIMEOUT_MS = 6 * 60 * 60 * 1000;

interface ContainerPortFetcher {
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response>;
}
interface GatewayContainer {
  readonly running: boolean;
  readonly images: { readonly base: string };
  start(options: {
    image: string;
    instance?: string;
    enableInternet?: boolean;
    env?: Record<string, string>;
  }): void;
  setInactivityTimeout(durationMs: number): Promise<void>;
  getTcpPort(port: number): ContainerPortFetcher;
  monitor(): Promise<void>;
}
interface DurableObjectState {
  container?: GatewayContainer;
  blockConcurrencyWhile<T>(callback: () => Promise<T>): Promise<T>;
  waitUntil(promise: Promise<unknown>): void;
}
interface DurableObjectId {}
interface DurableObjectStub {
  fetch(request: Request): Promise<Response>;
}
interface DurableObjectNamespace<T> {
  idFromName(name: string): DurableObjectId;
  get(id: DurableObjectId): DurableObjectStub;
}
interface Env {
  DISCORD_GATEWAY: DurableObjectNamespace<DiscordGatewayContainer>;
  DISCORD_BOT_TOKEN: string;
  CONTROL_SECRET: string;
  GUILD_ID: string;
  LOFTLIFE_API_URL?: string;
  LOFTLIFE_API_SECRET?: string;
  MEMBER_ROLE_NAME?: string;
  LINK_SYNC_STAFF_ROLES?: string;
  LINK_SYNC_FOUNDER_ROLE?: string;
}

export class DiscordGatewayContainer extends DurableObject<Env> {
  private starting?: Promise<void>;
  private monitoring?: Promise<void>;
  private readonly state: DurableObjectState;
  private readonly bindings: Env;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.state = ctx;
    this.bindings = env;
    if (ctx.container?.running) {
      void ctx.blockConcurrencyWhile(() =>
        ctx.container!.setInactivityTimeout(INACTIVITY_TIMEOUT_MS)
      );
      this.observeExit();
    }
  }

  async fetch(request: Request): Promise<Response> {
    this.starting ??= this.startAndWaitForPort().finally(() => {
      this.starting = undefined;
    });
    await this.starting;
    const url = new URL(request.url);
    url.protocol = "http:";
    url.host = "container";
    const forwarded = new Request(url, request);
    forwarded.headers.delete("host");
    return this.state.container!.getTcpPort(PORT).fetch(forwarded);
  }

  private async startAndWaitForPort(): Promise<void> {
    const container = this.state.container;
    if (!container) throw new Error("No container is configured for this Durable Object");
    if (!container.running) {
      container.start({
        image: container.images.base,
        instance: "basic",
        enableInternet: true,
        env: {
          DISCORD_BOT_TOKEN: this.bindings.DISCORD_BOT_TOKEN,
          CONTROL_SECRET: this.bindings.CONTROL_SECRET,
          GUILD_ID: this.bindings.GUILD_ID,
          // Account linking is optional; the gateway reports it as disabled
          // when these are absent instead of guessing at a platform URL.
          LOFTLIFE_API_URL: this.bindings.LOFTLIFE_API_URL ?? '',
          LOFTLIFE_API_SECRET: this.bindings.LOFTLIFE_API_SECRET ?? '',
          MEMBER_ROLE_NAME: this.bindings.MEMBER_ROLE_NAME ?? 'LoftLife Member',
          LINK_SYNC_STAFF_ROLES: this.bindings.LINK_SYNC_STAFF_ROLES ?? 'true',
          LINK_SYNC_FOUNDER_ROLE: this.bindings.LINK_SYNC_FOUNDER_ROLE ?? 'false',
          PORT: String(PORT)
        }
      });
    }
    this.observeExit();
    await container.setInactivityTimeout(INACTIVITY_TIMEOUT_MS);
    const port = container.getTcpPort(PORT);
    // Cold containers can take tens of seconds to boot Node and connect to
    // Discord; allow up to 50s before reporting a failure.
    for (let attempt = 0; attempt < 250; attempt++) {
      try {
        const response = await port.fetch("http://container/health", {
          signal: AbortSignal.timeout(1000)
        });
        await response.body?.cancel();
        if (response.ok) return;
      } catch {
        // The process may still be starting.
      }
      await new Promise<void>(resolve => setTimeout(resolve, 200));
    }
    throw new Error("Discord Gateway container did not become ready on port 8788");
  }

  private observeExit(): void {
    if (this.monitoring) return;
    this.monitoring = this.state.container!.monitor()
      .then(() => console.log("Discord Gateway container exited"))
      .catch((error: unknown) => console.error("Discord Gateway container failed:", error))
      .finally(() => {
        this.monitoring = undefined;
      });
    this.state.waitUntil(this.monitoring);
  }
}

function gateway(env: Env): DurableObjectStub {
  const id = env.DISCORD_GATEWAY.idFromName("loftlife-discord-gateway");
  return env.DISCORD_GATEWAY.get(id);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname !== "/health" && !url.pathname.startsWith("/control/")) {
      return new Response("Not found", { status: 404 });
    }
    if (url.pathname.startsWith("/control/") && request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }
    return gateway(env).fetch(request);
  },

  async scheduled(
    _controller: unknown,
    env: Env,
    ctx: { waitUntil(promise: Promise<unknown>): void }
  ): Promise<void> {
    const request = new Request("https://gateway.internal/health");
    ctx.waitUntil(gateway(env).fetch(request).then(() => undefined));
  }
};
