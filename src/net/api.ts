/**
 * Typed client for the LoftLife API. All requests are same-origin (/api) and
 * proxied by Vite in development, so there is no CORS surface.
 */
import type {
  AccessoryId,
  AvatarConfig,
  BottomStyleId,
  CarryId,
  JewelryId,
  LightingMood,
  PlacedItem,
  RoomSurfaceConfig,
  ShoeStyleId,
  TopStyleId,
} from '../game/types';

const TOKEN_KEY = 'loftlife_session_token_v1';

export interface LivePlayerPresence {
  userId: string;
  handle: string;
  name: string;
  isGuest: boolean;
  instanceId: string;
  location: string;
  connectedAt: number;
  lastSeen: number;
}

export type LoftStaffRole = 'founder' | 'director' | 'management' | 'administrator' | 'moderator' | 'support';
export type LoftRole = LoftStaffRole | 'city_creator' | 'member';
export interface AdminActor {
  userId: string;
  handle: string;
  role: LoftRole;
  displayRole: string;
  color: string;
  departments: string[];
  permissions: string[];
}
export interface AdminConsoleData {
  actor: AdminActor;
  stats: { accounts: number; staff: number; openReports: number };
  staff: { userId: string; handle: string; displayName: string; role: LoftStaffRole; displayRole?: string; color?: string; departments: string[]; appointedAt: number }[];
  reports: { id: string; reason: string; details: string; status: string; createdAt: number; reporter: string; target: string; targetId: string }[];
  players: { id: string; handle: string; displayName: string; createdAt: number; suspendedUntil: number; staffRole: string }[];
  audit: { id: string; action: string; detail: Record<string, unknown>; createdAt: number; actor: string; target: string | null }[];
  founderSetup: { configured: boolean; count: number };
}
export interface AdminPermissionRole {
  key: LoftRole; title: string; name: string; color: string; rank: number; staff: boolean; permissions: string[];
}
export interface AdminPermissionMatrix {
  roles: AdminPermissionRole[];
  permissions: { key: string; label: string; group: string; description: string }[];
}
export interface AdminPlayerRecord {
  account: {
    id: string; handle: string; displayName: string; email: string | null; createdAt: number;
    suspendedUntil: number; staffRole: LoftStaffRole | null; displayRole: string; color: string; departments: string[];
  };
  moderation: { id: string; kind: string; reason: string; details: string; durationHours: number | null; expiresAt: number | null; createdAt: number; revokedAt: number | null; revokeReason: string; actor: string | null }[];
  reports: { id: string; reason: string; details: string; status: string; createdAt: number; reporter: string }[];
  roomAccess: { id: string; roomId: string; roomKind: string; accessLevel: string; reason: string; expiresAt: number | null; createdAt: number }[];
}
export interface AdminAppeal {
  id: string; actionId: string; targetId: string; target: string; message: string; status: string;
  reviewNote: string; createdAt: number; reviewedAt: number | null; actionKind: string | null; actionReason: string | null;
}
export interface AdminSupportRequest {
  id: string; category: string; subject: string; status: string; priority: string; createdAt: number;
  updatedAt: number; closedAt: number | null; user: string | null; assignee: string | null; notes: number;
}
export interface AdminSupportDetail {
  request: { id: string; category: string; subject: string; body: string; status: string; priority: string; createdAt: number; updatedAt: number; closedAt: number | null; user: string | null; assignee: string | null };
  notes: { id: string; body: string; createdAt: number; author: string | null }[];
}
export interface AdminAnnouncement {
  id: string; title: string; body: string; severity: 'info' | 'warning' | 'critical'; active: boolean; createdAt: number; expiresAt: number | null;
}
export interface AdminRoomAccess {
  id: string; roomId: string; roomKind: string; accessLevel: string; reason: string; createdAt: number;
  expiresAt: number | null; revokedAt: number | null; grantedTo: string | null; grantedBy: string | null;
}
export interface AdminBuildingWorld {
  id: string; name: string; owner: string | null; access: string; status: string; isOfficial: boolean; published: boolean;
}
export interface AdminBuildingSuite {
  id: string; number: string; name: string; floor: number; isPublic: boolean; owner: string | null;
}
export interface AdminBuildings { worlds: AdminBuildingWorld[]; suites: AdminBuildingSuite[] }
export interface LoftNotification {
  id: string; kind: string; title: string; body: string; link: string; createdAt: number; readAt: number | null;
}

/** Staff-only asset administration (see server/creatorAssets.mjs). */
export interface AdminAssetRecord {
  id: string;
  name: string;
  category: string;
  subcategory: string | null;
  price: number | null;
  availability: 'available' | 'incomplete' | 'retired';
}

export interface AdminAssetOverride {
  id: string;
  availability: string;
  name: string | null;
  category: string | null;
  thumbnail: string | null;
  updatedBy: string;
  updatedAt: string;
}

export interface AdminAssetConsole {
  assets: AdminAssetRecord[];
  overrides: AdminAssetOverride[];
  version: number;
}

export interface AdminAssetPatch {
  availability?: 'available' | 'retired' | 'incomplete';
  name?: string | null;
  category?: string | null;
  thumbnail?: string | null;
  reset?: boolean;
}

export interface LiveGameMonitoring {
  online: number;
  updatedAt: number;
  cityCapacity: number;
  instances: { id: string; kind: string; worldId: string | null; count: number; capacity: number }[];
  players: LivePlayerPresence[];
}
export interface SessionUser {
  id: string;
  handle: string;
  role: 'player' | 'admin';
  createdAt: number;
}

/** Main-world capability, resolved server-side from the account role. */
export interface WorldAccessState {
  status: 'under_development' | 'live';
  allowed: boolean;
  reason: string;
  role: string;
  badge: string | null;
  title: string;
  message: string;
  flag: 'restricted' | 'open';
  notice: {
    status: string;
    eyebrow: string;
    title: string;
    message: string;
    hotelLabel: string;
    hotelHref: string;
  };
}

/** Conservative default used before the capability is known. */
export const DEFAULT_WORLD_ACCESS: WorldAccessState = {
  status: 'under_development',
  allowed: false,
  reason: 'under_development',
  role: 'player',
  badge: null,
  title: 'THE CITY IS UNDER DEVELOPMENT',
  message: "We're building something bigger. The city will return in a future LoftLife release.",
  flag: 'restricted',
  notice: {
    status: 'under_development',
    eyebrow: 'TheCity',
    title: 'THE CITY IS UNDER DEVELOPMENT',
    message: "We're building something bigger. The city will return in a future LoftLife release.",
    hotelLabel: 'LoftLife Meridian',
    hotelHref: '#hotel',
  },
};

/** Reply from the account-linking routes. */
export interface DiscordLinkStatus {
  linked: boolean;
  handle?: string | null;
  displayName?: string | null;
  discordUserId?: string | null;
  discordUsername?: string | null;
  linkedAt?: number | null;
  staffRole?: string | null;
}

export interface DiscordLinkCode {
  code: string;
  expiresAt: number;
  instructions: string;
}

export type VoiceRangeSetting = 'off' | 'whisper' | 'talk' | 'shout';
export type MicrophoneMode =
  | 'push-to-talk'
  | 'toggle-to-talk'
  | 'voice-activation'
  | 'open-mic'
  | 'push-to-mute';

