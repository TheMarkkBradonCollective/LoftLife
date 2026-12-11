import React from 'react';
import { Check } from 'lucide-react';
import type { AvatarConfig, CreatorLook } from '../game/types';
import {
  CREATOR_BASES,
  CREATOR_CLOTHING_COLORS,
  CREATOR_HAIR_COLORS,
  CREATOR_MAX_EXTRAS,
  CREATOR_SKIN_TONES,
  CREATOR_SLIDERS,
  DEFAULT_CREATOR_LOOK,
  creatorWearable,
  creatorWearablesFor,
  lineupBaseOf,
  sanitizeCreatorLook,
} from '../../shared/creator-bases.mjs';

type Slot = 'hair' | 'facial_hair' | 'top' | 'bottom' | 'shoes';
type ColorSlot = 'top' | 'bottom' | 'shoes' | 'accessory';
interface Wearable { id: string; slot: string; label: string; file: string; tint?: string; defaultColor?: string }

/** Starting outfit when a player first picks a base (all free pieces). */
const STARTER_BY_BASE: Record<string, Partial<CreatorLook>> = {
  masc: { hair: 'hair_coils_fade', top: 'top_tee_logo_white', bottom: 'bottom_cargo', shoes: 'shoes_sneaker_pink', skin: '#6b4127' },
  masc_broad: { hair: 'hair_short_crop', top: 'top_hoodie', bottom: 'bottom_sweats', shoes: 'shoes_sneaker_white', skin: '#e0ac85' },
  masc_slim: { hair: 'hair_textured_top', top: 'top_varsity_lavender', bottom: 'bottom_jeans_ripped', shoes: 'shoes_hightop_blue', skin: '#c58c5c' },
  fem: { hair: 'hair_long_curls', top: 'top_crop_tank', bottom: 'bottom_cargo', shoes: 'shoes_sneaker_pink', skin: '#8a5638' },
  fem_curvy: { hair: 'hair_long_straight', top: 'top_crop_hoodie', bottom: 'bottom_leggings', shoes: 'shoes_sneaker_lavender', skin: '#a8714b' },
  fem_athletic: { hair: 'hair_ponytail', top: 'top_sports', bottom: 'bottom_denim_shorts', shoes: 'shoes_sneaker_black', skin: '#3b2219' },
  neutral: { hair: 'hair_bob', top: 'top_tee', bottom: 'bottom_plaid', shoes: 'shoes_boots_combat', skin: '#f1c9a5' },
};

export function newCreatorLook(base: string): CreatorLook {
  return sanitizeCreatorLook({ ...DEFAULT_CREATOR_LOOK, ...STARTER_BY_BASE[base], base }) as CreatorLook;
}

/**
 * Free character creator: base body, skin, body/face sliders, hair, top,
 * bottom, shoes and extras. Every option here is free; edits only touch
 * `config.creator` (and the shared hair colour).
 */
