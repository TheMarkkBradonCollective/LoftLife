# paint circles+LoftLife lockup on Dre front concept (from gen/orig), width W px
import sys; from PIL import Image; import numpy as np, cv2
W=int(sys.argv[1]) if len(sys.argv)>1 else 150
im=np.asarray(Image.open('gen/orig/dre_front.png').convert('RGB')).copy()
sat=im.max(2).astype(int)-im.min(2); m=((sat>30)&(im.mean(2)>110)).astype(np.uint8); m[:300]=0;m[420:]=0; m[:, :295]=0; m[:,435:]=0
m=cv2.dilate(m,np.ones((7,7),np.uint8)); base=cv2.inpaint(im,m*255,9,cv2.INPAINT_TELEA)
L=Image.open('/workspace/loftlife-research/LoftLife/tools/creator-generator/tex/logo_lockup_dark.png').convert('RGBA'); L=L.crop(L.getbbox())
L=L.resize((W,round(L.height*W/L.width)),Image.LANCZOS); la=np.asarray(L).astype(float)/255
cx,cy=362,365; x0=cx-W//2; y0=cy-L.height//2
reg=base[y0:y0+L.height,x0:x0+W].astype(float)
shade=np.clip(reg.mean(2,keepdims=True)/np.percentile(base[300:420,300:430].mean(2),90),0.6,1.05)
a=la[...,3:4]; base[y0:y0+L.height,x0:x0+W]=(reg*(1-a)+la[...,:3]*255*shade*a).astype(np.uint8)
Image.fromarray(base).save('gen/dre_front.png')
