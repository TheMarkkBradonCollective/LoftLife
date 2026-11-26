import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AvatarModal } from './components/AvatarModal';
import { CityMapModal } from './components/CityMapModal';
import { ElevatorPanelModal } from './components/ElevatorPanelModal';
import { HotelDoorTerminalModal } from './components/HotelDoorTerminalModal';
import type { CameraPresetRequest } from './components/RoomViewport';
import { SocialHud } from './components/SocialHud';
import { TouchControls } from './components/TouchControls';
import { GameHud } from './ui/GameHud';
import { usePresentation } from './ui/presentation';
import { isTouchDevice } from './game/touchInput';

// Three.js is only needed once the world renders; lazy-loading keeps the
// sign-in wall light.
const RoomViewport = lazy(() =>
  import('./components/RoomViewport').then((module) => ({ default: module.RoomViewport }))
);
import { api } from './net/api';
import { useSession } from './session';
import { sfx } from './game/audio';
import {
  DEFAULT_AVATAR,
  FLOOR_STYLES,
  FURNITURE_CATALOG,
  getCatalogItem,
  GRID_SIZE,
  HOTEL_RESIDENTS,
  PLAYER_SUITE_FLOOR,
  PLAYER_SUITE_NUMBER,
  ROOM_PRESETS,
  WALL_STYLES,
} from './game/catalog';
import { getEffectiveSize, isValidPlacement, SNAP_STEP, snapGrid } from './game/gridMath';
import type {
  ActiveResident,
  AvatarConfig,
  EmoteType,
  FloorStyleId,
  FurnitureCatalogItem,
  FurnitureCategory,
  GameMode,
  LightingMood,
  PlacedItem,
  RoomSurfaceConfig,
  ViewMode,
  WallStyleId,
  WorldLocation,
} from './game/types';

const STORAGE_KEY = 'loftlife_room_state_v1';
const LEGACY_STORAGE_KEY = 'loftline_room_state_v1';

interface SavedState {
  items: PlacedItem[];
  surfaces: RoomSurfaceConfig;
  mood: LightingMood;
  avatar: AvatarConfig;
  roomName: string;
}

function loadSavedState(): SavedState {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) ?? localStorage.getItem(LEGACY_STORAGE_KEY);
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

