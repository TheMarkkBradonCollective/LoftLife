# venv: fitpiece.py SRC PIECE BASE out_prefix [--push 0.006] [--rigid head]
#  SRC  : source character name (work/SRC_static.glb, rig/SRC_joints.json, rig/SRC_weights.npz)
#  PIECE: hair|top|bottom|shoes  (selection rule by texture colour + region, see select())
#  BASE : base body name (work/BASE_static.glb, rig/BASE_joints.json, rig/BASE_weights.npz)
# Writes out_prefix_static.glb + out_prefix_weights.npz (positions in BASE space, weights over the same 53 bones)
import sys, json, struct, os, numpy as np
sys.path.insert(0,'/workspace/loftlife-characters/pipeline/rig'); import gltfio
from scipy.spatial import cKDTree
from PIL import Image
import io
SRC,PIECE,BASE,OUT=sys.argv[1:5]
PUSH=0.006
R='/workspace/loftlife-characters/'
def load_static(n):
    j,b=gltfio.load(R+f'work/{n}_static.glb'); p=j['meshes'][0]['primitives'][0]
    P=gltfio.acc(j,b,p['attributes']['POSITION']); N=gltfio.acc(j,b,p['attributes']['NORMAL']); UV=gltfio.acc(j,b,p['attributes']['TEXCOORD_0']); I=gltfio.acc(j,b,p['indices']).reshape(-1,3)
    img=gltfio.bv_bytes(j,b,j['images'][0]['bufferView']); return P,N,UV,I,bytes(img)
def load_w(n,P):
    d=np.load(R+f'rig/{n}_weights.npz'); co=d['co']; W=d['W']; names=[str(x) for x in d['names']]
    t=cKDTree(co); _,nn=t.query(P); return W[nn],names
sP,sN,sUV,sI,simg=load_static(SRC); sW,names=load_w(SRC,sP)
bP,bN,bUV,bI,_=load_static(BASE); bW,bnames=load_w(BASE,bP); assert names==bnames
sJ=json.load(open(R+f'rig/{SRC}_joints.json'))['joints']; bJ=json.load(open(R+f'rig/{BASE}_joints.json'))['joints']
GBASE=None
_segp=os.path.join(os.path.dirname(os.path.abspath(__file__)),'seg',SRC+'.json')
if os.path.exists(_segp): GBASE=json.load(open(_segp)).get('base')
if GBASE:
    # garments generated on a base body: take skin weights + joints from that base (clean, arms apart) instead of the
    # scan's own heat weights (which bleed sleeves into the torso where hands touched the hips)
    sW,_=load_w(GBASE,sP); sJ=json.load(open(R+f'rig/{GBASE}_joints.json'))['joints']
tex=np.asarray(Image.open(io.BytesIO(simg)).convert('RGB')).astype(np.float32)/255
th,tw=tex.shape[:2]
col=tex[np.clip((sUV[:,1]*th).astype(int),0,th-1),np.clip((sUV[:,0]*tw).astype(int),0,tw-1)]
lum=col@np.array([0.3,0.59,0.11]); sat=col.max(1)-col.min(1)
H=sP[:,1].max(); y=sP[:,1]; x=sP[:,0]; z=sP[:,2]
ix={n:i for i,n in enumerate(names)}
def jp(J,n): return np.array(J[n]['pos'])
CLS=['skin','hair','top','bottom','shoes']
def initial():
    L=np.full(len(sP),-1)   # -1 unknown (does not vote)
    hip=jp(sJ,'pelvis')[1]; neck=jp(sJ,'neck_01')[1]; head=jp(sJ,'head')[1]
    dark=lum<0.16; skinlike=(col[:,0]>col[:,2]+0.12)&(sat>0.15)&(lum>0.12)&(lum<0.6)
    L[skinlike]=0
    if SRC=='dre':
        L[dark&(y>head+0.065)]=1
        L[(lum>0.62)&(sat<0.2)&(y>hip+0.03)&(y<neck)]=2
        L[dark&(y<hip+0.12)&(y>0.115)]=3
    else:
        top_front=(z>jp(sJ,'spine_03')[2]-0.02)&(np.abs(x)<0.16)
        hz=jp(sJ,'head'); face=(np.abs(x)<0.075)&(z>hz[2]+0.02)&(y<hz[1]+0.10)&(y>neck-0.03)
        L[dark&(y>neck-0.02)&~face]=1
        L[face&(y>neck-0.02)]=0
        L[dark&(y>0.58*H)&(y<neck-0.02)&~top_front]=1
        L[dark&(y>hip+0.15)&(y<neck-0.02)&top_front]=2
        L[dark&(y<hip+0.12)&(y>0.115)]=3
    L[y<0.115]=4
    return L
