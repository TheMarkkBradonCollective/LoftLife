# Main cast: Dre & Myah (3D)

LoftLife's two main characters run on the same CharacterCreator rig as every
other avatar (same skeleton, same idle / walk / run / jump clips, same
loader in `src/game/characterCreatorAvatar.ts`), but on LoftLife's own
**cartoon cast body**, and their clothes, hair and jewelry are LoftLife's own
wearables fitted to it. Regular players are unaffected: they keep the stock
CharacterCreator body unless a config opts in through `cast.body`.

| Path | What |
| --- | --- |
| `public/models/loftlife-cast/ll_cast_body_cartoon.glb` | stylized base body: bigger head, big eyes, simplified nose, flat toon skin; same 53 joints, 12 clips, 92 shape keys |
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
`body` (`ll_cast_body_cartoon.glb`), `bodyMorphs` (Dre `gender_male: 0.85`, Myah `gender_female: 0.9`) and the list of
wearable files. The adapter loads those files from `models/loftlife-cast/`
(local or `VITE_ASSET_BASE_URL`), rebinds them to the body by bone name, and
applies the same shape-key weights to the body and to every wearable. When
`cast.body` is set the adapter loads that body instead of `base_body_anim.glb`
(only at creation: `rebuildAppearance` changes clothes, not the body). One item
per slot for top / bottom / shoes / hair / facial hair; jewelry and accessories stack.

## Scan models (image-to-3D look)

`castScanAvatar('dre' | 'myah')` loads a single textured model per character instead of the
cartoon body plus wearables: `ll_cast_dre_scan.glb` (40k tris) and `ll_cast_myah_scan.glb` (21k tris),
2K base color + 1K metallic/roughness, quantized. They were made with free image-to-3D (TRELLIS.2 for Dre,
TRELLIS v1 for Myah), cleaned up and auto-rigged onto the same 53-joint CharacterCreator skeleton with the
same 12 clips, so idle / walk / run / jump work through the normal adapter. `cast.complete` tells the
adapter to load no wearables (clothes, hair and face are baked in), so outfits cannot be swapped on these.
Pipeline: `tools/cast-generator/scan/`.

A second, more cartoony pass (matching the hair/clothing pack sheets) is now the **default**:
`castScanAvatar(id)` / `mainCastAvatar(id)` load `ll_cast_dre_scan_cartoon.glb` (13k tris) and
`ll_cast_myah_scan_cartoon.glb` (20k tris), same rig, clips, texture sizes and `complete` flag. The first,
semi-realistic pass stays selectable with `castScanAvatar(id, 'scan')`.
Both were generated with TRELLIS v1 from new pack-style A-pose art; the faces are re-projected from that art,
Dre's chest logo is a clean decal and the hallucinated back print was painted out. Myah's hair was smoothed
(Taubin smoothing on the hair region) and re-textured with a tileable curl texture (`texprep.py` `HAIRSMOOTH`,
`HAIRCURL`); `ARMFIX` repaints stray hair-coloured texels on the upper arms.

Where they appear: `worldBuilder.ts` places Dre and Myah (`mainCastAvatar`) on the Grand Hotel forecourt,
either side of the walkway out of the lobby, as idle `WorldNpc`s. Players can click them or walk up and use
"Talk to Dre / Myah"; they wave and say a greeting. They only animate when the player is within 90 m.

```ts
const dre = createCharacterCreatorAvatar(mainCastAvatar('dre'));          // cartoon scan (default)
const myahOld = createCharacterCreatorAvatar(castScanAvatar('myah', 'scan')); // first scan pass
```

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
- The cartoon body is a re-proportioned CharacterCreator mesh, not a new sculpt:
  the head is 1.17x and the eyes 1.6x, the nose is pulled in and the skin is flat,
  but the limbs, hands and torso keep CC's proportions and the face keeps CC's
  topology (a soft ridge from the eye scaling is visible in close-ups).
- Cast wearables are now fitted to the cartoon body. Head pieces (hair, caps,
  glasses, earrings, goatee) will not sit right on the stock body; torso, leg and
  shoe pieces are identical on both.
- No facial expressions or blinking (CC has no face bones or expression keys).