/** Account-synced voice preferences (range, microphone mode, sensitivity). */
export interface VoicePreferences {
  range: VoiceRangeSetting;
  micMode: MicrophoneMode;
  sensitivity: number;
}

export interface TouchLayoutPreferences {
  size: 'sm' | 'md' | 'lg';
  handedness: 'right' | 'left';
  opacity: number;
}

/** Account-synced keybindings and touch layout. */
export interface ControlsPreferences {
  bindings: Record<string, string>;
  touch: TouchLayoutPreferences;
  updatedAt: number;
}

/** One customizable HUD element, normalized by shared/hud-layout.mjs. */
export interface HudElementPreferences {
  enabled: boolean;
  /** `auto` follows the presentation default for the current device. */
  anchor: 'auto' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'bottom-center';
  scale: number;
  opacity: number;
  /** Drag delta in CSS px relative to the element's default placement. */
  offset: { x: number; y: number };
}

/** Account-synced HUD layout: elements, placement, density and accent. */
export interface HudLayoutPreferences {
  version: number;
  preset: string;
  accent: string;
  scale: number;
  opacity: number;
  elements: Record<'vitals' | 'voice' | 'minimap' | 'vehicle' | 'location', HudElementPreferences>;
  updatedAt: number;
}

export interface Profile {
  userId: string;
  handle: string;
  displayName: string;
  avatar: AvatarConfig;
  bio: string;
  voice?: VoicePreferences;
  createdAt: number;
  updatedAt: number;
}

/** The two active physical currencies. Neither converts into the other. */
export type CurrencyCode = 'yuanzi' | 'tongbao';

/** A retired currency tag that only survives in historical ledger rows. */
export type LegacyCurrencyCode = 'marks' | 'cash' | 'cubits';

export interface CurrencyInfo {
  code: string;
  name: string;
  plural: string;
  glyph: string;
  form: 'banknote' | 'coin' | 'legacy';
  unit: string;
  color: string;
  accent: string;
  paper: string;
  description: string;
}

export interface Wallet {
  /** Paper money, spendable. */
  yuanzi: number;
  /** Coins, spendable. */
  tongbao: number;
  /** Frozen MARKS balances kept for audit; never spendable, never converted. */
  retained: { marks: number; cash: number };
}

export interface BankAccount {
  accountNumber: string;
  cardLast4: string;
  cardStatus: string;
  cardBrand: string;
  createdAt: number;
  updatedAt: number;
  /** The live bank balances, one per currency. */
  balances: { yuanzi: number; tongbao: number };
  /** Frozen retired MARKS bank balance, kept for audit. */
  retainedMarks: number;
}

export interface BankPayment {
  id: string;
  kind: 'deposit' | 'withdrawal' | 'payment';
  method: 'wallet' | 'card' | 'cash';
  amount: number;
  currency: CurrencyCode | LegacyCurrencyCode;
  currencyLabel?: string;
  merchant: string | null;
  ref: string | null;
  atmId: string | null;
  createdAt: number;
}

export interface BankOverview {
  account: BankAccount;
  card: { brand: string; last4: string; status: string; number: string };
  wallet: Wallet;
  payments: BankPayment[];
  atms: Array<{ id: string; label: string; district: string }>;
  currencies?: CurrencyInfo[];
  limits: { minAmount: number; maxAmount: number; dailyLimit: number };
}

/** Official Trust & Safety age classification. Server-derived, never settable. */
export type AgeStatus = 'minor' | '18+' | '21+';

/** The minimum a player may see about another player's age status. */
export interface AgeBadge {
  status: AgeStatus;
  label: string;
  color: string;
  canAccess18: boolean;
  canAccess21: boolean;
}

/** The account owner's fuller view; never includes the raw date of birth. */
export interface AgeState extends AgeBadge {
  verificationStatus: 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired' | 'revoked';
  verified: boolean;
  ageYears: number | null;
  expiresAt: number | null;
  revokedAt: number | null;
  dateOfBirth: string;
  hasDateOfBirth: boolean;
}

/** Identity verification: an authenticity state, never a purchasable badge. */
export interface VerificationState {
  status: 'unverified' | 'pending' | 'verified' | 'rejected' | 'expired' | 'revoked';
  label: string;
  description: string;
  statement: string;
  requestedAt: number | null;
  reviewedAt: number | null;
  reviewedBy: string | null;
  note: string;
  verified: boolean;
  canRequest: boolean;
  nextRequestAt: number | null;
  expiresAt: number | null;
  age: AgeState;
}

export interface VerificationEvent {
  action: string;
  note: string;
  actorId: string | null;
  actorHandle: string | null;
  createdAt: number;
}

export interface AuraSignal {
  id: string;
  label: string;
  description: string;
  points: number;
  dailyCap: number;
  earned: number;
  events: number;
}

export interface PulseSignal {
  id: string;
  label: string;
  description: string;
  points: number;
  dailyCap: number;
  todayPoints: number;
  todayEvents: number;
}

export interface StreakConnection {
  id: string;
  peerId: string;
  handle: string;
  displayName: string;
  status: 'active' | 'expired';
  startedAt: number;
  lastInteractionAt: number;
  bestDays: number;
  activeDays: number;
}

export interface StreakSummary {
  lifetime: number;
  activeCount: number;
  expiredCount: number;
  totalTracked: number;
  bestDays: number;
  active: StreakConnection[];
  expired: StreakConnection[];
}

export interface AchievementProgress {
  id: string;
  name: string;
  description: string;
  category: string;
  stages: string[];
  thresholds: number[];
  value: number;
  stage: number;
  maxStage: number;
  next: number | null;
  label: string | null;
  progress: number;
  awardedStage: number;
}

export interface AchievementAward {
  id: string;
  name: string;
  description: string;
  category: string;
  stage: number;
  label: string;
  awardedAt: number;
}

export interface IdentityStats {
  furniture: number;
  clothing: number;
  friends: number;
  connections: number;
  messages: number;
  worlds: number;
  builds: number;
  purchases: number;
  aura: number;
  pulse: number;
  bestStreak: number;
  verified: number;
}

export interface IdentityDashboard {
  aura: {
    value: number;
    tier: string;
    breakdown: AuraSignal[];
    recent: Array<{ kind: string; label: string; points: number; createdAt: number }>;
    rules: { dailyEarnCap: number; selfAward: boolean };
  };
  pulse: {
    value: number;
    tier: string;
    today: number;
    breakdown: PulseSignal[];
    rules: { dailyEarnCap: number };
  };
  streaks: StreakSummary;
  verified: VerificationState;
  age: AgeState;
  verificationHistory: VerificationEvent[];
  membership: { tier: 'member' | 'city_creator' | 'staff'; label: string; description: string; since: number };
  achievements: {
    total: number;
    unlocked: number;
    definitions: number;
    progress: AchievementProgress[];
    recent: AchievementAward[];
  };
  stats: IdentityStats;
}

export interface ProfileDashboard {
  profile: Profile;
  identity: IdentityDashboard;
  wallet: Wallet;
  bank: BankOverview;
  inventorySummary: { furniture: number; clothing: number };
}

