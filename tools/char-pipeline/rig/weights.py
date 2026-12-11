# blender -b -P weights.py -- static.glb joints.json out.npz [voxel]
import bpy, sys, json, numpy as np, mathutils
a=sys.argv[sys.argv.index("--")+1:]
src, jp, outp = a[0], a[1], a[2]; vox=float(a[3]) if len(a)>3 else 0.01
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob=[o for o in bpy.context.scene.objects if o.type=='MESH'][0]
mw=ob.matrix_world.copy(); ob.parent=None; ob.matrix_world=mw
bpy.context.view_layer.objects.active=ob; ob.select_set(True)
bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
JJ=json.load(open(jp)); J=JJ['joints']; tips=JJ['tips']
def B(p): return mathutils.Vector((p[0],-p[2],p[1]))
parent={'pelvis':None,'spine_01':'pelvis','spine_02':'spine_01','spine_03':'spine_02','neck_01':'spine_03','head':'neck_01'}
child={'pelvis':'spine_01','spine_01':'spine_02','spine_02':'spine_03','spine_03':'neck_01','neck_01':'head'}
for s in 'lr':
    parent.update({f'clavicle_{s}':'spine_03',f'upperarm_{s}':f'clavicle_{s}',f'lowerarm_{s}':f'upperarm_{s}',f'hand_{s}':f'lowerarm_{s}',
                   f'thigh_{s}':'pelvis',f'calf_{s}':f'thigh_{s}',f'foot_{s}':f'calf_{s}',f'ball_{s}':f'foot_{s}'})
    child.update({f'clavicle_{s}':f'upperarm_{s}',f'upperarm_{s}':f'lowerarm_{s}',f'lowerarm_{s}':f'hand_{s}',f'thigh_{s}':f'calf_{s}',f'calf_{s}':f'foot_{s}',f'foot_{s}':f'ball_{s}'})
arm=bpy.data.armatures.new("A"); ao=bpy.data.objects.new("A",arm); bpy.context.scene.collection.objects.link(ao)
for o in bpy.context.scene.objects: o.select_set(False)
bpy.context.view_layer.objects.active=ao; ao.select_set(True); bpy.ops.object.mode_set(mode='EDIT')
eb={}
for n in parent:
    b=arm.edit_bones.new(n); h=B(J[n]['pos'])
    if n in child: t=B(J[child[n]]['pos'])
    elif n=='head': t=h+mathutils.Vector((0,0,0.16))
    elif n.startswith('hand'): t=B(tips[n[-1]])
    elif n.startswith('ball'): t=h+mathutils.Vector((0,-0.06,0))
    b.head=h; b.tail=t if (t-h).length>1e-3 else h+mathutils.Vector((0,0,0.05)); eb[n]=b
for n,p in parent.items():
    if p: eb[n].parent=eb[p]; eb[n].use_connect=False
bpy.ops.object.mode_set(mode='OBJECT')
px=ob.copy(); px.data=ob.data.copy(); bpy.context.scene.collection.objects.link(px)
m=px.modifiers.new("vr",'REMESH'); m.mode='VOXEL'; m.voxel_size=vox
for o in bpy.context.scene.objects: o.select_set(False)
bpy.context.view_layer.objects.active=px; px.select_set(True); bpy.ops.object.modifier_apply(modifier="vr")
import bmesh
bm=bmesh.new(); bm.from_mesh(px.data); bm.verts.ensure_lookup_table()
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
comps.sort(key=len, reverse=True); print("proxy comps", [len(c) for c in comps[:6]])
kill=[v for c in comps[1:] for v in c if len(c)<0.05*len(comps[0])]
bmesh.ops.delete(bm, geom=kill, context='VERTS'); bm.to_mesh(px.data); bm.free()
print("proxy verts", len(px.data.vertices))
px.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
nz=sum(1 for v in px.data.vertices if len(v.groups)==0); print("proxy unweighted verts", nz, "of", len(px.data.vertices))
for g in px.vertex_groups: ob.vertex_groups.new(name=g.name)
for o in bpy.context.scene.objects: o.select_set(False)
bpy.context.view_layer.objects.active=ob; ob.select_set(True)
dt=ob.modifiers.new("dt",'DATA_TRANSFER'); dt.object=px; dt.use_vert_data=True; dt.data_types_verts={'VGROUP_WEIGHTS'}
dt.vert_mapping='POLYINTERP_NEAREST'; dt.layers_vgroup_select_src='ALL'; dt.layers_vgroup_select_dst='NAME'
bpy.ops.object.modifier_apply(modifier="dt")
names=[g.name for g in ob.vertex_groups]
n=len(ob.data.vertices); W=np.zeros((n,len(names)),np.float32)
for v in ob.data.vertices:
    for g in v.groups: W[v.index,g.group]=g.weight
co=np.zeros(n*3); ob.data.vertices.foreach_get('co',co); co=co.reshape(-1,3)
co_g=np.stack([co[:,0],co[:,2],-co[:,1]],1)
print("real unweighted", int((W.sum(1)<1e-6).sum()), "of", n)
np.savez(outp, co=co_g, W=W, names=np.array(names))
