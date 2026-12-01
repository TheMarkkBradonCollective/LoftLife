"""Cartoon SOLID hair for the creator: CC0 CharacterCreator hair cards -> one smooth, chunky toon volume.

The CC0 guide hairs are alpha-masked cards (realistic). We sample the cards into a voxel grid,
close/fill it, blur and run marching cubes, so every style becomes a single smooth sculpted shape
(the look of the LoftLife hair pack). Skinning + shape-key deltas are copied from the nearest guide
vertex, so the result follows the 53-bone rig, every animation and every creator slider.
"""
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage import measure
from wardrobe import *
import glb as G2

def load_guide(guide):
    g=G2.GLB(guide); p=g.j['meshes'][0]['primitives'][0]; A=p['attributes']
    HP=g.acc(A['POSITION']); HJ=g.acc(A['JOINTS_0']).astype(np.int64); HW=g.acc(A['WEIGHTS_0'])
    HI=g.acc(p['indices']).reshape(-1,3).astype(np.int64)
    names=g.j['meshes'][0]['extras']['targetNames']; HT={n:g.acc(t['POSITION']) for n,t in zip(names,p['targets']) if n in KEEP}
    for t in KEEP: HT.setdefault(t,np.zeros_like(HP))
    if TOON:
        hw=toon.headw(HJ,HW); fac=toon.factors(HP,hw)
        HT={n:toon.deform_delta(HP,hw,n,T,fac)*(np.abs(T).sum(1)>0)[:,None] for n,T in HT.items()}
        HP=toon.deform(HP,hw)
    return HP,HI,HJ,HW,HT

def sample_tris(P,I,step):
    a,b,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]
    out=[a,b,c]
    L=np.maximum(np.linalg.norm(b-a,axis=1),np.linalg.norm(c-a,axis=1))
    n=np.clip(np.ceil(L/step).astype(int),1,40)
    for k in np.unique(n):
        sel=n==k
        if k<2: out.append((a[sel]+b[sel]+c[sel])/3); continue
        u,v=np.meshgrid(np.linspace(0,1,k+1),np.linspace(0,1,k+1)); m=(u+v)<=1; u=u[m]; v=v[m]
        A_,B_,C_=a[sel],b[sel],c[sel]
        out.append((A_[:,None]+u[None,:,None]*(B_-A_)[:,None]+v[None,:,None]*(C_-A_)[:,None]).reshape(-1,3))
    return np.vstack(out)

def taubin_mesh(V,F,iters=12,lam=0.5,mu=-0.53):
    import scipy.sparse as sp
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); e=np.concatenate([e,e[:,::-1]])
    A=sp.coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),shape=(len(V),len(V))).tocsr(); A.data[:]=1
    D=sp.diags(1/np.maximum(np.asarray(A.sum(1)).ravel(),1))@A
    for _ in range(iters):
        V=V+lam*(D@V-V); V=V+mu*(D@V-V)
    return V

