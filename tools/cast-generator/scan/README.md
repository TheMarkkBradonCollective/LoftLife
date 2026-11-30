# Scan pipeline (Dre / Myah image-to-3D models)

Builds `public/models/loftlife-cast/ll_cast_{dre,myah}_scan.glb` from free image-to-3D output.
Working files live outside the repo in `/workspace/loftlife-characters/3d-gen/` (inputs, raw outputs, previews).

1. Input: front A-pose image on white (GenerateImage, matching the hair/clothing pack style).
2. Generate (anonymous HF ZeroGPU spaces, no account): `trellis2.py` (microsoft/TRELLIS.2, Dre) or
   `trellis1.py` (trellis-community/TRELLIS, Myah). Quota is small and per-IP.
3. `texprep.py` (Blender 4.2 headless): normalise to 1.72 m, feet at 0, facing +Z; decimate to ~40k tris,
   re-UV with xatlas (`xatlas_uv.py`, run in a venv), transfer the texture by ray/nearest lookup, then texture
   fixes via env vars: `PROJ` (re-project the front image onto the face, offsets from `register.py`),
   `LOGO` / `PATCH` (clean LoftLife logo), `HAIRFIX` / `HAIRSKIN` / `BLACKS` / `SMOOTHFACE` (Myah).
4. `joints.py` + `landmarks.json`: joint positions for the 53-bone CharacterCreator rig.
5. `weights.py` (Blender): heat weights on a voxel proxy, transferred to the mesh.
6. `build_rigged.py`: writes the GLB. Bone rest frames are the CharacterCreator ones rotated onto the scan's
   limbs, so the stock clips (local rotations) play unchanged; Root translation is scaled by leg length.
7. `gltf-transform resize --pattern "*orm*" 1024`, `jpeg`, `quantize`.

Exact commands used are in the 3d-gen report.
