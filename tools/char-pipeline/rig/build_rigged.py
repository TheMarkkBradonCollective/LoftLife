# venv python build_rigged.py static.glb joints.json weights.npz out.glb MaterialName
import sys, json, struct, numpy as np
sys.path.insert(0,'/workspace/loftlife-characters/pipeline/rig'); import gltfio
sg, jp, wp, outp, MATNAME = sys.argv[1:6]
j,b=gltfio.load(sg)
cj,cb=gltfio.load('/workspace/loftlife-characters/src/base_body_anim.glb'); CW,cpar=gltfio.world(cj)
cn=[n.get('name') for n in cj['nodes']]; skin=cj['skins'][0]['joints']; jn=[cn[i] for i in skin]
JJ=json.load(open(jp)); J=JJ['joints']; legs=JJ['leg_scale']
# --- new rest world matrices
Wn={}
for n in jn:
    R=np.array(J[n]['align'])@CW[cn.index(n)][:3,:3]
    M=np.eye(4); M[:3,:3]=R; M[:3,3]=J[n]['pos']; Wn[n]=M
# node parents in CC (by name)
par={}
for i,n in enumerate(cj['nodes']):
    for c in n.get('children',[]): par[cn[c]]=cn[i]
# --- mesh data from static glb
mesh=j['meshes'][0]; prim=mesh['primitives'][0]
Pos=gltfio.acc(j,b,prim['attributes']['POSITION'])
mnode=[n for n in j['nodes'] if 'mesh' in n][0]
assert all(k not in mnode for k in ('translation','rotation','scale','matrix')), mnode
# --- weights: map by position
d=np.load(wp); co=d['co']; Wt=d['W']; names=[str(x) for x in d['names']]
if len(co)==len(Pos) and np.abs(co-Pos).max()<1e-5:
    idx=np.arange(len(Pos)); miss=0
else:
  key=lambda a: [tuple(x) for x in np.round(a,5)]
  lut={k:i for i,k in enumerate(key(co))}
  idx=np.array([lut.get(k,-1) for k in key(Pos)])
  miss=(idx<0).sum()
  if miss:
    for i in np.where(idx<0)[0]: idx[i]=int(np.argmin(((co-Pos[i])**2).sum(1)))
print("weight map misses", int(miss))
Wv=Wt[idx]
col={nm:jn.index(nm) for nm in names}
order=np.argsort(-Wv,axis=1)[:,:4]
JI=np.zeros((len(Pos),4),np.uint8); JW=np.zeros((len(Pos),4),np.float32)
for k in range(4):
    gi=order[:,k]; JW[:,k]=Wv[np.arange(len(Pos)),gi]; JI[:,k]=[col[names[g]] for g in gi]
s=JW.sum(1); bad=s<1e-6
JW[bad]=[1,0,0,0]; JI[bad,0]=jn.index('pelvis'); JW/=JW.sum(1,keepdims=True)
JI[JW==0]=0
print("unweighted", int(bad.sum()))
# --- assemble new glTF
out={'asset':{'version':'2.0','generator':'LoftLife scan rig'},'scene':0,'scenes':[{'name':'Scene','nodes':[0]}],
     'nodes':[],'meshes':[],'materials':j['materials'],'textures':j.get('textures',[]),'images':[],'samplers':j.get('samplers',[]),
     'accessors':[],'bufferViews':[],'buffers':[],'skins':[],'animations':[]}
blob=bytearray()
def addbv(data, target=None):
    while len(blob)%4: blob.append(0)
    bv={'buffer':0,'byteOffset':len(blob),'byteLength':len(data)}
    if target: bv['target']=target
    blob.extend(data); out['bufferViews'].append(bv); return len(out['bufferViews'])-1
def addacc(arr, ctype, typ, target=None, minmax=False):
    arr=np.ascontiguousarray(arr)
    a={'bufferView':addbv(arr.tobytes(),target),'componentType':ctype,'count':int(arr.shape[0]),'type':typ}
    if minmax: a['min']=arr.reshape(arr.shape[0],-1).min(0).tolist(); a['max']=arr.reshape(arr.shape[0],-1).max(0).tolist()
    out['accessors'].append(a); return len(out['accessors'])-1
attrs={}
for k,v in prim['attributes'].items():
    arr=gltfio.acc(j,b,v); a=j['accessors'][v]
    t={1:'SCALAR',2:'VEC2',3:'VEC3',4:'VEC4'}[arr.shape[1] if arr.ndim>1 else 1]
    attrs[k]=addacc(arr.astype(np.float32), 5126, t, 34962, minmax=(k=='POSITION'))
