// Preview jobs for the creator (writes /workspace/loftlife-characters/creator/previews/*.png via render-engine.mjs)
import fs from 'node:fs';
import { DEFAULT_AVATAR } from '../../../shared/character.mjs';
import { sanitizeCreatorLook, DEFAULT_CREATOR_LOOK } from '../../../shared/creator-bases.mjs';
const OUT = process.argv[2] ?? '/workspace/loftlife-characters/creator/previews';
fs.mkdirSync(OUT, { recursive: true });
const look = (o) => ({ ...DEFAULT_AVATAR, name: o.name ?? 'Lofter', hairColor: o.hairColor ?? '#2a1d17', creator: sanitizeCreatorLook({ ...DEFAULT_CREATOR_LOOK, ...o }) });
const BASIC = { top: 'top_basic_tank', bottom: 'bottom_basic_shorts', shoes: 'shoes_sneaker_white', hair: 'none', colors: { top: '#f7f7f9', bottom: '#a98bd8' } };
const bases = [
  ['masc', '#6b4127'], ['masc_broad', '#e0ac85'], ['masc_slim', '#c58c5c'], ['neutral', '#f1c9a5'],
  ['fem', '#8a5638'], ['fem_curvy', '#a86b48'], ['fem_athletic', '#3b2219'],
];
const lineup = (emote, moving, t) => bases.map(([base, skin], k) => ({ config: look({ ...BASIC, base, skin }), x: (k - 3) * 0.72, emote, moving, t }));
const samples = [
  look({ base: 'masc', skin: '#6b4127', hair: 'hair_coils_fade', facialHair: 'facial_goatee', top: 'top_tee_logo_white', bottom: 'bottom_cargo', shoes: 'shoes_sneaker_pink', extras: ['jewel_chain', 'jewel_watch'], hairColor: '#141010' }),
  look({ base: 'fem', skin: '#8a5638', hair: 'hair_long_curls', top: 'top_crop_tank', bottom: 'bottom_cargo', shoes: 'shoes_sneaker_pink', extras: ['jewel_hoops'], hairColor: '#141010' }),
  look({ base: 'fem_curvy', skin: '#e3c39c', hair: 'hair_long_straight', top: 'top_crop_hoodie', bottom: 'bottom_leggings', shoes: 'shoes_sneaker_lavender', colors: { top: '#a98bd8' }, hairColor: '#d4a65a' }),
  look({ base: 'masc_broad', skin: '#f5d9c3', hair: 'hair_short_crop', facialHair: 'facial_stubble', top: 'top_hoodie', bottom: 'bottom_sweats', shoes: 'shoes_sneaker_white', colors: { top: '#69c4f4' }, hairColor: '#8e3b22', sliders: { height: 0.6 } }),
  look({ base: 'fem_athletic', skin: '#2b1a12', hair: 'hair_high_puff', top: 'top_sports', bottom: 'bottom_denim_shorts', shoes: 'shoes_hightop_blue', extras: ['acc_sunglasses'], hairColor: '#141010' }),
  look({ base: 'neutral', skin: '#c4b0e6', hair: 'hair_bob', top: 'top_tee', bottom: 'bottom_plaid', shoes: 'shoes_boots_combat', colors: { top: '#2d2d2d' }, hairColor: '#f26aa8', sliders: { eyeSize: 0.8, height: -0.4 } }),
  look({ base: 'masc_slim', skin: '#b8905f', hair: 'hair_textured_top', top: 'top_varsity_lavender', bottom: 'bottom_jeans_ripped', shoes: 'shoes_hightop_blue', extras: ['acc_snapback'], hairColor: '#2a1d17' }),
  look({ base: 'fem', skin: '#f2cdb9', hair: 'hair_ponytail', top: 'top_crop_tee_logo', bottom: 'bottom_skirt_pleated', shoes: 'shoes_boots_combat', hairColor: '#69c4f4', sliders: { weight: 0.4 } }),
];
const cam = { z: 9.6, y: 0.95, ly: 0.86, fov: 14 };
const jobs = [
  { out: `${OUT}/creator-bases-lineup.png`, w: 2400, h: 1000, cam, chars: lineup('idle', false, 0.6) },
  { out: `${OUT}/creator-sample-characters.png`, w: 2600, h: 1000, cam: { ...cam, z: 10.6 }, chars: samples.map((config, k) => ({ config, x: (k - 3.5) * 0.74, emote: 'idle', moving: false, t: 0.8 })) },
  { out: `${OUT}/creator-ingame-idle-walk.png`, w: 2000, h: 1000, cam: { z: 6.2, y: 1.1, ly: 0.86, fov: 22 }, floor: true, bg: '#ffffff',
    chars: [
      { config: samples[0], x: -1.5, yaw: 0.25, emote: 'idle', t: 1.2 },
      { config: samples[1], x: -0.5, yaw: -0.2, emote: 'idle', t: 2.0 },
      { config: samples[3], x: 0.5, yaw: 1.2, emote: 'walk', moving: true, t: 0.45 },
      { config: samples[4], x: 1.5, yaw: -1.2, emote: 'walk', moving: true, t: 0.8 },
    ] },
  { out: `${OUT}/creator-walk-cycle.png`, w: 2400, h: 800, cam: { z: 7.5, y: 1.0, ly: 0.86, fov: 18 },
    chars: [0, 0.15, 0.3, 0.45, 0.6, 0.75].map((t, k) => ({ config: samples[2], x: (k - 2.5) * 0.75, yaw: Math.PI / 2, emote: 'walk', moving: true, t: t + 0.02 })) },
  { out: `${OUT}/creator-turnaround-fem.png`, w: 2000, h: 900, cam: { z: 7.4, y: 0.95, ly: 0.86, fov: 16 },
    chars: [0, 0.75, Math.PI / 2, Math.PI].map((yaw, k) => ({ config: samples[1], x: (k - 1.5) * 0.75, yaw, t: 0.5 })) },
  { out: `${OUT}/creator-turnaround-masc.png`, w: 2000, h: 900, cam: { z: 7.4, y: 0.95, ly: 0.86, fov: 16 },
    chars: [0, 0.75, Math.PI / 2, Math.PI].map((yaw, k) => ({ config: samples[0], x: (k - 1.5) * 0.75, yaw, t: 0.5 })) },
  { out: `${OUT}/creator-closeups.png`, w: 2400, h: 700, cam: { z: 3.0, y: 1.5, ly: 1.42, fov: 24 },
    chars: samples.slice(0, 6).map((config, k) => ({ config, x: (k - 2.5) * 0.42, t: 0.5 })) },
];
fs.writeFileSync('/tmp/creator-jobs.json', JSON.stringify(jobs));
console.log(jobs.length, 'jobs');
