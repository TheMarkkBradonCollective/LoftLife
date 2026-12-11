"""finalize.py — make a rigged scan GLB creator-ready (pure python, no Blender).

  body  : finalize.py body  IN.glb OUT.glb
          * splits triangles into materials Skin (tintable detail map, extras.tint.gain) / Eye / Underwear (kept colour)
          * sorts each primitive's triangles into hide regions (bone group x 4 cm height band)
            and stores the ranges in primitive extras.loftlife.regions = {name: [firstTri, triCount]}
  piece : finalize.py piece IN.glb OUT.glb --slot top --body BODY_FINAL.glb [--tex 1024] [--tint color|hair|none]
          * re-UVs the piece with xatlas and re-samples its texture into a TEX x TEX atlas (repack)
          * tint=color|hair: texture becomes a grey detail map; material extras.tint = {slot, gain}; default colour in baseColorFactor
          * computes which body regions the piece fully covers -> primitive extras.loftlife.hides (the runtime drops those triangles)
"""
import sys, json, struct, io, argparse, numpy as np
sys.path.insert(0,'/workspace/loftlife-characters/pipeline/rig'); import gltfio
from PIL import Image, ImageDraw
from scipy import ndimage
ap=argparse.ArgumentParser(); ap.add_argument('kind'); ap.add_argument('inp'); ap.add_argument('out')
ap.add_argument('--slot',default=''); ap.add_argument('--body',default=''); ap.add_argument('--tex',type=int,default=1024)
ap.add_argument('--tint',default='none'); ap.add_argument('--name',default=''); ap.add_argument('--cover',type=float,default=0.97)
A=ap.parse_args()

def read_prim(path):
    j,b=gltfio.load(path); p=j['meshes'][0]['primitives'][0]; at=p['attributes']
    d={k:gltfio.acc(j,b,at[k]) for k in ('POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0')}
    d['I']=gltfio.acc(j,b,p['indices']).reshape(-1,3).astype(np.int64)
    img=np.asarray(Image.open(io.BytesIO(bytes(gltfio.bv_bytes(j,b,j['images'][0]['bufferView'])))).convert('RGB')).astype(np.float32)/255
    return j,b,d,img

def s2l(c): c=np.asarray(c,np.float64); return np.where(c<=0.04045,c/12.92,((c+0.055)/1.055)**2.4)
def lum(c): return c@np.array([0.299,0.587,0.114],np.float32)

def idmap(UV,I,TS):
    """triangle id per texel (-1 empty) for UVs in glTF convention (v down)."""
    im=Image.new('I',(TS,TS),0); dr=ImageDraw.Draw(im)
    px=UV*TS
    for t,(a,b_,c) in enumerate(I):
        dr.polygon([tuple(px[a]),tuple(px[b_]),tuple(px[c])],fill=t+1)
    return np.asarray(im).astype(np.int64)-1

def bary_sample(UVn,I,ids,UVo,tex):
    TS=ids.shape[0]; ys,xs=np.nonzero(ids>=0); t=ids[ys,xs]
    p=np.stack([(xs+0.5)/TS,(ys+0.5)/TS],1); a=UVn[I[t,0]]; b_=UVn[I[t,1]]; c=UVn[I[t,2]]
    v0=b_-a; v1=c-a; v2=p-a; d00=(v0*v0).sum(1); d01=(v0*v1).sum(1); d11=(v1*v1).sum(1); d20=(v2*v0).sum(1); d21=(v2*v1).sum(1)
    den=d00*d11-d01*d01; den[np.abs(den)<1e-14]=1e-14; v=(d11*d20-d01*d21)/den; w=(d00*d21-d01*d20)/den; u=1-v-w
    bc=np.clip(np.stack([u,v,w],1),0,1); bc/=bc.sum(1,keepdims=True)
    uvo=bc[:,0:1]*UVo[I[t,0]]+bc[:,1:2]*UVo[I[t,1]]+bc[:,2:3]*UVo[I[t,2]]
    H,W=tex.shape[:2]; cx=uvo[:,0]*W-0.5; cy=uvo[:,1]*H-0.5
    out=np.stack([ndimage.map_coordinates(tex[...,k],[cy,cx],order=1,mode='nearest') for k in range(3)],1)
    img=np.zeros((TS,TS,3),np.float32); img[ys,xs]=out; return img

def fill_gutter(img,mask):
    _,(iy,ix)=ndimage.distance_transform_edt(~mask,return_indices=True); return img[iy,ix]

