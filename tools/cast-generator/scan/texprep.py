# blender -b -P texprep.py -- raw.glb rotz height target_tris out.glb Name texsize
# env: LOGO=png,cx,cz,w  HAIRFIX=zmin,ybehind,xside  HEADZ=z (uv boost)
import bpy, sys, math, mathutils, bmesh, os, json, numpy as np, time
from mathutils.bvhtree import BVHTree
a = sys.argv[sys.argv.index("--")+1:]
src, rotz, H, target, out, NAME, TS = a[0], float(a[1]), float(a[2]), int(a[3]), a[4], a[5], int(a[6])
T0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in ms:
    mw=o.matrix_world.copy(); o.parent=None; o.matrix_world=mw
for o in bpy.context.scene.objects: o.select_set(o in ms)
bpy.context.view_layer.objects.active=ms[0]
if len(ms)>1: bpy.ops.object.join()
hi=bpy.context.view_layer.objects.active
hi.rotation_mode='XYZ'; hi.rotation_euler.z+=math.radians(rotz)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
co=np.zeros(len(hi.data.vertices)*3); hi.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
mn=co.min(0); mx=co.max(0); s=H/(mx[2]-mn[2])
feet=co[co[:,2]<mn[2]+0.08*(mx[2]-mn[2])]; fy=(feet[:,1].min()+feet[:,1].max())/2
hi.location=(-(mn[0]+mx[0])/2*s, -fy*s, -mn[2]*s); hi.scale=(s,s,s)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
hi.name="HI"
himat=hi.data.materials[0]; hnt=himat.node_tree
bsdf=[n for n in hnt.nodes if n.type=='BSDF_PRINCIPLED'][0]
def img_of(inp):
    if not inp.is_linked: return None
    n=inp.links[0].from_node
    while n.type!='TEX_IMAGE':
        n=n.inputs[0].links[0].from_node
    return n.image
hc=img_of(bsdf.inputs['Base Color']); hm=img_of(bsdf.inputs['Roughness'])
def img_np(im):
    w,h=im.size; px=np.zeros(w*h*4,dtype=np.float32); im.pixels.foreach_get(px); return px.reshape(h,w,4)
HC=img_np(hc); HM=img_np(hm) if hm else None
print("hi textures", hc.size, hm.size if hm else None, hc.colorspace_settings.name)

DECIMATE = sum(len(p.vertices)-2 for p in hi.data.polygons) > target
if DECIMATE:
    lo=hi.copy(); lo.data=hi.data.copy(); bpy.context.scene.collection.objects.link(lo)
    for o in bpy.context.scene.objects: o.select_set(False)
    lo.select_set(True); bpy.context.view_layer.objects.active=lo
    bm=bmesh.new(); bm.from_mesh(lo.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(lo.data); bm.free()
    ntri=sum(len(p.vertices)-2 for p in lo.data.polygons)
    m=lo.modifiers.new("dec",'DECIMATE'); m.ratio=target/ntri; m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier="dec")
    import subprocess
    me=lo.data; me.calc_loop_triangles()
    assert all(len(p.vertices)==3 for p in me.polygons)
    cov=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',cov)
    fv=np.zeros(len(me.polygons)*3,dtype=np.int64); me.polygons.foreach_get('vertices',fv)
    np.savez('/tmp/xa_in.npz', co=cov.reshape(-1,3), f=fv.reshape(-1,3))
    r=subprocess.run(['/workspace/loftlife-tools/gen-venv/bin/python', os.path.dirname(os.path.abspath(__file__))+'/xatlas_uv.py','/tmp/xa_in.npz','/tmp/xa_out.npz', os.environ.get('HEADZ','9'), str(TS)],capture_output=True,text=True); print(r.stdout, r.stderr[-500:])
    uvc=np.load('/tmp/xa_out.npz')['uvc']  # (F,3,2)
    while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
    me.uv_layers.new(name="UVMap")
    ls=np.zeros(len(me.polygons),dtype=np.int64); me.polygons.foreach_get('loop_start',ls)
    loopuv=np.zeros((len(me.loops),2)); 
    fl=ls.reshape(-1,1)+np.arange(3)
    loopuv[fl.ravel()]=uvc.reshape(-1,2)
    me.uv_layers.active.data.foreach_set('uv', loopuv.ravel())
    for p in lo.data.polygons: p.use_smooth=True
    TW=TH=TS
