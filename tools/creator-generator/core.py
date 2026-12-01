import json,struct,numpy as np,copy,os
import glb as G
if os.environ.get('LL_BODY','')=='cartoon':
    import toon
# LL_BODY=cartoon -> build every garment on the cartoon cast body (same rig, same vertex order).
# Masks keep using the ORIGINAL rest positions (X,Y,Z below) so all the hand-tuned thresholds stay valid;
# geometry, normals and morph deltas come from the body actually worn.
TOON=os.environ.get('LL_BODY','')=='cartoon'
BODY_PATH=os.environ.get('LL_BODY_PATH','out_body/ll_creator_body.glb')
B=G.body(BODY_PATH if TOON else 'src/base_body_anim.glb')
BO=G.body('src/base_body_anim.glb') if TOON else B
P0,N0,UV0,J0,W0,F0=B['P'],B['N'],B['UV'],B['J'],B['W'],B['I']
NV=len(P0)
KEEP=['gender_female','gender_male','weight_min','weight_max','muscle_min','muscle_max','proportions_ideal',
 'breast_cup_min','breast_cup_max','breast_firm_min','breast_firm_max',
 'corr_gender_female__muscle_min','corr_gender_female__muscle_max','corr_gender_male__muscle_min','corr_gender_male__muscle_max',
 'corr_gender_female__weight_min','corr_gender_female__weight_max','corr_gender_male__weight_min','corr_gender_male__weight_max',
 'corr_breast_cup_min__breast_firm_min','corr_breast_cup_min__breast_firm_max','corr_breast_cup_max__breast_firm_min','corr_breast_cup_max__breast_firm_max',
 'dyn_breast_up','dyn_breast_down','dyn_breast_left','dyn_breast_right','dyn_breast_fwd','dyn_breast_back',
 # creator sliders: every body/face shape key a player can move must exist on every wearable too
 'proportions_uncommon','corr_weight_min__muscle_min','corr_weight_min__muscle_max','corr_weight_max__muscle_min','corr_weight_max__muscle_max',
 'bdet_breast_dist_decr','bdet_breast_dist_incr','bdet_breast_point_decr','bdet_breast_point_incr','bdet_breast_height_decr','bdet_breast_height_incr',
 'corr_breast_cup_min__muscle_min','corr_breast_cup_min__muscle_max','corr_breast_cup_max__muscle_min','corr_breast_cup_max__muscle_max']
KEEP+=[n for n in G.body('src/base_body_anim.glb')['targetNames'] if n.startswith('face_')]
# weld
key=np.round(P0/1e-5).astype(np.int64)
_,WELD=np.unique(key,axis=0,return_inverse=True); WELD=WELD.ravel()
def vnormals(P,F,weld=None):
    if weld is None:
        k=np.round(P/1e-5).astype(np.int64); _,weld=np.unique(k,axis=0,return_inverse=True); weld=weld.ravel()
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    acc=np.zeros((weld.max()+1,3))
    for c in range(3): np.add.at(acc,weld[F[:,c]],fn)
    n=acc[weld]; l=np.linalg.norm(n,axis=1,keepdims=True); l[l==0]=1
    return n/l
NB=vnormals(P0,F0,WELD)
NT={t:vnormals(P0+B['T'][t],F0,WELD) for t in KEEP}
JN=B['joints']; BP=B['bonePos']
def gw(*names):
    idx=[JN.index(n) for n in names]
    out=np.zeros(NV)
    for c in range(4): out+=np.where(np.isin(J0[:,c],idx),W0[:,c],0)
    return out
FING=lambda s:[f'{f}_{n}_{s}' for f in ['index','middle','ring','pinky','thumb'] for n in ['01','02','03']]
GR={'head':gw('head'),'neck':gw('neck_01'),'torso':gw('spine_01','spine_02','spine_03','clavicle_l','clavicle_r'),'pelvis':gw('pelvis','Root')}
for s in 'lr':
    GR['uarm_'+s]=gw('upperarm_'+s); GR['larm_'+s]=gw('lowerarm_'+s); GR['hand_'+s]=gw('hand_'+s,*FING(s))
    GR['thigh_'+s]=gw('thigh_'+s); GR['calf_'+s]=gw('calf_'+s); GR['foot_'+s]=gw('foot_'+s,'ball_'+s)