attrs['JOINTS_0']=addacc(JI,5121,'VEC4',34962); attrs['WEIGHTS_0']=addacc(JW,5126,'VEC4',34962)
ind=gltfio.acc(j,b,prim['indices']).astype(np.uint32)
import os
if os.environ.get('CUTARM'):
    armset=[k for k,nm in enumerate(names) if nm.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))]
    aw=Wv[:,armset].sum(1)
    side=np.array([1 if any(names[k].endswith('_l') and Wv[i,k]>0 for k in armset) else 0 for i in range(len(Wv))]) if False else None
    T=ind.reshape(-1,3); a_=aw[T]
    cut=(a_.max(1)>0.5)&(a_.min(1)<0.1)
    # only cut below the elbow where hands touch the hips/legs
    cut&=Pos[T].mean(1)[:,1]<float(os.environ.get('CUTY','1.05'))
    print('CUTARM faces removed',int(cut.sum()))
    ind=T[~cut].reshape(-1)
ia=addacc(ind,5125,'SCALAR',34963)
mat=dict(j['materials'][prim.get('material',0)]); mat['name']=MATNAME; out['materials']=[mat]
out['meshes']=[{'name':MATNAME,'primitives':[{'attributes':attrs,'indices':ia,'material':0}]}]
for im in j.get('images',[]):
    data=gltfio.bv_bytes(j,b,im['bufferView']); out['images'].append({'bufferView':addbv(data),'mimeType':im['mimeType'],'name':im.get('name','tex')})
for t in out['textures']: t.pop('extensions',None)
# nodes: 0 Armature, 1 mesh, 2.. joints
out['nodes'].append({'name':'Armature','children':[1]})
out['nodes'].append({'name':MATNAME,'mesh':0,'skin':0})
jid={}
for n in jn: jid[n]=len(out['nodes']); out['nodes'].append({'name':n})
for n in jn:
    p=par.get(n)
    if p in jid:
        L=np.linalg.inv(Wn[p])@Wn[n]; out['nodes'][jid[p]].setdefault('children',[]).append(jid[n])
    else:
        L=Wn[n]; out['nodes'][0]['children'].append(jid[n])
    nd=out['nodes'][jid[n]]; nd['translation']=L[:3,3].tolist(); nd['rotation']=gltfio.mat2q(L[:3,:3]).tolist()
ibm=np.stack([np.linalg.inv(Wn[n]).T for n in jn]).astype(np.float32)
out['skins'].append({'name':'Armature','joints':[jid[n] for n in jn],'inverseBindMatrices':addacc(ibm.reshape(len(jn),16),5126,'MAT4'),'skeleton':jid['Root']})
# animations: rotations copied verbatim; Root translation scaled around rest
root_rest=np.array(cj['nodes'][cn.index('Root')].get('translation',[0,0,0]))
newroot=out['nodes'][jid['Root']]['translation']
for an in ([] if os.environ.get('NOANIM') else cj['animations']):
    na={'name':an['name'],'samplers':[],'channels':[]}
    for ch in an['channels']:
        smp=an['samplers'][ch['sampler']]; tn=cn[ch['target']['node']]
        if tn not in jid: continue
        inp=gltfio.acc(cj,cb,smp['input']).astype(np.float32); outv=gltfio.acc(cj,cb,smp['output']).astype(np.float32)
        if ch['target']['path']=='translation':
            outv=(np.array(newroot)+(outv-root_rest)*legs).astype(np.float32) if tn=='Root' else outv
        ia_=addacc(inp.reshape(-1,1) if inp.ndim==1 else inp,5126,'SCALAR',None,minmax=True)
        out['accessors'][ia_]['min']=[float(inp.min())]; out['accessors'][ia_]['max']=[float(inp.max())]
        oa=addacc(outv,5126,{3:'VEC3',4:'VEC4'}[outv.shape[1]])
        na['samplers'].append({'input':ia_,'output':oa,'interpolation':smp.get('interpolation','LINEAR')})
        na['channels'].append({'sampler':len(na['samplers'])-1,'target':{'node':jid[tn],'path':ch['target']['path']}})
    out['animations'].append(na)
if not out['animations']: out.pop('animations')
# SCALAR accessors from reshape(-1,1)
while len(blob)%4: blob.append(0)
out['buffers']=[{'byteLength':len(blob)}]
for k in ('textures','images','samplers'):
    if not out[k]: out.pop(k)
js=json.dumps(out,separators=(',',':')).encode()
while len(js)%4: js+=b' '
glb=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+bytes(blob)
open(outp,'wb').write(glb); print("wrote", outp, len(glb), "tris", len(ind)//3)