else:
    lo=hi; TH,TW=HC.shape[:2]
    SF=os.environ.get('SMOOTHFACE')
    if SF:
        z0,z1,xh,ymax,it=[float(v) for v in SF.split(',')]
        bm=bmesh.new(); bm.from_mesh(lo.data)
        # weld split seams first so smoothing does not tear UV seams apart (keep UVs per loop)
        reg=[v for v in bm.verts if z0<v.co.z<z1 and abs(v.co.x)<xh and v.co.y<ymax]
        bmesh.ops.remove_doubles(bm, verts=reg, dist=1e-5)
        reg=[v for v in bm.verts if z0<v.co.z<z1 and abs(v.co.x)<xh and v.co.y<ymax]
        for k in range(int(it)):
            bmesh.ops.smooth_vert(bm, verts=reg, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
        bm.to_mesh(lo.data); bm.free(); print("smoothed face verts", len(reg))
        for p_ in lo.data.polygons: p_.use_smooth=True
uvc=np.zeros(len(lo.data.loops)*2); lo.data.uv_layers.active.data.foreach_get("uv",uvc); uvc=uvc.reshape(-1,2); print("UVB", uvc.min(0), uvc.max(0))
print("lo tris", sum(len(p.vertices)-2 for p in lo.data.polygons), time.time()-T0)

def tri_arrays(ob):
    me=ob.data; me.calc_loop_triangles()
    n=len(me.loop_triangles)
    lt=np.zeros(n*3,dtype=np.int64); me.loop_triangles.foreach_get('loops',lt); lt=lt.reshape(n,3)
    vt=np.zeros(n*3,dtype=np.int64); me.loop_triangles.foreach_get('vertices',vt); vt=vt.reshape(n,3)
    uv=np.zeros(len(me.loops)*2); me.uv_layers.active.data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
    co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    nr=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('normal',nr); nr=nr.reshape(-1,3)
    return lt,vt,uv,co,nr

def sample(img, uvs):
    h,w=img.shape[:2]
    x=uvs[:,0]*w-0.5; y=uvs[:,1]*h-0.5
    x0=np.floor(x).astype(int); y0=np.floor(y).astype(int); fx=(x-x0)[:,None]; fy=(y-y0)[:,None]
    def g(xx,yy): return img[np.clip(yy,0,h-1),np.clip(xx,0,w-1)]
    return g(x0,y0)*(1-fx)*(1-fy)+g(x0+1,y0)*fx*(1-fy)+g(x0,y0+1)*(1-fx)*fy+g(x0+1,y0+1)*fx*fy

# ---- hair / arm classification (HAIRSMOOTH, HAIRCURL, ARMFIX need JOINTS for the arm segments)
HSM=os.environ.get('HAIRSMOOTH'); HCU=os.environ.get('HAIRCURL'); AFX=os.environ.get('ARMFIX'); JS=os.environ.get('JOINTS')
UPARMS=[]
if JS:
    _J=json.load(open(JS))['joints']; _g=lambda n: np.array([_J[n]['pos'][0],-_J[n]['pos'][2],_J[n]['pos'][1]])
    for s_ in 'lr':
        a_=_g(f'upperarm_{s_}'); b_=_g(f'lowerarm_{s_}'); c_=_g(f'hand_{s_}'); UPARMS.append((a_, b_)); UPARMS.append((b_, b_+0.45*(c_-b_)))
def armdist(p):
    d=np.full(len(p),9.0)
    for a_,b_ in UPARMS:
        ab=b_-a_; t=np.clip(((p-a_)@ab)/(ab@ab),0,1); d=np.minimum(d,np.linalg.norm(p-(a_+t[:,None]*ab),axis=1))
    return d
def to_srgb(x): x=np.clip(x,0,1); return np.where(x<=0.0031308, x*12.92, 1.055*np.power(x,1/2.4)-0.055)
def hair_region(p):
    x,y,z=p[:,0],p[:,1],p[:,2]
    reg=(z>1.40)|((y>0.02)&(z>1.02))|((np.abs(x)>0.15)&(z>1.30))
    face=(np.abs(x)<0.085)&(y<-0.04)&(z>1.40)&(z<1.66)
    return reg&~face&(armdist(p)>0.065)
VLAB=None
if HSM or HCU:
    me=lo.data; nv=len(me.vertices)
    vco=np.zeros(nv*3); me.vertices.foreach_get('co',vco); vco=vco.reshape(-1,3)
    hlt0,hvt0,huv0,hco0,_=tri_arrays(hi)
    bvh0=BVHTree.FromPolygons([tuple(x) for x in hco0],[tuple(x) for x in hvt0],all_triangles=True,epsilon=0.0)
    fuv=huv0[hlt0].mean(1); vfi=np.array([bvh0.find_nearest(mathutils.Vector(c))[2] for c in vco])
    vc=to_srgb(sample(HC,fuv[vfi])[:,:3]); mx=vc.max(1); sat=(mx-vc.min(1))/np.maximum(mx,1e-4)
    lab=(hair_region(vco)&(sat<0.42)).astype(float)
    ev=np.zeros(len(me.edges)*2,dtype=np.int64); me.edges.foreach_get('vertices',ev); ev=ev.reshape(-1,2)
    deg=np.bincount(ev.ravel(),minlength=nv).astype(float)
    def nbmean(a):
        acc=np.zeros_like(a); np.add.at(acc,ev[:,0],a[ev[:,1]]); np.add.at(acc,ev[:,1],a[ev[:,0]])
        return acc/np.maximum(deg,1)[:,None] if a.ndim==2 else acc/np.maximum(deg,1)
    for _ in range(4): lab=0.5*lab+0.5*nbmean(lab)
    lab=lab*hair_region(vco)
    VLAB=np.clip((lab-0.35)/0.3,0,1); print("hair verts", int((VLAB>0.5).sum()), "of", nv)
    if HSM:
        it_,lam,mu=int(HSM.split(',')[0]),0.6,-0.63
        w=VLAB[:,None]
        for k in range(it_):
            for f_ in (lam,mu): vco=vco+f_*w*(nbmean(vco)-vco)
        me.vertices.foreach_set('co',vco.ravel()); me.update(); print("hair smoothed", it_)
# rasterise lo UV -> per-texel 3D position/normal
lt,vt,uv,co,nr=tri_arrays(lo)
P=np.zeros((TH,TW,3),np.float32); N=np.zeros((TH,TW,3),np.float32); MASK=np.zeros((TH,TW),bool); LB=np.zeros((TH,TW),np.float32)
VL=VLAB if VLAB is not None else np.zeros(len(lo.data.vertices))
U=uv[lt]*np.array([TW,TH])-0.5  # pixel centre coords
for t in range(len(lt)):
    p0,p1,p2=U[t]
    x0=int(np.floor(min(p0[0],p1[0],p2[0])))-1; x1=int(np.ceil(max(p0[0],p1[0],p2[0])))+1
    y0=int(np.floor(min(p0[1],p1[1],p2[1])))-1; y1=int(np.ceil(max(p0[1],p1[1],p2[1])))+1
    x0=max(x0,0); y0=max(y0,0); x1=min(x1,TW-1); y1=min(y1,TH-1)
    if x1<x0 or y1<y0: continue
    xs,ys=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
    d=(p1[1]-p2[1])*(p0[0]-p2[0])+(p2[0]-p1[0])*(p0[1]-p2[1])
    if abs(d)<1e-12: continue
    l0=((p1[1]-p2[1])*(xs-p2[0])+(p2[0]-p1[0])*(ys-p2[1]))/d
    l1=((p2[1]-p0[1])*(xs-p2[0])+(p0[0]-p2[0])*(ys-p2[1]))/d
    l2=1-l0-l1
    e=-0.6/ max(1.0, np.sqrt(abs(d)))  # slight dilation in barycentric space
    ins=(l0>=e)&(l1>=e)&(l2>=e)
    if not ins.any(): continue
    l0c,l1c,l2c=np.clip(l0[ins],0,1),np.clip(l1[ins],0,1),np.clip(l2[ins],0,1); sm=l0c+l1c+l2c
    l0c/=sm;l1c/=sm;l2c/=sm
    v=vt[t]
    pts=co[v[0]]*l0c[:,None]+co[v[1]]*l1c[:,None]+co[v[2]]*l2c[:,None]
    nn=nr[v[0]]*l0c[:,None]+nr[v[1]]*l1c[:,None]+nr[v[2]]*l2c[:,None]
    yy,xx=ys[ins],xs[ins]
    new=~MASK[yy,xx]
    P[yy[new],xx[new]]=pts[new]; N[yy[new],xx[new]]=nn[new]; MASK[yy[new],xx[new]]=True
    LB[yy[new],xx[new]]=(VL[v[0]]*l0c+VL[v[1]]*l1c+VL[v[2]]*l2c)[new]
A=U[:,1]-U[:,0]; B_=U[:,2]-U[:,0]; print("uvarea px", np.abs(A[:,0]*B_[:,1]-A[:,1]*B_[:,0]).sum()/2)
print("raster", MASK.sum(), time.time()-T0)

idx=np.argwhere(MASK)
pts=P[MASK]; nrm=N[MASK]; tlab=LB[MASK]
if DECIMATE:
    hlt,hvt,huv,hco,hnr=tri_arrays(hi)
    bvh=BVHTree.FromPolygons([tuple(x) for x in hco], [tuple(x) for x in hvt], all_triangles=True, epsilon=0.0)
    fi=np.zeros(len(pts),np.int64); loc=np.zeros((len(pts),3))
    EPS=float(os.environ.get('CAGE','0.015')); nray=0
    nn_=nrm/np.maximum(np.linalg.norm(nrm,axis=1),1e-9)[:,None]
    for k in range(len(pts)):
        p=mathutils.Vector(pts[k]); n=mathutils.Vector(nn_[k])
        r=bvh.ray_cast(p+n*EPS, -n, 2*EPS)
        if r[0] is not None and r[1].dot(n)>0.2:
            loc[k]=r[0]; fi[k]=r[2]; nray+=1; continue
        r=bvh.find_nearest(p)
        loc[k]=r[0]; fi[k]=r[2]
    print("ray hits", nray, len(pts))
    print("bvh", time.time()-T0)
    a_,b_,c_=hco[hvt[fi,0]],hco[hvt[fi,1]],hco[hvt[fi,2]]
    v0=b_-a_; v1=c_-a_; v2=loc-a_
    d00=(v0*v0).sum(1); d01=(v0*v1).sum(1); d11=(v1*v1).sum(1); d20=(v2*v0).sum(1); d21=(v2*v1).sum(1)
    den=d00*d11-d01*d01; den[den==0]=1e-12
    bv=(d11*d20-d01*d21)/den; bw=(d00*d21-d01*d20)/den; bu=1-bv-bw
    huvs=huv[hlt[fi,0]]*bu[:,None]+huv[hlt[fi,1]]*bv[:,None]+huv[hlt[fi,2]]*bw[:,None]
    col=sample(HC,huvs); orm=sample(HM,huvs) if HM is not None else None
else:
    col=HC[MASK].copy(); orm=HM[MASK].copy() if HM is not None else None
# colour fixes (pixels are linear floats in Blender; convert for HSV-ish tests)
rgb=np.clip(col[:,:3],0,1)
srgb=np.where(rgb<=0.0031308, rgb*12.92, 1.055*np.power(rgb,1/2.4)-0.055)
if HCU:
    cp_,K,tile_h,gain=HCU.split(','); K=int(K); tile_h=float(tile_h); gain=float(gain)
    S=np.load(cp_)  # sRGB float, rows top-down, tileable
    hv=vco[VLAB>0.5]; hv=hv[hv[:,2]>1.35]; cx_,cy_=hv[:,0].mean(),hv[:,1].mean()
    ang=np.arctan2(pts[:,0]-cx_, pts[:,1]-cy_)
    uu=((ang/(2*np.pi)+0.5)*K)%1.0; vv=(-pts[:,2]/tile_h)%1.0
    sh_,sw_=S.shape[:2]; xf=uu*sw_; yf=vv*sh_; x0=np.floor(xf).astype(int); y0=np.floor(yf).astype(int); fx=(xf-x0)[:,None]; fy=(yf-y0)[:,None]
    gg=lambda a,b: S[b%sh_, a%sw_]
    sc_=gg(x0,y0)*(1-fx)*(1-fy)+gg(x0+1,y0)*fx*(1-fy)+gg(x0,y0+1)*(1-fx)*fy+gg(x0+1,y0+1)*fx*fy
    mx0=srgb.max(1); sat0=(mx0-srgb.min(1))/np.maximum(mx0,1e-4)
    wgt=np.clip((tlab-0.3)/0.4,0,1)*np.clip((0.5-sat0)/0.1,0,1)*(armdist(pts)>0.06)
    srgb=srgb*(1-wgt[:,None])+np.clip(sc_[:,:3]*gain,0,1)*wgt[:,None]
    if orm is not None: orm[:,1]=orm[:,1]*(1-wgt)+0.5*wgt; orm[:,2]=orm[:,2]*(1-wgt)
    print("curl texels", int((wgt>0.5).sum()), "axis", cx_, cy_)
if AFX:
    ad=armdist(pts); mxa=srgb.max(1); sata=(mxa-srgb.min(1))/np.maximum(mxa,1e-4)
    arm=(ad<0.085)&(np.abs(pts[:,0])>0.165)
    skin=np.median(srgb[arm&(sata>0.42)&(mxa>0.25)],axis=0)
    bad=arm&(((sata<0.42)&(mxa<0.45))|(mxa<0.75*skin.max()))
    bw=np.clip((0.085-ad)/0.01,0,1)
    srgb[bad]=srgb[bad]*(1-bw[bad,None])+skin*bw[bad,None]; print("armfix texels", int(bad.sum()), "skin", skin)
HAIR=os.environ.get('HAIRFIX')
for HAIRX in (HAIR.split(';') if HAIR else []):
    zmin,ybehind,xside=[float(v) for v in HAIRX.split(',')]
    mxc=srgb.max(1); mnc=srgb.min(1); sat=(mxc-mnc)/np.maximum(mxc,1e-4)
    region=(pts[:,2]>zmin)&((pts[:,1]>ybehind)|((np.abs(pts[:,0])>xside)&(pts[:,2]>1.38)))
    fac=region*(sat<0.35)*np.clip((mxc-0.10)/0.25,0,1)*float(os.environ.get('HAIRSTR','0.8'))
    dark=np.array([0.07,0.06,0.058])
    srgb=srgb*(1-fac[:,None])+dark*fac[:,None]
    print("hairfix texels", int((fac>0.05).sum()))
def toS(x): x=np.clip(x,0,1); return np.where(x<=0.0031308, x*12.92, 1.055*np.power(x,1/2.4)-0.055)
nl=nrm/np.maximum(np.linalg.norm(nrm,axis=1),1e-6)[:,None]
PROJ=os.environ.get('PROJ')
if PROJ:
    pp=PROJ.split(','); ip=pp[0]; zmin,zmax,xh,st=[float(v) for v in pp[1:5]]; ds,ddx,ddz=([float(v) for v in pp[5:8]] if len(pp)>=8 else (1.0,0.0,0.0))
    pim=bpy.data.images.load(ip); PI=img_np(pim); ph,pw=PI.shape[:2]
    lum=PI[...,:3].mean(2); fg=lum<0.93  # rows are bottom-up in Blender
    ys=np.where(fg.any(1))[0]; xs=np.where(fg.any(0))[0]
    y0,y1=ys.min(),ys.max(); x0,x1=xs.min(),xs.max(); sc=(y1-y0)/H; cxp=(x0+x1)/2
    u=(cxp+ddx+pts[:,0]*sc*ds+0.5)/pw; v=(y0+ddz+pts[:,2]*sc*ds+0.5)/ph
    face=np.clip((-nl[:,1]-0.45)/0.25,0,1)
    reg=np.clip((pts[:,2]-zmin)/0.02,0,1)*np.clip((zmax-pts[:,2])/0.02,0,1)*np.clip((xh-np.abs(pts[:,0]))/0.015,0,1)
    fac=face*reg*st
    pc=toS(sample(PI,np.stack([u,v],1))[:,:3])
    srgb=srgb*(1-fac[:,None])+pc*fac[:,None]; print("proj texels", int((fac>0).sum()), "img bbox", x0,x1,y0,y1)
HS=os.environ.get('HAIRSKIN')
if HS:
    xa,xb,za,zb,yb=[float(v) for v in HS.split(',')]
    mxc=srgb.max(1); mnc=srgb.min(1); sat=(mxc-mnc)/np.maximum(mxc,1e-4)
    reg=np.maximum(np.clip((np.abs(pts[:,0])-xa)/0.01,0,1), np.clip((pts[:,1]-yb)/0.01,0,1))*(np.abs(pts[:,0])<xb)*(pts[:,2]>za)*(pts[:,2]<zb)
    fac=reg*np.clip((sat-0.2)/0.15,0,1)*np.clip((mxc-0.15)/0.1,0,1)
    srgb=srgb*(1-fac[:,None])+np.array([0.07,0.06,0.058])*fac[:,None]; print("hairskin texels", int((fac>0.05).sum()))
PATCH=os.environ.get('PATCH')
for pt in (PATCH.split(';') if PATCH else []):
    x0,x1,z0,z1,ny,r,g,b=[float(v) for v in pt.split(',')]
    dx=np.minimum(pts[:,0]-x0, x1-pts[:,0]); dz=np.minimum(pts[:,2]-z0, z1-pts[:,2])
    fac=np.clip(np.minimum(dx,dz)/0.015,0,1)*np.clip((nl[:,1]*ny-0.3)/0.2,0,1)
    srgb=srgb*(1-fac[:,None])+np.array([r,g,b])*fac[:,None]; print("patch texels", int((fac>0).sum()))
lg=os.environ.get('LOGO')
if lg:
    lp,cx,cz,w=lg.split(','); cx,cz,w=float(cx),float(cz),float(w)
    li=bpy.data.images.load(lp); L=img_np(li)  # linear? image loaded as sRGB -> pixels are sRGB-encoded floats in Blender for byte images
    lh,lw=L.shape[:2]; hh=w*lh/lw
    u=(pts[:,0]-cx)/w+0.5; v=(pts[:,2]-cz)/hh+0.5
    front=(-nrm[:,1])/np.maximum(np.linalg.norm(nrm,axis=1),1e-6)
    sel=(u>=0)&(u<=1)&(v>=0)&(v<=1)&(front>0.25)&(pts[:,1]<0.0)
    lc=sample(L, np.stack([u,v],1))
    al=lc[:,3]*sel*np.clip((front-0.25)/0.2,0,1)
    srgb=srgb*(1-al[:,None])+lc[:,:3]*al[:,None]
    print("logo texels", int(sel.sum()))
BL=os.environ.get('BLACKS')
if BL:
    k=float(BL); mxc=srgb.max(1); mnc=srgb.min(1); sat=(mxc-mnc)/np.maximum(mxc,1e-4)
    w=(sat<0.3)*np.clip((0.32-mxc)/0.12,0,1)
    srgb=srgb*(1-w[:,None]*(1-k))
outc=np.zeros((TH,TW,4),np.float32); outc[...,3]=1
outc[MASK,:3]=srgb
outo=np.zeros((TH,TW,4),np.float32); outo[...,3]=1; outo[...,0]=1; outo[...,1]=bsdf.inputs['Roughness'].default_value; outo[...,2]=0.0; print('default rough/metal', outo[0,0,1], outo[0,0,2])
if orm is not None: outo[MASK,:3]=orm[:,:3]; outo[MASK,0]=1
# dilate into empty texels
filled=MASK.copy()
for it in range(12):
    if filled.all(): break
    acc=np.zeros_like(outc); cnt=np.zeros((TH,TW)); acco=np.zeros_like(outo)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1),(1,1),(-1,-1),(1,-1),(-1,1)):
        sh=np.roll(np.roll(filled,dy,0),dx,1); c=np.roll(np.roll(outc,dy,0),dx,1); o=np.roll(np.roll(outo,dy,0),dx,1)
        m=sh&~filled; acc[m]+=c[m]; acco[m]+=o[m]; cnt[m]+=1
    m=cnt>0; outc[m]=acc[m]/cnt[m][:,None]; outo[m]=acco[m]/cnt[m][:,None]; filled|=m
