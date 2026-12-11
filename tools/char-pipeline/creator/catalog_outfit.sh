#!/bin/bash
# catalog_outfit.sh cNN : gen/cNN_{front,back,side}.png -> shape -> bake -> rig -> seg -> fit on both bases -> items.tsv rows
set -e; o=$1; cd /workspace/loftlife-characters; PY=./venv/bin/python
row=$(grep -P "^$o\t" catalog/outfits.tsv); g=$(echo "$row"|cut -f2); pieces=$(echo "$row"|cut -f4)
H=1.80; [ $g = female ] && H=1.70
[ -f raw/$o-Hunyuan3D-2mv-mv-shape.glb ] || for t in 1 2 3 4 5 6; do $PY pipeline/hy_shape.py $o tencent/Hunyuan3D-2mv mv >/dev/null 2>&1 && break; echo "shape retry $t"; sleep 120; done
[ -f rig/ll_$o.glb ] || SPECKCLEAN=1 BASE=base_$g pipeline/run_char.sh $o $H | tail -1
$PY pipeline/creator/auto_seg.py $o
slots=$(echo $pieces | tr ',' '\n' | cut -d= -f1 | sed 's/^dress$/top/' | tr '\n' ' ')
for b in base_male base_female; do pipeline/creator/build_set.sh $o $b $slots | grep -c wrote; done
# items.tsv rows (dress pieces are fitted as 'top' segments and published in the dress slot)
for p in $(echo $pieces | tr ',' ' '); do slot=${p%%=*}; item=$(echo ${p#*=} | cut -d: -f1)
  grep -qP "\t$item\t" pipeline/creator/items.tsv && continue
  cat=$(grep -P "\t$item\t" catalog/catalog.tsv | head -1); label=$(echo "$cat"|cut -f2); dc=$(echo "$cat"|cut -f7)
  tint=color; echo "$label" | grep -qiE "logo|graphic|plaid|camo|colorblock|varsity|jersey" && tint=none; tex=1024; [ $slot = shoes ] && tex=512
  fslot=$slot; [ $slot = dress ] && fslot=top
  printf "%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n" $o $fslot $item "$(echo $label | sed 's/\b./\u&/g')" $tint $tex "$dc" $slot >> pipeline/creator/items.tsv
done
echo "OUTFIT_DONE $o"
