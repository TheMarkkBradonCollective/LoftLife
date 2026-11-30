import sys, numpy as np, xatlas
d=np.load(sys.argv[1]); co=d['co'].astype(np.float32); f=d['f'].astype(np.uint32)
# texel boost for the head: inflate positions above HEADZ so xatlas gives them more texels
hz=float(sys.argv[3])
if hz<9:
    z=co[:,2]; t=np.clip((z-(hz-0.05))/0.1,0,1); t=t*t*(3-2*t); s=1+1.3*t
    c=np.array([0, np.median(co[co[:,2]>hz][:,1]) if (co[:,2]>hz).any() else 0, hz+0.12])
    co=c+(co-c)*s[:,None]
atlas=xatlas.Atlas(); atlas.add_mesh(co,f)
po=xatlas.PackOptions(); po.resolution=int(sys.argv[4]); po.padding=2; po.bilinear=True; po.bruteForce=False
co_=xatlas.ChartOptions(); co_.max_iterations=1
atlas.generate(co_, po)
vmap,idx,uv=atlas[0]
# per original face corner uv: idx rows correspond to faces in order
np.savez(sys.argv[2], uvc=uv[idx].astype(np.float32), vmap=vmap)
print("xatlas charts", atlas.chart_count, "util", atlas.utilization)
