/**
 * LoftLife Discord gateway.
 *
 * Long-running Node service: Discord Gateway connection, join-to-create voice
 * rooms, onboarding, moderation commands, account linking and the
 * authenticated control API used by the LoftLife backend.
 *
 * Configuration is environment-only (see .env.example); no secret is ever
 * logged or returned from an endpoint.
 */
import express from 'express';
import { Client, GatewayIntentBits } from 'discord.js';
import { createLogger } from './lib/log.mjs';
import { isStrongSecret, loadConfig } from './lib/config.mjs';
import { LOG_CHANNEL_ALIASES, MOD_LOG_CHANNEL_ALIASES, CHANNEL_NAMES } from './lib/layout.mjs';
import { RoomRegistry } from './lib/rooms.mjs';
import { createPlatformClient } from './lib/platform.mjs';
import { createGateway } from './lib/handlers.mjs';
import { createControlApi } from './lib/control-api.mjs';
import { registerGuildCommands } from './lib/register.mjs';

const VERSION = '3.0.0';
const logger = createLogger();
const config = loadConfig();

if (!isStrongSecret(config.controlSecret)) {
  logger.warn('CONTROL_SECRET is shorter than 32 characters; rotate it to a high-entropy value.');
}
if (!config.accountLinking.enabled) {
  logger.warn('Account linking is disabled: LOFTLIFE_API_URL and LOFTLIFE_API_SECRET are required.');
}

const state = {
  rooms: new RoomRegistry(),
  guild: null,
  botMember: null,
  ready: false,
  categoryId: null,
  lobbyId: null,
  logChannelId: null,
  modLogChannelId: null,
  supportChannelId: null,
  reportsChannelId: null,
  channelIds: {},
  tickets: new Map(),
  startedAt: Date.now(),
};

const platform = createPlatformClient({
  baseUrl: config.accountLinking.apiUrl,
  secret: config.accountLinking.apiSecret,
  logger,
});

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
  rest: { retries: 3, timeout: 15_000 },
});

const gateway = createGateway({ client, config, logger, state, platform });

/* -------------------------------- express -------------------------------- */

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.get('/health', (_req, res) => {
  const ready = client.isReady() && state.ready;
  res.status(ready ? 200 : 503).json({
    ok: ready,
    version: VERSION,
    bot: client.user?.tag ?? null,
    guildId: config.guildId,
    guild: state.guild?.name ?? null,
    uptimeSeconds: Math.floor((Date.now() - state.startedAt) / 1000),
    rooms: state.rooms.size,
    openTickets: [...state.tickets.values()].filter((ticket) => ticket.status !== 'closed').length,
    accountLinking: platform.enabled,
    announcements: config.announcements.enabled && platform.enabled,
    voiceRoomsReady: Boolean(state.lobbyId && state.categoryId),
  });
});

app.use('/control', createControlApi({ client, config, logger, state, gateway }));

app.use((error, _req, res, _next) => {
  logger.exception('Unhandled API error', error);
  if (!res.headersSent) res.status(500).json({ error: 'Internal error' });
});

const server = app.listen(config.port, '0.0.0.0', () => {
  logger.info('Control API listening', { port: config.port, version: VERSION });
});

server.on('error', (error) => {
  logger.exception('Control API failed to start', error);
  process.exitCode = 1;
});

/* ------------------------------- Discord --------------------------------- */

async function resolveGuildIds() {
  const guild = state.guild;
  const channels = guild.channels.cache;
  const category = channels.find(
    (channel) =>
      channel.type === 4 && channel.name.toLowerCase() === config.rooms.categoryName.toLowerCase()
  );
  state.categoryId = category?.id ?? null;

  const lobby =
    (category &&
      channels.find(
        (channel) =>
          channel.parentId === category.id &&
          channel.type === 2 &&
          channel.name === config.names.createChannel
      )) ??
    channels.find((channel) => channel.type === 2 && channel.name === config.names.createChannel) ??
    null;
  state.lobbyId = lobby?.id ?? null;

  const findText = (...names) =>
    names
      .map((name) => channels.find((channel) => channel.isTextBased() && channel.name === name))
      .find(Boolean) ?? null;

  state.logChannelId =
    findText(...LOG_CHANNEL_ALIASES, config.names.logChannel)?.id ?? null;
  state.modLogChannelId =
    findText(...MOD_LOG_CHANNEL_ALIASES)?.id ?? null;
  state.supportChannelId = findText(CHANNEL_NAMES.supportTickets)?.id ?? null;
  state.reportsChannelId = findText(CHANNEL_NAMES.reports)?.id ?? null;
  state.channelIds = Object.fromEntries(
    channels
      .filter((channel) => channel.isTextBased?.())
      .map((channel) => [channel.name, channel.id])
  );

  if (!state.categoryId || !state.lobbyId) {
    logger.warn('Join-to-Create is not provisioned yet; run /setup as an administrator.');
  }
}

