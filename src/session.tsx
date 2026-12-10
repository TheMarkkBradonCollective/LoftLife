/**
 * Session layer: account state, persistent character/room sync, realtime
 * presence and chat. Everything the game UI needs from the backend lives here
 * so components stay presentational.
 *
 * The legacy localStorage flow still works: if the API is unreachable the
 * player can choose "Play offline" and use the room builder as before.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { runMediaCommand } from '../shared/media.mjs';
import { DEFAULT_AVATAR } from './game/catalog';
import type { AvatarConfig, LightingMood, PlacedItem, RoomSurfaceConfig } from './game/types';
import {
  ApiError,
  api,
  getToken,
  setToken,
  DEFAULT_WORLD_ACCESS,
  type WorldAccessState,
  type BankOverview,
  type CurrencyCode,
  type InventoryEntry,
  type MakeoverResult,
  type MicrophoneMode,
  type OutfitConfig,
  type Profile,
  type SavedOutfit,
  type SessionUser,
  type SuiteState,
  type TransitDestination,
  type TransitHub,
  type TravelDestination,
  type VoicePreferences,
  type VoiceRangeSetting,
  type Wallet,
} from './net/api';
import {
  RealtimeClient,
  type ChatEvent,
  type ChatScope,
  type ConnectionStatus,
  type HotelEvent,
  type InstanceInfo,
  type Party,
  type RemotePlayer,
  type TaxiTrip,
  type TransitLine,
  type TransitVehicle,
  type TravelEvent,
  type GuestRoomLayout,
  type DoorUpdate,
  type ElevatorCar,
  type ElevatorResult,
  type ShellState,
} from './net/realtime';
import { VoiceManager, type VoiceDevice, type VoiceStatus } from './net/voice';
import {
  VoiceControlState,
  microphoneIndicator,
  normalizeVoicePreferences,
  rangeToAudibleMode,
  sensitivityToThreshold,
} from '../shared/voice-controls.mjs';
import { resolveDeviceEnvironment } from './game/platform';

export type SessionStatus = 'loading' | 'anonymous' | 'online' | 'offline' | 'guest';

/** Device-to-account persistence state, surfaced in the HUD so saves are never a guess. */
export type SyncState = 'local' | 'saving' | 'synced' | 'error';

export interface RidingState {
  vehicleId: string;
  lineId: string;
  seat: number;
  label?: string;
  kind?: 'bus' | 'rail' | 'taxi';
}

export interface TransitExit {
  x: number;
  z: number;
  label: string | null;
  at: number;
}

export interface TravelDestinationList {
  city: TravelDestination[];
  worlds: TravelDestination[];
}

/** Snapshot of the shared voice state every control surface renders. */
export interface VoiceSnapshot {
  status: VoiceStatus;
  range: VoiceRangeSetting;
  micMode: MicrophoneMode;
  sensitivity: number;
  transmitting: boolean;
  muted: boolean;
  suspended: boolean;
  indicator:
    | 'off'
    | 'unavailable'
    | 'denied'
    | 'requesting'
    | 'range-off'
    | 'idle'
    | 'transmitting'
    | 'muted'
    | 'suspended';
  devices: VoiceDevice[];
  deviceId: string;
  /**
   * True when the player muted the microphone from the HUD. Separate from
   * `suspended`, which the voice engine also sets after a reconnect; the HUD
   * must not claim "Muted" for a mic the player never muted.
   */
  userMuted: boolean;
}

/** Field-by-field equality, so republishing an unchanged voice state is a no-op. */
function sameVoiceState(a: VoiceSnapshot, b: VoiceSnapshot): boolean {
  return (
    a.status === b.status &&
    a.range === b.range &&
    a.micMode === b.micMode &&
    a.sensitivity === b.sensitivity &&
    a.transmitting === b.transmitting &&
    a.muted === b.muted &&
    a.suspended === b.suspended &&
    a.userMuted === b.userMuted &&
    a.indicator === b.indicator &&
    a.deviceId === b.deviceId &&
    a.devices.length === b.devices.length &&
    a.devices.every((device, index) => device.deviceId === b.devices[index].deviceId && device.label === b.devices[index].label)
  );
}

export interface RoomStatePayload {
  name?: string;
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
}

interface MediaDeviceRecord {
  deviceId: string;
  spaceId: string;
  kind?: string;
  presentation?: string;
  masterVolume?: number;
  crossfade?: number;
  controller?: { name?: string } | null;
  deckA?: { videoId: string | null; status: string; position?: number; queue?: { videoId: string; addedByName?: string }[] } | null;
  deckB?: { videoId: string | null; status: string; position?: number; queue?: { videoId: string; addedByName?: string }[] } | null;
  receivedAt?: number;
}

interface MediaCommand {
  action: string;
  spaceId: string;
  deviceId?: string;
  input?: string;
  seconds?: number;
  index?: number;
  volume?: number;
  deck?: 'a' | 'b';
  crossfade?: number;
  presentation?: 'dj';
  source?: 'youtube';
}

