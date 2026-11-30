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

## Rebuild

```bash
cd tools/cast-generator
mkdir -p src && R=https://raw.githubusercontent.com/kblood/CharacterCreator/852e48f316b90a0937234886630e4fb4cdfd1f78/output
curl -sfL -o src/base_body_anim.glb $R/base_body_anim.glb
curl -sfL -o src/hair_long01.glb   $R/hair_long01.glb
python3 build.py                 # everything (needs numpy + Pillow for the logo textures)
python3 build.py cargo_black     # one piece
cd ../.. && npm run check:cast
```

`preview/index.html` + `render.mjs` + `jobs.py` render the white-background previews with
headless Chrome (same bone-name rebinding as `characterCreatorAvatar.ts`).
