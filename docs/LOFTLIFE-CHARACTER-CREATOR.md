# LoftLife Character Creator (free base bodies)

Players can build their own character for free: pick a **base**, a **skin tone**, move **body and
face sliders**, and dress it from a free **starter wardrobe** (hair, facial hair, top, bottom, shoes,
up to 4 accessories/jewelry). It lives in the avatar studio as the first **Creator** tab
(`src/components/CreatorPanel.tsx`).

## Assets

`public/models/loftlife-creator/` (also mirrored to R2 by `scripts/upload-catalog-r2.mjs`):

- `ll_creator_body.glb`: a cartoon re-sculpt of the CC0 CharacterCreator body, with the same
  53-joint rig, the 12 clips (idle, idle_breathe/fidget/look, walk, walk_back, run, strafe L/R, jump,
  fall, land) and the 92 shape keys. The head is 1.22x with cartoon eyes. The torso is smoothed with
  no anatomy. Arms and legs are thicker and hands chunkier.
- 48 `ll_<id>.glb` wearables. Each is skinned to the same joints and carries every body shape key a
  base or slider drives, so clothes follow any base and slider mix.
- `manifest.json`: sizes, tris, sha, tint mode and default colour for every piece.

Rebuild: see `tools/creator-generator/README.md`. Verify: `npm run check:creator`.

## Bases (`shared/creator-bases.mjs` -> `CREATOR_BASES`)

All bases are shape-key presets on the one body file, so no extra downloads are needed:

| id | morphs |
| --- | --- |
| `masc` | gender_male 1 |
| `masc_broad` | + weight_max .85, muscle_max .35 |
| `masc_slim` | + weight_min .6 |
| `fem` | gender_female 1 |
| `fem_curvy` | + weight_max .75, breast_cup_max .45 |
| `fem_athletic` | + muscle_max .6, weight_min .25 |
| `neutral` | male .35 + female .35 |

Correctives (`corr_A__B`) are driven automatically as `w(A)*w(B)`.

## Sliders

Every slider runs from -1 to 1, and 0 means the base's own shape. A slider adds to the base and
then splits into its decrease/increase keys.

- Body: weight, muscle, chest, proportions, and height (whole-character scale from 0.9 to 1.1).
- Face (13): nose width/length/height, jaw, chin, cheekbones, eye size/spacing/tilt, lips, mouth
  width, ears, forehead.

## Palettes

- 26 skin tones: 22 natural tones from very fair to very deep, plus 4 fantasy tones (lavender,
  pink, blue, mint).
- 12 hair colours. Hair, brows and lashes use them.
- 14 clothing colours, in LoftLife pink `#F26AA8`, lavender `#A98BD8`, blue `#69C4F4` and darks.
  They apply to the tintable pieces (`tint: 'color'`). Logo tees, varsity, jeans, plaid and shoes
  keep their baked colours.

## Starter wardrobe (all free)

- Hair: buzz, curly top + fade, big afro, long curls, high puff, short crop, textured top, bob,
  side-swept bob, ponytail, long straight, side braid.
- Facial hair: goatee, stubble.
- Tops: basic tank, plain tee, white/black LoftLife logo tee, hoodie, crop hoodie, crop tank, crop
  logo tee, sports top, tube top, lavender varsity, puffer.
- Bottoms: basic shorts, cargo, ripped jeans, denim shorts, sweats, leggings, pleated skirt, plaid
  pants.
- Shoes: sneakers in pink, white, black and lavender, blue high-tops, combat boots, tan boots.
- Extras: sunglasses, beanie, snapback, hoops, studs, chain, watch.

## Data model

`AvatarConfig.creator?: CreatorLook` (`src/game/types.ts`):

```ts
{ v: 1, base, skin, sliders: { [id]: -1..1 }, hair, facialHair, top, bottom, shoes, extras: string[], colors: { [wearableId]: '#rrggbb' } }
```

- When `creator` is present, `characterCreatorAvatar.ts` loads `creator:ll_creator_body.glb` and the
  creator wearables. Legacy avatars without `creator` are unchanged.
- The server (`server/validate.mjs`) runs it through `sanitizeCreatorLook`. That function never
  throws: unknown ids fall back to the default look and values are clamped.
- `creator` is **not** a foundational (paid-makeover) field, so creator edits are free.
  "Use my classic avatar instead" removes it.

## Known limitations

- The face is semi-realistic with cartoon eyes. It is not a fully stylised toon face.
- There are faint soft bumps at the chest and groin on the bare body. The starter base layers
  cover them.
- Both bobs cover one eye, because the CC0 guide hair is side-swept.
- The curls and afro are the heaviest pieces (about 20–26k tris, 1–2.3 MB).
- The hood looks odd on very broad bodies.
- Clearance is checked per shape key, not per combination, so extreme slider mixes can clip.
- Saved outfits (`sanitizeOutfit`) only store the classic wardrobe fields, not creator pieces.
- The pack is about 39 MB in total. It is lazily loaded per piece.
