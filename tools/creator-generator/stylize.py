"""Cartoon BODY stylisation for the LoftLife creator base body (head/eyes are handled by toon.py).

Works in the CharacterCreator bind pose. Bones are never moved, so the skeleton, inverse bind
matrices and the 12 animation clips are untouched; only vertex positions (and the morph deltas,
re-derived as STY(P+T)-STY(P)) change. Three passes:
  1. Taubin smoothing (no shrink) with a per-region strength: removes realistic anatomy
     (collarbones, pecs/abs, nipples, groin, knee/elbow bumps, veins) -> doll/mannequin surface.
  2. Limb thickening about each bone segment (weighted by skin weights, so joints blend):
     softer, chunkier cartoon arms, forearms and calves.
  3. Hands scaled up about the wrist with fatter fingers -> readable cartoon hands.
"""
import numpy as np, scipy.sparse as sp
import glb as G
_B=G.body('src/base_body_anim.glb')
JN=_B['joints']; BP=_B['bonePos']; P_ORIG=_B['P']; F=_B['I']; J=_B['J']; W=_B['W']
NV=len(P_ORIG)
key=np.round(P_ORIG/1e-5).astype(np.int64); _,WELD=np.unique(key,axis=0,return_inverse=True); WELD=WELD.ravel(); NW=WELD.max()+1
_e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); _e=WELD[_e]; _e=np.concatenate([_e,_e[:,::-1]])
A=sp.coo_matrix((np.ones(len(_e)),(_e[:,0],_e[:,1])),shape=(NW,NW)).tocsr(); A.data[:]=1
DEG=np.asarray(A.sum(1)).ravel(); AVG=sp.diags(1/np.maximum(DEG,1))@A
CNT=np.bincount(WELD,minlength=NW)
def bw(*names):
    idx=[JN.index(n) for n in names if n in JN]; return (W*np.isin(J,idx)).sum(1)
FING=lambda s:[f'{f}_{n}_{s}' for f in ['index','middle','ring','pinky','thumb'] for n in ['01','02','03']]
G_HEAD=bw('head'); G_NECK=bw('neck_01')
G_HAND=bw('hand_l','hand_r',*FING('l'),*FING('r')); G_FOOT=bw('foot_l','foot_r','ball_l','ball_r')
G_TORSO=bw('spine_01','spine_02','spine_03','clavicle_l','clavicle_r'); G_PELV=bw('pelvis','Root')
G_ARM=bw('upperarm_l','upperarm_r','lowerarm_l','lowerarm_r'); G_LEG=bw('thigh_l','thigh_r','calf_l','calf_r')
# smoothing strength per vertex (0 = keep, 1 = full)
STRENGTH=np.clip(1.0*G_TORSO+1.0*G_PELV+1.0*G_ARM+0.85*G_LEG+0.45*G_NECK+0.15*G_HAND+0.5*G_FOOT,0,1)
STRENGTH*=np.clip(1-1.6*G_HEAD,0,1)
_sw=np.bincount(WELD,STRENGTH,minlength=NW)/np.maximum(CNT,1)
ITERS=int(__import__('os').environ.get('LL_STY_ITERS','12'))
def taubin(P,s=_sw,iters=ITERS,lam=0.55,mu=-0.58):
    Pw=np.zeros((NW,3)); np.add.at(Pw,WELD,P); Pw/=np.maximum(CNT,1)[:,None]
    k=s[:,None]
    for _ in range(iters):
        Pw=Pw+lam*k*(AVG@Pw-Pw)
        Pw=Pw+mu*k*(AVG@Pw-Pw)
    return Pw[WELD]
# (groin / areola flattening happens in _flatten below)
X,Y,Z=P_ORIG.T
def seg(a,b,P):
    d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); return a+t[:,None]*d
# limb thickening: bone -> (child, radial scale, constant push in metres)
THICK={}
for s in 'lr':
    THICK['upperarm_'+s]=('lowerarm_'+s,1.16,0.005)
    THICK['lowerarm_'+s]=('hand_'+s,1.24,0.006)
    THICK['thigh_'+s]=('calf_'+s,1.05,0.003)
    THICK['calf_'+s]=('foot_'+s,1.10,0.004)
THICK['neck_01']=('head',1.06,0.002)
HAND_S=1.14; FING_R=1.22
def thicken(P):
    D=np.zeros_like(P)
    for b,(c,k,c0) in THICK.items():
        w=(W*(J==JN.index(b))).sum(1); m=w>0
        if not m.any(): continue
        q=seg(BP[b],BP[c],P[m]); r=P[m]-q; rl=np.linalg.norm(r,axis=1,keepdims=True); rh=r/np.maximum(rl,1e-9)
        D[m]+=w[m,None]*(r*(k-1)+rh*c0)
    # hands: scale about the wrist (whole hand incl. fingers)
    for s in 'lr':
        hw=bw('hand_'+s,*FING(s)); m=hw>0
        D[m]+=hw[m,None]*(P[m]-BP['hand_'+s])*(HAND_S-1)
        for f in ['index','middle','ring','pinky','thumb']:
            for n,nx in (('01','02'),('02','03'),('03',None)):
                b=f'{f}_{n}_{s}'; w=(W*(J==JN.index(b))).sum(1); mm=w>0
                if not mm.any(): continue
                a=BP[b]; e=BP[f'{f}_{nx}_{s}'] if nx else a+(BP[b]-BP[f'{f}_02_{s}'])
                q=seg(a,e,P[mm]); D[mm]+=w[mm,None]*(P[mm]-q)*(FING_R-1)*HAND_S
    return P+D
# anatomy removal: inside a small disc the surface is replaced by a quadratic height field z=f(x,y)
# fitted (per shape, so it follows every morph) to the ring around it -> smooth doll surface.
def _disc(c,r_full,r_edge,r_ring):
    d=np.linalg.norm(P_ORIG-np.array(c),axis=1)
    inner=np.where(d<r_edge)[0]; ring=np.where((d>=r_edge)&(d<r_ring))[0]
    w=np.clip((r_edge-d[inner])/(r_edge-r_full),0,1); w=w*w*(3-2*w)
    return inner,ring,w
DISCS=[_disc((sx,1.212,0.148),0.009,0.017,0.03) for sx in (0.10,-0.10)]+[_disc((0.0,0.80,0.10),0.02,0.05,0.08)]
def _flatten(P):
    P=P.copy()
    for inner,ring,w in DISCS:
        x,y=P[ring,0],P[ring,1]; M=np.stack([np.ones_like(x),x,y,x*x,x*y,y*y],1)
        coef,*_=np.linalg.lstsq(M,P[ring,2],rcond=None)
        xi,yi=P[inner,0],P[inner,1]; f=np.stack([np.ones_like(xi),xi,yi,xi*xi,xi*yi,yi*yi],1)@coef
        P[inner,2]=P[inner,2]*(1-w)+f*w
    return P
def STY(P):
    S1=taubin(P,s=np.ones(NW),iters=ITERS,lam=0.5,mu=-0.0)   # plain Laplacian (Taubin amplified nipple-scale bumps)
    Q=P+STRENGTH[:,None]*(S1-P)
    return thicken(_flatten(Q))