/** Wardrobe-only content of a saved outfit; foundations are never included. */
export interface OutfitConfig {
  topStyle: TopStyleId;
  topColor: string;
  bottomStyle: BottomStyleId;
  bottomColor: string;
  shoeStyle: ShoeStyleId;
  shoeColor: string;
  accessory: AccessoryId;
  jewelry: JewelryId;
  carry: CarryId;
  /** Authored character wardrobe (hair, clothes, shoes, extras, tints only). */
  creator?: {
    hair?: string;
    top?: string;
    bottom?: string;
    shoes?: string;
    extras?: string[];
    colors?: Record<string, string>;
  };
}

export interface SavedOutfit {
  id: string;
  name: string;
  config: OutfitConfig;
  createdAt: number;
}

export interface MakeoverResult {
  profile: Profile;
  wallet: Wallet;
  charged: number;
  duplicate: boolean;
  changed: string[];
}

export interface InventoryEntry {
  id?: string;
  kind: 'furniture' | 'clothing';
  catalogId: string;
  qty: number;
  acquiredAt: number;
  /** Display metadata resolved from the shipped catalogue. */
  name?: string;
  category?: string;
  description?: string | null;
  asset?: { kind: string; ref: string } | null;
  variations?: 'color' | 'fixed';
  variant?: string | null;
  pricePaid?: number | null;
  /** Currency the item was bought with; historical rows may carry a retired tag. */
  currency?: CurrencyCode | LegacyCurrencyCode;
}

/** The actor's role in a room. Mirrors shared/room-permissions.mjs. */
export interface RoomAccess {
  role: 'owner' | 'editor' | 'staff' | 'viewer';
  label: string;
  canEdit: boolean;
  canReset: boolean;
  canGrant: boolean;
  canAssignTemplate: boolean;
  isOwner: boolean;
  isStaff: boolean;
  isEditor: boolean;
  ownerId: string;
  roomNumber: string;
  templateId: string | null;
  revision: number;
}

/** One furnished default, shaped by shared/room-templates.mjs. */
export interface RoomTemplateSummary {
  id: string;
  name: string;
  blurb: string;
  suiteTypes: string[];
  surfaces: { floor: RoomSurfaceConfig['floor']; wall: RoomSurfaceConfig['wall'] };
  mood: LightingMood;
  itemCount: number;
}

export interface RoomEditor {
  userId: string;
  handle: string;
  name: string;
  grantedAt: number;
}

export interface SuiteState {
  id: string;
  ownerId: string;
  ownerHandle: string;
  ownerName: string;
  number: string;
  floor: number;
  name: string;
  isPublic: boolean;
  isOwner: boolean;
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  /** The furnished template this room starts from. */
  templateId?: string | null;
  /** Monotonic layout revision, for conflict-safe saves. */
  layoutRevision?: number;
  /** Present when the room was fetched for a visitor. */
  access?: RoomAccess;
  updatedAt: number;
}

export interface TransitDestination {
  id: string;
  label: string;
  x: number;
  z: number;
  arrival: { x: number; z: number };
}

export interface TransitHub {
  id: string;
  label: string;
  mode: 'rail';
  x: number;
  z: number;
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
  access?: WorldAccess;
  blurb?: string;
}

export type WorldFoundationId = 'TG-MapDefault' | 'TG-MapRiverside' | 'TG-MapHarbor';

export interface WorldFoundation {
  id: WorldFoundationId;
  label: string;
  description: string;
  default: boolean;
  size: number;
  terrain: string;
  terrainColor: string;
  climate: string;
  roads: Array<{ x: number; z: number; w: number; d: number }>;
  water: Array<{ x: number; z: number; w: number; d: number }>;
}

export type WorldAccess = 'public' | 'private' | 'invite' | 'friends' | 'collab';
export type WorldRole = 'owner' | 'co_owner' | 'moderator' | 'builder' | 'member';
export type WorldStatus = 'live' | 'available' | 'offline' | 'build_mode' | 'build_pending' | 'maintenance';
export type WorldKind =
  | 'hangout'
  | 'house'
  | 'apartment'
  | 'club'
  | 'restaurant'
  | 'shop'
  | 'park'
  | 'venue'
  | 'neighborhood';

export interface WorldSummary {
  id: string;
  name: string;
  kind: WorldKind;
  description: string;
  access: WorldAccess;
  /** Server-enforced age rating; `all` admits everyone. */
  ageRating?: 'all' | '18+' | '21+';
  ageRequired?: '18+' | '21+' | null;
  ownerAge?: AgeBadge;
  viewerAge?: AgeBadge | null;
  published: boolean;
  status: WorldStatus;
  role: WorldRole | null;
  canBuild: boolean;
  canManageStatus: boolean;
  ownerId: string;
  ownerHandle: string;
  maxVisitors: number;
  createdAt: number;
  updatedAt: number;
  canEdit: boolean;
  canEnter: boolean;
  canViewStudio?: boolean;
  foundation?: WorldFoundationId;
  isOfficial?: boolean;
  layoutVersion?: number;
  publishedVersion?: number;
  items?: PlacedItem[];
  surfaces?: RoomSurfaceConfig;
  mood?: LightingMood;
  collaborators?: { userId: string; handle: string; role: Exclude<WorldRole, 'owner'> }[];
}

export interface WorldLayoutObject {
  id: string;
  tool: string;
  x: number;
  z: number;
  rot: number;
  color: string;
  material: string;
}

export interface WorldLayoutSettings {
  climate: 'temperate' | 'coastal' | 'desert' | 'alpine';
  timeOfDay: 'day' | 'golden' | 'night';
  terrain: 'lawn' | 'meadow' | 'sand' | 'stone';
  terrainColor: string;
}

export interface WorldLayout {
  v: number;
  foundation: WorldFoundationId;
  settings: WorldLayoutSettings;
  objects: WorldLayoutObject[];
}

export interface WorldPlot {
  id: string;
  name: string;
  x: number;
  z: number;
  w: number;
  d: number;
  status: 'available' | 'requested' | 'approved' | 'denied';
  requestedBy: string | null;
  assignedTo: string | null;
}

export interface WorldBuildPermissions {
  role: string;
  isOwner: boolean;
  isStaff: boolean;
  isOfficial: boolean;
  canManage: boolean;
  canOpenBuildMode: boolean;
  canPlaceStreets: boolean;
  canApprovePlots: boolean;
  canBuild: boolean;
  canUseDecorations: boolean;
  canPublish: boolean;
  canUndo: boolean;
  canViewStudio: boolean;
  canChangeStatus: boolean;
  canAccessOfficialWorkspace: boolean;
  isMember: boolean;
}

export interface WorldBuildHistoryEntry {
  id: string;
  revision: number;
  action: string;
  detail: string;
  actorId: string | null;
  actorHandle: string;
  createdAt: number;
}

export interface WorldBuildState {
  world: {
    id: string;
    name: string;
    kind: WorldKind;
    access: WorldAccess;
    status: WorldStatus;
    published: boolean;
    foundation: WorldFoundationId;
    isOfficial: boolean;
    ownerId: string;
    layoutVersion: number;
    publishedVersion: number;
    updatedAt: number;
  };
  role: string;
  permissions: WorldBuildPermissions;
  layout: WorldLayout;
  publishedLayout: WorldLayout;
  plots: WorldPlot[];
  history: WorldBuildHistoryEntry[];
  canUndo: boolean;
  canRedo: boolean;
}