interface SessionValue {
  status: SessionStatus;
  guestName: string | null;
  guestRoomNumber: string | null;
  /** Live guest rooms currently held in gateway memory. */
  guestLayouts: GuestRoomLayout[];
  /** Authoritative door records for every door the gateway knows about. */
  doorStates: Record<string, DoorUpdate>;
  doorError: { code: string; message: string; doorId: string } | null;
  clearDoorError: () => void;
  sendDoorAction: (doorId: string, action: string) => boolean;
  /** True after the gateway has reported guest layouts for this connection. */
  guestLayoutReady: boolean;
  fixtureEvent: {
    id: number;
    zoneId: string;
    uid: string;
    active: boolean;
    brightness: number;
    colorTemp: 'warm' | 'neutral' | 'cool';
  } | null;
  /** Latest live room layout accepted by the gateway for a registered suite. */
  roomLayoutEvent: {
    id: number;
    roomNumber: string;
    items: PlacedItem[];
    surfaces: { floor: string; wall: string };
    mood: string;
    revision: number;
    by: string;
  } | null;
  publishRoomLayout: (payload: {
    roomNumber: string;
    items: PlacedItem[];
    surfaces: { floor: string; wall: string };
    mood: string;
  }) => boolean;
  sendFixture: (payload: {
    zoneId: string;
    uid: string;
    active: boolean;
    brightness?: number;
    colorTemp?: 'warm' | 'neutral' | 'cool';
  }) => boolean;
  publishGuestLayout: (payload: {
    reset?: boolean;
    items?: PlacedItem[];
    surfaces?: RoomSurfaceConfig;
    mood?: LightingMood;
    roomNumber?: string;
  }) => boolean;
  startGuest: (displayName: string) => Promise<void>;
  endGuest: () => Promise<void>;
  user: SessionUser | null;
  profile: Profile | null;
  wallet: Wallet;
  bank: BankOverview | null;
  inventory: InventoryEntry[];
  outfits: SavedOutfit[];
  suite: SuiteState | null;
  authError: string | null;
  authBusy: boolean;
  mustChangePassword: boolean;
  changePassword: (password: string) => Promise<void>;
  /** True right after a brand-new account was created, so the local character can be adopted. */
  justRegistered: boolean;
  /** 'local' while offline, then saving/synced/error for the account mirror. */
  syncState: SyncState;
  syncError: string | null;
  connection: ConnectionStatus;
  instance: InstanceInfo | null;
  remotePlayers: RemotePlayer[];
  messages: ChatEvent[];
  chatError: string | null;
  presenceOnline: number;
  party: Party | null;
  partyInvites: Party[];
  /** Latest hotel doorbell event (request, grant, decline, timeout). */
  hotelEvent: HotelEvent | null;
  transitLines: TransitLine[];
  transitVehicles: TransitVehicle[];
  transitTaxis: TransitDestination[];
  transitHubs: TransitHub[];
  riding: RidingState | null;
  /** Set while a hired taxi is waiting for a destination or driving there. */
  taxiTrip: TaxiTrip | null;
  /** Server-authored drop-off from the last transit exit. */
  transitExit: TransitExit | null;
  /** Latest intercity rail / flight journey event. */
  travel: TravelEvent | null;
  voice: VoiceSnapshot;
  /** Shared chat panel visibility (C key and the mobile chat button). */
  chatOpen: boolean;
  login: (identifier: string, password: string) => Promise<void>;
  register: (payload: {
    handle: string;
    email: string;
    password: string;
    displayName?: string;
    avatar?: AvatarConfig;
  }) => Promise<void>;
  continueOffline: () => void;
  clearJustRegistered: () => void;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
  buy: (
    catalogId: string,
    paymentMethod?: 'wallet' | 'card'
  ) => Promise<{ wallet: Wallet; inventory: InventoryEntry[]; duplicate: boolean }>;
  depositBank: (currency: CurrencyCode, amount: number, atmId?: string) => Promise<void>;
  withdrawBank: (currency: CurrencyCode, amount: number, atmId?: string) => Promise<void>;
  transfer: (
    handle: string,
    currency: CurrencyCode,
    amount: number,
    note?: string
  ) => Promise<Wallet>;
  makeover: (avatar: AvatarConfig) => Promise<MakeoverResult>;
  saveOutfit: (name: string, config: OutfitConfig) => Promise<SavedOutfit>;
  renameOutfit: (id: string, name: string) => Promise<SavedOutfit>;
  deleteOutfit: (id: string) => Promise<void>;
  claimDaily: () => Promise<Wallet | null>;
  saveRoomState: (payload: RoomStatePayload) => void;
  saveWorldState: (worldId: string, payload: RoomStatePayload) => void;
  saveAvatar: (avatar: AvatarConfig) => void;
  sendChat: (chat: ChatScope) => boolean;
  mediaDevices: Record<string, MediaDeviceRecord>;
  mediaError: string | null;
  sendMedia: (command: MediaCommand) => void;
  syncMedia: (spaceId: string) => void;
  clearMediaError: () => void;
  setPose: (pose: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    location: string;
    floor?: number;
    zone?: string;
    /** Hotel suite number; seats are only shared inside the same suite. */
    room?: string | null;
    /** Networked Meridian shell; presence is fenced by this id. */
    shell?: string | null;
    /** Stable map destination id, sent only while the player shares a route. */
    destination?: string | null;
    emote: string;
  }) => void;
  /** Server-confirmed room: name, occupancy and capacity. */
  shellState: ShellState | null;
  /** Last refused room transition, so the UI can explain it. */
  shellRejection: { shell: string; message: string; at: number } | null;
  clearShellRejection: () => void;
  /** Explicit room transition; the gateway still validates it. */
  enterShell: (shellId: string | null, doorId?: string | null) => boolean;
  /** Leave through the door that was used; the gateway owns the return point. */
  exitShell: () => boolean;
  /** Server-chosen landing point of the last accepted door transition. */
  shellSpawn: { x: number; z: number; yaw?: number } | null;
  /** Every shared lift car, as the authority reports it. */
  elevatorCars: ElevatorCar[];
  /** The authority's answer to the last lift action. */
  elevatorResult: ElevatorResult | null;
  clearElevatorResult: () => void;
  /** Ask the authority for a lift call, entry, floor, door or exit. */
  sendElevator: (payload: {
    action: 'call' | 'enter' | 'press' | 'door' | 'exit';
    bankId?: string;
    elevatorId?: string;
    floor?: number;
    direction?: 'up' | 'down';
    door?: 'open' | 'close';
  }) => boolean;
  /** `false` when TheCity is under development and this account may not enter. */
  enterCity: () => boolean;
  exitCity: () => void;
  /** Server-resolved main-world capability (staff / beta / public). */
  worldAccess: WorldAccessState;
  worldAccessError: string | null;
  clearWorldAccessError: () => void;
  refreshWorldAccess: () => Promise<void>;
  enterWorld: (worldId: string) => Promise<void>;
  /** App-level handler for a server-requested instance move (friend/party join). */
  setRelocateHandler: (handler: ((worldId: string | null) => void) | null) => void;
  clearChatError: () => void;
  partyAction: (
    action: 'create' | 'invite' | 'accept' | 'leave' | 'kick' | 'join',
    data?: { handle?: string; userId?: string }
  ) => boolean;
  /** Move to the instance a friend is in (server resolves the target). */
  joinPlayer: (handle: string) => boolean;
  /** Player ids this device has muted; they are dropped from the voice mesh. */
  mutedPlayers: string[];
  /** Per-player listen volume, 0..1. */
  playerVolumes: Record<string, number>;
  togglePlayerMute: (userId: string) => void;
  setPlayerVolume: (userId: string, volume: number) => void;
  boardTransit: (lineId: string, stopId: string) => boolean;
  hailTaxi: (vehicleId: string) => boolean;
  chooseTaxiDestination: (destinationId: string) => boolean;
  exitTransit: () => boolean;
  startJourney: (mode: 'rail' | 'air', destinationId: string) => boolean;
  cancelJourney: () => boolean;
  clearTravel: () => void;
  clearTransitExit: () => void;
  ringDoorbell: (roomNumber: string) => boolean;
  answerDoorbell: (requestId: string, accept: boolean) => boolean;
  cancelDoorbell: (requestId: string) => boolean;
  clearHotelEvent: () => void;
  setVoiceAnchor: (anchor: {
    x: number;
    z: number;
    location: string;
    zone?: string;
    floor?: number;
    room?: string | null;
    shell?: string | null;
  }) => void;
  enableVoice: () => Promise<VoiceStatus>;
  disableVoice: () => void;
  cycleVoiceRange: () => VoiceRangeSetting;
  setVoiceRange: (range: VoiceRangeSetting) => void;
  setVoiceSensitivity: (value: number) => void;
  setMicMode: (mode: MicrophoneMode) => void;
  /** Hard mute through the shared voice policy; unmute resumes the current mode. */
  setVoiceMuted: (muted: boolean) => void;
  pressMicrophone: () => Promise<void>;
  releaseMicrophone: () => void;
  setVoiceInputDevice: (deviceId: string) => Promise<boolean>;
  getVoiceLevel: () => number;
  setChatOpen: (open: boolean) => void;
  toggleChat: () => void;
}

const EMPTY_WALLET: Wallet = { yuanzi: 0, tongbao: 0, retained: { marks: 0, cash: 0 } };
// Voice preferences live on the device offline and mirror to the account online.
const VOICE_PREFS_KEY = 'loftlife_voice_prefs_v1';
const SOCIAL_AUDIO_KEY = 'loftlife_social_audio_v1';

/** Local mute/volume choices; they belong to this device, not the account. */
function loadSocialAudio(): { muted: string[]; volumes: Record<string, number> } {
  try {
    const raw = localStorage.getItem(SOCIAL_AUDIO_KEY);
    if (!raw) return { muted: [], volumes: {} };
    const parsed = JSON.parse(raw) as { muted?: unknown; volumes?: unknown };
    const muted = Array.isArray(parsed.muted)
      ? parsed.muted.filter((id): id is string => typeof id === 'string').slice(0, 500)
      : [];
    const volumes: Record<string, number> = {};
    if (parsed.volumes && typeof parsed.volumes === 'object') {
      for (const [id, value] of Object.entries(parsed.volumes as Record<string, unknown>)) {
        const number = Number(value);
        if (Number.isFinite(number)) volumes[id] = Math.max(0, Math.min(1, number));
      }
    }
    return { muted, volumes };
  } catch {
    return { muted: [], volumes: {} };
  }
}
const GUEST_TOKEN_KEY = 'loftlife_guest_session_v1';
const GUEST_NAME_KEY = 'loftlife_guest_name_v1';
const GUEST_ROOM_KEY = 'loftlife_guest_room_v1';
/**
 * Guest credentials normally live in localStorage so a visit survives a
 * reload. The two-client door QA opens independent guests in two tabs of one
 * browser; `?dev=qa-doorway&slot=b` scopes that tab's guest to sessionStorage
 * so the second tab is a separate player instead of sharing the first.
 */
function guestStorage(): Storage | null {
  try {
    const params = new URLSearchParams(window.location.search);
    // Two-client tests open one tab per slot. Session storage is per tab, so
    // each slot keeps its own guest without a second browser profile.
    if (params.get('slot')) return window.sessionStorage;
    return window.localStorage;
  } catch {
    return null;
  }
}
function readGuestToken() { try { return guestStorage()?.getItem(GUEST_TOKEN_KEY) ?? null; } catch { return null; } }
function readGuestName() { try { return guestStorage()?.getItem(GUEST_NAME_KEY) ?? null; } catch { return null; } }
function readGuestRoomNumber() { try { return guestStorage()?.getItem(GUEST_ROOM_KEY) ?? null; } catch { return null; } }
function writeGuestSession(token: string | null, name: string | null, roomNumber: string | null) {
  try {
    const store = guestStorage();
    if (!store) return;
    if (token && name && roomNumber) {
      store.setItem(GUEST_TOKEN_KEY, token);
      store.setItem(GUEST_NAME_KEY, name);
      store.setItem(GUEST_ROOM_KEY, roomNumber);
    } else {
      store.removeItem(GUEST_TOKEN_KEY);
      store.removeItem(GUEST_NAME_KEY);
      store.removeItem(GUEST_ROOM_KEY);
    }
  } catch { /* Guest session remains active for this tab if storage is unavailable. */ }
}

