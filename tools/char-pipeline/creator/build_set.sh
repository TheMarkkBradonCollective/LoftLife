#!/bin/bash
# build_set.sh SRC BASE pieces...   -> creator/out/ll_<slot>_<src>__<base>.glb
cd /workspace/loftlife-characters; SRC=$1; BASE=$2; shift 2; mkdir -p creator/out creator/work
for pc in "$@"; do
  ./venv/bin/python pipeline/creator/fitpiece.py $SRC $pc $BASE creator/work/${SRC}_${pc}_on_${BASE} 2>&1 | grep -E "wrote|Error"
  NOANIM=1 ./venv/bin/python pipeline/rig/build_rigged.py creator/work/${SRC}_${pc}_on_${BASE}_static.glb rig/${BASE}_joints.json creator/work/${SRC}_${pc}_on_${BASE}_weights.npz creator/out/ll_${pc}_${SRC}__${BASE}.glb LL_${pc}_${SRC} | tail -1
done
