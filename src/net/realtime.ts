/**
 * WebSocket client for the LoftLife realtime gateway.
 *
 * Reconnects with exponential backoff, keeps handlers fresh via a ref so React
 * re-renders never tear down the socket, and exposes a small typed surface.
 */
import type { AvatarConfig, PlacedItem } from '../game/types';

export type Place = { kind: 'city' } | { kind: 'world'; worldId: string };

export interface RemotePlayer {
  connId: string;
  userId: string;
  handle: string;
  name: string;
  displayName?: string;
  /** Server-derived age badge; guests and unverified accounts are MINOR. */
  age?: {
    status: 'minor' | '18+' | '21+';
    label: string;
    color: string;
    canAccess18: boolean;
    canAccess21: boolean;
  };
  isGuest?: boolean;
  avatar: AvatarConfig | null;
  x: number;
  y: number;
  z: number;
  yaw: number;
  emote: string;
  location: string;
  /** Building level, so two players on different suite floors do not merge. */
  floor?: number;
  /** Nested interior path, e.g. city/hotel/suite/bath. Omitted on older clients. */
  zone?: string;
  /** Hotel suite number while inside one; suites share local coordinates. */
  room?: string | null;
  /** Networked Meridian shell; only players in the same shell are co-present. */
  shell?: string | null;
  /** Opt-in map destination shared with nearby players for group navigation. */
  destination?: string | null;
  voice?: boolean;
  voiceMode?: 'whisper' | 'say' | 'shout';
  riding?: string | null;
}

export interface TransitStop {
  id: string;
  name: string;
  x: number;
  z: number;
  /** Radians. Faces the carriageway from the sidewalk pad. */
  yaw?: number;
  laneX?: number;
  laneZ?: number;
}

export interface TransitLine {
  id: string;
  label: string;
  kind: 'bus' | 'rail';
  color?: string;
  stops: TransitStop[];
}

export interface TransitVehicle {
  id: string;
  lineId: string;
  label: string;
  kind: 'bus' | 'rail' | 'taxi';
  color?: string;
  x: number;
  z: number;
  heading: number;
  stopIndex: number;
  dwelling: boolean;
  state?: string | null;
  destinationId?: string | null;
  destinationLabel?: string | null;
  seats: number;
  riders: { userId: string; handle: string; seat: number }[];
}

export interface TaxiDestination {
  id: string;
  label: string;
  x: number;
  z: number;
  arrival: { x: number; z: number };
}

export interface TaxiTrip {
  state: 'waiting' | 'driving' | 'arrived' | string;
  destinationId?: string | null;
  destinationLabel?: string | null;
  destinations: TaxiDestination[];
  etaSeconds?: number;
}

export interface TravelDestination {
  id: string;
  label: string;
  kind: 'city' | 'world';
  location?: string;
  spawn?: { x: number; z: number; yaw?: number };
  worldId?: string;
  worldName?: string;
  ownerHandle?: string;
  access?: string;
  blurb?: string;
}

export interface TravelJourney {
  id: string;
  mode: 'rail' | 'air';
  phase: 'boarding' | 'enroute' | 'arrived';
  destination: TravelDestination;
  startedAt: number;
  departAt: number;
  arriveAt: number;
  vehicleId: string;
  label: string;
}

export interface TravelEvent {
  action: 'boarding' | 'departed' | 'arrived' | 'cancelled';
  journey?: TravelJourney;
  mode?: 'rail' | 'air';
}

export interface PartyMember {
  userId: string;
  handle: string;
  displayName: string;
}

export interface Party {
  id: string;
  leaderId: string;
  members: PartyMember[];
  invites: PartyMember[];
  maxMembers: number;
  createdAt: number;
}

export interface VoiceSignal {
  from: { connId: string; userId: string; handle: string; name: string };
  kind: 'offer' | 'answer' | 'ice';
  data: unknown;
}

export interface ChatScope {
  scope: 'local' | 'city' | 'world' | 'dm' | 'party';
  mode?: 'whisper' | 'say' | 'shout';
  to?: string;
  body: string;
}

