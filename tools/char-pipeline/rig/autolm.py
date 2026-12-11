# venv: autolm.py name static.glb  -> merges into landmarks.json, writes debug png
import sys, json, os, numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import gltfio
from PIL import Image, ImageDraw
name,sg=sys.argv[1:3]
j,b=gltfio.load(sg); p=j['meshes'][0]['primitives'][0]
V=gltfio.acc(j,b,p['attributes']['POSITION']); I=gltfio.acc(j,b,p['indices']).reshape(-1,3)
# densify
a,b_,c=V[I[:,0]],V[I[:,1]],V[I[:,2]]; ar=np.linalg.norm(np.cross(b_-a,c-a),axis=1); rng=np.random.default_rng(0)
t=rng.choice(len(I),400000,p=ar/ar.sum()); l=rng.dirichlet((1,1,1),400000); S=l[:,0:1]*a[t]+l[:,1:2]*b_[t]+l[:,2:3]*c[t]
H=S[:,1].max(); X=S[:,0]; Y=S[:,1]
def slice_clusters(y,side,dy=0.01):
    m=(np.abs(Y-y)<dy)&(side*X>0); xs=np.sort(side*X[m])
    if len(xs)<5: return []
    gaps=np.where(np.diff(xs)>0.012)[0]; segs=np.split(xs,gaps+1)
    return [(s.min(),s.max()) for s in segs if len(s)>3]
LM={}
for side,key in ((1,'l'),):
    arm=[]
    for y in np.linspace(0.50*H,0.74*H,25):
        cl=slice_clusters(y,side)
        if len(cl)>=2: arm.append((y,(cl[-1][0]+cl[-1][1])/2,cl[-1][1]-cl[-1][0]))
    arm=np.array(arm); print('arm slices',len(arm))
    k=np.polyfit(arm[:,0],arm[:,1],1)
    ysh=0.765*H; xsh=np.polyval(k,ysh)
    # hand tip: lowest point near the arm line extrapolation
    m=(Y<0.56*H)&(Y>0.35*H)&(np.abs(X-np.polyval(k,Y))<0.05)&(X>0.08)
    tipy=Y[m].min(); tipx=np.polyval(k,tipy)
    # torso half-width at chest to place shoulder joint inside
    sh=np.array([min(xsh-0.02, xsh), ysh]); tip=np.array([tipx,tipy])
    L=np.linalg.norm(tip-sh); d=(tip-sh)/L
    wr=sh+d*L*0.70; el=sh+d*L*0.385
    LM.update(shoulder=sh.tolist(),elbow=el.tolist(),wrist=wr.tolist(),tip=tip.tolist())
def legx(y):
    cl=slice_clusters(y,1,0.008); 
    cl=[c for c in cl if c[0]<0.2]
    s=cl[0] if cl else (0.05,0.15); return (s[0]+s[1])/2
LM['hip']=[0.09*H/1.72, 0.50*H]
LM['knee']=[legx(0.28*H),0.275*H]; LM['ankle']=[legx(0.06*H),0.056*H]; LM['ball']=[LM['ankle'][0],0.018*H]
LM['clav']=[0.03,0.805*H]
for k_,f in dict(pelvis=0.523,spine_01=0.564,spine_02=0.616,spine_03=0.674,neck_01=0.826,head=0.866).items(): LM[k_]=f*H
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'landmarks.json')
D=json.load(open(P)) if os.path.exists(P) else {}
D[name]={k_:(v if not isinstance(v,list) else [round(float(x),4) for x in v]) for k_,v in LM.items()}; json.dump(D,open(P,'w'),indent=1)
print(json.dumps(D[name]))
im=Image.new('RGB',(500,900),'white'); dr=ImageDraw.Draw(im); sc=900/ (H*1.05)
pts=S[::4]; 
for x,y in zip(pts[:,0],pts[:,1]): im.putpixel((int(250+x*sc),int(890-y*sc)),(170,170,170))
for k_,v in LM.items():
    if isinstance(v,list):
        for sg_ in (1,-1): x,y=sg_*v[0],v[1]; dr.ellipse((250+x*sc-4,890-y*sc-4,250+x*sc+4,890-y*sc+4),fill='red')
    else: dr.line((230,890-v*sc,270,890-v*sc),fill='blue',width=2)
im.save(f'/workspace/loftlife-characters/previews/{name}_landmarks.png')
