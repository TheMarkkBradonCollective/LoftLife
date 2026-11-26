import React, { useMemo, useState } from 'react';
import {
  ArrowUp,
  Armchair,
  BedDouble,
  BookOpen,
  Camera,
  ChevronDown,
  ChevronUp,
  Coffee,
  Copy,
  DoorOpen,
  Eraser,
  Eye,
  Flame,
  Footprints,
  Frame,
  Gamepad2,
  Globe2,
  Hand,
  Home,
  LampDesk,
  LampFloor,
  Layers,
  Map as MapIcon,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  Moon,
  Move,
  Music,
  Paintbrush,
  PencilRuler,
  RotateCw,
  Settings2,
  Sofa,
  Sparkles,
  Sprout,
  Sun,
  Sunset,
  Trash2,
  Trees,
  Tv,
  Undo2,
  User,
  Users,
  Utensils,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  FLOOR_STYLES,
  FURNITURE_CATALOG,
  PLAYER_SUITE_NUMBER,
  ROOM_PRESETS,
  WALL_STYLES,
} from '../game/catalog';
import type {
  ActiveResident,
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
} from '../game/types';
import type { Wallet } from '../net/api';
import type { Presentation } from './presentation';
import {
  HudButton,
  HudIconButton,
  HudLabel,
  HudPanel,
  HudSheet,
  PlayerAvatar,
  Segmented,
  StatChip,
  cx,
  useFullscreen,
} from './primitives';

const CATEGORY_TABS: { id: 'all' | FurnitureCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'seating', label: 'Seating' },
  { id: 'tables', label: 'Tables' },
  { id: 'living', label: 'Living' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'plants_rugs', label: 'Plants & Rugs' },
  { id: 'wall', label: 'Wall' },
];

function categoryIcon(catalogId: string) {
  switch (catalogId) {
    case 'plush_sofa':
    case 'sectional_sofa':
      return <Sofa className="w-4 h-4" />;
    case 'lounge_chair':
    case 'bar_stool':
      return <Armchair className="w-4 h-4" />;
    case 'cozy_bed':
      return <BedDouble className="w-4 h-4" />;
    case 'dining_set':
      return <Utensils className="w-4 h-4" />;
    case 'espresso_bar':
      return <Coffee className="w-4 h-4" />;
    case 'dual_desk':
      return <Monitor className="w-4 h-4" />;
    case 'coffee_table':
    case 'side_desk':
      return <Layers className="w-4 h-4" />;
    case 'record_console':
      return <Music className="w-4 h-4" />;
    case 'media_tv':
      return <Tv className="w-4 h-4" />;
    case 'fireplace':
      return <Flame className="w-4 h-4" />;
    case 'bookshelf':
      return <BookOpen className="w-4 h-4" />;
    case 'arc_lamp':
      return <LampFloor className="w-4 h-4" />;
    case 'table_lamp':
      return <LampDesk className="w-4 h-4" />;
    case 'monstera_plant':
      return <Sprout className="w-4 h-4" />;
    case 'olive_tree':
      return <Trees className="w-4 h-4" />;
    case 'woven_rug':
      return <Layers className="w-4 h-4" />;
    case 'neon_sign':
      return <Sparkles className="w-4 h-4" />;
    case 'wall_art':
    case 'wall_shelf':
    case 'floor_mirror':
      return <Frame className="w-4 h-4" />;
    default:
      return <Sofa className="w-4 h-4" />;
  }
}

export interface GameHudProps {
  presentation: Presentation;

  /* World / player */
  location: WorldLocation;
  activeWorld: { id: string; name: string; canEdit: boolean } | null;
  roomName: string;
  hallwayFloor: number;
  cityStreet: string;
  playerName: string;
  onlineCount: number;
  wallet: Wallet;
  activeResident: ActiveResident | null;
  canEditRoom: boolean;

  /* Modes */
  viewMode: ViewMode;
  mode: GameMode;
  mood: LightingMood;
  muted: boolean;
  cameraToggle: 'overview' | 'closeup';
  voiceStatus: string;
  voiceTalking: boolean;
  cityMapOpen: boolean;
  dockCollapsed: boolean;
  socialOpen: boolean;
  partyInvites: number;

  /* Edit state */
  items: PlacedItem[];
  historyLength: number;
  editTab: 'catalog' | 'surfaces' | 'presets';
  categoryFilter: 'all' | FurnitureCategory;
  placingCatalogId: string | null;
  placingCatalogItem: FurnitureCatalogItem | null;
  placingColor: string;
  movingUid: string | null;
  selectedItem: PlacedItem | null;
  selectedCatalog: FurnitureCatalogItem | null;
  surfaces: RoomSurfaceConfig;
  activeEmote: EmoteType;

  /* Transient */
  walkHint: string | null;
  npcChat: { speaker: string; message: string } | null;
  proximityPrompt: string | null;

  /* Actions */
  onToggleTravel: () => void;
  onGoCity: () => void;
  onGoSuite: () => void;
  onLeaveWorld: () => void;
  onToggleCityMap: () => void;
  onSetViewMode: (mode: ViewMode) => void;
  onSetMode: (mode: GameMode) => void;
  onSetMood: (mood: LightingMood) => void;
  onToggleAvatar: () => void;
  onCameraToggle: () => void;
  onToggleMute: () => void;
  onToggleVoice: () => void;
  onToggleDock: () => void;
  onOpenSocial: () => void;
  onTriggerEmote: (emote: EmoteType) => void;
  onSetEmoteIdle: () => void;
  onSetEditTab: (tab: 'catalog' | 'surfaces' | 'presets') => void;
  onSetCategory: (category: 'all' | FurnitureCategory) => void;
  onPickCatalog: (item: FurnitureCatalogItem) => void;
  onSetPlacingColor: (hex: string) => void;
  onRecolor: (hex: string) => void;
  onRotate: () => void;
  onCancelPlacement: () => void;
  onMove: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onClear: () => void;
  onApplyPreset: (presetId: string) => void;
  onSetFloor: (id: FloorStyleId) => void;
  onSetWall: (id: WallStyleId) => void;
  onDismissNpc: () => void;
}

/* ------------------------------------------------------------------------- *
 * Shared HUD content
 * ------------------------------------------------------------------------- */

const BrandMark: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div className="flex items-center gap-2 select-none">
    <span className="relative flex h-7 w-7 items-center justify-center rounded-[9px] border border-[#39ff14]/40 bg-[#0f1a12] shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]">
      <DoorOpen className="h-4 w-4 text-[#39ff14]" />
      <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[#39ff14] shadow-[0_0_8px_#39ff14]" />
    </span>
    {!compact && (
      <span className="font-display text-[17px] font-bold leading-none tracking-[-0.02em] text-[#ecffee]">
        Loft<span className="text-[#39ff14]">Life</span>
        <span className="ml-2 hidden align-middle text-[8.5px] font-semibold uppercase tracking-[0.22em] text-[#7e9686] lg:inline">
          live
        </span>
      </span>
    )}
  </div>
);