SEG=os.path.join(os.path.dirname(os.path.abspath(__file__)),'seg',SRC+'.json')
def seg_cfg():
    """generic colour-prototype + height-band segmentation (seg/<SRC>.json: class -> [[rgb...], ymin/H, ymax/H])"""
    C=json.load(open(SEG)); Hh=sP[:,1].max(); yf=sP[:,1]/Hh; D=np.full((len(sP),len(CLS)),1e9)
    for ci,c in enumerate(CLS):
        if c not in C: continue
        protos,lo,hi=C[c]; pr=np.array(protos,np.float32)/255
        d=np.sqrt(((col[:,None,:]-pr[None])**2).sum(2)).min(1)
        d[(yf<lo)|(yf>hi)]=1e9; D[:,ci]=d
    L=D.argmin(1); L[D.min(1)>=1e8]=-1
    hz=jp(sJ,'head'); neck=jp(sJ,'neck_01')[1]
    face=(np.abs(x)<0.07)&(z>hz[2]+0.02)&(y<hz[1]+0.09)&(y>neck-0.02); L[face]=0
    return L
L=seg_cfg() if os.path.exists(SEG) else initial()
tr=cKDTree(sP); _,NN=tr.query(sP,k=40)
for it in range(6):
    votes=np.zeros((len(sP),len(CLS)))
    for c in range(len(CLS)): votes[:,c]=(L[NN]==c).sum(1)
    newL=votes.argmax(1); newL[votes.max(1)==0]=-1
    L=newL
if not os.path.exists(SEG): L[y<0.115]=4
print('labels',{c:int((L==i).sum()) for i,c in enumerate(CLS)},'unknown',int((L<0).sum()))
if os.path.exists(SEG) and json.load(open(SEG)).get('base'):
    gP,gN,gUV,gI,_=load_static(json.load(open(SEG))['base'])
    import trimesh as _tm
    _,gd,_=_tm.proximity.closest_point(_tm.Trimesh(gP,gI,process=False),sP)
    far=(L==0)&(gd>0.022)
    if far.any():
        gar=np.where((L>=2)|(L==1))[0]; _,nn_=cKDTree(sP[gar]).query(sP[far]); L[np.where(far)[0]]=L[gar[nn_]]
    print('skin->garment relabel',int(far.sum()))
def select(): return L==CLS.index(PIECE)
vm=select()
if PIECE in ('top','bottom') and os.environ.get('CLOSE','6')!='0':
    # morphological closing on the mesh: fill slits/holes inside a garment (bake specks, hand shadows)
    import scipy.sparse as _sp
    _,wv=np.unique(np.round(sP,5),axis=0,return_inverse=True); wv=wv.reshape(-1); nW=wv.max()+1; Fw_=wv[sI]
    Adj=_sp.coo_matrix((np.ones(len(Fw_)*6),(np.r_[Fw_[:,0],Fw_[:,1],Fw_[:,2],Fw_[:,1],Fw_[:,2],Fw_[:,0]],np.r_[Fw_[:,1],Fw_[:,2],Fw_[:,0],Fw_[:,0],Fw_[:,1],Fw_[:,2]])),shape=(nW,nW)).tocsr()
    Adj.data[:]=1; deg=np.asarray(Adj.sum(1)).ravel()+1e-9
    sel=np.zeros(nW); np.maximum.at(sel,wv,vm.astype(float)); before=int(sel.sum())
    for _ in range(int(os.environ.get('CLOSE','6'))):
        frac=Adj@sel/deg; sel=np.maximum(sel,(frac>=0.5).astype(float))
    vm=sel[wv]>0; print('closing added',int(sel.sum())-before)
