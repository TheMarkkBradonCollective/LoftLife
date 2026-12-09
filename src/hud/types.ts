import type React from 'react';
import type {
  EmoteType,
  FurnitureCategory,
  LightingMood,
  RoomSurfaceConfig,
  ViewMode,
} from '../game/types';
import type { CreatorCategoryId } from '../game/creatorLibrary';

export type HudState = 'exploration' | 'nearby' | 'social' | 'chat' | 'vehicle' | 'editing' | 'menu';

export type HudPresentation =
  | 'mobile-portrait'
  | 'mobile-landscape'
  | 'tablet-portrait'
  | 'tablet-landscape'
  | 'desktop-browser'
  | 'desktop-app';

export type SocialIntent = 'chat' | 'people' | 'messages';

/** A single control in the HUD. Every control performs its real game action. */
export interface HudAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
  pressed?: boolean;
  disabled?: boolean;
  loading?: boolean;
  tone?: 'default' | 'brand' | 'danger';
  hint?: string;
}

/** The contextual action the player is being offered right now. */
export interface HudContextAction extends HudAction {
  /** Short verb used inside the large circular button. */
  verb: string;
  /** Full label shown beside/below the button. */
  label: string;
}

export interface HudNotice {
  id: string;
  title: string;
  body?: string;
  tone?: 'info' | 'success' | 'warn' | 'social';
  icon?: React.ReactNode;
  onDismiss?: () => void;
}

export interface BuildTab {
  id: 'catalog' | 'surfaces' | 'presets';
  label: string;
}

export interface BuildSwatch {
  label: string;
  hex: string;
}

/** A material/finish the selected asset actually supports. */
export interface BuildFinish {
  id: string;
  label: string;
  hex: string;
  role: string;
  sheen: string;
}

export interface BuildVariation {
  catalogId: string;
  label: string;
  active: boolean;
}

/** The creator metadata shown in the asset details pane. */
export interface BuildAssetDetails {
  id: string;
  name: string;
  category: CreatorCategoryId;
  categoryLabel: string;
  subcategory: string;
  subcategoryLabel: string;
  description: string;
  size: [number, number];
  version: number;
  availability: string;
  price: number | null;
  interaction: {
    kind: string;
    label: string;
    verb: string;
    supported: boolean;
    hooks: string[];
  };
  placement: {
    layer: string;
    wallHeight: number | null;
    scope: string;
    rules: string[];
  };
  family: { id: string; name: string; variants: BuildVariation[] } | null;
  finishes: BuildFinish[];
  colors: BuildSwatch[];
}

/**
 * Everything the build overlay needs. The viewport owns furniture rules; this
 * controller only exposes the existing App handlers to the presentation layer.
 */
export interface BuildController {
  tab: 'catalog' | 'surfaces' | 'presets';
  setTab: (tab: 'catalog' | 'surfaces' | 'presets') => void;
  categoryFilter: 'all' | FurnitureCategory;
  setCategoryFilter: (category: 'all' | FurnitureCategory) => void;
  /** Storey currently being edited (0 = ground). */
  level: number;
  /** Number of storeys in this property (1..MAX_LEVELS). */
  levels: number;
  onSelectLevel: (level: number) => void;
  onAddLevel: () => void;
  onRemoveLevel: () => void;
  /** Items placed on the active storey only. */
  itemCount: number;
  historyLength: number;
  canUndo: boolean;
  canRedo: boolean;
  canEdit: boolean;
  collapsed: boolean;
  onToggleCollapsed: () => void;
  placing: {
    id: string;
    name: string;
    colors: BuildSwatch[];
    color: string;
    isWall: boolean;
    finish: string | null;
    finishes: BuildFinish[];
    scale: number;
  } | null;
  movingName: string | null;
  selected: {
    name: string;
    size: [number, number];
    colors: BuildSwatch[];
    color: string;
    finish: string | null;
    isWall: boolean;
    lamp?: {
      on: boolean;
      brightness: number;
      colorTemp: 'warm' | 'neutral' | 'cool';
    };
  } | null;
  onToggleLamp?: () => void;
  onLampBrightness?: (brightness: number) => void;
  onLampColor?: (colorTemp: 'warm' | 'neutral' | 'cool') => void;
  onPickCatalog: (catalogId: string) => void;
  onCancelPlacement: () => void;
  /** Keep the ghost where it is and finish this placement. */
  onConfirmPlacement: () => void;
  onRotate: () => void;
  onRecolor: (hex: string) => void;
  onStartMove: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onDone: () => void;
  surfaces: RoomSurfaceConfig;
  onFloorChange: (floor: RoomSurfaceConfig['floor']) => void;
  onWallChange: (wall: RoomSurfaceConfig['wall']) => void;
  presets: { id: string; name: string; description?: string; count: number; active: boolean }[];
  onPreset: (presetId: string) => void;
  /** Back to the room's default furnished template. Undoable. */
  onResetTemplate: () => void;
  /** The template this room starts from, for the reset label. */
  templateName: string | null;

  /* ── Creator tools ─────────────────────────────────────────────────────── */

  /** Snapping assistance. Each toggle is independent. */
  snap: { grid: boolean; rotation: boolean; surfaces: boolean };
  onToggleSnap: (key: 'grid' | 'rotation' | 'surfaces') => void;
  /** Full selection (one or many). The first entry is the primary selection. */
  selectedUids: string[];
  onSelectUid: (uid: string, additive: boolean) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onAlign: (axis: 'x' | 'z' | 'center-x' | 'center-z') => void;
  /** Scale the primary selection by a step (e.g. +0.05 / -0.05). */
  onScale: (delta: number) => void;
  onSetFinish: (finishId: string) => void;
  /** Swap the primary selection to another variant in its family. */
  onSetVariation: (catalogId: string) => void;
  /** Metadata for the primary selection, or for the asset being placed. */
  selectedDetails: BuildAssetDetails | null;
  placingDetails: BuildAssetDetails | null;
  /** True when the current selection can be grouped / ungrouped. */
  canGroup: boolean;
  canUngroup: boolean;
}

export interface CameraHudState {
  viewMode: ViewMode;
  closeZoom: boolean;
  followCharacter: boolean;
  canChangeView: boolean;
  onSetView: (mode: ViewMode) => void;
  onToggleZoom: () => void;
  onToggleFollow: () => void;
}

export interface EmoteHudState {
  active: EmoteType;
  onEmote: (emote: EmoteType) => void;
}

export type HudMood = LightingMood;
