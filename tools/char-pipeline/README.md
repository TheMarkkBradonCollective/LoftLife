# LoftLife characters v2 + creator baseline (local only, nothing pushed)

## Outputs
- Cast, drop-in for `CAST_SCAN_BODY`: `rig/ll_cast_dre_v2.glb`, `rig/ll_cast_myah_v2.glb`
  - About 60k tris each, one 2048 baked texture.
  - CharacterCreator 53-bone rig, the same as `base_body_anim.glb`.
  - 12 clips: idle, idle_breathe, idle_fidget, idle_look, walk, walk_back, run, strafe_left/right, jump, fall, land.
- Creator bases: `rig/ll_base_male.glb`, `rig/ll_base_female.glb`. Same rig and the same 12 clips.
- Sample wearables: `creator/out/ll_<slot>_<source>__<base>.glb`.
  - Static skinned meshes with no animation.
  - The engine rebinds them to the body skeleton by bone name, the same way `creator-wearables.mjs` already does.
- Comparisons:
  - `previews/compare_{dre,myah}.png` — lineup | new front | new back | old render.
  - `previews/outfits_ABCD.png` — swap test.
  - `previews/*_v2_sheet.png`, `previews/bases_sheet.png`.

## Pipeline per character (cost $0, about 6–10 min wall time)
1. Crop the character from the lineup (`crops/`).
2. Concept views with GenerateImage: front, back and left side, A-pose, on white (`gen/<n>_{front,back,side}.png`).
   - For new characters, ask for arms 35–45° out, with the hands clear of the hips.
3. Shape: `python3 pipeline/hy_shape.py <n>`.
   - Uses Hunyuan3D-2mv multiview on the HF ZeroGPU space, anonymous.
   - 30 steps, octree 384, about 10–40 s.
   - Writes `raw/<n>-Hunyuan3D-2mv-mv-shape.glb`.
4. Prep: `blender -b -P pipeline/v2/prep.py` (height normalised, decimated to 60k), then `pipeline/v2/uv.py` (xatlas).
5. Bake with `pipeline/v2/bake.py`, about 1–4 min.
   - Projects 4 views with per-band (head/upper/lower) silhouette registration, z-buffer visibility and cos³ weights.
   - Env `HAIRCLEAN=1` cleans curly hair; `SPECKCLEAN=1` removes white specks.
6. Static GLB and renders: `pipeline/v2/finish.sh <n>`.
7. Rig:
   - `pipeline/rig/autolm.py` writes landmarks into `pipeline/rig/landmarks.json`. Check the debug PNG and fix it by hand if long hair hides the shoulders.
   - `joints.py` → `spinefix.py` → `weights.py` (heat weights) → `hairweights.py` (long hair) → `armclean.py` (`TORSO_R`) → `build_rigged.py` (`CUTARM=1` if the hands touch the body).
   - About 1 min.

## Creator slot / naming convention
These follow `shared/creator-wearables.mjs`.
- Bodies: `ll_base_{male,female}.glb`, shared 53-bone rig.
  - Planned skin slot: a separate skin material, or a skin mask for tone tint.
  - Face slot: face texture region / shape keys (TODO).
- Wearables: `ll_<slot>_<item>.glb`.
  - Slots: `hair`, `facial_hair`, `top`, `outerwear`, `bottom`, `shoes`, `jewelry`, `accessory`.
  - Each wearable is fitted per base. Sample files carry a `__base_male` / `__base_female` suffix; in the repo they would go to `.../male/` and `.../female/`, or into the variant field of the manifest.
  - Each one is skinned to the base's bone names, with no clips.
- Fitting is done by `pipeline/creator/fitpiece.py SRC PIECE BASE OUT`, or `build_set.sh SRC BASE pieces...`:
  - kNN segmentation of the source character into skin/hair/top/bottom/shoes
  - retarget to the base by joint deltas (rigid head transform for hair)
  - push out of the base surface (`PUSH` 0.011 for top/bottom, 0.004 for hair/shoes), weld-aware smoothing
  - weights copied from the base body
  - hand/forearm weights stripped for tops/bottoms
  - hair faces over the face removed.

## Adding Hair Pack / Clothing Pack items
1. Generate front/back/side of the item worn on the plain base body. Use an image edit of `gen/base_<g>_*.png`, so the pose and proportions match.
2. Shape (step 3) → prep/uv/bake (steps 4–5) → `build_set.sh <item> base_<g> <slot>`.
   - Outerwear: segment as `top` with a larger `PUSH` (about 0.02).
   - Accessories/jewelry: crop by bone region.
3. Add the entry to the creator wearables manifest with its tint fields.

## Known limits
- Contact points between the hands and hips leave small holes/fragments. A wider A-pose fixes this at generation time.
- Pieces embed the full 2048 source atlas. They need UV repacking per piece, to 512–1024.
- The body shows through under thin clothes (grey bra edge under the Myah crop top). This needs per-slot body hide masks.
- Skin, hair and cloth tint aren't wired up yet; the textures are baked colour.
- Hair textures are baked; there are no hair cards. The curly hair reads well from the back but is noisy near the shoulders.
- The tee logo is the lineup circles; the old renders had a "LoftLife" wordmark.