const PlayerCard: React.FC<{
  name: string;
  onlineCount: number;
  wallet: Wallet;
  compact?: boolean;
  onClick?: () => void;
}> = ({ name, onlineCount, wallet, compact = false, onClick }) => (
  <HudPanel
    tone="panel"
    className={cx('flex items-center gap-2.5', compact ? 'px-2.5 py-1.5' : 'px-3 py-2')}
  >
    <PlayerAvatar name={name} size={compact ? 28 : 34} />
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span className="truncate font-display text-[12.5px] font-semibold leading-none text-white">
          {name || 'You'}
        </span>
        <span className="ll-status-dot" aria-hidden="true" />
      </div>
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#93a89a]">
        <span className="inline-flex items-center gap-1">
          <Users className="h-2.5 w-2.5" /> {onlineCount} online
        </span>
        {!compact && (
          <>
            <span className="opacity-40">·</span>
            <StatChip symbol="元" value={wallet.yuanzi} />
            <StatChip symbol="宝" value={wallet.tongbao} tone="brass" />
          </>
        )}
      </div>
    </div>
    {onClick ? (
      <HudIconButton
        label="Open character studio"
        icon={<User className="h-3.5 w-3.5" />}
        onClick={onClick}
        size="sm"
        className="ml-auto"
      />
    ) : null}
  </HudPanel>
);

const MoodSwitch: React.FC<{ mood: LightingMood; onSetMood: (m: LightingMood) => void }> = ({
  mood,
  onSetMood,
}) => (
  <Segmented
    label="Lighting mood"
    value={mood}
    onChange={onSetMood}
    options={[
      { id: 'morning', label: 'Morning', icon: <Sun className="h-3.5 w-3.5" /> },
      { id: 'golden', label: 'Golden', icon: <Sunset className="h-3.5 w-3.5" /> },
      { id: 'night', label: 'Night', icon: <Moon className="h-3.5 w-3.5" /> },
    ]}
  />
);

const ViewSwitch: React.FC<{ viewMode: ViewMode; onSetViewMode: (v: ViewMode) => void }> = ({
  viewMode,
  onSetViewMode,
}) => (
  <Segmented
    label="Camera view"
    value={viewMode}
    onChange={onSetViewMode}
    options={[
      { id: 'isometric', label: 'Isometric', icon: <Eye className="h-3.5 w-3.5" /> },
      { id: 'play', label: 'Play', icon: <Gamepad2 className="h-3.5 w-3.5" /> },
    ]}
  />
);

const ModeSwitch: React.FC<{ mode: GameMode; onSetMode: (m: GameMode) => void }> = ({
  mode,
  onSetMode,
}) => (
  <Segmented
    label="Room mode"
    value={mode}
    onChange={onSetMode}
    options={[
      { id: 'walk', label: 'Walk', icon: <Footprints className="h-3.5 w-3.5" /> },
      { id: 'edit', label: 'Build', icon: <PencilRuler className="h-3.5 w-3.5" /> },
    ]}
  />
);

const UtilityCluster: React.FC<{
  props: GameHudProps;
  compact?: boolean;
}> = ({ props, compact = false }) => (
  <div className="flex items-center gap-1.5">
    <HudIconButton
      label={
        props.voiceStatus === 'ready'
          ? 'Turn proximity voice off'
          : props.voiceStatus === 'denied'
          ? 'Microphone blocked in this browser'
          : 'Turn on proximity voice'
      }
      icon={
        props.voiceStatus === 'ready' ? (
          <Mic className="h-4 w-4" />
        ) : (
          <MicOff className="h-4 w-4" />
        )
      }
      active={props.voiceStatus === 'ready'}
      onClick={props.onToggleVoice}
    />
    <HudIconButton
      label="Character studio"
      icon={<User className="h-4 w-4" />}
      onClick={props.onToggleAvatar}
    />
    <HudIconButton
      label={props.cameraToggle === 'overview' ? 'Zoom to avatar' : 'Room overview'}
      icon={<Camera className="h-4 w-4" />}
      onClick={props.onCameraToggle}
    />
    <HudIconButton
      label={props.muted ? 'Unmute sound' : 'Mute sound'}
      icon={props.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
      onClick={props.onToggleMute}
    />
    {!compact ? null : null}
  </div>
);

const EmoteStrip: React.FC<{
  props: GameHudProps;
  size?: 'xs' | 'sm';
  showLabels?: boolean;
}> = ({ props, size = 'sm', showLabels = true }) => {
  const entries: { id: EmoteType; label: string; icon: React.ReactNode }[] = [
    { id: 'wave', label: 'Wave', icon: <Hand className="h-3.5 w-3.5" /> },
    { id: 'dance', label: 'Dance', icon: <Music className="h-3.5 w-3.5" /> },
    { id: 'cheer', label: 'Cheer', icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'jump', label: 'Jump', icon: <ArrowUp className="h-3.5 w-3.5" /> },
  ];
  return (
    <div className="flex items-center gap-1.5">
      {entries.map((entry) => (
        <HudButton
          key={entry.id}
          size={size}
          active={props.activeEmote === entry.id}
          onClick={() => props.onTriggerEmote(entry.id)}
          icon={entry.icon}
        >
          {showLabels ? entry.label : null}
        </HudButton>
      ))}
      {props.activeEmote !== 'idle' && props.activeEmote !== 'walk' && (
        <HudButton size={size} variant="ghost" onClick={props.onSetEmoteIdle}>
          Stand
        </HudButton>
      )}
    </div>
  );
};

const travelLabel = (props: GameHudProps) => {
  if (props.activeWorld) return 'Leave world';
  return props.location === 'world' ? `Suite ${PLAYER_SUITE_NUMBER}` : 'Main City';
};

const TravelButton: React.FC<{ props: GameHudProps; size?: 'sm' | 'md'; block?: boolean }> = ({
  props,
  size = 'sm',
  block,
}) =>
  props.activeWorld ? (
    <HudButton size={size} variant="brass" icon={<Home className="h-3.5 w-3.5" />} onClick={props.onLeaveWorld} block={block}>
      Leave {props.activeWorld.name}
    </HudButton>
  ) : (
    <HudButton
      size={size}
      variant={props.location === 'world' ? 'primary' : 'default'}
      icon={props.location === 'world' ? <Home className="h-3.5 w-3.5" /> : <DoorOpen className="h-3.5 w-3.5" />}
      onClick={props.onToggleTravel}
      block={block}
    >
      {travelLabel(props)}
    </HudButton>
  );

function locationTitle(props: GameHudProps): string {
  if (props.activeWorld) {
    return `${props.activeWorld.name}${props.activeWorld.canEdit ? ' · Building' : ' · Visiting'}`;
  }
  if (props.location === 'world') return 'Main City';
  if (props.location === 'lobby') return 'Hotel Lobby';
  if (props.location === 'hallway') return `Floor ${props.hallwayFloor} Hallway`;
  if (props.location === 'resident_room' && props.activeResident) {
    return `${props.activeResident.name}'s Suite ${props.activeResident.roomNumber}`;
  }
  return props.roomName || `Suite ${PLAYER_SUITE_NUMBER}`;
}

function locationSub(props: GameHudProps): string {
  if (props.activeWorld) {
    return `${props.items.length} items · ${props.onlineCount} online`;
  }
  if (props.location === 'world') return props.cityStreet;
  if (props.location === 'lobby') return 'Floor 1 · Concierge & Elevator';
  if (props.location === 'hallway') return `Suites ${props.hallwayFloor}01–${props.hallwayFloor}04`;
  if (props.location === 'resident_room' && props.activeResident) {
    return `Floor ${props.activeResident.floor} · Guest visit`;
  }
  return `Floor 4 · ${props.items.length} items`;
}

const LocationReadout: React.FC<{ props: GameHudProps; compact?: boolean; sub?: boolean }> = ({
  props,
  compact = false,
  sub = true,
}) => (
  <div className="min-w-0">
    <div className="flex items-center gap-2">
      <span
        className={cx(
          'truncate font-display font-semibold leading-none text-white',
          compact ? 'text-[12px]' : 'text-[13.5px]'
        )}
      >
        {locationTitle(props)}
      </span>
      {props.location === 'world' && (
        <HudIconButton
          label="City map"
          icon={<MapIcon className="h-3.5 w-3.5" />}
          active={props.cityMapOpen}
          onClick={props.onToggleCityMap}
          size="sm"
        />
      )}
    </div>
    {sub && (
      <div className="mt-1 flex items-center gap-1.5 text-[10px] text-[#8fa596]">
        <span className="truncate font-mono-tabular">{locationSub(props)}</span>
      </div>
    )}
  </div>
);

/* ------------------------------------------------------------------------- *
 * Edit surfaces
 * ------------------------------------------------------------------------- */

function surfaceHintFor(props: GameHudProps): string {
  if (props.activeEmote === 'dance') return 'Dancing';
  if (props.viewMode === 'play') {
    return 'WASD move · Shift sprint · Space jump · Mouse look · E interact';
  }
  if (props.location === 'world') return 'Click street or WASD · M City Map · E at hotel door';
  if (props.location === 'lobby') return 'Click floor or WASD · North elevator → Floors 2–4';
  if (props.location === 'hallway') return 'Walk to numbered doors · E for keycard or ring';
  if (props.location === 'resident_room' && props.activeResident) {
    return `Press E near ${props.activeResident.name} to chat · West door → hallway`;
  }
  return 'Click floor or WASD · Walk to the west door and press E for keycard';
}

const EditTabs: React.FC<{ props: GameHudProps; compact?: boolean }> = ({ props, compact }) => (
  <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
    {(
      [
        { id: 'catalog' as const, label: compact ? 'Furniture' : 'Furniture', icon: <Sofa className="h-3.5 w-3.5" /> },
        { id: 'surfaces' as const, label: compact ? 'Surfaces' : 'Walls & Floors', icon: <Paintbrush className="h-3.5 w-3.5" /> },
        { id: 'presets' as const, label: 'Layouts', icon: <Layers className="h-3.5 w-3.5" /> },
      ] as const
    ).map((tab) => (
      <HudButton
        key={tab.id}
        size="xs"
        active={props.editTab === tab.id}
        icon={tab.icon}
        onClick={() => props.onSetEditTab(tab.id)}
      >
        {tab.label}
      </HudButton>
    ))}
  </div>
);

const CatalogList: React.FC<{ props: GameHudProps; variant: 'row' | 'grid' }> = ({ props, variant }) => {
  const items = useMemo(
    () =>
      props.categoryFilter === 'all'
        ? FURNITURE_CATALOG
        : FURNITURE_CATALOG.filter((item) => item.category === props.categoryFilter),
    [props.categoryFilter]
  );

  return (
    <div
      className={cx(
        variant === 'row'
          ? 'flex items-center gap-2 overflow-x-auto no-scrollbar pb-1'
          : 'll-inventory-grid ll-scroll max-h-[38vh] overflow-y-auto pr-1'
      )}
    >
      {items.map((item) => {
        const active = props.placingCatalogId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => props.onPickCatalog(item)}
            className={cx(
              'll-furniture-card',
              variant === 'row' && 'min-w-[128px] shrink-0',
              active && 'is-active'
            )}
          >
            <span className="ll-furniture-card__icon">{categoryIcon(item.id)}</span>
            <span className="min-w-0">
              <span className="block truncate text-[11.5px] font-semibold">{item.name}</span>
              <span className="block font-mono-tabular text-[10px] opacity-60">
                {item.size[0]}×{item.size[1]}m{item.sittable ? ' · Sit' : item.interactive ? ' · Use' : ''}
              </span>
            </span>
            <span
              className="ml-auto h-3 w-3 shrink-0 rounded-full border border-black/30"
              style={{ backgroundColor: item.defaultColor }}
            />
          </button>
        );
      })}
    </div>
  );
};