export default function App() {
  const session = useSession();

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
    return loadSavedState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [location, setLocation] = useState<WorldLocation>('room');
  const [hallwayFloor, setHallwayFloor] = useState<number>(PLAYER_SUITE_FLOOR);
  const [unlockedRooms, setUnlockedRooms] = useState<string[]>([]);
  const [mainDoorUnlocked, setMainDoorUnlocked] = useState<boolean>(false);
  const [roomDoorUnlocked, setRoomDoorUnlocked] = useState<boolean>(false);
  const [activeResident, setActiveResident] = useState<ActiveResident | null>(null);
  const [targetVisitResident, setTargetVisitResident] = useState<ActiveResident | null>(null);
  const [doorTerminalOpen, setDoorTerminalOpen] = useState(false);
  const [elevatorModalOpen, setElevatorModalOpen] = useState(false);

  const touchDevice = useMemo(() => isTouchDevice(), []);
  // Presentation is a sibling of the 3D viewport: rotating or resizing never
  // remounts the world, so avatar position and camera survive.
  const presentation = usePresentation();
  const [socialOpen, setSocialOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>(() => (isTouchDevice() ? 'play' : 'isometric'));
  const [mode, setMode] = useState<GameMode>('walk');
  const [items, setItems] = useState<PlacedItem[]>(initial.items);
  const [history, setHistory] = useState<PlacedItem[][]>([]);
  const [surfaces, setSurfaces] = useState<RoomSurfaceConfig>(initial.surfaces);
  const [mood, setMood] = useState<LightingMood>(initial.mood);
  const [roomName, setRoomName] = useState<string>(initial.roomName);
  const [avatarConfig, setAvatarConfig] = useState<AvatarConfig>(initial.avatar);
  const [activeWorld, setActiveWorld] = useState<{
    id: string;
    name: string;
    canEdit: boolean;
  } | null>(null);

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
  const [placingCatalogId, setPlacingCatalogId] = useState<string | null>(null);
  const [placingRotation, setPlacingRotation] = useState<0 | 1 | 2 | 3>(0);
  const [placingColor, setPlacingColor] = useState<string>('#e6dfd3');
  const [movingUid, setMovingUid] = useState<string | null>(null);

  // UI Chrome state
  const [dockCollapsed, setDockCollapsed] = useState(() => isTouchDevice());
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);
  const [cityMapOpen, setCityMapOpen] = useState(false);
  const [cityStreet, setCityStreet] = useState('M St & 15th St');
  const [muted, setMuted] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetRequest | null>(null);
  const [cameraToggle, setCameraToggle] = useState<'overview' | 'closeup'>('overview');
  const playerPoseRef = useRef({ x: 0, z: 0, yaw: 0 });

  // Persist locally always; mirror to the account when signed in.
  useEffect(() => {
    try {
      if (!activeWorld) {
        const payload: SavedState = {
          items,
          surfaces,
          mood,
          avatar: avatarConfig,
          roomName,
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      }
    } catch {
      // Ignore storage quota errors
    }

    if (session.status !== 'online') return;
    const state = { name: roomName, items, surfaces, mood };
    if (activeWorld) {
      if (activeWorld.canEdit) session.saveWorldState(activeWorld.id, state);
    } else {
      session.saveRoomState(state);
    }
  }, [items, surfaces, mood, avatarConfig, roomName, activeWorld, session.status]);

  // Character appearance is part of the persistent account. Skip the write when
  // the local outfit already matches the account (e.g. just after sign-in).
  useEffect(() => {
    if (session.status !== 'online' || !session.profile) return;
    if (JSON.stringify(session.profile.avatar) === JSON.stringify(avatarConfig)) return;
    session.saveAvatar(avatarConfig);
  }, [avatarConfig, session.status, session.profile]);

  // Stream position/emote to the realtime gateway while online.
  useEffect(() => {
    if (session.status !== 'online') return;
    const timer = window.setInterval(() => {
      const pose = playerPoseRef.current;
      session.setPose({
        x: pose.x,
        y: 0,
        z: pose.z,
        yaw: pose.yaw,
        location,
        emote: activeEmote,
      });
      session.setVoiceAnchor({ x: pose.x, z: pose.z, location });
    }, 100);
    return () => window.clearInterval(timer);
  }, [session.status, session.setPose, session.setVoiceAnchor, location, activeEmote]);

  // Push-to-talk: hold T while voice is enabled.
  useEffect(() => {
    if (session.voiceStatus !== 'ready') return;
    const onDown = (event: KeyboardEvent) => {
      if (event.code !== 'KeyT' || event.repeat) return;
      const active = document.activeElement;
      if (active && ['INPUT', 'TEXTAREA'].includes(active.tagName)) return;
      session.setPushToTalk(true);
    };
    const onUp = (event: KeyboardEvent) => {
      if (event.code === 'KeyT') session.setPushToTalk(false);
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      session.setPushToTalk(false);
    };
  }, [session.voiceStatus, session.setPushToTalk]);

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

  const handleChangeLocation = useCallback(
    (next: WorldLocation) => {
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
        showHint('Main City · Walk to Hotel Main Entrance & press E for Keycard / Guest Intercom');
      } else if (next === 'lobby') {
        showHint('Main Lobby · Walk into the North brass elevator to ride to Floors 2–4');
      } else if (next === 'hallway') {
        setActiveResident(null);
        showHint(`Floor ${hallwayFloor} Hallway · Find a numbered suite door or ride the elevator`);
      } else if (next === 'room') {
        setActiveResident(null);
        setHallwayFloor(PLAYER_SUITE_FLOOR);
        showHint(`${roomName} (Suite ${PLAYER_SUITE_NUMBER}) · Walk to West door & press E for Keycard`);
      }
    },
    [hallwayFloor, roomName, showHint]
  );

  const handleUnlockRoomDoor = useCallback(() => {
    setRoomDoorUnlocked(true);
    setUnlockedRooms((prev) =>
      prev.includes(PLAYER_SUITE_NUMBER) ? prev : [...prev, PLAYER_SUITE_NUMBER]
    );
  }, []);

  const handleUnlockHallwayDoor = useCallback((roomNumber: string) => {
    setUnlockedRooms((prev) => (prev.includes(roomNumber) ? prev : [...prev, roomNumber]));
    if (roomNumber === PLAYER_SUITE_NUMBER) {
      setRoomDoorUnlocked(true);
    }
  }, []);

  const handleEnterSuiteFromHallway = useCallback(
    (roomNumber: string) => {
      if (roomNumber === PLAYER_SUITE_NUMBER) {
        setActiveResident(null);
        handleChangeLocation('room');
        return;
      }
      const res = HOTEL_RESIDENTS.find((r) => r.roomNumber === roomNumber);
      if (res) {
        setActiveResident(res);
        setTargetVisitResident(null);
        setLocation('resident_room');
        setMode('walk');
        showHint(`Entered ${res.name}'s Suite ${res.roomNumber} · Press E near ${res.name} to chat`);
        showNpcChat(res.name, res.greeting);
      }
    },
    [handleChangeLocation, showHint, showNpcChat]
  );

  const handleUnlockMainWithKeycard = useCallback(() => {
    setMainDoorUnlocked(true);
    setRoomDoorUnlocked(true);
    setUnlockedRooms((prev) =>
      prev.includes(PLAYER_SUITE_NUMBER) ? prev : [...prev, PLAYER_SUITE_NUMBER]
    );
    setDoorTerminalOpen(false);
    showHint(`Keycard accepted! Walk into Main Lobby & ride elevator to Floor ${PLAYER_SUITE_FLOOR}`);
  }, [showHint]);

  const handleUnlockMainFromResident = useCallback(
    (resident: ActiveResident) => {
      setMainDoorUnlocked(true);
      setTargetVisitResident(resident);
      setUnlockedRooms((prev) =>
        prev.includes(resident.roomNumber) ? prev : [...prev, resident.roomNumber]
      );
      window.setTimeout(() => {
        setDoorTerminalOpen(false);
        showHint(
          `Approved by ${resident.name}! Walk into Main Lobby → Elevator → Floor ${resident.floor} → Suite ${resident.roomNumber}`
        );
        showNpcChat(
          resident.name,
          `I buzzed the lobby door open! Come up the elevator to Floor ${resident.floor}, Suite ${resident.roomNumber}.`
        );
      }, 650);
    },
    [showHint, showNpcChat]
  );

  const handleArriveFloor = useCallback(
    (floor: 'L' | 2 | 3 | 4) => {
      setElevatorModalOpen(false);
      if (floor === 'L') {
        handleChangeLocation('lobby');
      } else {
        setHallwayFloor(floor);
        setLocation('hallway');
        setActiveResident(null);
        setMode('walk');
        showHint(`Arrived on Floor ${floor} · Walk down the hallway to Suites ${floor}01–${floor}04`);
      }
    },
    [handleChangeLocation, showHint]
  );

  /** Load a player-created world into the room builder. */
  const handleEnterWorld = useCallback(
    async (worldId: string) => {
      try {
        const world = await api.world(worldId);
        if (!world.canEnter || !world.items) {
          showHint('You do not have access to that world');
          return;
        }
        setActiveWorld({ id: world.id, name: world.name, canEdit: world.canEdit });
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
    [session, showHint]
  );

  /** Return from a player world to the hotel suite. */
  const handleLeaveWorld = useCallback(() => {
    setActiveWorld(null);
    const suite = session.suite;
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
  }, [session, showHint]);

  const pushHistory = useCallback((prevItems: PlacedItem[]) => {
    setHistory((h) => [...h.slice(-19), prevItems]);
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];
      setItems(last);
      setSelectedUid(null);
      setMovingUid(null);
      sfx.playClick();
      return h.slice(0, -1);
    });
  }, []);

  const handleModeSwitch = (next: GameMode) => {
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
    sfx.playClick();
    setViewMode((prev) => {
      const next = prev === 'play' ? 'isometric' : 'play';
      if (next === 'play') {
        setMode('walk');
        setSelectedUid(null);
        setPlacingCatalogId(null);
        setMovingUid(null);
        setAvatarModalOpen(false);
        showHint('Play View · WASD move · Click or drag mouse to look · Esc unlocks cursor');
      } else {
        showHint('Isometric View');
      }
      return next;
    });
  }, [showHint]);

  const handlePlaceItem = useCallback(
    (candidate: Omit<PlacedItem, 'uid'>) => {
      pushHistory(items);
      const uid = `it_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const created: PlacedItem = { ...candidate, uid };
      setItems((prev) => [...prev, created]);
      setSelectedUid(uid);
      setPlacingCatalogId(null);
    },
    [items, pushHistory]
  );

  const handleFinishMove = useCallback(
    (uid: string, gx: number, gz: number, rot: 0 | 1 | 2 | 3, wall?: 'north' | 'west') => {
      pushHistory(items);
      setItems((prev) =>
        prev.map((it) => (it.uid === uid ? { ...it, gx, gz, rot, wall } : it))
      );
      setMovingUid(null);
      setSelectedUid(uid);
    },
    [items, pushHistory]
  );

  const handleToggleInteractive = useCallback((uid: string) => {
    setItems((prev) =>
      prev.map((it) => (it.uid === uid ? { ...it, active: !it.active } : it))
    );
  }, []);

  const selectedItem = useMemo(
    () => items.find((it) => it.uid === selectedUid) ?? null,
    [items, selectedUid]
  );

  const selectedCatalog = useMemo(
    () => (selectedItem ? getCatalogItem(selectedItem.catalogId) ?? null : null),
    [selectedItem]
  );

  const rotateSelectedOrPlacing = useCallback(() => {
    if (placingCatalogId || movingUid) {
      sfx.playClick();
      setPlacingRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      return;
    }
    if (selectedItem && selectedCatalog && selectedCatalog.layer !== 'wall') {
      const nextRot = ((selectedItem.rot + 1) % 4) as 0 | 1 | 2 | 3;
      const [ew, ed] = getEffectiveSize(selectedItem.catalogId, nextRot);
      // Adjust position slightly if near wall boundary when rotating rectangular item
      const clampedGx = snapGrid(Math.max(0, Math.min(selectedItem.gx, GRID_SIZE - ew)));
      const clampedGz = snapGrid(Math.max(0, Math.min(selectedItem.gz, GRID_SIZE - ed)));
      const candidate = { ...selectedItem, gx: clampedGx, gz: clampedGz, rot: nextRot };
      if (isValidPlacement(candidate, items)) {
        sfx.playClick();
        pushHistory(items);
        setItems((prev) => prev.map((it) => (it.uid === selectedItem.uid ? candidate : it)));
      } else {
        sfx.playRemove();
        showHint('Not enough space to rotate here');
      }
    }
  }, [placingCatalogId, movingUid, selectedItem, selectedCatalog, items, pushHistory, showHint]);

  const handleDeleteSelected = useCallback(() => {
    if (!selectedItem) return;
    sfx.playRemove();
    pushHistory(items);
    setItems((prev) => prev.filter((it) => it.uid !== selectedItem.uid));
    setSelectedUid(null);
  }, [selectedItem, items, pushHistory]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selectedItem) return;
    sfx.playClick();
    setPlacingCatalogId(selectedItem.catalogId);
    setPlacingColor(selectedItem.color);
    setPlacingRotation(selectedItem.rot);
    setSelectedUid(null);
    setMovingUid(null);
  }, [selectedItem]);

  const handleStartMoveSelected = useCallback(() => {
    if (!selectedItem) return;
    sfx.playClick();
    setMovingUid(selectedItem.uid);
    setPlacingRotation(selectedItem.rot);
    setPlacingCatalogId(null);
  }, [selectedItem]);

  const handleRecolorSelected = useCallback(
    (hex: string) => {
      if (!selectedItem) return;
      sfx.playClick();
      pushHistory(items);
      setItems((prev) =>
        prev.map((it) => (it.uid === selectedItem.uid ? { ...it, color: hex } : it))
      );
    },
    [selectedItem, items, pushHistory]
  );

  // Keyboard shortcuts (R to rotate, Esc to cancel, Delete to remove, H to toggle dock, V Play View, M City Map)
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
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      } else if (e.key === 'v' || e.key === 'V') {
        handleTogglePlayView();
      } else if ((e.key === 'm' || e.key === 'M') && location === 'world') {
        sfx.playClick();
        setCityMapOpen((o) => !o);
      } else if (e.key === 'Escape' && cityMapOpen) {
        setCityMapOpen(false);
      } else if (mode === 'edit') {
        if (e.key === 'r' || e.key === 'R') {
          rotateSelectedOrPlacing();
        } else if (e.key === 'Escape') {
          setPlacingCatalogId(null);
          setMovingUid(null);
          setSelectedUid(null);
        } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedUid) {
          handleDeleteSelected();
        } else if (
          !placingCatalogId &&
          !movingUid &&
          selectedItem &&
          selectedCatalog &&
          ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
        ) {
          e.preventDefault();
          let dx = 0;
          let dz = 0;
          if (e.key === 'ArrowLeft') dx = -SNAP_STEP;
          if (e.key === 'ArrowRight') dx = SNAP_STEP;
          if (e.key === 'ArrowUp') dz = -SNAP_STEP;
          if (e.key === 'ArrowDown') dz = SNAP_STEP;

          let nextGx = selectedItem.gx;
          let nextGz = selectedItem.gz;
          if (selectedCatalog.layer === 'wall') {
            if (selectedItem.wall === 'west') {
              nextGz = snapGrid(
                Math.max(0, Math.min(GRID_SIZE - selectedCatalog.size[0], selectedItem.gz + dz))
              );
            } else {
              nextGx = snapGrid(
                Math.max(0, Math.min(GRID_SIZE - selectedCatalog.size[0], selectedItem.gx + dx))
              );
            }
          } else {
            const [ew, ed] = getEffectiveSize(selectedItem.catalogId, selectedItem.rot);
            nextGx = snapGrid(Math.max(0, Math.min(GRID_SIZE - ew, selectedItem.gx + dx)));
            nextGz = snapGrid(Math.max(0, Math.min(GRID_SIZE - ed, selectedItem.gz + dz)));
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
    handleDeleteSelected,
    handleTogglePlayView,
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
    const lateral = seat % 2 === 0 ? -0.62 : 0.62;
    const along = 1.35 - Math.floor(seat / 2) * 1.25;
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

  const handleBoardTransit = useCallback(
    (lineId: string, stopId: string) => {
      setViewMode('play');
      setMode('walk');
      const sent = session.boardTransit(lineId, stopId);
      if (!sent) showHint('Connecting… try boarding again in a moment');
    },
    [session, showHint]
  );

  const handleExitTransit = useCallback(() => {
    session.exitTransit();
  }, [session]);

  const toggleVoice = useCallback(async () => {
    if (session.voiceStatus === 'ready') {
      session.disableVoice();
      showHint('Voice off');
      return;
    }
    const next = await session.enableVoice();
    if (next === 'denied') {
      showHint('Microphone permission denied — text chat still works');
    } else if (next === 'unsupported') {
      showHint('This browser does not support voice chat');
    } else if (next === 'ready') {
      showHint('Voice on · hold T (or the mic button) to talk');
    }
  }, [session, showHint]);

  const placingCatalogItem = useMemo(
    () => (placingCatalogId ? getCatalogItem(placingCatalogId) ?? null : null),
    [placingCatalogId]
  );

  const anyModalOpen = avatarModalOpen || cityMapOpen || doorTerminalOpen || elevatorModalOpen;
  const canEditRoom = location === 'room' && (!activeWorld || activeWorld.canEdit);

  const handlePickCatalog = useCallback((item: FurnitureCatalogItem) => {
    sfx.playClick();
    setMovingUid(null);
    setSelectedUid(null);
    setPlacingCatalogId((current) => (current === item.id ? null : item.id));
    setPlacingColor(item.defaultColor);
    setPlacingRotation(0);
  }, []);

  const handleSetPlacingColor = useCallback((hex: string) => {
    sfx.playClick();
    setPlacingColor(hex);
  }, []);

  const handleCancelPlacement = useCallback(() => {
    sfx.playClick();
    setPlacingCatalogId(null);
    setMovingUid(null);
  }, []);

  const handleClearFloor = useCallback(() => {
    sfx.playRemove();
    pushHistory(items);
    setItems([]);
    setSelectedUid(null);
    setPlacingCatalogId(null);
    setMovingUid(null);
  }, [items, pushHistory]);

  const handleApplyPreset = useCallback(
    (presetId: string) => {
      const preset = ROOM_PRESETS.find((entry) => entry.id === presetId);
      if (!preset) return;
      sfx.playPlace();
      pushHistory(items);
      setItems(preset.items.map((it) => ({ ...it })));
      setSurfaces({ ...preset.surfaces });
      setMood(preset.mood);
      setRoomName(preset.name);
      setSelectedUid(null);
      setPlacingCatalogId(null);
      setMovingUid(null);
    },
    [items, pushHistory]
  );

  const handleSetFloor = useCallback((floor: FloorStyleId) => {
    sfx.playClick();
    setSurfaces((current) => ({ ...current, floor }));
  }, []);

  const handleSetWall = useCallback((wall: WallStyleId) => {
    sfx.playClick();
    setSurfaces((current) => ({ ...current, wall }));
  }, []);

  const handleToggleTravel = useCallback(() => {
    if (activeWorld) {
      handleLeaveWorld();
      setLocation('world');
      session.enterCity();
      return;
    }
    handleChangeLocation(location === 'world' ? 'room' : 'world');
  }, [activeWorld, handleLeaveWorld, handleChangeLocation, location, session]);

  const handleGoCity = useCallback(() => {
    sfx.playClick();
    if (activeWorld) {
      handleLeaveWorld();
      setLocation('world');
      session.enterCity();
      return;
    }
    if (location !== 'world') {
      handleChangeLocation('world');
      session.enterCity();
    }
  }, [activeWorld, handleChangeLocation, handleLeaveWorld, location, session]);

  const handleGoSuite = useCallback(() => {
    sfx.playClick();
    if (activeWorld) {
      handleLeaveWorld();
      return;
    }
    if (location !== 'room') handleChangeLocation('room');
  }, [activeWorld, handleChangeLocation, handleLeaveWorld, location]);

  const handleToggleCityMap = useCallback(() => {
    sfx.playClick();
    setCityMapOpen((open) => !open);
  }, []);

  const handleSetViewMode = useCallback(
    (next: ViewMode) => {
      if (next !== viewMode) handleTogglePlayView();
    },
    [handleTogglePlayView, viewMode]
  );

  const handleCameraToggle = useCallback(() => {
    sfx.playClick();
    const next = cameraToggle === 'overview' ? 'closeup' : 'overview';
    setCameraToggle(next);
    setCameraPreset({ id: Date.now(), type: next });
  }, [cameraToggle]);

  const handleToggleMute = useCallback(() => {
    const next = !muted;
    sfx.muted = next;
    setMuted(next);
    if (!next) sfx.playClick();
  }, [muted]);

  const handleToggleAvatar = useCallback(() => {
    sfx.playClick();
    setAvatarModalOpen((open) => !open);
  }, []);

  const handleSetMood = useCallback((next: LightingMood) => {
    sfx.playClick();
    setMood(next);
  }, []);

  const handleEmoteIdle = useCallback(() => setActiveEmote('idle'), []);

  // Only show players who are actually in this scene (and, for player worlds,
  // in the same world instance).
  const remoteInThisScene = useMemo(() => {
    if (session.status !== 'online') return [];
    if (activeWorld) {
      if (session.instance?.worldId !== activeWorld.id) return [];
    } else if (session.instance?.kind === 'world') {
      return [];
    }
    return session.remotePlayers.filter(
      (player) =>
        player.location === location ||
        // Riders on the bus are still in the city scene.
        (location === 'world' && player.location === 'transit')
    );
  }, [session.status, session.remotePlayers, session.instance, activeWorld, location]);

  return (
    <div className="relative w-screen h-screen overflow-hidden select-none">
      {/* Full-Screen 3D Canvas (lazy-loaded: the sign-in wall ships no Three.js) */}
      <Suspense
        fallback={
          <div className="fixed inset-0 bg-[#070b08] flex items-center justify-center">
            <span className="text-sm text-[#39ff14] tracking-wide">Loading LoftLife…</span>
          </div>
        }
      >
      <RoomViewport
        location={location}
        hallwayFloor={hallwayFloor}
        unlockedRooms={unlockedRooms}
        mainDoorUnlocked={mainDoorUnlocked}
        roomDoorUnlocked={roomDoorUnlocked}
        activeResident={activeResident}
        viewMode={viewMode}
        mode={mode}
        items={items}
        surfaces={surfaces}
        mood={mood}
        avatarConfig={avatarConfig}
        activeEmote={activeEmote}
        emoteTriggerId={emoteTriggerId}
        selectedUid={selectedUid}
        placingCatalogId={placingCatalogId}
        placingRotation={placingRotation}
        placingColor={placingColor}
        movingUid={movingUid}
        cameraPreset={cameraPreset}
        modalOpen={anyModalOpen}
        remotePlayers={remoteInThisScene}
        playerPoseRef={playerPoseRef}
        transitLines={session.transitLines}
        transitVehicles={session.transitVehicles}
        ridingVehicle={ridingVehiclePose}
        ridingLabel={ridingLabel ?? null}
        onBoardTransit={handleBoardTransit}
        onExitTransit={handleExitTransit}
        onChangeLocation={handleChangeLocation}
        onSelectItem={setSelectedUid}
        onPlaceItem={handlePlaceItem}
        onFinishMove={handleFinishMove}
        onToggleInteractive={handleToggleInteractive}
        onEmoteChange={setActiveEmote}
        onWalkHint={showHint}
        onNpcChat={showNpcChat}
        onPointerLockChange={setPointerLocked}
        onProximityPrompt={setProximityPrompt}
        onCityStreetChange={setCityStreet}
        onOpenDoorTerminal={() => setDoorTerminalOpen(true)}
        onOpenElevator={() => setElevatorModalOpen(true)}
        onUnlockRoomDoor={handleUnlockRoomDoor}
        onUnlockHallwayDoor={handleUnlockHallwayDoor}
        onEnterSuiteFromHallway={handleEnterSuiteFromHallway}
      />
      </Suspense>

      {/* Functional Aiming Reticle when Pointer-Locked in Play View */}
      {viewMode === 'play' && pointerLocked && (
        <div className="fixed inset-0 pointer-events-none z-20 flex items-center justify-center">
          <div className="w-1.5 h-1.5 rounded-full bg-[#39ff14] shadow-sm ring-2 ring-black/60" />
        </div>
      )}

      <GameHud
        presentation={presentation}
        location={location}
        activeWorld={activeWorld}
        roomName={roomName}
        hallwayFloor={hallwayFloor}
        cityStreet={cityStreet}
        playerName={avatarConfig.name}
        onlineCount={session.presenceOnline}
        wallet={session.wallet}
        activeResident={activeResident}
        canEditRoom={canEditRoom}
        viewMode={viewMode}
        mode={mode}
        mood={mood}
        muted={muted}
        cameraToggle={cameraToggle}
        voiceStatus={session.voiceStatus}
        voiceTalking={session.voicePushToTalk}
        cityMapOpen={cityMapOpen}
        dockCollapsed={dockCollapsed}
        socialOpen={socialOpen}
        partyInvites={session.partyInvites.length}
        items={items}
        historyLength={history.length}
        editTab={editTab}
        categoryFilter={categoryFilter}
        placingCatalogId={placingCatalogId}
        placingCatalogItem={placingCatalogItem}
        placingColor={placingColor}
        movingUid={movingUid}
        selectedItem={selectedItem}
        selectedCatalog={selectedCatalog}
        surfaces={surfaces}
        activeEmote={activeEmote}
        walkHint={walkHint}
        npcChat={npcChat}
        proximityPrompt={proximityPrompt}
        onToggleTravel={handleToggleTravel}
        onGoCity={handleGoCity}
        onGoSuite={handleGoSuite}
        onLeaveWorld={handleLeaveWorld}
        onToggleCityMap={handleToggleCityMap}
        onSetViewMode={handleSetViewMode}
        onSetMode={handleModeSwitch}
        onSetMood={handleSetMood}
        onToggleAvatar={handleToggleAvatar}
        onCameraToggle={handleCameraToggle}
        onToggleMute={handleToggleMute}
        onToggleVoice={() => void toggleVoice()}
        onToggleDock={() => setDockCollapsed((collapsed) => !collapsed)}
        onOpenSocial={() => {
          sfx.playClick();
          setSocialOpen(true);
        }}
        onTriggerEmote={triggerEmote}
        onSetEmoteIdle={handleEmoteIdle}
        onSetEditTab={setEditTab}
        onSetCategory={setCategoryFilter}
        onPickCatalog={handlePickCatalog}
        onSetPlacingColor={handleSetPlacingColor}
        onRecolor={handleRecolorSelected}
        onRotate={rotateSelectedOrPlacing}
        onCancelPlacement={handleCancelPlacement}
        onMove={handleStartMoveSelected}
        onDuplicate={handleDuplicateSelected}
        onDelete={handleDeleteSelected}
        onUndo={handleUndo}
        onClear={handleClearFloor}
        onApplyPreset={handleApplyPreset}
        onSetFloor={handleSetFloor}
        onSetWall={handleSetWall}
        onDismissNpc={() => setNpcChat(null)}
      />

      {/* Mobile virtual stick, drag-look and contextual buttons */}
      <TouchControls
        active={
          !presentation.isDesktop &&
          touchDevice &&
          !anyModalOpen &&
          mode !== 'edit' &&
          session.status !== 'anonymous' &&
          session.status !== 'loading'
        }
        layout={
          presentation.mode === 'mobile-landscape' ||
          presentation.mode === 'tablet-portrait' ||
          presentation.mode === 'tablet-landscape'
            ? presentation.mode
            : 'mobile-portrait'
        }
        lookEnabled={viewMode === 'play'}
        voiceEnabled={session.voiceStatus === 'ready'}
        onEmote={() => triggerEmote(activeEmote === 'dance' ? 'wave' : 'dance')}
        onTalkStart={() => session.setPushToTalk(true)}
        onTalkEnd={() => session.setPushToTalk(false)}
      />

      {/* Community: chat, presence, friends, shop and worlds */}
      <SocialHud
        presentation={presentation}
        open={socialOpen}
        onOpenChange={setSocialOpen}
        onEnterWorld={handleEnterWorld}
      />

      {/* Avatar Character Studio Modal */}
      <AvatarModal
        open={avatarModalOpen}
        config={avatarConfig}
        ownedClothing={session.inventory
          .filter((entry) => entry.kind === 'clothing')
          .map((entry) => entry.catalogId)}
        onChange={setAvatarConfig}
        onClose={() => setAvatarModalOpen(false)}
      />

      {/* A-Z Diagonal x 1st-30th Horizontal City Grid Map */}
      <CityMapModal
        open={cityMapOpen}
        currentStreet={cityStreet}
        playerPoseRef={playerPoseRef}
        onClose={() => setCityMapOpen(false)}
      />

      {/* Hotel Main Door Keycard & Up/Down Active Resident Ring Terminal */}
      <HotelDoorTerminalModal
        open={doorTerminalOpen}
        playerName={avatarConfig.name}
        mainDoorUnlocked={mainDoorUnlocked}
        onUnlockWithKeycard={handleUnlockMainWithKeycard}
        onUnlockFromResident={handleUnlockMainFromResident}
        onClose={() => setDoorTerminalOpen(false)}
      />

      {/* Hotel Brass Elevator Floor Selector */}
      <ElevatorPanelModal
        open={elevatorModalOpen}
        currentLocation={location}
        currentFloor={hallwayFloor}
        playerName={avatarConfig.name}
        targetVisitResident={targetVisitResident}
        onArriveFloor={handleArriveFloor}
        onClose={() => setElevatorModalOpen(false)}
      />
    </div>
  );
}
