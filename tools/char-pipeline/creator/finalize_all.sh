#!/bin/bash
# finalize_all.sh -> creator/final/{male,female}/ll_*.glb from creator/out + pipeline/creator/items.tsv
cd /workspace/loftlife-characters; PY=./venv/bin/python; F=creator/final
mkdir -p $F/male $F/female
for g in male female; do [ -f $F/$g/ll_scan_body.glb ] && [ -z "$REBODY" ] || $PY pipeline/creator/finalize.py body rig/ll_base_$g.glb $F/$g/ll_scan_body.glb --name LL_scan_body_$g; done
grep -v '^#' pipeline/creator/items.tsv | while IFS=$'\t' read src slot id label tint tex dc pub; do
  [ -n "$ONLY" ] && [[ ! " $ONLY " =~ " $id " ]] && continue
  for g in male female; do
    in=creator/out/ll_${slot}_${src}__base_$g.glb; [ -f $in ] || { echo "missing $in"; continue; }
    $PY pipeline/creator/finalize.py piece $in $F/$g/ll_${id}.glb --slot $slot --body $F/$g/ll_scan_body.glb --tint $tint --tex $tex --name LL_${id} 2>&1 | tail -1
  done
done