GR['arm']=sum(GR[k+s] for k in ['uarm_','larm_','hand_'] for s in 'lr')
GR['hand']=GR['hand_l']+GR['hand_r']
GR['leg']=sum(GR[k+s] for k in ['thigh_','calf_','foot_'] for s in 'lr')
def chain_coord(P,pts):
    best=np.full(len(P),1e9); u=np.zeros(len(P)); ax=np.zeros_like(P)
    for k in range(len(pts)-1):
        a,b=pts[k],pts[k+1]; d=b-a; t=np.clip(((P-a)@d)/(d@d),0,1); q=a+t[:,None]*d; dist=np.linalg.norm(P-q,axis=1)
        m=dist<best; best[m]=dist[m]; u[m]=k+t[m]; ax[m]=q[m]
    return u,ax,best
def tip(s,f): return BP[f'{f}_03_{s}']
ARM={s:chain_coord(P0,[BP['upperarm_'+s],BP['lowerarm_'+s],BP['hand_'+s],tip(s,'middle')]) for s in 'lr'}
LEG={s:chain_coord(P0,[BP['thigh_'+s],BP['calf_'+s],BP['foot_'+s],BP['ball_'+s]+np.array([0,0,0.06])]) for s in 'lr'}
SIDE=np.where(P0[:,0]>=0,'l','r')
Lsel=P0[:,0]>=0
ARMU=np.where(Lsel,ARM['l'][0],ARM['r'][0]); ARMAX=np.where(Lsel[:,None],ARM['l'][1],ARM['r'][1]); ARMR=np.where(Lsel,ARM['l'][2],ARM['r'][2])
LEGU=np.where(Lsel,LEG['l'][0],LEG['r'][0]); LEGAX=np.where(Lsel[:,None],LEG['l'][1],LEG['r'][1]); LEGR=np.where(Lsel,LEG['l'][2],LEG['r'][2])
X,Y,Z=BO['P'][:,0],BO['P'][:,1],BO['P'][:,2]

def nearest(Q):
    out=np.zeros(len(Q),dtype=np.int64)
    for i in range(0,len(Q),512):
        d=((Q[i:i+512,None,:]-P0[None,:,:])**2).sum(-1); out[i:i+512]=d.argmin(1)
    return out

class Part:
    """One primitive: positions + skinning copied from body vertices."""
    def __init__(s,P,F,src,mat,uv=None,deltas=None,color=None,normals=None):
        s.P=np.asarray(P,float); s.F=np.asarray(F,np.int64); s.src=np.asarray(src); s.mat=mat
        s.UV=uv if uv is not None else UV0[s.src]
        s.J=J0[s.src]; s.W=W0[s.src]
        s.T=deltas if deltas is not None else {t:B['T'][t][s.src] for t in KEEP}
        s.color=color; s.Nrm=normals

def shell(mask,offset,mat,disp=None,faces_mask=None,adjust_normals=True):
    """Subset of body surface pushed out. offset: scalar or per-vertex array. disp: extra per-vertex displacement (NV,3)."""
    m=np.asarray(mask,bool)
    fm=m[F0].all(1)
    if faces_mask is not None: fm&=faces_mask
    used=np.unique(F0[fm]); remap=-np.ones(NV,np.int64); remap[used]=np.arange(len(used))
    off=np.broadcast_to(np.asarray(offset,float),(NV,)).copy()
    P=P0+NB*off[:,None]
    if disp is not None: P=P+disp
    deltas={t:B['T'][t][used]+(off[used,None]*(NT[t][used]-NB[used]) if adjust_normals else 0) for t in KEEP}
    return Part(P[used],remap[F0[fm]],used,mat,deltas=deltas)

def faces_of(mask): return np.asarray(mask,bool)[F0].all(1)

def rigid(P,F,mat,anchor=None,uv=None,color=None):
    """Extra geometry skinned to nearest body vertex (or given anchor vertex indices)."""
    P=np.asarray(P,float); src=nearest(P) if anchor is None else np.asarray(anchor)
    return Part(P,F,src,mat,uv=uv if uv is not None else np.zeros((len(P),2)),color=color)