export type WorldBuildOp =
  | { action: 'place'; tool: string; x: number; z: number; rot?: number; color?: string; material?: string; id?: string }
  | { action: 'move'; id: string; x: number; z: number }
  | { action: 'rotate'; id: string }
  | { action: 'recolor'; id: string; color: string; material?: string }
  | { action: 'remove'; id: string }
  | { action: 'settings'; settings: Partial<WorldLayoutSettings> }
  | { action: 'plot_create'; name: string; x: number; z: number; w: number; d: number }
  | { action: 'plot_remove' | 'plot_request' | 'plot_approve' | 'plot_deny' | 'plot_release'; id: string };

export interface ShopEntry {
  id: string;
  kind: 'furniture' | 'clothing' | 'general';
  price: number;
  currency: CurrencyCode;
  label?: string;
  category?: string;
  subcategory?: string;
  description?: string;
  merchant?: string;
  /** Wardrobe slot (top, bottom, shoes, accessory, jewelry, carry). */
  slot?: string;
  /** Renderer asset reference used by the character preview. */
  asset?: { kind: string; ref: string } | null;
  variations?: 'color' | 'fixed';
  compatibility?: string;
  /** Transparent catalog preview rendered from the item's own 3D model. */
  preview?: string | null;
}

export interface ConversationEntry {
  userId: string;
  handle: string;
  displayName: string;
  avatar: AvatarConfig | null;
  age?: AgeBadge;
  unread: number;
  lastMessage: { body: string; createdAt: number; fromMe: boolean };
}

export interface PublicProfile {
  userId: string;
  handle: string;
  displayName: string;
  bio: string;
  avatar: AvatarConfig | null;
  age?: AgeBadge;
  createdAt?: number;
  updatedAt?: number;
}

export interface FriendEntry {
  userId: string;
  handle: string;
  displayName: string;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing';
  age?: AgeBadge;
}

export interface LedgerEntry {
  id: string;
  currency: CurrencyCode | LegacyCurrencyCode;
  currencyLabel?: string;
  account?: 'wallet' | 'bank' | 'cash';
  delta: number;
  balanceAfter: number;
  reason: string;
  reasonFamily?: string;
  /** Plain-language label shown in the wallet. */
  description: string;
  item: string | null;
  ref: string | null;
  status: 'completed' | 'failed' | 'refunded';
  failureCode: string | null;
  createdAt: number;
}

export class ApiError extends Error {
  status: number;
  code: string;
  detail?: unknown;

  constructor(status: number, code: string, message: string, detail?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.detail = detail;
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage may be unavailable in private mode; the session still works in memory.
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  token?: string | null;
  signal?: AbortSignal;
}

export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, auth = true, signal } = options;
  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  const token = options.token ?? getToken();
  if (auth && token) headers.authorization = `Bearer ${token}`;

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(0, 'network_error', 'Cannot reach the LoftLife server');
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }

  if (!response.ok) {
    const shape = (payload ?? {}) as { error?: string; code?: string; detail?: unknown };
    if (response.status === 401 && auth) setToken(null);
    throw new ApiError(
      response.status,
      shape.code ?? 'error',
      shape.error ?? `Request failed (${response.status})`,
      shape.detail
    );
  }

  return payload as T;
}

/* --------------------------------- auth ---------------------------------- */

/** One piece of a room's own furniture, inside the room's own volume. */
export interface MeridianFurniturePlacement {
  uid: string;
  /** Built-in proxy piece. Exactly one of catalogId or assetId is set. */
  catalogId?: string;
  /** Original library asset. The version is pinned when the room is published. */
  assetId?: string;
  assetVersion?: number;
  /** Server-read dimensions of the pinned asset version, metres. */
  w?: number;
  d?: number;
  h?: number;
  /** Plan coordinates, metres, level-local. */
  x: number;
  z: number;
  /** Degrees, normalised to (-180, 180]. */
  yaw: number;
  /** 0.5 to 2. */
  scale: number;
}

export interface MeridianAssetCategory {
  id: string;
  name: string;
  custom: boolean;
}

export interface MeridianAssetVersion {
  version: number;
  bytes: number;
  sha256: string;
  dimensions: { w: number; h: number; d: number };
  createdAt: number;
  createdBy: string | null;
  previewUrl: string;
  modelUrl: string;
}

export interface MeridianAsset {
  id: string;
  name: string;
  category: string;
  tags: string[];
  collection: string;
  description: string;
  status: 'available' | 'archived';
  currentVersion: number;
  version: number;
  dimensions: { w: number; h: number; d: number };
  stats: Record<string, number>;
  bytes: number;
  sha256: string;
  createdBy: string | null;
  createdAt: number;
  updatedAt: number;
  usedByCurrent: number;
  modelUrl: string;
  previewUrl: string;
  versions?: MeridianAssetVersion[];
}

export interface MeridianAssetLibrary {
  assets: MeridianAsset[];
  categories: MeridianAssetCategory[];
  collections: string[];
  tags: string[];
}

export interface MeridianAssetUsage {
  assetId: string;
  currentRooms: { shellId: string; revision: number; current: boolean; version: number }[];
  revisions: { shellId: string; revision: number; current: boolean; version: number }[];
  usedByCurrent: number;
  totalReferences: number;
}

export interface MeridianRoomRow {
  id: string;
  name: string;
  label: string;
  level: number;
  roomNumber: string | null;
  roomType: string;
  capacity: number;
  access: string;
  revision: number;
  updatedAt: number | null;
  previewable: boolean;
  occupancy: number;
  editable: boolean;
}

export interface MeridianRoomDashboard {
  floors: { level: number; editable: number; rooms: MeridianRoomRow[] }[];
  totals: { rooms: number; editable: number; occupied: number; revisions: number };
}

export interface MeridianEditableShell {
  id: string;
  name: string;
  label: string;
  level: number;
  category: string;
  roomNumber: string | null;
  capacity: number;
  access: string;
  revision: number;
  updatedAt: number | null;
  /** True when the shell-geometry studio can render this room's 3D preview. */
  previewable: boolean;
}

export interface MeridianRoomDesign {
  shellId: string;
  version?: number;
  revision: number;
  category?: string;
  materials: { floor?: string; wall?: string; ceiling?: string };
  lighting: { mood?: string; lux?: number; colorTemp?: number };
  furniture: string[];
  placements?: MeridianFurniturePlacement[];
  features: string[];
  signage?: string;
  ambience?: string;
  scriptOverrides?: string[];
  roomRect?: { x: number; z: number; w: number; d: number };
  updatedBy?: string | null;
  updatedAt?: number;
}

export interface MeridianRoomDesignRevision {
  revision: number;
  design: MeridianRoomDesign | null;
  updatedBy: string | null;
  createdAt: number;
}

export interface AuthResult {
  user: SessionUser;
  token: string;
  expiresAt: number;
  mustChangePassword?: boolean;
}

