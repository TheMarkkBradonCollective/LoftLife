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
import type { DeviceEnvironment } from '../game/platform';
import type { VoiceSnapshot } from '../session';
import type { ViewMode } from '../game/types';
import type { TouchLayoutPreferences } from '../net/api';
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
  presence: number;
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
  onOpenVoiceSettings: () => void;
  onInteract: () => void;
  onJump: () => void;
  fullscreen: boolean;
  onToggleFullscreen: () => void;
  currentStreet: string;
  locationLabel: string;
  playerPoseRef: React.MutableRefObject<{ x: number; z: number; yaw: number; known: boolean }>;
  onOpenCityMap: () => void;
  buildingScene?: MapScene | null;
  buildingRoute?: MapRouteView | null;
  buildingTarget?: MapTarget | null;
  remotePlayers?: RemotePlayer[];
  suiteNumber?: string | null;
}

/**
 * The entire in-game HUD. It is the only component that knows about all five
 * HUD systems, and it delegates each one: presentation → layout, state →
 * visibility, actions → ActionLayer, building → BuildPanel.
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
  presence,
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
  onOpenVoiceSettings,
  onInteract,
  onJump,
  fullscreen,
  onToggleFullscreen,
  currentStreet,
  locationLabel,
  playerPoseRef,
  onOpenCityMap,
  buildingScene = null,
  buildingRoute = null,
  buildingTarget = null,
  remotePlayers = [],
  suiteNumber = null,
}) => {
  const presentation = useHudPresentation(device, portrait);
  const state: HudState = hudStateFor({ menuOpen, chatOpen, editing, riding, nearby: Boolean(nearbyLabel) });
  const context = useMemo(() => parseContextPrompt(nearbyLabel), [nearbyLabel]);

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
    presence,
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
    onOpenVoiceSettings,
  };

  const touch = presentation.startsWith('mobile') || presentation.startsWith('tablet');

  return (
    <>
      {state !== 'menu' && (
        <MiniMap
          currentStreet={currentStreet}
          locationLabel={locationLabel}
          poseRef={playerPoseRef}
          presentation={presentation}
          onOpenMap={onOpenCityMap}
          buildingScene={buildingScene}
          buildingRoute={buildingRoute}
          buildingTarget={buildingTarget}
          remotePlayers={remotePlayers}
          suiteNumber={suiteNumber}
        />
      )}

      {state !== 'menu' &&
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
      {state !== 'menu' && !touch && nearbyLabel && (
        <div className="fixed inset-x-0 bottom-6 z-40 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto rounded-full border border-white/15 bg-black/75 px-4 py-2 text-sm font-semibold text-white shadow-xl backdrop-blur hover:bg-black/85"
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
