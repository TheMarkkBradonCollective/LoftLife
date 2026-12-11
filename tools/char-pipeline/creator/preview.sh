#!/bin/bash
# preview.sh NAME GENDER CLIP FRAC "TINT" item_files...   (item files relative to creator/final/GENDER/)
cd /workspace/loftlife-characters; n=$1; g=$2; clip=$3; fr=$4; tint=$5; shift 5; D=creator/final/$g
ps=(); for i in "$@"; do ps+=($D/$i); done
mkdir -p creator/work/r
./venv/bin/python pipeline/creator/preview_hide.py $D/ll_scan_body.glb creator/work/r/${n}_body.glb "${ps[@]}"
TINT="$tint" /workspace/tools/blender-4.2.9-linux-x64/blender -b -P pipeline/creator/render_outfit.py -- creator/work/r/${n}_body.glb creator/work/r/$n $clip $fr "${ps[@]}" >/dev/null 2>&1
python3 -c "
from PIL import Image
ims=[Image.open('creator/work/r/${n}_'+v+'.png').convert('RGBA') for v in ('front','34','back')]
W=Image.new('RGB',(560*3,1000),'white')
for i,im in enumerate(ims): W.paste(im,(560*i,0),im)
W.save('previews/${n}.png')"