# ---------- primitive geometry helpers ----------
def box(c,size,R=np.eye(3)):
    c=np.asarray(c,float); h=np.asarray(size,float)/2
    v=np.array([[x,y,z] for x in (-1,1) for y in (-1,1) for z in (-1,1)],float)*h
    v=v@R.T+c
    F=[[0,1,3],[0,3,2],[4,6,7],[4,7,5],[0,4,5],[0,5,1],[2,3,7],[2,7,6],[0,2,6],[0,6,4],[1,5,7],[1,7,3]]
    return v,np.array(F)
def torus_ring(center,axis,R,r,nu=24,nv=8,radial0=None):
    axis=np.asarray(axis,float); axis/=np.linalg.norm(axis)
    a=radial0 if radial0 is not None else np.cross(axis,[0,1,0] if abs(axis[1])<0.9 else [1,0,0]); a=a/np.linalg.norm(a); b=np.cross(axis,a)
    V=[];F=[]
    for i in range(nu):
        th=2*np.pi*i/nu; d=np.cos(th)*a+np.sin(th)*b; c=center+d*R
        for j in range(nv):
            ph=2*np.pi*j/nv; V.append(c+r*(np.cos(ph)*d+np.sin(ph)*axis))
    for i in range(nu):
        for j in range(nv):
            a0=i*nv+j; a1=((i+1)%nu)*nv+j; b0=i*nv+(j+1)%nv; b1=((i+1)%nu)*nv+(j+1)%nv
            F+= [[a0,a1,b1],[a0,b1,b0]]
    return np.array(V),np.array(F)
def tube(path,r,nv=8,closed=True):
    path=np.asarray(path,float); n=len(path); V=[];F=[]
    for i in range(n):
        t=path[(i+1)%n]-path[i-1] if closed else path[min(i+1,n-1)]-path[max(i-1,0)]; t/=np.linalg.norm(t)
        a=np.cross(t,[0,1,0]); 
        if np.linalg.norm(a)<1e-3: a=np.cross(t,[1,0,0])
        a/=np.linalg.norm(a); b=np.cross(t,a)
        for j in range(nv):
            ph=2*np.pi*j/nv; V.append(path[i]+r*(np.cos(ph)*a+np.sin(ph)*b))
    m=n if closed else n-1
    for i in range(m):
        for j in range(nv):
            a0=i*nv+j; a1=((i+1)%n)*nv+j; b0=i*nv+(j+1)%nv; b1=((i+1)%n)*nv+(j+1)%nv
            F+=[[a0,a1,b1],[a0,b1,b0]]
    return np.array(V),np.array(F)
def icosphere(c,r,sub=1,scale=(1,1,1)):
    t=(1+5**.5)/2
    V=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]]
    F=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]]
    V=[np.array(v,float)/np.linalg.norm(v) for v in V]
    for _ in range(sub):
        mid={};NF=[]
        def M(a,b):
            k=tuple(sorted((a,b)))
            if k not in mid: m=V[a]+V[b]; V.append(m/np.linalg.norm(m)); mid[k]=len(V)-1
            return mid[k]
        for a,b,c2 in F:
            ab,bc,ca=M(a,b),M(b,c2),M(c2,a); NF+=[[a,ab,ca],[b,bc,ab],[c2,ca,bc],[ab,bc,ca]]
        F=NF
    return np.array(V)*r*np.array(scale)+c,np.array(F)
def merge(geoms):
    V=[];F=[];o=0
    for v,f in geoms: V.append(v);F.append(f+o);o+=len(v)
    return np.vstack(V),np.vstack(F)

# ---------- GLB writer ----------
SRC=B['glb'].j
def mat(name,color,rough=0.8,metal=0.0,tex=None,blend=False,double=True,emissive=None):
    return dict(name=name,color=color,rough=rough,metal=metal,tex=tex,blend=blend,double=double)