export const api = {
  createGuestSession: (displayName: string) =>
    request<{ guest: { id: string; displayName: string; roomNumber: string; floor: number }; token: string; expiresAt: number }>(
      '/guest/session', { method: 'POST', body: { displayName }, auth: false }
    ),
  revokeGuestSession: (token: string) =>
    request<{ ok: boolean }>('/guest/session', { method: 'DELETE', auth: true, token }),

  register: (body: {
    handle: string;
    email: string;
    password: string;
    displayName?: string;
    avatar?: AvatarConfig;
  }) => request<AuthResult>('/auth/register', { method: 'POST', body, auth: false }),

  login: (body: { identifier: string; password: string }) =>
    request<AuthResult>('/auth/login', { method: 'POST', body, auth: false }),

  changePassword: (password: string) => request<{ ok: boolean; token: string; expiresAt: number; mustChangePassword: false }>('/auth/change-password', { method: 'POST', body: { password } }),
  createAdminAccount: (body: { email: string; handle: string; displayName: string; role: LoftStaffRole | 'player'; departments: string[] }) => request<{ ok: boolean; account: { id: string; handle: string; email: string; role: string }; temporaryPassword: string }>('/admin/console/accounts', { method: 'POST', body }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  // Discord account linking. The code is redeemed in Discord with `/link`.
  discordStatus: () => request<DiscordLinkStatus>('/discord/status'),
  discordLinkCode: () =>
    request<DiscordLinkCode>('/discord/link/code', { method: 'POST' }),
  discordUnlink: () =>
    request<{ unlinked: boolean; discordUserId: string | null }>('/discord/link', {
      method: 'DELETE',
    }),

  worldAccess: () => request<WorldAccessState>('/world-access', { auth: false }),

  // Independent Meridian room designs. Reads are public; publishing is the
  // suite owner or staff, and every publish is a new revision.
  meridianDesigns: (level: number) =>
    request<{ level: number; designs: Record<string, MeridianRoomDesign> }>(
      `/meridian/designs?level=${encodeURIComponent(String(level))}`,
      { auth: false }
    ),
  /** Rooms this account may redesign. The studio never offers another room. */
  meridianEditable: () =>
    request<{ shells: MeridianEditableShell[] }>('/meridian/editable'),
  // Meridian original asset library. Listing and management are staff-only;
  // model and preview files are public because every visitor draws the room.
  meridianAssets: (params: { q?: string; category?: string; tag?: string; collection?: string; archived?: boolean } = {}) => {
    const query = new URLSearchParams();
    if (params.q) query.set('q', params.q);
    if (params.category) query.set('category', params.category);
    if (params.tag) query.set('tag', params.tag);
    if (params.collection) query.set('collection', params.collection);
    if (params.archived) query.set('archived', '1');
    const suffix = query.toString();
    return request<MeridianAssetLibrary>(`/meridian/assets${suffix ? `?${suffix}` : ''}`);
  },
  meridianAssetCategories: () =>
    request<{ categories: MeridianAssetCategory[] }>('/meridian/asset-categories'),
  createMeridianAssetCategory: (name: string) =>
    request<{ category: MeridianAssetCategory }>('/meridian/asset-categories', {
      method: 'POST',
      body: { name },
    }),
  meridianAsset: (id: string) =>
    request<{ asset: MeridianAsset }>(`/meridian/assets/${encodeURIComponent(id)}`),
  importMeridianAsset: (body: {
    fileName: string;
    dataBase64?: string;
    text?: string;
    previewBase64?: string;
    assetId?: string;
    meta: { name: string; category: string; tags?: string[]; collection?: string; description?: string };
  }) => {
    const { assetId, ...payload } = body;
    return request<{ duplicate: boolean; asset: MeridianAsset; version: number }>(
      assetId
        ? `/meridian/assets/${encodeURIComponent(assetId)}/versions`
        : '/meridian/assets',
      { method: 'POST', body: payload }
    );
  },
  updateMeridianAsset: (id: string, patch: Partial<Pick<MeridianAsset, 'name' | 'category' | 'tags' | 'collection' | 'description' | 'status'>>) =>
    request<{ asset: MeridianAsset }>(`/meridian/assets/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: patch,
    }),
  duplicateMeridianAsset: (id: string) =>
    request<{ asset: MeridianAsset }>(`/meridian/assets/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    }),
  deleteMeridianAsset: (id: string) =>
    request<{ ok: boolean; id: string }>(`/meridian/assets/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  meridianAssetUsage: (id: string) =>
    request<MeridianAssetUsage>(`/meridian/assets/${encodeURIComponent(id)}/usage`),
  meridianRooms: () => request<MeridianRoomDashboard>('/meridian/rooms'),

  meridianDesign: (shellId: string) =>
    request<{ design: MeridianRoomDesign }>(
      `/meridian/designs/${encodeURIComponent(shellId)}`,
      { auth: false }
    ),
  publishMeridianDesign: (shellId: string, design: Partial<MeridianRoomDesign>, expectedRevision?: number) =>
    request<{ design: MeridianRoomDesign }>(`/meridian/designs/${encodeURIComponent(shellId)}`, {
      method: 'POST',
      body: { design, expectedRevision },
    }),
  meridianDesignHistory: (shellId: string) =>
    request<{ shellId: string; revisions: MeridianRoomDesignRevision[] }>(
      `/meridian/designs/${encodeURIComponent(shellId)}/history`
    ),
  revertMeridianDesign: (shellId: string, revision: number, expectedRevision?: number) =>
    request<{ design: MeridianRoomDesign }>(
      `/meridian/designs/${encodeURIComponent(shellId)}/revert`,
      { method: 'POST', body: { revision, expectedRevision } }
    ),
  /** Reset is a publish of the compiled default; the history is kept. */
  resetMeridianDesign: (shellId: string, expectedRevision?: number) =>
    request<{ design: MeridianRoomDesign }>(
      `/meridian/designs/${encodeURIComponent(shellId)}/reset`,
      { method: 'POST', body: { expectedRevision } }
    ),

  me: () =>
    request<{
      user: SessionUser;
      profile: Profile;
      wallet: Wallet;
      identity?: IdentityDashboard;
      bank?: BankOverview;
      inventory: InventoryEntry[];
      outfits: SavedOutfit[];
      suite: SuiteState;
      mustChangePassword?: boolean;
    }>('/auth/me'),

  getControls: () => request<ControlsPreferences>('/preferences/controls'),

  saveControls: (body: {
    bindings: Record<string, string>;
    touch: TouchLayoutPreferences;
    updatedAt?: number;
  }) => request<ControlsPreferences>('/preferences/controls', { method: 'PUT', body }),

  getHudLayout: () => request<HudLayoutPreferences>('/preferences/hud'),

  saveHudLayout: (body: {
    preset: string;
    accent: string;
    scale: number;
    opacity: number;
    elements: HudLayoutPreferences['elements'];
    updatedAt?: number;
  }) => request<HudLayoutPreferences>('/preferences/hud', { method: 'PUT', body }),

  updateProfile: (body: {
    displayName?: string;
    bio?: string;
    avatar?: AvatarConfig;
    voice?: VoicePreferences;
  }) => request<Profile>('/profile', { method: 'PATCH', body }),

  shop: () =>
    request<{
      currencies: CurrencyInfo[];
      furniture: ShopEntry[];
      clothing: ShopEntry[];
      general: ShopEntry[];
      clothingCategories?: Array<{ id: string; label: string; slot: string }>;
      dailyReward?: { yuanzi: number; tongbao: number };
    }>('/shop', { auth: false }),

  profileDashboard: () => request<ProfileDashboard>('/profile/dashboard'),

  identity: () => request<IdentityDashboard>('/identity'),

  achievements: () =>
    request<{
      total: number;
      unlocked: number;
      definitions: number;
      progress: AchievementProgress[];
      recent: AchievementAward[];
      verified: VerificationState;
      stats: IdentityStats;
    }>('/achievements'),

  verification: () =>
    request<{ verification: VerificationState; history: VerificationEvent[] }>('/identity/verify'),

  requestVerification: (statement: string, dateOfBirth: string) =>
    request<{ verification: VerificationState; history: VerificationEvent[] }>(
      '/identity/verify/request',
      { method: 'POST', body: { statement, dateOfBirth } }
    ),

  /** The account's own age classification; derived server-side, read-only. */
  age: () => request<{ age: AgeState }>('/identity/age'),

  transfer: (body: {
    handle: string;
    currency: CurrencyCode;
    amount: number;
    note?: string;
    idempotencyKey: string;
  }) =>
    request<{
      duplicate: boolean;
      amount: number;
      currency: CurrencyCode;
      note?: string;
      to: { handle: string };
      wallet: Wallet;
      ledgerId: string | null;
      receipt?: BankPayment;
    }>('/economy/transfer', { method: 'POST', body }),

  adminVerificationQueue: (status: 'pending' | 'verified' | 'rejected' | 'unverified' = 'pending') =>
    request<{
      requests: Array<{
        userId: string;
        handle: string;
        displayName: string;
        status: string;
        statement: string;
        dateOfBirth?: string | null;
        age?: {
          ageStatus: AgeState;
          dateOfBirth: string | null;
          ageYears: number | null;
          expiresAt: number | null;
          revokedAt: number | null;
        };
        requestedAt: number | null;
        reviewedAt: number | null;
        note: string;
      }>;
    }>(`/admin/console/verification?status=${status}`),

  adminReviewVerification: (userId: string, decision: 'verified' | 'rejected' | 'revoked', note = '') =>
    request<{ verification: VerificationState }>(
      `/admin/console/verification/${encodeURIComponent(userId)}`,
      { method: 'POST', body: { decision, note } }
    ),

  wallet: () => request<Wallet>('/economy/wallet'),

  walletHistory: (limit = 50) => request<LedgerEntry[]>(`/economy/history?limit=${limit}`),

  renameOutfit: (id: string, name: string) =>
    request<SavedOutfit>(`/outfits/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } }),

  adminEconomyPlayers: (q = '') =>
    request<Array<{ id: string; handle: string; email: string; yuanzi: number; tongbao: number; retained_marks: number }>>(
      `/admin/console/economy/players?q=${encodeURIComponent(q)}`
    ),

  adminEconomyPlayer: (id: string) =>
    request<{
      user: { id: string; handle: string; email: string };
      wallet: Wallet;
      inventory: Array<{ kind: string; catalogId: string; qty: number; pricePaid: number | null; acquiredAt: number }>;
      history: Array<{
        id: string;
        delta: number;
        balanceAfter: number;
        reason: string;
        ref: string | null;
        status: string;
        failureCode: string | null;
        createdAt: number;
      }>;
      promos: Array<{
        id: string;
        kind: string;
        catalogId: string | null;
        itemKind: string | null;
        qty: number;
        marks: number;
        reason: string;
        createdAt: number;
      }>;
    }>(`/admin/console/economy/players/${encodeURIComponent(id)}`),

  adminEconomyAdjust: (body: {
    userId: string;
    currency: CurrencyCode;
    delta: number;
    reason: string;
    kind?: string;
  }) =>
    request<{ adjusted: number; currency: CurrencyCode; wallet: Wallet; duplicate: boolean }>(
      '/admin/console/economy/adjust',
      { method: 'POST', body }
    ),

  adminEconomyGrant: (body: {
    userId: string;
    catalogId?: string;
    qty?: number;
    currency?: CurrencyCode;
    amount?: number;
    reason: string;
  }) => request<Record<string, unknown>>('/admin/console/economy/grant', { method: 'POST', body }),

  adminEconomyRefund: (body: { userId: string; ledgerId: string; reason?: string }) =>
    request<{ refund: string; amount: number; item: string | null; wallet: Wallet }>(
      '/admin/console/economy/refund',
      { method: 'POST', body }
    ),

  /** Paid foundational makeover; the server owns the price and the idempotency. */
  characterMakeover: (avatar: AvatarConfig, idempotencyKey: string) =>
    request<MakeoverResult>('/character/makeover', {
      method: 'POST',
      body: { avatar, idempotencyKey },
    }),

  outfits: () => request<SavedOutfit[]>('/outfits'),

  saveOutfit: (name: string, config: OutfitConfig) =>
    request<SavedOutfit>('/outfits', { method: 'POST', body: { name, config } }),

  deleteOutfit: (id: string) =>
    request<{ deleted: boolean; id: string }>(`/outfits/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  purchase: (catalogId: string, idempotencyKey: string, paymentMethod: 'wallet' | 'card' = 'wallet') =>
    request<{
      item: ShopEntry;
      duplicate: boolean;
      wallet: Wallet;
      bank?: BankAccount;
      receipt?: BankPayment;
      inventory: InventoryEntry[];
      ledgerId?: string;
    }>('/economy/purchase', { method: 'POST', body: { catalogId, idempotencyKey, paymentMethod } }),

  bank: () => request<BankOverview>('/bank'),

  bankDeposit: (body: {
    currency: CurrencyCode;
    amount: number;
    atmId?: string;
    idempotencyKey: string;
  }) => request<BankOverview & { receipt: BankPayment; duplicate: boolean }>('/bank/deposit', { method: 'POST', body }),

  bankWithdraw: (body: {
    currency: CurrencyCode;
    amount: number;
    atmId?: string;
    idempotencyKey: string;
  }) => request<BankOverview & { receipt: BankPayment; duplicate: boolean }>('/bank/withdraw', { method: 'POST', body }),

  claimDaily: () =>
    request<{
      wallet: Wallet;
      awarded: Partial<Record<CurrencyCode, { amount: number; ledgerId: string }>>;
      nextClaimAt: number;
    }>('/economy/daily', { method: 'POST' }),

  history: () => request<LedgerEntry[]>('/economy/history'),

  saveSuite: (body: {
    name?: string;
    items: PlacedItem[];
    surfaces: RoomSurfaceConfig;
    mood: LightingMood;
    /** The revision this client loaded; a stale value is refused. */
    expectedRevision?: number;
  }) => request<SuiteState>('/suite', { method: 'PUT', body }),

  /** The five furnished defaults, as a starting point only. */
  suiteTemplates: () =>
    request<{ templates: RoomTemplateSummary[] }>('/suite/templates'),

  /** This account's role in its own room, plus its authorized editors. */
  suiteAccess: () =>
    request<{ access: RoomAccess; editors: RoomEditor[] }>('/suite/access'),

  /** Assign a default template and furnish the room from it (owner or staff). */
  applySuiteTemplate: (templateId: string) =>
    request<{ state: SuiteState; access: RoomAccess }>('/suite/template', {
      method: 'POST',
      body: { templateId },
    }),

  /** Back to the default furnished room. Authorized users only. */
  resetSuiteTemplate: () =>
    request<{ state: SuiteState; access: RoomAccess }>('/suite/reset-template', {
      method: 'POST',
    }),

  suiteEditors: () => request<{ editors: RoomEditor[] }>('/suite/editors'),

  grantSuiteEditor: (handle: string) =>
    request<{ editors: RoomEditor[] }>('/suite/editors', { method: 'POST', body: { handle } }),

  revokeSuiteEditor: (userId: string) =>
    request<{ editors: RoomEditor[] }>(`/suite/editors/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    }),

  setSuiteVisibility: (isPublic: boolean) =>
    request<SuiteState>('/suite/visibility', { method: 'POST', body: { isPublic } }),

  worlds: (params: { mine?: boolean; q?: string } = {}) => {
    const search = new URLSearchParams();
    if (params.mine) search.set('mine', '1');
    if (params.q) search.set('q', params.q);
    const suffix = search.toString();
    // "My worlds" is account-scoped; public discovery stays anonymous.
    return request<WorldSummary[]>(`/worlds${suffix ? `?${suffix}` : ''}`, { auth: params.mine === true });
  },

  // Send the session when available so owner/editor flags and state are correct.
  world: (id: string) => request<WorldSummary>(`/worlds/${id}`),

  createWorld: (body: {
    name: string;
    kind: WorldKind;
    access: WorldAccess;
    description?: string;
    foundation?: WorldFoundationId;
    ageRating?: 'all' | '18+' | '21+';
  }) => request<WorldSummary>('/worlds', { method: 'POST', body }),

  foundations: () =>
    request<{ default: WorldFoundationId; foundations: WorldFoundation[] }>('/worlds/foundations'),

  officialMainCity: () => request<WorldBuildState>('/official/main-city'),

  worldBuild: (id: string) => request<WorldBuildState>(`/worlds/${id}/build`),

  worldBuildOp: (id: string, op: WorldBuildOp) =>
    request<{ state: WorldBuildState; summary: string }>(`/worlds/${id}/build/op`, {
      method: 'POST',
      body: op,
    }),

  worldBuildUndo: (id: string) =>
    request<{ state: WorldBuildState; summary: string }>(`/worlds/${id}/build/undo`, { method: 'POST' }),

  worldBuildRedo: (id: string) =>
    request<{ state: WorldBuildState; summary: string }>(`/worlds/${id}/build/redo`, { method: 'POST' }),

  worldBuildRestore: (id: string, revision: number) =>
    request<{ state: WorldBuildState; summary: string }>(`/worlds/${id}/build/restore`, {
      method: 'POST',
      body: { revision },
    }),

  worldBuildPublish: (id: string) =>
    request<{ state: WorldBuildState; summary: string }>(`/worlds/${id}/build/publish`, { method: 'POST' }),

  updateWorld: (
    id: string,
    body: Partial<{
      name: string;
      kind: WorldKind;
      access: WorldAccess;
      description: string;
      maxVisitors: number;
      ageRating: 'all' | '18+' | '21+';
    }>
  ) => request<WorldSummary>(`/worlds/${id}`, { method: 'PATCH', body }),

  setWorldStatus: (id: string, status: Extract<WorldStatus, 'live' | 'available' | 'offline'>) =>
    request<{ status: WorldStatus; activeCount: number }>(`/worlds/${id}/status`, { method: 'POST', body: { status } }),

  requestWorldBuildMode: (id: string) =>
    request<{ status: WorldStatus; activeCount: number; pending: boolean }>(`/worlds/${id}/build-mode`, { method: 'POST' }),

  saveWorldState: (
    id: string,
    body: { items: PlacedItem[]; surfaces: RoomSurfaceConfig; mood: LightingMood }
  ) => request<WorldSummary>(`/worlds/${id}/state`, { method: 'PUT', body }),

  deleteWorld: (id: string) => request<{ deleted: boolean }>(`/worlds/${id}`, { method: 'DELETE' }),

  addCollaborator: (id: string, handle: string, role: Exclude<WorldRole, 'owner'> = 'builder') =>
    request<WorldSummary>(`/worlds/${id}/collaborators`, { method: 'POST', body: { handle, role } }),

  removeCollaborator: (id: string, userId: string) =>
    request<WorldSummary>(`/worlds/${id}/collaborators/${userId}`, { method: 'DELETE' }),

  inviteToWorld: (id: string, handle: string) =>
    request<{ invited: string }>(`/worlds/${id}/invite`, { method: 'POST', body: { handle } }),

  worldEntry: (id: string) =>
    request<{ instanceId: string; capacity: number; name: string; status: WorldStatus }>(`/worlds/${id}/entry`),

  friends: () => request<FriendEntry[]>('/friends'),

  /** Account preferences persisted server-side; local storage is the offline copy. */
  settings: () => request<{ settings: Record<string, unknown> }>('/settings'),

  saveSettings: (settings: unknown) =>
    request<{ settings: Record<string, unknown> }>('/settings', {
      method: 'PUT',
      body: { settings },
    }),

  conversations: () =>
    request<{ conversations: ConversationEntry[] }>('/messages/conversations'),

  markConversationRead: (handle: string) =>
    request<{ ok: boolean; handle: string }>('/messages/read', {
      method: 'POST',
      body: { handle },
    }),

  suiteOf: (handle: string) =>
    request<SuiteState>(`/suites/${encodeURIComponent(handle)}`),

  profileOf: (handle: string) =>
    request<PublicProfile>(`/profiles/${encodeURIComponent(handle)}`),

  requestFriend: (handle: string) =>
    request<{ status: string }>('/friends/request', { method: 'POST', body: { handle } }),

  acceptFriend: (userId: string) =>
    request<{ status: string }>('/friends/accept', { method: 'POST', body: { userId } }),

  removeFriend: (userId: string) =>
    request<{ removed: boolean }>(`/friends/${userId}`, { method: 'DELETE' }),

  players: (q: string) =>
    request<{ userId: string; handle: string; displayName: string }[]>(
      `/players?q=${encodeURIComponent(q)}`
    ),

  block: (handle: string) =>
    request<{ blocked: string }>('/blocks', { method: 'POST', body: { handle } }),

  report: (body: { handle: string; reason: string; details?: string }) =>
    request<{ id: string; status: string }>('/reports', { method: 'POST', body }),

  adminAccess: () => request<{ actor: AdminActor }>('/admin/console/access'),
  adminPermissionMatrix: () => request<AdminPermissionMatrix>('/admin/console/permissions'),
  adminPlayer: (userId: string) =>
    request<AdminPlayerRecord>(`/admin/console/players/${encodeURIComponent(userId)}`),
  moderatePlayer: (userId: string, body: { kind: 'warning' | 'restriction' | 'suspension' | 'escalation' | 'note'; reason: string; details?: string; hours?: number; reportId?: string }) =>
    request<{ ok: boolean; actionId: string }>(`/admin/console/players/${encodeURIComponent(userId)}/moderation`, { method: 'POST', body }),
  revokeModeration: (actionId: string, reason: string) =>
    request<{ ok: boolean }>(`/admin/console/moderation/${encodeURIComponent(actionId)}/revoke`, { method: 'POST', body: { reason } }),
  adminAppeals: (status: 'open' | 'all' = 'open') =>
    request<AdminAppeal[]>(`/admin/console/appeals?status=${status}`),
  reviewAppeal: (id: string, status: 'upheld' | 'overturned', note: string) =>
    request<{ ok: boolean }>(`/admin/console/appeals/${encodeURIComponent(id)}/review`, { method: 'POST', body: { status, note } }),
  adminSupport: (status = 'open', q = '') =>
    request<AdminSupportRequest[]>(`/admin/console/support?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`),
  adminSupportRequest: (id: string) =>
    request<AdminSupportDetail>(`/admin/console/support/${encodeURIComponent(id)}`),
  updateAdminSupport: (id: string, body: { status?: string; priority?: string; assignee?: string | null; note?: string }) =>
    request<{ ok: boolean; status: string }>(`/admin/console/support/${encodeURIComponent(id)}`, { method: 'POST', body }),
  createAdminSupport: (body: { handle?: string; category: string; subject: string; body?: string; priority?: string }) =>
    request<{ ok: boolean; id: string }>('/admin/console/support', { method: 'POST', body }),
  adminAnnouncements: () => request<AdminAnnouncement[]>('/admin/console/announcements'),
  publishAnnouncement: (body: { title: string; body?: string; severity?: string; expiresAt?: number }) =>
    request<{ ok: boolean; id: string }>('/admin/console/announcements', { method: 'POST', body }),
  retireAnnouncement: (id: string) =>
    request<{ ok: boolean }>(`/admin/console/announcements/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminBuildings: (q = '') =>
    request<AdminBuildings>(`/admin/console/buildings?q=${encodeURIComponent(q)}`),
  updateAdminBuilding: (id: string, body: { kind: 'world' | 'suite'; access?: string; status?: string; isOfficial?: boolean; published?: boolean; isPublic?: boolean }) =>
    request<{ ok: boolean }>(`/admin/console/buildings/${encodeURIComponent(id)}`, { method: 'POST', body }),
  adminRoomAccess: (roomId = '') =>
    request<AdminRoomAccess[]>(`/admin/console/rooms/access?roomId=${encodeURIComponent(roomId)}`),
  grantRoomAccess: (body: { roomId: string; roomKind: 'suite' | 'world'; handle: string; accessLevel?: 'view' | 'enter' | 'manage'; reason: string; expiresAt?: number }) =>
    request<{ ok: boolean; id: string }>('/admin/console/rooms/access', { method: 'POST', body }),
  revokeRoomAccess: (id: string) =>
    request<{ ok: boolean }>(`/admin/console/rooms/access/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  adminNotifications: () => request<LoftNotification[]>('/admin/console/notifications'),
  markAdminNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/admin/console/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  myModerationActions: () => request<AdminPlayerRecord['moderation']>('/moderation/actions'),
  myAppeals: () => request<{ id: string; actionId: string; message: string; status: string; reviewNote: string; createdAt: number; reviewedAt: number | null }[]>('/moderation/appeals'),
  submitAppeal: (actionId: string, message: string) =>
    request<{ ok: boolean; id: string }>('/moderation/appeals', { method: 'POST', body: { actionId, message } }),
  mySupportRequests: () => request<{ id: string; category: string; subject: string; body: string; status: string; priority: string; createdAt: number; updatedAt: number; closedAt: number | null }[]>('/support/requests'),
  createSupportRequest: (body: { category: string; subject: string; body?: string }) =>
    request<{ ok: boolean; id: string }>('/support/requests', { method: 'POST', body }),
  notifications: () => request<LoftNotification[]>('/notifications'),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/notifications/${encodeURIComponent(id)}/read`, { method: 'POST' }),
  assignStaffRole: (body: { handle: string; role: Exclude<LoftStaffRole, 'founder'>; departments: string[] }) =>
    request<{ ok: boolean; role: string; displayRole: string; color: string }>('/admin/console/staff', { method: 'POST', body }),
  adminConsole: (q = '') => request<AdminConsoleData>(`/admin/console${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  assignStaff: (body: { handle: string; role: Exclude<LoftStaffRole, 'founder'>; departments: string[] }) =>
    request<{ ok: boolean }>('/admin/console/staff', { method: 'POST', body }),
  removeStaff: (userId: string) =>
    request<{ ok: boolean }>(`/admin/console/staff/${encodeURIComponent(userId)}`, { method: 'DELETE' }),
  updateAdminReport: (id: string, status: 'reviewed' | 'actioned') =>
    request<{ ok: boolean }>(`/admin/console/reports/${encodeURIComponent(id)}`, { method: 'POST', body: { status } }),
  setPlayerSuspension: (userId: string, hours: number) =>
    request<{ ok: boolean; suspendedUntil: number }>(`/admin/console/players/${encodeURIComponent(userId)}/suspension`, { method: 'POST', body: { hours } }),

  /* --------------------------- creator assets --------------------------- */
  adminAssets: (q = '', status = 'all') =>
    request<AdminAssetConsole>(
      `/admin/creator/assets?q=${encodeURIComponent(q)}&status=${encodeURIComponent(status)}`
    ),
  updateAdminAsset: (id: string, patch: AdminAssetPatch) =>
    request<{ asset: AdminAssetRecord; overrides: AdminAssetOverride[] }>(
      `/admin/creator/assets/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: patch }
    ),
  creatorLibrary: () =>
    request<{ version: number; coverage: { total: number; families: number; themed: number } }>(
      '/creator/library',
      { auth: false }
    ),

  monitoring: () => request<LiveGameMonitoring>('/admin/monitoring'),
  presence: () =>
    request<{
      online: number;
      instances: { id: string; kind: string; count: number; capacity: number }[];
      cityCapacity: number;
    }>('/presence', { auth: false }),

  /** Server-owned transit routes (stops + labels). */
  transit: () =>
    request<{
      lines: {
        id: string;
        label: string;
        kind: 'bus' | 'rail';
        color?: string;
        stops: { id: string; name: string; x: number; z: number }[];
      }[];
      taxis: TransitDestination[];
      hubs: TransitHub[];
    }>('/transit', { auth: false }),

  /** Server-validated destinations for intercity rail and flights. */
  travelDestinations: () =>
    request<{ city: TravelDestination[]; worlds: TravelDestination[] }>(
      '/travel/destinations',
      { auth: false }
    ),

  /** Party snapshot for reconnect/resync; actions run over the socket. */
  party: () =>
    request<{
      party: {
        id: string;
        leaderId: string;
        members: { userId: string; handle: string; displayName: string }[];
        invites: { userId: string; handle: string; displayName: string }[];
        maxMembers: number;
        createdAt: number;
      } | null;
      invites: {
        id: string;
        leaderId: string;
        members: { userId: string; handle: string; displayName: string }[];
        invites: { userId: string; handle: string; displayName: string }[];
        maxMembers: number;
        createdAt: number;
      }[];
    }>('/party'),

  chatHistory: (params: { scope: string; scopeId?: string; with?: string }) => {
    const search = new URLSearchParams({ scope: params.scope });
    if (params.scopeId) search.set('scopeId', params.scopeId);
    if (params.with) search.set('with', params.with);
    return request<
      {
        id: string;
        body: string;
        createdAt: number;
        from: { userId: string; handle: string; displayName: string };
      }[]
    >(`/chat/history?${search.toString()}`);
  },
};