def solid_hair(id,guide,color='#2a1d17',voxel=0.0065,close=2,dilate=1,blur=1.1,iso=0.5,ymin=None,inflate=0.0,cap=True,
               extra_points=None,cut=None,smooth=10,rough=0.8,max_tris=7000):
    HP,HI,HJ,HW,HT=load_guide(guide)
    S=sample_tris(HP,HI,voxel*0.5)
    if extra_points is not None: S=np.vstack([S,extra_points])
    if ymin is not None: S=S[S[:,1]>ymin]
    lo=S.min(0)-voxel*6; hi=S.max(0)+voxel*6
    shape=np.ceil((hi-lo)/voxel).astype(int)+1
    occ=np.zeros(shape,bool); ijk=np.round((S-lo)/voxel).astype(int); occ[tuple(ijk.T)]=True
    st=ndimage.generate_binary_structure(3,1)
    if dilate: occ=ndimage.binary_dilation(occ,st,iterations=dilate)
    if close: occ=ndimage.binary_closing(occ,st,iterations=close)
    occ=ndimage.binary_fill_holes(occ)
    f=ndimage.gaussian_filter(occ.astype(np.float32),blur)
    V,F,_,_=measure.marching_cubes(f,iso,spacing=(voxel,voxel,voxel))
    V=V+lo; F=F[:,::-1].copy()   # outward winding
    # keep the largest pieces only (drop specks)
    import trimesh
    tm=trimesh.Trimesh(V,F,process=True); parts=tm.split(only_watertight=False)
    parts=sorted(parts,key=lambda m:-len(m.faces)); keep=[p for p in parts if len(p.faces)>0.02*len(parts[0].faces)]
    tm=trimesh.util.concatenate(keep); V=np.asarray(tm.vertices); F=np.asarray(tm.faces)
    V=taubin_mesh(V,F,iters=smooth)
    if len(F)>max_tris:   # chunky toon hair does not need marching-cubes density
        import fast_simplification
        V,F=fast_simplification.simplify(V.astype(np.float32),F.astype(np.int32),target_reduction=1-max_tris/len(F))
        V=np.asarray(V,float); F=np.asarray(F,np.int64)
    if cut is not None:
        keepf=~cut(V[F].mean(1)); F=F[keepf]
    if inflate:
        N=vnormals(V,F); V=V+N*inflate
    # skin + deltas from nearest guide vertex
    tree=cKDTree(HP); _,nn=tree.query(V)
    part=Part(V,F,np.zeros(len(V),np.int64),mat(f'Hair_{id}',color,rough=rough),uv=np.zeros((len(V),2)),deltas={t:HT[t][nn] for t in KEEP})
    part.J=HJ[nn]; part.W=HW[nn]
    out=[part]
    if cap:
        c=shell(scalp_mask_long(),0.003,mat(f'Hair_{id}_cap',color,rough=1.0)); smooth_hems(c); out.insert(0,c)
    return out

def buzz(id,color='#1d1816'):
    s=shell(scalp_mask(),0.0032,mat(f'Hair_{id}',color,rough=1.0)); smooth_hems(s); return [s]

def puff(id,color='#141010',seed=11,top=True,r=0.016,count=1):
    """Cartoon high puff / bun: coil blobs packed into ellipsoid(s) on the crown, over a slick cap."""
    rng=np.random.default_rng(seed)
    capm=scalp_mask_long()
    capp=shell(capm,0.0035,mat(f'Hair_{id}_cap',color,rough=0.9)); smooth_hems(capp)
    hv=np.where((HEADW>0.98)&(Y>1.6))[0]
    top_i=hv[np.argmax(P0[hv,1]-0.6*P0[hv,2])] if top else hv[np.argmax(P0[hv,1])]
    c0=P0[top_i]+np.array([0,0.045*HS,-0.01*HS])
    geoms=[];src=[]
    R=np.array([0.075,0.06,0.07])*HS
    for k in range(int(260*count)):
        d=rng.normal(size=3); d/=np.linalg.norm(d); rr=rng.random()**(1/3)
        c=c0+d*R*rr
        V,F=icosphere(c,HS*r*(0.8+0.5*rng.random()),1,(1,0.9,1)); geoms.append((V,F)); src+=[top_i]*len(V)
    V,F=merge(geoms)
    blob=Part(V,F,np.array(src),mat(f'Hair_{id}',color,rough=0.85),uv=np.zeros((len(V),2)))
    return [capp,blob]

def stubble(id,color='#1a1412'):
    m=(HEADW>0.9)&(Z>0.04)&(Y>1.43)&(Y<1.505)&(np.abs(X)<0.07)
    m&=~((Y>1.478)&(Y<1.497)&(np.abs(X)<0.022)&(Z>0.1))   # keep lips clear
    p=shell(m,0.0012,mat(f'Hair_{id}',color,rough=1.0)); smooth_hems(p,iters=10)
    return [p]
