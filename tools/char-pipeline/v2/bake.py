# venv: bake.py mesh_uv.npz name texsize out_prefix   -> out_prefix.png (+ _w.png coverage) and registration json
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage
d=np.load(sys.argv[1]); name=sys.argv[2]; TS=int(sys.argv[3]); outp=sys.argv[4]
CO=d['co'].astype(np.float64); N=d['n'].astype(np.float64); F=d['f']; UV=d['uv'].astype(np.float64)
N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9
G='/workspace/loftlife-characters/gen/'
def load(p, flip=False):
    im=Image.open(p).convert('RGB')
    if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    return np.asarray(im).astype(np.float32)/255
VIEWS=[ # name, file, dir to camera, image-right vector, weight, flip
 ('front',G+f'{name}_front.png',(0,-1,0),(1,0,0),1.0,False),
 ('back', G+f'{name}_back.png', (0,1,0),(-1,0,0),1.0,False),
 ('left', G+f'{name}_side.png', (1,0,0),(0,1,0),0.8,False),
 ('right',G+f'{name}_side.png', (-1,0,0),(0,-1,0),0.45,True),
]
def raster_tris(P2, Z, W, H, vals=None):
    """z-buffer raster of triangles given 2D pixel coords P2 (V,2) per vertex, depth Z (V,). returns zbuf (H,W) larger=closer"""
    zb=np.full((H,W),-1e9)
    tri=P2[F]; tz=Z[F]
    mn=np.floor(tri.min(1)).astype(int); mx=np.ceil(tri.max(1)).astype(int)
    for i in range(len(F)):
        x0,y0=max(mn[i,0],0),max(mn[i,1],0); x1,y1=min(mx[i,0],W-1),min(mx[i,1],H-1)
        if x1<x0 or y1<y0: continue
        a,b,c=tri[i]; xs,ys=np.meshgrid(np.arange(x0,x1+1)+0.5,np.arange(y0,y1+1)+0.5)
        den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
        if abs(den)<1e-12: continue
        l0=((b[1]-c[1])*(xs-c[0])+(c[0]-b[0])*(ys-c[1]))/den
        l1=((c[1]-a[1])*(xs-c[0])+(a[0]-c[0])*(ys-c[1]))/den; l2=1-l0-l1
        m=(l0>=-1e-4)&(l1>=-1e-4)&(l2>=-1e-4)
        if not m.any(): continue
        z=l0*tz[i,0]+l1*tz[i,1]+l2*tz[i,2]
        sub=zb[y0:y1+1,x0:x1+1]; upd=m&(z>sub); sub[upd]=z[upd]
    return zb
def fgmask(img):
    nw=img.min(2)>0.975
    lab,_=ndimage.label(nw); border=np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])); border=border[border>0]
    return ~np.isin(lab,border)