def jpg(img,q=90):
    bio=io.BytesIO(); Image.fromarray((np.clip(img,0,1)*255+0.5).astype(np.uint8)).save(bio,'JPEG',quality=q); return bio.getvalue()

HIP=98
CLAMP=2.0
def detail(img,mask):
    """grey detail map + gain: tinted colour = hex * gain * detail  (mean over the piece == hex).
    Luminance is clamped at CLAMP x median first, so stray bright texels (skin/white specks at piece
    edges, specular streaks) cannot blow out to gain x hex when tinted."""
    L=lum(img); med=float(np.median(L[mask]))+1e-4; L=np.minimum(L,CLAMP*med)
    D=L/(CLAMP*med)
    # three.js decodes the sRGB texture to linear and multiplies by the (linear) tint colour, so the mean has to be 1 in linear space
    Dl=np.where(D<=0.04045,D/12.92,((D+0.055)/1.055)**2.4); m=float(Dl[mask].mean()); return np.repeat(D[...,None],3,2), 1.0/max(m,1e-3), np.median(img[mask],0)

def write_glb(j,b,prims,images,materials,path,mesh_extras=None):
    """Rewrite mesh 0 with new primitives; keep skins/animations; drop old buffer data not referenced."""
    J=json.loads(json.dumps(j)); blob=bytearray(); bvs=[]; accs=[]
    def add_raw(data):
        while len(blob)%4: blob.append(0)
        bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(data)}); blob.extend(data); return len(bvs)-1
    def add_acc(arr,ct,typ,tgt=None,mm=False):
        arr=np.ascontiguousarray(arr.astype({5126:np.float32,5123:np.uint16,5125:np.uint32}[ct])); bv=add_raw(arr.tobytes())
        if tgt: bvs[bv]['target']=tgt
        a={'bufferView':bv,'componentType':ct,'count':int(arr.shape[0]),'type':typ}
        if mm: a['min']=arr.min(0).tolist(); a['max']=arr.max(0).tolist()
        accs.append(a); return len(accs)-1
    def copy_acc(i):
        a=dict(j['accessors'][i]); bv=j['bufferViews'][a['bufferView']]; raw=bytes(gltfio.bv_bytes(j,b,a['bufferView']))
        nb=add_raw(raw)
        if 'byteStride' in bv: bvs[nb]['byteStride']=bv['byteStride']
        a['bufferView']=nb; accs.append(a); return len(accs)-1
    for s in J.get('skins',[]):
        if 'inverseBindMatrices' in s: s['inverseBindMatrices']=copy_acc(s['inverseBindMatrices'])
    for an in J.get('animations',[]):
        for sm in an['samplers']: sm['input']=copy_acc(sm['input']); sm['output']=copy_acc(sm['output'])
    J['images']=[]; J['textures']=[]
    for k,data in enumerate(images):
        J['images'].append({'bufferView':add_raw(data),'mimeType':'image/jpeg'}); J['textures'].append({'source':k,'sampler':0})
    J['samplers']=[{'magFilter':9729,'minFilter':9987,'wrapS':33071,'wrapT':33071}]
    J['materials']=materials; P=[]
    cache={}
    def shared(key,arr,ct,typ,tgt=None,mm=False):
        k=(key,id(arr))
        if k not in cache: cache[k]=add_acc(arr,ct,typ,tgt,mm)
        return cache[k]
    for pr in prims:
        at={'POSITION':shared('P',pr['POSITION'],5126,'VEC3',34962,True),'NORMAL':shared('N',pr['NORMAL'],5126,'VEC3',34962),
            'TEXCOORD_0':shared('UV',pr['TEXCOORD_0'],5126,'VEC2',34962),
            'JOINTS_0':shared('J',pr['JOINTS_0'],5123,'VEC4',34962),'WEIGHTS_0':shared('W',pr['WEIGHTS_0'],5126,'VEC4',34962)}
        q={'attributes':at,'indices':add_acc(pr['I'].reshape(-1).astype(np.uint32),5125,'SCALAR',34963),'material':pr['material']}
        if pr.get('extras'): q['extras']=pr['extras']
        P.append(q)
    J['meshes']=[{'name':A.name or j['meshes'][0]['name'],'primitives':P,**({'extras':mesh_extras} if mesh_extras else {})}]
    J['accessors']=accs; J['bufferViews']=bvs
    while len(blob)%4: blob.append(0)
    J['buffers']=[{'byteLength':len(blob)}]
    js=json.dumps(J,separators=(',',':')).encode()
    while len(js)%4: js+=b' '
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+bytes(blob))

