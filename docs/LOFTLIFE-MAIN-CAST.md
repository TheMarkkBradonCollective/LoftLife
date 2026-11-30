# Main cast: Dre & Myah (3D)

LoftLife's two main characters run on the same CharacterCreator rig as every
other avatar (same skeleton, same idle / walk / run / jump clips, same
loader in `src/game/characterCreatorAvatar.ts`). Their clothes, hair and
jewelry are LoftLife's own wearables:

| Path | What |
| --- | --- |
| `public/models/loftlife-cast/ll_*.glb` | 46 skinned wearables (tops, bottoms, shoes, hair, jewelry, accessories) |
| `public/models/loftlife-cast/manifest.json` | id, slot, owner, label, triangles, bytes for every piece |
| `src/game/cast/mainCast.ts` | `CAST_WARDROBE`, named `CAST_OUTFITS`, `CAST_BODY` shapes, `castAvatar()` |
| `tools/cast-generator/` | the procedural generator that builds the GLBs |
| `scripts/check-cast.mjs` | `npm run check:cast` rig / shape-key / reference guard |

## Using them

```ts
import { createCharacterCreatorAvatar } from '../game/characterCreatorAvatar';
import { castAvatar } from '../game/cast/mainCast';

const dre = createCharacterCreatorAvatar(castAvatar('dre'));                 // signature look
const myah = createCharacterCreatorAvatar(castAvatar('myah', 'night_out'));  // named outfit
dre.rebuildAppearance(castAvatar('dre', ['hoodie_black', 'cargo_black', 'sneaker_white', 'hair_dre_coils']));
```

`castAvatar()` returns a normal `AvatarConfig` plus a client-only `cast` block:
`bodyMorphs` (Dre `gender_male: 0.85`, Myah `gender_female: 0.9`) and the list of
wearable files. The adapter loads those files from `models/loftlife-cast/`
(local or `VITE_ASSET_BASE_URL`), rebinds them to the body by bone name, and
applies the same shape-key weights to the body and to every wearable. One item
per slot for top / bottom / shoes / hair / facial hair; jewelry and accessories stack.

## Rig and shape contract

- Skin: the 53 CharacterCreator joints (`Root`, `pelvis`, `spine_01..03`, arms,
  fingers, `neck_01`, `head`, legs) with the base body's inverse bind matrices.
- Garments copy the body's skin weights, so they bend with idle / walk / run.
- Each GLB carries 29 body shape keys with the body's names, so a body shape
  change refits garments. Garments were cleared against the neutral, male and
  female shapes; other extremes (weight_max, muscle_max) are not clearance-checked.

## Publishing

`npm run assets:upload` now also mirrors `public/models/loftlife-cast/` to
`catalog/v1/models/loftlife-cast/`. Unlike CharacterCreator, there is no
upstream fallback URL, so production needs either the files deployed with the
site or the R2 upload.

## Not done yet

- The cast is not in the player shop / `shared/character.mjs` catalogue. Selling
  these pieces to players needs catalogue ids, prices and a mapping in `clothingFor`.
- `cast` is client-only; the server profile schema does not store it.
- Faces and bodies are still the realistic CharacterCreator base; only the
  clothes and hair are stylized.