const SurfacePicker: React.FC<{ props: GameHudProps }> = ({ props }) => (
  <div className="grid gap-3 md:grid-cols-2">
    <div className="space-y-1.5">
      <HudLabel>Floor finish</HudLabel>
      <div className="flex flex-wrap gap-1.5">
        {FLOOR_STYLES.map((floor) => (
          <HudButton
            key={floor.id}
            size="xs"
            active={props.surfaces.floor === floor.id}
            onClick={() => props.onSetFloor(floor.id as FloorStyleId)}
          >
            <span
              className="h-3 w-3 rounded-full border border-black/30"
              style={{ backgroundColor: floor.color }}
            />
            {floor.label}
          </HudButton>
        ))}
      </div>
    </div>
    <div className="space-y-1.5">
      <HudLabel>Wall paint</HudLabel>
      <div className="flex flex-wrap gap-1.5">
        {WALL_STYLES.map((wall) => (
          <HudButton
            key={wall.id}
            size="xs"
            active={props.surfaces.wall === wall.id}
            onClick={() => props.onSetWall(wall.id as WallStyleId)}
          >
            <span
              className="h-3 w-3 rounded-full border border-black/30"
              style={{ backgroundColor: wall.color }}
            />
            {wall.label}
          </HudButton>
        ))}
      </div>
    </div>
  </div>
);

const PresetPicker: React.FC<{ props: GameHudProps }> = ({ props }) => (
  <div className="flex flex-wrap gap-2">
    {ROOM_PRESETS.map((preset) => (
      <HudButton
        key={preset.id}
        size="sm"
        active={props.roomName === preset.name}
        onClick={() => props.onApplyPreset(preset.id)}
        trailing={
          <span className="font-mono-tabular text-[10px] opacity-60">
            {preset.items.length} items
          </span>
        }
      >
        {preset.name}
      </HudButton>
    ))}
  </div>
);

