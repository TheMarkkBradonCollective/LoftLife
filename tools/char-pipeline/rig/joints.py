# venv python joints.py name static.glb out.json
import sys, json, numpy as np
sys.path.insert(0,'/workspace/loftlife-characters/pipeline/rig'); import gltfio
name, sg, outp = sys.argv[1:4]
LM=json.load(open('/workspace/loftlife-characters/pipeline/rig/landmarks.json'))[name]
j,b=gltfio.load(sg); W,_=gltfio.world(j)
def densify(P,I,n=600000):
    a,b_,c=P[I[:,0]],P[I[:,1]],P[I[:,2]]; ar=np.linalg.norm(np.cross(b_-a,c-a),axis=1)/2
    rng=np.random.default_rng(0); t=rng.choice(len(I),n,p=ar/ar.sum()); u=rng.random(n); v=rng.random(n); f=u+v>1; u[f]=1-u[f]; v[f]=1-v[f]
    return np.concatenate([P, a[t]+(b_[t]-a[t])*u[:,None]+(c[t]-a[t])*v[:,None]])
V=[]
for ni,n in enumerate(j['nodes']):
    if 'mesh' in n:
        for p in j['meshes'][n['mesh']]['primitives']:
            P=gltfio.acc(j,b,p['attributes']['POSITION']); M=W[ni]; P=P@M[:3,:3].T+M[:3,3]
            I=gltfio.acc(j,b,p['indices']).reshape(-1,3); V.append(densify(P,I))
V=np.concatenate(V)
cj,cb=gltfio.load('/workspace/loftlife-characters/src/base_body_anim.glb'); CW,cpar=gltfio.world(cj)
names=[n.get('name') for n in cj['nodes']]; nid={n:i for i,n in enumerate(names)}
skin=cj['skins'][0]['joints']; jn=[names[i] for i in skin]
ccp={n:CW[nid[n]][:3,3] for n in jn}
_pp=cj['meshes'][0]['primitives'][0]; cbody=densify(gltfio.acc(cj,cb,_pp['attributes']['POSITION']), gltfio.acc(cj,cb,_pp['indices']).reshape(-1,3))
def zfront(Vs, x, y, r=0.035, xr=None):
    m=(np.abs(Vs[:,1]-y)<r)&(np.abs(Vs[:,0]-x)<(xr or r))
    return Vs[m,2].max() if m.any() else None
def limbz(x,y,r=0.04):
    m=(np.abs(V[:,1]-y)<r)&(np.abs(V[:,0]-x)<r)
    if not m.any(): return 0.0
    zs=V[m,2]; zf=zs.max(); sel=zs>zf-0.10; return float(zs[sel].mean())
def legz(x,y,r=0.04):
    m=(np.abs(V[:,1]-y)<r)&(np.abs(V[:,0]-x)<0.07)
    return float((V[m,2].max()+V[m,2].min())/2) if m.any() else 0.0
def torsoz(y, ccname):
    # same offset behind the front surface as the CharacterCreator joint has behind its body front
    cf=zfront(cbody, 0, ccp[ccname][1], 0.02, 0.06); nf=zfront(V, 0, y, 0.02, 0.06)
    return float(nf-(cf-ccp[ccname][2]))
P={}
P['Root']=ccp['Root'].copy()
for k in ['pelvis','spine_01','spine_02','spine_03','neck_01','head']:
    if isinstance(LM[k],list): y,zz=LM[k]; P[k]=np.array([0,y,zz])  # explicit depth (e.g. necklace in front of the neck)
    else: y=LM[k]; P[k]=np.array([0,y,torsoz(y,k)])
for side,sg_ in (('l',1),('r',-1)):
    def S(v): return np.array([sg_*v[0], v[1]])
    sh=S(LM['shoulder']); el=S(LM['elbow']); wr=S(LM['wrist']); tp=S(LM['tip']); cl=S(LM['clav'])
    P['clavicle_'+side]=np.array([cl[0],cl[1],P['spine_03'][2]+0.03])
    P['upperarm_'+side]=np.array([sh[0],sh[1],limbz(*sh)])
    P['lowerarm_'+side]=np.array([el[0],el[1],limbz(*el)])
    P['hand_'+side]=np.array([wr[0],wr[1],limbz(*wr)])
    tipz=limbz(*tp,r=0.03); tip=np.array([tp[0],tp[1],tipz])
    hp=S(LM['hip']); kn=S(LM['knee']); an=S(LM['ankle']); bl=S(LM['ball'])
    P['thigh_'+side]=np.array([hp[0],hp[1],P['pelvis'][2]])
    P['calf_'+side]=np.array([kn[0],kn[1],legz(*kn)])
    fz=legz(an[0],0.05,0.05)
    P['foot_'+side]=np.array([an[0],an[1],fz-0.02])
    # ball: front of the shoe minus a bit
    m=(V[:,1]<0.06)&(np.abs(V[:,0]-bl[0])<0.07); toe=V[m,2].max()
    P['ball_'+side]=np.array([bl[0],bl[1],toe-0.06])
    P['_tip_'+side]=tip
def arc(a,b):
    a=a/np.linalg.norm(a); b=b/np.linalg.norm(b); v=np.cross(a,b); c=float(np.dot(a,b))
    if c<-0.9999: return -np.eye(3)
    vx=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]])
    return np.eye(3)+vx+vx@vx/(1+c)
child={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'head'}
for s in 'lr':
    child.update({f'clavicle_{s}':f'upperarm_{s}',f'upperarm_{s}':f'lowerarm_{s}',f'lowerarm_{s}':f'hand_{s}',f'thigh_{s}':f'calf_{s}',f'calf_{s}':f'foot_{s}',f'foot_{s}':f'ball_{s}'})
A={'Root':np.eye(3)}
for k,c in child.items(): A[k]=arc(ccp[c]-ccp[k], P[c]-P[k])
A['head']=A['neck_01']
for s in 'lr':
    cc_tip=ccp[f'middle_03_{s}']+ (ccp[f'middle_03_{s}']-ccp[f'middle_02_{s}'])*0.8
    A[f'hand_{s}']=arc(cc_tip-ccp[f'hand_{s}'], P[f'_tip_{s}']-P[f'hand_{s}'])
    A[f'ball_{s}']=A[f'foot_{s}']
    sc=np.linalg.norm(P[f'_tip_{s}']-P[f'hand_{s}'])/np.linalg.norm(cc_tip-ccp[f'hand_{s}'])
    for f in ['index','middle','ring','pinky','thumb']:
        for k in ('01','02','03'):
            n=f'{f}_{k}_{s}'; A[n]=A[f'hand_{s}']
            P[n]=P[f'hand_{s}']+A[f'hand_{s}']@(ccp[n]-ccp[f'hand_{s}'])*sc
missing=[n for n in jn if n not in P or n not in A]; assert not missing, missing
# leg scale for root motion
legs=(P['thigh_l'][1]+P['thigh_r'][1])/2/((ccp['thigh_l'][1]+ccp['thigh_r'][1])/2)
out={'joints':{n:{'pos':P[n].tolist(),'align':A[n].tolist()} for n in jn},'leg_scale':legs,
     'tips':{s:P[f'_tip_{s}'].tolist() for s in 'lr'}}
json.dump(out,open(outp,'w'),indent=1)
for n in ['pelvis','spine_03','neck_01','head','upperarm_l','hand_l','thigh_l','calf_l','foot_l','ball_l']: print(n, np.round(P[n],3), 'cc', np.round(ccp[n],3))
print('leg_scale',legs)
