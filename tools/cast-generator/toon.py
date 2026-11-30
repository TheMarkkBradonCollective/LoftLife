"""Cartoon deformation shared by the cast body builder and the wardrobe generator.
All positions are bind-pose (rest) space of the CharacterCreator rig; bones are NOT moved,
so the skeleton, inverse bind matrices and the 12 animations stay identical."""
import numpy as np
import glb as G
_B=G.body('src/base_body_anim.glb'); _g=_B['glb']; _j=_g.j
JN=_B['joints']; BP=_B['bonePos']; HI=JN.index('head'); NI=JN.index('neck_01')
HEAD_S=1.17      # whole head (incl. hair/hats skinned to head) scaled about the head joint
EYE_S=1.6       # eyes + sockets scaled about each eye centre
EYE_R0,EYE_R1=0.016,0.054
# eye centres from the eyeball primitive
_p=_j['meshes'][3]['primitives'][0]; _E=_g.acc(_p['attributes']['POSITION'])
EYE_C={s:_E[(_E[:,0]>0) if s=='l' else (_E[:,0]<0)].mean(0) for s in 'lr'}
for s in 'lr': EYE_C[s][2]=_E[:,2].min()+0.0125   # sphere centre, behind the visible front
PIV=BP['head'].copy()
# per-morph translation of the eye centres and of the head, so the cartoon scaling follows the morphs
# (CC morphs move the whole head several cm; scaling deltas naively would shrink the eyes back)
_tn=_j['meshes'][0]['extras']['targetNames']
_bp=_j['meshes'][0]['primitives'][0]; _BW=_g.acc(_bp['attributes']['WEIGHTS_0']); _BJ=_g.acc(_bp['attributes']['JOINTS_0']).astype(int)
_bhw=(_BW*(_BJ==HI)).sum(1)>0.99
TE={}; TH={}
for _k,_n in enumerate(_tn):
    _te=_g.acc(_p['targets'][_k]['POSITION']); _tb=_g.acc(_bp['targets'][_k]['POSITION'])
    TE[_n]={s:_te[(_E[:,0]>0) if s=='l' else (_E[:,0]<0)].mean(0) for s in 'lr'}
    TH[_n]=_tb[_bhw].mean(0)
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
EYE_RZ=EYE_R1   # depth scaling fades out much sooner than the in-plane scaling -> no 'goggle' bulge
def eyef(d,hw):
    fxy=1+(EYE_S-1)*ss(EYE_R1,EYE_R0,d)*hw
    fz=1+(EYE_S-1)*ss(EYE_RZ,EYE_R0,d)*hw
    return np.stack([fxy,fxy,fz],1)
def headw(J,W,neck=0.0):
    J=np.asarray(J); W=np.asarray(W)
    return (W*(J==HI)).sum(1)+neck*(W*(J==NI)).sum(1)
def deform(P,hw):
    """P (n,3) rest positions, hw (n,) head weight in [0,1]."""
    P=np.asarray(P,float).copy(); hw=np.asarray(hw,float)
    for s in 'lr':
        c=EYE_C[s]; d=np.linalg.norm(P-c,axis=1)
        f=eyef(d,hw)
        P=c+(P-c)*f
    f=1+(HEAD_S-1)*hw
    return PIV+(P-PIV)*f[:,None]
def factors(P,hw):
    P=np.asarray(P,float); hw=np.asarray(hw,float); fe={}
    Q=P.copy()
    for s in 'lr':
        c=EYE_C[s]; d=np.linalg.norm(Q-c,axis=1); fe[s]=eyef(d,hw)
        Q=c+(Q-c)*fe[s]
    return fe,1+(HEAD_S-1)*hw
def deform_delta(P,hw,name,T,fac=None):
    """new morph delta for target `name` with original delta T (n,3)."""
    fe,fh=fac or factors(P,hw); T=np.asarray(T,float)
    for s in 'lr': T=fe[s]*T+(1-fe[s])*TE[name][s]
    return fh[:,None]*T+(1-fh)[:,None]*TH[name]
def deform_rigid(P):
    return deform(P,np.ones(len(P)))
