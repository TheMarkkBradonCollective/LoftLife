import React, { useMemo } from 'react';
import {
  ArrowUp,
  DoorOpen,
  Hand,
  Headphones,
  KeyRound,
  Music,
  LogOut,
  MessageCircle,
  Power,
  Armchair,
  Lamp,
} from 'lucide-react';
import { Notifications } from './Notifications';
import { MiniMap } from './MiniMap';
import { VitalsHud } from './VitalsHud';
import { VehicleHud } from './VehicleHud';
import { HudElement } from './HudElement';
import { BuildPanel } from './BuildPanel';
import { DesktopHud } from './layouts/DesktopHud';
import { TouchHud } from './layouts/TouchHud';
import { useHudPresentation } from './presentation';
import {
  contextActionVerb,
  hudShowsActions,
  hudStateFor,
  parseContextPrompt,
} from '../../shared/hud-presentation.mjs';
import { hudAccentHex, resolveHudElement } from '../../shared/hud-layout.mjs';
import type { DeviceEnvironment } from '../game/platform';
import type { VoiceSnapshot } from '../session';
import type { ViewMode } from '../game/types';
import type { HudLayoutPreferences, TouchLayoutPreferences } from '../net/api';
import type { VitalsDisplay } from '../game/vitals';
import type { VehicleHudVehicle } from './VehicleHud';
import type { MapScene } from './buildingMapDraw';
import type { MapRouteView, MapTarget } from '../components/BuildingMapModal';
import type { RemotePlayer } from '../net/realtime';
import type {
  BuildController,
  CameraHudState,
  EmoteHudState,
  HudContextAction,
  HudState,
} from './types';
import type { HudElementId, ResolvedHudElement } from './hudLayoutTypes';

function contextIcon(kind: string) {
  switch (kind) {
    case 'sit':
      return <Armchair />;
    case 'stand':
      return <ArrowUp />;
    case 'toggle':
      return <Power />;
    case 'lamp':
      return <Lamp />;
    case 'talk':
      return <MessageCircle />;
    case 'exit':
      return <LogOut />;
    case 'enter':
      return <DoorOpen />;
    case 'key':
      return <KeyRound />;
    case 'open':
      return <Hand />;
    case 'watch':
      return <Music />;
    case 'music':
      return <Headphones />;
    case 'dj':
      return <Music />;
    default:
      return <Hand />;
  }
}

export interface GameInterfaceProps {
  device: DeviceEnvironment;
  portrait: boolean;
  viewMode: ViewMode;
  menuOpen: boolean;
  chatOpen: boolean;
  editing: boolean;
  riding: boolean;
  nearbyLabel: string | null;

  locationTitle: string;
  locationSub: string;
  locationCount: number;
  locationCapacity: number;
  connection: string;
  online: boolean;
  syncState: 'local' | 'saving' | 'synced' | 'error';
  syncError: string | null;
  conflict: boolean;
  partyInvite: boolean;

  voice: VoiceSnapshot;
  layout: TouchLayoutPreferences;
  camera: CameraHudState;
  emote: EmoteHudState;
  build: BuildController | null;

  /** Player vitals (health, stamina, hunger, thirst) from the live store. */
  vitals: VitalsDisplay;
  /** Resolved vehicle state; hidden while walking. */
  vehicle: { riding: boolean; vehicle: VehicleHudVehicle | null };
  /** Saved HUD layout (normalized + account-synced). */
  hud: HudLayoutPreferences;
  /** Arrange mode: HUD elements can be dragged. */
  hudEditing: boolean;
  onHudElementOffset: (id: HudElementId, offset: { x: number; y: number }) => void;
  /** Pixels to keep clear on the right while the HUD customizer is open. */
  previewInset?: number;

  hint: string | null;
  npcChat: { speaker: string; message: string } | null;
  onDismissNpc: () => void;

