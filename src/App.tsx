import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PencilRuler } from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { AvatarModal } from './components/AvatarModal';
import { CityMapModal } from './components/CityMapModal';
import { BuildingDirectoryModal } from './components/BuildingDirectoryModal';
import { BuildingMapModal, type MapRouteView, type MapTarget } from './components/BuildingMapModal';
import type { MapScene } from './hud/buildingMapDraw';
import { mapSceneForLocation, planMapRoute, sceneRoute } from '../shared/building-map.mjs';
import { LiftCabView, LiftLandingPanel } from './components/LiftCabView';
import { CheckOutDialog } from './components/CheckOutDialog';
import { HotelDoorTerminalModal } from './components/HotelDoorTerminalModal';
import { HotelDoorbellModal, type DoorbellRequest } from './components/HotelDoorbellModal';
import { DoorActionsModal } from './components/DoorActionsModal';
import { TravelModal } from './components/TravelModal';
import { TaxiDestinationModal } from './components/TaxiDestinationModal';
import { TravelTransition, type TransitionMode } from './components/TravelTransition';
import { isHousekeepingFloor, roomRangeLabel } from '../shared/hotel-layout.mjs';
import { outfitFromAvatar } from '../shared/character.mjs';
import {
  applyDoorAction,
  canPassDoor,
  doorIdsForLocation,
  doorStateOrDefault,
  sanitizeDoorState,
} from '../shared/doors.mjs';
import type { DoorState } from '../shared/doors.d.ts';
import { localDoorFallbackAllowed, mergeDoorRecord } from '../shared/door-interaction.mjs';
import { RoomSettingsModal } from './components/RoomSettingsModal';
import { MeridianDesignEditor } from './components/MeridianDesignEditor';
import { SyncConflictModal } from './components/SyncConflictModal';
import { ShopModal } from './components/ShopModal';
import { BankModal } from './components/BankModal';
import { WalletModal } from './components/WalletModal';
import { InventoryModal } from './components/InventoryModal';
import { WorldsModal } from './components/WorldsModal';
import { WorldStudio } from './components/WorldStudio';
import { GameInterface } from './hud/GameInterface';
import { HudCustomizer } from './hud/HudCustomizer';
import { useHudLayout } from './hud/useHudLayout';
import { playerVitals, usePlayerVitals } from './game/vitals';
import type { HudElementId } from './hud/hudLayoutTypes';
import { MediaPanel, type MediaPanelTarget } from './hud/MediaPanel';
import { GameMenu } from './hud/GameMenu';
import { AdminDashboard } from './components/AdminDashboard';
import { FirstLoginPassword } from './components/FirstLoginPassword';
import { SocialPanel } from './hud/SocialPanel';
import { PlayerCard } from './hud/PlayerCard';
import { sameLocationBucket } from '../shared/presence.mjs';
import { levelForLocation, shellAt, shellById, suiteShellForRoom } from '../shared/meridian-shells.mjs';
import type { BuildAssetDetails, BuildController, SocialIntent } from './hud/types';
import {
  CREATOR_THEME_PRESETS,
  creatorMetadataFor,
  familyForCatalogId,
  finishRecord,
  SCALE_MAX,
  SCALE_MIN,
} from './game/creatorLibrary';
import {
  PRECISION_STEP,
  finishIsAllowed,
  snapPosition,
} from '../shared/creator/library.mjs';
import { PlatformNotice } from './components/PlatformNotice';
import { useDeviceEnvironment } from './game/platform';
import { touchInput } from './game/touchInput';
import { resolveHudPresentation } from '../shared/hud-presentation.mjs';
import {
  ROOM_TEMPLATES,
  roomTemplateById,
  roomTemplateForSuiteType,
  roomTemplateState,
} from '../shared/room-templates.mjs';
import { MOBILE_GAMEPLAY_MESSAGE } from '../shared/device-platform.mjs';

// Three.js is only needed once the world renders; lazy-loading keeps the
// sign-in wall light.
const RoomViewport = lazy(() =>
  import('./components/RoomViewport').then((module) => ({ default: module.RoomViewport }))
);
import {
  api,
  type MeridianRoomDesign,
  type OutfitConfig,
  type SavedOutfit,
  type TravelDestination,
  type WorldSummary,
} from './net/api';
import type { DesignStudioBridge } from './game/resort/types';
import { VOICE_RANGE_INFO } from '../shared/voice-controls.mjs';
import {
  ENTERTAINMENT_FLOOR,
  ROOFTOP_FLOOR,
  floorForRoom,
  levelPurpose,
} from '../shared/hotel-layout.mjs';
import { isEditableElement } from '../shared/desktop-shortcuts.mjs';
import { bindingMatchesEvent } from '../shared/keybindings.mjs';
import { useKeybindings } from './game/keybindings';
import { wallAxis } from '../shared/room-walls.mjs';
import { MAX_LEVELS, joinWallRun, normalizeFloors } from '../shared/building.mjs';
import { useSession } from './session';
import { useSettings } from './platform/settings';
import { resolveGraphicsProfile } from '../shared/graphics-profile.mjs';
import type { GameEntry } from './platform/types';
import { sfx } from './game/audio';
import { RoomFade } from './brand/RoomFade';
import { BootScreen } from './brand/BootScreen';
import {
  DEFAULT_AVATAR,
  getCatalogItem,
  GRID_SIZE,
  HOTEL_RESIDENTS,
  PLAYER_SUITE_FLOOR,
  PLAYER_SUITE_NUMBER,
  ROOM_PRESETS,
} from './game/catalog';
import { guestRoomSnapshot } from './game/guestRoom';
import { stairDestination } from '../shared/stairs.mjs';
import { presentCityLabel } from './game/cityLayout';
import { fixtureApplies, isLightFixture, lightZoneId } from '../shared/light-fixtures.mjs';
import { getEffectiveSize, isValidPlacement, roomFacingRotation, SNAP_STEP, snapGrid } from './game/gridMath';
import type {
  ActiveResident,
  AvatarConfig,
  EmoteType,
  FurnitureCategory,
  GameMode,
  LightingMood,
  RoomSurfaceConfig,
  PlacedItem,
  ViewMode,
  WorldLocation,
} from './game/types';

type LevelStyles = NonNullable<RoomSurfaceConfig['floors']>;

/** normalizeFloors is a plain-JS rule module; narrow it for the typed editor. */
const styleFloors = (surfaces: RoomSurfaceConfig, roomItems: PlacedItem[]): LevelStyles =>
  normalizeFloors(surfaces, roomItems) as LevelStyles;

const STORAGE_KEY = 'friendr_foundation_room_v1';

/** Turn a flush piece around when its front is stored pointing at the wall. */
function faceItemsIntoRoom(list: PlacedItem[]): PlacedItem[] {
  let changed = false;
  const next = list.map((item) => {
    const rot = roomFacingRotation(item);
    if (rot === item.rot) return item;
    changed = true;
    return { ...item, rot };
  });
  return changed ? next : list;
}
// Copies kept when a device/account conflict is settled, so the losing side is
// never destroyed. Local only; never uploaded.
const ACCOUNT_BACKUP_KEY = 'loftlife_account_suite_backup_v1';
const DEVICE_BACKUP_KEY = 'loftlife_device_suite_backup_v1';
// Voice range and microphone mode both live in the session (see
// shared/voice-controls.mjs), so desktop keys and phone controls share one
// state. These are only presentation labels.

interface SavedState {
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  avatar: AvatarConfig;
  roomName: string;
}

function loadSavedState(storageKey = STORAGE_KEY): SavedState {
  try {
    const raw =
      localStorage.getItem(storageKey);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SavedState>;
      if (Array.isArray(parsed.items) && parsed.surfaces && parsed.avatar) {
        return {
          items: parsed.items,
          surfaces: parsed.surfaces,
          mood: parsed.mood ?? 'morning',
          avatar: { ...DEFAULT_AVATAR, ...parsed.avatar },
          roomName: parsed.roomName || 'Sunlit Loft',
        };
      }
    }
  } catch {
    // Fallback to default preset
  }
  const preset = ROOM_PRESETS[0];
  return {
    items: preset.items,
    surfaces: preset.surfaces,
    mood: preset.mood,
    avatar: DEFAULT_AVATAR,
    roomName: preset.name,
  };
}

interface SuiteSnapshot {
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  roomName: string;
  avatar: AvatarConfig;
}

const avatarFingerprint = (avatar: AvatarConfig) =>
  [
    avatar.name,
    avatar.skinTone,
    avatar.hairStyle,
    avatar.hairColor,
    avatar.topStyle,
    avatar.topColor,
    avatar.bottomColor,
    avatar.shoeColor,
    avatar.accessory,
    avatar.bottomStyle ?? '',
    avatar.jewelry ?? '',
    avatar.carry ?? '',
    avatar.facialHair ?? '',
    avatar.eyebrows ?? '',
    avatar.eyeStyle ?? '',
    avatar.makeupStyle ?? '',
  ].join(':');

/** Identity of a suite + character, ignoring server/local id churn. */
function suiteFingerprint(state: SuiteSnapshot): string {
  const items = state.items
    .map((item) =>
      [
        item.catalogId,
        item.gx,
        item.gz,
        item.rot,
        item.wall ?? '',
        item.color,
        item.active === false ? 'off' : 'on',
      ].join(':')
    )
    .sort()
    .join('|');
  return [
    state.roomName.trim(),
    state.mood,
    state.surfaces.floor,
    state.surfaces.wall,
    avatarFingerprint(state.avatar),
    items,
  ].join('::');
}

function defaultSnapshot(): SuiteSnapshot {
  const preset = ROOM_PRESETS[0];
  return {
    items: preset.items,
    surfaces: preset.surfaces,
    mood: preset.mood,
    roomName: preset.name,
    avatar: DEFAULT_AVATAR,
  };
}

/** A save that still matches the starting loft is not progress worth a prompt. */
function hasDeviceProgress(saved: SavedState): boolean {
  try {
    return suiteFingerprint(saved) !== suiteFingerprint(defaultSnapshot());
  } catch {
    return true;
  }
}

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return isEditableElement(el);
}

function keepBackup(key: string, payload: Record<string, unknown>) {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: new Date().toISOString(), ...payload }));
  } catch {
    // A full quota must not block the choice; the main save still applies.
  }
}

function readPortraitOrientation(): boolean {
  if (typeof window === 'undefined') return true;
  const query = window.matchMedia?.('(orientation: portrait)');
  if (query) return query.matches;
  return window.innerHeight >= window.innerWidth;
}

interface AppProps {
  /** Which destination the platform opened; the dashboard is never rendered here. */
  entry?: GameEntry;
  /** Return to the LoftLife platform without destroying the account session. */
  onExitPlatform?: () => void;
}

