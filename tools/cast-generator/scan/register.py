# venv: register.py render_front.png input.jpg H z0 z1 xh  -> prints best ds dx dz
import sys, numpy as np
from PIL import Image
rp, ip, H, z0, z1, xh = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5]), float(sys.argv[6])
R=Image.open(rp).convert('RGBA'); bg=Image.new('RGBA',R.size,(255,255,255,255)); bg.alpha_composite(R); R=np.asarray(bg.convert('L'),float)
I=np.asarray(Image.open(ip).convert('L'),float)
Rh,Rw=R.shape; ppm=Rh/(H*1.12); cz=H/2
fg=I<237; ys=np.where(fg.any(1))[0]; xs=np.where(fg.any(0))[0]
top,bot=ys.min(),ys.max(); x0,x1=xs.min(),xs.max(); sc=(bot-top)/H; cxp=(x0+x1)/2
X,Z=np.meshgrid(np.linspace(-xh,xh,90),np.linspace(z0,z1,120)); X=X.ravel(); Z=Z.ravel()
def samp(img,px,py):
    h,w=img.shape; px=np.clip(px,0,w-1.001); py=np.clip(py,0,h-1.001); x0_=px.astype(int); y0_=py.astype(int); fx=px-x0_; fy=py-y0_
    return img[y0_,x0_]*(1-fx)*(1-fy)+img[y0_,x0_+1]*fx*(1-fy)+img[y0_+1,x0_]*(1-fx)*fy+img[y0_+1,x0_+1]*fx*fy
rv=samp(R, Rw/2+X*ppm, Rh/2-(Z-cz)*ppm); rv=(rv-rv.mean())/rv.std()
best=(-9,None)
for ds in np.linspace(0.94,1.06,13):
  for dx in range(-24,25,2):
    for dz in range(-30,31,2):
      iv=samp(I, cxp+dx+X*sc*ds, bot-dz-Z*sc*ds)  # image rows top-down
      iv=(iv-iv.mean())/(iv.std()+1e-6); c=(rv*iv).mean()
      if c>best[0]: best=(c,(ds,dx,dz))
c,(ds,dx,dz)=best
# refine
for ds2 in np.linspace(ds-0.01,ds+0.01,5):
  for dx2 in np.arange(dx-2,dx+2.5,0.5):
    for dz2 in np.arange(dz-2,dz+2.5,0.5):
      iv=samp(I, cxp+dx2+X*sc*ds2, bot-dz2-Z*sc*ds2); iv=(iv-iv.mean())/(iv.std()+1e-6); c2=(rv*iv).mean()
      if c2>best[0]: best=(c2,(ds2,dx2,dz2))
print("NCC %.3f ds %.4f dx %.1f dz %.1f (zero-offset NCC below)"%(best[0],*best[1]))
iv=samp(I, cxp+X*sc, bot-Z*sc); iv=(iv-iv.mean())/(iv.std()+1e-6); print("baseline NCC %.3f"%((rv*iv).mean()))