function loadDeviceVoicePreferences(): VoicePreferences {
  // Only the Android APK defaults to open mic; desktop touchscreens use PTT.
  const micMode: MicrophoneMode =
    resolveDeviceEnvironment().controls === 'touch' ? 'open-mic' : 'push-to-talk';
  const fallback = normalizeVoicePreferences({ range: 'off', micMode, sensitivity: 0.55 });
  try {
    const raw = localStorage.getItem(VOICE_PREFS_KEY);
    if (raw) return normalizeVoicePreferences(JSON.parse(raw));
  } catch {
    // A private-mode browser simply uses the platform default.
  }
  return fallback;
}
const SessionContext = createContext<SessionValue | null>(null);

const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : (error as Error)?.message ?? 'Something went wrong';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [guestToken, setGuestToken] = useState<string | null>(() => readGuestToken());
  const [guestName, setGuestName] = useState<string | null>(() => readGuestName());
  const [guestRoomNumber, setGuestRoomNumber] = useState<string | null>(() => readGuestRoomNumber());
  const [guestLayouts, setGuestLayouts] = useState<GuestRoomLayout[]>([]);
  const [doorStates, setDoorStates] = useState<Record<string, DoorUpdate>>({});
  const [doorError, setDoorError] = useState<SessionValue['doorError']>(null);
  const [fixtureEvent, setFixtureEvent] = useState<SessionValue['fixtureEvent']>(null);
  const [roomLayoutEvent, setRoomLayoutEvent] = useState<SessionValue['roomLayoutEvent']>(null);
  const [guestLayoutReady, setGuestLayoutReady] = useState(false);
  const [realtimeActive, setRealtimeActive] = useState(false);
  const pendingWorldRef = useRef<string | null>(null);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [wallet, setWallet] = useState<Wallet>(EMPTY_WALLET);
  const [bank, setBank] = useState<BankOverview | null>(null);
  const [inventory, setInventory] = useState<InventoryEntry[]>([]);
  const [outfits, setOutfits] = useState<SavedOutfit[]>([]);
  const [suite, setSuite] = useState<SuiteState | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [mustChangePassword, setMustChangePassword] = useState(false);
  const [worldAccess, setWorldAccess] = useState<WorldAccessState>(DEFAULT_WORLD_ACCESS);
  const [worldAccessError, setWorldAccessError] = useState<string | null>(null);
  const worldAccessRef = useRef<WorldAccessState>(DEFAULT_WORLD_ACCESS);
  worldAccessRef.current = worldAccess;
  const [justRegistered, setJustRegistered] = useState(false);
  const [syncState, setSyncState] = useState<SyncState>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncSeq = useRef(0);

  const [connection, setConnection] = useState<ConnectionStatus>('idle');
  const [instance, setInstance] = useState<InstanceInfo | null>(null);
  const [remotePlayers, setRemotePlayers] = useState<RemotePlayer[]>([]);
  const [shellState, setShellState] = useState<ShellState | null>(null);
  const [shellSpawn, setShellSpawn] = useState<{
    x: number;
    z: number;
    yaw?: number;
    id?: number;
  } | null>(null);
  const [shellRejection, setShellRejection] = useState<{
    shell: string;
    message: string;
    at: number;
  } | null>(null);
  const [elevatorCars, setElevatorCars] = useState<ElevatorCar[]>([]);
  const [elevatorResult, setElevatorResult] = useState<ElevatorResult | null>(null);
  const [messages, setMessages] = useState<ChatEvent[]>([]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [hotelEvent, setHotelEvent] = useState<HotelEvent | null>(null);
  const [mediaDevices, setMediaDevices] = useState<Record<string, MediaDeviceRecord>>({});
  const [mediaError, setMediaError] = useState<string | null>(null);
  const mediaRef = useRef<Record<string, MediaDeviceRecord>>({});
  const mediaRecentRef = useRef<number[]>([]);
  const [presenceOnline, setPresenceOnline] = useState(0);

  const [party, setParty] = useState<Party | null>(null);
  const [partyInvites, setPartyInvites] = useState<Party[]>([]);
  const [transitLines, setTransitLines] = useState<TransitLine[]>([]);
  const [transitVehicles, setTransitVehicles] = useState<TransitVehicle[]>([]);
  const [transitTaxis, setTransitTaxis] = useState<TransitDestination[]>([]);
  const [transitHubs, setTransitHubs] = useState<TransitHub[]>([]);
  const [riding, setRiding] = useState<RidingState | null>(null);
  const [taxiTrip, setTaxiTrip] = useState<TaxiTrip | null>(null);
  const [transitExit, setTransitExit] = useState<TransitExit | null>(null);
  const [travel, setTravel] = useState<TravelEvent | null>(null);
  const [chatOpen, setChatOpenState] = useState(false);

  const voiceControlsRef = useRef<VoiceControlState | null>(null);
  if (!voiceControlsRef.current) {
    voiceControlsRef.current = new VoiceControlState(loadDeviceVoicePreferences());
  }
  const [voice, setVoice] = useState<VoiceSnapshot>(() => {
    const controls = voiceControlsRef.current!;
    const snapshot = controls.snapshot();
    return {
      status: 'off',
      range: snapshot.range,
      micMode: snapshot.micMode,
      sensitivity: snapshot.sensitivity,
      transmitting: false,
      muted: false,
      suspended: false,
      indicator: 'off',
      devices: [],
      deviceId: '',
      userMuted: false,
    };
  });
  // A ref so the voice publisher never reads a stale mute flag.
  const voiceMutedRef = useRef(false);
  const publishVoiceRef = useRef<() => void>(() => {});
  const voiceSaveTimer = useRef<number | null>(null);
  const voicePrefsMirrored = useRef<string>('');
  /** Set when preferences changed while offline, so sign-in uploads them. */
  const voiceLocalDirty = useRef(false);
  const statusRef = useRef<SessionStatus>('loading');

  const realtimeRef = useRef<RealtimeClient | null>(null);
  const selfConnRef = useRef<string | null>(null);
  const remoteRef = useRef<RemotePlayer[]>([]);
  // Set by the game screen so a server-requested move can open the right place.
  const relocateHandlerRef = useRef<((worldId: string | null) => void) | null>(null);
  const voiceAnchorRef = useRef<{
    x: number;
    z: number;
    location: string;
    zone?: string;
    floor?: number;
    room?: string | null;
  }>({ x: 0, z: 0, location: 'world', zone: 'city', floor: 1, room: null });
  const [socialAudio, setSocialAudio] = useState(loadSocialAudio);
  const voiceRef = useRef<VoiceManager | null>(null);
  if (!voiceRef.current) {
    voiceRef.current = new VoiceManager({
      sendSignal: (to, kind, data) =>
        realtimeRef.current?.sendVoiceSignal(to, kind, data) ?? false,
      onChange: () => publishVoiceRef.current(),
    });
  }

  /** Mirror the one shared voice state into React for every control surface. */
  const publishVoice = useCallback(() => {
    const controls = voiceControlsRef.current!;
    const manager = voiceRef.current;
    const snapshot = controls.snapshot();
    const status = manager?.status ?? 'off';
    const next: VoiceSnapshot = {
      status,
      range: snapshot.range,
      micMode: snapshot.micMode,
      sensitivity: snapshot.sensitivity,
      transmitting: snapshot.transmitting,
      muted: snapshot.muted,
      suspended: snapshot.suspended,
      indicator: microphoneIndicator(status, {
        range: snapshot.range,
        transmitting: snapshot.transmitting,
        muted: snapshot.muted,
        suspended: snapshot.suspended,
      }),
      devices: manager?.inputDevices ?? [],
      deviceId: manager?.activeDeviceId ?? '',
      userMuted: voiceMutedRef.current,
    };
    // Publishing runs from effect cleanups and media callbacks. Keep the old
    // object when nothing changed so those calls never schedule a re-render
    // (a fresh object each time fed a render → cleanup → publish loop).
    setVoice((prev) => (sameVoiceState(prev, next) ? prev : next));
  }, []);
  publishVoiceRef.current = publishVoice;

  /** Push the shared policy into the media layer, then republish to React. */
  const applyVoice = useCallback(() => {
    const controls = voiceControlsRef.current!;
    const manager = voiceRef.current;
    controls.setMicReady(manager?.status === 'ready');
    const snapshot = controls.snapshot();
    manager?.setRange(snapshot.range);
    manager?.setTransmitting(snapshot.transmitting);
    publishVoice();
  }, [publishVoice]);
  const applyVoiceRef = useRef(applyVoice);
  applyVoiceRef.current = applyVoice;

  /** Device always, account when signed in. Reconnects re-read the account copy. */
  const persistVoicePreferences = useCallback(() => {
    const preferences = voiceControlsRef.current!.preferences() as VoicePreferences;
    const serialized = JSON.stringify(preferences);
    try {
      localStorage.setItem(VOICE_PREFS_KEY, serialized);
    } catch {
      // Storage can be full or blocked; the session still uses the values.
    }
    if (serialized === voicePrefsMirrored.current) return;
    voicePrefsMirrored.current = serialized;
    if (statusRef.current !== 'online') {
      // Kept on the device until the next successful sign-in uploads it.
      voiceLocalDirty.current = true;
      return;
    }
    if (voiceSaveTimer.current) window.clearTimeout(voiceSaveTimer.current);
    voiceSaveTimer.current = window.setTimeout(() => {
      api
        .updateProfile({ voice: preferences })
        .then(() => {
          voiceLocalDirty.current = false;
        })
        .catch(() => {
          voiceLocalDirty.current = true;
        });
    }, 600);
  }, []);
  const saveTimers = useRef<Record<string, number>>({});
  const pendingSaves = useRef<Record<string, () => void>>({});
  const avatarTimer = useRef<number | null>(null);

  const loadSession = useCallback(async () => {
    const payload = await api.me();
    setMustChangePassword(Boolean(payload.mustChangePassword));
    setUser(payload.user);
    setProfile(payload.profile);
    setWallet(payload.wallet);
    try {
      setBank(payload.bank ?? (await api.bank()));
    } catch {
      setBank(null);
    }
    setInventory(payload.inventory);
    setOutfits(payload.outfits ?? []);
    setSuite(payload.suite);
    // Voice preferences: changes made offline win (they sync up), otherwise the
    // account copy wins. Restoring prefs never enables the microphone and never
    // clears a post-reconnect pause; transmission still waits for the player.
    const controls = voiceControlsRef.current!;
    if (payload.profile.voice && !voiceLocalDirty.current) {
      const prefs = normalizeVoicePreferences(payload.profile.voice);
      const wasSuspended = controls.suspended;
      controls.setRange(prefs.range);
      controls.setMicMode(prefs.micMode);
      controls.setSensitivity(prefs.sensitivity);
      if (wasSuspended) controls.suspended = true;
      voicePrefsMirrored.current = JSON.stringify(prefs);
      try {
        localStorage.setItem(VOICE_PREFS_KEY, voicePrefsMirrored.current);
      } catch {
        // Device storage is a convenience copy, not the source of truth online.
      }
      applyVoiceRef.current();
    } else if (payload.profile.voice && voiceLocalDirty.current) {
      const prefs = controls.preferences() as VoicePreferences;
      voicePrefsMirrored.current = '';
      api
        .updateProfile({ voice: prefs })
        .then(() => {
          voiceLocalDirty.current = false;
          voicePrefsMirrored.current = JSON.stringify(prefs);
        })
        .catch(() => {
          // Still dirty; the next change or sign-in retries.
        });
    }
    // Nothing is pending right after a fetch: the account and the screen agree.
    syncSeq.current += 1;
    setSyncState('synced');
    setSyncError(null);
  }, []);

  /** Re-read the server's main-world capability. Never opens the city on failure. */
  const loadWorldAccess = useCallback(async () => {
    try {
      const next = await api.worldAccess();
      worldAccessRef.current = next;
      setWorldAccess(next);
    } catch {
      worldAccessRef.current = DEFAULT_WORLD_ACCESS;
      setWorldAccess(DEFAULT_WORLD_ACCESS);
    }
  }, []);

  // The capability follows the account: signed in, guest or offline.
  useEffect(() => {
    if (status === 'loading') return;
    void loadWorldAccess();
  }, [status, loadWorldAccess]);

  // Restore an existing token on boot.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!getToken()) {
        if (guestToken && !guestRoomNumber) {
          writeGuestSession(null, null, null);
          setGuestToken(null); setGuestName(null); setGuestRoomNumber(null);
          if (!cancelled) setStatus('offline');
          return;
        }
        if (!cancelled) setStatus(guestToken ? 'guest' : 'offline');
        return;
      }
      try {
        await loadSession();
        if (!cancelled) setStatus('online');
      } catch (error) {
        if (cancelled) return;
        if (error instanceof ApiError && error.status === 401) {
          setToken(null);
          setStatus('offline');
        } else {
          setAuthError('Cannot reach the LoftLife server. You can play offline.');
          setStatus('offline');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadSession, guestToken, guestRoomNumber]);

  // Offline play never talks to the account mirror, so the HUD can say so.
  useEffect(() => {
    if (status === 'online') return;
    syncSeq.current += 1;
    setSyncState('local');
    setSyncError(null);
  }, [status]);

  // Realtime connection follows the signed-in state.
  useEffect(() => {
    if ((status !== 'online' && status !== 'guest') || (status === 'online' && !realtimeActive)) {
      setGuestLayoutReady(false);
      realtimeRef.current?.close();
      realtimeRef.current = null;
      setRemotePlayers([]);
      setConnection('idle');
      setShellState(null);
      setShellRejection(null);
      setElevatorCars([]);
      setElevatorResult(null);
      // No server, no voice: stop capturing and pause transmission. Preferences
      // stay on the device and sync on the next sign-in.
      voiceRef.current?.disable();
      voiceControlsRef.current?.suspend();
      applyVoiceRef.current();
      return;
    }
    const token = status === 'guest' ? guestToken : getToken();
    if (!token) return;

    const client = new RealtimeClient({
      token,
      place: { kind: 'city' },
      avatar: null,
      onStatus: setConnection,
      onReady: ({ instance: info, you, players, guestLayouts: layouts, doors }) => {
        selfConnRef.current = you.connId;
        setInstance(info);
        setGuestLayouts(layouts ?? []);
        setDoorStates(
          Object.fromEntries(((doors ?? []) as DoorUpdate[]).map((door) => [door.id, door]))
        );
        setGuestLayoutReady(true);
        if (pendingWorldRef.current) {
          const worldId = pendingWorldRef.current;
          pendingWorldRef.current = null;
          realtimeRef.current?.switchPlace({ kind: 'world', worldId });
        }
        setRemotePlayers(players.filter((player) => player.connId !== you.connId));
        setShellState(null);
        setShellRejection(null);
        setElevatorCars([]);
        setElevatorResult(null);
        setTransitVehicles([]);
        setRiding(null);
        setTaxiTrip(null);
        setTravel(null);
        if (status === 'online') api
          .party()
          .then((state) => {
            setParty(state.party);
            setPartyInvites(state.invites);
          })
          .catch(() => {
            // Party state simply stays empty until the next action.
          });
      },
      onDoor: (door) => {
        setDoorStates((current) => ({ ...current, [door.id]: door }));
      },
      onDoorError: (code, message, doorId) => {
        setDoorError({ code, message, doorId });
      },
      onFixture: (fixture) => {
        setFixtureEvent((current) => ({ ...fixture, id: (current?.id ?? 0) + 1 }));
      },
      onRoomLayout: (layout) => {
        setRoomLayoutEvent((current) => ({ ...layout, id: (current?.id ?? 0) + 1 }));
      },
      onGuestLayout: (layout) => {
        setGuestLayouts((prev) => {
          const without = prev.filter((entry) => entry.userId !== layout.userId);
          if (layout.reset) return without;
          return [...without, layout];
        });
      },
      onShellState: (state) => {
        setShellState(state);
        setShellRejection(null);
        // A door transition carries its own landing point. The 3D scene applies
        // it so the player stands just inside the door they used.
        if (state.spawn) setShellSpawn({ ...state.spawn, id: Date.now() });
      },
      onShell: (event) => {
        // Keep the room chip live for everyone already inside: a join updates
        // the count, and a leave from this room lowers it. The transitioner's
        // own state arrives as the authoritative `shell_state`.
        setShellState((current) => {
          if (!current) return current;
          if (event.connId === selfConnRef.current) {
            return {
              ...current,
              shell: event.shell ?? current.shell,
              name: event.name ?? current.name,
              count: event.count ?? current.count,
              capacity: event.capacity ?? current.capacity,
            };
          }
          if (event.shell && event.shell === current.shell && Number.isFinite(event.count)) {
            return {
              ...current,
              count: Number(event.count),
              capacity: event.capacity ?? current.capacity,
            };
          }
          if (!event.shell && event.from === current.shell) {
            return { ...current, count: Math.max(1, current.count - 1) };
          }
          return current;
        });
      },
      onElevatorState: (cars) => {
        // Dev probe: proves the browser receives lift snapshots, not just the
        // gateway. Read with `window.__liftRx`.
        if (import.meta.env.DEV) {
          const probe = window as unknown as { __liftRx?: number; __liftCars?: unknown };
          probe.__liftRx = (probe.__liftRx ?? 0) + 1;
          probe.__liftCars = cars;
        }
        setElevatorCars(cars);
      },
      onElevatorResult: (result) => {
        setElevatorResult(result);
        if (!result.ok && result.message) setChatError(result.message);
      },
      onShellRejected: (code, message, shellId) => {
        setShellRejection({ shell: shellId, message, at: Date.now() });
        setChatError(message || (code === 'shell_full' ? 'That room is full.' : 'You cannot enter that room.'));
      },
      onSnapshot: (players, _instanceId, vehicles) => {
        const self = selfConnRef.current;
        setRemotePlayers(players.filter((player) => player.connId !== self));
        setInstance((current) => {
          if (!current) return current;
          const includesSelf = Boolean(self) && players.some((player) => player.connId === self);
          const count = includesSelf ? players.length : players.length + 1;
          return { ...current, count: Math.max(1, count) };
        });
        setTransitVehicles(vehicles);
        const me = players.find((player) => player.connId === self);
        if (self && me && !me.riding) {
          setRiding((current) => (current ? null : current));
        }
      },
      onJoin: (player) => {
        if (player.connId === selfConnRef.current) return;
        setRemotePlayers((prev) =>
          prev.some((entry) => entry.connId === player.connId) ? prev : [...prev, player]
        );
        setInstance((prev) => (prev ? { ...prev, count: prev.count + 1 } : prev));
      },
      onAppearance: (connId, avatar) => {
        setRemotePlayers((prev) =>
          prev.map((player) => (player.connId === connId ? { ...player, avatar } : player))
        );
      },
      onLeave: (connId) => {
        setRemotePlayers((prev) => prev.filter((player) => player.connId !== connId));
        setInstance((info) => (info ? { ...info, count: Math.max(1, info.count - 1) } : info));
      },
      onRelocate: (info) => {
        const handler = relocateHandlerRef.current;
        if (info.kind === 'world' && info.worldId) {
          if (handler) handler(info.worldId);
          else setChatError('That world is not available from here.');
          return;
        }
        // Target is TheCity: leave any player world first.
        handler?.(null);
      },
      onChat: (chat) => {
        setMessages((prev) => [...prev.slice(-119), chat]);
      },
      onParty: (nextParty, invites) => {
        setParty(nextParty);
        setPartyInvites(invites);
      },
      onVoice: (signal) => {
        void voiceRef.current?.handleSignal(signal);
      },
      onTransit: ({ riding: nextRiding, vehicles, exited, taxi, taxiArrived }) => {
        setTransitVehicles(vehicles);
        setRiding(nextRiding);
        if (taxi) {
          setTaxiTrip((previous) => ({
            ...taxi,
            destinations: taxi.destinations?.length
              ? taxi.destinations
              : previous?.destinations ?? [],
          }));
        }
        if (taxiArrived) setTaxiTrip(null);
        if (!nextRiding && !taxi) setTaxiTrip(null);
        if (exited) {
          setTransitExit({ ...exited, label: exited.label ?? null, at: Date.now() });
          setChatError(`You stepped off at ${exited.label ?? 'the stop'}`);
        }
      },
      onTravel: (event) => setTravel(event),
      onHotel: (event) => setHotelEvent(event),
      onMedia: (device) => {
        const record = device as unknown as MediaDeviceRecord;
        if (!record?.deviceId) return;
        const next = { ...mediaRef.current, [record.deviceId]: { ...record, receivedAt: Date.now() } };
        mediaRef.current = next;
        setMediaDevices(next);
      },
      onMediaSnapshot: (spaceId, devices) => {
        const next = { ...mediaRef.current };
        for (const key of Object.keys(next)) {
          if (next[key]?.spaceId === spaceId) delete next[key];
        }
        for (const device of devices) {
          const record = device as unknown as MediaDeviceRecord;
          if (!record?.deviceId) continue;
          next[record.deviceId] = { ...record, receivedAt: Date.now() };
        }
        mediaRef.current = next;
        setMediaDevices(next);
      },
      onMediaError: (_code, message, spaceId) => {
        setMediaError(message);
        if (spaceId) realtimeRef.current?.sendMedia({ action: 'sync', spaceId, source: 'youtube' });
      },
      onError: (code, message) => {
        // Only the explicit expiry/revocation response invalidates a guest token.
        // A transient generic auth failure must not erase a first-time visitor's
        // persisted session and bounce them back to the landing screen.
        if (status === 'guest' && code === 'guest_expired') {
          writeGuestSession(null, null, null);
          setGuestToken(null); setGuestName(null); setGuestRoomNumber(null); setStatus('offline');
        }
        setChatError(message);
      },
    });
    realtimeRef.current = client;
    client.connect();

    return () => {
      client.close();
      realtimeRef.current = null;
    };
  }, [status, guestToken, realtimeActive]);

  // Transit routes are public, server-owned data (also consumed by a future
  // Unity client), so they are fetched once on boot.
  useEffect(() => {
    api
      .transit()
      .then((result) => {
        setTransitLines(result.lines ?? []);
        setTransitTaxis(result.taxis ?? []);
        setTransitHubs(result.hubs ?? []);
      })
      .catch(() => {
        // Without routes the transit prompt simply never appears.
      });
  }, []);

  useEffect(() => {
    remoteRef.current = remotePlayers;
  }, [remotePlayers]);

  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // A dropped socket stops transmission without changing the selected range or
  // microphone mode. Reconnecting never resumes voice by itself: the next mic
  // action does.
  const connectionRef = useRef<ConnectionStatus>('idle');
  useEffect(() => {
    const previous = connectionRef.current;
    connectionRef.current = connection;
    if (connection === 'reconnecting' || connection === 'offline') {
      if (previous === 'connected') {
        voiceControlsRef.current?.suspend();
        applyVoice();
      }
    }
  }, [connection, applyVoice]);

  // Held microphone states never survive the window losing focus.
  useEffect(() => {
    const release = () => {
      voiceControlsRef.current?.releaseMicrophone();
      applyVoice();
    };
    window.addEventListener('blur', release);
    return () => window.removeEventListener('blur', release);
  }, [applyVoice]);

  // Voice activation: the shared sensitivity threshold decides when speech
  // opens the microphone, for phones and desktops alike.
  useEffect(() => {
    if (voice.status !== 'ready' || voice.micMode !== 'voice-activation') {
      voiceControlsRef.current?.setSpeaking(false);
      applyVoice();
      return;
    }
    const threshold = sensitivityToThreshold(voice.sensitivity);
    const timer = window.setInterval(() => {
      const controls = voiceControlsRef.current!;
      const manager = voiceRef.current;
      if (!manager) return;
      const before = controls.transmission.transmitting;
      controls.setSpeaking(manager.getLevel() >= threshold);
      const after = controls.transmission.transmitting;
      manager.setTransmitting(after);
      if (before !== after) publishVoice();
    }, 100);
    return () => window.clearInterval(timer);
  }, [voice.status, voice.micMode, voice.sensitivity, applyVoice, publishVoice]);

  // Reconcile voice peers with nearby players a few times per second.
  useEffect(() => {
    if (status !== 'online') return;
    const timer = window.setInterval(() => {
      const voice = voiceRef.current;
      if (!voice?.enabled) return;
      voice.sync(remoteRef.current, {
        selfConnId: selfConnRef.current,
        x: voiceAnchorRef.current.x,
        z: voiceAnchorRef.current.z,
        location: voiceAnchorRef.current.location,
        zone: voiceAnchorRef.current.zone,
        floor: voiceAnchorRef.current.floor,
        room: voiceAnchorRef.current.room,
      });
    }, 400);
    return () => window.clearInterval(timer);
  }, [status]);

  // Presence counter for the city HUD. Guests are in the same city instance.
  useEffect(() => {
    if (status !== 'online' && status !== 'guest') return;
    let cancelled = false;
    const poll = async () => {
      try {
        const snapshot = await api.presence();
        if (!cancelled) setPresenceOnline(snapshot.online);
      } catch {
        // Presence is cosmetic; a failed poll is not an error state.
      }
    };
    poll();
    const timer = window.setInterval(poll, 5_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [status]);

  // Flush any debounced save when the tab goes away.
  useEffect(() => {
    const flush = () => {
      for (const [key, save] of Object.entries(pendingSaves.current)) {
        if (saveTimers.current[key]) {
          window.clearTimeout(saveTimers.current[key]);
          delete saveTimers.current[key];
        }
        save();
      }
      pendingSaves.current = {};
    };
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, []);

  const startGuest = useCallback(async (displayName: string) => {
    setAuthBusy(true); setAuthError(null);
    try {
      const result = await api.createGuestSession(displayName);
      setToken(null);
      writeGuestSession(result.token, result.guest.displayName, result.guest.roomNumber);
      setGuestToken(result.token); setGuestName(result.guest.displayName); setGuestRoomNumber(result.guest.roomNumber);
      setUser(null); setProfile(null); setWallet(EMPTY_WALLET); setInventory([]); setSuite(null);
      setParty(null); setPartyInvites([]); setMessages([]);
      pendingWorldRef.current = null; setRealtimeActive(true);
      setStatus('guest');
    } catch (error) {
      setAuthError(messageOf(error));
      throw error;
    } finally { setAuthBusy(false); }
  }, []);

  const publishGuestLayout = useCallback<SessionValue['publishGuestLayout']>((payload) => {
    return realtimeRef.current?.sendGuestLayout(payload) ?? false;
  }, []);

  const sendFixture = useCallback<SessionValue['sendFixture']>((payload) => {
    return realtimeRef.current?.sendFixture(payload) ?? false;
  }, []);

  const publishRoomLayout = useCallback<SessionValue['publishRoomLayout']>((payload) => {
    return realtimeRef.current?.sendRoomLayout(payload) ?? false;
  }, []);

  const endGuest = useCallback(async () => {
    const token = guestToken;
    realtimeRef.current?.sendGuestLayout({ reset: true });
    setGuestLayouts([]);
    setGuestLayoutReady(false);
    setRealtimeActive(false); pendingWorldRef.current = null;
    realtimeRef.current?.close(); realtimeRef.current = null;
    if (token) { try { await api.revokeGuestSession(token); } catch { /* Expiry still bounds the token. */ } }
    writeGuestSession(null, null, null);
    setGuestToken(null); setGuestName(null); setGuestRoomNumber(null);
    setRemotePlayers([]); setMessages([]); setInstance(null); setConnection('idle');
    setParty(null); setPartyInvites([]); setChatOpenState(false);
    setStatus('offline');
  }, [guestToken]);

  const login = useCallback(async (identifier: string, password: string) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      realtimeRef.current?.sendGuestLayout({ reset: true });
      const result = await api.login({ identifier, password });
      writeGuestSession(null, null, null); setGuestToken(null); setGuestName(null); setGuestRoomNumber(null);
      setGuestLayouts([]);
      setGuestLayoutReady(false);
      setToken(result.token);
      setMustChangePassword(Boolean(result.mustChangePassword));
      await loadSession();
      setStatus('online');
    } catch (error) {
      setAuthError(messageOf(error));
    } finally {
      setAuthBusy(false);
    }
  }, [loadSession]);

  const changePassword = useCallback(async (password: string) => {
    setAuthBusy(true); setAuthError(null);
    try {
      const result = await api.changePassword(password);
      setToken(result.token);
      setMustChangePassword(false);
      await loadSession();
    } catch (error) { setAuthError(messageOf(error)); throw error; }
    finally { setAuthBusy(false); }
  }, [loadSession]);

  const register = useCallback<SessionValue['register']>(
    async (payload) => {
      setAuthBusy(true);
      setAuthError(null);
      try {
        const result = await api.register({ ...payload, avatar: payload.avatar ?? DEFAULT_AVATAR });
        writeGuestSession(null, null, null); setGuestToken(null); setGuestName(null); setGuestRoomNumber(null);
        setToken(result.token);
        await loadSession();
        setJustRegistered(true);
        setStatus('online');
      } catch (error) {
        setAuthError(messageOf(error));
      } finally {
        setAuthBusy(false);
      }
    },
    [loadSession]
  );

  const continueOffline = useCallback(() => {
    setAuthError(null);
    setStatus('offline');
  }, []);

  const clearJustRegistered = useCallback(() => setJustRegistered(false), []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Signing out locally is what matters.
    }
    setToken(null);
    setRealtimeActive(false); pendingWorldRef.current = null;
    realtimeRef.current?.close();
    realtimeRef.current = null;
    setUser(null);
    setProfile(null);
    setWallet(EMPTY_WALLET);
    setBank(null);
    setInventory([]);
    setOutfits([]);
    setSuite(null);
    setRemotePlayers([]);
    setMessages([]);
    setParty(null);
    setPartyInvites([]);
    setTransitVehicles([]);
    setRiding(null);
    setChatOpenState(false);
    voiceRef.current?.disable();
    voiceControlsRef.current?.suspend();
    applyVoice();
    syncSeq.current += 1;
    setSyncState('local');
    setSyncError(null);
    // Signing out returns to the on-device character instead of a wall.
    setStatus('offline');
  }, []);

  const refresh = useCallback(async () => {
    try {
      await loadSession();
    } catch (error) {
      setChatError(messageOf(error));
    }
  }, [loadSession]);

  const buy = useCallback(
    async (catalogId: string, paymentMethod: 'wallet' | 'card' = 'wallet') => {
      const key = `buy_${catalogId}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      const result = await api.purchase(catalogId, key, paymentMethod);
      setWallet(result.wallet);
      setInventory(result.inventory);
      if (paymentMethod !== 'wallet') setBank(await api.bank());
      return result;
    },
    []
  );

  const depositBank = useCallback(async (currency: CurrencyCode, amount: number, atmId?: string) => {
    const key = `deposit_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const result = await api.bankDeposit({ currency, amount, atmId, idempotencyKey: key });
    setWallet(result.wallet);
    setBank(result);
  }, []);

  const withdrawBank = useCallback(async (currency: CurrencyCode, amount: number, atmId?: string) => {
    const key = `withdraw_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const result = await api.bankWithdraw({ currency, amount, atmId, idempotencyKey: key });
    setWallet(result.wallet);
    setBank(result);
  }, []);

  const transfer = useCallback(async (handle: string, currency: CurrencyCode, amount: number, note?: string) => {
    const key = `pay_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 9)}`;
    const result = await api.transfer({ handle, currency, amount, note, idempotencyKey: key });
    setWallet(result.wallet);
    return result.wallet;
  }, []);

  const makeover = useCallback(async (avatar: AvatarConfig) => {
    const key = `makeover_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    const result = await api.characterMakeover(avatar, key);
    setProfile(result.profile);
    setWallet(result.wallet);
    // The saved profile already carries the new body, so the gateway
    // re-broadcasts it and nobody has to reconnect to see the makeover.
    realtimeRef.current?.sendAppearance();
    return result;
  }, []);

  const saveOutfit = useCallback(async (name: string, config: OutfitConfig) => {
    const saved = await api.saveOutfit(name, config);
    setOutfits((current) => [saved, ...current]);
    return saved;
  }, []);

  const renameOutfit = useCallback(async (id: string, name: string) => {
    const saved = await api.renameOutfit(id, name);
    setOutfits((current) => current.map((outfit) => (outfit.id === id ? saved : outfit)));
    return saved;
  }, []);

  const deleteOutfit = useCallback(async (id: string) => {
    await api.deleteOutfit(id);
    setOutfits((current) => current.filter((outfit) => outfit.id !== id));
  }, []);

  const claimDaily = useCallback(async () => {
    try {
      const result = await api.claimDaily();
      setWallet(result.wallet);
      return result.wallet;
    } catch (error) {
      setChatError(messageOf(error));
      return null;
    }
  }, []);

  // Every write bumps a sequence so a slow response from an older edit cannot
  // overwrite the status of a newer one.
  const beginSync = useCallback(() => {
    syncSeq.current += 1;
    setSyncState('saving');
    return syncSeq.current;
  }, []);

  const finishSync = useCallback((seq: number, error?: unknown) => {
    if (seq !== syncSeq.current) return;
    if (error) {
      setSyncState('error');
      setSyncError(messageOf(error));
    } else {
      setSyncState('synced');
      setSyncError(null);
    }
  }, []);

  const scheduleSave = useCallback((key: string, run: () => void) => {
    pendingSaves.current[key] = run;
    if (saveTimers.current[key]) window.clearTimeout(saveTimers.current[key]);
    saveTimers.current[key] = window.setTimeout(() => {
      delete saveTimers.current[key];
      const save = pendingSaves.current[key];
      delete pendingSaves.current[key];
      save?.();
    }, 1200);
  }, []);

  const saveRoomState = useCallback(
    (payload: RoomStatePayload) => {
      if (status !== 'online') return;
      const seq = beginSync();
      scheduleSave('suite', () => {
        api
          .saveSuite(payload)
          .then((saved) => {
            setSuite((prev) => (prev ? { ...prev, ...saved } : prev));
            finishSync(seq);
          })
          .catch((error) => {
            setChatError(`Room not saved: ${messageOf(error)}`);
            finishSync(seq, error);
          });
      });
    },
    [status, scheduleSave, beginSync, finishSync]
  );

  const saveWorldState = useCallback(
    (worldId: string, payload: RoomStatePayload) => {
      if (status !== 'online') return;
      const seq = beginSync();
      scheduleSave(`world:${worldId}`, () => {
        api
          .saveWorldState(worldId, payload)
          .then(() => finishSync(seq))
          .catch((error) => {
            setChatError(`World not saved: ${messageOf(error)}`);
            finishSync(seq, error);
          });
      });
    },
    [status, scheduleSave, beginSync, finishSync]
  );

  const saveAvatar = useCallback(
    (avatar: AvatarConfig) => {
      if (status !== 'online') return;
      const seq = beginSync();
      if (avatarTimer.current) window.clearTimeout(avatarTimer.current);
      avatarTimer.current = window.setTimeout(() => {
        api
          .updateProfile({ avatar })
          .then((next) => {
            setProfile(next);
            // The saved profile is now authoritative; tell the instance so
            // every nearby player rebuilds this character without a reconnect.
            realtimeRef.current?.sendAppearance();
            finishSync(seq);
          })
          .catch((error) => {
            setChatError(`Outfit not saved: ${messageOf(error)}`);
            finishSync(seq, error);
          });
      }, 700);
    },
    [status, beginSync, finishSync]
  );

  const sendMedia = useCallback((command: MediaCommand) => {
    if (command.action === 'sync') {
      realtimeRef.current?.sendMedia(command as unknown as Record<string, unknown>);
      return;
    }
    const nowMs = Date.now();
    const result = runMediaCommand({
      state: command.deviceId ? mediaRef.current[command.deviceId] ?? null : null,
      command,
      actor: {
        userId: user?.id || 'local',
        name: profile?.displayName || guestName || 'You',
        now: nowMs,
        recent: mediaRecentRef.current,
      },
      access: { access: 'private', allowed: true },
    });
    if (!result.ok) {
      setMediaError(result.error);
      return;
    }
    if ('sync' in result) return;
    if (Array.isArray(result.recent)) mediaRecentRef.current = result.recent;
    setMediaError(null);
    const view = { ...result.state, receivedAt: nowMs } as MediaDeviceRecord;
    const next = { ...mediaRef.current, [view.deviceId]: view };
    mediaRef.current = next;
    setMediaDevices(next);
    realtimeRef.current?.sendMedia(command as unknown as Record<string, unknown>);
  }, [guestName, profile?.displayName, user?.id]);

  const syncMedia = useCallback((spaceId: string) => {
    realtimeRef.current?.sendMedia({ action: 'sync', spaceId, source: 'youtube' });
  }, []);

  const clearMediaError = useCallback(() => setMediaError(null), []);

  const sendChat = useCallback((chat: ChatScope) => {
    setChatError(null);
    if (status === 'guest' && !['city', 'local'].includes(chat.scope)) {
      setChatError('Guest visitors can only use public city and nearby chat.');
      return false;
    }
    return realtimeRef.current?.sendChat(chat) ?? false;
  }, [status]);

  /** Friend/party join through the canonical instance resolver. */
  const joinPlayer = useCallback(
    (handle: string) => {
      if (status !== 'online' || !handle) return false;
      return realtimeRef.current?.joinFriend(handle) ?? false;
    },
    [status]
  );

  const setPose = useCallback<SessionValue['setPose']>((pose) => {
    const audible = rangeToAudibleMode(voiceControlsRef.current?.range ?? 'off');
    realtimeRef.current?.setPose({
      ...pose,
      // Range Off stops advertising voice, so nearby players drop the peer.
      voice: (voiceRef.current?.enabled ?? false) && audible !== 'off',
      voiceMode: audible === 'off' ? 'say' : audible,
    });
  }, []);

  const enterShell = useCallback((shellId: string | null, doorId?: string | null) => {
    return realtimeRef.current?.enterShell(shellId, doorId) ?? false;
  }, []);

  const exitShell = useCallback(() => {
    return realtimeRef.current?.exitShell() ?? false;
  }, []);

  const clearShellRejection = useCallback(() => setShellRejection(null), []);

  const sendElevator = useCallback<SessionValue['sendElevator']>((payload) => {
    return realtimeRef.current?.sendElevator(payload) ?? false;
  }, []);

  const clearElevatorResult = useCallback(() => setElevatorResult(null), []);

  const enterCity = useCallback(() => {
    // This is the shared transport: it also carries hotel, hallway and room
    // presence. The main world itself is gated by `worldAccess` on the client
    // and by the gateway on every world pose and journey.
    pendingWorldRef.current = null;
    setRealtimeActive(true);
    realtimeRef.current?.switchPlace({ kind: 'city' });
    return worldAccessRef.current.allowed;
  }, []);

  const clearWorldAccessError = useCallback(() => setWorldAccessError(null), []);

  const exitCity = useCallback(() => {
    setRealtimeActive(false); pendingWorldRef.current = null;
    realtimeRef.current?.close(); realtimeRef.current = null;
    setRemotePlayers([]); setMessages([]); setInstance(null); setConnection('idle');
    setParty(null); setPartyInvites([]);     setTransitVehicles([]);
    setRiding(null);
    setTaxiTrip(null);
    setTransitExit(null);
    setTravel(null);
    voiceRef.current?.disable(); applyVoice();
  }, [applyVoice]);

  const enterWorld = useCallback(async (worldId: string) => {
    if (status === 'guest') { setChatError('Guest visitors can only explore TheCity.'); return; }
    await api.worldEntry(worldId);
    if (realtimeRef.current) realtimeRef.current.switchPlace({ kind: 'world', worldId });
    else { pendingWorldRef.current = worldId; setRealtimeActive(true); }
  }, [status]);

  const setRelocateHandler = useCallback(
    (handler: ((worldId: string | null) => void) | null) => {
      relocateHandlerRef.current = handler;
    },
    []
  );

  const clearChatError = useCallback(() => setChatError(null), []);

  const partyAction = useCallback<SessionValue['partyAction']>((action, data) => {
    setChatError(null);
    if (status === 'guest') { setChatError('Guest visitors cannot use parties.'); return false; }
    return realtimeRef.current?.partyAction(action, data) ?? false;
  }, [status]);

  const ringDoorbell = useCallback((roomNumber: string) => {
    return realtimeRef.current?.ringDoorbell(roomNumber) ?? false;
  }, []);
  const answerDoorbell = useCallback((requestId: string, accept: boolean) => {
    return realtimeRef.current?.answerDoorbell(requestId, accept) ?? false;
  }, []);
  const cancelDoorbell = useCallback((requestId: string) => {
    return realtimeRef.current?.cancelDoorbell(requestId) ?? false;
  }, []);
  const clearHotelEvent = useCallback(() => setHotelEvent(null), []);

  const boardTransit = useCallback((lineId: string, stopId: string) => {
    return realtimeRef.current?.boardTransit(lineId, stopId) ?? false;
  }, []);

  const hailTaxi = useCallback((vehicleId: string) => {
    return realtimeRef.current?.hailTaxi(vehicleId) ?? false;
  }, []);

  const chooseTaxiDestination = useCallback((destinationId: string) => {
    return realtimeRef.current?.chooseTaxiDestination(destinationId) ?? false;
  }, []);

  const exitTransit = useCallback(() => {
    return realtimeRef.current?.exitTransit() ?? false;
  }, []);

  const startJourney = useCallback((mode: 'rail' | 'air', destinationId: string) => {
    return realtimeRef.current?.startJourney(mode, destinationId) ?? false;
  }, []);

  const cancelJourney = useCallback(() => {
    return realtimeRef.current?.cancelJourney() ?? false;
  }, []);

  const clearTravel = useCallback(() => setTravel(null), []);
  const clearTransitExit = useCallback(() => setTransitExit(null), []);

  const setVoiceAnchor = useCallback<SessionValue['setVoiceAnchor']>((anchor) => {
    voiceAnchorRef.current = anchor;
    voiceRef.current?.setAnchor(anchor);
  }, []);

  // Mute/volume choices are local, survive reloads and never reach the server.
  useEffect(() => {
    voiceRef.current?.setMutedUsers(socialAudio.muted);
    voiceRef.current?.setUserVolumes(socialAudio.volumes);
    try {
      localStorage.setItem(SOCIAL_AUDIO_KEY, JSON.stringify(socialAudio));
    } catch {
      // Private mode keeps the choices for this session only.
    }
  }, [socialAudio]);

  const togglePlayerMute = useCallback((userId: string) => {
    if (!userId) return;
    setSocialAudio((previous) => ({
      ...previous,
      muted: previous.muted.includes(userId)
        ? previous.muted.filter((id) => id !== userId)
        : [...previous.muted, userId],
    }));
  }, []);

  const setPlayerVolume = useCallback((userId: string, volume: number) => {
    if (!userId) return;
    const value = Math.max(0, Math.min(1, Number(volume) || 0));
    setSocialAudio((previous) => ({
      ...previous,
      volumes: { ...previous.volumes, [userId]: value },
    }));
  }, []);

  const enableVoice = useCallback<SessionValue['enableVoice']>(async () => {
    if (status === 'guest') return 'off';
    // Turning the microphone on is an explicit action, so it also clears a
    // post-reconnect pause and any HUD mute. Voice Range Off still blocks
    // transmission.
    voiceMutedRef.current = false;
    voiceControlsRef.current!.suspended = false;
    await voiceRef.current?.enable();
    applyVoice();
    return voiceRef.current?.status ?? 'off';
  }, [applyVoice, status]);

  const disableVoice = useCallback(() => {
    voiceRef.current?.disable();
    applyVoice();
  }, [applyVoice]);

  const cycleVoiceRange = useCallback<SessionValue['cycleVoiceRange']>(() => {
    const next = voiceControlsRef.current!.cycleRange();
    applyVoice();
    persistVoicePreferences();
    return next;
  }, [applyVoice, persistVoicePreferences]);

  const setVoiceRange = useCallback(
    (range: VoiceRangeSetting) => {
      voiceControlsRef.current!.setRange(range);
      applyVoice();
      persistVoicePreferences();
    },
    [applyVoice, persistVoicePreferences]
  );

  const setVoiceSensitivity = useCallback(
    (value: number) => {
      voiceControlsRef.current!.setSensitivity(value);
      applyVoice();
      persistVoicePreferences();
    },
    [applyVoice, persistVoicePreferences]
  );

  const setMicMode = useCallback(
    (mode: MicrophoneMode) => {
      voiceControlsRef.current!.setMicMode(mode);
      applyVoice();
      persistVoicePreferences();
    },
    [applyVoice, persistVoicePreferences]
  );

  /**
   * One microphone control press. Requests permission on first use (an explicit
   * player action), then applies the selected mode's semantics.
   */
  /**
   * Mute/unmute the microphone. Muting suspends the shared voice policy, which
   * clears any held/toggled state, so no mode keeps transmitting behind a
   * muted badge.
   */
  const setVoiceMuted = useCallback(
    (muted: boolean) => {
      const controls = voiceControlsRef.current!;
      voiceMutedRef.current = muted;
      if (muted) controls.suspend();
      else controls.suspended = false;
      applyVoice();
    },
    [applyVoice]
  );

  const pressMicrophone = useCallback<SessionValue['pressMicrophone']>(async () => {
    if (status === 'guest') return;
    const controls = voiceControlsRef.current!;
    // Range Off blocks voice in every mode, so do not even ask for the mic.
    if (controls.range === 'off') {
      publishVoice();
      return;
    }
    controls.pressMicrophone();
    applyVoice();
    if (voiceRef.current?.status !== 'ready') {
      await voiceRef.current?.enable();
      applyVoice();
    }
  }, [applyVoice, publishVoice, status]);

  const releaseMicrophone = useCallback(() => {
    voiceControlsRef.current?.releaseMicrophone();
    applyVoice();
  }, [applyVoice]);

  const setVoiceInputDevice = useCallback<SessionValue['setVoiceInputDevice']>(
    async (deviceId: string) => {
      const ok = (await voiceRef.current?.setInputDevice(deviceId)) ?? false;
      publishVoice();
      return ok;
    },
    [publishVoice]
  );

  const getVoiceLevel = useCallback(() => voiceRef.current?.getLevel() ?? 0, []);

  // Door actions are optimistic only in the sense that the menu closes; the
  // state itself always comes back from the authority as a `door` message.
  const sendDoorAction = useCallback<SessionValue['sendDoorAction']>((doorId, action) => {
    const sent = realtimeRef.current?.sendDoorAction(doorId, action) ?? false;
    if (!sent) {
      // The app now applies permitted actions locally while the socket is down,
      // so this is a status note rather than a refusal.
      setDoorError({
        code: 'offline',
        message: 'Offline · door control applies on this device until TheCity reconnects.',
        doorId,
      });
    }
    return sent;
  }, []);
  const clearDoorError = useCallback(() => setDoorError(null), []);

  const setChatOpen = useCallback((open: boolean) => setChatOpenState(open), []);
  const toggleChat = useCallback(() => setChatOpenState((open) => !open), []);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      guestName,
      guestRoomNumber,
      guestLayouts,
      doorStates,
      doorError,
      clearDoorError,
      sendDoorAction,
      guestLayoutReady,
      fixtureEvent,
      sendFixture,
      roomLayoutEvent,
      publishRoomLayout,
      publishGuestLayout,
      startGuest,
      endGuest,
      exitCity,
      user,
      profile,
      wallet,
      transfer,
      bank,
      inventory,
      outfits,
      suite,
      authError,
      authBusy,
      mustChangePassword,
      changePassword,
      justRegistered,
      syncState,
      syncError,
      connection,
      instance,
      remotePlayers,
      messages,
      chatError,
      presenceOnline,
      party,
      partyInvites,
      hotelEvent,
      transitLines,
      transitVehicles,
      transitTaxis,
      transitHubs,
      riding,
      taxiTrip,
      transitExit,
      travel,
      voice,
      chatOpen,
      login,
      register,
      continueOffline,
      clearJustRegistered,
      logout,
      refresh,
      buy,
      depositBank,
      withdrawBank,
      makeover,
      saveOutfit,
      renameOutfit,
      deleteOutfit,
      claimDaily,
      saveRoomState,
      saveWorldState,
      saveAvatar,
      sendChat,
      mediaDevices,
      mediaError,
      sendMedia,
      syncMedia,
      clearMediaError,
      setPose,
      shellState,
      shellRejection,
      clearShellRejection,
      enterShell,
      exitShell,
      shellSpawn,
      elevatorCars,
      elevatorResult,
      clearElevatorResult,
      sendElevator,
      enterCity,
      worldAccess,
      worldAccessError,
      clearWorldAccessError,
      refreshWorldAccess: loadWorldAccess,
      enterWorld,
      setRelocateHandler,
      clearChatError,
      partyAction,
      joinPlayer,
      mutedPlayers: socialAudio.muted,
      playerVolumes: socialAudio.volumes,
      togglePlayerMute,
      setPlayerVolume,
      boardTransit,
      hailTaxi,
      chooseTaxiDestination,
      exitTransit,
      startJourney,
      cancelJourney,
      clearTravel,
      clearTransitExit,
      ringDoorbell,
      answerDoorbell,
      cancelDoorbell,
      clearHotelEvent,
      setVoiceAnchor,
      enableVoice,
      disableVoice,
      cycleVoiceRange,
      setVoiceRange,
      setVoiceSensitivity,
      setMicMode,
      setVoiceMuted,
      pressMicrophone,
      releaseMicrophone,
      setVoiceInputDevice,
      getVoiceLevel,
      setChatOpen,
      toggleChat,
    }),
    [
      status,
      guestName,
      guestRoomNumber,
      guestLayouts,
      doorStates,
      doorError,
      clearDoorError,
      sendDoorAction,
      guestLayoutReady,
      fixtureEvent,
      sendFixture,
      roomLayoutEvent,
      publishRoomLayout,
      publishGuestLayout,
      startGuest,
      endGuest,
      exitCity,
      user,
      profile,
      wallet,
      bank,
      inventory,
      outfits,
      suite,
      authError,
      authBusy,
      mustChangePassword,
      changePassword,
      justRegistered,
      syncState,
      syncError,
      connection,
      instance,
      remotePlayers,
      messages,
      chatError,
      presenceOnline,
      party,
      partyInvites,
      hotelEvent,
      transitLines,
      transitVehicles,
      transitTaxis,
      transitHubs,
      riding,
      taxiTrip,
      transitExit,
      travel,
      voice,
      chatOpen,
      login,
      register,
      continueOffline,
      clearJustRegistered,
      logout,
      refresh,
      buy,
      depositBank,
      withdrawBank,
      makeover,
      saveOutfit,
      renameOutfit,
      deleteOutfit,
      claimDaily,
      saveRoomState,
      saveWorldState,
      saveAvatar,
      sendChat,
      mediaDevices,
      mediaError,
      sendMedia,
      syncMedia,
      clearMediaError,
      setPose,
      shellState,
      shellRejection,
      clearShellRejection,
      enterShell,
      exitShell,
      shellSpawn,
      elevatorCars,
      elevatorResult,
      clearElevatorResult,
      sendElevator,
      enterCity,
      enterWorld,
      setRelocateHandler,
      clearChatError,
      partyAction,
      joinPlayer,
      socialAudio,
      togglePlayerMute,
      setPlayerVolume,
      boardTransit,
      hailTaxi,
      chooseTaxiDestination,
      exitTransit,
      startJourney,
      cancelJourney,
      clearTravel,
      clearTransitExit,
      ringDoorbell,
      answerDoorbell,
      cancelDoorbell,
      clearHotelEvent,
      setVoiceAnchor,
      enableVoice,
      disableVoice,
      cycleVoiceRange,
      setVoiceRange,
      setVoiceSensitivity,
      setMicMode,
      setVoiceMuted,
      pressMicrophone,
      releaseMicrophone,
      setVoiceInputDevice,
      getVoiceLevel,
      setChatOpen,
      toggleChat,
      worldAccess,
      worldAccessError,
      clearWorldAccessError,
      loadWorldAccess,
    ]
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used inside <SessionProvider>');
  return value;
}
