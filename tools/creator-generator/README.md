# LoftLife creator generator

Builds the free **Character Creator starter pack** in `public/models/loftlife-creator/`:
one cartoon base body (`ll_creator_body.glb`) plus 48 rigged starter wearables, the
`manifest.json`, and the generated `shared/creator-wearables.mjs`.
Everything is derived from the CC0 CharacterCreator pack (kblood) plus LoftLife-original geometry
and the LoftLife logo. No third-party brands are used.

## Rebuild

```bash
cd tools/creator-generator
REV=852e48f316b90a0937234886630e4fb4cdfd1f78
mkdir -p src && for f in base_body_anim hair_long01 hair_bob01 hair_bob02 hair_ponytail01 hair_short02 hair_short04 hair_afro01 hair_braid01; do
  curl -sfL -o src/$f.glb https://raw.githubusercontent.com/kblood/CharacterCreator/$REV/output/$f.glb; done
pip install numpy scipy pillow scikit-image trimesh fast-simplification   # once

python3 build_creator_body.py                        # -> out_body/ll_creator_body.glb  (~1 min)
cp out_body/ll_creator_body.glb ../../public/models/loftlife-creator/
PYTHONPATH=. python3 build_creator.py                # all 48 wearables (~3 min); or pass ids to rebuild some
python3 gen_manifest.py                              # manifest.json + shared/creator-wearables.mjs
cd ../.. && npm run check:creator
```

Previews (in-engine, through the game's own `createCharacterCreatorAvatar`):

```bash
cd tools/creator-generator/engine-preview
node jobs.mjs                                         # writes /tmp/creator-jobs.json
node render-engine.mjs /tmp/creator-jobs.json         # esbuild + headless chrome (playwright-core)
```

`render-engine.mjs` needs `esbuild` (repo devDependency) and `playwright-core` + a Chrome at
`/usr/bin/google-chrome`. `node_modules` here is a local, gitignored symlink to a checkout that has
`playwright-core`.

## Files

| file | what |
| --- | --- |
| `glb.py` | minimal GLB reader/writer (skins, morphs, sparse accessors) |
| `toon.py` | head scale (1.22) + cartoon eyes, shared with the cast pipeline |
| `stylize.py` | cartoon body pass: smooth torso/arms/legs, flatten areolae/groin, thicken arms/legs, chunkier hands |
| `build_creator_body.py` | applies `stylize.STY` to the body and every shape key (`delta' = STY(P+T) - STY(P)`), recomputes normals, writes the body |
| `core.py`, `core_vn.py`, `wardrobe.py` | shell-from-body garment builders (skin weights + shape keys copied from the body) |
| `creator_hair.py` | solid cartoon hair from the CC0 hair cards (voxelise -> marching cubes -> smooth -> decimate), buzz/puff/stubble |
| `build_creator.py` | the `ITEMS` list: id, slot, label, tint, builder |
| `gen_manifest.py` | manifest + generated JS list |
| `preview/`, `render.mjs` | quick stand-alone three.js preview of raw GLBs (python http.server + `LL_PORT`) |
| `engine-preview/` | in-engine renders used for the previews |

Bones are never moved. Only vertices and shape-key deltas are changed, so the 53-joint rig and the
12 clips play unchanged.
