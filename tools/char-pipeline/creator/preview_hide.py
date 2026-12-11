# preview_hide.py BODY_FINAL.glb OUT.glb piece1.glb ... -> body copy with the triangles the pieces hide removed (what the game does at runtime)
import sys, json, numpy as np
sys.path.insert(0,'/workspace/loftlife-characters/pipeline/rig'); sys.path.insert(0,'/workspace/loftlife-characters/pipeline/tools'); import gltfio, glbimg
body,out=sys.argv[1:3]; hides=set()
for f in sys.argv[3:]:
    j,b=gltfio.load(f)
    for pr in j['meshes'][0]['primitives']: hides|=set(pr.get('extras',{}).get('loftlife',{}).get('hides',[]))
J,B=glbimg.read(body); B=bytearray(B); n=0
for pr in J['meshes'][0]['primitives']:
    I=gltfio.acc(J,bytes(B),pr['indices']).reshape(-1,3); keep=np.ones(len(I),bool)
    for nm,(s,c) in pr.get('extras',{}).get('loftlife',{}).get('regions',{}).items():
        if nm in hides: keep[s:s+c]=False
    n+=int((~keep).sum()); arr=I[keep].reshape(-1).astype(np.uint32).tobytes()
    while len(B)%4: B.append(0)
    J['bufferViews'].append({'buffer':0,'byteOffset':len(B),'byteLength':len(arr),'target':34963}); B.extend(arr)
    J['accessors'].append({'bufferView':len(J['bufferViews'])-1,'componentType':5125,'count':int(keep.sum()*3),'type':'SCALAR'}); pr['indices']=len(J['accessors'])-1
J['buffers'][0]['byteLength']=len(B); glbimg.write(out,J,bytes(B)); print('hidden regions',len(hides),'tris removed',n)