reg={}
_rng=np.random.default_rng(0); _t=_rng.integers(0,len(F),300000); _l=_rng.dirichlet((1,1,1),300000)
SP=np.einsum('nk,nkd->nd',_l,CO[F[_t]])
views=[]
import os
VIEWS=[x for x in VIEWS if os.path.exists(x[1])]
for vn,fp,dv,rv,wt,flip in VIEWS:
    img=load(fp,flip); H,W=img.shape[:2]
    dv=np.array(dv,float); rv=np.array(rv,float)
    u=CO@rv; v=CO[:,2]; depth=CO@dv
    fg=fgmask(img); ys=np.where(fg.any(1))[0]; xs=np.where(fg.any(0))[0]
    top,bot=ys.min(),ys.max(); 
    # rows near feet/head for x centering (robust to white tee): use full fg bbox centre
    cx=(xs.min()+xs.max())/2
    a0=(bot-top)/(v.max()-v.min()); 
    best=None
    def score(a,dx,dy):
        px=np.stack([cx+dx+(u-(u.max()+u.min())/2)*a, bot+dy-(v-v.min())*a],1)
        q=(SP@rv)
        qx=(cx+dx+(q-(u.max()+u.min())/2)*a)/4; qy=(bot+dy-(SP[:,2]-v.min())*a)/4
        sil=np.zeros((H//4,W//4),bool); ix=np.clip(qx.astype(int),0,W//4-1); iy=np.clip(qy.astype(int),0,H//4-1); sil[iy,ix]=True
        sil=ndimage.binary_closing(sil,iterations=2)
        f4=fg[2::4,2::4][:H//4,:W//4]
        return (sil&f4).sum()/((sil|f4).sum()+1), px
    for a in a0*np.array([0.96,0.98,1.0,1.02,1.04]):
        for dx in range(-12,13,3):
            for dy in range(-12,13,3):
                s,_=score(a,dx,dy)
                if best is None or s>best[0]: best=(s,a,dx,dy)
    s,a,dx,dy=best
    for a2 in a*np.array([0.99,1.0,1.01]):
        for dx2 in (dx-2,dx,dx+2):
            for dy2 in (dy-2,dy,dy+2):
                s2,_=score(a2,dx2,dy2)
                if s2>best[0]: best=(s2,a2,dx2,dy2)
    s,a,dx,dy=best
    # band registration (head / torso+arms / legs), full res
    uc=(u.max()+u.min())/2; Hm=CO[:,2].max()
    BANDS=[('head',0.82*Hm,9.0,20),('upper',0.47*Hm,0.82*Hm,12),('lower',-1.0,0.47*Hm,10)]
    BP={}
    for bn,z0,z1,R in BANDS:
        hs=SP[(SP[:,2]>z0)&(SP[:,2]<=z1)]
        ylo=int(bot+dy-(min(z1,Hm+0.05)-v.min())*a)-12; yhi=int(bot+dy-(z0-v.min())*a)
        ylo=max(ylo,0); yhi=min(max(yhi,ylo+1),H)
        def hscore(a_,dx_,dy_):
            qx=(cx+dx_+(hs@rv-uc)*a_); qy=(bot+dy_-(hs[:,2]-v.min())*a_)
            sil=np.zeros((H,W),bool); ix=np.clip(qx.astype(int),0,W-1); iy=np.clip(qy.astype(int),0,H-1); sil[iy,ix]=True
            sil=ndimage.binary_closing(sil,iterations=2)[ylo:yhi]; f=fg[ylo:yhi]
            return (sil&f).sum()/((sil|f).sum()+1)
        hb=(hscore(a,dx,dy),a,dx,dy)
        for a2 in a*np.array([0.97,0.985,1.0,1.015,1.03]):
            for dx2 in range(dx-R,dx+R+1,5):
                for dy2 in range(dy-R,dy+R+1,5):
                    s2=hscore(a2,dx2,dy2)
                    if s2>hb[0]: hb=(s2,a2,dx2,dy2)
        _,a1_,dx1,dy1=hb
        for a2 in a1_*np.array([0.993,1.0,1.007]):
            for dx2 in range(dx1-3,dx1+4):
                for dy2 in range(dy1-3,dy1+4):
                    s2=hscore(a2,dx2,dy2)
                    if s2>hb[0]: hb=(s2,a2,dx2,dy2)
        reg[vn+'_'+bn]=dict(iou=float(hb[0]),a=float(hb[1]),dx=hb[2],dy=hb[3])
        BP[bn]=dict(a=hb[1],dx=hb[2],dy=hb[3],cx=cx,bot=bot,uc=uc,vmin=v.min())
    HEADP=BP
    GLOBP=dict(a=a,dx=dx,dy=dy,cx=cx,bot=bot,uc=uc,vmin=v.min())
    px=np.stack([cx+dx+(u-(u.max()+u.min())/2)*a, bot+dy-(v-v.min())*a],1)
    zb=raster_tris(px, depth, W, H)
    reg[vn]=dict(iou=float(s),a=float(a),dx=dx,dy=dy); print(vn,reg[vn],flush=True)
    fgE=ndimage.binary_erosion(fg,iterations=2)
    views.append((vn,img,dv,px,depth,zb,wt,fgE,GLOBP,HEADP))
# UV raster: per texel position/normal
P2=UV*TS
HEADZ=CO[:,2].max()*0.83
pos=np.zeros((TS,TS,3)); nrm=np.zeros((TS,TS,3)); cov=np.zeros((TS,TS),bool)
tri=P2[F]; mn=np.floor(tri.min(1)).astype(int); mx=np.ceil(tri.max(1)).astype(int)
for i in range(len(F)):
    x0,y0=max(mn[i,0],0),max(mn[i,1],0); x1,y1=min(mx[i,0],TS-1),min(mx[i,1],TS-1)
    a,b,c=tri[i]; xs,ys=np.meshgrid(np.arange(x0,x1+1)+0.5,np.arange(y0,y1+1)+0.5)
    den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
    if abs(den)<1e-14: continue
    l0=((b[1]-c[1])*(xs-c[0])+(c[0]-b[0])*(ys-c[1]))/den
    l1=((c[1]-a[1])*(xs-c[0])+(a[0]-c[0])*(ys-c[1]))/den; l2=1-l0-l1
    m=(l0>=-0.02)&(l1>=-0.02)&(l2>=-0.02)
    if not m.any(): continue
    vi=F[i]; L=np.stack([l0[m],l1[m],l2[m]],1)
    yy=ys[m].astype(int); xx=xs[m].astype(int)
    pos[yy,xx]=L@CO[vi]; nrm[yy,xx]=L@N[vi]; cov[yy,xx]=True
nrm/=np.linalg.norm(nrm,axis=2,keepdims=True)+1e-9
idx=np.where(cov); P=pos[idx]; Nn=nrm[idx]
acc=np.zeros((len(P),3)); wsum=np.zeros(len(P)); DBG=os.environ.get('DBG'); VC={'front':(1,0,0),'back':(0,0,1),'left':(0,1,0),'right':(1,1,0)}
for vn,img,dv,px_,depth,zb,wt,fgE,GP,HP in views:
    H,W=img.shape[:2]
    # project texel points with same mapping (fit linear map from vertex positions)
    rv=dict(front=(1,0,0),back=(-1,0,0),left=(0,1,0),right=(0,-1,0))[vn]; rv=np.array(rv,float)
    Q_u=P@rv
    def mp(Q): return Q['cx']+Q['dx']+(Q_u-Q['uc'])*Q['a'], Q['bot']+Q['dy']-(P[:,2]-Q['vmin'])*Q['a']
    Hm=CO[:,2].max(); z=P[:,2]
    def ss(e0,e1): t_=np.clip((z-e0)/(e1-e0),0,1); return t_*t_*(3-2*t_)
    t_up=ss(0.45*Hm,0.49*Hm); t_hd=ss(0.80*Hm,0.84*Hm)
    lx,ly=mp(HP['lower']); ux,uy=mp(HP['upper']); hx,hy=mp(HP['head'])
    qx=lx*(1-t_up)+ux*t_up; qy=ly*(1-t_up)+uy*t_up
    qx=qx*(1-t_hd)+hx*t_hd; qy=qy*(1-t_hd)+hy*t_hd; qd=P@dv
    ix=np.clip(qx.astype(int),0,W-1); iy=np.clip(qy.astype(int),0,H-1)
    cosv=Nn@dv
    zmin=ndimage.minimum_filter(zb,size=3)
    vis=(qd>=zb[iy,ix]-(0.008+0.03*(1-np.clip(cosv,0,1))+0.02*(P[:,2]>HEADZ)))|((qd>=zmin[iy,ix]-0.004)&(zmin[iy,ix]>-1e8))
    w=np.where(vis&(cosv>-0.05), (np.clip(cosv,0,1)**3+0.02)*wt, 0)
    # bilinear sample
    fx=np.clip(qx-0.5,0,W-1.001); fy=np.clip(qy-0.5,0,H-1.001); x0=fx.astype(int); y0=fy.astype(int); ax=(fx-x0)[:,None]; ay=(fy-y0)[:,None]
    col=img[y0,x0]*(1-ax)*(1-ay)+img[y0,x0+1]*ax*(1-ay)+img[y0+1,x0]*(1-ax)*ay+img[y0+1,x0+1]*ax*ay
    # reject samples off the eroded silhouette (background bleed)
    w=np.where(fgE[iy,ix],w,0)
    # head region: side views only where the surface faces them squarely
    head=P[:,2]>HEADZ
    if vn in ('left','right'): w=np.where(head,w*0.04,w)
    if DBG: col=np.tile(np.array(VC[vn],float),(len(col),1))
    acc+=col*w[:,None]; wsum+=w
    print(vn,'visible texels',int((w>0).sum()),flush=True)
tex=np.zeros((TS,TS,3)); have=np.zeros((TS,TS),bool)
ok=wsum>1e-6
if os.environ.get('HAIRCLEAN') and not os.environ.get('DBG'):
    from scipy.spatial import cKDTree
    C=np.zeros_like(acc); C[ok]=acc[ok]/wsum[ok,None]
    sel=np.where(ok&(P[:,2]>0.5*CO[:,2].max()))[0]
    lum=C[sel]@np.array([0.3,0.59,0.11])
    tr=cKDTree(P[sel]); _,nn=tr.query(P[sel],k=24,workers=4)
    med=np.median(lum[nn],axis=1)
    bad=(med<0.16)&(lum>0.2)
    print('hairclean replaced',int(bad.sum()))
    mc=np.median(C[sel][nn[bad]],axis=1)
    C[sel[bad]]=mc; acc[sel[bad]]=mc*wsum[sel[bad],None]
if os.environ.get('SPECKCLEAN') and not os.environ.get('DBG'):
    from scipy.spatial import cKDTree
    C=np.zeros_like(acc); C[ok]=acc[ok]/wsum[ok,None]
    sel=np.where(ok)[0]; lum=C[sel]@np.array([0.3,0.59,0.11]); sat=C[sel].max(1)-C[sel].min(1)
    cand=np.where((lum>0.72)&(sat<0.12))[0]
    tr=cKDTree(P[sel]); _,nn=tr.query(P[sel[cand]],k=40,workers=4)
    med=np.median(lum[nn],axis=1); bad=med<0.62
    print('speckclean replaced',int(bad.sum()))
    good=lum[nn]<0.62
    rep=np.array([np.median(C[sel][nn[i][good[i]]],axis=0) if good[i].any() else C[sel[cand[i]]] for i in np.where(bad)[0]])
    if len(rep): C[sel[cand[bad]]]=rep; acc[sel[cand[bad]]]=rep*wsum[sel[cand[bad]],None]
tex[idx[0][ok],idx[1][ok]]=acc[ok]/wsum[ok,None]; have[idx[0][ok],idx[1][ok]]=True
print('coverage',ok.mean())
# fill unseen covered texels from nearest seen texel in 3D
miss=~ok
if miss.any():
    from scipy.spatial import cKDTree
    t=cKDTree(P[ok]); _,nn=t.query(P[miss]); tex[idx[0][miss],idx[1][miss]]=(acc[ok]/wsum[ok,None])[nn]; have[idx[0][miss],idx[1][miss]]=True
# dilate into gutters
for _ in range(8):
    if have.all(): break
    dist,(iy,ix)=ndimage.distance_transform_edt(~have,return_indices=True)
    tex=tex[iy,ix]; break
Image.fromarray((np.clip(tex,0,1)*255).astype(np.uint8)).save(outp+'.png')
json.dump(reg,open(outp+'_reg.json','w'),indent=1)
print('done')
