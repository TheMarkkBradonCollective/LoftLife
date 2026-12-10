# blender -b -P prep.py -- in.glb height target_tris out.npz
import bpy, sys, bmesh, numpy as np, math
a=sys.argv[sys.argv.index("--")+1:]; src,H,target,out=a[0],float(a[1]),int(a[2]),a[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ms=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in ms:
    mw=o.matrix_world.copy(); o.parent=None; o.matrix_world=mw
for o in bpy.context.scene.objects: o.select_set(o in ms)
bpy.context.view_layer.objects.active=ms[0]
if len(ms)>1: bpy.ops.object.join()
ob=bpy.context.view_layer.objects.active
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
me=ob.data
bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6)
# drop tiny floating components
bm.verts.ensure_lookup_table()
import collections
seen=set(); comps=[]
for v in bm.verts:
    if v.index in seen: continue
    st=[v]; c=[]; seen.add(v.index)
    while st:
        x=st.pop(); c.append(x)
        for e in x.link_edges:
            o=e.other_vert(x)
            if o.index not in seen: seen.add(o.index); st.append(o)
    comps.append(c)
comps.sort(key=len,reverse=True); print("comps",[len(c) for c in comps[:8]])
kill=[v for c in comps[1:] if len(c)<0.002*len(comps[0]) for v in c]
bmesh.ops.delete(bm,geom=kill,context='VERTS'); bm.to_mesh(me); bm.free()
co=np.zeros(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
mn,mx=co.min(0),co.max(0); s=H/(mx[2]-mn[2])
feet=co[co[:,2]<mn[2]+0.05*(mx[2]-mn[2])]
cy=(feet[:,1].min()+feet[:,1].max())/2; cx=(mn[0]+mx[0])/2
ob.location=(-cx*s,-cy*s,-mn[2]*s); ob.scale=(s,s,s)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
ntri=sum(len(p.vertices)-2 for p in me.polygons); print("tris",ntri)
if ntri>target:
    m=ob.modifiers.new("d",'DECIMATE'); m.ratio=target/ntri; m.use_collapse_triangulate=True
    bpy.ops.object.modifier_apply(modifier="d")
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.object.mode_set(mode='OBJECT')
for p in me.polygons: p.use_smooth=True
nv=len(me.vertices); co=np.zeros(nv*3); me.vertices.foreach_get('co',co)
f=np.zeros(len(me.polygons)*3,dtype=np.int64); me.polygons.foreach_get('vertices',f)
# normals
nrm=np.zeros(nv*3); me.vertices.foreach_get('normal',nrm)
np.savez(out,co=co.reshape(-1,3),f=f.reshape(-1,3),n=nrm.reshape(-1,3))
print("saved",nv,len(me.polygons))