def save(arr, path, nm, cs):
    im=bpy.data.images.new(nm, TW, TH, alpha=False); im.colorspace_settings.name=cs
    im.pixels.foreach_set(arr.ravel()); im.filepath_raw=path; im.file_format='PNG'; im.save(); return im
# srgb values into an sRGB image: Blender stores float buffer linear for generated images -> write linearised values
lin=np.where(outc[...,:3]<=0.04045, outc[...,:3]/12.92, np.power((outc[...,:3]+0.055)/1.055,2.4))
outc_lin=outc.copy(); outc_lin[...,:3]=lin
ic=save(outc_lin, out.replace('.glb','_color.png'), NAME+"_color",'sRGB')
io=save(outo, out.replace('.glb','_orm.png'), NAME+"_orm",'Non-Color')
ic=bpy.data.images.load(out.replace('.glb','_color.png')); io=bpy.data.images.load(out.replace('.glb','_orm.png')); io.colorspace_settings.name='Non-Color'
mat=bpy.data.materials.new(NAME); mat.use_nodes=True; lo.data.materials.clear(); lo.data.materials.append(mat)
lnt=mat.node_tree; lb=lnt.nodes['Principled BSDF']
tc=lnt.nodes.new('ShaderNodeTexImage'); tc.image=ic; to=lnt.nodes.new('ShaderNodeTexImage'); to.image=io
lnt.links.new(tc.outputs['Color'], lb.inputs['Base Color'])
sep=lnt.nodes.new('ShaderNodeSeparateColor'); lnt.links.new(to.outputs['Color'], sep.inputs[0])
lnt.links.new(sep.outputs['Green'], lb.inputs['Roughness']); lnt.links.new(sep.outputs['Blue'], lb.inputs['Metallic'])
if lo is not hi: bpy.data.objects.remove(hi)
lo.name=NAME
for o in bpy.context.scene.objects: o.select_set(True)
print("TRIS", sum(len(p.vertices)-2 for p in lo.data.polygons), "scale", s, "time", time.time()-T0)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=92, export_yup=True, export_apply=True)