export default function App({ entry, onExitPlatform }: AppProps = {}) {
  const session = useSession();
  const playerSuiteNumber = session.status === 'guest'
    ? session.guestRoomNumber ?? '801'
    : session.suite?.number ?? PLAYER_SUITE_NUMBER;
  const playerSuiteFloor =
    session.status === 'guest'
      ? floorForRoom(session.guestRoomNumber ?? '') || PLAYER_SUITE_FLOOR
      : session.suite?.floor ?? PLAYER_SUITE_FLOOR;
  const { settings, update: updateSettings } = useSettings();

  // Server-owned state wins when signed in; localStorage stays the offline path.
  // Read once on mount — later edits flow through state and the save effects below.
  const initial = useMemo(() => {
    if (session.suite && session.profile) {
      return {
        items: session.suite.items,
        surfaces: session.suite.surfaces,
        mood: session.suite.mood,
        avatar: session.profile.avatar,
        roomName: session.suite.name,
      };
    }
    if (session.status === 'guest') {
      const guest = guestRoomSnapshot();
      return {
        ...guest,
        avatar: { ...DEFAULT_AVATAR, name: session.guestName ? `Guest - ${session.guestName}` : 'Guest' },
      };
    }
    return loadSavedState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const devCaptureParams =
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const devCaptureCity = devCaptureParams?.get('dev') === 'capture-city';
  const devQaDoorway = devCaptureParams?.get('dev') === 'qa-doorway';
  const devCaptureInterior = devCaptureParams?.get('dev') === 'capture-interior';
  const devCaptureFloor = devCaptureParams?.get('dev') === 'capture-floor';
  const devCaptureFloorNumber = Number(devCaptureParams?.get('floor') ?? 3);
  const devCaptureShot = devCaptureParams?.get('shot');
  const devCaptureQuality = devCaptureCity ? devCaptureParams?.get('quality') : null;
  const [location, setLocation] = useState<WorldLocation>(() => {
    // City entry used to drop people on the hotel doorstep. Everyone starts
    // inside their own room; capture mode is the only outdoor boot.
    if (devCaptureCity) return 'world';
    if (devCaptureFloor) return 'hallway';
    if (devCaptureInterior && devCaptureShot === 'lobby') return 'lobby';
    // Floor 1 destination stills (atrium and each wing) are lobby shots.
    if (devCaptureInterior && devCaptureShot?.startsWith('floor1-')) return 'lobby';
    if (devCaptureInterior && devCaptureShot === 'airport') return 'airport';
    if (devCaptureInterior && devCaptureShot === 'store') return 'clothing_store';
    if (devCaptureInterior && (devCaptureShot === 'casino' || devCaptureShot?.startsWith('l2-'))) return 'casino';
    if (devCaptureInterior && devCaptureShot === 'marketplace') return 'marketplace';
    if (devCaptureInterior && devCaptureShot === 'hallway') return 'hallway';
    if (devCaptureInterior && devCaptureShot === 'resort-wing') return 'resort-wing';
    if (devCaptureInterior && devCaptureShot === 'entertainment-wing') return 'entertainment-wing';
    if (devCaptureInterior && devCaptureShot?.startsWith('roof')) return 'rooftop';
    if (devCaptureInterior && devCaptureShot === 'window-in') return 'world';
    return 'room';
  });

  useEffect(() => {
    if (!devCaptureCity) return;
    setLocation('world');
    setMode('walk');
    setViewMode('isometric');
    session.enterCity();
  }, [devCaptureCity, session]);
  // Enforce the clean-room world boundary even for legacy transitions
  // initiated by elevators, stairs, saved deep links, or older UI callbacks.
  useEffect(() => {
    if (location !== 'room') setLocation('room');
  }, [location]);

  const [hallwayFloor, setHallwayFloor] = useState<number>(() =>
    devCaptureFloor && [3, 4, 5, 6, 7, 8, 9].includes(devCaptureFloorNumber) ? devCaptureFloorNumber : playerSuiteFloor
  );
  useEffect(() => { if (session.suite) setHallwayFloor(session.suite.floor); }, [session.suite?.floor]);
  const [unlockedRooms, setUnlockedRooms] = useState<string[]>(() => session.status === 'guest' && session.guestRoomNumber ? [session.guestRoomNumber] : []);
  const [mainDoorUnlocked, setMainDoorUnlocked] = useState<boolean>(session.status === 'guest');
  const [roomDoorUnlocked, setRoomDoorUnlocked] = useState<boolean>(session.status === 'guest');
  const [activeResident, setActiveResident] = useState<ActiveResident | null>(null);
  const [targetVisitResident, setTargetVisitResident] = useState<ActiveResident | null>(null);
  const [doorTerminalOpen, setDoorTerminalOpen] = useState(false);
  // Real hotel doorbell: an incoming ring from a visitor at this suite's door,
  // and the visitor's own outgoing ring while waiting for an answer.
  const [doorbellRequest, setDoorbellRequest] = useState<DoorbellRequest | null>(null);
  const [doorbellOutgoing, setDoorbellOutgoing] = useState<{
    requestId: string;
    roomNumber: string;
  } | null>(null);
  const [elevatorModalOpen, setElevatorModalOpen] = useState(false);
  const [checkOutOpen, setCheckOutOpen] = useState(false);
  const [doorPanelId, setDoorPanelId] = useState<string | null>(null);
  const [doorPanelPosition, setDoorPanelPosition] = useState<{ x: number; y: number } | null>(null);
  // Doors the player acted on while the realtime socket could not carry the
  // request. The authority still owns door state; this overlay only exists so
  // a guest is never sealed inside their own room by a reconnect, and it is
  // dropped the moment the authority answers again.
  const [localDoors, setLocalDoors] = useState<Record<string, DoorState>>({});
  const [travelMode, setTravelMode] = useState<'rail' | 'air' | null>(null);
  const [travelDestinations, setTravelDestinations] = useState<{
    city: TravelDestination[];
    worlds: TravelDestination[];
  }>({ city: [], worlds: [] });
  const [travelLoading, setTravelLoading] = useState(false);
  const [travelError, setTravelError] = useState<string | null>(null);
  const [elevatorTransition, setElevatorTransition] = useState<{
    label: string;
    detail: string;
    startedAt: number;
    arriveAt: number;
  } | null>(null);
  // Walk-in lifts: the landing panel is open on this floor, and the player is
  // inside this shared car shell. The car owns the floor, not the client.
  const [liftPanelFloor, setLiftPanelFloor] = useState<number | null>(null);
  const [liftRide, setLiftRide] = useState<{ elevatorId: string; shellId: string } | null>(null);
  // One automatic retry when the authority has to reopen the doors for us.
  const liftRetryRef = useRef<string | null>(null);
  const [sceneTransition, setSceneTransition] = useState<{
    mode: TransitionMode;
    label: string;
    detail: string;
    startedAt: number;
    arriveAt: number;
  } | null>(null);
  const [clothingStoreOpen, setClothingStoreOpen] = useState(false);
  const [furnitureShopOpen, setFurnitureShopOpen] = useState(false);
  // City directory: one-shot walk-in request handed to the viewport.
  const [travelRequest, setTravelRequest] = useState<{
    x: number;
    z: number;
    label: string;
    yaw: number;
    at: number;
  } | null>(null);
  const [avatarStudioMode, setAvatarStudioMode] = useState<'mirror' | 'salon' | 'closet' | 'studio'>('studio');
  const [localOutfits, setLocalOutfits] = useState<SavedOutfit[]>(() => {
    try {
      const raw = localStorage.getItem('loftlife_outfits_local_v2');
      return raw ? (JSON.parse(raw) as SavedOutfit[]) : [];
    } catch {
      return [];
    }
  });

  // Runtime environment decides controls and gameplay access. Width is never
  // used: a narrow desktop window stays a desktop, and a mobile PWA is still a
  // mobile browser rather than the Android APK.
  const device = useDeviceEnvironment();
  // One resolved renderer budget for every platform: the account's graphics
  // preferences clamped to what this device can actually sustain.
  const graphicsProfile = useMemo(
    () =>
      resolveGraphicsProfile(settings.graphics, {
        deviceClass: device.deviceClass,
        lowPower: device.lowPowerGraphics,
        cores: typeof navigator !== 'undefined' ? navigator.hardwareConcurrency ?? null : null,
        memory:
          typeof navigator !== 'undefined'
            ? (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null
            : null,
        devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      }),
    [settings.graphics, device.deviceClass, device.lowPowerGraphics]
  );
  const gameplayAllowed = device.gameplayAllowed;
  const touchDevice = device.controls === 'touch';
  // Only phones and tablets derive the camera from orientation. A hybrid
  // desktop that briefly uses its touchscreen must keep the view the player
  // already chose.
  const mobileRuntime = device.deviceClass === 'mobile' || device.deviceClass === 'tablet';
  const [isPortrait, setIsPortrait] = useState<boolean>(() => readPortraitOrientation());
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (!mobileRuntime) return 'isometric';
    const preference = settings.camera.mobileMode;
    if (preference === 'isometric') return 'isometric';
    if (preference === 'third-person') return 'play';
    return readPortraitOrientation() ? 'isometric' : 'play';
  });
  const [mode, setMode] = useState<GameMode>(() =>
    entry?.kind === 'suite' && entry.edit ? 'edit' : gameplayAllowed ? 'walk' : 'edit'
  );
  const [items, setItems] = useState<PlacedItem[]>(initial.items);
  const [history, setHistory] = useState<PlacedItem[][]>([]);
  const [surfaces, setSurfaces] = useState<RoomSurfaceConfig>(initial.surfaces);
  const [mood, setMood] = useState<LightingMood>(initial.mood);
  const [roomName, setRoomName] = useState<string>(initial.roomName);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(initial.avatar);

  const [activeWorld, setActiveWorld] = useState<WorldSummary | null>(null);
  const [mediaTarget, setMediaTarget] = useState<MediaPanelTarget | null>(null);
  const [personalVolume, setPersonalVolume] = useState(() => {
    const raw = localStorage.getItem('loftlife.media.volume');
    const saved = raw == null ? Number.NaN : Number(raw);
    return Number.isFinite(saved) ? Math.max(0, Math.min(100, saved)) : 80;
  });
  const [personalMuted, setPersonalMuted] = useState(false);
  const [playbackUnmuted, setPlaybackUnmuted] = useState(false);
  useEffect(() => {
    localStorage.setItem('loftlife.media.volume', String(personalVolume));
  }, [personalVolume]);
  // A guest session can begin or end without remounting the platform. Switch
  // cleanly between the temporary hotel room and the user's normal offline or
  // registered suite instead of carrying the previous room into guest mode.
  const previousSessionStatusRef = useRef(session.status);
  useEffect(() => {
    const previous = previousSessionStatusRef.current;
    previousSessionStatusRef.current = session.status;
    if (session.status === 'guest' && previous !== 'guest') {
      const guest = guestRoomSnapshot();
      setItems(guest.items);
      setSurfaces(guest.surfaces);
      setMood(guest.mood);
      setRoomName('Guest Room');
      setAvatarConfig({
        ...DEFAULT_AVATAR,
        name: session.guestName ? `Guest - ${session.guestName}` : 'Guest',
      });
      setActiveWorld(null);
      setActiveResident(null);
      if (!devCaptureInterior && !devCaptureFloor) setLocation('room');
      setHallwayFloor(
        devCaptureFloor ? devCaptureFloorNumber : session.guestRoomNumber ? floorForRoom(session.guestRoomNumber) : PLAYER_SUITE_FLOOR
      );
      setUnlockedRooms(session.guestRoomNumber ? [session.guestRoomNumber] : []);
      setMainDoorUnlocked(true);
      setRoomDoorUnlocked(true);
      setMode('walk');
    } else if (previous === 'guest' && session.status === 'offline') {
      const saved = loadSavedState();
      setItems(saved.items);
      setSurfaces(saved.surfaces);
      setMood(saved.mood);
      setRoomName(saved.roomName);
      setAvatarConfig(saved.avatar);
      setActiveWorld(null);
      setActiveResident(null);
      // Capture shots own their location, including the new wing/rooftop shots.
      if (!devCaptureInterior && !devCaptureFloor) setLocation('room');
      setHallwayFloor(devCaptureFloor ? devCaptureFloorNumber : playerSuiteFloor);
      setUnlockedRooms([]);
      setMainDoorUnlocked(false);
      setRoomDoorUnlocked(false);
      setMode(gameplayAllowed ? 'walk' : 'edit');
    }
  }, [session.status, session.guestName, session.guestRoomNumber, playerSuiteFloor, gameplayAllowed]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  // The world/controls sheet is a detail view opened from the central menu.
  const [socialIntent, setSocialIntent] = useState<SocialIntent>('chat');
  const [shopOpen, setShopOpen] = useState(false);
  const [bankOpen, setBankOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [bankAtm, setBankAtm] = useState<string | undefined>(undefined);
  const [worldsOpen, setWorldsOpen] = useState(false);
  const [studioWorldId, setStudioWorldId] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const controls = useKeybindings({
    online: session.status === 'online',
    userId: session.user?.id ?? null,
  });
  // HUD layout lives on the account (local cache while signed out).
  const hud = useHudLayout({
    online: session.status === 'online',
    userId: session.user?.id ?? null,
  });
  const vitals = usePlayerVitals();

  // Every player starts at full vitals when the session/account changes.
  useEffect(() => {
    playerVitals.reset();
  }, [session.user?.id, session.status]);

  // Walk & Emote state
  const [activeEmote, setActiveEmote] = useState<EmoteType>('idle');
  const [emoteTriggerId, setEmoteTriggerId] = useState(0);
  const [walkHint, setWalkHint] = useState<string | null>(null);
  const [npcChat, setNpcChat] = useState<{ speaker: string; message: string } | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [proximityPrompt, setProximityPrompt] = useState<string | null>(null);
  const hintTimerRef = useRef<number | null>(null);
  const npcChatTimerRef = useRef<number | null>(null);

  // Edit mode state
  const [editTab, setEditTab] = useState<'catalog' | 'surfaces' | 'presets'>('catalog');
  const [categoryFilter, setCategoryFilter] = useState<'all' | FurnitureCategory>('all');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  // Multi-select: the primary is `selectedUid` and the full set lives here.
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<PlacedItem[][]>([]);
  const [placingCatalogId, setPlacingCatalogId] = useState<string | null>(null);
  const [placingRotation, setPlacingRotation] = useState<0 | 1 | 2 | 3>(0);
  const [placingColor, setPlacingColor] = useState<string>('#e6dfd3');
  // Creator customization for the piece about to be placed.
  const [placingFinish, setPlacingFinish] = useState<string | null>(null);
  const [placingScale, setPlacingScale] = useState(1);
  const [placingYaw, setPlacingYaw] = useState(0);
  // Placement assistance. Grid/rotation snapping can be switched off for
  // precise work; surface alignment keeps small pieces on their host.
  const [snap, setSnap] = useState({ grid: true, rotation: true, surfaces: true });
  // RoomViewport owns the live ghost; it publishes a confirm action so the HUD
  // can commit a placement without a second click on the floor plane.
  const placementApiRef = useRef<{ confirm?: () => void } | null>(null);
  const [movingUid, setMovingUid] = useState<string | null>(null);
  // Which storey is being edited / walked. Level 0 is the ground floor.
  const [activeLevel, setActiveLevel] = useState(0);

  // UI Chrome state
  const [dockCollapsed, setDockCollapsed] = useState(() => device.controls === 'touch');
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [roomSettingsOpen, setRoomSettingsOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  // Signed in, but the device suite and the account suite disagree. Writes to
  // the account are paused until the player picks one.
  const [conflict, setConflict] = useState<{ device: SavedState; account: SuiteSnapshot } | null>(
    null
  );
  const [conflictOpen, setConflictOpen] = useState(false);
  const [syncPaused, setSyncPaused] = useState(false);
  // Account writes stay blocked until the screen has adopted the account copy,
  // so a stale device mirror can never be pushed over it on boot. When the app
  // mounts directly into an online session (the platform opens the suite after
  // sign-in), `initial` above has already adopted the server suite, so writes
  // are safe immediately; otherwise the status effect below flips this once the
  // account copy has been adopted.
  const onlineReadyRef = useRef(
    session.status === 'online' && Boolean(session.suite) && Boolean(session.profile)
  );
  const [cityMapOpen, setCityMapOpen] = useState(false);
  const [buildingMapOpen, setBuildingMapOpen] = useState(false);
  const [buildingDirectoryOpen, setBuildingDirectoryOpen] = useState(false);
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);
  const [shareDestination, setShareDestination] = useState(false);
  // HUD customization floats beside the live HUD, so it never hides the preview.
  const [hudCustomizerOpen, setHudCustomizerOpen] = useState(false);
  const [hudArrange, setHudArrange] = useState(false);
  const [cityStreet, setCityStreet] = useState('M St & 15th St');
  // Z toggles the camera distance only: close avatar view vs wide room view.
  const [closeZoom, setCloseZoom] = useState(false);
  // F toggles Follow Character in Isometric Mode; Third-Person always follows.
  const [followCharacter, setFollowCharacter] = useState(true);
  // `known` stays false until the 3D scene has reported a real position, so the
  // gateway never receives the placeholder origin as a spawn claim.
  const playerPoseRef = useRef({
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    known: false,
    zone: 'city',
    room: null as string | null,
  });

  // Dev-only probe so each runtime can be exercised without guessing from CSS.
  useEffect(() => {
    if (!(import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV) return;
    (window as unknown as Record<string, unknown>).__loftlife_env = device;
    // Live pose probe for the dev preview (?hudDebug=1); the ref is mutated by
    // the render loop, so reading it in the console stays current.
    (window as unknown as Record<string, unknown>).__loftlife_pose = playerPoseRef.current;
  }, [device]);

  useEffect(() => {
    const update = () => setIsPortrait(readPortraitOrientation());
    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    const query = window.matchMedia?.('(orientation: portrait)');
    query?.addEventListener?.('change', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      query?.removeEventListener?.('change', update);
    };
  }, []);

  // Mobile camera mode follows orientation by default. Players can lock either
  // view in Settings; editing temporarily pins the isometric build camera.
  // Desktop retains manual switching with V.
  useEffect(() => {
    if (!mobileRuntime || mode === 'edit') return;
    const preference = settings.camera.mobileMode;
    const next = preference === 'isometric'
      ? 'isometric'
      : preference === 'third-person'
      ? 'play'
      : isPortrait ? 'isometric' : 'play';
    setViewMode(next);
  }, [mobileRuntime, isPortrait, mode, settings.camera.mobileMode]);

  // Mobile browsers and unsupported runtimes get the loft manager only: no
  // walking, no worlds, no second camera. This is enforced in app state, not
  // just by hiding the entry buttons.
  useEffect(() => {
    if (gameplayAllowed) return;
    setActiveWorld(null);
    setActiveResident(null);
    setLocation('room');
    setMode('edit');
    setViewMode('isometric');
    setSelectedUid(null);
    setPlacingCatalogId(null);
    setMovingUid(null);
  }, [gameplayAllowed]);
  // Capture shots have to land after the mobile-runtime lock, which otherwise
  // pulls every boot back into the suite.
  useEffect(() => {
    if (!devCaptureInterior) return;
    if (devCaptureShot === 'lobby') setLocation('lobby');
    else if (devCaptureShot === 'airport') setLocation('airport');
    else if (devCaptureShot === 'store') setLocation('clothing_store');
    else if (devCaptureShot === 'casino' || devCaptureShot?.startsWith('l2-')) setLocation('casino');
    else if (devCaptureShot === 'marketplace') setLocation('marketplace');
    else if (devCaptureShot === 'hallway') setLocation('hallway');
    else if (devCaptureShot === 'resort-wing') setLocation('resort-wing');
    else if (devCaptureShot === 'entertainment-wing') setLocation('entertainment-wing');
    else if (devCaptureShot?.startsWith('roof')) setLocation('rooftop');
    else if (devCaptureShot === 'suite-tv') {
      const marco = HOTEL_RESIDENTS.find((resident) => resident.roomNumber === '608');
      if (marco) setActiveResident(marco);
      setLocation('resident_room');
    }
    setMode('walk');
    // `&view=play` keeps the normal chase camera for QA shots of the ceiling.
    const play = new URLSearchParams(window.location.search).get('view') === 'play';
    setViewMode(play ? 'play' : 'isometric');
  }, [devCaptureInterior, devCaptureShot, gameplayAllowed, session.status]);

  // Dev-only still capture for each residential floor: land on the loop and
  // frame the whole plate. Used by `scripts/capture-residential-floors.mjs`.
  useEffect(() => {
    if (!devCaptureFloor) return;
    if ([3, 4, 5, 6, 7, 8, 9].includes(devCaptureFloorNumber)) {
      setHallwayFloor(devCaptureFloorNumber);
    }
    setLocation('hallway');
    setMode('walk');
    setViewMode('isometric');
  }, [devCaptureFloor, devCaptureFloorNumber, gameplayAllowed, session.status]);

  // Dev-only QA bridge for the two-client interior/door browser suite
  // (`?dev=qa-doorway`). It exposes the same React setters and gateway action
  // path the UI uses, so a headless browser can place two players and then
  // exercise real keyboard movement against authoritative door state.
  useEffect(() => {
    if (!devQaDoorway && !devCaptureFloor) return;
    const target = window as unknown as Record<string, unknown>;
    target.__loftlife_qa = {
      get status() {
        return session.status;
      },
      get playerSuiteNumber() {
        return playerSuiteNumber;
      },
      get playerSuiteFloor() {
        return playerSuiteFloor;
      },
      get location() {
        return location;
      },
      get viewMode() {
        return viewMode;
      },
      get doors() {
        return session.doorStates;
      },
      setLocation,
      setMode,
      setViewMode,
      setHallwayFloor,
      openDoorPanel: (id: string) => setDoorPanelId(id),
      closeDoorPanel: () => setDoorPanelId(null),
      sendDoorAction: (id: string, action: string) => session.sendDoorAction(id, action),
    };
    return () => {
      delete target.__loftlife_qa;
    };
  }, [
    devQaDoorway,
    devCaptureFloor,
    location,
    viewMode,
    playerSuiteNumber,
    playerSuiteFloor,
    session,
    setLocation,
    setMode,
    setViewMode,
  ]);

  // Guest rooms are temporary hotel allocations, never device saves.
  useEffect(() => {
    if (session.status !== 'guest') return;
    try { localStorage.removeItem('loftlife_guest_room_state_v1'); } catch { /* no guest persistence */ }
  }, [session.status]);

  // A reconnect restores the in-memory layout. Logout sends reset and the next
  // visit starts from the hotel default. Publishing is held for one render
  // after a server snapshot so the default room cannot overwrite it.
  const guestPublishHold = useRef(false);
  const guestAppliedKey = useRef<string | null>(null);
  useEffect(() => {
    if (session.status !== 'guest') {
      guestAppliedKey.current = null;
      return;
    }
    if (!session.guestLayoutReady) return;
    const own = session.guestLayouts.find((layout) => layout.roomNumber === playerSuiteNumber && !layout.reset);
    const key = `${playerSuiteNumber}:${own ? own.items.map((item) => item.uid).join(',') : 'default'}`;
    if (guestAppliedKey.current === key) return;
    guestAppliedKey.current = key;
    if (!own) return;
    guestPublishHold.current = true;
    setItems(own.items);
    setSurfaces({
      floor: own.surfaces.floor as RoomSurfaceConfig['floor'],
      wall: own.surfaces.wall as RoomSurfaceConfig['wall'],
    });
    setMood(own.mood as LightingMood);
  }, [session.status, session.guestLayoutReady, session.guestLayouts, playerSuiteNumber]);

  const interiorCaptureCity = useRef(false);
  useEffect(() => {
    if (devCaptureParams?.get('dev') !== 'capture-interior') return;
    if (session.status !== 'guest') return;
    const shot = devCaptureParams.get('shot') ?? 'night';
    // City entry and the guest-room reset both force the suite. Re-apply the
    // capture place whenever something else moves the player.
    if (shot === 'window-in') {
      if (location !== 'world') setLocation('world');
      if (mode !== 'walk') setMode('walk');
      if (!interiorCaptureCity.current) {
        interiorCaptureCity.current = true;
        session.enterCity();
      }
      return;
    }
    // Lobby, airport and store shots own their location. Pulling them back
    // into the suite would undo that framing.
    if (
      shot === 'lobby' ||
      shot === 'marketplace' ||
      shot === 'airport' ||
      shot === 'store' ||
      shot === 'suite-tv' ||
      shot === 'casino' ||
      shot?.startsWith('l2-') ||
      shot?.startsWith('floor1-') ||
      shot?.startsWith('roof') ||
      shot === 'entertainment-wing' ||
      shot === 'resort-wing' ||
      shot === 'hallway' ||
      shot === 'rooftop'
    ) return;
    const nextMood = shot === 'day' || shot === 'window-out' ? 'morning' : 'night';
    if (location !== 'room') setLocation('room');
    if (mood !== nextMood) setMood(nextMood);
    if (shot === 'placement') {
      if (mode !== 'edit') setMode('edit');
      if (selectedUid !== 'g-lamp-l') setSelectedUid('g-lamp-l');
    } else if (mode !== 'walk') {
      setMode('walk');
    }
  }, [session.status, session.enterCity, location, mode, mood, selectedUid]);

  useEffect(() => {
    if (session.status !== 'guest' || !session.guestLayoutReady) return;
    if (guestPublishHold.current) {
      guestPublishHold.current = false;
      return;
    }
    session.publishGuestLayout({
      items: faceItemsIntoRoom(items),
      surfaces,
      mood,
      roomNumber: playerSuiteNumber,
    });
  }, [items, surfaces, mood, session.status, session.guestLayoutReady, session.publishGuestLayout, playerSuiteNumber]);

  // Live multiplayer: while the owner stands in their own suite, publish the
  // layout over the realtime channel. The gateway validates and persists it,
  // then pushes it to everyone else standing in that suite. Debounced so a drag
  // sends one update, not one per frame.
  const roomPublishRef = useRef('');
  useEffect(() => {
    if (session.status !== 'online' || location !== 'room' || activeWorld) return;
    if (!session.suite || session.suite.number !== playerSuiteNumber) return;
    const payload = {
      roomNumber: playerSuiteNumber,
      items: faceItemsIntoRoom(items),
      surfaces: { floor: surfaces.floor, wall: surfaces.wall },
      mood,
    };
    const signature = JSON.stringify(payload);
    if (signature === roomPublishRef.current) return;
    const timer = window.setTimeout(() => {
      roomPublishRef.current = signature;
      session.publishRoomLayout(payload);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    items,
    surfaces.floor,
    surfaces.wall,
    mood,
    location,
    activeWorld,
    session.status,
    session.suite,
    session.publishRoomLayout,
    playerSuiteNumber,
  ]);

  // A visitor in another player's suite applies the owner's accepted live
  // layout. Editing stays blocked: `canEditRoom` is false outside your own room.
  useEffect(() => {
    const event = session.roomLayoutEvent;
    if (!event) return;
    if (location !== 'resident_room' || !activeResident) return;
    if (activeResident.roomNumber !== event.roomNumber) return;
    setActiveResident((prev) => {
      if (!prev || prev.roomNumber !== event.roomNumber) return prev;
      return {
        ...prev,
        items: event.items,
        mood: event.mood as LightingMood,
        surfaces: {
          floor: event.surfaces.floor as RoomSurfaceConfig['floor'],
          wall: event.surfaces.wall as RoomSurfaceConfig['wall'],
        },
      };
    });
  }, [session.roomLayoutEvent, location, activeResident?.roomNumber]);

  // Persist registered/offline rooms locally; mirror registered accounts to the server.
  useEffect(() => {
    const faced = faceItemsIntoRoom(items);
    if (faced !== items) {
      setItems(faced);
      return;
    }
    try {
      if (!activeWorld) {
        const payload: SavedState = {
          items,
          surfaces,
          mood,
          avatar: avatarConfig,
          roomName,
        };
        if (session.status !== 'guest' && roomName !== 'Guest Room') localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota errors
    }

    if (session.status !== 'online' || syncPaused || !onlineReadyRef.current) return;
    const state = { name: roomName, items, surfaces, mood };
    if (activeWorld) {
      if (activeWorld.canEdit) session.saveWorldState(activeWorld.id, state);
    } else {
      session.saveRoomState(state);
    }
  }, [items, surfaces, mood, avatarConfig, roomName, activeWorld, session.status, syncPaused]);

  // Character appearance is part of the persistent account. Skip the write when
  // the local outfit already matches the account (e.g. just after sign-in).
  useEffect(() => {
    if (session.status !== 'online' || !session.profile || syncPaused || !onlineReadyRef.current)
      return;
    if (JSON.stringify(session.profile.avatar) === JSON.stringify(avatarConfig)) return;
    session.saveAvatar(avatarConfig);
  }, [avatarConfig, session.status, session.profile, syncPaused]);

  // The character lives on this device until the player chooses to go online.
  // Signing up adopts that local character. Signing in to an existing account
  // must never replace device progress silently: a difference opens the sync
  // dialog and pauses account writes until it is settled.
  const previousStatusRef = useRef(session.status);
  useEffect(() => {
    const previous = previousStatusRef.current;
    previousStatusRef.current = session.status;
    if (session.status !== 'online') return;
    if (previous === 'online') {
      // Mounted online, or the account suite arrived after mount: the screen is
      // showing the account copy, so autosave may start.
      if (session.suite && session.profile) onlineReadyRef.current = true;
      return;
    }

    if (session.justRegistered) {
      const saved = loadSavedState();
      setAvatarConfig(saved.avatar);
      setItems(saved.items);
      setSurfaces(saved.surfaces);
      setMood(saved.mood);
      setRoomName(saved.roomName);
      session.clearJustRegistered();
      setConflict(null);
      setConflictOpen(false);
      setSyncPaused(false);
      onlineReadyRef.current = true;
      showHint('Offline character brought online');
      return;
    }

    if (!session.suite || !session.profile) {
      onlineReadyRef.current = true;
      return;
    }
    const account: SuiteSnapshot = {
      items: session.suite.items,
      surfaces: session.suite.surfaces,
      mood: session.suite.mood,
      roomName: session.suite.name,
      avatar: session.profile.avatar,
    };

    // Only an explicit sign-in (offline -> online) can collide with progress
    // made on this device; restoring a token on boot is the account's own copy.
    if (previous === 'offline') {
      const device = loadSavedState();
      if (hasDeviceProgress(device) && suiteFingerprint(device) !== suiteFingerprint(account)) {
        setConflict({ device, account });
        setConflictOpen(true);
        setSyncPaused(true);
        onlineReadyRef.current = true;
        showHint('This device has a different suite than your account');
        return;
      }
    }

    setItems(account.items);
    setSurfaces(account.surfaces);
    setMood(account.mood);
    setRoomName(account.roomName);
    setAvatarConfig(account.avatar);
    setConflict(null);
    setConflictOpen(false);
    setSyncPaused(false);
    onlineReadyRef.current = true;
    showHint('Signed in · online character loaded');
  }, [
    session.status,
    session.justRegistered,
    session.suite,
    session.profile,
    session.clearJustRegistered,
    // showHint only touches timer refs, so it is stable enough to leave out here.
  ]);

  // Leaving the account behind also drops any pending choice.
  useEffect(() => {
    if (session.status === 'online') return;
    onlineReadyRef.current = false;
    setConflict(null);
    setConflictOpen(false);
    setSyncPaused(false);
  }, [session.status]);

  // The independently networked Meridian location this player is in. It is
  // published with the 10 Hz pose stream; the gateway validates access and
  // capacity and can refuse a transition, so the previous shell is kept.
  const [shellId, setShellId] = useState<string | null>(null);
  const shellIdRef = useRef<string | null>(null);
  // After an exit the pose still reads as the old room until the 3D scene applies
  // the landing point. During that window the shell comes from the server, not
  // from the stale position, so the exit cannot be undone by the pose tick.
  const shellExitGuardRef = useRef(0);
  // The room an exit was requested from. Some halls keep the avatar's local
  // coordinates inside the room's rectangle after the server has moved it out,
  // so the pose alone would re-assert the room and leave the Leave control up.
  const shellExitRoomRef = useRef<{ room: string; at: number } | null>(null);
  const handleExitShell = useCallback(() => {
    shellExitGuardRef.current = performance.now() + 2500;
    shellExitRoomRef.current = shellIdRef.current
      ? { room: shellIdRef.current, at: Date.now() }
      : null;
    session.exitShell();
  }, [session]);
  // One room at a time: the studio's draft is applied to that shell's own
  // geometry unit by the renderer. It is not published until the user saves.
  const [designStudioOpen, setDesignStudioOpen] = useState(false);
  const [studioShellId, setStudioShellId] = useState<string | null>(null);
  const [studioDraft, setStudioDraft] = useState<MeridianRoomDesign | null>(null);
  const [studioRevision, setStudioRevision] = useState(0);
  const [studioSelectedUid, setStudioSelectedUid] = useState<string | null>(null);
  const shellLevel = useMemo(
    () =>
      levelForLocation(location, {
        hallwayFloor,
        suiteFloor: playerSuiteFloor,
        guestFloor: activeResident?.floor,
      }),
    [location, hallwayFloor, playerSuiteFloor, activeResident?.floor]
  );

  // Level used for presence. Hallway coordinates repeat on every residential
  // floor, so without this two players on different floors were drawn into the
  // same corridor.
  const presenceFloor = useMemo(() => {
    if (location === 'hallway') return hallwayFloor;
    // The marketplace is B1. It is a real floor above no one and below L1.
    if (location === 'marketplace') return 0;
    if (location === 'rooftop') return ROOFTOP_FLOOR;
    if (location === 'casino' || location === 'entertainment-wing') return 2;
    if (location === 'resident_room') return activeResident?.floor ?? playerSuiteFloor;
    if (location === 'room') return playerSuiteFloor;
    return 1;
  }, [activeResident?.floor, hallwayFloor, location, playerSuiteFloor]);

  // One floor number drives the map, minimap and building directory.
  const currentMapLevel = useMemo(() => {
    if (location === 'marketplace') return 0;
    if (location === 'lobby' || location === 'food_court' || location === 'boutique' || location === 'offices' || location === 'restrooms' || location === 'resort-wing') return 1;
    if (location === 'casino' || location === 'entertainment-wing') return ENTERTAINMENT_FLOOR;
    if (location === 'rooftop') return ROOFTOP_FLOOR;
    if (location === 'hallway') return hallwayFloor;
    return activeResident?.floor ?? playerSuiteFloor;
  }, [activeResident?.floor, hallwayFloor, location, playerSuiteFloor]);

  const currentMapRoom = useMemo(() => {
    if (location === 'room') return playerSuiteNumber;
    if (location === 'resident_room') return activeResident?.roomNumber ?? null;
    return null;
  }, [activeResident?.roomNumber, location, playerSuiteNumber]);

  // The full map and the minimap both draw this scene, so they cannot disagree.
  const buildingScene = useMemo(
    () => mapSceneForLocation(location, { floor: currentMapLevel, room: currentMapRoom }) as unknown as MapScene | null,
    [currentMapLevel, currentMapRoom, location]
  );

  const mapPermissions = useMemo(
    () => ({
      suiteNumber: playerSuiteNumber,
      guestRoomNumber: session.status === 'guest' ? session.guestRoomNumber : null,
      allowedSuites: playerSuiteNumber ? [playerSuiteNumber] : [],
      unlockedRooms,
      staff: ['admin', 'founder', 'moderator', 'staff'].includes(String(session.user?.role ?? '')),
    }),
    [playerSuiteNumber, session.status, session.guestRoomNumber, session.user?.role, unlockedRooms]
  );

  const mapRoute = useMemo(() => {
    if (!mapTarget) return null;
    const pose = playerPoseRef.current;
    const planned = planMapRoute({
      from: {
        location,
        floor: currentMapLevel,
        room: currentMapRoom,
        pose: { x: pose.x, z: pose.z },
      },
      targetId: mapTarget.id,
      permissions: mapPermissions,
    });
    // Inside a suite the visible walk ends at the suite door; the route then
    // continues on the floor plan it actually crosses.
    return sceneRoute(planned, buildingScene, { x: pose.x, z: pose.z }) as unknown as MapRouteView;
  }, [mapTarget, location, currentMapLevel, currentMapRoom, mapPermissions, buildingScene]);

  // Stream position/emote to the realtime gateway while online.
  useEffect(() => {
    if (session.status !== 'online' && session.status !== 'guest') return;
    // Derive walk/run from the same pose stream the server already receives, so
    // remote players animate the real gait without an extra network field.
    let previous: { x: number; z: number; at: number } | null = null;
    const timer = window.setInterval(() => {
      const pose = playerPoseRef.current;
      if (!pose.known) return;
      const at = performance.now();
      let locomotion: EmoteType = activeEmote;
      if (previous) {
        const seconds = Math.max(0.001, (at - previous.at) / 1000);
        const speed = Math.hypot(pose.x - previous.x, pose.z - previous.z) / seconds;
        if (speed > 0.4) locomotion = speed > 6 ? 'run' : 'walk';
      }
      previous = { x: pose.x, z: pose.z, at };
      // Resolve the shell from the live pose. A suite is addressed by its room
      // number; every other room by its plan rectangle on this level.
      const sceneRoom =
        location === 'resident_room'
          ? activeResident?.roomNumber ?? null
          : location === 'room'
            ? playerSuiteNumber ?? null
            : null;
      const computedShell = sceneRoom
        ? suiteShellForRoom(sceneRoom)?.id ?? null
        : location === 'world' || location === 'airport' || location === 'clothing_store'
          ? null
          : shellAt(shellLevel, pose.x, pose.z, { current: shellIdRef.current })?.id ?? null;
      // A full or forbidden room must never be reported as entered. While the
      // server's refusal is fresh, keep publishing the last accepted shell so
      // presence, voice and the 3D co-presence filter all stay in the room the
      // player is really in.
      const refusal = session.shellRejection;
      const blocked =
        Boolean(refusal) &&
        refusal!.shell === computedShell &&
        Date.now() - refusal!.at < 5000;
      const inExitGuard = performance.now() < shellExitGuardRef.current;
      // An accepted exit is authoritative: keep the server's room until the
      // pose agrees, so a hall that shares the room's coordinates cannot pull
      // the player back in.
      const exitRoom = shellExitRoomRef.current;
      const serverShell = session.shellState?.shell ?? null;
      // Files the exit's target room from the server for a few seconds. During
      // that window the pose must not re-enter the room just left: the landing
      // point reaches the 3D scene a frame later, and one stale pose was enough
      // to walk the player straight back inside.
      const exitStillStale =
        Boolean(exitRoom) &&
        Date.now() - (exitRoom?.at ?? 0) < 8000 &&
        computedShell === exitRoom?.room &&
        Boolean(serverShell) &&
        serverShell !== exitRoom?.room;
      if (exitStillStale) shellIdRef.current = serverShell;
      // Inside a level, a pose that lands outside every room is the hall, and a
      // moment of stale coordinates must not read as "left the room": that
      // message cleared the server's stored door and left the exit control up
      // with no way out. Only the explicit Leave control leaves a room.
      const poseShellAllowed =
        location !== 'world' &&
        location !== 'airport' &&
        location !== 'clothing_store' &&
        location !== 'room' &&
        location !== 'resident_room';
      const sceneShell = inExitGuard || exitStillStale
        ? serverShell ?? shellIdRef.current
        : blocked
          ? shellIdRef.current
          : poseShellAllowed
            ? computedShell ?? shellIdRef.current
            : computedShell;
      // A null scene shell is never a leave: the Leave control owns that
      // transition. Sending `shell: null` cleared the server's room while the
      // client still showed it, which stranded the exit control.
      if (sceneShell && sceneShell !== shellIdRef.current) {
        shellIdRef.current = sceneShell;
        setShellId(sceneShell);
        // Explicit network-location transition. The pose stream repeats it, but
        // this is the deliberate enter/exit the room transition is built on.
        session.enterShell(sceneShell);
      }
      session.setPose({
        x: pose.x,
        // Seated avatars sit slightly above the floor; streaming the real height
        // keeps remote bodies on the seat instead of clipped into it.
        y: pose.y ?? 0,
        z: pose.z,
        yaw: pose.yaw,
        location,
        floor: presenceFloor,
        shell: sceneShell,
        // Group navigation: only a destination the player chose to share is
        // published. It is a stable map id, never a raw position.
        destination: shareDestination && mapTarget ? mapTarget.id : null,
        zone: pose.zone,
        // Hotel suites share the same local coordinates, so occupancy and
        // co-presence need the suite number as well as the location.
        room: location === 'resident_room'
          ? activeResident?.roomNumber ?? null
          : location === 'room'
          ? playerSuiteNumber ?? null
          : null,
        emote: locomotion,
      });
      session.setVoiceAnchor({
        x: pose.x,
        z: pose.z,
        location,
        zone: pose.zone,
        floor: presenceFloor,
        room:
          location === 'resident_room'
            ? activeResident?.roomNumber ?? null
            : location === 'room'
              ? playerSuiteNumber ?? null
              : null,
        // Voice is fenced by the same shell as visibility.
        shell: sceneShell,
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [
    session.status,
    session.setPose,
    session.setVoiceAnchor,
    location,
    presenceFloor,
    shellLevel,
    playerSuiteNumber,
    activeResident?.roomNumber,
    activeEmote,
    session.shellRejection,
    session.enterShell,
    activeResident?.roomNumber,
    playerSuiteNumber,
    shareDestination,
    mapTarget,
  ]);

  /* --------------------------- room design studio --------------------------- */

  const applyStudioDraft = useCallback((design: MeridianRoomDesign) => {
    setStudioDraft(design);
    setStudioRevision((value) => value + 1);
  }, []);

  const moveStudioPlacement = useCallback((uid: string, x: number, z: number) => {
    setStudioDraft((current) =>
      current
        ? {
            ...current,
            placements: (current.placements ?? []).map((entry) =>
              entry.uid === uid ? { ...entry, x, z } : entry
            ),
          }
        : current
    );
    setStudioRevision((value) => value + 1);
  }, []);

  const selectStudioShell = useCallback((id: string) => {
    setStudioShellId(id);
    setStudioDraft(null);
    setStudioSelectedUid(null);
  }, []);

  const openStudio = useCallback(() => {
    setStudioSelectedUid(null);
    setStudioDraft(null);
    setStudioShellId(shellIdRef.current ?? null);
    setDesignStudioOpen(true);
  }, []);

  /**
   * Closing the studio discards the draft: the published design is fetched
   * again and rebuilt into the room, then the preview bridge is released. A
   * failed fetch leaves the draft on screen rather than blanking the room.
   */
  const closeStudio = useCallback(() => {
    setDesignStudioOpen(false);
    setStudioSelectedUid(null);
    const target = studioShellId;
    if (!target) {
      setStudioDraft(null);
      return;
    }
    void api
      .meridianDesign(target)
      .then((payload) => {
        setStudioDraft(payload.design);
        setStudioRevision((value) => value + 1);
      })
      .catch(() => {})
      .finally(() => {
        window.setTimeout(() => {
          setStudioShellId(null);
          setStudioDraft(null);
        }, 350);
      });
  }, [studioShellId]);

  const studioBridge = useMemo<DesignStudioBridge | null>(() => {
    if (!studioShellId || !studioDraft) return null;
    return {
      active: designStudioOpen,
      shellId: studioShellId,
      design: studioDraft,
      revision: studioRevision,
      selectedUid: studioSelectedUid,
      onPick: setStudioSelectedUid,
      onMove: moveStudioPlacement,
    };
  }, [
    designStudioOpen,
    moveStudioPlacement,
    studioDraft,
    studioRevision,
    studioSelectedUid,
    studioShellId,
  ]);

  // The studio is a staff management workspace. The server re-checks every
  // read and write; hiding the entry point is convenience, not authority.
  const studioRole = String(session.user?.role ?? '').toLowerCase();
  const canOpenDesignStudio =
    session.status === 'online' &&
    ['founder', 'director', 'management', 'administrator', 'admin', 'staff'].includes(studioRole) &&
    location !== 'world' &&
    location !== 'airport' &&
    location !== 'clothing_store';
  const canManageStudioAssets = ['founder', 'director', 'management', 'administrator', 'admin', 'staff'].includes(studioRole);
  const studioRoleLabel = studioRole ? studioRole.replace(/_/g, ' ').replace(/^./, (letter) => letter.toUpperCase()) : 'Staff';

  const showHint = useCallback((text: string | null) => {
    setWalkHint(text);
    if (hintTimerRef.current) window.clearTimeout(hintTimerRef.current);
    if (text) {
      hintTimerRef.current = window.setTimeout(() => setWalkHint(null), 2400);
    }
  }, []);

  const showNpcChat = useCallback((speaker: string, message: string) => {
    setNpcChat({ speaker, message });
    if (npcChatTimerRef.current) window.clearTimeout(npcChatTimerRef.current);
    npcChatTimerRef.current = window.setTimeout(() => setNpcChat(null), 5500);
  }, []);

  /** Keep the on-device suite and upload it, after the player confirms. */
  const keepDeviceSuite = useCallback(() => {
    if (!conflict) return;
    // Upload what is on screen now, not the snapshot taken when the dialog
    // opened: the player may have kept editing while it was dismissed.
    keepBackup(ACCOUNT_BACKUP_KEY, { suite: conflict.account });
    setConflict(null);
    setConflictOpen(false);
    setSyncPaused(false);
    session.saveRoomState({ name: roomName, items, surfaces, mood });
    session.saveAvatar(avatarConfig);
    showHint('Device suite kept · syncing to your account');
  }, [conflict, session, showHint, roomName, items, surfaces, mood, avatarConfig]);

  /** Load the account suite, after copying the device one aside. */
  const useAccountSuite = useCallback(() => {
    if (!conflict) return;
    const { device, account } = conflict;
    keepBackup(DEVICE_BACKUP_KEY, { suite: device });
    setItems(account.items);
    setSurfaces(account.surfaces);
    setMood(account.mood);
    setRoomName(account.roomName);
    setAvatarConfig(account.avatar);
    setConflict(null);
    setConflictOpen(false);
    setSyncPaused(false);
    showHint('Account suite loaded · device copy saved locally');
  }, [conflict, showHint]);

  const retryOnlineSave = useCallback(() => {
    if (session.status !== 'online' || syncPaused) return;
    session.saveRoomState({ name: roomName, items, surfaces, mood });
    session.saveAvatar(avatarConfig);
    showHint('Trying to save again…');
  }, [session, syncPaused, roomName, items, surfaces, mood, avatarConfig, showHint]);

  // ── Door state available to the client ────────────────────────────────
  // Every door visible in the current space always has a record: the
  // authority's when it has one, otherwise the shared definition. Without this
  // a missing/slow door record made the action menu render nothing at all, so
  // tapping a door was a silent dead end.
  const activeDoorRoomNumber =
    location === 'resident_room' && activeResident
      ? activeResident.roomNumber
      : playerSuiteNumber;
  const doorActor = useMemo(
    () => ({
      userId: session.user?.id ?? null,
      role: session.status === 'guest' ? 'guest' : 'player',
    }),
    [session.user?.id, session.status]
  );

  const effectiveDoorStates = useMemo(() => {
    // Normalise the wire record through the shared domain so kind, range and
    // defaults always come from one place rather than from server text.
    const merged: Record<string, DoorState> = {};
    for (const [id, record] of Object.entries(session.doorStates)) {
      const state = sanitizeDoorState({ ...record, id }) as DoorState | null;
      if (state) merged[id] = state;
    }
    for (const [id, local] of Object.entries(localDoors)) {
      const next = mergeDoorRecord(merged[id] ?? null, local);
      if (next) merged[id] = next;
    }
    for (const id of doorIdsForLocation(location, hallwayFloor, activeDoorRoomNumber)) {
      if (merged[id]) continue;
      // Only the player's own space and the public lobby may be resolved
      // without the authority; another resident's suite stays locked until the
      // server answers so ownership and locks are never guessed locally.
      const allowed = localDoorFallbackAllowed(id, {
        location,
        activeRoomNumber: activeDoorRoomNumber,
      });
      const state = doorStateOrDefault(id, { locked: !allowed }) as DoorState | null;
      if (state) merged[id] = state;
    }
    return merged;
  }, [session.doorStates, localDoors, location, hallwayFloor, activeDoorRoomNumber]);

  // The authority's record always ends an offline override: once the socket is
  // connected again the server's revision is the truth for every door.
  useEffect(() => {
    if (session.connection !== 'connected' || Object.keys(localDoors).length === 0) return;
    setLocalDoors({});
  }, [session.connection, localDoors]);

  // A door panel belongs to the space it was opened in; walking through to
  // another interior must not leave the old menu floating over the new room.
  useEffect(() => {
    setDoorPanelId(null);
    setDoorPanelPosition(null);
  }, [location]);

  const handleDoorAction = useCallback(
    (doorId: string, action: string) => {
      const sent = session.sendDoorAction(doorId, action);
      if (sent) return;
      // Offline: apply the action locally, but only when the shared rules say
      // this actor may take it. Permissions are the same on both sides.
      const current = effectiveDoorStates[doorId];
      if (!current) return;
      const result = applyDoorAction(current, action, doorActor);
      if (!result.ok) {
        showHint(result.message);
        return;
      }
      setLocalDoors((prev) => ({ ...prev, [doorId]: result.state as DoorState }));
    },
    [doorActor, effectiveDoorStates, session, showHint]
  );

  const handleChangeLocation = useCallback(
    (next: WorldLocation) => {
      // FRIENDR clean-room foundation: the legacy Meridian/city is no longer
      // a playable destination. Keep the room renderer and player systems.
      if (next !== 'room') {
        showHint('The world is being rebuilt from one room outward.');
        return;
      }
      if (!gameplayAllowed && next !== 'room') {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      // TheCity is under development. Hotel, rooms and the new amenities stay
      // open; the gateway enforces the same rule server-side.
      if (next === 'world' && !session.worldAccess.allowed) {
        showHint(`${session.worldAccess.title} · ${session.worldAccess.message}`);
        return;
      }
      sfx.playToggle(next === 'world');
      setLocation(next);
      setNpcChat(null);
      if (next !== 'room') {
        setMode('walk');
        setSelectedUid(null);
        setPlacingCatalogId(null);
        setMovingUid(null);
      }
      if (next !== 'world') {
        setCityMapOpen(false);
      }
      if (next === 'world') {
        showHint(
          touchDevice
            ? 'Main City · Tap the street to walk · Tap the Hotel doors for Keycard / Intercom'
            : 'Main City · Walk to Hotel Main Entrance & press E for Keycard / Guest Intercom'
        );
      } else if (next === 'lobby') {
        showHint(
          'LoftLife Meridian · Arrival hall, reception, lobby bar, shops and the atrium lifts to every level'
        );
      } else if (next === 'casino') {
        showHint(
          'Entertainment Floor 2 · Theatre, nightclub, free-chip casino, cannabis lounge, arcade and live music'
        );
      } else if (next === 'marketplace') {
        showHint(
          'The Marketplace (B1) · Fashion Row, Beauty Row, Home & Living, the food hall and the metro concourse'
        );
      } else if (next === 'rooftop') {
        showHint('The Roof · Pool, bar, lounge, cabanas, decks and sky garden');
      } else if (next === 'food_court') {
        showHint('Meridian Cafeteria · Service counters, shared seating and tray return');
      } else if (next === 'restrooms') {
        showHint('Public Restrooms · Women, men and a family/accessible room');
      } else if (next === 'offices') {
        showHint('Casino Offices · Security, managers, meeting room and the staff break room');
      } else if (next === 'boutique') {
        showHint('Meridian Boutique · Clothing racks, gifts and the fitting rooms');
      } else if (next === 'airport') {
        showHint('TheCity International Airport · Check in at a counter, clear security, then find your gate');
      } else if (next === 'clothing_store') {
        showHint('LoftLife Threads · Browse racks and mannequins, then purchase at the checkout counter');
      } else if (next === 'hallway') {
        setActiveResident(null);
        showHint(`Floor ${hallwayFloor} Hallway · Find a numbered suite door or ride the elevator`);
      } else if (next === 'room') {
        setActiveResident(null);
        setHallwayFloor(playerSuiteFloor);
        showHint(
          touchDevice
            ? `${roomName} (Suite ${playerSuiteNumber}) · Tap the West door for your Keycard`
            : `${roomName} (Suite ${playerSuiteNumber}) · Walk to West door & press E for Keycard`
        );
      }
    },
    [
      gameplayAllowed,
      hallwayFloor,
      playerSuiteFloor,
      playerSuiteNumber,
      roomName,
      session.worldAccess,
      showHint,
      touchDevice,
    ]
  );

  useEffect(() => {
    if (!activeResident || activeResident.status !== 'Guest stay') return;
    const live = session.guestLayouts.find((layout) => layout.userId === activeResident.id && !layout.reset);
    if (!live) {
      // A live layout is only sent when the guest room changes. Absence is not
      // an eviction; wait for an explicit reset before leaving the room.
      const reset = session.guestLayouts.some(
        (layout) => layout.userId === activeResident.id && layout.reset
      );
      if (!reset) return;
      setActiveResident(null);
      setHallwayFloor(activeResident.floor);
      setLocation('hallway');
      showHint('That guest left. Their room has been reset.');
      return;
    }
    setActiveResident((prev) => {
      if (!prev || prev.id !== live.userId || prev.items === live.items) return prev;
      return {
        ...prev,
        items: live.items,
        mood: live.mood as LightingMood,
        surfaces: {
          floor: live.surfaces.floor as RoomSurfaceConfig['floor'],
          wall: live.surfaces.wall as RoomSurfaceConfig['wall'],
        },
      };
    });
  }, [session.guestLayouts, activeResident, showHint]);

  const handleEnterGuestRoom = useCallback(() => {
    if (session.status !== 'guest') return;
    setRoomName('Guest Room'); setRoomDoorUnlocked(true); setMainDoorUnlocked(true);
    setHallwayFloor(playerSuiteFloor);
    setUnlockedRooms((prev) => prev.includes(playerSuiteNumber) ? prev : [...prev, playerSuiteNumber]);
    setActiveResident(null); setMode('walk');
    if (!devCaptureInterior && !devCaptureFloor) setLocation('room');
    showHint(`Welcome to Guest Room ${playerSuiteNumber} · Level ${playerSuiteFloor}. Your room is temporary and is not saved.`);
  }, [session.status, playerSuiteNumber, playerSuiteFloor, showHint]);

  const handleUnlockRoomDoor = useCallback(() => {
    if (session.status === 'guest') { showHint('Guest visits cannot enter shared resident suites.'); return; }
    setRoomDoorUnlocked(true);
    setUnlockedRooms((prev) =>
      prev.includes(playerSuiteNumber) ? prev : [...prev, playerSuiteNumber]
    );
  }, [playerSuiteNumber]);

  const handleUnlockHallwayDoor = useCallback((roomNumber: string) => {
    if (session.status === 'guest') { showHint('Guest visits cannot enter shared resident suites.'); return; }
    setUnlockedRooms((prev) => (prev.includes(roomNumber) ? prev : [...prev, roomNumber]));
    if (roomNumber === playerSuiteNumber) {
      setRoomDoorUnlocked(true);
    }
  }, [playerSuiteNumber]);

  const handleEnterSuiteFromHallway = useCallback(
    (roomNumber: string) => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      if (roomNumber === playerSuiteNumber) {
        setActiveResident(null);
        if (session.status === 'guest') setRoomDoorUnlocked(true);
        handleChangeLocation('room');
        return;
      }
      const liveGuest = session.guestLayouts.find(
        (layout) => layout.roomNumber === roomNumber && !layout.reset
      );
      if (liveGuest) {
        const resident: ActiveResident = {
          id: liveGuest.userId,
          name: 'Guest',
          roomNumber: liveGuest.roomNumber,
          floor: floorForRoom(liveGuest.roomNumber),
          status: 'Guest stay',
          greeting: 'This guest room is temporary. The layout is live while they are online.',
          avatar: DEFAULT_AVATAR,
          surfaces: {
            floor: liveGuest.surfaces.floor as RoomSurfaceConfig['floor'],
            wall: liveGuest.surfaces.wall as RoomSurfaceConfig['wall'],
          },
          mood: liveGuest.mood as LightingMood,
          items: liveGuest.items,
        };
        setActiveResident(resident);
        setLocation('resident_room');
        setMode('walk');
        showHint(`Guest Room ${liveGuest.roomNumber} · furniture is live and not saved`);
        return;
      }
      if (session.status === 'guest') {
        showHint('That suite is not open right now.');
        return;
      }
      const res = HOTEL_RESIDENTS.find((r) => r.roomNumber === roomNumber);
      if (res) {
        setActiveResident(res);
        setTargetVisitResident(null);
        setLocation('resident_room');
        setMode('walk');
        showHint(
          touchDevice
            ? `Entered ${res.name}'s Suite ${res.roomNumber} · Tap ${res.name} to chat`
            : `Entered ${res.name}'s Suite ${res.roomNumber} · Press E near ${res.name} to chat`
        );
        showNpcChat(res.name, res.greeting);
      }
    },
    [gameplayAllowed, handleChangeLocation, playerSuiteNumber, session.guestLayouts, session.status, showHint, showNpcChat, touchDevice]
  );

  const handleUnlockMainWithKeycard = useCallback(() => {
    if (session.status === 'guest') { showHint('Guest visits do not include shared hotel rooms.'); return; }
    setMainDoorUnlocked(true);
    setRoomDoorUnlocked(true);
    setUnlockedRooms((prev) =>
      prev.includes(playerSuiteNumber) ? prev : [...prev, playerSuiteNumber]
    );
    setDoorTerminalOpen(false);
    showHint(`Keycard accepted! Walk into Main Lobby & ride elevator to Floor ${playerSuiteFloor}`);
  }, [playerSuiteFloor, playerSuiteNumber, showHint]);

  /** Ring a suite doorbell. The gateway only forwards the ring when the owner
   * is online and standing inside that suite; there is no offline summon. */
  const handleRingDoorbell = useCallback(
    (roomNumber: string) => {
      if (session.status === 'guest') {
        showHint('Guest visits cannot ring resident suites. Create an account to visit players.');
        return;
      }
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      if (roomNumber === playerSuiteNumber) {
        showHint('That is your own suite — use your keycard at the door.');
        return;
      }
      sfx.playIntercomRing();
      if (!session.ringDoorbell(roomNumber)) {
        showHint('Connect to TheCity to ring a suite doorbell.');
        return;
      }
      setDoorbellOutgoing({ requestId: '', roomNumber });
      showHint(`Ringing Suite ${roomNumber}… the owner must be inside to answer.`);
    },
    [gameplayAllowed, playerSuiteNumber, session, showHint]
  );

  const handleAnswerDoorbell = useCallback(
    (accept: boolean) => {
      const request = doorbellRequest;
      if (!request) return;
      session.answerDoorbell(request.requestId, accept);
      setDoorbellRequest(null);
      showHint(
        accept
          ? `Visit approved · ${request.from.name} is entering your suite as a guest.`
          : 'Visit declined. Your door stays locked.'
      );
    },
    [doorbellRequest, session, showHint]
  );

  // Doorbell traffic from the gateway: owner requests, visitor grants and
  // outcomes. A grant carries a read-only snapshot of the owner's suite.
  useEffect(() => {
    const event = session.hotelEvent;
    if (!event) return;
    if (event.action === 'ring' && event.requestId && event.from) {
      setDoorbellRequest({
        requestId: event.requestId,
        roomNumber: event.roomNumber ?? playerSuiteNumber,
        from: event.from,
      });
      session.clearHotelEvent();
      return;
    }
    if (event.action === 'ringing' && event.requestId && event.roomNumber) {
      setDoorbellOutgoing({ requestId: event.requestId, roomNumber: event.roomNumber });
      showHint(`Ringing Suite ${event.roomNumber}…`);
      session.clearHotelEvent();
      return;
    }
    if (event.action === 'granted' && event.room) {
      const room = event.room;
      const resident: ActiveResident = {
        id: room.userId,
        name: room.name,
        roomNumber: room.roomNumber,
        floor: room.floor,
        status: 'Visitor access',
        greeting: `Welcome to Suite ${room.roomNumber}. You can look around, but only ${room.name} can edit this room.`,
        avatar: room.avatar ?? avatarConfig,
        surfaces: room.surfaces,
        mood: room.mood,
        items: room.items,
      };
      setActiveResident(resident);
      setTargetVisitResident(null);
      setUnlockedRooms((prev) =>
        prev.includes(room.roomNumber) ? prev : [...prev, room.roomNumber]
      );
      setDoorbellOutgoing(null);
      setLocation('resident_room');
      setMode('walk');
      sfx.playKeycardBeep();
      showHint(
        `${room.name}'s Suite ${room.roomNumber} · Visitor access — furniture is read-only`
      );
      session.clearHotelEvent();
      return;
    }
    if (
      event.action === 'declined' ||
      event.action === 'expired' ||
      event.action === 'unavailable' ||
      event.action === 'cancelled' ||
      event.action === 'resolved'
    ) {
      if (event.action === 'resolved') {
        setDoorbellRequest(null);
        session.clearHotelEvent();
        return;
      }
      setDoorbellOutgoing(null);
      setDoorbellRequest(null);
      const message =
        event.message ??
        (event.action === 'declined'
          ? 'The owner declined the visit.'
          : event.action === 'expired'
          ? 'The doorbell timed out. Try again when the owner is home.'
          : event.action === 'cancelled'
          ? 'Doorbell cancelled.'
          : 'Nobody answered the doorbell.');
      showHint(message);
      session.clearHotelEvent();
    }
  }, [session, avatarConfig, playerSuiteNumber, showHint]);

  /**
   * Apply a floor arrival with no teleport timer. A walk-in lift ride already
   * moved the player inside the shared car; this only changes the scene.
   */
  const applyFloorArrival = useCallback(
    (floor: 'L' | 'B1' | number) => {
      const level = floor === 'L' ? 1 : floor === 'B1' ? 0 : floor;
      if (level === 0) {
        handleChangeLocation('marketplace');
        showHint('The Marketplace · Fashion Row, Beauty Row, Home & Living and the food hall');
      } else if (level === 1) {
        handleChangeLocation('lobby');
      } else if (level === ENTERTAINMENT_FLOOR) {
        handleChangeLocation('casino');
        showHint('Entertainment Floor 2 · Theatre (north), Nightclub (south), Casino (west), Cannabis Lounge (east)');
      } else if (level === ROOFTOP_FLOOR) {
        handleChangeLocation('rooftop');
        showHint('The Roof · Pool, bar and lounge, one shared rooftop');
      } else {
        setHallwayFloor(level);
        setLocation('hallway');
        setActiveResident(null);
        setMode('walk');
        showHint(
          `Arrived on Level ${level} · Walk the gallery to Suites ${roomRangeLabel(level)}` +
            (isHousekeepingFloor(level) ? ' · 711 is housekeeping' : '')
        );
      }
    },
    [handleChangeLocation, showHint]
  );

  /**
   * The level the player stands on. The server shell is authoritative: a
   * capture-mode view can change before the location state catches up, and a
   * stale `location` once opened the landing panel with the Roof while the
   * player stood in the Lobby. Never use the shell while inside a lift car.
   */
  const liftLevel = (() => {
    const serverShell = session.shellState?.shell ?? null;
    const candidate = serverShell && !serverShell.includes('.lift.') ? serverShell : shellId;
    const shellLevel = candidate ? shellById(candidate)?.level : null;
    if (typeof shellLevel === 'number') return shellLevel;
    if (location === 'marketplace') return 0;
    if (location === 'lobby' || location === 'resort-wing') return 1;
    if (location === 'casino' || location === 'entertainment-wing') return ENTERTAINMENT_FLOOR;
    if (location === 'rooftop') return ROOFTOP_FLOOR;
    return hallwayFloor;
  })();

  const liftFloorAllowed = useCallback(
    (level: number) => {
      if (session.status !== 'guest') return true;
      return (
        level === 0 ||
        level === 1 ||
        level === ENTERTAINMENT_FLOOR ||
        level === ROOFTOP_FLOOR ||
        level === playerSuiteFloor
      );
    },
    [session.status, playerSuiteFloor]
  );

  const handleArriveFloor = useCallback(
    (floor: 'L' | 'B1' | number) => {
      if (!gameplayAllowed) {
        setElevatorModalOpen(false);
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      if (
        session.status === 'guest' &&
        floor !== 'L' &&
        floor !== 'B1' &&
        floor !== playerSuiteFloor &&
        floor !== ENTERTAINMENT_FLOOR &&
        // The Roof is the shared social destination, open to every guest.
        floor !== ROOFTOP_FLOOR
      ) {
        setElevatorModalOpen(false);
        showHint(
          `Guest elevator access is limited to the Grand Lobby, the Marketplace (B1), the Casino (Level ${ENTERTAINMENT_FLOOR}), the Roof (R) and your suite on Level ${playerSuiteFloor}.`
        );
        return;
      }
      setElevatorModalOpen(false);
      const startedAt = Date.now();
      setElevatorTransition({
        label:
          floor === 'L'
            ? 'Grand Lobby'
            : floor === 'B1'
              ? 'The Marketplace'
              : floor === ROOFTOP_FLOOR
                ? 'Roof (R)'
                : `Level ${floor}`,
        detail:
          floor === 'L'
            ? 'Lobby · Reception & Concierge'
            : floor === 'B1'
              ? 'B1 · Fashion Row, Beauty Row & Home and Living'
              : levelPurpose(floor),
        startedAt,
        arriveAt: startedAt + 850,
      });
      if (floor === 'B1') {
        handleChangeLocation('marketplace');
        showHint('The Marketplace · Fashion Row, Beauty Row, Home & Living and the food hall');
      } else if (floor === 'L') {
        handleChangeLocation('lobby');
      } else if (floor === ENTERTAINMENT_FLOOR) {
        handleChangeLocation('casino');
        showHint('Entertainment Floor 2 · Theatre (north), Nightclub (south), Casino (west), Cannabis Lounge (east)');
      } else if (floor === ROOFTOP_FLOOR) {
        handleChangeLocation('rooftop');
        showHint('The Roof · Pool, bar and lounge, one shared rooftop');
      } else {
        setHallwayFloor(floor);
        setLocation('hallway');
        setActiveResident(null);
        setMode('walk');
        showHint(
          `Arrived on Level ${floor} · Walk the gallery to Suites ${roomRangeLabel(floor)}` +
            (isHousekeepingFloor(floor) ? ' · 711 is housekeeping' : '')
        );
      }
    },
    [gameplayAllowed, applyFloorArrival, session.status, showHint]
  );

  // A shared car is a room: its shell state opens the cab. Any other shell
  // closes it, so a refused or lost ride can never trap the overlay.
  useEffect(() => {
    const shellId = session.shellState?.shell ?? '';
    if (shellId.includes('.lift.')) {
      const car = session.elevatorCars.find((entry) => entry.shellId === shellId);
      if (car) {
        setLiftRide((current) =>
          current?.elevatorId === car.elevatorId ? current : { elevatorId: car.elevatorId, shellId: car.shellId }
        );
        setLiftPanelFloor(null);
      }
      return;
    }
    if (shellId) setLiftRide((current) => (current ? null : current));
  }, [session.shellState, session.elevatorCars]);

  // Exit is the only path that changes the scene after a ride. The authority
  // reports the floor it put the player on; no timer and no client guesswork.
  useEffect(() => {
    const result = session.elevatorResult;
    if (!result) return;
    if (result.action === 'enter' && !result.ok && result.code === 'doors_reopening' && result.elevatorId) {
      if (liftRetryRef.current === result.elevatorId) return;
      liftRetryRef.current = result.elevatorId;
      const id = result.elevatorId;
      const timer = window.setTimeout(() => session.sendElevator({ action: 'enter', elevatorId: id }), 900);
      return () => window.clearTimeout(timer);
    }
    if (result.action === 'enter' && result.ok && result.elevatorId) {
      liftRetryRef.current = null;
      setLiftRide({ elevatorId: result.elevatorId, shellId: result.shellId ?? '' });
      setLiftPanelFloor(null);
    }
    if (result.action === 'exit' && result.ok && typeof result.floor === 'number') {
      setLiftRide(null);
      applyFloorArrival(result.floor);
    }
  }, [session.elevatorResult, applyFloorArrival]);

  /**
   * Functional stairwell. The flight chain runs Lobby <-> Casino <-> gallery
   * 3..8 <-> Rooftop, so every level is reachable without the lift. Each
   * landing only offers the direction it really has; arriving always uses the
   * destination's normal spawn, so a stair can never strand a player.
   */
  const handleUseStairs = useCallback(
    (direction: 'up' | 'down') => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      const currentBuildingFloor =
        location === 'marketplace'
          ? 0
          : location === 'lobby' || location === 'resort-wing'
          ? 1
          : location === 'casino' || location === 'entertainment-wing'
            ? ENTERTAINMENT_FLOOR
            : location === 'rooftop'
              ? ROOFTOP_FLOOR
              : hallwayFloor;
      const destination = stairDestination(location, currentBuildingFloor, direction);
      // B1 <-> Lobby is the marketplace escalator pair.
      const escalator =
        (location === 'marketplace' && direction === 'up') || (location === 'lobby' && direction === 'down');
      if (!destination) {
        showHint('That stair flight is closed. Use the other landing or the elevator.');
        return;
      }
      const startedAt = Date.now();
      setElevatorTransition({
        label: destination.label,
        detail: `${escalator ? 'Escalator' : 'Stairwell'} · ${direction === 'up' ? 'Up' : 'Down'} from ${
          currentBuildingFloor === 0 ? 'B1' : `Level ${currentBuildingFloor}`
        }`,
        startedAt,
        arriveAt: startedAt + 700,
      });
      if (destination.location === 'hallway') {
        setHallwayFloor(destination.floor);
        setActiveResident(null);
        handleChangeLocation('hallway');
      } else {
        handleChangeLocation(destination.location as WorldLocation);
      }
      showHint(`${escalator ? 'Escalator' : 'Stairwell'} · Arrived at ${destination.label}`);
    },
    [gameplayAllowed, hallwayFloor, handleChangeLocation, location, showHint]
  );

  /** Load a player-created world into the room builder. */
  const handleEnterWorld = useCallback(
    async (worldId: string) => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      try {
        const world = await api.world(worldId);
        if (!world.canEnter || !world.items) {
          showHint('You do not have access to that world');
          return;
        }
        setActiveWorld(world);
        setItems(world.items);
        if (world.surfaces) setSurfaces(world.surfaces);
        setMood(world.mood ?? 'morning');
        setRoomName(world.name);
        setLocation('room');
        setMode(world.canEdit ? 'edit' : 'walk');
        setSelectedUid(null);
        setPlacingCatalogId(null);
        setMovingUid(null);
        await session.enterWorld(worldId);
        showHint(
          world.canEdit
            ? `${world.name} · you can build here — use Edit Room to place furniture`
            : `${world.name} · visiting only`
        );
      } catch (error) {
        showHint(error instanceof Error ? error.message : 'Could not enter that world');
      }
    },
    [gameplayAllowed, session, showHint]
  );

  // Boarding closes the destination dialog; the cutscene takes over from the
  // server's timestamps. A cancelled journey clears it immediately.
  useEffect(() => {
    const event = session.travel;
    if (!event) return;
    if (event.action === 'boarding' || event.action === 'departed') {
      setTravelMode(null);
      setTravelError(null);
    } else if (event.action === 'cancelled') {
      setTravelMode(null);
      setSceneTransition(null);
      session.clearTravel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.travel]);

  // The server owns arrival. Only after the `arrived` event may the client load
  // the destination, and a world entry is validated again through the world API.
  const handledArrivalRef = useRef<string | null>(null);
  useEffect(() => {
    const event = session.travel;
    if (event?.action !== 'arrived' || !event.journey) return;
    if (handledArrivalRef.current === event.journey.id) return;
    handledArrivalRef.current = event.journey.id;
    const destination = event.journey.destination;
    const timer = window.setTimeout(() => {
      if (destination.kind === 'world' && destination.worldId) {
        void handleEnterWorld(destination.worldId).finally(() => {
          session.clearTravel();
          setSceneTransition(null);
        });
        return;
      }
      const location = destination.location as WorldLocation | undefined;
      if (location === 'world' && destination.spawn) {
        handleChangeLocation('world');
        setTravelRequest({
          x: destination.spawn.x,
          z: destination.spawn.z,
          yaw: destination.spawn.yaw ?? 0,
          label: destination.label,
          at: Date.now(),
        });
      } else if (location) {
        handleChangeLocation(location);
      }
      session.clearTravel();
      setSceneTransition(null);
    }, 850);
    return () => window.clearTimeout(timer);
    // Handlers are stable enough for one arrival; including the whole session
    // object would clear the timer on every presence tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.travel]);

  // Buses and taxis drop riders through a server-authored position. Apply it to
  // the local avatar so a passenger does not reappear at the boarding stop.
  useEffect(() => {
    const exit = session.transitExit;
    if (!exit) return;
    if (location !== 'world') handleChangeLocation('world');
    setTravelRequest({
      x: exit.x,
      z: exit.z,
      yaw: 0,
      label: exit.label ?? 'Transit stop',
      at: Date.now(),
    });
    if (exit.label?.startsWith('Taxi')) {
      const startedAt = Date.now();
      setSceneTransition({
        mode: 'taxi',
        label: exit.label.replace(/^Taxi · /, ''),
        detail: 'Autonomous taxi drop-off',
        startedAt,
        arriveAt: startedAt + 900,
      });
    }
    session.clearTransitExit();
  }, [session.transitExit, session, location, handleChangeLocation]);

  // Boarding a bus, train or taxi gets a short mode-specific cut-in so the
  // passenger sees the vehicle transition instead of a silent snap.
  const boardedVehicleRef = useRef<string | null>(null);
  useEffect(() => {
    const vehicleId = session.riding?.vehicleId ?? null;
    if (!vehicleId || boardedVehicleRef.current === vehicleId) return;
    boardedVehicleRef.current = vehicleId;
    const kind = session.riding?.kind;
    const label =
      session.transitVehicles.find((vehicle) => vehicle.id === vehicleId)?.label ??
      session.riding?.label ??
      'LoftLine';
    const startedAt = Date.now();
    setSceneTransition({
      mode: kind === 'taxi' ? 'taxi' : kind === 'rail' ? 'rail' : 'bus',
      label,
      detail: kind === 'taxi' ? 'Autonomous taxi · boarding' : 'Server-dispatched vehicle · boarding',
      startedAt,
      arriveAt: startedAt + 1100,
    });
  }, [session.riding, session.transitVehicles]);

  useEffect(() => {
    if (!elevatorTransition) return;
    const timer = window.setTimeout(
      () => setElevatorTransition(null),
      Math.max(500, elevatorTransition.arriveAt - Date.now() + 250)
    );
    return () => window.clearTimeout(timer);
  }, [elevatorTransition]);

  useEffect(() => {
    if (!sceneTransition) return;
    const timer = window.setTimeout(
      () => setSceneTransition(null),
      Math.max(500, sceneTransition.arriveAt - Date.now() + 250)
    );
    return () => window.clearTimeout(timer);
  }, [sceneTransition]);

  // Apply the destination the platform asked for, once per mount. A world entry
  // still validates access through the API; a failure leaves the player in the suite.
  const entryAppliedRef = useRef(false);
  useEffect(() => {
    if (!entry || entryAppliedRef.current) return;
    entryAppliedRef.current = true;
    if (entry.kind === 'city') {
      if (devCaptureInterior && devCaptureShot === 'window-in') setLocation('world');
      else if (!devCaptureInterior) {
        // Locked requirement: a player always begins inside the room the
        // authority assigned them (their suite, or their designated guest
        // room), never in the lobby. The lobby is a destination, not a spawn.
        const assignedRoom =
          session.status === 'guest' ? session.guestRoomNumber : session.suite?.number ?? null;
        // Capture routes own their own location. Without this guard the entry
        // hand-off dropped every floor still into the guest room.
        if (devCaptureFloor) {
          setHallwayFloor(devCaptureFloorNumber);
          setLocation('hallway');
        } else if (devCaptureInterior) {
          // The interior capture effect already set the shot's location.
        } else if (assignedRoom) {
          setHallwayFloor(floorForRoom(assignedRoom) || playerSuiteFloor);
          setLocation('room');
        } else {
          // A clean-room account with no assigned suite still starts in the
          // single foundational room; never fall back into the old Meridian.
          setLocation('room');
        }
      }
      session.enterCity();
      showHint(
        session.status === 'guest'
          ? session.guestRoomNumber
            ? `Guest stay · Suite ${session.guestRoomNumber}. Step out into the building when you are ready.`
            : 'Guest visit · LoftLife Meridian arrival hall.'
          : session.suite?.number
            ? `Welcome home · Suite ${session.suite.number}. Step out into the building when you are ready.`
            : 'Welcome to the LoftLife Meridian.'
      );
    } else if (entry.kind === 'suite') {
      setLocation('room');
      if (entry.edit) setMode('edit');
      session.enterCity();
      showHint(entry.edit ? 'Edit Room · place furniture, then walk to explore' : 'Welcome to your suite');
    } else if (entry.kind === 'world') {
      void handleEnterWorld(entry.worldId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Return from a player world to the hotel suite. */
  /**
   * Check out: the same clean exit the platform uses when you leave the game.
   * Hosted by the platform, that is its `onExitPlatform` (guest visits end,
   * accounts stay signed in and return to the dashboard). Standalone, a guest
   * visit ends here and an account leaves TheCity without being signed out.
   */
  const handleCheckOutConfirmed = useCallback(async () => {
    if (activeWorld?.canEdit && session.status === 'online') {
      try {
        await api.saveWorldState(activeWorld.id, { items, surfaces, mood });
      } catch {
        /* The saved copy is unchanged; leaving still proceeds. */
      }
    }
    setCheckOutOpen(false);
    if (onExitPlatform) {
      onExitPlatform();
      return;
    }
    if (session.status === 'guest') await session.endGuest();
    else session.exitCity();
  }, [activeWorld, session, items, surfaces, mood, onExitPlatform]);

  const handleLeaveWorld = useCallback(() => {
    setActiveWorld(null);
    // While a conflict is unresolved the device suite is the truth on screen.
    const suite = conflict ? null : session.suite;
    if (suite) {
      setItems(suite.items);
      setSurfaces(suite.surfaces);
      setMood(suite.mood);
      setRoomName(suite.name);
    }
    setLocation('room');
    setMode('walk');
    setSelectedUid(null);
    setPlacingCatalogId(null);
    setMovingUid(null);
    session.enterCity();
    showHint('Back in your suite');
  }, [session, showHint, conflict]);

  // A server-requested move (join friend / join party leader) goes through the
  // normal world-entry checks instead of a raw socket swap.
  useEffect(() => {
    session.setRelocateHandler((worldId) => {
      if (worldId) void handleEnterWorld(worldId);
      else handleLeaveWorld();
    });
    return () => session.setRelocateHandler(null);
  }, [session.setRelocateHandler, handleEnterWorld, handleLeaveWorld]);

  const handleWorldUpdated = useCallback((updated: WorldSummary) => {
    setActiveWorld((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
    if (updated.name) setRoomName(updated.name);
  }, []);

  /** Confirm-leave path: flush the latest build state, then restore the suite. */
  const handleLeaveWorldConfirmed = useCallback(async () => {
    if (activeWorld?.canEdit && session.status === 'online') {
      try {
        await api.saveWorldState(activeWorld.id, { items, surfaces, mood });
      } catch {
        showHint('World could not sync before leaving · the saved copy is unchanged');
      }
    }
    // This action is intentionally available from every location, including Main City.
    handleLeaveWorld();
  }, [activeWorld, session.status, items, surfaces, mood, showHint, handleLeaveWorld]);

  const pushHistory = useCallback((prevItems: PlacedItem[]) => {
    setHistory((h) => [...h.slice(-19), prevItems]);
    // A new edit invalidates the redo branch.
    setRedoStack([]);
  }, []);

  const clearBuildSelection = useCallback(() => {
    setSelectedUid(null);
    setSelectedUids([]);
    setMovingUid(null);
  }, []);

  const applySelection = useCallback((uids: string[]) => {
    const unique = [...new Set(uids)].slice(0, 40);
    setSelectedUids(unique);
    setSelectedUid(unique[0] ?? null);
  }, []);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const previous = history[history.length - 1];
    setRedoStack((stack) => [...stack.slice(-19), items]);
    setHistory(history.slice(0, -1));
    setItems(previous);
    clearBuildSelection();
    sfx.playClick();
  }, [history, items, clearBuildSelection]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setHistory((stack) => [...stack.slice(-19), items]);
    setRedoStack(redoStack.slice(0, -1));
    setItems(next);
    clearBuildSelection();
    sfx.playClick();
  }, [redoStack, items, clearBuildSelection]);

  const handleModeSwitch = (next: GameMode) => {
    if (next === 'walk' && !gameplayAllowed) {
      showHint(MOBILE_GAMEPLAY_MESSAGE);
      return;
    }
    // Another player's suite is visitor-only: walking is fine, building is not.
    if (next === 'edit' && location === 'resident_room') {
      showHint('Only the owner can decorate and edit this room.');
      return;
    }
    sfx.playClick();
    setMode(next);
    if (next === 'walk') {
      setSelectedUid(null);
      setPlacingCatalogId(null);
      setMovingUid(null);
    } else {
      setViewMode('isometric');
      setActiveEmote('idle');
    }
  };

  const handleTogglePlayView = useCallback(() => {
    if (!gameplayAllowed) {
      showHint(MOBILE_GAMEPLAY_MESSAGE);
      return;
    }
    sfx.playClick();
    setViewMode((prev) => {
      const next = prev === 'play' ? 'isometric' : 'play';
      if (next === 'play') {
        setMode('walk');
        setSelectedUid(null);
        setPlacingCatalogId(null);
        setMovingUid(null);
        setAvatarModalOpen(false);
        showHint('Third-Person · WASD move · mouse to look · Z close/wide');
      } else {
        showHint('Isometric · WASD move · drag to orbit · click to walk · F follow · Z zoom');
      }
      return next;
    });
  }, [gameplayAllowed, showHint]);

  const handlePlaceItem = useCallback(
    (candidate: Omit<PlacedItem, 'uid'>) => {
      pushHistory(items);
      const uid = `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const level = candidate.level ?? activeLevel;
      const catalog = getCatalogItem(candidate.catalogId);
      // Structural pieces snap into their neighbours so wall runs meet exactly.
      const snapped =
        catalog?.category === 'structure' && catalog.layer === 'floor'
          ? joinWallRun(
              { ...candidate, level, size: catalog.size },
              items
                .filter((item) => (item.level ?? 0) === level)
                .map((item) => ({
                  uid: item.uid,
                  gx: item.gx,
                  gz: item.gz,
                  rot: item.rot,
                  level: item.level ?? 0,
                  size: getCatalogItem(item.catalogId)?.size ?? [1, 1],
                }))
            )
          : candidate;
      const created: PlacedItem = {
        ...candidate,
        gx: snapped.gx,
        gz: snapped.gz,
        rot: snapped.rot,
        uid,
        level,
        finish: candidate.finish ?? placingFinish ?? undefined,
        scale: candidate.scale ?? (placingScale !== 1 ? placingScale : undefined),
        yaw:
          candidate.yaw ??
          (snap.rotation ? undefined : Math.round(placingYaw) % 360 || undefined),
      };
      setItems((prev) => [...prev, created]);
      setSelectedUid(uid);
      setSelectedUids([uid]);
      setPlacingCatalogId(null);
    },
    [items, pushHistory, activeLevel, placingFinish, placingScale, placingYaw, snap.rotation]
  );

  const handleFinishMove = useCallback(
    (
      uid: string,
      gx: number,
      gz: number,
      rot: 0 | 1 | 2 | 3,
      wall?: PlacedItem['wall'],
      yaw?: number
    ) => {
      const dragged = items.find((it) => it.uid === uid);
      if (!dragged) return;
      pushHistory(items);
      // Dragging one grouped piece (or one member of a multi-selection) carries
      // the whole set by the same delta instead of tearing the group apart.
      const moving = new Set<string>([uid]);
      if (dragged.groupId) {
        items.filter((it) => it.groupId === dragged.groupId).forEach((it) => moving.add(it.uid));
      } else if (selectedUids.includes(uid) && selectedUids.length > 1) {
        selectedUids.forEach((id) => moving.add(id));
      }
      const dx = gx - dragged.gx;
      const dz = gz - dragged.gz;
      setItems((prev) =>
        prev.map((it) => {
          if (!moving.has(it.uid)) return it;
          if (it.uid === uid) {
            return {
              ...it,
              gx,
              gz,
              rot,
              wall,
              yaw: yaw !== undefined ? yaw : it.yaw,
            };
          }
          const [ew, ed] = getEffectiveSize(it.catalogId, it.rot);
          return {
            ...it,
            gx: Math.max(0, Math.min(GRID_SIZE - ew, it.gx + dx)),
            gz: Math.max(0, Math.min(GRID_SIZE - ed, it.gz + dz)),
          };
        })
      );
      setMovingUid(null);
      applySelection([...moving].slice(0, 40));
    },
    [items, pushHistory, selectedUids, applySelection]
  );

  const handleToggleInteractive = useCallback((uid: string) => {
    setItems((prev) =>
      prev.map((it) => {
        if (it.uid !== uid) return it;
        const next = { ...it, active: !it.active };
        if (isLightFixture(it.catalogId)) {
          const roomNumber =
            session.status === 'guest' ? session.guestRoomNumber : playerSuiteNumber;
          session.sendFixture({
            zoneId: lightZoneId('room', roomNumber ?? ''),
            uid: next.uid,
            active: next.active !== false,
            brightness: next.brightness,
            colorTemp: next.colorTemp,
          });
        }
        return next;
      })
    );
  }, [playerSuiteNumber, session]);

  const handleFixtureChange = useCallback(
    (uid: string, patch: { brightness?: number; colorTemp?: PlacedItem['colorTemp'] }) => {
      setItems((prev) =>
        prev.map((it) => {
          if (it.uid !== uid) return it;
          const next = { ...it, ...patch };
          const roomNumber =
            session.status === 'guest' ? session.guestRoomNumber : playerSuiteNumber;
          session.sendFixture({
            zoneId: lightZoneId('room', roomNumber ?? ''),
            uid: next.uid,
            active: next.active !== false,
            brightness: next.brightness,
            colorTemp: next.colorTemp,
          });
          return next;
        })
      );
    },
    [playerSuiteNumber, session]
  );

  const appliedFixture = useRef(0);
  useEffect(() => {
    const event = session.fixtureEvent;
    if (!event || event.id === appliedFixture.current) return;
    appliedFixture.current = event.id;
    const ownRoom = lightZoneId(
      'room',
      session.status === 'guest' ? session.guestRoomNumber ?? '' : playerSuiteNumber
    );
    const visiting =
      activeResident && fixtureApplies(event.zoneId, lightZoneId('resident_room', activeResident.roomNumber));
    if (fixtureApplies(event.zoneId, ownRoom)) {
      setItems((prev) =>
        prev.map((it) =>
          it.uid === event.uid
            ? { ...it, active: event.active, brightness: event.brightness, colorTemp: event.colorTemp }
            : it
        )
      );
    }
    if (visiting) {
      setActiveResident((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          items: prev.items.map((it) =>
            it.uid === event.uid
              ? { ...it, active: event.active, brightness: event.brightness, colorTemp: event.colorTemp }
              : it
          ),
        };
      });
    }
  }, [session.fixtureEvent, session.status, session.guestRoomNumber, playerSuiteNumber, activeResident]);

  const handleSetMediaUrl = useCallback((uid: string, mediaUrl: string) => {
    setItems((prev) => prev.map((it) => (it.uid === uid ? { ...it, mediaUrl } : it)));
  }, []);

  const selectedItem = useMemo(
    () => items.find((it) => it.uid === selectedUid) ?? null,
    [items, selectedUid]
  );

  const selectedCatalog = useMemo(
    () => (selectedItem ? getCatalogItem(selectedItem.catalogId) ?? null : null),
    [selectedItem]
  );

  // The full selection, primary first. Grouped pieces expand to their members
  // when selected, so a group always behaves as one object.
  const selectionItems = useMemo(() => {
    const ids = selectedUids.length > 0 ? selectedUids : selectedUid ? [selectedUid] : [];
    const found: PlacedItem[] = [];
    for (const uid of ids) {
      const item = items.find((it) => it.uid === uid);
      if (item && !found.some((entry) => entry.uid === item.uid)) found.push(item);
    }
    return found.slice(0, 40);
  }, [items, selectedUid, selectedUids]);
  const selectionUidList = useMemo(() => selectionItems.map((it) => it.uid), [selectionItems]);

  // Keep the primary selection and the set in sync without rewriting every
  // existing `setSelectedUid` call site.
  useEffect(() => {
    setSelectedUids((previous) => {
      if (!selectedUid) return previous.length === 0 ? previous : [];
      if (previous[0] === selectedUid) return previous;
      return [selectedUid, ...previous.filter((uid) => uid !== selectedUid)];
    });
  }, [selectedUid]);

  // Drop ids whose object has been removed.
  useEffect(() => {
    setSelectedUids((previous) => {
      if (previous.length === 0) return previous;
      const next = previous.filter((uid) => items.some((item) => item.uid === uid));
      return next.length === previous.length ? previous : next;
    });
  }, [items]);

  /** Selecting any member of a group selects the whole group. */
  const expandGroupSelection = useCallback(
    (uid: string | null, base: string[] = []): string[] => {
      if (!uid) return base;
      const item = items.find((it) => it.uid === uid);
      const members = item?.groupId
        ? items.filter((it) => it.groupId === item.groupId).map((it) => it.uid)
        : [uid];
      return [...new Set([uid, ...members, ...base])].slice(0, 40);
    },
    [items]
  );

  const levelFloors = useMemo(() => styleFloors(surfaces, items), [surfaces, items]);
  const levelTotal = levelFloors.length;
  const levelItems = useMemo(
    () => items.filter((item) => (item.level ?? 0) === activeLevel),
    [items, activeLevel]
  );

  const setLevelSurface = useCallback(
    (patch: Partial<RoomSurfaceConfig>) => {
      setSurfaces((current) => {
        const floors = styleFloors(current, items).map((entry, index) =>
          index === activeLevel ? { ...entry, ...patch } : entry
        );
        const ground = floors[0] ?? current;
        return { ...current, floors, floor: ground.floor, wall: ground.wall };
      });
    },
    [activeLevel, items]
  );

  const addLevel = useCallback(() => {
    if (levelTotal >= MAX_LEVELS) {
      showHint(`A property can have at most ${MAX_LEVELS} storeys`);
      return;
    }
    pushHistory(items);
    setSurfaces((current) => {
      const floors = styleFloors(current, items);
      const next = floors[floors.length - 1] ?? floors[0];
      return { ...current, floors: [...floors, { ...next }] };
    });
    setActiveLevel(levelTotal);
    sfx.playPlace();
    showHint(`Added Level ${levelTotal + 1} — place stairs to connect the floors`);
  }, [items, levelTotal, pushHistory, showHint]);

  const removeLevel = useCallback(() => {
    if (levelTotal <= 1) {
      showHint('The ground floor cannot be removed');
      return;
    }
    const top = levelTotal - 1;
    pushHistory(items);
    setItems((prev) => prev.filter((item) => (item.level ?? 0) < top));
    setSurfaces((current) => {
      const floors = styleFloors(current, items).slice(0, top);
      const ground = floors[0] ?? current;
      return { ...current, floors, floor: ground.floor, wall: ground.wall };
    });
    setActiveLevel((level) => Math.min(level, top - 1));
    setSelectedUid(null);
    sfx.playRemove();
    showHint('Removed the top storey and everything placed on it');
  }, [items, levelTotal, pushHistory, showHint]);

  const rotateSelectedOrPlacing = useCallback(() => {
    if (placingCatalogId || movingUid) {
      sfx.playClick();
      // Rotation snapping off: free 15° steps on top of the footprint rotation.
      if (!snap.rotation) {
        setPlacingYaw((yaw) => Math.round((yaw + 15) % 360));
        return;
      }
      setPlacingYaw(0);
      setPlacingRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      return;
    }
    if (selectedItem && selectedCatalog && selectedCatalog.layer !== 'wall') {
      sfx.playClick();
      pushHistory(items);
      if (!snap.rotation) {
        const yaw = Math.round(((selectedItem.yaw ?? selectedItem.rot * 90) + 15) % 360);
        setItems((prev) => prev.map((it) => (it.uid === selectedItem.uid ? { ...it, yaw } : it)));
        return;
      }
      const nextRot = ((selectedItem.rot + 1) % 4) as 0 | 1 | 2 | 3;
      const [ew, ed] = getEffectiveSize(selectedItem.catalogId, nextRot);
      const clampedGx = snapGrid(Math.max(0, Math.min(selectedItem.gx, GRID_SIZE - ew)));
      const clampedGz = snapGrid(Math.max(0, Math.min(selectedItem.gz, GRID_SIZE - ed)));
      const candidate = { ...selectedItem, gx: clampedGx, gz: clampedGz, rot: nextRot } as PlacedItem;
      delete candidate.yaw;
      if (
        isValidPlacement(
          candidate,
          items.filter((it) => (it.level ?? 0) === (selectedItem.level ?? 0))
        )
      ) {
        setItems((prev) => prev.map((it) => (it.uid === selectedItem.uid ? candidate : it)));
      } else {
        setHistory((stack) => stack.slice(0, -1));
        sfx.playRemove();
        showHint('Not enough space to rotate here');
      }
    }
  }, [placingCatalogId, movingUid, snap.rotation, selectedItem, selectedCatalog, items, pushHistory, showHint]);

  const handleDeleteSelected = useCallback(() => {
    if (selectionUidList.length === 0) return;
    const doomed = new Set(selectionUidList);
    sfx.playRemove();
    pushHistory(items);
    setItems((prev) => prev.filter((it) => !doomed.has(it.uid)));
    clearBuildSelection();
  }, [selectionUidList, items, pushHistory, clearBuildSelection]);

  const handleDuplicateSelected = useCallback(() => {
    if (selectionItems.length === 0) return;
    sfx.playClick();
    // One piece duplicates as a ghost the player can drop; several duplicate
    // in place on the next free tile so the arrangement keeps its shape.
    if (selectionItems.length === 1) {
      const single = selectionItems[0];
      setPlacingCatalogId(single.catalogId);
      setPlacingColor(single.color);
      setPlacingFinish(single.finish ?? null);
      setPlacingScale(single.scale ?? 1);
      setPlacingRotation(single.rot);
      setPlacingYaw(single.yaw ?? 0);
      setActiveLevel(single.level ?? 0);
      clearBuildSelection();
      return;
    }
    pushHistory(items);
    const stamp = Date.now().toString(36);
    const groupMap = new Map<string, string>();
    const copies = selectionItems.map((item, index) => {
      const [ew, ed] = getEffectiveSize(item.catalogId, item.rot);
      let groupId = item.groupId;
      if (groupId) {
        if (!groupMap.has(groupId)) groupMap.set(groupId, `grp_${stamp}_${groupMap.size}`);
        groupId = groupMap.get(groupId);
      }
      return {
        ...item,
        uid: `it_${stamp}_${index}`,
        gx: Math.max(0, Math.min(GRID_SIZE - ew, item.gx + 1)),
        gz: Math.max(0, Math.min(GRID_SIZE - ed, item.gz + 1)),
        groupId,
      };
    });
    setItems((prev) => [...prev, ...copies]);
    applySelection(copies.map((item) => item.uid));
  }, [selectionItems, items, pushHistory, clearBuildSelection, applySelection]);

  const handleStartMoveSelected = useCallback(() => {
    if (!selectedItem) return;
    sfx.playClick();
    setMovingUid(selectedItem.uid);
    setPlacingRotation(selectedItem.rot);
    setPlacingYaw(selectedItem.yaw ?? 0);
    setPlacingCatalogId(null);
  }, [selectedItem]);

  const handleRecolorSelected = useCallback(
    (hex: string) => {
      if (selectionUidList.length === 0) return;
      const targets = new Set(selectionUidList);
      sfx.playClick();
      pushHistory(items);
      // A raw swatch overrides the material finish: it would otherwise keep
      // rendering the finish's tint and ignore the chosen colour.
      setItems((prev) =>
        prev.map((it) => {
          if (!targets.has(it.uid)) return it;
          const next = { ...it, color: hex };
          delete next.finish;
          return next;
        })
      );
    },
    [selectionUidList, items, pushHistory]
  );

  /* ── Creator tools ─────────────────────────────────────────────────────── */

  const handleSelectUid = useCallback(
    (uid: string | null, additive: boolean) => {
      if (!uid) {
        applySelection(additive ? selectedUids : []);
        return;
      }
      const grouped = expandGroupSelection(uid);
      if (!additive) {
        applySelection(grouped);
        return;
      }
      const already = selectedUids.includes(uid);
      if (already) {
        const next = selectedUids.filter((id) => !grouped.includes(id));
        applySelection(next);
      } else {
        applySelection([...selectedUids, ...grouped]);
      }
    },
    [applySelection, expandGroupSelection, selectedUids]
  );

  const handleSelectAll = useCallback(() => {
    const onFloor = items
      .filter((item) => (item.level ?? 0) === activeLevel)
      .slice(0, 40)
      .map((item) => item.uid);
    applySelection(onFloor);
  }, [items, activeLevel, applySelection]);

  const handleClearSelection = useCallback(() => {
    clearBuildSelection();
  }, [clearBuildSelection]);

  const handleGroupSelection = useCallback(() => {
    if (selectionUidList.length < 2) {
      showHint('Select at least two pieces to group them');
      return;
    }
    if (selectionUidList.length > 8) {
      showHint('A group holds at most 8 pieces');
      return;
    }
    const groupId = `grp_${Date.now().toString(36)}`;
    const targets = new Set(selectionUidList);
    sfx.playClick();
    pushHistory(items);
    setItems((prev) => prev.map((it) => (targets.has(it.uid) ? { ...it, groupId } : it)));
    showHint(`Grouped ${selectionUidList.length} pieces`);
  }, [selectionUidList, items, pushHistory, showHint]);

  const handleUngroupSelection = useCallback(() => {
    const targets = new Set(selectionUidList);
    if (!items.some((it) => targets.has(it.uid) && it.groupId)) {
      showHint('This selection is not grouped');
      return;
    }
    sfx.playClick();
    pushHistory(items);
    setItems((prev) =>
      prev.map((it) => {
        if (!targets.has(it.uid)) return it;
        const next = { ...it };
        delete next.groupId;
        return next;
      })
    );
    showHint('Ungrouped the selection');
  }, [selectionUidList, items, pushHistory, showHint]);

  const handleAlignSelection = useCallback(
    (axis: 'x' | 'z' | 'center-x' | 'center-z') => {
      const primary = selectionItems[0];
      if (!primary || selectionItems.length < 2) {
        showHint('Select two or more pieces to align them');
        return;
      }
      const primaryCat = getCatalogItem(primary.catalogId);
      if (!primaryCat) return;
      const [pw, pd] = getEffectiveSize(primary.catalogId, primary.rot);
      const targets = new Set(selectionUidList);
      sfx.playClick();
      pushHistory(items);
      setItems((prev) =>
        prev.map((it) => {
          if (!targets.has(it.uid) || it.uid === primary.uid) return it;
          const [ew, ed] = getEffectiveSize(it.catalogId, it.rot);
          if (axis === 'x') return { ...it, gx: Math.max(0, Math.min(GRID_SIZE - ew, primary.gx)) };
          if (axis === 'z') return { ...it, gz: Math.max(0, Math.min(GRID_SIZE - ed, primary.gz)) };
          if (axis === 'center-x') {
            const centre = primary.gx + pw / 2 - ew / 2;
            return { ...it, gx: Math.max(0, Math.min(GRID_SIZE - ew, centre)) };
          }
          const centre = primary.gz + pd / 2 - ed / 2;
          return { ...it, gz: Math.max(0, Math.min(GRID_SIZE - ed, centre)) };
        })
      );
    },
    [selectionItems, selectionUidList, items, pushHistory, showHint]
  );

  const handleScaleSelected = useCallback(
    (delta: number) => {
      if (!selectedItem) return;
      const current = selectedItem.scale ?? 1;
      const next = Math.min(SCALE_MAX, Math.max(SCALE_MIN, Math.round((current + delta) * 100) / 100));
      if (next === current) return;
      sfx.playClick();
      pushHistory(items);
      setItems((prev) => prev.map((it) => (it.uid === selectedItem.uid ? { ...it, scale: next } : it)));
    },
    [selectedItem, items, pushHistory]
  );

  const handleSetFinish = useCallback(
    (finishId: string) => {
      const finish = finishRecord(finishId);
      if (!finish) return;
      sfx.playClick();
      if (placingCatalogId || movingUid) {
        const placingCat = placingCatalogId ? getCatalogItem(placingCatalogId) : null;
        if (placingCat && !finishIsAllowed(placingCat, finishId)) {
          showHint('That finish is not available for this piece');
          return;
        }
        setPlacingFinish(finishId);
        setPlacingColor(finish.hex);
        return;
      }
      if (selectionUidList.length === 0) return;
      const targets = new Set(selectionUidList);
      pushHistory(items);
      setItems((prev) =>
        prev.map((it) => {
          if (!targets.has(it.uid)) return it;
          const cat = getCatalogItem(it.catalogId);
          if (!cat || !finishIsAllowed(cat, finishId)) return it;
          return { ...it, finish: finishId, color: finish.hex };
        })
      );
    },
    [placingCatalogId, movingUid, selectionUidList, items, pushHistory, showHint]
  );

  const handleSetVariation = useCallback(
    (catalogId: string) => {
      const target = getCatalogItem(catalogId);
      if (!target) return;
      sfx.playClick();
      if (placingCatalogId) {
        const currentFamily = familyForCatalogId(placingCatalogId);
        const nextFamily = familyForCatalogId(catalogId);
        if (currentFamily && nextFamily && currentFamily.id === nextFamily.id) {
          setPlacingCatalogId(catalogId);
          setPlacingColor(target.defaultColor);
          setPlacingFinish(null);
          setPlacingScale(1);
        }
        return;
      }
      if (!selectedItem) return;
      const currentFamily = familyForCatalogId(selectedItem.catalogId);
      const nextFamily = familyForCatalogId(catalogId);
      if (!currentFamily || !nextFamily || currentFamily.id !== nextFamily.id) {
        showHint('That variation is not compatible with this piece');
        return;
      }
      pushHistory(items);
      // Swap in place: position, rotation, wall, storey and interaction state
      // stay exactly where the player put them.
      setItems((prev) =>
        prev.map((it) => {
          if (it.uid !== selectedItem.uid) return it;
          const finish = it.finish && finishIsAllowed(target, it.finish) ? it.finish : undefined;
          return {
            ...it,
            catalogId,
            finish,
            color: finish ? finishRecord(finish)?.hex ?? target.defaultColor : target.defaultColor,
          };
        })
      );
    },
    [placingCatalogId, selectedItem, items, pushHistory, showHint]
  );

  const handleToggleSnap = useCallback((key: 'grid' | 'rotation' | 'surfaces') => {
    setSnap((current) => {
      const next = { ...current, [key]: !current[key] };
      showHint(
        key === 'grid'
          ? next.grid
            ? 'Grid snapping on'
            : 'Precision mode · quarter-tile placement'
          : key === 'rotation'
            ? next.rotation
              ? 'Rotation snapping on · 90° steps'
              : 'Free rotation · 15° steps'
            : next.surfaces
              ? 'Surface alignment on'
              : 'Surface alignment off'
      );
      return next;
    });
  }, [showHint]);

  const handleConfirmPlacement = useCallback(() => {
    const api = placementApiRef.current;
    if (api?.confirm) {
      api.confirm();
      return;
    }
    showHint('Move the piece into the room first');
  }, [showHint]);

  // Keyboard shortcuts (R to rotate, Esc to cancel, Delete to remove, H to toggle dock, V Third-Person, M City Map)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (doorTerminalOpen || elevatorModalOpen) {
        return;
      }
      // Inside a destination: Escape leaves it through the door that was used.
      if (
        e.key === 'Escape' &&
        shellId &&
        shellById(shellId)?.category !== 'circulation' &&
        mode !== 'edit' &&
        !studioBridge?.active
      ) {
        e.preventDefault();
        handleExitShell();
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if ((e.key === 'v' || e.key === 'V') && gameplayAllowed) {
        handleTogglePlayView();
      } else if (e.key === 'Escape' && cityMapOpen) {
        setCityMapOpen(false);
      } else if (mode === 'edit') {
        if (e.key === 'r' || e.key === 'R') {
          rotateSelectedOrPlacing();
        } else if (e.key === 'Escape') {
          setPlacingCatalogId(null);
          setMovingUid(null);
          setSelectedUid(null);
          setSelectedUids([]);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectionUidList.length > 0) {
          handleDeleteSelected();
        } else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) {
          e.preventDefault();
          if (e.shiftKey) handleRedo();
          else handleUndo();
        } else if (
          !placingCatalogId &&
          !movingUid &&
          selectedItem &&
          selectedCatalog &&
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
        ) {
          e.preventDefault();
          // Precision mode nudges by a quarter tile instead of a full one.
          const nudge = snap.grid ? SNAP_STEP : PRECISION_STEP;
          const nudgeSnap = (value: number, max: number) =>
            Math.max(
              0,
              Math.min(max, snapPosition(value, GRID_SIZE, { snapping: snap.grid, step: PRECISION_STEP }))
            );
          let dx = 0;
          let dz = 0;
          if (e.key === 'ArrowLeft') dx = -nudge;
          if (e.key === 'ArrowRight') dx = nudge;
          if (e.key === 'ArrowUp') dz = -nudge;
          if (e.key === 'ArrowDown') dz = nudge;

          let nextGx = selectedItem.gx;
          let nextGz = selectedItem.gz;
          if (selectedCatalog.layer === 'wall') {
            // Wall items slide along their own wall: X on north/south, Z on east/west.
            if (wallAxis(selectedItem.wall ?? 'north') === 'z') {
              nextGz = nudgeSnap(selectedItem.gz + dz, GRID_SIZE - selectedCatalog.size[0]);
            } else {
              nextGx = nudgeSnap(selectedItem.gx + dx, GRID_SIZE - selectedCatalog.size[0]);
            }
          } else {
            const [ew, ed] = getEffectiveSize(selectedItem.catalogId, selectedItem.rot);
            nextGx = nudgeSnap(selectedItem.gx + dx, GRID_SIZE - ew);
            nextGz = nudgeSnap(selectedItem.gz + dz, GRID_SIZE - ed);
          }

          if (nextGx !== selectedItem.gx || nextGz !== selectedItem.gz) {
            const candidate = { ...selectedItem, gx: nextGx, gz: nextGz };
            if (isValidPlacement(candidate, items)) {
              sfx.playClick();
              pushHistory(items);
              setItems((prev) =>
                prev.map((it) => (it.uid === selectedItem.uid ? candidate : it))
              );
            } else {
              sfx.playRemove();
            }
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    location,
    cityMapOpen,
    doorTerminalOpen,
    elevatorModalOpen,
    placingCatalogId,
    movingUid,
    selectedItem,
    selectedCatalog,
    items,
    pushHistory,
    rotateSelectedOrPlacing,
    selectedUid,
    selectionUidList,
    handleDeleteSelected,
    handleUndo,
    handleRedo,
    handleTogglePlayView,
    snap.grid,
  ]);

  const triggerEmote = (emote: EmoteType) => {
    sfx.playEmote();
    setActiveEmote(emote);
    setEmoteTriggerId((id) => id + 1);
  };

  /** Seat position on the server-owned bus, so the local avatar rides along. */
  const ridingVehiclePose = useMemo(() => {
    if (!session.riding) return null;
    const vehicle = session.transitVehicles.find((entry) => entry.id === session.riding!.vehicleId);
    if (!vehicle) return null;
    const seat = session.riding.seat ?? 0;
    const kind = session.riding.kind ?? vehicle.kind;
    let lateral = seat % 2 === 0 ? -0.62 : 0.62;
    let along = 1.35 - Math.floor(seat / 2) * 1.25;
    if (kind === 'taxi') {
      const spots = [
        { lateral: 0, along: 1.25 },
        { lateral: -0.68, along: -0.35 },
        { lateral: 0.68, along: -0.35 },
      ];
      ({ lateral, along } = spots[seat % spots.length]);
    } else if (kind === 'rail') {
      lateral = seat % 2 === 0 ? -0.72 : 0.72;
      along = 4.6 - Math.floor(seat / 2) * 1.35;
    }
    const forwardX = Math.sin(vehicle.heading);
    const forwardZ = Math.cos(vehicle.heading);
    const rightX = Math.cos(vehicle.heading);
    const rightZ = -Math.sin(vehicle.heading);
    return {
      x: vehicle.x + rightX * lateral + forwardX * along,
      y: 0.34,
      z: vehicle.z + rightZ * lateral + forwardZ * along,
      heading: vehicle.heading,
    };
  }, [session.riding, session.transitVehicles]);

  const ridingState = session.riding;
  const ridingLabel = ridingState
    ? session.transitVehicles.find((vehicle) => vehicle.id === ridingState.vehicleId)?.label
    : undefined;

  // The vehicle HUD reads the live server vehicle, not a local guess. It only
  // reaches the HUD while the player is actually riding (see VehicleHud).
  const vehicleHudState = useMemo(() => {
    if (!ridingState) return { riding: false, vehicle: null };
    const vehicle = session.transitVehicles.find((entry) => entry.id === ridingState.vehicleId);
    if (!vehicle) return { riding: true, vehicle: null };
    const line = session.transitLines.find((entry) => entry.id === vehicle.lineId);
    return {
      riding: true,
      vehicle: {
        id: vehicle.id,
        kind: ridingState.kind ?? vehicle.kind,
        label: vehicle.label,
        lineLabel: line?.label ?? null,
        destinationLabel: vehicle.destinationLabel ?? null,
        seats: vehicle.seats,
        riders: vehicle.riders,
        x: vehicle.x,
        z: vehicle.z,
      },
    };
  }, [ridingState, session.transitVehicles, session.transitLines]);
  const activeJourney = session.travel?.journey ?? null;

  const handleBoardTransit = useCallback(
    (lineId: string, stopId: string) => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      // Riding needs the chase camera, except in portrait where isometric is pinned.
      if (!(touchDevice && isPortrait)) setViewMode('play');
      setMode('walk');
      const sent = session.boardTransit(lineId, stopId);
      if (!sent) showHint('Connecting… try boarding again in a moment');
    },
    [gameplayAllowed, session, showHint, touchDevice, isPortrait]
  );

  const handleHailTaxi = useCallback(
    (vehicleId: string) => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      setViewMode('play');
      setMode('walk');
      if (!session.hailTaxi(vehicleId)) showHint('Connecting… try hailing again');
    },
    [gameplayAllowed, session, showHint]
  );

  const handleExitTransit = useCallback(() => {
    session.exitTransit();
  }, [session]);

  /** Open the departure board for intercity rail or a flight. */
  const openTravel = useCallback(
    async (mode: 'rail' | 'air') => {
      if (!gameplayAllowed) {
        showHint(MOBILE_GAMEPLAY_MESSAGE);
        return;
      }
      setTravelMode(mode);
      setTravelLoading(true);
      setTravelError(null);
      try {
        const result = await api.travelDestinations();
        setTravelDestinations({ city: result.city ?? [], worlds: result.worlds ?? [] });
      } catch (error) {
        setTravelError(error instanceof Error ? error.message : 'Could not load destinations');
      } finally {
        setTravelLoading(false);
      }
    },
    [gameplayAllowed, showHint]
  );

  const handleStartJourney = useCallback(
    (mode: 'rail' | 'air', destinationId: string) => {
      setTravelError(null);
      if (!session.startJourney(mode, destinationId)) {
        setTravelError('Not connected to the travel server. Try again in a moment.');
      }
    },
    [session]
  );

  /** R (and the mobile range button) cycle Off → Whisper → Talk → Shout → Off. */
  // Depend on the stable callback, not the whole session value: the session
  // object is rebuilt on every presence tick, which re-bound the key listeners.
  const cycleVoiceRange = session.cycleVoiceRange;
  const cycleRange = useCallback(() => {
    const next = cycleVoiceRange();
    sfx.playClick();
    const info = VOICE_RANGE_INFO[next];
    showHint(`Voice range · ${info.label}${info.meters ? ` (${info.meters} m)` : ''}`);
  }, [cycleVoiceRange, showHint]);

  /** Z toggles a distance change only; angle, target and follow are untouched. */
  const toggleCloseZoom = useCallback(() => {
    sfx.playClick();
    const next = !closeZoom;
    setCloseZoom(next);
    showHint(
      next ? 'Close view · Z returns to the wide room view' : 'Wide room view · Z zooms in close'
    );
  }, [closeZoom, showHint]);

  /** F changes only Follow Character, and only in Isometric Mode. */
  const toggleFollowCharacter = useCallback(() => {
    if (viewMode === 'play') {
      showHint('Third-Person always follows · V switches to Isometric');
      return;
    }
    sfx.playClick();
    const next = !followCharacter;
    setFollowCharacter(next);
    showHint(
      next
        ? 'Following your avatar · F stops following'
        : 'Camera free · WASD still moves your avatar, F follows again'
    );
  }, [followCharacter, showHint, viewMode]);

  const placingCatalogItem = useMemo(
    () => (placingCatalogId ? getCatalogItem(placingCatalogId) ?? null : null),
    [placingCatalogId]
  );

  /** Open the central menu. Chat closes so gameplay input is fully suppressed. */
  const openGameMenu = useCallback(() => {
    sfx.playClick();
    session.setChatOpen(false);
    setMenuOpen(true);
  }, [session.setChatOpen]);

  const openSocial = useCallback(
    (intent: SocialIntent) => {
      sfx.playClick();
      setSocialIntent(intent);
      session.setChatOpen(true);
    },
    [session.setChatOpen]
  );

  const handleToggleChat = useCallback(() => {
    sfx.playClick();
    if (session.chatOpen) {
      session.setChatOpen(false);
      return;
    }
    setSocialIntent('chat');
    session.setChatOpen(true);
  }, [session.chatOpen, session.setChatOpen]);

  /** The menu asks for a specific camera; the existing toggle preserves state. */
  const handleSetView = useCallback(
    (next: ViewMode) => {
      if (!gameplayAllowed || next === viewMode) return;
      // On touch, an explicit choice overrides the portrait/landscape default
      // and is stored as the mobile camera preference so it survives rotation.
      if (mobileRuntime) {
        updateSettings((current) => ({
          ...current,
          camera: {
            ...current.camera,
            mobileMode: next === 'play' ? 'third-person' : 'isometric',
          },
        }));
      }
      handleTogglePlayView();
    },
    [mobileRuntime, gameplayAllowed, viewMode, handleTogglePlayView, updateSettings]
  );

  const toggleFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
      return;
    }
    void document.documentElement.requestFullscreen?.().catch(() => {
      showHint('Fullscreen is not available in this window');
    });
  }, [showHint]);

  useEffect(() => {
    const update = () => setFullscreen(Boolean(document.fullscreenElement));
    update();
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  const hudDebug = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (!params.has('hudDebug')) return null;
    return {
      presentation: resolveHudPresentation({
        deviceClass: device.deviceClass,
        touch: device.controls === 'touch',
        installed: device.installed,
        portrait: isPortrait,
      }) as string,
      platform: device.platform,
      input: device.inputMode,
    };
  }, [device.deviceClass, device.controls, device.installed, device.platform, device.inputMode, isPortrait]);

  const handlePickCatalog = useCallback(
    (catalogId: string) => {
      const catalog = getCatalogItem(catalogId);
      if (!catalog) return;
      sfx.playClick();
      if (placingCatalogId === catalogId) {
        setPlacingCatalogId(null);
        return;
      }
      setMovingUid(null);
      setSelectedUid(null);
      setSelectedUids([]);
      setPlacingCatalogId(catalogId);
      setPlacingColor(catalog.defaultColor);
      setPlacingRotation(0);
      setPlacingFinish(null);
      setPlacingScale(1);
      setPlacingYaw(0);
    },
    [placingCatalogId]
  );

  const handleBuildRecolor = useCallback(
    (hex: string) => {
      if (placingCatalogId || movingUid) {
        sfx.playClick();
        setPlacingColor(hex);
        setPlacingFinish(null);
        return;
      }
      handleRecolorSelected(hex);
    },
    [placingCatalogId, movingUid, handleRecolorSelected]
  );

  const handleClearSuite = useCallback(() => {
    sfx.playRemove();
    pushHistory(items);
    setItems([]);
    setSurfaces((current) => {
      const ground = styleFloors(current, [])[0] ?? current;
      return { ...current, floors: [ground], floor: ground.floor, wall: ground.wall };
    });
    setActiveLevel(0);
    setSelectedUid(null);
    setPlacingCatalogId(null);
    setMovingUid(null);
  }, [items, pushHistory]);

  /**
   * Furnish the room from one of the five default templates. The template is
   * copied into this room's own items, so the next change is the player's and
   * the shared template is never modified.
   */
  const applyRoomTemplate = useCallback(
    (templateId: string) => {
      const template = roomTemplateById(templateId) ?? ROOM_TEMPLATES[0];
      if (!template) return;
      const state = roomTemplateState(template) as {
        items: PlacedItem[];
        surfaces: { floor: RoomSurfaceConfig['floor']; wall: RoomSurfaceConfig['wall'] };
        mood: LightingMood;
      } | null;
      if (!state) return;
      sfx.playPlace();
      pushHistory(items);
      setItems(state.items.map((entry: PlacedItem) => ({ ...entry, level: 0 })));
      setSurfaces({
        floor: state.surfaces.floor,
        wall: state.surfaces.wall,
        floors: [{ ...state.surfaces }],
      } as RoomSurfaceConfig);
      setMood(state.mood);
      // A template furnishes the room; it does not rename the player's home.
      setActiveLevel(0);
      clearBuildSelection();
      setPlacingCatalogId(null);
      setMovingUid(null);
    },
    [items, pushHistory, clearBuildSelection]
  );

  /**
   * Authorized reset-to-default. The build panel hides it for viewers, and the
   * server refuses the same reset for anyone without edit rights.
   */
  const handleResetToTemplate = useCallback(() => {
    const assigned = roomTemplateById(session.suite?.templateId ?? '');
    applyRoomTemplate((assigned ?? ROOM_TEMPLATES[0]).id);
  }, [applyRoomTemplate, session.suite?.templateId]);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      if (roomTemplateById(presetId)) {
        applyRoomTemplate(presetId);
        return;
      }
      const theme = CREATOR_THEME_PRESETS.find((entry) => entry.id === presetId);
      const preset = theme ? null : ROOM_PRESETS.find((entry) => entry.id === presetId);
      if (!theme && !preset) return;
      sfx.playPlace();
      pushHistory(items);
      if (theme) {
        // A theme is a starting point, never a lock: it lands as ordinary
        // editable items with their finishes already chosen.
        const stamp = Date.now().toString(36);
        setItems(
          theme.items.map((entry, index) => {
            const catalog = getCatalogItem(entry.catalogId);
            const finish = entry.finish ? finishRecord(entry.finish) : null;
            return {
              uid: `th_${stamp}_${index}`,
              catalogId: entry.catalogId,
              gx: entry.gx,
              gz: entry.gz,
              rot: entry.rot,
              wall: entry.wall,
              finish: entry.finish,
              active: entry.active,
              color: finish?.hex ?? catalog?.defaultColor ?? '#e6dfd3',
              level: 0,
            } as PlacedItem;
          })
        );
        setSurfaces({
          floor: theme.surfaces.floor,
          wall: theme.surfaces.wall,
          floors: [{ ...theme.surfaces }],
        } as RoomSurfaceConfig);
        setMood(theme.mood as LightingMood);
        setRoomName(theme.name);
      } else if (preset) {
        setItems(preset.items.map((item) => ({ ...item, level: 0 })));
        setSurfaces({ ...preset.surfaces, floors: [{ ...preset.surfaces }] });
        setMood(preset.mood);
        setRoomName(preset.name);
      }
      setActiveLevel(0);
      clearBuildSelection();
      setPlacingCatalogId(null);
    },
    [items, pushHistory, clearBuildSelection]
  );


  const canEditRoom = location === 'room' && (!activeWorld || activeWorld.canEdit);

  // Creator metadata for the details pane. The shared resolver owns every
  // field (category, variations, finishes, interaction, placement rules).
  const selectedDetailsMeta = useMemo(
    () => (selectedCatalog ? (creatorMetadataFor(selectedCatalog) as unknown as BuildAssetDetails) : null),
    [selectedCatalog]
  );
  const placingDetailsMeta = useMemo(
    () => (placingCatalogItem ? (creatorMetadataFor(placingCatalogItem) as unknown as BuildAssetDetails) : null),
    [placingCatalogItem]
  );

  // Presentation-only controller for the build overlay. Every entry maps to the
  // existing builder state/handler; no furniture rule is re-implemented here.
  const buildController: BuildController = {
    tab: editTab,
    setTab: setEditTab,
    categoryFilter,
    setCategoryFilter,
    level: activeLevel,
    levels: levelTotal,
    onSelectLevel: (level) => {
      setActiveLevel(Math.max(0, Math.min(levelTotal - 1, level)));
      setSelectedUid(null);
      setPlacingCatalogId(null);
      setMovingUid(null);
    },
    onAddLevel: addLevel,
    onRemoveLevel: removeLevel,
    itemCount: levelItems.length,
    historyLength: history.length,
    canUndo: history.length > 0,
    canRedo: redoStack.length > 0,
    canEdit: canEditRoom,
    collapsed: dockCollapsed,
    onToggleCollapsed: () => setDockCollapsed((value) => !value),
    placing: placingCatalogItem
      ? {
          id: placingCatalogItem.id,
          name: placingCatalogItem.name,
          colors: placingCatalogItem.colors,
          color: placingColor,
          isWall: placingCatalogItem.layer === 'wall',
          finish: placingFinish,
          finishes: placingDetailsMeta?.finishes ?? [],
          scale: placingScale,
        }
      : null,
    movingName: movingUid
      ? getCatalogItem(items.find((item) => item.uid === movingUid)?.catalogId ?? '')?.name ?? 'item'
      : null,
    selected:
      selectedItem && selectedCatalog
        ? {
            name: selectedCatalog.name,
            size: selectedCatalog.size,
            colors: selectedCatalog.colors,
            color: selectedItem.color,
            finish: selectedItem.finish ?? null,
            isWall: selectedCatalog.layer === 'wall',
            lamp: isLightFixture(selectedItem.catalogId)
              ? {
                  on: selectedItem.active !== false,
                  brightness: selectedItem.brightness ?? 1,
                  colorTemp: selectedItem.colorTemp ?? 'warm',
                }
              : undefined,
          }
        : null,
    onPickCatalog: handlePickCatalog,
    onCancelPlacement: () => {
      setPlacingCatalogId(null);
      setMovingUid(null);
    },
    onConfirmPlacement: handleConfirmPlacement,
    onRotate: rotateSelectedOrPlacing,
    onRecolor: handleBuildRecolor,
    onStartMove: handleStartMoveSelected,
    onDuplicate: handleDuplicateSelected,
    onDelete: handleDeleteSelected,
    onToggleLamp: () => {
      if (selectedItem) handleToggleInteractive(selectedItem.uid);
    },
    onLampBrightness: (brightness) => {
      if (selectedItem) handleFixtureChange(selectedItem.uid, { brightness });
    },
    onLampColor: (colorTemp) => {
      if (selectedItem) handleFixtureChange(selectedItem.uid, { colorTemp });
    },
    onUndo: handleUndo,
    onRedo: handleRedo,
    onClear: handleClearSuite,
    onDone: () => handleModeSwitch('walk'),
    surfaces,
    onFloorChange: (floor) => setLevelSurface({ floor }),
    onWallChange: (wall) => setLevelSurface({ wall }),
    presets: [
      ...ROOM_TEMPLATES.map((template) => ({
        id: template.id,
        name: template.name,
        description: template.blurb,
        count: template.items.length,
        active: session.suite?.templateId === template.id,
      })),
      ...CREATOR_THEME_PRESETS.map((theme) => ({
        id: theme.id,
        name: theme.name,
        description: theme.blurb,
        count: theme.items.length,
        active: roomName === theme.name,
      })),
      ...ROOM_PRESETS.map((preset) => ({
        id: preset.id,
        name: preset.name,
        count: preset.items.length,
        active: roomName === preset.name,
      })),
    ],
    onPreset: handleApplyPreset,
    onResetTemplate: handleResetToTemplate,
    templateName: roomTemplateById(session.suite?.templateId ?? '')?.name ?? null,

    snap,
    onToggleSnap: handleToggleSnap,
    selectedUids: selectionUidList,
    onSelectUid: handleSelectUid,
    onSelectAll: handleSelectAll,
    onClearSelection: handleClearSelection,
    onGroup: handleGroupSelection,
    onUngroup: handleUngroupSelection,
    onAlign: handleAlignSelection,
    onScale: handleScaleSelected,
    onSetFinish: handleSetFinish,
    onSetVariation: handleSetVariation,
    selectedDetails: selectedDetailsMeta,
    placingDetails: placingDetailsMeta,
    canGroup: selectionUidList.length >= 2 && selectionUidList.length <= 8,
    canUngroup: selectionItems.some((item) => Boolean(item.groupId)),
  };

  const anyModalOpen =
    avatarModalOpen ||
    cityMapOpen ||
    buildingMapOpen ||
    buildingDirectoryOpen ||
    hudCustomizerOpen ||
    doorTerminalOpen ||
    doorbellRequest !== null ||
    elevatorModalOpen ||
    liftPanelFloor !== null ||
    liftRide !== null ||
    doorPanelId !== null ||
    travelMode !== null ||
    session.taxiTrip?.state === 'waiting' ||
    Boolean(session.travel) ||
    elevatorTransition !== null ||
    sceneTransition !== null ||
    clothingStoreOpen ||
    furnitureShopOpen ||
    roomSettingsOpen ||
    authOpen ||
    studioWorldId !== null ||
    menuOpen ||
    conflictOpen;

  const liftCar = liftRide
    ? session.elevatorCars.find((car) => car.elevatorId === liftRide.elevatorId) ?? null
    : null;
  const liftMessage =
    session.elevatorResult && !session.elevatorResult.ok
      ? session.elevatorResult.message ?? 'The lift refused that request.'
      : null;
  const liftGuestHint =
    session.status === 'guest'
      ? 'Guests may ride to the Marketplace, the Lobby, Floor 2, the Roof and their own suite floor.'
      : null;

  // Door refusals come from the authority (locked, not the owner, offline) and
  // are surfaced once instead of silently doing nothing.
  useEffect(() => {
    if (!session.doorError) return;
    showHint(session.doorError.message);
    session.clearDoorError();
  }, [session.doorError, session.clearDoorError, showHint]);

  // Android back closes the top layer first, then minimizes the app. The
  // wrapper dispatches `loftlife:native-back`; Cordova WebViews use the
  // standard `backbutton` event. Browsers are left alone.
  useEffect(() => {
    if (!device.androidApp) return;
    const bridge = (window as unknown as {
      LoftLifeAndroid?: { minimizeApp?: () => void };
      LoftLifeAndroidApp?: { minimizeApp?: () => void };
    });
    const closeTopLayer = (): boolean => {
      if (conflictOpen) {
        setConflictOpen(false);
        return true;
      }
      if (authOpen) {
        setAuthOpen(false);
        return true;
      }
      if (menuOpen) {
        setMenuOpen(false);
        return true;
      }
      if (roomSettingsOpen) {
        setRoomSettingsOpen(false);
        return true;
      }
      if (avatarModalOpen) {
        setAvatarModalOpen(false);
        return true;
      }
      if (cityMapOpen) {
        setCityMapOpen(false);
        return true;
      }
      if (buildingDirectoryOpen) {
        setBuildingDirectoryOpen(false);
        return true;
      }
      if (buildingMapOpen) {
        setBuildingMapOpen(false);
        return true;
      }
      if (doorTerminalOpen) {
        setDoorTerminalOpen(false);
        return true;
      }
      if (elevatorModalOpen) {
        setElevatorModalOpen(false);
        return true;
      }
      if (liftPanelFloor !== null) {
        setLiftPanelFloor(null);
        return true;
      }
      return false;
    };
    const onBack = (event: Event) => {
      if (closeTopLayer()) {
        event.preventDefault();
        return;
      }
      const native = bridge.LoftLifeAndroid ?? bridge.LoftLifeAndroidApp;
      if (native?.minimizeApp) {
        event.preventDefault();
        native.minimizeApp();
      }
    };
    window.addEventListener('loftlife:native-back', onBack);
    document.addEventListener('backbutton', onBack);
    return () => {
      window.removeEventListener('loftlife:native-back', onBack);
      document.removeEventListener('backbutton', onBack);
    };
  }, [
    device.androidApp,
    conflictOpen,
    authOpen,
    menuOpen,
    roomSettingsOpen,
    avatarModalOpen,
    cityMapOpen,
    doorTerminalOpen,
    elevatorModalOpen,
  ]);

  // Desktop shortcuts. T drives whichever microphone mode is selected, R
  // cycles the voice range, C toggles the shared chat panel, Z toggles the
  // close/wide camera distance and F toggles Isometric follow. Shared
  // resolver: nothing fires while typing or in a dialog, and the furniture
  // builder keeps R for rotating.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (isTypingTarget(document.activeElement)) return;
      // M is handled before the dialog gate so it can close its own menu.
      if (bindingMatchesEvent(controls.bindings.menu, event)) {
        if (anyModalOpen && !menuOpen) return;
        event.preventDefault();
        sfx.playClick();
        setMenuOpen((open) => !open);
        return;
      }
      if (anyModalOpen) return;
      if (bindingMatchesEvent(controls.bindings.zoom, event)) {
        event.preventDefault();
        toggleCloseZoom();
      } else if (bindingMatchesEvent(controls.bindings.playToggle, event)) {
        if (!gameplayAllowed) return;
        event.preventDefault();
        handleTogglePlayView();
      } else if (bindingMatchesEvent(controls.bindings.follow, event)) {
        event.preventDefault();
        toggleFollowCharacter();
      } else if (bindingMatchesEvent(controls.bindings.voice, event)) {
        event.preventDefault();
        sfx.playClick();
        if (session.voice.range === 'off') {
          showHint(`Voice range is Off — press ${controls.bindings.voiceRange ? 'the range key' : 'the range key'} to pick Whisper, Talk or Shout`);
          return;
        }
        void session.pressMicrophone();
      } else if (mode !== 'edit' && bindingMatchesEvent(controls.bindings.voiceRange, event)) {
        event.preventDefault();
        cycleRange();
      } else if (bindingMatchesEvent(controls.bindings.chat, event)) {
        event.preventDefault();
        sfx.playClick();
        session.toggleChat();
      }
    };
    // Key-up is deliberately not gated by focus or dialogs, so a held talk key
    // can never stay latched after the composer steals focus.
    const onKeyUp = (event: KeyboardEvent) => {
      if (bindingMatchesEvent(controls.bindings.voice, event)) session.releaseMicrophone();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    anyModalOpen,
    menuOpen,
    gameplayAllowed,
    controls.bindings,
    cycleRange,
    handleTogglePlayView,
    toggleCloseZoom,
    toggleFollowCharacter,
    showHint,
    session.voice.range,
    session.pressMicrophone,
    session.releaseMicrophone,
    session.toggleChat,
  ]);

  // Never leave a held talk key latched when the game screen goes away. This
  // lives apart from the key listeners above: those re-bind whenever a handler
  // identity changes, and releasing the mic on every re-bind republished voice
  // state from a cleanup, which re-rendered and re-bound again.
  const releaseMicrophone = session.releaseMicrophone;
  useEffect(() => () => releaseMicrophone(), [releaseMicrophone]);

  // Switching camera mode or leaving the scene never carries a zoom across.
  // Follow Character is a player preference, so it survives both.
  useEffect(() => {
    setCloseZoom(false);
  }, [viewMode, location]);

  const cityPlace = presentCityLabel(cityStreet);
  const locationTitle = activeWorld
    ? activeWorld.name
    : location === 'world'
    ? cityPlace.title
    : location === 'airport'
    ? 'City Airport'
    : location === 'clothing_store'
    ? 'Threads'
    : location === 'lobby'
    ? 'LoftLife Meridian'
    : location === 'marketplace'
    ? 'Meridian Marketplace'
    : location === 'casino'
    ? 'Entertainment Floor 2'
    : location === 'food_court'
    ? 'Meridian Cafeteria'
    : location === 'restrooms'
    ? 'Public Restrooms'
    : location === 'offices'
    ? 'Casino Offices'
    : location === 'boutique'
    ? 'Meridian Boutique'
    : location === 'resort-wing'
    ? 'Resort Amenities'
    : location === 'entertainment-wing'
    ? 'Arcade & Theatre'
    : location === 'rooftop'
    ? 'The Roof'
    : location === 'hallway'
    ? `Floor ${hallwayFloor}`
    : location === 'resident_room' && activeResident
    ? `${activeResident.name}'s suite`
    : roomName || 'Your suite';

  const locationSub = activeWorld
    ? activeWorld.canEdit
      ? 'Building'
      : 'Visiting'
    : location === 'world'
    ? cityPlace.detail
    : location === 'airport'
    ? 'Terminal'
    : location === 'clothing_store'
    ? 'Clothing shop'
    : location === 'lobby'
    ? 'Lobby'
    : location === 'marketplace'
    ? 'Level LL · Shops, food hall & metro'
    : location === 'casino'
    ? 'Theatre · Nightclub · Casino · Cannabis Lounge'
    : location === 'food_court'
    ? 'Five restaurants'
    : location === 'restrooms'
    ? 'Lobby level'
    : location === 'offices'
    ? 'Back of house'
    : location === 'boutique'
    ? 'Gifts & clothing'
    : location === 'resort-wing'
    ? 'Level 1 · Fitness, spa & services'
    : location === 'entertainment-wing'
    ? 'Level 2 · Arcade, theatre & VIP'
    : location === 'rooftop'
    ? 'Roof (R) · Pool, bar & lounge'
    : location === 'hallway'
    ? `Suites ${roomRangeLabel(hallwayFloor)}${isHousekeepingFloor(hallwayFloor) ? ' · 711 housekeeping' : ''}`
    : location === 'resident_room' && activeResident
    ? `Floor ${activeResident.floor}`
    : `Floor ${playerSuiteFloor}`;

  // Only show players who are actually in this scene (and, for player worlds,
  // in the same world instance).
  const sceneRoom = useMemo(
    () =>
      location === 'resident_room'
        ? activeResident?.roomNumber ?? null
        : location === 'room'
          ? playerSuiteNumber ?? null
          : null,
    [activeResident?.roomNumber, location, playerSuiteNumber]
  );

  const remoteInThisScene = useMemo(() => {
    if (session.status !== 'online' && session.status !== 'guest') return [];
    if (activeWorld) {
      if (session.instance?.worldId !== activeWorld.id) return [];
    } else if (session.instance?.kind === 'world') {
      return [];
    }
    const self = { location, floor: presenceFloor, room: sceneRoom, shell: shellId };
    return session.remotePlayers.filter(
      (player) =>
        sameLocationBucket(self, player) ||
        // Riders on the bus are still in the city scene.
        (location === 'world' && player.location === 'transit')
    );
  }, [
    session.status,
    session.remotePlayers,
    session.instance,
    activeWorld,
    location,
    presenceFloor,
    sceneRoom,
    shellId,
  ]);

  // Deliberate character selection replaces permanent overhead nameplates.
  const [selectedRemoteConn, setSelectedRemoteConn] = useState<string | null>(null);
  const selectedRemotePlayer = useMemo(
    () => remoteInThisScene.find((player) => player.connId === selectedRemoteConn) ?? null,
    [remoteInThisScene, selectedRemoteConn]
  );
  useEffect(() => {
    if (selectedRemoteConn && !selectedRemotePlayer) setSelectedRemoteConn(null);
  }, [selectedRemoteConn, selectedRemotePlayer]);

  return (
    <div className="relative h-full w-full overflow-hidden">
      <RoomFade
        token={`${location}:${hallwayFloor}:${activeResident?.roomNumber ?? ''}:${activeWorld?.id ?? ''}`}
        title={locationTitle}
      />
      {/* Full-Screen 3D Canvas (lazy-loaded: the sign-in wall ships no Three.js) */}
      <Suspense
        fallback={
          <BootScreen progress={86} label="Loading the world" detail={locationTitle} />
        }
      >
      <RoomViewport
        location={location}
        shellId={shellId}
        shellSpawn={session.shellSpawn}
        onEnterShell={(targetShell, doorId) => {
          // A designed entrance: a real network-location transition through its
          // own door. The gateway validates access, capacity and the door, then
          // returns the landing point just inside it.
          session.enterShell(targetShell, doorId ?? null);
        }}
        designStudio={studioBridge}
        devCaptureSpawn={devCaptureCity ? devCaptureShot : null}
        devGraphicsQuality={devCaptureQuality}
        guestMode={session.status === 'guest'}
        hallwayFloor={hallwayFloor}
        playerSuiteNumber={playerSuiteNumber}
        playerSuiteFloor={playerSuiteFloor}
        unlockedRooms={unlockedRooms}
        mainDoorUnlocked={mainDoorUnlocked}
        roomDoorUnlocked={roomDoorUnlocked}
        activeResident={activeResident}
        viewMode={viewMode}
        mode={mode}
        isTouch={touchDevice}
        lowPowerGraphics={device.lowPowerGraphics}
        items={items}
        surfaces={surfaces}
        buildLevel={activeLevel}
        levelFloors={levelFloors}
        onLevelChange={(level) => setActiveLevel(Math.max(0, Math.min(MAX_LEVELS - 1, level)))}
        mood={mood}
        avatarConfig={avatarConfig}
        activeEmote={activeEmote}
        emoteTriggerId={emoteTriggerId}
        selectedUid={selectedUid}
        selectedUids={selectionUidList}
        placingCatalogId={placingCatalogId}
        placingRotation={placingRotation}
        placingColor={placingColor}
        placingFinish={placingFinish}
        placingScale={placingScale}
        placingYaw={placingYaw}
        snap={snap}
        placementApiRef={placementApiRef}
        movingUid={movingUid}
        closeZoom={closeZoom}
        followCharacter={followCharacter}
        modalOpen={anyModalOpen || session.chatOpen}
        remotePlayers={remoteInThisScene}
        selectedRemoteConnId={selectedRemoteConn}
        onSelectRemotePlayer={setSelectedRemoteConn}
        playerPoseRef={playerPoseRef}
        transitLines={session.transitLines}
        transitVehicles={session.transitVehicles}
        ridingVehicle={ridingVehiclePose}
        ridingLabel={ridingLabel ?? null}
        onBoardTransit={handleBoardTransit}
        onExitTransit={handleExitTransit}
        onChangeLocation={handleChangeLocation}
        onUseStairs={handleUseStairs}
        cityAccessAllowed={session.worldAccess.allowed}
        cityUnderDevelopmentMessage={session.worldAccess.message}
        onSelectItem={setSelectedUid}
        onSelectUid={handleSelectUid}
        onPlaceItem={handlePlaceItem}
        onFinishMove={handleFinishMove}
        onToggleInteractive={handleToggleInteractive}
        onSetMediaUrl={handleSetMediaUrl}
        onEmoteChange={setActiveEmote}
        onWalkHint={showHint}
        onNpcChat={showNpcChat}
        onPointerLockChange={setPointerLocked}
        onProximityPrompt={setProximityPrompt}
        onCityStreetChange={setCityStreet}
        onOpenDoorTerminal={() => setDoorTerminalOpen(true)}
        onOpenAirportDeparture={() => void openTravel('air')}
        onOpenRailStation={() => void openTravel('rail')}
        transitHubs={session.transitHubs}
        onHailTaxi={handleHailTaxi}
        onOpenClothingStore={() => setClothingStoreOpen(true)}
        onOpenFurnitureShop={() => setFurnitureShopOpen(true)}
        onOpenBank={(atmId) => { setBankAtm(atmId); setBankOpen(true); }}
        travelRequest={travelRequest}
        onEnterGuestRoom={handleEnterGuestRoom}
        onOpenCloset={() => { setAvatarStudioMode('closet'); setAvatarModalOpen(true); }}
        onOpenBathroomMirror={() => { setAvatarStudioMode('mirror'); setAvatarModalOpen(true); }}
        onOpenSalon={() => { setAvatarStudioMode('salon'); setAvatarModalOpen(true); }}
        onOpenElevator={() => {
          if (!gameplayAllowed) {
            showHint(MOBILE_GAMEPLAY_MESSAGE);
            return;
          }
          session.clearElevatorResult();
          setLiftPanelFloor(liftLevel);
        }}
        onCheckOut={() => setCheckOutOpen(true)}
        onUnlockRoomDoor={handleUnlockRoomDoor}
        onUnlockHallwayDoor={handleUnlockHallwayDoor}
        onEnterSuiteFromHallway={handleEnterSuiteFromHallway}
        onRingDoorbell={handleRingDoorbell}
        doorStates={effectiveDoorStates}
        onDoorAction={handleDoorAction}
        onOpenDoorPanel={(id, position) => { setDoorPanelId(id); setDoorPanelPosition(position ?? null); }}
        graphicsQuality={graphicsProfile.tier}
        graphicsProfile={graphicsProfile}
        mediaWorldId={activeWorld?.id ?? null}
        mediaDevices={session.mediaDevices}
        personalVolume={personalVolume}
        personalMuted={personalMuted}
        playbackUnmuted={playbackUnmuted}
        onOpenMedia={setMediaTarget}
        onMediaSync={session.syncMedia}
        onPlaybackUnmute={() => setPlaybackUnmuted(true)}
      />
      </Suspense>

      <MediaPanel
        target={mediaTarget}
        device={mediaTarget ? session.mediaDevices[mediaTarget.deviceId] ?? null : null}
        error={session.mediaError}
        personalVolume={personalVolume}
        personalMuted={personalMuted}
        onPersonalVolume={setPersonalVolume}
        onPersonalMuted={setPersonalMuted}
        onUnmutePlayback={() => setPlaybackUnmuted(true)}
        onClose={() => {
          setMediaTarget(null);
          session.clearMediaError();
        }}
        onCommand={session.sendMedia}
      />

      {/* Functional aiming reticle when pointer-locked in Third-Person */}
      {viewMode === 'play' && pointerLocked && (
        <div className="fixed inset-0 pointer-events-none z-20 flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-[var(--ll-lamp)] shadow-sm ring-2 ring-black/60" />
        </div>
      )}

      {/* Unified gameplay interface: minimal top HUD, thumb controls,
          contextual actions and build tools. */}
      {shellId && gameplayAllowed && shellById(shellId)?.category !== 'circulation' ? (
        <button
          type="button"
          onClick={handleExitShell}
          className="fixed left-1/2 top-[max(10px,env(safe-area-inset-top))] z-[60] -translate-x-1/2 rounded-full border border-white/25 bg-black/70 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-white backdrop-blur ll-focus"
        >
          Leave {shellById(shellId)?.name ?? 'this room'} · Esc
        </button>
      ) : null}

      <GameInterface
        device={device}
        viewMode={viewMode}
        portrait={isPortrait}
        menuOpen={menuOpen}
        chatOpen={session.chatOpen}
        editing={mode === 'edit'}
        riding={Boolean(session.riding)}
        nearbyLabel={proximityPrompt}
        locationTitle={locationTitle}
        locationSub={locationSub}
        locationCount={
          shellId && session.shellState?.shell === shellId
            ? session.shellState.count
            : new Set(remoteInThisScene.map((player) => player.userId)).size + 1
        }
        locationCapacity={
          shellId && session.shellState?.shell === shellId
            ? session.shellState.capacity
            : location === 'room' || location === 'resident_room'
              ? 15
              : (session.instance?.capacity ?? 64)
        }
        connection={session.connection}
        online={session.status === 'online' || session.status === 'guest'}
        syncState={session.syncState}
        syncError={session.syncError}
        conflict={Boolean(conflict)}
        partyInvite={session.partyInvites.length > 0}
        voice={session.voice}
        vitals={vitals}
        vehicle={vehicleHudState}
        hud={hud.layout}
        hudEditing={hudCustomizerOpen && hudArrange}
        onHudElementOffset={(id: HudElementId, offset) => hud.setElement(id, { offset })}
        previewInset={hudCustomizerOpen && device.desktop ? 364 : 0}
        floorLabel={locationSub}
        indoor={location !== 'world' && location !== 'airport'}
        onOpenBuildingMap={() => setBuildingMapOpen(true)}
        layout={controls.touch}
        camera={{
          viewMode,
          closeZoom,
          followCharacter,
          canChangeView: gameplayAllowed,
          onSetView: handleSetView,
          onToggleZoom: toggleCloseZoom,
          onToggleFollow: toggleFollowCharacter,
        }}
        emote={{ active: activeEmote, onEmote: triggerEmote }}
        build={mode === 'edit' ? buildController : null}
        hint={walkHint}
        npcChat={npcChat}
        onDismissNpc={() => setNpcChat(null)}
        onOpenMenu={openGameMenu}
        onOpenChat={handleToggleChat}
        onOpenPeople={() => openSocial('people')}
        onRetrySync={retryOnlineSave}
        onCycleRange={cycleRange}
        onRangeChange={session.setVoiceRange}
        onMicPress={() => {
          void session.pressMicrophone();
        }}
        onMicRelease={session.releaseMicrophone}
        onMicModeChange={session.setMicMode}
        onToggleVoiceMute={session.setVoiceMuted}
        onOpenVoiceSettings={() => {
          sfx.playClick();
          setRoomSettingsOpen(true);
        }}
        onInteract={() => {
          touchInput.interact = true;
        }}
        onJump={() => {
          touchInput.jump = true;
        }}
        fullscreen={fullscreen}
        onToggleFullscreen={toggleFullscreen}
        currentStreet={cityStreet}
        locationLabel={locationTitle}
        playerPoseRef={playerPoseRef}
        onOpenCityMap={() => {
          if (buildingScene) setBuildingMapOpen(true);
          else setCityMapOpen(true);
        }}
        buildingScene={buildingScene}
        buildingRoute={mapRoute}
        buildingTarget={mapTarget}
        remotePlayers={session.remotePlayers}
        suiteNumber={playerSuiteNumber}
      />

      {/* Live room occupancy: the server's own count for the shell you are in. */}
      {session.shellState && !designStudioOpen && (
        <div className="pointer-events-none fixed left-1/2 top-16 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-slate-950/70 px-3 py-1 text-[11px] text-slate-200 shadow-lg backdrop-blur">
          {session.shellState.name} · {session.shellState.count}/{session.shellState.capacity} here
        </div>
      )}

      {/* Authorized users open the studio for the room they are standing in. */}
      {canOpenDesignStudio && !designStudioOpen && (
        <button
          type="button"
          onClick={openStudio}
          className="fixed right-4 top-24 z-30 flex items-center gap-1.5 rounded-lg border border-cyan-300/40 bg-slate-950/85 px-3 py-2 text-[11px] font-semibold text-cyan-100 shadow-lg backdrop-blur hover:bg-cyan-400/20"
          title="Open the Meridian Design Studio (staff)"
        >
          <PencilRuler className="h-3.5 w-3.5" /> Meridian Studio
        </button>
      )}

      <MeridianDesignEditor
        open={designStudioOpen}
        currentShellId={shellId}
        shellId={studioShellId}
        draft={studioDraft}
        selectedUid={studioSelectedUid}
        canManageAssets={canManageStudioAssets}
        studioRoleLabel={studioRoleLabel}
        onSelectShell={selectStudioShell}
        onDraftChange={applyStudioDraft}
        onSelectUid={setStudioSelectedUid}
        onClose={closeStudio}
      />

      {/* One consistent game menu: map, world, inventory, character, social,
          emotes, settings, controls and leaving the session. */}
      <GameMenu
        open={menuOpen}
        canChangeView={gameplayAllowed}
        onClose={() => setMenuOpen(false)}
        location={location}
        world={activeWorld}
        suite={session.suite}
        roomName={roomName}
        floor={location === 'hallway' ? hallwayFloor : playerSuiteFloor}
        items={items}
        avatar={avatarConfig}
        playerPoseRef={playerPoseRef}
        instance={
          session.instance
            ? {
                id: session.instance.id,
                kind: session.instance.kind,
                worldId: (session.instance as { worldId?: string | null }).worldId ?? null,
                count: session.instance.count,
                capacity: session.instance.capacity,
              }
            : null
        }
        players={remoteInThisScene.map((player) => ({
          handle: player.handle,
          displayName: '',
        }))}
        mode={mode}
        canEditRoom={canEditRoom}
        viewMode={viewMode}
        closeZoom={closeZoom}
        followCharacter={followCharacter}
        touch={controls.touch}
        syncing={controls.syncing}
        syncError={controls.syncError}
        conflict={Boolean(conflict)}
        deviceLabel={device.label}
        installed={device.installed}
        online={session.status === 'online'}
        guest={session.status === 'guest'}
        activeEmote={activeEmote}
        fullscreen={fullscreen}
        debug={hudDebug}
        onSetTouch={controls.setTouch}
        onResetTouch={controls.resetTouch}
        hudPreset={hud.layout.preset}
        onHudPreset={hud.setPreset}
        onOpenHudCustomizer={() => setHudCustomizerOpen(true)}
        onResetHudLayout={hud.reset}
        onSetView={handleSetView}
        onToggleZoom={toggleCloseZoom}
        onToggleFollow={toggleFollowCharacter}
        onLeaveWorld={handleLeaveWorldConfirmed}
        onCheckOut={() => { setMenuOpen(false); setCheckOutOpen(true); }}
        onEditRoom={() => handleModeSwitch('edit')}
        onOpenCityMap={() => {
          if (buildingScene) setBuildingMapOpen(true);
          else setCityMapOpen(true);
        }}
        onOpenBuildingMap={() => setBuildingMapOpen(true)}
        onOpenRoomSettings={() => setRoomSettingsOpen(true)}
        onOpenAvatar={() => { setAvatarStudioMode('studio'); setAvatarModalOpen(true); }}
        onOpenCloset={() => { setAvatarStudioMode('closet'); setAvatarModalOpen(true); }}
        onOpenShop={() => setShopOpen(true)}
        onOpenBank={() => { setBankAtm(undefined); setBankOpen(true); }}
        onOpenWallet={() => setWalletOpen(true)}
        onOpenInventory={() => setInventoryOpen(true)}
        onOpenWorlds={() => setWorldsOpen(true)}
        onOpenAuth={() => setAuthOpen(true)}
        mood={mood}
        onSetMood={setMood}
        bindings={controls.bindings}
        userHandle={session.profile?.handle ?? session.user?.handle ?? avatarConfig.name}
        onSetBinding={controls.setBinding}
        onResetBinding={controls.resetOne}
        onResetAllBindings={controls.resetAll}
        onWorldUpdated={handleWorldUpdated}
        onOpenAdmin={() => setAdminOpen(true)}
        onOpenSocial={openSocial}
        onEmote={triggerEmote}
        onExitPlatform={
          onExitPlatform
            ? () => {
                if (activeWorld) {
                  void handleLeaveWorldConfirmed().then(() => onExitPlatform());
                } else {
                  onExitPlatform();
                }
              }
            : undefined
        }
        onRequestFullscreen={toggleFullscreen}
        onRetrySync={retryOnlineSave}
      />
      <HudCustomizer
        open={hudCustomizerOpen}
        layout={hud.layout}
        syncing={hud.syncing}
        syncError={hud.syncError}
        online={session.status === 'online'}
        arrange={hudArrange}
        onArrange={setHudArrange}
        onClose={() => {
          setHudArrange(false);
          setHudCustomizerOpen(false);
          hud.saveNow();
        }}
        onPreset={hud.setPreset}
        onElement={hud.setElement}
        onGlobals={hud.setGlobals}
        onReset={hud.reset}
        onSave={hud.saveNow}
      />
      {adminOpen && <AdminDashboard onClose={() => setAdminOpen(false)} />}

      {/* Clicking a character opens this card instead of a permanent nameplate. */}
      {selectedRemotePlayer && (
        <PlayerCard player={selectedRemotePlayer} onClose={() => setSelectedRemoteConn(null)} />
      )}


      {/* Social sheet: chat, people, friends, party, shop and worlds. */}
      <SocialPanel
        open={session.chatOpen && !menuOpen}
        onClose={() => session.setChatOpen(false)}
        onEnterWorld={handleEnterWorld}
        gameplayAllowed={gameplayAllowed}
        intent={socialIntent}
      />

      <ShopModal
        open={shopOpen}
        onClose={() => setShopOpen(false)}
        readOnly={session.status === 'guest'}
      />
      <BankModal
        open={bankOpen && session.status !== 'guest'}
        onClose={() => setBankOpen(false)}
        atmId={bankAtm}
      />
      <WalletModal
        open={walletOpen && session.status !== 'guest'}
        onClose={() => setWalletOpen(false)}
        onOpenBank={() => { setWalletOpen(false); setBankAtm(undefined); setBankOpen(true); }}
      />
      <InventoryModal
        open={inventoryOpen}
        onClose={() => setInventoryOpen(false)}
        onOpenCloset={() => {
          setInventoryOpen(false);
          setAvatarStudioMode('closet');
          setAvatarModalOpen(true);
        }}
      />
      <WorldsModal
        open={worldsOpen && session.status !== 'guest'}
        onClose={() => setWorldsOpen(false)}
        onEnter={(worldId) => {
          setWorldsOpen(false);
          void handleEnterWorld(worldId);
        }}
        onOpenStudio={(worldId) => {
          setWorldsOpen(false);
          setStudioWorldId(worldId);
        }}
        gameplayAllowed={gameplayAllowed}
      />

      {studioWorldId && (
        <WorldStudio
          worldId={studioWorldId}
          onClose={() => setStudioWorldId(null)}
          onWorldChanged={() => {
            if (activeWorld?.id === studioWorldId) {
              void api.world(studioWorldId).then(handleWorldUpdated).catch(() => undefined);
            }
          }}
        />
      )}

      {/* Unsupported runtimes see the dashboard + loft manager only. */}
      {!gameplayAllowed && <PlatformNotice platformLabel={device.label} />}

      {/* Device vs account suite: nothing moves until the player chooses */}
      {conflict && (
        <SyncConflictModal
          open={conflictOpen}
          device={{
            roomName: conflict.device.roomName,
            itemCount: conflict.device.items.length,
            avatarName: conflict.device.avatar.name,
            moodLabel: conflict.device.mood,
          }}
          account={{
            roomName: conflict.account.roomName,
            itemCount: conflict.account.items.length,
            avatarName: conflict.account.avatar.name,
            moodLabel: conflict.account.mood,
          }}
          onKeepDevice={keepDeviceSuite}
          onUseAccount={useAccountSuite}
          onDecideLater={() => setConflictOpen(false)}
        />
      )}

      {/* Sign in / create the account that turns the local character online */}
      {authOpen && <AuthGate onClose={() => setAuthOpen(false)} />}
      {session.mustChangePassword && <FirstLoginPassword />}

      {/* Room Settings: Walk / Edit live in its Controls section */}
      <RoomSettingsModal
        open={roomSettingsOpen}
        roomName={roomName}
        itemCount={items.length}
        mode={mode}
        canEdit={canEditRoom}
        touchDevice={touchDevice}
        gameplayAllowed={gameplayAllowed}
        platformLabel={device.label}
        voice={session.voice}
        onEnableVoice={session.enableVoice}
        onDisableVoice={session.disableVoice}
        onCycleVoiceRange={cycleRange}
        onVoiceRangeChange={session.setVoiceRange}
        onMicModeChange={session.setMicMode}
        onVoiceSensitivityChange={session.setVoiceSensitivity}
        onVoiceInputDeviceChange={session.setVoiceInputDevice}
        getVoiceLevel={session.getVoiceLevel}
        onVoicePermissionHint={showHint}
        onEnterEdit={() => {
          setRoomSettingsOpen(false);
          handleModeSwitch('edit');
        }}
        onExitEdit={() => {
          setRoomSettingsOpen(false);
          handleModeSwitch('walk');
        }}
        onClose={() => setRoomSettingsOpen(false)}
      />

      {/* Avatar Character Studio Modal */}
      <AvatarModal
        open={avatarModalOpen}
        mode={avatarStudioMode}
        config={avatarConfig}
        wallet={session.wallet}
        ownedClothing={session.inventory
          .filter((entry) => entry.kind === 'clothing')
          .map((entry) => entry.catalogId)}
        outfits={session.status === 'online' ? session.outfits : localOutfits}
        onApply={(next) => setAvatarConfig(next)}
        onMakeover={async (next) => {
          const result = await session.makeover(next);
          setAvatarConfig(result.profile.avatar);
          showHint(
            result.charged > 0
              ? `Character Makeover complete · 元 ${result.charged} spent`
              : 'Character appearance is already up to date'
          );
        }}
        onSaveOutfit={async (name, avatar) => {
          // Includes an authored character's wardrobe, so wearing the outfit
          // actually redresses a creator character too.
          const config = outfitFromAvatar(avatar) as OutfitConfig;
          if (session.status === 'online') {
            await session.saveOutfit(name, config);
            return;
          }
          const saved: SavedOutfit = {
            id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            name,
            config,
            createdAt: Date.now(),
          };
          setLocalOutfits((current) => {
            const next = [saved, ...current];
            try { localStorage.setItem('loftlife_outfits_local_v2', JSON.stringify(next)); } catch { /* device storage is optional */ }
            return next;
          });
        }}
        onRenameOutfit={async (id, name) => {
          if (session.status === 'online') {
            await session.renameOutfit(id, name);
            return;
          }
          setLocalOutfits((current) => {
            const next = current.map((outfit) => (outfit.id === id ? { ...outfit, name } : outfit));
            try { localStorage.setItem('loftlife_outfits_local_v2', JSON.stringify(next)); } catch { /* device storage is optional */ }
            return next;
          });
        }}
        onDeleteOutfit={async (id) => {
          if (session.status === 'online') {
            await session.deleteOutfit(id);
            return;
          }
          setLocalOutfits((current) => {
            const next = current.filter((outfit) => outfit.id !== id);
            try { localStorage.setItem('loftlife_outfits_local_v2', JSON.stringify(next)); } catch { /* device storage is optional */ }
            return next;
          });
        }}
        onClose={() => setAvatarModalOpen(false)}
      />

      {/* A-Z Diagonal x 1st-30th Horizontal City Grid Map */}
      <CityMapModal
        open={cityMapOpen}
        currentStreet={cityStreet}
        location={location}
        playerPoseRef={playerPoseRef}
        onTravel={(target) => {
          setTravelRequest({ ...target, at: Date.now() });
          setCityMapOpen(false);
        }}
        cityAccess={{
          allowed: session.worldAccess.allowed,
          badge: session.worldAccess.badge,
          title: session.worldAccess.title,
          message: session.worldAccess.message,
        }}
        onEnterCity={() => {
          setCityMapOpen(false);
          if (session.worldAccess.allowed) handleChangeLocation('world');
        }}
        onGoHotel={() => {
          setCityMapOpen(false);
          handleChangeLocation('lobby');
        }}
        onClose={() => setCityMapOpen(false)}
      />

      {/* Interactive building map: floors, search, live position and routes. */}
      {buildingScene && (
        <BuildingMapModal
          open={buildingMapOpen}
          scene={buildingScene}
          currentLevel={currentMapLevel}
          currentLocation={location}
          playerPoseRef={playerPoseRef}
          suiteNumber={playerSuiteNumber}
          permissions={mapPermissions}
          remotePlayers={session.remotePlayers}
          target={mapTarget}
          route={mapRoute}
          shareDestination={shareDestination}
          onToggleShareDestination={() => setShareDestination((value) => !value)}
          onNavigate={(next) => {
            setMapTarget(next);
            showHint(`Route set: ${next.name}`);
          }}
          onCancelNavigation={() => {
            setMapTarget(null);
            setShareDestination(false);
            showHint('Route cancelled');
          }}
          onTravelToLevel={(level) => {
            setBuildingMapOpen(false);
            handleArriveFloor(level === 1 ? 'L' : level);
          }}
          onOpenDirectory={() => {
            setBuildingMapOpen(false);
            setBuildingDirectoryOpen(true);
          }}
          onClose={() => setBuildingMapOpen(false)}
        />
      )}

      {/* Architectural plan reference: white drawings and suite plans. */}
      <BuildingDirectoryModal
        open={buildingDirectoryOpen}
        currentLevel={currentMapLevel}
        currentLocation={location}
        suiteNumber={playerSuiteNumber}
        onClose={() => setBuildingDirectoryOpen(false)}
        onTravelToLevel={(level) => {
          setBuildingDirectoryOpen(false);
          handleArriveFloor(level === 1 ? 'L' : level);
        }}
        onTravelToRoom={(roomNumber) => {
          if (roomNumber !== playerSuiteNumber) return;
          setBuildingDirectoryOpen(false);
          handleChangeLocation('room');
        }}
      />


      {/* Hotel Main Door Keycard & Up/Down Active Resident Ring Terminal */}
      {doorbellOutgoing && (
        <div className="fixed bottom-28 left-1/2 -translate-x-1/2 z-40 pointer-events-auto rounded-xl bg-[var(--ll-panel)]/95 border border-[var(--ll-lamp)]/45 px-4 py-2.5 flex items-center gap-3 text-xs text-slate-100 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-[var(--ll-lamp)] animate-pulse" />
          <span>Ringing Suite {doorbellOutgoing.roomNumber}… waiting for the owner</span>
          <button
            type="button"
            onClick={() => {
              if (doorbellOutgoing.requestId) session.cancelDoorbell(doorbellOutgoing.requestId);
              setDoorbellOutgoing(null);
              showHint('Doorbell cancelled.');
            }}
            className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 font-semibold"
          >
            Cancel
          </button>
        </div>
      )}

      <HotelDoorbellModal request={doorbellRequest} onAnswer={handleAnswerDoorbell} />

      <DoorActionsModal
        position={doorPanelPosition}
        door={doorPanelId ? effectiveDoorStates[doorPanelId] ?? null : null}
        userId={
          session.user?.id ??
          (playerSuiteNumber
            ? effectiveDoorStates[`suite-entry:${playerSuiteNumber}`]?.ownerId ?? null
            : null)
        }
        role={session.status === 'guest' ? 'guest' : 'player'}
        onRingDoorbell={handleRingDoorbell}
        onAction={(doorId, action) => {
          const record = effectiveDoorStates[doorId] ?? null;
          handleDoorAction(doorId, action);
          setDoorPanelId(null);
          setDoorPanelPosition(null);
          // Exit/enter are real transitions, not merely a door toggle. They run
          // only when the shared permission rules allow this actor to pass, so
          // a rejected action can never move the player through a locked door.
          if (!record || !canPassDoor(record, doorActor)) return;
          if (action === 'exit') {
            setHallwayFloor(playerSuiteFloor);
            handleChangeLocation('hallway');
          } else if (action === 'enter' && location === 'hallway' && doorId.startsWith('suite-entry:')) {
            handleEnterSuiteFromHallway(doorId.slice('suite-entry:'.length));
          }
        }}
        onClose={() => { setDoorPanelId(null); setDoorPanelPosition(null); }}
      />

      <HotelDoorTerminalModal
        open={doorTerminalOpen}
        playerName={avatarConfig.name}
        playerSuiteNumber={playerSuiteNumber}
        playerSuiteFloor={playerSuiteFloor}
        mainDoorUnlocked={mainDoorUnlocked}
        onUnlockWithKeycard={handleUnlockMainWithKeycard}
        onClose={() => setDoorTerminalOpen(false)}
      />

      <TravelModal
        open={travelMode !== null}
        mode={travelMode ?? 'air'}
        destinations={travelDestinations}
        loading={travelLoading}
        error={travelError}
        guest={session.status === 'guest'}
        onStart={handleStartJourney}
        onClose={() => setTravelMode(null)}
      />

      <TaxiDestinationModal
        open={session.taxiTrip?.state === 'waiting'}
        destinations={session.taxiTrip?.destinations ?? []}
        onChoose={session.chooseTaxiDestination}
        onCancelRide={handleExitTransit}
      />
      <ShopModal open={clothingStoreOpen} onClose={() => setClothingStoreOpen(false)} initialTab="clothing" readOnly={session.status === 'guest'} />
      <ShopModal open={furnitureShopOpen} onClose={() => setFurnitureShopOpen(false)} initialTab="furniture" readOnly={session.status === 'guest'} />

      {/* Reception and pause-menu check-out */}
      <CheckOutDialog
        open={checkOutOpen}
        guest={session.status === 'guest'}
        onClose={() => setCheckOutOpen(false)}
        onConfirm={handleCheckOutConfirmed}
      />

      {/* Lift landing: call a shared car, then walk in when its doors open. */}
      <LiftLandingPanel
        open={liftPanelFloor !== null}
        floor={liftPanelFloor ?? liftLevel}
        cars={session.elevatorCars}
        onCall={(bankId, direction) => {
          session.sendElevator({ action: 'call', bankId, floor: liftPanelFloor ?? liftLevel, direction });
        }}
        onEnter={(elevatorId) => {
          session.sendElevator({ action: 'enter', elevatorId });
        }}
        onClose={() => setLiftPanelFloor(null)}
        message={liftMessage}
      />

      {liftCar && liftRide && (
        <LiftCabView
          car={liftCar}
          playerName={avatarConfig.name}
          onPress={(floor) => {
            if (!liftFloorAllowed(floor)) {
              showHint(liftGuestHint ?? 'That floor is not open to you.');
              return;
            }
            session.sendElevator({ action: 'press', elevatorId: liftRide.elevatorId, floor });
          }}
          onDoor={(door) => {
            session.sendElevator({ action: 'door', elevatorId: liftRide.elevatorId, door });
          }}
          onExit={() => {
            session.sendElevator({ action: 'exit', elevatorId: liftRide.elevatorId });
          }}
          canUseFloor={liftFloorAllowed}
          restrictionMessage={liftGuestHint}
          message={liftMessage}
        />
      )}

      {activeJourney && (
        <TravelTransition
          open
          mode={activeJourney.mode}
          label={activeJourney.destination.label}
          detail={
            activeJourney.mode === 'rail'
              ? 'Platform 1 · Intercity departure'
              : 'Gate boarding · Cabin secured'
          }
          phase={activeJourney.phase}
          startedAt={activeJourney.startedAt}
          arriveAt={activeJourney.arriveAt}
          onCancel={activeJourney.phase === 'boarding' ? session.cancelJourney : undefined}
        />
      )}

      {elevatorTransition && (
        <TravelTransition
          open
          mode="elevator"
          label={elevatorTransition.label}
          detail={elevatorTransition.detail}
          phase="enroute"
          startedAt={elevatorTransition.startedAt}
          arriveAt={elevatorTransition.arriveAt}
        />
      )}

      {sceneTransition && (
        <TravelTransition
          open
          mode={sceneTransition.mode}
          label={sceneTransition.label}
          detail={sceneTransition.detail}
          phase="arrived"
          startedAt={sceneTransition.startedAt}
          arriveAt={sceneTransition.arriveAt}
        />
      )}
    </div>
  );
}