  onOpenMenu: () => void;
  onOpenChat: () => void;
  onOpenPeople: () => void;
  onRetrySync: () => void;
  onCycleRange: () => void;
  onRangeChange: (range: VoiceSnapshot['range']) => void;
  onMicPress: () => void;
  onMicRelease: () => void;
  onMicModeChange: (mode: VoiceSnapshot['micMode']) => void;
  onToggleVoiceMute: (muted: boolean) => void;
  onOpenVoiceSettings: () => void;
  onInteract: () => void;
  onJump: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  currentStreet: string;
  locationLabel: string;
  /** Building floor detail for the minimap when the player is inside. */
  floorLabel: string | null;
  indoor: boolean;
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number; known: boolean }>;
  onOpenCityMap: () => void;
  buildingScene?: MapScene | null;
  buildingRoute?: MapRouteView | null;
  buildingTarget?: MapTarget | null;
  remotePlayers?: RemotePlayer[];
  suiteNumber?: string | null;
  onOpenBuildingMap?: () => void;
}

/**
 * The entire in-game HUD.
 *
 * It is the only component that knows about every HUD system, and it delegates
 * each one: presentation → layout, state → visibility, saved layout →
 * placement, actions → ActionLayer, building → BuildPanel. Health, stamina,
 * hunger, thirst and vehicle data arrive as props from their real stores, so
 * this component never invents a value.
 */