fm=vm[sI].sum(1)>=2   # face kept when 2+ verts selected
F=sI[fm]; used=np.unique(F); remap=-np.ones(len(sP),int); remap[used]=np.arange(len(used))
P=sP[used].copy(); N=sN[used]; UV=sUV[used]; W=sW[used]; F=remap[F]
# drop tiny islands
import scipy.sparse as sp, scipy.sparse.csgraph as cg
_,weld=np.unique(np.round(P,5),axis=0,return_inverse=True); weld=weld.reshape(-1); Fw=weld[F]
A=sp.coo_matrix((np.ones(len(F)*3),(np.r_[Fw[:,0],Fw[:,1],Fw[:,2]],np.r_[Fw[:,1],Fw[:,2],Fw[:,0]])),shape=(weld.max()+1,weld.max()+1))
nc,lab=cg.connected_components(A,directed=False); cnt=np.bincount(lab)
keepv=cnt[lab]>=max(30,0.002*len(P)); keepf=keepv[Fw].all(1)
print(PIECE,'verts',len(P),'components',nc,'kept faces',int(keepf.sum()),'of',len(F))
F=F[keepf]
# --- retarget: linear blend of joint translations (base - source), by the piece's own source weights
D=np.stack([jp(bJ,n)-jp(sJ,n) for n in names])
if PIECE=='hair':
    # rigid: follow the head joint, scale by head size ratio
    s=(jp(bJ,'head')[1]-jp(bJ,'neck_01')[1]+0.12)/(jp(sJ,'head')[1]-jp(sJ,'neck_01')[1]+0.12)
    P=jp(bJ,'head')+(P-jp(sJ,'head'))*s
else:
    # linear blend of per-bone affine maps: each limb/spine bone maps its source segment onto the base segment
    # (rotation + stretch along the bone), so sleeves and legs follow arm/leg length and direction instead of
    # only translating (short sleeves / torn elbows when the two bodies differ)
    TAIL={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'head'}
    for sd_ in 'lr':
        TAIL.update({f'clavicle_{sd_}':f'upperarm_{sd_}',f'upperarm_{sd_}':f'lowerarm_{sd_}',f'lowerarm_{sd_}':f'hand_{sd_}',
                     f'thigh_{sd_}':f'calf_{sd_}',f'calf_{sd_}':f'foot_{sd_}'})
    def amap(n):
        hs=jp(sJ,n); hb=jp(bJ,n)
        if n not in TAIL: return np.eye(3),hs,hb
        us=jp(sJ,TAIL[n])-hs; ub=jp(bJ,TAIL[n])-hb; ls=np.linalg.norm(us); lb=np.linalg.norm(ub)
        if ls<1e-4 or lb<1e-4: return np.eye(3),hs,hb
        us/=ls; ub/=lb; v=np.cross(us,ub); c=float(us@ub); vx=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]])
        R=np.eye(3)+vx+vx@vx/(1+c) if c>-0.99 else np.eye(3)
        S=np.eye(3)+(lb/ls-1)*np.outer(us,us)
        return R@S,hs,hb
    Pn=np.zeros_like(P)
    for bi,n in enumerate(names):
        w=W[:,bi]
        if not (w>1e-6).any(): continue
        M,hs,hb=amap(n); Pn+=w[:,None]*(hb+(P-hs)@M.T)
    ws=W.sum(1,keepdims=True); P=np.where(ws>1e-6,Pn/np.maximum(ws,1e-6),P+W@D)
# --- push out of the base body + take the base body's weights
tb=cKDTree(bP)
import trimesh
bm=trimesh.Trimesh(bP,bI,process=False)
PUSH=float(os.environ.get('PUSH','0.004' if PIECE in ('hair','shoes') else '0.011'))
# adjacency for displacement smoothing
Fk=F
nbr=[[] for _ in range(len(P))]
grp={}
for i,wv in enumerate(weld): grp.setdefault(wv,[]).append(i)
for t_ in Fk:
    for u_,v_ in ((t_[0],t_[1]),(t_[1],t_[2]),(t_[2],t_[0])): nbr[u_].append(v_); nbr[v_].append(u_)
for g in grp.values():
    if len(g)>1:
        for i in g: nbr[i].extend([k for k in g if k!=i])
for it in range(0 if os.environ.get('NOFIT') else 4):
    cp,dist,tid=trimesh.proximity.closest_point(bm,P)
    fn=bm.face_normals[tid]; sd=((P-cp)*fn).sum(1)
    need=np.where(sd<PUSH, PUSH-sd, 0.0)
    disp=fn*need[:,None]
    for _ in range(3):  # spread pushes to neighbours so triangles move together
        sm=np.array([disp[n_].mean(0) if n_ else disp[i] for i,n_ in enumerate(nbr)])
        mag=np.maximum(np.linalg.norm(disp,axis=1),np.linalg.norm(sm,axis=1)*0.8)
        dirn=disp+sm; dirn/=np.linalg.norm(dirn,axis=1,keepdims=True)+1e-9
        disp=dirn*mag[:,None]
    gd=np.zeros((weld.max()+1,3)); np.add.at(gd,weld,disp); gc=np.bincount(weld,minlength=weld.max()+1)[:,None]; disp=(gd/np.maximum(gc,1))[weld]
    P=P+disp
    print('push iter',it,'inside',int((sd<PUSH).sum()))
