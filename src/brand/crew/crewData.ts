import type { AvatarConfig } from '../../game/types';

export type CrewPose = 'wave' | 'thumbs' | 'cheer' | 'hips' | 'idle';

export interface CrewMember {
  id: string;
  config: AvatarConfig;
  /** Garment tints (CharacterCreator garments carry a tint gain of 2). */
  outfit: { top: string; bottom: string; shoes: string };
  pose: CrewPose;
  /** 0 = male shape, 1 = female shape. Sane, single-target morph weights. */
  femme: number;
  /** Where the member stands, in metres from the slot centre. */
  x: number;
  z?: number;
  /** Walk in from a screen edge, or just be there. */
  enter: 'left' | 'right' | 'none';
  /** Seconds after the slot first appears. */
  delay: number;
  /** Final facing, radians. 0 faces the camera. */
  yaw?: number;
}

export interface CrewSlotSpec {
  id: string;
  members: CrewMember[];
  /** Camera framing. */
  camera: { fov: number; distance: number; height: number; lookY: number };
}

const base = (over: Partial<AvatarConfig>): AvatarConfig => ({
  name: 'Lofter',
  skinTone: '#e8b896',
  bodyPreset: 'balanced',
  height: 'average',
  build: 'average',
  faceShape: 'oval',
  eyeShape: 'almond',
  facialDetail: 'none',
  hairStyle: 'bob',
  hairColor: '#2d2320',
  topStyle: 'tee',
  topColor: '#f472b6',
  bottomStyle: 'jeans',
  bottomColor: '#364152',
  shoeColor: '#f0ece3',
  accessory: 'none',
  eyeStyle: 'warm_brown',
  ...over,
});

const HERO_CAMERA = { fov: 30, distance: 5.5, height: 1.2, lookY: 0.98 };
const SOLO_CAMERA = { fov: 30, distance: 4.1, height: 1.1, lookY: 0.95 };

/** Hero: two friends walk in from the edges and wave; a third gives a thumbs up. */
export const HERO_SLOT: CrewSlotSpec = {
  id: 'hero',
  camera: HERO_CAMERA,
  members: [
    {
      id: 'maya',
      config: base({ name: 'Maya', skinTone: '#ae7248', hairStyle: 'afro', hairColor: '#1d1612', topStyle: 'hoodie', eyeStyle: 'deep_brown' }),
      outfit: { top: '#f472b6', bottom: '#2b3150', shoes: '#ffffff' },
      pose: 'wave',
      femme: 0.85,
      x: -0.95,
      enter: 'left',
      delay: 0.15,
      yaw: 0.28,
    },
    {
      id: 'jay',
      config: base({ name: 'Jay', skinTone: '#e8b896', hairStyle: 'fade', hairColor: '#3b2a1e', topStyle: 'button_shirt', eyeStyle: 'blue' }),
      outfit: { top: '#38bdf8', bottom: '#1f2937', shoes: '#f8f9ff' },
      pose: 'wave',
      femme: 0.1,
      x: 0.95,
      enter: 'right',
      delay: 0.35,
      yaw: -0.28,
    },
    {
      id: 'remi',
      config: base({ name: 'Remi', skinTone: '#6f452d', hairStyle: 'locs', hairColor: '#24160f', topStyle: 'tee', bottomStyle: 'shorts', eyeStyle: 'warm_brown' }),
      outfit: { top: '#a78bfa', bottom: '#e0f2fe', shoes: '#f472b6' },
      pose: 'thumbs',
      femme: 0.2,
      x: 0,
      z: -0.6,
      enter: 'left',
      delay: 1.25,
      yaw: 0,
    },
  ],
};

export const FEATURE_SLOTS: CrewSlotSpec[] = [
  {
    id: 'feature-build',
    camera: SOLO_CAMERA,
    members: [
      {
        id: 'ana',
        config: base({ name: 'Ana', skinTone: '#d3976d', hairStyle: 'ponytail', hairColor: '#4a2b1a', topStyle: 'dress', eyeStyle: 'hazel' }),
        outfit: { top: '#f9a8d4', bottom: '#f9a8d4', shoes: '#ffffff' },
        pose: 'hips',
        femme: 0.95,
        x: 0,
        enter: 'none',
        delay: 0,
        yaw: 0.2,
      },
    ],
  },
  {
    id: 'feature-media',
    camera: SOLO_CAMERA,
    members: [
      {
        id: 'theo',
        config: base({ name: 'Theo', skinTone: '#f6d5be', hairStyle: 'spiky', hairColor: '#c58b4a', topStyle: 'hoodie', bottomStyle: 'joggers', eyeStyle: 'green' }),
        outfit: { top: '#38bdf8', bottom: '#312e81', shoes: '#f472b6' },
        pose: 'cheer',
        femme: 0.05,
        x: 0,
        enter: 'none',
        delay: 0,
        yaw: -0.15,
      },
    ],
  },
  {
    id: 'feature-city',
    camera: SOLO_CAMERA,
    members: [
      {
        id: 'zoe',
        config: base({ name: 'Zoe', skinTone: '#4a2c1d', hairStyle: 'long_waves', hairColor: '#1a1110', topStyle: 'raincoat', eyeStyle: 'deep_brown' }),
        outfit: { top: '#a78bfa', bottom: '#111827', shoes: '#fce7f3' },
        pose: 'wave',
        femme: 0.9,
        x: 0,
        enter: 'none',
        delay: 0,
        yaw: 0.15,
      },
    ],
  },
];

export const CTA_SLOT: CrewSlotSpec = {
  id: 'cta',
  camera: { fov: 30, distance: 5.2, height: 1.15, lookY: 0.95 },
  members: [
    {
      id: 'kai',
      config: base({ name: 'Kai', skinTone: '#e8b896', hairStyle: 'buzz', hairColor: '#111111', topStyle: 'sweater', eyeStyle: 'gray' }),
      outfit: { top: '#f472b6', bottom: '#1f2937', shoes: '#ffffff' },
      pose: 'cheer',
      femme: 0.1,
      x: -0.55,
      enter: 'none',
      delay: 0,
      yaw: 0.25,
    },
    {
      id: 'lena',
      config: base({ name: 'Lena', skinTone: '#f6d5be', hairStyle: 'bob', hairColor: '#e6c27a', topStyle: 'button_shirt', bottomStyle: 'skirt', eyeStyle: 'blue' }),
      outfit: { top: '#e0f2fe', bottom: '#a78bfa', shoes: '#f472b6' },
      pose: 'thumbs',
      femme: 0.95,
      x: 0.55,
      enter: 'none',
      delay: 0,
      yaw: -0.25,
    },
  ],
};
