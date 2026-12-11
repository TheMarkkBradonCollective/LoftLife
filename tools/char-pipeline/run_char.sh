#!/bin/bash
# run_char.sh NAME HEIGHT [TORSO_R]  : raw shape -> prep -> uv -> bake -> static glb -> rigged glb (rig/ll_<NAME>.glb)
# env: HAIRCLEAN / SPECKCLEAN passed to bake; SKIP_BAKE=1 to reuse the texture
set -e; n=$1; H=$2; TR=${3:-0.12}; cd /workspace/loftlife-characters
B=/workspace/tools/blender-4.2.9-linux-x64/blender; PY=./venv/bin/python
if [ -z "$SKIP_BAKE" ]; then
$B -b -P pipeline/v2/prep.py -- raw/${n}-Hunyuan3D-2mv-mv-shape.glb $H 60000 work/${n}_prep.npz >/dev/null 2>&1
$PY pipeline/v2/uv.py work/${n}_prep.npz work/${n}_uv.npz 2048 | tail -1
$PY pipeline/v2/bake.py work/${n}_uv.npz $n 2048 work/${n}_tex | tail -1
pipeline/v2/finish.sh $n
fi
$PY pipeline/rig/autolm.py $n work/${n}_static.glb 2>/dev/null | tail -1; $PY -c "
import json,copy; p='pipeline/rig/landmarks.json'; d=json.load(open(p))
if '$n' in d: raise SystemExit
b=copy.deepcopy(d['${BASE:-base_male}'])
for k in ('pelvis','spine_01','spine_02','spine_03','neck_01','head'): b[k]=b[k][0] if isinstance(b[k],list) else b[k]
d['$n']=b; json.dump(d,open(p,'w'),indent=1); print('autolm failed: seeded from base')"
$PY - <<P
import json
p="pipeline/rig/landmarks.json"; d=json.load(open(p)); L=d["$n"]; B=d["${BASE:-base_male}"]
# garments widen the silhouette: keep shoulders/clavicles/hips within 2 cm of the base body this outfit was generated on
# outfit characters are generated from the base body image in the same pose, so the arm/hip landmarks come from the base
# (autolm is fooled by puffy sleeves and hands against cargo pockets)
for k in ("shoulder","elbow","wrist","tip","hip","clav"):
    L[k]=list(B[k])
json.dump(d,open(p,"w"),indent=1); print("shoulder",L["shoulder"])
P
$PY pipeline/rig/spinefix.py $n work/${n}_static.glb | tail -1
$PY pipeline/rig/joints.py $n work/${n}_static.glb rig/${n}_joints.json | tail -1
$B -b -P pipeline/rig/weights.py -- work/${n}_static.glb rig/${n}_joints.json rig/${n}_weights.npz 2>&1 | grep -iE "error|wrote" | tail -2
$PY pipeline/rig/hairweights.py rig/${n}_joints.json rig/${n}_weights.npz | tail -1
TORSO_R=$TR $PY pipeline/rig/armclean.py rig/${n}_joints.json rig/${n}_weights.npz | tail -1
CUTARM=1 $PY pipeline/rig/build_rigged.py work/${n}_static.glb rig/${n}_joints.json rig/${n}_weights.npz rig/ll_${n}.glb LL_${n} | tail -1
echo "DONE $n"