def hex2lin(h,a=1.0):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return [((x+0.055)/1.055)**2.4 if x>0.04045 else x/12.92 for x in c]+[a]
def write(path,name,parts,meta=None):
    j={'asset':{'version':'2.0','generator':'LoftLife creator wardrobe generator'},'extensionsUsed':['KHR_mesh_quantization'],'extensionsRequired':['KHR_mesh_quantization'],
       'scenes':[{'nodes':[]}],'scene':0,'nodes':[],'meshes':[],'materials':[],'accessors':[],'bufferViews':[],'buffers':[],'skins':[]}
    blob=bytearray()
    def add(arr,ctype,typ,target=None,normalized=False,minmax=False):
        nonlocal blob
        while len(blob)%4: blob.append(0)
        b=arr.tobytes(); bv={'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}
        if target: bv['target']=target
        j['bufferViews'].append(bv); blob+=b
        n=arr.shape[0]; acc={'bufferView':len(j['bufferViews'])-1,'componentType':ctype,'count':n,'type':typ}
        if normalized: acc['normalized']=True
        if minmax: acc['min']=arr.min(0).tolist(); acc['max']=arr.max(0).tolist()
        j['accessors'].append(acc); return len(j['accessors'])-1
    nodes=copy.deepcopy(SRC['nodes'][:53]); j['nodes']=nodes
    ibm=add(np.linalg.inv(B['bindWorld']).transpose(0,2,1).reshape(-1,16).astype(np.float32),5126,'MAT4')
    j['skins'].append({'name':'Armature','joints':SRC['skins'][0]['joints'],'inverseBindMatrices':ibm})
    mats={}; images={}
    def material(m):
        if m['name'] in mats: return mats[m['name']]
        md={'name':m['name'],'doubleSided':m['double'],'pbrMetallicRoughness':{'baseColorFactor':hex2lin(m['color']) if isinstance(m['color'],str) else m['color'],'metallicFactor':m['metal'],'roughnessFactor':m['rough']}}
        if m['tex']:
            if m['tex'] not in images:
                b=open(m['tex'],'rb').read()
                while len(blob)%4: blob.append(0)
                j['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}); blob.extend(b)
                j.setdefault('images',[]).append({'bufferView':len(j['bufferViews'])-1,'mimeType':'image/png','name':os.path.basename(m['tex'])})
                j.setdefault('samplers',[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}])
                j.setdefault('textures',[]).append({'sampler':0,'source':len(j['images'])-1}); images[m['tex']]=len(j['textures'])-1
            md['pbrMetallicRoughness']['baseColorTexture']={'index':images[m['tex']]}
        if m['blend']: md['alphaMode']='BLEND'
        j['materials'].append(md); mats[m['name']]=len(j['materials'])-1; return mats[m['name']]
    prims=[]; tris=0; verts=0
    for p in parts:
        if len(p.F)==0: continue
        Nn_full=p.Nrm if p.Nrm is not None else vnormals(p.P,p.F)
        used=np.unique(p.F); rm=-np.ones(len(p.P),np.int64); rm[used]=np.arange(len(used))
        Fn=rm[p.F]; Pn=p.P[used].astype(np.float32); Nn=Nn_full[used]
        p=Part(p.P[used],Fn,p.src[used],p.mat,uv=np.asarray(p.UV)[used],deltas={t:p.T[t][used] for t in KEEP},color=None if p.color is None else np.asarray(p.color)[used])
        attrs={'POSITION':add(Pn,5126,'VEC3',34962,minmax=True),'NORMAL':add(Nn.astype(np.float32),5126,'VEC3',34962),
               'TEXCOORD_0':add(np.asarray(p.UV,np.float32),5126,'VEC2',34962),
               'JOINTS_0':add(p.J.astype(np.uint8),5121,'VEC4',34962),'WEIGHTS_0':add(p.W.astype(np.float32),5126,'VEC4',34962)}
        if p.color is not None: attrs['COLOR_0']=add(np.asarray(p.color,np.float32),5126,'VEC3',34962)
        tg=[]
        for t in KEEP:
            q=np.clip(np.round(p.T[t]*32767),-32767,32767).astype(np.int16)
            q[np.abs(q).max(1)<4]=0   # < ~0.12 mm: noise
            nzi=np.where(np.abs(q).max(1)>0)[0]
            if len(nzi)==0:   # untouched by this shape key: zero accessor, no data (glTF allows it)
                j['accessors'].append({'componentType':5122,'normalized':True,'count':len(q),'type':'VEC3','min':[0,0,0],'max':[0,0,0]})
                tg.append({'POSITION':len(j['accessors'])-1}); continue
            if len(nzi)<0.4*len(q):   # sparse accessor: only the vertices this key moves
                ia=nzi.astype(np.uint32 if len(q)>65535 else np.uint16)
                while len(blob)%4: blob.append(0)
                j['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':ia.nbytes}); blob+=ia.tobytes()
                while len(blob)%4: blob.append(0)
                vv=np.ascontiguousarray(q[nzi])
                j['bufferViews'].append({'buffer':0,'byteOffset':len(blob),'byteLength':vv.nbytes}); blob+=vv.tobytes()
                j['accessors'].append({'componentType':5122,'normalized':True,'count':len(q),'type':'VEC3',
                    'min':(q.min(0)/32767).tolist(),'max':(q.max(0)/32767).tolist(),
                    'sparse':{'count':int(len(nzi)),'indices':{'bufferView':len(j['bufferViews'])-2,'componentType':5125 if len(q)>65535 else 5123},'values':{'bufferView':len(j['bufferViews'])-1}}})
                tg.append({'POSITION':len(j['accessors'])-1}); continue
            a=add(q,5122,'VEC3',34962,normalized=True); acc=j['accessors'][a]
            acc['min']=(q.min(0)/32767).tolist(); acc['max']=(q.max(0)/32767).tolist()
            tg.append({'POSITION':a})
        idx=add(Fn.reshape(-1).astype(np.uint32 if len(Pn)>65535 else np.uint16),5125 if len(Pn)>65535 else 5123,'SCALAR',34963)
        prims.append({'attributes':attrs,'indices':idx,'material':material(p.mat),'targets':tg})
        tris+=len(Fn); verts+=len(Pn)
    j['meshes'].append({'name':name,'primitives':prims,'weights':[0.0]*len(KEEP),'extras':{'targetNames':KEEP}})
    nodes.append({'name':name,'mesh':0,'skin':0})
    nodes.append({'name':'Armature','children':[53,52]})
    j['scenes'][0]['nodes']=[54]
    if meta: j['asset']['extras']=meta
    while len(blob)%4: blob.append(0)
    j['buffers'].append({'byteLength':len(blob)})
    js=json.dumps(j,separators=(',',':')).encode()
    while len(js)%4: js+=b' '
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+bytes(blob)
    os.makedirs(os.path.dirname(path),exist_ok=True); open(path,'wb').write(out)
    return dict(file=os.path.basename(path),tris=int(tris),verts=int(verts),bytes=len(out))

