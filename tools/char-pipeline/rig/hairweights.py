# venv: hairweights.py joints.json weights.npz  -> rewrites weights: long-hair verts (far from arm bones) go to head/neck/spine_03
import sys,json,numpy as np
jp,wp=sys.argv[1:3]; J=json.load(open(jp))['joints']; d=np.load(wp); co=d['co']; W=d['W'].copy(); names=[str(x) for x in d['names']]
ix={n:i for i,n in enumerate(names)}
def segdist(p,a,b):
    a=np.array(a);b=np.array(b);ab=b-a;t=np.clip(((p-a)@ab)/(ab@ab),0,1); return np.linalg.norm(p-(a+t[:,None]*ab),axis=1)
dl=np.minimum(segdist(co,J['upperarm_l']['pos'],J['lowerarm_l']['pos']),segdist(co,J['lowerarm_l']['pos'],J['hand_l']['pos']))
dr=np.minimum(segdist(co,J['upperarm_r']['pos'],J['lowerarm_r']['pos']),segdist(co,J['lowerarm_r']['pos'],J['hand_r']['pos']))
armd=np.minimum(dl,dr)
neck_y=J['neck_01']['pos'][1]; sh_y=J['upperarm_l']['pos'][1]
# hair candidates: above mid-back, behind/beside the torso, not on the arms
hair=(co[:,1]>sh_y-0.30)&(armd>0.055)&((co[:,2]<J['spine_03']['pos'][2]-0.06)|(np.abs(co[:,0])>0.12))&(co[:,1]<neck_y+0.02)
armcols=[ix[n] for n in names if n.startswith(('upperarm','lowerarm','hand','clavicle','index','middle','ring','pinky','thumb'))]
hair&=W[:,armcols].sum(1)>0.05
print('hair verts reassigned',int(hair.sum()))
t=np.clip((co[hair,1]-(sh_y-0.30))/0.30,0,1)
W[hair]=0; W[hair,ix['spine_03']]=1-t*0.6; W[hair,ix['neck_01']]=t*0.6
np.savez(wp,co=co,W=W,names=d['names'])
