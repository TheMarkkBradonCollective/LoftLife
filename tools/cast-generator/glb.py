import json,struct,numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
class GLB:
    def __init__(s,path):
        b=open(path,'rb').read(); l=struct.unpack('<I',b[12:16])[0]
        s.j=json.loads(b[20:20+l]); off=20+l; bl=struct.unpack('<I',b[off:off+4])[0]; s.bin=b[off+8:off+8+bl]
    def view(s,bvi,dt,count,extra=0):
        bv=s.j['bufferViews'][bvi]; o=bv.get('byteOffset',0)+extra
        return np.frombuffer(s.bin,dt,count=count,offset=o)
    def acc(s,i):
        a=s.j['accessors'][i]
        if 'bufferView' not in a:
            dt=CT[a['componentType']]; n=NC[a['type']]
            arr=np.zeros((a['count'],n))
            sp=a.get('sparse')
            if sp:
                idx=s.view(sp['indices']['bufferView'],CT[sp['indices']['componentType']],sp['count'],sp['indices'].get('byteOffset',0)).astype(np.int64)
                val=s.view(sp['values']['bufferView'],dt,sp['count']*n,sp['values'].get('byteOffset',0)).reshape(-1,n).astype(np.float64)
                if a.get('normalized'): val={np.int8:lambda x:np.maximum(x/127,-1),np.int16:lambda x:np.maximum(x/32767,-1)}[dt](val)
                arr[idx]=val
            return arr
        bv=s.j['bufferViews'][a['bufferView']]; dt=CT[a['componentType']]; n=NC[a['type']]
        st=bv.get('byteStride'); o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        if st and st!=n*np.dtype(dt).itemsize:
            raw=np.frombuffer(s.bin,np.uint8,count=st*a['count'],offset=o).reshape(a['count'],st)[:,:n*np.dtype(dt).itemsize]
            arr=np.ascontiguousarray(raw).view(dt).reshape(a['count'],n)
        else:
            arr=np.frombuffer(s.bin,dt,count=a['count']*n,offset=o).reshape(a['count'],n)
        arr=arr.astype(np.float64) if a.get('normalized') or dt==np.float32 else arr.copy()
        if a.get('normalized'):
            arr={np.int8:lambda x:np.maximum(x/127,-1),np.int16:lambda x:np.maximum(x/32767,-1),np.uint8:lambda x:x/255,np.uint16:lambda x:x/65535}[dt](arr)
        return arr
def body(path='src/base_body_anim.glb'):
    g=GLB(path); j=g.j; p=j['meshes'][0]['primitives'][0]; A=p['attributes']
    d=dict(P=g.acc(A['POSITION']),N=g.acc(A['NORMAL']),UV=g.acc(A['TEXCOORD_0']),J=g.acc(A['JOINTS_0']).astype(np.int64),W=g.acc(A['WEIGHTS_0']),I=g.acc(p['indices']).reshape(-1,3).astype(np.int64))
    d['targetNames']=j['meshes'][0]['extras']['targetNames']
    d['T']={n:g.acc(t['POSITION']) for n,t in zip(d['targetNames'],p['targets'])}
    sk=j['skins'][0]; d['joints']=[j['nodes'][i]['name'] for i in sk['joints']]
    ibm=g.acc(sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)  # column-major
    d['bindWorld']=np.linalg.inv(ibm); d['bonePos']={n:d['bindWorld'][k][:3,3] for k,n in enumerate(d['joints'])}
    d['glb']=g
    return d