export interface ChatEvent {
  scope: 'local' | 'city' | 'world' | 'dm' | 'party';
  mode?: string;
  body: string;
  from: { userId: string; handle: string; displayName: string; isGuest?: boolean };
  at: number;
  id?: string;
  scopeId?: string;
  to?: { userId: string; handle: string };
  range?: number;
}

export interface HotelSuiteVisit {
  userId: string;
  name: string;
  roomNumber: string;
  floor: number;
  avatar: AvatarConfig | null;
  items: import('../game/types').PlacedItem[];
  surfaces: import('../game/types').RoomSurfaceConfig;
  mood: import('../game/types').LightingMood;
}

export interface HotelEvent {
  action:
    | 'ring'
    | 'ringing'
    | 'granted'
    | 'declined'
    | 'unavailable'
    | 'resolved'
    | 'expired'
    | 'cancelled';
  requestId?: string;
  roomNumber?: string;
  room?: HotelSuiteVisit;
  from?: { userId: string; handle: string; name: string };
  reason?: string;
  message?: string;
  expiresAt?: number;
  accepted?: boolean;
}

/** Authoritative door record broadcast by the gateway / Durable Object. */
export interface DoorUpdate {
  id: string;
  kind: string;
  label: string;
  ownerId: string | null;
  ownerName: string | null;
  granted: string[];
  public: boolean;
  lockable: boolean;
  range: number;
  locked: boolean;
  open: boolean;
  revision: number;
  updatedAt: number;
}

/** Live decoration for a registered suite, accepted and persisted by the gateway. */
export interface RoomLayoutUpdate {
  roomNumber: string;
  items: PlacedItem[];
  surfaces: { floor: string; wall: string };
  mood: string;
  revision: number;
  by: string;
}

/** Live guest-room furniture. Memory on the gateway only; never a saved suite. */
export interface GuestRoomLayout {
  userId: string;
  roomNumber: string;
  items: PlacedItem[];
  surfaces: { floor: string; wall: string };
  mood: string;
  reset?: boolean;
}

export interface InstanceInfo {
  id: string;
  kind: 'city' | 'world';
  worldId: string | null;
  capacity: number;
  count: number;
}

/** The authoritative answer to a shell transition (one networked Meridian room). */
export interface ShellState {
  shell: string;
  name: string;
  count: number;
  capacity: number;
  exits: string[];
  /** The door this player came through, and the room it belongs to. */
  doorId?: string | null;
  fromShell?: string | null;
  /** Server-chosen landing point of the transition, in level metres. */
  spawn?: { x: number; z: number; yaw?: number } | null;
}

/** Another player's shell transition, used to keep room occupancy live. */
export interface ShellEvent {
  connId: string;
  userId: string;
  shell: string | null;
  name?: string;
  count?: number;
  capacity?: number;
  from?: string | null;
}

/** One shared lift car, as the authority reports it. */
export interface ElevatorCar {
  elevatorId: string;
  shellId: string;
  bankId: string;
  name: string;
  unit: number;
  served: number[];
  floor: number;
  floorLabel: string;
  displayFloor: string;
  displayFloorLabel: string;
  direction: 'up' | 'down' | null;
  door: 'closed' | 'opening' | 'open' | 'closing';
  occupancy: number;
  capacity: number;
  passengers: { userId: string; name: string; destination: number | null; arrived: boolean }[];
  carCalls: number[];
  hallCalls: { floor: number; direction: 'up' | 'down' }[];
  availability: string;
  active: boolean;
  revision: number;
}

