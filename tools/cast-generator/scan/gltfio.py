import json, struct, numpy as np
CT={5120:np.int8,5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def load(path):
    f=open(path,'rb').read()
    L=struct.unpack('<I',f[12:16])[0]; j=json.loads(f[20:20+L])
    o=20+L; BL=struct.unpack('<I',f[o:o+4])[0]; b=f[o+8:o+8+BL]
    return j,b
def acc(j,b,i):
    a=j['accessors'][i]; bv=j['bufferViews'][a['bufferView']]
    dt=np.dtype(CT[a['componentType']]); n=NC[a['type']]
    off=bv.get('byteOffset',0)+a.get('byteOffset',0); stride=bv.get('byteStride',0)
    if stride and stride!=dt.itemsize*n:
        raw=np.frombuffer(b,dtype=np.uint8,count=stride*(a['count']-1)+dt.itemsize*n,offset=off)
        out=np.stack([np.frombuffer(raw[k*stride:k*stride+dt.itemsize*n].tobytes(),dtype=dt) for k in range(a['count'])])
    else:
        out=np.frombuffer(b,dtype=dt,count=a['count']*n,offset=off).reshape(a['count'],n) if n>1 else np.frombuffer(b,dtype=dt,count=a['count'],offset=off)
    return out.copy()
def bv_bytes(j,b,i):
    bv=j['bufferViews'][i]; o=bv.get('byteOffset',0); return b[o:o+bv['byteLength']]
def qmat(q):
    x,y,z,w=q
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def mat2q(m):
    t=np.trace(m)
    if t>0:
        s=np.sqrt(t+1)*2; w=0.25*s; x=(m[2,1]-m[1,2])/s; y=(m[0,2]-m[2,0])/s; z=(m[1,0]-m[0,1])/s
    elif m[0,0]>m[1,1] and m[0,0]>m[2,2]:
        s=np.sqrt(1+m[0,0]-m[1,1]-m[2,2])*2; w=(m[2,1]-m[1,2])/s; x=0.25*s; y=(m[0,1]+m[1,0])/s; z=(m[0,2]+m[2,0])/s
    elif m[1,1]>m[2,2]:
        s=np.sqrt(1+m[1,1]-m[0,0]-m[2,2])*2; w=(m[0,2]-m[2,0])/s; x=(m[0,1]+m[1,0])/s; y=0.25*s; z=(m[1,2]+m[2,1])/s
    else:
        s=np.sqrt(1+m[2,2]-m[0,0]-m[1,1])*2; w=(m[1,0]-m[0,1])/s; x=(m[0,2]+m[2,0])/s; y=(m[1,2]+m[2,1])/s; z=0.25*s
    q=np.array([x,y,z,w]); return q/np.linalg.norm(q)
def trs(n):
    M=np.eye(4)
    if 'matrix' in n: return np.array(n['matrix']).reshape(4,4).T
    s=np.array(n.get('scale',[1,1,1])); r=qmat(n.get('rotation',[0,0,0,1])); t=n.get('translation',[0,0,0])
    M[:3,:3]=r*s; M[:3,3]=t; return M
def world(j):
    par={}
    for i,n in enumerate(j['nodes']):
        for c in n.get('children',[]): par[c]=i
    W={}
    def w(i):
        if i in W: return W[i]
        M=trs(j['nodes'][i]); W[i]=(w(par[i])@M) if i in par else M; return W[i]
    for i in range(len(j['nodes'])): w(i)
    return W,par
