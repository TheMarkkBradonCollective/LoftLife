import numpy as np
def vnormals(P,F,weld=None):
    if weld is None:
        k=np.round(P/1e-5).astype(np.int64); _,weld=np.unique(k,axis=0,return_inverse=True); weld=weld.ravel()
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    acc=np.zeros((weld.max()+1,3))
    for c in range(3): np.add.at(acc,weld[F[:,c]],fn)
    n=acc[weld]; l=np.linalg.norm(n,axis=1,keepdims=True); l[l==0]=1
    return n/l