const EditSurface: React.FC<{
  props: GameHudProps;
  variant: 'dock' | 'panel' | 'sheet';
}> = ({ props, variant }) => {
  const wide = variant === 'dock';
  return (
    <div className={cx('flex min-h-0 flex-col', wide ? 'gap-2' : 'gap-2.5')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EditTabs props={props} compact={!wide} />
        <div className="flex items-center gap-1.5">
          {wide && (
            <span className="mr-1 hidden items-center gap-1 text-[10px] text-[#7f9587] xl:flex">
              Drag to move <span className="ll-keycap">R</span> rotate <span className="ll-keycap">⌫</span> delete
            </span>
          )}
          <HudButton
            size="xs"
            variant="ghost"
            icon={<Undo2 className="h-3.5 w-3.5" />}
            disabled={props.historyLength === 0}
            onClick={props.onUndo}
          >
            Undo
          </HudButton>
          <HudButton size="xs" variant="danger" icon={<Eraser className="h-3.5 w-3.5" />} onClick={props.onClear}>
            {wide ? 'Clear floor' : 'Clear'}
          </HudButton>
        </div>
      </div>

      {props.editTab === 'catalog' && (
        <>
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {CATEGORY_TABS.map((category) => (
              <HudButton
                key={category.id}
                size="xs"
                variant="ghost"
                active={props.categoryFilter === category.id}
                onClick={() => props.onSetCategory(category.id)}
              >
                {category.label}
              </HudButton>
            ))}
          </div>
          <CatalogList props={props} variant={wide ? 'row' : 'grid'} />
        </>
      )}

      {props.editTab === 'surfaces' && <SurfacePicker props={props} />}
      {props.editTab === 'presets' && <PresetPicker props={props} />}
    </div>
  );
};

const PlacementBar: React.FC<{ props: GameHudProps }> = ({ props }) => {
  const movingName = props.items.find((item) => item.uid === props.movingUid)?.catalogId;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 px-1 pt-2">
      <div className="flex min-w-0 items-center gap-2 text-[11px]">
        <span className="font-semibold text-white">
          {props.movingUid
            ? `Moving ${movingName ? movingName.replace(/_/g, ' ') : 'item'}`
            : `Placing ${props.placingCatalogItem?.name ?? ''}`}
        </span>
        <span className="hidden text-[#8fa596] sm:inline">
          {props.placingCatalogItem?.layer === 'wall' && !props.movingUid
            ? 'Tap the north or west wall'
            : 'Tap a floor tile'}
        </span>
      </div>
      <div className="flex items-center gap-1.5">
        {props.placingCatalogItem && props.placingCatalogItem.colors.length > 0 && (
          <div className="flex items-center gap-1 pr-1.5">
            {props.placingCatalogItem.colors.map((color) => (
              <button
                key={color.hex}
                type="button"
                title={color.label}
                aria-label={`Colour ${color.label}`}
                onClick={() => props.onSetPlacingColor(color.hex)}
                className={cx('ll-swatch', props.placingColor === color.hex && 'is-active')}
                style={{ backgroundColor: color.hex }}
              />
            ))}
          </div>
        )}
        {(props.placingCatalogItem?.layer !== 'wall' || props.movingUid) && (
          <HudButton size="xs" variant="primary" icon={<RotateCw className="h-3.5 w-3.5" />} onClick={props.onRotate}>
            Rotate
          </HudButton>
        )}
        <HudButton size="xs" variant="ghost" icon={<X className="h-3.5 w-3.5" />} onClick={props.onCancelPlacement}>
          Cancel
        </HudButton>
      </div>
    </div>
  );
};

