#!/bin/bash
# finish.sh name  -> work/<name>_static.glb + previews
n=$1; cd /workspace/loftlife-characters
./venv/bin/python -c "from PIL import Image;Image.open('work/${n}_tex.png').save('work/${n}_tex.jpg',quality=92)"
./venv/bin/python pipeline/v2/writeglb.py work/${n}_uv.npz work/${n}_tex.jpg work/${n}_static.glb LL_${n}
/workspace/tools/blender-4.2.9-linux-x64/blender -b -P pipeline/v2/render.py -- work/${n}_static.glb previews/${n}_v2_hi 1600 front,34,back >/dev/null 2>&1
python3 - <<P
from PIL import Image
ims=[Image.open(f'previews/${n}_v2_hi_{v}.png') for v in ['front','34','back']]
w,h=ims[0].size
o=Image.new('RGB',(3*w,h),'white')
for k,i in enumerate(ims): o.paste(i,(k*w,0),i)
o.save('previews/${n}_v2_sheet.png')
a=Image.new('RGB',(w,h),'white'); a.paste(ims[0],(0,0),ims[0]); a.crop((int(w*0.3),0,int(w*0.7),int(h*0.2))).resize((560,int(560*0.2*h/(0.4*w)))).save('previews/${n}_face.png')
P