def boundary_loops(part):
    w=WELD[part.src]
    E={}
    for f in part.F:
        for a,b in ((f[0],f[1]),(f[1],f[2]),(f[2],f[0])):
            k=(min(w[a],w[b]),max(w[a],w[b])); E.setdefault(k,[]).append((a,b))
    bnd=[v[0] for k,v in E.items() if len(v)==1]
    adj={}
    for a,b in bnd:
        adj.setdefault(w[a],set()).add(w[b]); adj.setdefault(w[b],set()).add(w[a])
    rep={}
    for i,x in enumerate(w): rep.setdefault(x,i)
    seen=set(); loops=[]
    for start in adj:
        if start in seen: continue
        loop=[start]; seen.add(start); prev=None; cur=start
        while True:
            nxt=[n for n in adj[cur] if n!=prev and n not in seen]
            if not nxt: break
            prev,cur=cur,nxt[0]; loop.append(cur); seen.add(cur)
        if len(loop)>=6: loops.append([rep[x] for x in loop])
    return loops,w

def smooth_hems(part,iters=20,lam=0.5,hem_r=0.0,hem_mat=None,min_len=8):
    loops,w=boundary_loops(part)
    extra=[]
    for L in loops:
        if len(L)<min_len: continue
        Q=part.P[L].copy()
        for _ in range(iters): Q=Q+lam*((np.roll(Q,1,0)+np.roll(Q,-1,0))/2-Q)
        for idx,q in zip(L,Q):
            part.P[w==w[idx]]=q
        if hem_r>0:
            V,F=tube(Q,hem_r,6,closed=True)
            src=np.repeat(part.src[L],6)
            T={t:np.repeat(part.T[t][L],6,axis=0) for t in KEEP}
            extra.append(Part(V,F,src,hem_mat or part.mat,uv=np.zeros((len(V),2)),deltas=T))
    return extra


