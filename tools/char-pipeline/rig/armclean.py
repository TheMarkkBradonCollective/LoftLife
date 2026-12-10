# venv: armclean.py joints.json weights.npz  -> strip arm-bone weights from verts that are closer to the torso/legs than to the arm
import sys,json,numpy as np
jp,wp=sys.argv[1:3]; JJ=json.load(open(jp)); J=JJ['joints']; tips=JJ['tips']; d=np.load(wp); co=d['co']; W=d['W'].copy(); names=[str(x) for x in d['names']]
ix={n:i for i,n in enumerate(names)}
def sd(a,b):
    a=np.array(a);b=np.array(b);ab=b-a;t=np.clip(((co-a)@ab)/(ab@ab),0,1); return np.linalg.norm(co-(a+t[:,None]*ab),axis=1)
P=lambda n:J[n]['pos']
arm={s:np.minimum.reduce([sd(P(f'upperarm_{s}'),P(f'lowerarm_{s}')),sd(P(f'lowerarm_{s}'),P(f'hand_{s}')),sd(P(f'hand_{s}'),tips[s])]) for s in 'lr'}
body=np.minimum.reduce([sd(P('pelvis'),P('spine_03'))-float(__import__('os').environ.get('TORSO_R','0.10'))]+[sd(P(f'thigh_{s}'),P(f'calf_{s}'))-0.07 for s in 'lr'])
armc={s:[ix[n] for n in names if n.endswith('_'+s) and n.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))] for s in 'lr'}
tot=0
for s in 'lr':
    # body-surface proxy: distance to torso axis minus torso radius
    bad=(body<arm[s]-0.005)&(W[:,armc[s]].sum(1)>0)&(co[:,1]<P(f'lowerarm_{s}')[1])
    tot+=bad.sum(); W[np.ix_(bad,armc[s])]=0
s_=W.sum(1); z=s_<1e-6
if z.any():
    # nearest of pelvis/thighs
    cand=['pelvis','thigh_l','thigh_r','spine_01']
    dd=np.stack([np.linalg.norm(co[z]-np.array(P(c)),axis=1) for c in cand],1); W[z,[ix[cand[k]] for k in dd.argmin(1)]]=1
W/=W.sum(1,keepdims=True)
print('arm weights stripped from',int(tot),'verts')
np.savez(wp,co=co,W=W,names=d['names'])
