# Main-cast wearable generator (Dre & Myah)

Procedural generator for `public/models/loftlife-cast/*.glb`. No third-party garment
assets: every piece is built from the CC0 CharacterCreator base body surface (or, for
Myah's curls, placed over the CC0 `hair_long01` volume), so it is skinned to the exact
53-bone rig the game already animates.

How a garment is made (`core.py`, `wardrobe.py`):

1. Select a region of the base body (by bone weights and position), push it out along
   the normals, smooth it, and keep it clear of the body for the neutral, male and
   female shapes.
2. Copy the body's skin weights and shape-key deltas (29 body keys: gender, weight,
   muscle, breast, plus correctives), so `CAST_BODY` weights refit the garment exactly.
3. Smooth the hems and add a rolled hem/rib tube. Pockets, chains, laces, buttons,
   jewelry, glasses and caps are extra low-poly geometry weighted from the nearest body
   vertex. Shoes are lofted sneaker/boot shells around each foot.
4. Write a GLB (int16 normalized morph targets, `KHR_mesh_quantization`, same
   `Armature`/`Root` hierarchy and inverse bind matrices as the body).

## Cartoon cast body (`build_body.py`, `toon.py`)

`ll_cast_body_cartoon.glb` is CharacterCreator's `base_body_anim.glb` with only vertex
data and materials changed: the skeleton, inverse bind matrices, 12 clips, node tree
and all 92 shape keys are untouched, so it is a drop-in body for the same rig.

- Head (everything skinned to `head`, incl. eyes, teeth, brows, lashes) scaled 1.17x
  about the head joint; eyes and sockets scaled 1.6x about each eye centre with a smooth
  falloff; nose projection pulled in ~45%.
- Shape-key deltas are re-mapped so the scaling follows the morph (CC's gender keys move
  the whole head several cm; naive delta scaling would shrink the eyes back).
- Flat toon skin (no albedo/normal map; `extras.tint.gain = 1` so `skinTone` is the
  literal colour), lip colour as vertex colour, a cartoon eye atlas (flat whites, big
  iris + pupil, baked highlight; the iris is greyscale so `eyeStyle` still tints it).

`toon.py` is shared: with `LL_BODY=cartoon` the wardrobe is built on the cartoon body
(masks keep using the original rest positions, geometry/weights/deltas come from the
cartoon body, and hand-placed head pieces like glasses and the cap brim go through the
same deformation), so hair, hats, glasses and earrings fit the bigger head.

## Rebuild

```bash
cd tools/cast-generator
mkdir -p src && R=https://raw.githubusercontent.com/kblood/CharacterCreator/852e48f316b90a0937234886630e4fb4cdfd1f78/output
curl -sfL -o src/base_body_anim.glb $R/base_body_anim.glb
curl -sfL -o src/hair_long01.glb   $R/hair_long01.glb
python3 build_body.py out_body/ll_cast_body_cartoon.glb   # cartoon cast body (copy it next to the wearables)
cp out_body/ll_cast_body_cartoon.glb ../../public/models/loftlife-cast/
python3 build.py                 # everything, fitted to the cartoon body (needs numpy + Pillow for the logo textures)
python3 build.py cargo_black     # one piece
cd ../.. && npm run check:cast
```

`preview/index.html` + `render.mjs` + `jobs.py` render the white-background previews with
headless Chrome (same bone-name rebinding as `characterCreatorAvatar.ts`).
