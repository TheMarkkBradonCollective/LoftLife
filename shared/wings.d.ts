export interface WingRect {
  x: number;
  z: number;
  w: number;
  d: number;
}

export interface WingSpace {
  id: string;
  name: string;
  kind: string;
  rect: WingRect;
}

export interface WingLayout {
  id: string;
  name: string;
  plate: WingRect;
  entry: { x: number; z: number; wall: string };
  access: { doorId: string; at: { x: number; z: number }; label: string };
  note: string;
  spaces: WingSpace[];
}

export declare const LEVEL_ONE_WINGS: readonly WingLayout[];
export declare const LEVEL_TWO_WINGS: readonly WingLayout[];
export declare function wingsForLevel(level: number): readonly WingLayout[];