# ---------- hide regions (shared by body and piece) ----------
GROUPS=[('head',('head','neck')),('hand_l',('hand_l','index_','middle_','ring_','pinky_','thumb_')),('foot',('foot','ball')),
        ('forearm',('lowerarm',)),('upperarm',('upperarm','clavicle')),('chest',('spine_03',)),('belly',('spine_01','spine_02')),
        ('pelvis',('pelvis',)),('thigh',('thigh',)),('calf',('calf',))]
def bone_names(j): return [j['nodes'][k]['name'] for k in j['skins'][0]['joints']]
def tri_regions(j,d):
    names=bone_names(j); Jn=d['JOINTS_0'].astype(int); Wt=d['WEIGHTS_0']
    nb=len(names); acc=np.zeros((len(d['POSITION']),nb),np.float32)
    for k in range(4): np.add.at(acc,(np.arange(len(Jn)),Jn[:,k]),Wt[:,k])
    dom=acc.argmax(1); grp=np.empty(nb,object)
    for bi,n in enumerate(names):
        g='body'
        for gname,pre in GROUPS:
            if any(n.startswith(p) or n.endswith(p) or p in n for p in pre): g=gname; break
        if g=='hand_l': g='hand'
        side='' if g in ('head','chest','belly','pelvis','body') else ('_l' if n.endswith('_l') else '_r')
        grp[bi]=g+side
    P=d['POSITION']; c=P[d['I']].mean(1); band=np.floor(c[:,1]/0.04).astype(int)
    tdom=dom[d['I'][:,0]]  # dominant bone of first vertex
    return np.array([f'{grp[t]}:{bd}' for t,bd in zip(tdom,band)])