async function onReady() {
  try {
    logger.info('Discord gateway connected', { tag: client.user.tag, id: client.user.id });
    state.guild = await client.guilds.fetch(config.guildId);
    await Promise.allSettled([state.guild.channels.fetch(), state.guild.roles.fetch()]);
    state.botMember = state.guild.members.me ?? (await state.guild.members.fetchMe());
    await resolveGuildIds();

    try {
      await registerGuildCommands({
        token: config.token,
        applicationId: client.user.id,
        guildId: config.guildId,
        logger,
      });
    } catch (error) {
      logger.exception('Slash command registration failed', error);
    }

    const recovered = await gateway.recoverRooms();
    const tickets = await gateway.recoverTickets().catch((error) => {
      logger.warn('Ticket recovery failed', { error: error.message });
      return { recovered: 0 };
    });
    gateway.startAnnouncements();
    state.ready = true;
    logger.info('Guild ready', {
      guild: state.guild.name,
      members: state.guild.memberCount,
      roomsRecovered: recovered.rooms,
      roomsRemoved: recovered.deleted,
      ticketsRecovered: tickets.recovered,
    });
    await gateway.postLog({
      title: 'Gateway restarted',
      description: `Version ${VERSION} online. Recovered ${recovered.rooms} temporary room(s) and ${tickets.recovered} open ticket(s).`,
    });
  } catch (error) {
    logger.exception('Guild initialization failed', error);
  }
}

client.once('ready', onReady);
client.on('interactionCreate', (interaction) => gateway.onInteraction(interaction));
client.on('voiceStateUpdate', (before, after) => gateway.onVoiceState(before, after));
client.on('guildMemberAdd', (member) => gateway.onGuildMemberAdd(member));
client.on('channelDelete', (channel) => gateway.onChannelDelete(channel));
client.on('messageCreate', (message) => gateway.onMessage(message));
client.on('error', (error) => logger.exception('Discord client error', error));
client.on('warn', (message) => logger.warn(message));
client.on('shardError', (error) => logger.exception('Discord shard error', error));
client.on('shardDisconnect', (event, id) =>
  logger.warn('Discord shard disconnected', { shard: id, code: event?.code })
);
client.on('shardReconnecting', (id) => logger.warn('Discord shard reconnecting', { shard: id }));

/* ------------------------------ lifecycle -------------------------------- */

const sweep = setInterval(() => {
  void gateway.sweepRooms();
}, config.rooms.emptySweepMs);
sweep.unref?.();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutting down', { signal });
  clearInterval(sweep);
  gateway.stopAnnouncements();
  // Do not let a stuck keep-alive hold the process open for its full grace
  // period; this process has no state worth flushing to disk.
  const forced = setTimeout(() => process.exit(0), 10_000);
  forced.unref?.();
  await new Promise((resolve) => server.close(resolve));
  await client.destroy().catch(() => {});
  process.exit(0);
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.exception('Unhandled promise rejection', reason));
process.on('uncaughtException', (error) => logger.exception('Uncaught exception', error));

function isPermanentLoginFailure(error) {
  if (error?.code === 'TokenInvalid' || error?.code === 'DisallowedIntents') return true;
  return /invalid token|unauthorized|disallowed intents/i.test(String(error?.message ?? ''));
}

async function login() {
  let delay = 5000;
  for (let attempt = 1; ; attempt += 1) {
    try {
      await client.login(config.token);
      return;
    } catch (error) {
      logger.exception('Discord login failed', error, { attempt });
      if (isPermanentLoginFailure(error)) {
        // A wrong token or a disabled privileged intent cannot fix itself;
        // fail loudly instead of hot-looping against the Discord API.
        logger.error('Discord rejected the gateway configuration; exiting.');
        process.exit(1);
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
      delay = Math.min(delay * 2, 60_000);
    }
  }
}

void login();