def smooth_surface(part,offset_arr,iters=8,lam=0.5,min_frac=0.7):
    """Weld-aware Laplacian smoothing that keeps the shell outside the body by min_frac*offset."""
    w=WELD[part.src]; _,wc=np.unique(w,return_inverse=True); wc=wc.ravel(); n=wc.max()+1
    E=np.vstack([part.F[:,[0,1]],part.F[:,[1,2]],part.F[:,[2,0]]]); E=wc[E]
    Q=np.zeros((n,3)); np.add.at(Q,wc,part.P); cnt=np.bincount(wc,minlength=n)[:,None]; Q/=cnt
    base=np.zeros((n,3)); base[wc]=P0[part.src]; nb=np.zeros((n,3)); nb[wc]=NB[part.src]
    off=np.zeros(n); off[wc]=np.asarray(offset_arr)[part.src]
    mf=np.zeros(n); mf[wc]=np.broadcast_to(np.asarray(min_frac,float),(NV,))[part.src]
    deg=np.bincount(E[:,0],minlength=n)+np.bincount(E[:,1],minlength=n)
    key=np.sort(E,1); u,c=np.unique(key,axis=0,return_counts=True); fixed=np.zeros(n,bool); fixed[u[c==1].ravel()]=True
    for _ in range(iters):
        acc=np.zeros((n,3)); np.add.at(acc,E[:,0],Q[E[:,1]]); np.add.at(acc,E[:,1],Q[E[:,0]])
        L=acc/np.maximum(deg,1)[:,None]-Q
        Q=Q+lam*L*(~fixed)[:,None]
        d=((Q-base)*nb).sum(1); push=np.maximum(off*mf-d,0); Q=Q+nb*push[:,None]
    part.P=Q[wc]
    for t in KEEP:
        D=np.zeros((n,3)); np.add.at(D,wc,part.T[t]); D/=cnt
        for _ in range(iters*2):
            acc=np.zeros((n,3)); np.add.at(acc,E[:,0],D[E[:,1]]); np.add.at(acc,E[:,1],D[E[:,0]])
            D=D+lam*(acc/np.maximum(deg,1)[:,None]-D)
        part.T[t]=D[wc]
    part.smoothedT=True


def gaussian_region(part,weight,sigma=0.018):
    """Metric gaussian blur of positions and morph deltas where weight>0 (e.g. the chest)."""
    w=np.asarray(weight)[part.src]; sel=np.where(w>0.01)[0]
    if len(sel)==0: return
    P=part.P.copy(); Q=P[sel]
    nb=np.where(np.linalg.norm(P[:,None,:2]-Q[None,:,:2],axis=-1).min(1)<4*sigma)[0] if False else np.arange(len(P))
    newP=P.copy(); newT={t:part.T[t].copy() for t in KEEP}
    for k0 in range(0,len(sel),256):
        ks=sel[k0:k0+256]
        d2=((P[ks,None,:]-P[None,:,:])**2).sum(-1); g=np.exp(-d2/(2*sigma**2)); g/=g.sum(1,keepdims=True)
        a=w[ks][:,None]
        newP[ks]=(1-a)*P[ks]+a*(g@P)
        for t in KEEP: newT[t][ks]=(1-a)*part.T[t][ks]+a*(g@part.T[t])
    part.P=newP; part.T=newT


CLEAR_BODY=np.where(GR['hand']<0.5)[0]
def clearance(part,c=0.005,radius=0.02,targets=('gender_female','gender_male','weight_max','muscle_max','breast_cup_max')):
    """Push garment vertices out until no body vertex within `radius` sits less than c below them
    (checked for the neutral body and each listed full-strength morph)."""
    _,wc=np.unique(WELD[part.src],return_inverse=True); wc=wc.ravel()
    nrm=vnormals(part.P,part.F,wc)
    shapes=[(None,part.P,P0)]+[(t,part.P+part.T[t],P0+B['T'][t]) for t in targets]
    for t,G,Bd in shapes:
        Bc=Bd[CLEAR_BODY]
        push=np.zeros(len(G))
        for k in range(0,len(G),256):
            g=G[k:k+256]; n=nrm[k:k+256]
            rel=Bc[None,:,:]-g[:,None,:]               # body - garment
            h=(rel*n[:,None,:]).sum(-1)                 # height of body pt above garment along n
            lat=np.linalg.norm(rel-h[...,None]*n[:,None,:],axis=-1)
            h=np.where((lat<radius)&(h<0.012),h,-1)
            push[k:k+256]=np.minimum(np.maximum(h.max(1)+c,0),0.015)
        if t is None: part.P=part.P+nrm*push[:,None]
        else: part.T[t]=part.T[t]+nrm*push[:,None]