export const CreatorPanel: React.FC<{
  config: AvatarConfig;
  onChange: (patch: Partial<AvatarConfig>) => void;
  dark: boolean;
  muted: string;
  optionClass: (active: boolean, locked?: boolean) => string;
  sectionTitle: (title: string, hint?: string) => React.ReactNode;
}> = ({ config, onChange, dark, muted, optionClass, sectionTitle }) => {
  const look = config.creator ? (sanitizeCreatorLook(config.creator) as CreatorLook) : null;
  const set = (patch: Partial<CreatorLook>) => {
    if (!look) return;
    onChange({ creator: sanitizeCreatorLook({ ...look, ...patch }) as CreatorLook });
  };
  const swatch = (hex: string, active: boolean, label: string, onPick: () => void) => (
    <button
      key={hex + label}
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      onClick={onPick}
      className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 transition ${
        active ? 'scale-110 border-[var(--ll-lamp)] ring-2 ring-[var(--ll-lamp)]/30' : 'border-white/25 hover:scale-105'
      }`}
      style={{ backgroundColor: hex }}
    >
      {active && <Check className="h-3.5 w-3.5 text-white mix-blend-difference" />}
    </button>
  );

  if (!look) {
    return (
      <div className="space-y-4">
        <div className={`rounded-xl border px-3 py-3 text-xs leading-relaxed ${dark ? 'border-white/10 bg-white/[0.035]' : 'border-black/8 bg-white'}`}>
          <p className="font-semibold">Build your own character, free.</p>
          <p className={muted}>Pick a base body to start. Skin, shape, face, hair and the starter wardrobe are all free to change any time.</p>
        </div>
        {sectionTitle('Choose a base')}
        <div className="grid grid-cols-2 gap-1.5">
          {CREATOR_BASES.map((base) => (
            <button key={base.id} type="button" className={optionClass(false)} onClick={() => onChange({ creator: newCreatorLook(base.id) })}>
              <span className="block leading-tight">{base.label}</span>
              <span className="mt-0.5 block text-xs font-normal opacity-65">{base.hint}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const pieces = (slot: Slot, allowNone: boolean) => {
    const current = slot === 'facial_hair' ? look.facialHair : look[slot];
    const pick = (id: string) => set(slot === 'facial_hair' ? { facialHair: id } : ({ [slot]: id } as Partial<CreatorLook>));
    const items = creatorWearablesFor(slot, look.base) as Wearable[];
    return (
      <div className="grid grid-cols-2 gap-1.5">
        {allowNone && (
          <button type="button" aria-pressed={current === 'none'} className={optionClass(current === 'none')} onClick={() => pick('none')}>None</button>
        )}
        {items.map((item) => (
          <button key={item.id} type="button" aria-pressed={current === item.id} className={optionClass(current === item.id)} onClick={() => pick(item.id)}>
            <span className="block truncate leading-tight">{item.label}</span>
            <span className="mt-0.5 block text-xs font-normal opacity-65">Free</span>
          </button>
        ))}
      </div>
    );
  };
  const recolor = (slot: ColorSlot, id: string) => {
    const item = creatorWearable(id) as Wearable | null;
    if (!item || item.tint !== 'color') return null;
    const active = look.colors[slot] ?? item.defaultColor ?? '';
    return (
      <div className="mt-2 flex flex-wrap gap-2">
        {CREATOR_CLOTHING_COLORS.map((c) =>
          swatch(c.hex, active === c.hex, c.label, () => set({ colors: { ...look.colors, [slot]: c.hex } }))
        )}
      </div>
    );
  };
  const slider = (s: { id: string; label: string }) => {
    const value = look.sliders[s.id] ?? 0;
    return (
      <label key={s.id} className="block">
        <span className="flex justify-between text-xs font-semibold">
          <span>{s.label}</span>
          <span className={muted}>{value > 0 ? '+' : ''}{Math.round(value * 100)}</span>
        </span>
        <input
          type="range"
          min={-100}
          max={100}
          step={5}
          value={Math.round(value * 100)}
          onChange={(event) => set({ sliders: { ...look.sliders, [s.id]: Number(event.target.value) / 100 } })}
          className="mt-1 w-full accent-[var(--ll-lamp)]"
          aria-label={s.label}
        />
      </label>
    );
  };
  const extras = [...(creatorWearablesFor('accessory', look.base) as Wearable[]), ...(creatorWearablesFor('jewelry', look.base) as Wearable[])];
  // Lineup bodies have no shape keys: only the height slider applies.
  const lineup = Boolean(lineupBaseOf(look));

  return (
    <div className="space-y-5">
      <div>
        {sectionTitle('Base body', 'All bases are free')}
        <div className="grid grid-cols-2 gap-1.5">
          {CREATOR_BASES.map((base) => (
            <button key={base.id} type="button" aria-pressed={look.base === base.id} className={optionClass(look.base === base.id)} onClick={() => set({ base: base.id })}>
              <span className="block leading-tight">{base.label}</span>
              <span className="mt-0.5 block text-xs font-normal opacity-65">{base.hint}</span>
            </button>
          ))}
        </div>
      </div>
      <div>
        {sectionTitle('Skin')}
        <div className="flex flex-wrap gap-2">
          {CREATOR_SKIN_TONES.map((tone) => swatch(tone.hex, look.skin === tone.hex, tone.label, () => set({ skin: tone.hex })))}
        </div>
      </div>
      <div>
        {sectionTitle('Body shape')}
        <div className="space-y-2">{CREATOR_SLIDERS.filter((s) => s.group === 'body' && (!lineup || s.id === 'height')).map(slider)}</div>
      </div>
      {!lineup && (
        <div>
          {sectionTitle('Face')}
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">{CREATOR_SLIDERS.filter((s) => s.group === 'face').map(slider)}</div>
        </div>
      )}
      <div>
        {sectionTitle('Hair')}
        {pieces('hair', true)}
        <div className="mt-2 flex flex-wrap gap-2">
          {CREATOR_HAIR_COLORS.map((c) => swatch(c.hex, config.hairColor === c.hex, c.label, () => onChange({ hairColor: c.hex })))}
        </div>
      </div>
      <div>
        {sectionTitle('Facial hair')}
        {pieces('facial_hair', true)}
      </div>
      <div>
        {sectionTitle('Top')}
        {pieces('top', false)}
        {recolor('top', look.top)}
      </div>
      <div>
        {sectionTitle('Bottom')}
        {pieces('bottom', false)}
        {recolor('bottom', look.bottom)}
      </div>
      <div>
        {sectionTitle('Shoes')}
        {pieces('shoes', false)}
      </div>
      {extras.length > 0 && <div>
        {sectionTitle('Extras', `Up to ${CREATOR_MAX_EXTRAS}`)}
        <div className="grid grid-cols-2 gap-1.5">
          {extras.map((item) => {
            const on = look.extras.includes(item.id);
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                className={optionClass(on, !on && look.extras.length >= CREATOR_MAX_EXTRAS)}
                disabled={!on && look.extras.length >= CREATOR_MAX_EXTRAS}
                onClick={() => set({ extras: on ? look.extras.filter((id) => id !== item.id) : [...look.extras, item.id] })}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>}
      <button type="button" className={`w-full ${optionClass(false)}`} onClick={() => onChange({ creator: undefined })}>
        Use my classic avatar instead
      </button>
    </div>
  );
};