export const GameInterface: React.FC<GameInterfaceProps> = ({
  device,
  portrait,
  viewMode,
  menuOpen,
  chatOpen,
  editing,
  riding,
  nearbyLabel,
  locationTitle,
  locationSub,
  locationCount,
  locationCapacity,
  connection,
  online,
  syncState,
  syncError,
  conflict,
  partyInvite,
  voice,
  layout,
  camera,
  emote,
  build,
  vitals,
  vehicle,
  hud,
  hudEditing,
  onHudElementOffset,
  previewInset = 0,
  hint,
  npcChat,
  onDismissNpc,
  onOpenMenu,
  onOpenChat,
  onOpenPeople,
  onRetrySync,
  onCycleRange,
  onRangeChange,
  onMicPress,
  onMicRelease,
  onMicModeChange,
  onToggleVoiceMute,
  onOpenVoiceSettings,
  onInteract,
  onJump,
  fullscreen,
  onToggleFullscreen,
  currentStreet,
  locationLabel,
  floorLabel,
  indoor,
  playerPoseRef,
  onOpenCityMap,
  buildingScene = null,
  buildingRoute = null,
  buildingTarget = null,
  remotePlayers = [],
  suiteNumber = null,
  onOpenBuildingMap,
}) => {
  const presentation = useHudPresentation(device, portrait);
  const state: HudState = hudStateFor({ menuOpen, chatOpen, editing, riding, nearby: Boolean(nearbyLabel) });
  const context = useMemo(() => parseContextPrompt(nearbyLabel), [nearbyLabel]);
  const accent = hudAccentHex(hud.accent);

  const elements = useMemo(() => {
    const ids: HudElementId[] = ['vitals', 'voice', 'minimap', 'vehicle', 'location'];
    const resolved = {} as Record<HudElementId, ResolvedHudElement>;
    for (const id of ids) {
      resolved[id] = resolveHudElement(hud, id, presentation) as ResolvedHudElement;
    }
    return resolved;
  }, [hud, presentation]);

  const primary: HudContextAction | null =
    context && hudShowsActions(state)
      ? {
          id: `action:${context.label}`,
          label: context.label,
          verb: contextActionVerb(context.kind),
          icon: contextIcon(context.kind),
          onPress: onInteract,
          hint: context.keyHint ?? undefined,
        }
      : null;

  const top = {
    locationTitle,
    locationSub,
    locationCount,
    locationCapacity,
    connection,
    online,
    syncState,
    syncError,
    conflict,
    partyInvite,
    chatOpen,
    voice,
    compact: false,
    dense: false,
    onOpenMenu,
    onOpenChat,
    onOpenPeople,
    onRetrySync,
    onCycleRange,
    onRangeChange,
    onMicPress,
    onMicRelease,
    onMicModeChange,
    onToggleVoiceMute,
    onOpenVoiceSettings,
    voiceElement: elements.voice,
    showPlace: elements.location.enabled,
    accent,
    previewInset,
  };

  // While the customization panel is open it occupies the right edge, so
  // right-anchored HUD elements move aside instead of hiding behind it. The
  // saved offset is untouched: this only affects what is drawn.
  const displayElements = useMemo(() => {
    if (!previewInset) return elements;
    const shifted = { ...elements };
    for (const id of ['vitals', 'minimap', 'vehicle'] as HudElementId[]) {
      const element = elements[id];
      if (element.anchor.endsWith('right')) {
        // A larger right inset moves a right-anchored element further left.
        shifted[id] = { ...element, offset: { x: element.offset.x + previewInset, y: element.offset.y } };
      } else if (element.anchor === 'bottom-center') {
        shifted[id] = { ...element, offset: { x: element.offset.x - previewInset / 2, y: element.offset.y } };
      }
    }
    return shifted;
  }, [elements, previewInset]);

  const touch = presentation.startsWith('mobile') || presentation.startsWith('tablet');
  const minimapSize = presentation.startsWith('desktop')
    ? 'md'
    : presentation.startsWith('tablet')
      ? 'lg'
      : 'sm';
  const showOverlays = state !== 'menu';
  const showVehicle = showOverlays && elements.vehicle.enabled && vehicle.riding && Boolean(vehicle.vehicle);

  return (
    <>
      {showOverlays && (
        <HudElement
          id="vitals"
          element={displayElements.vitals}
          baseOffset={hud.elements.vitals.offset}
          draggable={hudEditing}
          onDrag={onHudElementOffset}
          layer={41}
        >
          <VitalsHud display={vitals} compact={touch} accent={accent} />
        </HudElement>
      )}

      {showOverlays && (
        <HudElement
          id="minimap"
          element={displayElements.minimap}
          baseOffset={hud.elements.minimap.offset}
          draggable={hudEditing}
          onDrag={onHudElementOffset}
          layer={41}
        >
          <MiniMap
            currentStreet={currentStreet}
            locationLabel={locationLabel}
            floorLabel={floorLabel}
            indoor={indoor}
            poseRef={playerPoseRef}
            size={minimapSize}
            onOpenMap={onOpenCityMap}
            onOpenBuildingMap={onOpenBuildingMap}
            buildingScene={buildingScene}
            buildingRoute={buildingRoute}
            buildingTarget={buildingTarget}
            remotePlayers={remotePlayers}
            suiteNumber={suiteNumber}
          />
        </HudElement>
      )}

      {showVehicle && (
        <HudElement
          id="vehicle"
          element={displayElements.vehicle}
          baseOffset={hud.elements.vehicle.offset}
          draggable={hudEditing}
          onDrag={onHudElementOffset}
          layer={41}
        >
          <VehicleHud
            riding={vehicle.riding}
            vehicle={vehicle.vehicle}
            compact={touch}
            accent={accent}
          />
        </HudElement>
      )}

      {showOverlays &&
        (touch ? (
          <TouchHud
            presentation={presentation}
            viewMode={viewMode}
            state={state}
            layout={layout}
            top={top}
            camera={camera}
            emote={emote}
            primary={primary}
            onJump={onJump}
            onOpenSocial={(intent) => (intent === 'chat' ? onOpenChat() : onOpenPeople())}
            socialBadge={partyInvite}
          />
        ) : (
          <DesktopHud
            presentation={presentation as 'desktop-browser' | 'desktop-app'}
            top={top}
            fullscreen={fullscreen}
            onToggleFullscreen={onToggleFullscreen}
          />
        ))}

      {/* Desktop has no action cluster, so the in-range door/furniture prompt
          is shown as one compact, clickable pill instead. */}
      {showOverlays && !touch && nearbyLabel && (
        <div className="ll-nearby-prompt fixed inset-x-0 bottom-6 z-40 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto rounded-lg border border-white/15 bg-black/75 px-4 py-2 text-sm font-semibold text-white shadow-xl backdrop-blur hover:bg-black/85"
          >
            {nearbyLabel}
          </button>
        </div>
      )}

      {editing && build && (
        <BuildPanel build={build} presentation={presentation} touch={touch} />
      )}

      <Notifications
        hint={hint}
        npcChat={npcChat}
        onDismissNpc={onDismissNpc}
        offset={state === 'menu' ? 'none' : 'hud'}
      />
    </>
  );
};
