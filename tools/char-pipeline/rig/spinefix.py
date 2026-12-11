# venv: spinefix.py name static.glb  -> sets explicit [y,z] for spine/neck/head in landmarks.json from mesh slice centres
import sys,json,os,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); import gltfio
n,sg=sys.argv[1:3]; P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'landmarks.json'); D=json.load(open(P)); L=D[n]
j,b=gltfio.load(sg); V=gltfio.acc(j,b,j['meshes'][0]['primitives'][0]['attributes']['POSITION'])
def zc(y,xr):
    m=(np.abs(V[:,1]-y)<0.015)&(np.abs(V[:,0])<xr); z=V[m,2]; return float((np.percentile(z,95)+np.percentile(z,5))/2)
for k,xr,off in (('pelvis',0.08,0),('spine_01',0.08,0),('spine_02',0.08,0),('spine_03',0.08,0),('neck_01',0.04,-0.005),('head',0.05,0.0)):
    y=L[k][0] if isinstance(L[k],list) else L[k]
    L[k]=[y, round(zc(y,xr)+off,4)]
# head joint a bit forward of the neck like the CC rig (keeps clips' head pitch)
L['head'][1]=round(L['neck_01'][1]+0.03,4)
json.dump(D,open(P,'w'),indent=1); print(n,{k:L[k] for k in ('pelvis','spine_01','spine_02','spine_03','neck_01','head')})
