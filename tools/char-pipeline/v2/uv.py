# venv: uv.py in.npz out.npz texsize  (xatlas; splits verts at seams)
import sys,numpy as np,xatlas
d=np.load(sys.argv[1]); co=d['co'].astype(np.float32); f=d['f'].astype(np.uint32); n=d['n'].astype(np.float32)
# texel boost for head: scale up positions above neck so the face gets more texels
z=co[:,2]; H=z.max(); hz=H*0.84
t=np.clip((z-hz)/(0.03*H),0,1); s=1+1.0*t
c=np.array([0,0,hz]); cob=c+(co-c)*s[:,None]
at=xatlas.Atlas(); at.add_mesh(cob,f)
po=xatlas.PackOptions(); po.resolution=int(sys.argv[3]); po.padding=4; po.bilinear=True
co_=xatlas.ChartOptions(); co_.max_iterations=2
at.generate(co_,po); vmap,idx,uv=at[0]
print("charts",at.chart_count,"util",at.utilization)
np.savez(sys.argv[2],co=co[vmap],n=n[vmap],f=idx.astype(np.int64),uv=uv.astype(np.float32),vmap=vmap)
