# venv: writeglb.py mesh_uv.npz tex.jpg/png out.glb matname   (Blender Z-up -> glTF Y-up)
import sys, json, struct, numpy as np
d=np.load(sys.argv[1]); texp, outp, MAT=sys.argv[2],sys.argv[3],sys.argv[4]
co=d['co'].astype(np.float32); n=d['n'].astype(np.float32); f=d['f'].astype(np.uint32); uv=d['uv'].astype(np.float32)
P=np.stack([co[:,0],co[:,2],-co[:,1]],1).astype(np.float32); Nn=np.stack([n[:,0],n[:,2],-n[:,1]],1); Nn=(Nn/(np.linalg.norm(Nn,axis=1,keepdims=True)+1e-9)).astype(np.float32)
blob=bytearray(); bvs=[]; accs=[]
def add(arr,ct,typ,tgt=None,mm=False):
    while len(blob)%4: blob.append(0)
    b=np.ascontiguousarray(arr).tobytes(); bv={'buffer':0,'byteOffset':len(blob),'byteLength':len(b)}
    if tgt: bv['target']=tgt
    blob.extend(b); bvs.append(bv); a={'bufferView':len(bvs)-1,'componentType':ct,'count':int(arr.shape[0]),'type':typ}
    if mm: a['min']=arr.min(0).tolist(); a['max']=arr.max(0).tolist()
    accs.append(a); return len(accs)-1
ip=add(P,5126,'VEC3',34962,True); inn=add(Nn,5126,'VEC3',34962); iuv=add(uv,5126,'VEC2',34962); ii=add(f.reshape(-1),5125,'SCALAR',34963)
img=open(texp,'rb').read()
while len(blob)%4: blob.append(0)
bvs.append({'buffer':0,'byteOffset':len(blob),'byteLength':len(img)}); blob.extend(img)
mime='image/jpeg' if texp.endswith('jpg') else 'image/png'
j={'asset':{'version':'2.0','generator':'LoftLife v2 projection bake'},'scene':0,'scenes':[{'nodes':[0]}],
 'nodes':[{'name':MAT,'mesh':0}],'meshes':[{'name':MAT,'primitives':[{'attributes':{'POSITION':ip,'NORMAL':inn,'TEXCOORD_0':iuv},'indices':ii,'material':0}]}],
 'materials':[{'name':MAT,'pbrMetallicRoughness':{'baseColorTexture':{'index':0},'metallicFactor':0.0,'roughnessFactor':0.8}}],
 'textures':[{'source':0,'sampler':0}],'samplers':[{'magFilter':9729,'minFilter':9987}],'images':[{'bufferView':len(bvs)-1,'mimeType':mime,'name':MAT+'_basecolor'}],
 'accessors':accs,'bufferViews':bvs,'buffers':[{'byteLength':len(blob)}]}
while len(blob)%4: blob.append(0)
j['buffers'][0]['byteLength']=len(blob)
js=json.dumps(j,separators=(',',':')).encode()
while len(js)%4: js+=b' '
open(outp,'wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(blob))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(blob),0x004E4942)+bytes(blob))
print('wrote',outp,len(f))