const SelectionBar: React.FC<{ props: GameHudProps }> = ({ props }) => {
  if (!props.selectedItem || !props.selectedCatalog) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 px-1 pt-2">
      <div className="flex items-center gap-2 text-[11px]">
        <span className="font-semibold text-white">{props.selectedCatalog.name}</span>
        <span className="font-mono-tabular text-[#39ff14]">
          {props.selectedCatalog.size[0]}×{props.selectedCatalog.size[1]}m
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1 pr-1.5">
          {props.selectedCatalog.colors.map((color) => (
            <button
              key={color.hex}
              type="button"
              title={color.label}
              aria-label={`Recolour ${color.label}`}
              onClick={() => props.onRecolor(color.hex)}
              className={cx('ll-swatch', props.selectedItem?.color === color.hex && 'is-active')}
              style={{ backgroundColor: color.hex }}
            />
          ))}
        </div>
        <HudButton size="xs" icon={<Move className="h-3.5 w-3.5" />} onClick={props.onMove}>
          Move
        </HudButton>
        {props.selectedCatalog.layer !== 'wall' && (
          <HudButton size="xs" icon={<RotateCw className="h-3.5 w-3.5" />} onClick={props.onRotate}>
            Rotate
          </HudButton>
        )}
        <HudButton size="xs" icon={<Copy className="h-3.5 w-3.5" />} onClick={props.onDuplicate}>
          Copy
        </HudButton>
        <HudButton size="xs" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={props.onDelete}>
          Delete
        </HudButton>
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Transient HUD messages
 * ------------------------------------------------------------------------- */

const TransientLayer: React.FC<{
  props: GameHudProps;
  hintTop: number;
  promptBottom: number;
  npcBottom: number;
  align?: 'center' | 'left';
}> = ({ props, hintTop, promptBottom, npcBottom, align = 'center' }) => {
  const horizontal =
    align === 'left'
      ? 'left-[calc(86px+var(--ll-safe-left))] right-3 justify-start'
      : 'left-1/2 -translate-x-1/2';
  return (
    <>
      {props.walkHint && (
        <div
          className={cx('pointer-events-none fixed z-30 flex', horizontal)}
          style={{ top: hintTop }}
          role="status"
          aria-live="polite"
        >
          <div className="ll-hint max-w-[min(560px,88vw)]">
            <span className="ll-status-dot" />
            <span className="line-clamp-2">{props.walkHint}</span>
          </div>
        </div>
      )}

      {props.proximityPrompt && (
        <div
          className={cx('pointer-events-none fixed z-30 flex', horizontal)}
          style={{ bottom: promptBottom }}
        >
          <div className="ll-prompt">{props.proximityPrompt}</div>
        </div>
      )}

      {props.npcChat && (
        <div
          className={cx('fixed z-40 w-[min(480px,92vw)]', horizontal)}
          style={{ bottom: npcBottom }}
        >
          <div className="ll-panel flex items-start gap-3 px-3.5 py-2.5">
            <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#39ff14]" />
            <div className="min-w-0 text-[11.5px] leading-relaxed">
              <span className="mr-1.5 font-semibold text-[#39ff14]">{props.npcChat.speaker}</span>
              <span className="text-[#dbe9de]">{props.npcChat.message}</span>
            </div>
            <HudIconButton
              label="Dismiss dialogue"
              icon={<X className="h-3.5 w-3.5" />}
              size="sm"
              onClick={props.onDismissNpc}
              className="ml-auto"
            />
          </div>
        </div>
      )}
    </>
  );
};

/* ------------------------------------------------------------------------- *
 * Navigation
 * ------------------------------------------------------------------------- */

interface NavEntry {
  id: string;
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  badge?: number;
  onClick: () => void;
  disabled?: boolean;
  title?: string;
}

function useHudNav(props: GameHudProps): NavEntry[] {
  return [
    {
      id: 'suite',
      label: 'Suite',
      icon: <Home className="h-[18px] w-[18px]" />,
      active: props.location !== 'world',
      onClick: props.onGoSuite,
      title: 'Return to your suite',
    },
    {
      id: 'city',
      label: 'City',
      icon: <Globe2 className="h-[18px] w-[18px]" />,
      active: props.location === 'world',
      onClick: props.onGoCity,
      title: 'Main City',
    },
    {
      id: 'build',
      label: 'Build',
      icon: <PencilRuler className="h-[18px] w-[18px]" />,
      active: props.mode === 'edit',
      disabled: !props.canEditRoom,
      onClick: () => props.onSetMode(props.mode === 'edit' ? 'walk' : 'edit'),
      title: props.canEditRoom ? 'Furnish this room' : 'Building is available in your own suite',
    },
    {
      id: 'chat',
      label: 'Chat',
      icon: <MessageCircle className="h-[18px] w-[18px]" />,
      active: props.socialOpen,
      badge: props.partyInvites,
      onClick: props.onOpenSocial,
    },
    {
      id: 'avatar',
      label: 'Look',
      icon: <User className="h-[18px] w-[18px]" />,
      onClick: props.onToggleAvatar,
      title: 'Character studio & wardrobe',
    },
    {
      id: 'more',
      label: 'More',
      icon: <Settings2 className="h-[18px] w-[18px]" />,
      onClick: () => undefined,
    },
  ];
}

const NavRail: React.FC<{
  entries: NavEntry[];
  onMore: () => void;
  className?: string;
  showLabels?: boolean;
}> = ({ entries, onMore, className, showLabels = true }) => (
  <HudPanel className={cx('ll-rail', className, className?.includes('fixed') && 'll-fixed')}>
    {entries.map((entry) => (
      <button
        key={entry.id}
        type="button"
        className="ll-rail-btn"
        data-active={entry.active ? 'true' : 'false'}
        disabled={entry.disabled}
        title={entry.title ?? entry.label}
        onClick={entry.id === 'more' ? onMore : entry.onClick}
      >
        {entry.icon}
        {showLabels && <span>{entry.label}</span>}
        {entry.badge ? <span className="ll-rail__badge">{entry.badge}</span> : null}
      </button>
    ))}
  </HudPanel>
);

const TabBar: React.FC<{ entries: NavEntry[]; onMore: () => void }> = ({ entries, onMore }) => (
  <nav className="ll-tabbar" aria-label="Game navigation">
    {entries.map((entry) => (
      <button
        key={entry.id}
        type="button"
        className="ll-tab"
        data-active={entry.active ? 'true' : 'false'}
        disabled={entry.disabled}
        title={entry.title ?? entry.label}
        onClick={entry.id === 'more' ? onMore : entry.onClick}
      >
        {entry.icon}
        <span>{entry.label}</span>
        {entry.badge ? <span className="ll-tab__badge">{entry.badge}</span> : null}
      </button>
    ))}
  </nav>
);

const MenuTile: React.FC<{
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  hint?: string;
}> = ({ label, icon, active, onClick, disabled, hint }) => (
  <button
    type="button"
    className="ll-btn ll-btn--md ll-menu-tile"
    data-active={active ? 'true' : 'false'}
    onClick={onClick}
    disabled={disabled}
    title={hint ?? label}
  >
    <span className="ll-menu-tile__icon">{icon}</span>
    <span className="ll-menu-tile__label">{label}</span>
  </button>
);

const MoreSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  props: GameHudProps;
  side: 'bottom' | 'left' | 'right';
}> = ({ open, onClose, props, side }) => (
  <HudSheet
    open={open}
    onClose={onClose}
    title="Game menu"
    subtitle={`${locationTitle(props)} · ${locationSub(props)}`}
    side={side}
  >
    <div className="space-y-4">
      <section className="space-y-2">
        <HudLabel>Camera & movement</HudLabel>
        <div className="flex flex-wrap items-center gap-2">
          <ViewSwitch viewMode={props.viewMode} onSetViewMode={props.onSetViewMode} />
          <HudButton
            size="sm"
            icon={<Camera className="h-3.5 w-3.5" />}
            onClick={props.onCameraToggle}
          >
            {props.cameraToggle === 'overview' ? 'Zoom to avatar' : 'Room overview'}
          </HudButton>
        </div>
      </section>

      <section className="space-y-2">
        <HudLabel>Lighting</HudLabel>
        <MoodSwitch mood={props.mood} onSetMood={props.onSetMood} />
      </section>

      <section className="space-y-2">
        <HudLabel>Character & social</HudLabel>
        <div className="grid grid-cols-2 gap-2">
          <MenuTile
            label="Character"
            icon={<User className="h-4 w-4" />}
            onClick={() => {
              onClose();
              props.onToggleAvatar();
            }}
          />
          <MenuTile
            label="Community"
            icon={<MessageCircle className="h-4 w-4" />}
            onClick={() => {
              onClose();
              props.onOpenSocial();
            }}
          />
          <MenuTile
            label={props.muted ? 'Unmute' : 'Mute'}
            icon={props.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            onClick={props.onToggleMute}
          />
          <MenuTile
            label={props.voiceStatus === 'ready' ? 'Voice on' : 'Voice chat'}
            icon={props.voiceStatus === 'ready' ? <Mic className="h-4 w-4" /> : <MicOff className="h-4 w-4" />}
            active={props.voiceStatus === 'ready'}
            onClick={props.onToggleVoice}
          />
        </div>
      </section>

      <section className="space-y-2">
        <HudLabel>Travel</HudLabel>
        <div className="grid grid-cols-2 gap-2">
          <MenuTile
            label={props.location === 'world' ? 'My suite' : 'Main City'}
            icon={<DoorOpen className="h-4 w-4" />}
            active={props.location === 'world'}
            onClick={() => {
              onClose();
              props.onToggleTravel();
            }}
          />
          <MenuTile
            label="City map"
            icon={<MapIcon className="h-4 w-4" />}
            active={props.cityMapOpen}
            disabled={props.location !== 'world'}
            onClick={() => {
              onClose();
              props.onToggleCityMap();
            }}
            hint={props.location === 'world' ? 'Open the city map' : 'Available in Main City'}
          />
          {props.activeWorld ? (
            <MenuTile
              label="Leave world"
              icon={<Home className="h-4 w-4" />}
              onClick={() => {
                onClose();
                props.onLeaveWorld();
              }}
            />
          ) : null}
        </div>
      </section>

      <section className="space-y-2">
        <HudLabel>Controls</HudLabel>
        <p className="rounded-xl border border-white/8 bg-black/25 px-3 py-2 text-[10.5px] leading-relaxed text-[#8fa596]">
          {props.presentation.isDesktop
            ? 'WASD to move · Shift sprint · Space jump · Mouse look · E interact · V view · H hud'
            : 'Move stick to walk · drag the world to look · hand to interact · mic for push-to-talk'}
        </p>
      </section>

      {props.canEditRoom && (
        <section className="space-y-2">
          <HudLabel>Room</HudLabel>
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-black/25 px-3 py-2">
            <div className="min-w-0">
              <div className="text-[11.5px] font-semibold text-white">{props.roomName}</div>
              <div className="text-[10px] text-[#8fa596]">{props.items.length} pieces placed</div>
            </div>
            <HudButton
              size="sm"
              variant={props.mode === 'edit' ? 'primary' : 'default'}
              icon={<PencilRuler className="h-3.5 w-3.5" />}
              active={props.mode === 'edit'}
              onClick={() => {
                onClose();
                props.onSetMode(props.mode === 'edit' ? 'walk' : 'edit');
              }}
            >
              {props.mode === 'edit' ? 'Editing' : 'Edit room'}
            </HudButton>
          </div>
        </section>
      )}
    </div>
  </HudSheet>
);

/* ------------------------------------------------------------------------- *
 * Desktop browser layout
 * ------------------------------------------------------------------------- */

const DesktopBrowserHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div className="ll-hud-layer" data-shell="desktop-browser">
      {/* Top command bar */}
      <div className="ll-hud-top flex items-start justify-between gap-3 px-4">
        <HudPanel className="flex max-w-[46vw] items-center gap-3 px-3.5 py-2.5">
          <BrandMark />
          <span className="h-8 w-px bg-white/10" aria-hidden="true" />
          <LocationReadout props={props} />
        </HudPanel>

        {/* Two deliberate rows: scene travel/camera on top, session tools below */}
        <div className="flex flex-col items-end gap-2">
          <HudPanel className="flex items-center gap-2 px-2 py-1.5">
            <TravelButton props={props} />
            <span className="h-6 w-px bg-white/10" aria-hidden="true" />
            <ViewSwitch viewMode={props.viewMode} onSetViewMode={props.onSetViewMode} />
            <span className="h-6 w-px bg-white/10" aria-hidden="true" />
            <MoodSwitch mood={props.mood} onSetMood={props.onSetMood} />
          </HudPanel>
          <HudPanel className="flex items-center gap-1.5 px-1.5 py-1">
            <UtilityCluster props={props} />
            <span className="h-5 w-px bg-white/10" aria-hidden="true" />
            <StatChip symbol="元" value={props.wallet.yuanzi} />
            <StatChip symbol="宝" value={props.wallet.tongbao} tone="brass" />
          </HudPanel>
        </div>
      </div>

      {/* Character card sits bottom-left, keeping the centre of the screen clear */}
      <div className="fixed bottom-4 left-4 z-30">
        <PlayerCard
          name={props.playerName}
          onlineCount={props.onlineCount}
          wallet={props.wallet}
          onClick={props.onToggleAvatar}
        />
      </div>

      <TransientLayer props={props} hintTop={82} promptBottom={196} npcBottom={232} />

      {/* Bottom command dock */}
      <div
        className="fixed bottom-4 z-30 flex justify-center"
        style={{
          left: 304,
          right: props.socialOpen ? 390 : 16,
          display: props.socialOpen && props.presentation.width < 1240 ? 'none' : undefined,
        }}
      >
        <div className="w-full max-w-[1000px]">
          <div className="flex justify-center">
            <HudButton
              size="xs"
              variant="ghost"
              onClick={props.onToggleDock}
              icon={
                props.dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />
              }
              className="ll-float mb-1"
            >
              {props.dockCollapsed ? 'Show controls' : 'Hide controls'}
            </HudButton>
          </div>

          {!props.dockCollapsed && (
            <HudPanel className="overflow-hidden">
              {showEdit ? (
                <div className="space-y-2 px-3 pb-2.5 pt-3">
                  <EditSurface props={props} variant="dock" />
                  {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <HudLabel className="mr-1">Emotes</HudLabel>
                    <EmoteStrip props={props} />
                  </div>
                  <div className="flex items-center gap-2.5">
                    {props.location === 'room' && props.canEditRoom && (
                      <ModeSwitch mode={props.mode} onSetMode={props.onSetMode} />
                    )}
                    <span className="hidden max-w-[280px] truncate text-[10.5px] text-[#8fa596] xl:inline">
                      {surfaceHintFor(props)}
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 text-[10.5px] text-[#8fa596] lg:flex">
                      <span className="ll-keycap">H</span> hud
                      <span className="ll-keycap">V</span> view
                      {props.location === 'world' && <span className="ll-keycap">M</span>}
                    </span>
                  </div>
                </div>
              )}
            </HudPanel>
          )}
        </div>
      </div>

      {/* Left navigation rail is intentionally minimal on desktop: the command
          bar carries most actions, the rail gives direct scene travel. */}
      <NavRail
        entries={nav.filter((entry) => ['suite', 'city', 'build', 'chat'].includes(entry.id))}
        onMore={() => setMoreOpen(true)}
        className="fixed left-4 top-1/2 z-30 w-[72px] -translate-y-1/2"
        showLabels
      />

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="left" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Desktop application layout
 * ------------------------------------------------------------------------- */

const DesktopAppHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const { fullscreen, toggle } = useFullscreen();
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div
      className="ll-hud-layer"
      data-shell="desktop-app"
      data-density={props.presentation.density}
      style={
        {
          '--ll-hud-scale': props.presentation.density === 'compact' ? 0.94 : 1,
        } as React.CSSProperties
      }
    >
      {/* Installed application title bar */}
      <header className="ll-appbar">
        <BrandMark />
        <span className="hidden items-center gap-1.5 text-[10.5px] text-[#8fa596] sm:flex">
          <span className="ll-status-dot" />
          {locationTitle(props)}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-[#8fa596] lg:flex">
            <span className="ll-status-dot" />
            {props.onlineCount} online
          </span>
          <button
            type="button"
            className="ll-window-btn"
            onClick={toggle}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title={fullscreen ? 'Windowed mode' : 'Fullscreen gameplay'}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Scene toolbar. The docked chat column pushes it rather than covering it. */}
      <div
        className="flex items-start justify-between gap-3 px-3 pt-3 transition-[padding] duration-200"
        style={{ paddingRight: props.socialOpen ? 382 : 12 }}
      >
        <div className="flex items-center gap-2">
          <PlayerCard name={props.playerName} onlineCount={props.onlineCount} wallet={props.wallet} onClick={props.onToggleAvatar} />
          <HudPanel className="hidden items-center gap-2 px-3 py-2 2xl:flex">
            <LocationReadout props={props} compact />
          </HudPanel>
        </div>
        <div
          className="flex flex-col items-end gap-2"
          style={{ display: props.socialOpen ? 'none' : undefined }}
        >
          <HudPanel className="flex items-center gap-2 px-2 py-1.5">
            <TravelButton props={props} />
            <span className="h-6 w-px bg-white/10" aria-hidden="true" />
            <ViewSwitch viewMode={props.viewMode} onSetViewMode={props.onSetViewMode} />
            <span className="h-6 w-px bg-white/10" aria-hidden="true" />
            <MoodSwitch mood={props.mood} onSetMood={props.onSetMood} />
          </HudPanel>
          <HudPanel className="flex items-center gap-1.5 px-1.5 py-1">
            <UtilityCluster props={props} />
            <span className="h-5 w-px bg-white/10" aria-hidden="true" />
            <StatChip symbol="元" value={props.wallet.yuanzi} />
            <StatChip symbol="宝" value={props.wallet.tongbao} tone="brass" />
          </HudPanel>
        </div>
      </div>

      <TransientLayer props={props} hintTop={104} promptBottom={196} npcBottom={230} />

      {/* Left scene rail */}
      <NavRail
        entries={nav.filter((entry) => ['suite', 'city', 'build', 'chat'].includes(entry.id))}
        onMore={() => setMoreOpen(true)}
        className="fixed left-3 top-1/2 z-30 w-[74px] -translate-y-1/2"
      />

      {/* Docked chat column leaves room for the world; the dock shifts left. */}
      <div
        className="fixed bottom-3 z-30 flex justify-center transition-[right] duration-200"
        style={{
          left: 96,
          right: props.socialOpen ? 380 : 12,
          display: props.socialOpen && props.presentation.width < 1180 ? 'none' : undefined,
        }}
      >
        <div className="w-full max-w-[980px]">
          <div className="flex justify-center">
            <HudButton
              size="xs"
              variant="ghost"
              onClick={props.onToggleDock}
              icon={props.dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              className="ll-float mb-1"
            >
              {props.dockCollapsed ? 'Show controls' : 'Hide controls'}
            </HudButton>
          </div>
          {!props.dockCollapsed && (
            <HudPanel className="overflow-hidden">
              {showEdit ? (
                <div className="space-y-2 px-3 pb-2.5 pt-3">
                  <EditSurface props={props} variant="dock" />
                  {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <HudLabel className="mr-1">Emotes</HudLabel>
                    <EmoteStrip props={props} />
                  </div>
                  <div className="flex items-center gap-2.5">
                    {props.location === 'room' && props.canEditRoom && (
                      <ModeSwitch mode={props.mode} onSetMode={props.onSetMode} />
                    )}
                    <span className="hidden max-w-[240px] truncate text-[10.5px] text-[#8fa596] xl:inline">
                      {surfaceHintFor(props)}
                    </span>
                    <span className="hidden shrink-0 items-center gap-1 text-[10.5px] text-[#8fa596] lg:flex">
                      <span className="ll-keycap">H</span> hud
                      <span className="ll-keycap">V</span> view
                    </span>
                  </div>
                </div>
              )}
            </HudPanel>
          )}
        </div>
      </div>

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="left" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Tablet landscape layout
 * ------------------------------------------------------------------------- */

const TabletLandscapeHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div className="ll-hud-layer" data-shell="tablet-landscape">
      <div className="ll-hud-top flex items-start justify-between gap-3 ll-safe-x">
        <HudPanel className="flex items-center gap-2.5 px-3 py-2">
          <BrandMark />
          <span className="h-7 w-px bg-white/10" />
          <LocationReadout props={props} />
        </HudPanel>
        <HudPanel className="flex items-center gap-2 px-2 py-1.5">
          <StatChip symbol="元" value={props.wallet.yuanzi} />
          <StatChip symbol="宝" value={props.wallet.tongbao} tone="brass" />
          <span className="h-5 w-px bg-white/10" />
          <TravelButton props={props} />
        </HudPanel>
      </div>

      <NavRail
        entries={nav}
        onMore={() => setMoreOpen(true)}
        className="fixed left-3 top-1/2 z-30 w-[78px] -translate-y-1/2"
      />

      <TransientLayer props={props} hintTop={84} promptBottom={168} npcBottom={196} align="left" />

      {/* Bottom dock centred in the space between the rails */}
      <div
        className="fixed bottom-3 z-30 flex flex-col items-center transition-[right] duration-200"
        style={{ left: 250, right: props.socialOpen ? 390 : 250, display: props.socialOpen ? 'none' : undefined }}
      >
        <div className="w-full max-w-[720px]">
        <HudPanel className="overflow-hidden">
          {showEdit ? (
            <div className="space-y-2 px-3 pb-2.5 pt-3">
              <EditSurface props={props} variant="dock" />
              {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
            </div>
          ) : (
            <div className="space-y-2 px-3 py-2.5">
              <div className="flex items-center justify-between gap-3">
                <EmoteStrip props={props} size="xs" />
                <span className="hidden max-w-[46%] truncate text-[10px] text-[#8fa596] lg:inline">
                  {surfaceHintFor(props)}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="ll-label">View</span>
                <div className="flex items-center gap-2">
                  <ViewSwitch viewMode={props.viewMode} onSetViewMode={props.onSetViewMode} />
                  {props.location === 'room' && props.canEditRoom && (
                    <ModeSwitch mode={props.mode} onSetMode={props.onSetMode} />
                  )}
                </div>
              </div>
            </div>
          )}
        </HudPanel>
        </div>
      </div>

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="right" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Tablet portrait layout
 * ------------------------------------------------------------------------- */

const TabletPortraitHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div className="ll-hud-layer" data-shell="tablet-portrait">
      <div className="ll-hud-top px-3">
        <HudPanel className="flex items-center justify-between gap-2 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark />
            <span className="h-7 w-px bg-white/10" />
            <LocationReadout props={props} compact />
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <StatChip symbol="元" value={props.wallet.yuanzi} />
            <StatChip symbol="宝" value={props.wallet.tongbao} tone="brass" />
            <HudIconButton label="More options" icon={<Settings2 className="h-4 w-4" />} onClick={() => setMoreOpen(true)} />
          </div>
        </HudPanel>
      </div>

      <NavRail
        entries={nav}
        onMore={() => setMoreOpen(true)}
        className="fixed left-3 top-1/2 z-30 w-[80px] -translate-y-1/2"
      />

      {/* Scene card floats on the right; chat opens over it as a docked column. */}
      <div className="fixed right-3 top-24 z-30 w-[248px] space-y-2">
        <PlayerCard
          name={props.playerName}
          onlineCount={props.onlineCount}
          wallet={props.wallet}
          compact
          onClick={props.onToggleAvatar}
        />
        <HudPanel className="space-y-2 px-2.5 py-2">
          <HudLabel>View</HudLabel>
          <ViewSwitch viewMode={props.viewMode} onSetViewMode={props.onSetViewMode} />
          <MoodSwitch mood={props.mood} onSetMood={props.onSetMood} />
          <TravelButton props={props} block />
        </HudPanel>
      </div>

      <TransientLayer props={props} hintTop={76} promptBottom={220} npcBottom={248} align="left" />

      <div
        className="fixed bottom-3 left-1/2 z-30 w-[min(430px,calc(100vw-364px))] -translate-x-1/2"
        style={{ display: props.socialOpen ? 'none' : undefined }}
      >
        <HudPanel className="overflow-hidden">
          {showEdit ? (
            <div className="space-y-2 px-3 pb-2.5 pt-3">
              <EditSurface props={props} variant="sheet" />
              {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
            </div>
          ) : (
            <div className="space-y-2 px-3 py-2.5">
              <div className="flex items-center justify-between gap-2">
                <EmoteStrip props={props} size="sm" showLabels={false} />
                <div className="flex items-center gap-1.5">
                  {props.location === 'room' && props.canEditRoom && (
                    <HudButton
                      size="xs"
                      variant={props.mode === 'edit' ? 'primary' : 'default'}
                      icon={<PencilRuler className="h-3.5 w-3.5" />}
                      active={props.mode === 'edit'}
                      onClick={() => props.onSetMode(props.mode === 'edit' ? 'walk' : 'edit')}
                    >
                      Build
                    </HudButton>
                  )}
                  <HudIconButton
                    label="City map"
                    icon={<MapIcon className="h-4 w-4" />}
                    disabled={props.location !== 'world'}
                    active={props.cityMapOpen}
                    onClick={props.onToggleCityMap}
                  />
                </div>
              </div>
              <p className="truncate text-[10px] text-[#8fa596]">{surfaceHintFor(props)}</p>
            </div>
          )}
        </HudPanel>
      </div>

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="right" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Mobile portrait layout
 * ------------------------------------------------------------------------- */

const MobilePortraitHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div className="ll-hud-layer" data-shell="mobile-portrait">
      {/* Compact status strip */}
      <div className="ll-hud-top ll-safe-x">
        <HudPanel className="flex items-center gap-2 px-2 py-1.5">
          <BrandMark />
          <span className="h-6 w-px shrink-0 bg-white/10" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-display text-[12px] font-semibold leading-none text-white">
                {locationTitle(props)}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] text-[#8fa596]">
              <span className="ll-status-dot" />
              <span className="truncate font-mono-tabular">{locationSub(props)}</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <StatChip symbol="元" value={props.wallet.yuanzi} />
            <HudIconButton
              label="More options"
              icon={<Settings2 className="h-4 w-4" />}
              onClick={() => setMoreOpen(true)}
              size="sm"
            />
          </div>
        </HudPanel>
      </div>

      {/* Contextual mode chip */}
      <div className="pointer-events-none fixed left-1/2 top-[calc(60px+var(--ll-safe-top))] z-30 flex -translate-x-1/2 items-center gap-1.5">
        {props.location === 'room' && props.canEditRoom && (
          <button
            type="button"
            className="ll-btn ll-btn--xs ll-float pointer-events-auto"
            data-active={props.mode === 'edit' ? 'true' : 'false'}
            onClick={() => props.onSetMode(props.mode === 'edit' ? 'walk' : 'edit')}
          >
            <PencilRuler className="h-3.5 w-3.5" />
            {props.mode === 'edit' ? 'Editing' : 'Walk'}
          </button>
        )}
        <button
          type="button"
          className="ll-btn ll-btn--xs ll-float pointer-events-auto"
          onClick={() => props.onSetViewMode(props.viewMode === 'play' ? 'isometric' : 'play')}
        >
          {props.viewMode === 'play' ? <Gamepad2 className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {props.viewMode === 'play' ? 'Play view' : 'Iso view'}
        </button>
        {props.location === 'world' && (
          <button
            type="button"
            className="ll-btn ll-btn--xs ll-float pointer-events-auto"
            data-active={props.cityMapOpen ? 'true' : 'false'}
            onClick={props.onToggleCityMap}
          >
            <MapIcon className="h-3.5 w-3.5" />
            Map
          </button>
        )}
      </div>

      <TransientLayer props={props} hintTop={96} promptBottom={showEdit ? 300 : 214} npcBottom={showEdit ? 320 : 232} />

      {/* Bottom stack: contextual edit sheet above the tab bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 flex flex-col">
        {showEdit && (
          <div className="ll-panel ll-panel--flush max-h-[44dvh] overflow-hidden rounded-t-[20px] border-b-0 px-3 pb-2 pt-2.5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="ll-status-dot" />
                <span className="font-display text-[12px] font-semibold text-white">Room studio</span>
              </div>
              <HudIconButton
                label="Finish editing"
                icon={<X className="h-4 w-4" />}
                onClick={() => props.onSetMode('walk')}
                size="sm"
              />
            </div>
            <div className="ll-scroll max-h-[34dvh] space-y-2 overflow-y-auto">
              <EditSurface props={props} variant="sheet" />
              {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
            </div>
          </div>
        )}
        <TabBar entries={nav} onMore={() => setMoreOpen(true)} />
      </div>

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="bottom" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Mobile landscape layout
 * ------------------------------------------------------------------------- */

const MobileLandscapeHud: React.FC<ShellProps> = ({ props, moreOpen, setMoreOpen }) => {
  const nav = useHudNav(props);
  const showEdit = props.mode === 'edit' && props.canEditRoom;
  const placementOpen = Boolean(props.placingCatalogItem || props.movingUid);

  return (
    <div className="ll-hud-layer" data-shell="mobile-landscape" data-density="compact">
      {/* Slim top bar: the world keeps the vertical space */}
      <div className="ll-hud-top flex items-start justify-between gap-2 ll-safe-x">
        <HudPanel className="flex min-w-0 shrink items-center gap-2 px-2.5 py-1.5">
          <BrandMark />
          <div className="min-w-0 max-w-[38vw]">
            <div className="truncate font-display text-[11.5px] font-semibold leading-none text-white">
              {locationTitle(props)}
            </div>
            <div className="mt-0.5 truncate text-[9px] font-mono-tabular text-[#8fa596]">{locationSub(props)}</div>
          </div>
        </HudPanel>

        <div className="flex shrink-0 items-center gap-1">
          <StatChip symbol="元" value={props.wallet.yuanzi} />
          <HudIconButton label="More options" icon={<Settings2 className="h-4 w-4" />} onClick={() => setMoreOpen(true)} size="sm" />
        </div>
      </div>

      {/* Left rail: navigation lives on the thumb edge, not in a bottom bar */}
      <div className="fixed bottom-2 left-2 top-14 z-30 flex flex-col items-center justify-center gap-1">
        <HudPanel className="ll-rail w-[54px] !gap-1 !p-1">
          {nav
            .filter((entry) => ['suite', 'city', 'build', 'chat'].includes(entry.id))
            .map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="ll-rail-btn !px-0 !py-2"
                data-active={entry.active ? 'true' : 'false'}
                disabled={entry.disabled}
                title={entry.title ?? entry.label}
                aria-label={entry.label}
                onClick={entry.onClick}
              >
                {entry.icon}
                {entry.badge ? <span className="ll-rail__badge">{entry.badge}</span> : null}
              </button>
            ))}
        </HudPanel>
        <div className="flex flex-col gap-1">
          <HudIconButton label="Character studio" icon={<User className="h-4 w-4" />} onClick={props.onToggleAvatar} size="sm" />
          <HudIconButton
            label={props.muted ? 'Unmute' : 'Mute'}
            icon={props.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            onClick={props.onToggleMute}
            size="sm"
          />
        </div>
      </div>

      <TransientLayer props={props} hintTop={58} promptBottom={96} npcBottom={112} align="left" />

      {/* Walk: a compact emote strip along the bottom. Edit: a dedicated left
          studio panel that uses the horizontal space instead of a bottom sheet. */}
      {showEdit ? (
        <div className="fixed bottom-3 left-[76px] top-auto z-30 w-[min(400px,44vw)]">
          <HudPanel className="px-3 pb-2.5 pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="font-display text-[12px] font-semibold text-white">Room studio</span>
              <HudIconButton label="Finish editing" icon={<X className="h-4 w-4" />} onClick={() => props.onSetMode('walk')} size="sm" />
            </div>
            <EditSurface props={props} variant="panel" />
            {placementOpen ? <PlacementBar props={props} /> : <SelectionBar props={props} />}
          </HudPanel>
        </div>
      ) : (
        <div className="fixed bottom-2 left-1/2 z-30 -translate-x-1/2">
          <HudPanel className="flex items-center gap-2 px-2 py-1.5">
            <EmoteStrip props={props} size="xs" showLabels={false} />
            <span className="h-6 w-px bg-white/10" />
            <HudButton size="xs" variant="ghost" onClick={() => props.onSetViewMode(props.viewMode === 'play' ? 'isometric' : 'play')}>
              {props.viewMode === 'play' ? 'Play view' : 'Isometric'}
            </HudButton>
            {props.location === 'room' && props.canEditRoom && (
              <HudButton size="xs" variant="ghost" icon={<PencilRuler className="h-3.5 w-3.5" />} onClick={() => props.onSetMode('edit')}>
                Build
              </HudButton>
            )}
          </HudPanel>
        </div>
      )}

      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} props={props} side="right" />
    </div>
  );
};

/* ------------------------------------------------------------------------- *
 * Entry point
 * ------------------------------------------------------------------------- */

/** Menu state lives above the shells so a rotation keeps it open. */
interface ShellProps {
  props: GameHudProps;
  moreOpen: boolean;
  setMoreOpen: (open: boolean) => void;
}

export const GameHud: React.FC<GameHudProps> = (props) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const shellProps = { props, moreOpen, setMoreOpen };
  switch (props.presentation.mode) {
    case 'mobile-portrait':
      return <MobilePortraitHud {...shellProps} />;
    case 'mobile-landscape':
      return <MobileLandscapeHud {...shellProps} />;
    case 'tablet-portrait':
      return <TabletPortraitHud {...shellProps} />;
    case 'tablet-landscape':
      return <TabletLandscapeHud {...shellProps} />;
    case 'desktop-app':
      return <DesktopAppHud {...shellProps} />;
    default:
      return <DesktopBrowserHud {...shellProps} />;
  }
};