if A.kind=='body':
    j,b,d,img=read_prim(A.inp); I=d['I']; UV=d['TEXCOORD_0']; TS=img.shape[0]
    # per-triangle colour class from the texels it covers (centroid + vertices)
    cuv=np.concatenate([UV[I].mean(1,keepdims=True),UV[I]*0.7+UV[I].mean(1,keepdims=True)*0.3],1)
    col=img[np.clip((cuv[...,1]*TS).astype(int),0,TS-1),np.clip((cuv[...,0]*TS).astype(int),0,TS-1)].mean(1)
    L=lum(col); S=col.max(1)-col.min(1); skinlike=(col[:,0]>col[:,2]+0.06)&(S>0.10)
    P=d['POSITION']; c=P[I].mean(1); H=P[:,1].max()
    face=(c[:,1]>0.88*H)&(c[:,1]<0.955*H)&(np.abs(c[:,0])<0.07)&(c[:,2]>np.percentile(P[P[:,1]>0.88*H][:,2],70))
    eye=np.zeros(len(face),bool)
    mat=np.where(skinlike|face,0,2); mat[eye]=1
    # smooth classes over neighbouring triangles (majority of 12 nearest)
    from scipy.spatial import cKDTree
    _,nn=cKDTree(c).query(c,k=12); votes=np.stack([(mat[nn]==k).sum(1) for k in range(3)],1); m2=votes.argmax(1); m2[eye]=1; m2[face&~eye]=0; mat=m2
    ids=idmap(UV,I,TS); m_t=ids>=0; texmat=np.where(m_t,mat[np.clip(ids,0,None)],-1)
    skin_mask=texmat==0
    # eye whites / irises inside Skin triangles stay untinted: zero detail + emissive original colour
    tface=np.where(m_t,face[np.clip(ids,0,None)],False); tl=lum(img); ts=img.max(2)-img.min(2)
    eyetex=tface&skin_mask&(((tl>0.42)&(ts<0.16))|((img[...,2]>img[...,0]+0.03)&(tl>0.12)))
    eyetex=ndimage.binary_opening(eyetex,iterations=1)
    D,gain,mean=detail(img,skin_mask&~eyetex)
    out=img.copy(); out[skin_mask]=D[skin_mask]; out[eyetex]=0
    emis=np.zeros_like(img); emis[eyetex]=img[eyetex]*0.92
    print('eye texels',int(eyetex.sum()))
    # gutters: skin texels take detail, others colour; fill empty from nearest
    out=fill_gutter(out,m_t)
    reg=tri_regions(j,d); prims=[]
    for k in range(3):
        sel=np.where(mat==k)[0]
        if not len(sel): continue
        order=sel[np.lexsort((reg[sel],))]; rs={}
        r=reg[order]
        for nm in np.unique(r):
            w=np.where(r==nm)[0]; rs[str(nm)]=[int(w[0]),int(len(w))]
        prims.append({'POSITION':d['POSITION'],'NORMAL':d['NORMAL'],'TEXCOORD_0':UV,'JOINTS_0':d['JOINTS_0'],'WEIGHTS_0':d['WEIGHTS_0'],
                      'I':I[order],'material':k,'extras':{'loftlife':{'regions':rs}}})
    fac=np.clip(s2l(mean)*gain,0,1).tolist()
    mats=[{'name':'Skin','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'baseColorFactor':fac+[1],'metallicFactor':0,'roughnessFactor':0.75},'emissiveTexture':{'index':1},'emissiveFactor':[1,1,1],'extras':{'tint':{'gain':round(gain,4)}}},
          {'name':'Eye','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.5}},
          {'name':'Underwear','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'baseColorFactor':[0.18,0.18,0.2,1],'metallicFactor':0,'roughnessFactor':0.85}}]
    # materials referenced by index k; keep list complete even when a class is empty
    write_glb(j,b,prims,[jpg(out,88),jpg(fill_gutter(emis,m_t)*0+emis,85)],mats,A.out)
    print('body',A.out,'tris per material',[int((mat==k).sum()) for k in range(3)],'regions',len(set(reg)),'skin gain',round(gain,3),'default',np.round(mean,3))
    sys.exit()

# ---------- piece ----------
import xatlas, trimesh
j,b,d,img=read_prim(A.inp); I=d['I']
vm,In,UVn=xatlas.parametrize(d['POSITION'].astype(np.float32),I.astype(np.uint32))
In=In.astype(np.int64); UVo=d['TEXCOORD_0'][vm]
# xatlas gives v up; flip to glTF (v down) and keep a 2px margin
UVn=UVn.astype(np.float64); UVn[:,1]=1-UVn[:,1]
TS=A.tex; ids=idmap(UVn,In,TS); mt=ids>=0
tex=bary_sample(UVn,In,ids,UVo,img); tex=fill_gutter(tex,mt)
mat={'name':'Hair' if A.slot=='hair' else f'LL_{A.slot}','pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0,'roughnessFactor':0.8 if A.slot!='shoes' else 0.6}}
if A.slot=='hair': mat['doubleSided']=True
if A.tint in ('color','hair'):
    if A.tint=='hair': CLAMP=1.6
    D,gain,mean=detail(tex,mt); tex=fill_gutter(D,mt)
    mat['pbrMetallicRoughness']['baseColorFactor']=np.clip(s2l(mean)*gain,0,1).tolist()+[1]
    mat['extras']={'tint':{'slot':A.slot if A.tint=='color' else 'hair','gain':round(gain,4)}}
P=d['POSITION'][vm]; prim={'POSITION':P,'NORMAL':d['NORMAL'][vm],'TEXCOORD_0':UVn,'JOINTS_0':d['JOINTS_0'][vm],'WEIGHTS_0':d['WEIGHTS_0'][vm],'I':In,'material':0}
hides=[]
if A.body and A.slot in ('top','bottom','shoes'):
    bj,bb,bd,_=read_prim(A.body)
    # body regions as stored in the finalized body
    regions={}
    for pr in bj['meshes'][0]['primitives']:
        Ib=gltfio.acc(bj,bb,pr['indices']).reshape(-1,3)
        for nm,(s,n) in pr.get('extras',{}).get('loftlife',{}).get('regions',{}).items(): regions.setdefault(nm,[]).append(Ib[s:s+n])
    BP=gltfio.acc(bj,bb,bj['meshes'][0]['primitives'][0]['attributes']['POSITION']); BN=gltfio.acc(bj,bb,bj['meshes'][0]['primitives'][0]['attributes']['NORMAL'])
    gm=trimesh.Trimesh(P,In,process=False)
    used=np.unique(np.concatenate([np.concatenate(v).reshape(-1) for v in regions.values()]))
    cp,dist,_=trimesh.proximity.closest_point(gm,BP[used]); out=((cp-BP[used])*BN[used]).sum(1)
    reach={'top':0.045,'bottom':0.05,'shoes':0.035}[A.slot]
    cov=np.zeros(len(BP),bool); cov[used]=(dist<reach)&(out>-0.006)
    for nm,tris in regions.items():
        v=np.unique(np.concatenate(tris).reshape(-1))
        if nm.startswith('head') or nm.startswith('hand'): continue
        if cov[v].mean()>=A.cover: hides.append(nm)
    prim['extras']={'loftlife':{'hides':sorted(hides)}}
write_glb(j,b,[prim],[jpg(tex,88)],[mat],A.out)
print('piece',A.out,'verts',len(P),'tris',len(In),'tex',TS,'tint',A.tint,'hides',len(hides))