/** A refused or accepted lift action. */
export interface ElevatorResult {
  action: string;
  ok: boolean;
  code?: string;
  message?: string;
  elevatorId?: string;
  floor?: number;
  direction?: 'up' | 'down';
  shellId?: string;
}

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface RealtimeOptions {
  token: string;
  place: Place;
  /** Guest appearance is device-local and sent once at authenticated hello. */
  avatar?: AvatarConfig | null;
  onStatus?: (status: ConnectionStatus) => void;
  onReady?: (payload: {
    instance: InstanceInfo;
    you: RemotePlayer;
    players: RemotePlayer[];
    guestLayouts?: GuestRoomLayout[];
    doors?: DoorUpdate[];
  }) => void;
  onDoor?: (door: DoorUpdate) => void;
  onDoorError?: (code: string, message: string, doorId: string) => void;
  onGuestLayout?: (layout: GuestRoomLayout) => void;
  onRoomLayout?: (layout: RoomLayoutUpdate) => void;
  onFixture?: (fixture: {
    zoneId: string;
    uid: string;
    active: boolean;
    brightness: number;
    colorTemp: 'warm' | 'neutral' | 'cool';
  }) => void;
  /** The server accepted a room transition and reports its live occupancy. */
  onShellState?: (state: ShellState) => void;
  /** Any player in this instance changed room. */
  onShell?: (event: ShellEvent) => void;
  /** A transition was refused (forbidden, full, unknown). */
  onShellRejected?: (code: string, message: string, shellId: string) => void;
  /** Shared lift state for every car, about four times a second. */
  onElevatorState?: (cars: ElevatorCar[], at: number) => void;
  /** The authority's answer to a call, enter, press, door or exit request. */
  onElevatorResult?: (result: ElevatorResult) => void;
  onSnapshot?: (players: RemotePlayer[], instanceId: string, vehicles: TransitVehicle[]) => void;
  onJoin?: (player: RemotePlayer) => void;
  onLeave?: (connId: string) => void;
  /** A player changed outfit/hair; replace only their appearance. */
  onAppearance?: (connId: string, avatar: AvatarConfig | null) => void;
  /** The server wants this client to reconnect to another instance. */
  onRelocate?: (instance: InstanceInfo) => void;
  onChat?: (chat: ChatEvent) => void;
  onParty?: (party: Party | null, invites: Party[]) => void;
  onVoice?: (signal: VoiceSignal) => void;
  onTransit?: (payload: {
    riding: {
      vehicleId: string;
      lineId: string;
      seat: number;
      label?: string;
      kind?: 'bus' | 'rail' | 'taxi';
    } | null;
    vehicles: TransitVehicle[];
    taxi?: TaxiTrip;
    taxiArrived?: boolean;
    exited?: { x: number; z: number; lineId: string | null; label: string | null } | null;
  }) => void;
  onTravel?: (event: TravelEvent) => void;
  onHotel?: (event: HotelEvent) => void;
  onMedia?: (device: Record<string, unknown>) => void;
  onMediaSnapshot?: (spaceId: string, devices: Record<string, unknown>[]) => void;
  onMediaError?: (code: string, message: string, spaceId: string) => void;
  onError?: (code: string, message: string) => void;
}

const MAX_RETRY_DELAY = 15_000;
const POSE_INTERVAL_MS = 100;