if PIECE=='hair':
    hb_=jp(bJ,'head'); nb_=jp(bJ,'neck_01')
    cp,dist_,tid=trimesh.proximity.closest_point(bm,P)
    facez=(np.abs(P[:,0])<0.07)&(P[:,2]>hb_[2]+0.035)&(P[:,1]<hb_[1]+0.11)&(P[:,1]>nb_[1]-0.02)&(dist_<0.03)
    badf=facez[F].any(1); print('hair faces over the face removed',int(badf.sum())); F=F[~badf]
dist,nn=tb.query(P,k=4); wk=1/(dist+1e-4); wk/=wk.sum(1,keepdims=True)
Wb=(bW[nn]*wk[:,:,None]).sum(1)
if PIECE=='hair' and SRC=='dre': Wb[:]=0; Wb[:,ix['head']]=1
if PIECE=='hair' and SRC!='dre':
    # long hair keeps its own spine/neck/head split from the source rig (hairweights.py)
    Wb=W.copy(); Wb[:,[ix[n] for n in names if n.startswith(('upperarm','lowerarm','hand','clavicle','index','middle','ring','pinky','thumb'))]]=0
    z_=Wb.sum(1)<1e-6; Wb[z_,ix['head']]=1
if PIECE in ('top','bottom'):
    pre=('hand','index','middle','ring','pinky','thumb')+(('lowerarm',) if PIECE=='bottom' else ())
    strip=[ix[n] for n in names if n.startswith(pre)]
    if PIECE=='bottom': strip+= [ix[n] for n in names if n.startswith(('upperarm','clavicle'))]
    Wb[:,strip]=0
    z_=Wb.sum(1)<1e-6
    if z_.any():
        cand=['pelvis','spine_01','thigh_l','thigh_r'] if PIECE=='bottom' else ['spine_02','spine_03','upperarm_l','upperarm_r']
        dd=np.stack([np.linalg.norm(P[z_]-jp(bJ,c),axis=1) for c in cand],1); Wb[np.where(z_)[0],[ix[cand[k]] for k in dd.argmin(1)]]=1
Wb/=Wb.sum(1,keepdims=True)
# --- write static glb (glTF space) + weights npz keyed by position
blob=bytearray(); bvs=[]; accs=[]
def add(arr,ct,typ,tgt=None,mm=False):
    while len(blob)%4: blob.append(0)
    bb=np.ascontiguousarray(arr).tobytes(); bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(bb),**({'target':tgt} if tgt else {})}); blob.extend(bb)
    a={'bufferView':len(bvs)-1,'componentType':ct,'count':int(arr.shape[0]),'type':typ}
    if mm: a['min']=arr.min(0).tolist(); a['max']=arr.max(0).tolist()
    accs.append(a); return len(accs)-1
P=P.astype(np.float32)
ip=add(P,5126,'VEC3',34962,True); inn=add(N.astype(np.float32),5126,'VEC3',34962); iuv=add(UV.astype(np.float32),5126,'VEC2',34962); ii=add(F.reshape(-1).astype(np.uint32),5125,'SCALAR',34963)
while len(blob)%4: blob.append(0)
bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(simg)}); blob.extend(simg)
while len(blob)%4: blob.append(0)
nm=os.path.basename(OUT)
j={'asset':{'version':'2.0','generator':'LoftLife creator fitpiece'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'name':nm,'mesh':0}],
 'meshes':[{'name':nm,'primitives':[{'attributes':{'POSITION':ip,'NORMAL':inn,'TEXCOORD_0':iuv},'indices':ii,'material':0}]}],
 'materials':[{'name':nm,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0.0,'roughnessFactor':0.8}}],
 'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':[{'bufferView':len(bvs)-1,'mimeType':'image/jpeg'}],
 'accessors':accs,'bufferViews':bvs,'buffers':[{'byteLength':len(blob)}]}
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
open(OUT+'_static.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+bytes(blob))
np.savez(OUT+'_weights.npz',co=P,W=Wb.astype(np.float32),names=np.array(names))
print('wrote',OUT,len(P),'verts',len(F),'faces')