export class RealtimeClient {
  private socket: WebSocket | null = null;
  private options: RealtimeOptions;
  private retry = 0;
  private closedByUser = false;
  private retryTimer: number | null = null;
  private poseTimer: number | null = null;
  private resumeInstalled = false;
  // No pose is streamed until the scene has reported a real position; sending
  // the placeholder origin first would make the gateway treat the real spawn
  // as an impossible jump and pin the avatar at the origin.
  private hasPose = false;
  private pose: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    emote: string;
    location: string;
    floor: number;
    zone: string;
    room: string | null;
    shell: string | null;
    destination: string | null;
    voice: boolean;
    voiceMode: 'whisper' | 'say' | 'shout';
  } = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    emote: 'idle',
    location: 'world',
    floor: 1,
    zone: 'city',
    room: null,
    shell: null,
    destination: null,
    voice: false,
    voiceMode: 'say',
  };

  constructor(options: RealtimeOptions) {
    this.options = options;
  }

  update(options: Partial<RealtimeOptions>) {
    this.options = { ...this.options, ...options };
  }

  get status(): ConnectionStatus {
    if (!this.socket) return 'idle';
    if (this.socket.readyState === WebSocket.OPEN) return 'connected';
    if (this.socket.readyState === WebSocket.CONNECTING) return 'connecting';
    return 'reconnecting';
  }

  connect() {
    this.closedByUser = false;
    this.installResumeListeners();
    this.open();
  }

  /**
   * Resume after a background pause (Android/Chrome throttle the socket and the
   * page can be hidden for minutes). Waiting out the exponential backoff left
   * the HUD on "Reconnecting…" with zero players long after the network came
   * back, so a resume reconnects immediately.
   */
  resume() {
    if (this.closedByUser) return;
    const state = this.socket?.readyState;
    if (state === WebSocket.OPEN || state === WebSocket.CONNECTING) return;
    this.clearRetryTimer();
    this.retry = 0;
    this.open();
  }

  private installResumeListeners() {
    if (this.resumeInstalled || typeof window === 'undefined') return;
    this.resumeInstalled = true;
    const resume = () => this.resume();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) resume();
    });
    window.addEventListener('online', resume);
    window.addEventListener('pageshow', resume);
    window.addEventListener('focus', resume);
  }

  private open() {
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    this.clearRetryTimer();
    this.options.onStatus?.(this.retry === 0 ? 'connecting' : 'reconnecting');

    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    // Ask for the logical city; the server resolves it to city:main and
    // rejects any other client-supplied city shard.
    const instance = this.options.place.kind === 'world'
      ? `world:${this.options.place.worldId}`
      : 'city';
    const socket = new WebSocket(`${protocol}://${window.location.host}/ws?instance=${encodeURIComponent(instance)}`);
    this.socket = socket;

    socket.onopen = () => {
      // A socket replaced by switchPlace() must not drive this client.
      if (this.socket !== socket) return;
      this.retry = 0;
      socket.send(
        JSON.stringify({ t: 'hello', token: this.options.token, place: this.options.place, avatar: this.options.avatar ?? undefined })
      );
      this.startPoseLoop();
    };

    socket.onmessage = (event) => {
      if (this.socket !== socket) return;
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }
      switch (msg.t) {
        case 'ready':
          this.options.onStatus?.('connected');
          this.options.onReady?.({
            instance: msg.instance as InstanceInfo,
            you: msg.you as RemotePlayer,
            players: (msg.players as RemotePlayer[]) ?? [],
            guestLayouts: (msg.guestLayouts as GuestRoomLayout[]) ?? [],
            doors: (msg.doors as DoorUpdate[]) ?? [],
          });
          break;
        case 'door':
          if (msg.door && typeof msg.door === 'object') {
            this.options.onDoor?.(msg.door as DoorUpdate);
          }
          break;
        case 'door_error':
          this.options.onDoorError?.(
            String(msg.code ?? 'door_error'),
            String(msg.message ?? 'That door cannot be used.'),
            String(msg.doorId ?? '')
          );
          break;
        case 'guest_layout':
          this.options.onGuestLayout?.(msg as unknown as GuestRoomLayout);
          break;
        case 'room':
          if (msg.action === 'state') {
            this.options.onRoomLayout?.({
              roomNumber: String(msg.roomNumber ?? ''),
              items: (msg.items as PlacedItem[]) ?? [],
              surfaces: (msg.surfaces as { floor: string; wall: string }) ?? { floor: 'oak_parquet', wall: 'warm_chalk' },
              mood: String(msg.mood ?? 'morning'),
              revision: Number(msg.revision ?? 0),
              by: String(msg.by ?? ''),
            });
          }
          break;
        case 'fixture':
          this.options.onFixture?.({
            zoneId: String(msg.zoneId ?? ''),
            uid: String(msg.uid ?? ''),
            active: msg.active !== false,
            brightness: Number(msg.brightness ?? 1),
            colorTemp:
              msg.colorTemp === 'cool' || msg.colorTemp === 'neutral' ? msg.colorTemp : 'warm',
          });
          break;
        case 'shell_state':
          this.options.onShellState?.({
            shell: String(msg.shell ?? ''),
            name: String(msg.name ?? ''),
            count: Number(msg.count ?? 0),
            capacity: Number(msg.capacity ?? 0),
            exits: Array.isArray(msg.exits) ? (msg.exits as string[]) : [],
            doorId: msg.doorId === undefined ? null : (msg.doorId as string | null),
            fromShell: msg.fromShell === undefined ? null : (msg.fromShell as string | null),
            spawn:
              msg.spawn && typeof msg.spawn === 'object'
                ? {
                    x: Number((msg.spawn as { x?: unknown }).x ?? 0),
                    z: Number((msg.spawn as { z?: unknown }).z ?? 0),
                    yaw: Number((msg.spawn as { yaw?: unknown }).yaw ?? 0),
                  }
                : null,
          });
          break;
        case 'elevator_state': {
          const cars = Array.isArray(msg.cars) ? (msg.cars as ElevatorCar[]) : [];
          this.options.onElevatorState?.(cars, Number(msg.at ?? Date.now()));
          break;
        }
        case 'elevator_result':
          this.options.onElevatorResult?.({ ...(msg as unknown as ElevatorResult) });
          break;
        case 'shell':
          this.options.onShell?.({
            connId: String(msg.connId ?? ''),
            userId: String(msg.userId ?? ''),
            shell: msg.shell === null || msg.shell === undefined ? null : String(msg.shell),
            name: msg.name === undefined ? undefined : String(msg.name),
            count: msg.count === undefined ? undefined : Number(msg.count),
            capacity: msg.capacity === undefined ? undefined : Number(msg.capacity),
            from: msg.from === undefined ? undefined : (msg.from as string | null),
          });
          break;
        case 'snapshot':
          this.options.onSnapshot?.(
            (msg.players as RemotePlayer[]) ?? [],
            String(msg.instanceId ?? ''),
            (msg.vehicles as TransitVehicle[]) ?? []
          );
          break;
        case 'join':
          this.options.onJoin?.(msg.player as RemotePlayer);
          break;
        case 'appearance':
          this.options.onAppearance?.(
            String(msg.connId ?? ''),
            (msg.avatar as AvatarConfig | null) ?? null
          );
          break;
        case 'leave':
          this.options.onLeave?.(String(msg.connId ?? ''));
          break;
        case 'replaced':
          this.closedByUser = true;
          socket.close(4003, 'replaced');
          this.options.onStatus?.('offline');
          break;
        case 'relocate': {
          const instance = msg.instance as InstanceInfo | undefined;
          if (instance?.id) this.options.onRelocate?.(instance);
          break;
        }
        case 'chat':
          this.options.onChat?.(msg as unknown as ChatEvent);
          break;
        case 'party':
          this.options.onParty?.(
            (msg.party as Party | null) ?? null,
            (msg.invites as Party[]) ?? []
          );
          break;
        case 'voice':
          this.options.onVoice?.(msg as unknown as VoiceSignal);
          break;
        case 'hotel':
          this.options.onHotel?.(msg as unknown as HotelEvent);
          break;
        case 'transit':
          this.options.onTransit?.({
            riding:
              (msg.riding as {
                vehicleId: string;
                lineId: string;
                seat: number;
                label?: string;
                kind?: 'bus' | 'rail' | 'taxi';
              } | null) ?? null,
            vehicles: (msg.vehicles as TransitVehicle[]) ?? [],
            taxi: (msg.taxi as TaxiTrip | undefined) ?? undefined,
            taxiArrived: Boolean(msg.taxiArrived),
            exited:
              (msg.exited as { x: number; z: number; lineId: string | null; label: string | null } | null) ??
              null,
          });
          break;
        case 'travel':
          this.options.onTravel?.(msg as unknown as TravelEvent);
          break;
        case 'media':
          if (msg.device && typeof msg.device === 'object') {
            this.options.onMedia?.(msg.device as Record<string, unknown>);
          }
          break;
        case 'media_snapshot':
          this.options.onMediaSnapshot?.(
            String(msg.spaceId ?? ''),
            Array.isArray(msg.devices) ? (msg.devices as Record<string, unknown>[]) : []
          );
          break;
        case 'media_error':
          this.options.onMediaError?.(
            String(msg.code ?? 'bad_request'),
            String(msg.message ?? 'That screen could not be changed.'),
            String(msg.spaceId ?? '')
          );
          break;
        case 'error':
          if (msg.shell) {
            this.options.onShellRejected?.(
              String(msg.code ?? 'error'),
              String(msg.message ?? ''),
              String(msg.shell)
            );
          }
          this.options.onError?.(String(msg.code ?? 'error'), String(msg.message ?? ''));
          break;
        default:
          break;
      }
    };

    socket.onclose = (event) => {
      // Ignore a socket that switchPlace()/close() already detached; otherwise
      // its close would wipe the replacement socket and stop its pose loop,
      // leaving this client sending stale poses from an orphaned connection.
      if (this.socket !== socket) return;
      this.stopPoseLoop();
      this.socket = null;
      if (this.closedByUser) {
        this.options.onStatus?.('idle');
        return;
      }
      // 4003 means this socket was replaced by a newer one. 1008 is an
      // application rejection. A single rejection used to stop forever and the
      // HUD still said "Live", so a transient rejection gets a few retries and
      // a lasting one is labelled offline instead of live.
      if (event.code === 4003) {
        this.options.onStatus?.('offline');
        return;
      }
      if (event.code === 1008) {
        // An application rejection is often transient (token rotation, a cold
        // Durable Object). Keep retrying at the capped delay instead of giving
        // up forever; only the status label changes after several failures.
        this.retry = Math.min(this.retry + 1, 6);
        this.options.onStatus?.(this.retry > 3 ? 'offline' : 'reconnecting');
        const delay = Math.min(1000 * 2 ** (this.retry - 1), MAX_RETRY_DELAY);
        this.retryTimer = window.setTimeout(() => this.open(), delay);
        return;
      }
      this.options.onStatus?.('reconnecting');
      this.retry = Math.min(this.retry + 1, 6);
      const delay = Math.min(1000 * 2 ** (this.retry - 1), MAX_RETRY_DELAY);
      this.retryTimer = window.setTimeout(() => this.open(), delay);
    };

    socket.onerror = () => {
      // onclose handles the retry path.
    };
  }

  private startPoseLoop() {
    this.stopPoseLoop();
    this.poseTimer = window.setInterval(() => {
      if (!this.hasPose) return;
      if (this.socket?.readyState !== WebSocket.OPEN) return;
      this.socket.send(JSON.stringify({ t: 'pose', ...this.pose }));
    }, POSE_INTERVAL_MS);
  }

  private stopPoseLoop() {
    if (this.poseTimer !== null) {
      window.clearInterval(this.poseTimer);
      this.poseTimer = null;
    }
  }

  setPose(next: Partial<RealtimeClient['pose']>) {
    this.pose = { ...this.pose, ...next };
    this.hasPose = true;
  }

  /**
   * Explicit network-location transition. The gateway validates access and
   * capacity and can refuse it; a refusal keeps the previous shell.
   */
  enterShell(shellId: string | null, doorId?: string | null) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.pose = { ...this.pose, shell: shellId };
    this.socket.send(
      JSON.stringify({ t: 'shell', shell: shellId, doorId: doorId ?? undefined })
    );
    return true;
  }

  /**
   * Leave the current room through the door that was used. The gateway owns
   * the return point (just outside that same door), so nothing is guessed here.
   */
  exitShell() {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'shell', exit: true }));
    return true;
  }

  /**
   * One lift action. The gateway owns the car state: this only asks.
   */
  sendElevator(payload: {
    action: 'call' | 'enter' | 'press' | 'door' | 'exit';
    bankId?: string;
    elevatorId?: string;
    floor?: number;
    direction?: 'up' | 'down';
    door?: 'open' | 'close';
  }) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'elevator', ...payload }));
    return true;
  }

  /**
   * Ask the gateway to re-broadcast this player's appearance. Accounts send no
   * payload (the server reads the saved profile); guests send their validated
   * local avatar so other players see the same outfit.
   */
  sendAppearance(avatar?: AvatarConfig | null) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'appearance', avatar: avatar ?? undefined }));
    return true;
  }

  sendChat(chat: ChatScope) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'chat', ...chat }));
    return true;
  }

  joinFriend(handle: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ t: 'joinFriend', handle }));
  }

  partyAction(action: 'create' | 'invite' | 'accept' | 'leave' | 'kick' | 'join', data: { handle?: string; userId?: string } = {}) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'party', action, ...data }));
    return true;
  }

  sendVoiceSignal(to: string, kind: 'offer' | 'answer' | 'ice', data: unknown) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'voice', to, kind, data }));
    return true;
  }

  ringDoorbell(roomNumber: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'hotel', action: 'ring', roomNumber }));
    return true;
  }

  answerDoorbell(requestId: string, accept: boolean) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'hotel', action: 'respond', requestId, accept }));
    return true;
  }

  cancelDoorbell(requestId: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'hotel', action: 'cancel', requestId }));
    return true;
  }

  boardTransit(lineId: string, stopId: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'transit', action: 'board', lineId, stopId }));
    return true;
  }

  exitTransit() {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'transit', action: 'exit' }));
    return true;
  }

  hailTaxi(vehicleId: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'transit', action: 'hailTaxi', vehicleId }));
    return true;
  }

  chooseTaxiDestination(destinationId: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'transit', action: 'taxiDestination', destinationId }));
    return true;
  }

  startJourney(mode: 'rail' | 'air', destinationId: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'travel', action: 'start', mode, destinationId }));
    return true;
  }

  cancelJourney() {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'travel', action: 'cancel' }));
    return true;
  }

  sendMedia(command: Record<string, unknown>) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'media', source: 'youtube', ...command }));
    return true;
  }

  /** Guest furniture. `reset` drops the in-memory room when the guest logs out. */
  sendGuestLayout(payload: {
    reset?: boolean;
    items?: PlacedItem[];
    surfaces?: { floor: string; wall: string };
    mood?: string;
    roomNumber?: string;
  }) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'guest_layout', ...payload }));
    return true;
  }

  /**
   * Publish the owner's room decoration. The gateway validates and persists it
   * before broadcasting to everyone standing in the same suite.
   */
  sendRoomLayout(payload: {
    roomNumber: string;
    items: PlacedItem[];
    surfaces: { floor: string; wall: string };
    mood: string;
  }) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'room', action: 'state', ...payload }));
    return true;
  }

  /** One door action. The gateway is the authority and answers with `door`. */
  sendDoorAction(doorId: string, action: string) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'door', doorId, action }));
    return true;
  }

  /** Lamp on/off, brightness and color for everyone in the same room. */
  sendFixture(payload: {
    zoneId: string;
    uid: string;
    active: boolean;
    brightness?: number;
    colorTemp?: 'warm' | 'neutral' | 'cool';
  }) {
    if (this.socket?.readyState !== WebSocket.OPEN) return false;
    this.socket.send(JSON.stringify({ t: 'fixture', ...payload }));
    return true;
  }

  switchPlace(place: Place) {
    const current = this.options.place;
    const sameInstance =
      (place.kind === 'city' && current.kind === 'city') ||
      (place.kind === 'world' && current.kind === 'world' && current.worldId === place.worldId);
    this.options.place = place;
    // Re-entering the place we are already in must not open a second socket:
    // two connections for one account show up as a duplicate avatar.
    if (sameInstance && (this.socket?.readyState === WebSocket.OPEN || this.socket?.readyState === WebSocket.CONNECTING)) {
      return;
    }
    // Detach first, so the retiring socket's close handler is a no-op.
    const socket = this.socket;
    this.socket = null;
    this.stopPoseLoop();
    this.clearRetryTimer();
    if (socket) {
      try {
        socket.close();
      } catch {
        // Already closing.
      }
    }
    this.retry = 0;
    this.closedByUser = false;
    this.open();
  }

  private clearRetryTimer() {
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  close() {
    this.closedByUser = true;
    this.stopPoseLoop();
    this.clearRetryTimer();
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.options.onStatus?.('idle');
  }
}
