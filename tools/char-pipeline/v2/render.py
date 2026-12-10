# blender -b -P render.py -- in.glb outprefix res [views]   white bg, soft light
import bpy, sys, math, mathutils
a=sys.argv[sys.argv.index("--")+1:]; src,outp=a[0],a[1]; res=int(a[2]) if len(a)>2 else 900
views=a[3].split(',') if len(a)>3 else ['front','back']
ANG={'front':0,'34':35,'side':90,'back':180,'side_r':-90}
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene
ms=[o for o in sc.objects if o.type=='MESH']
bpy.context.view_layer.update()
mn=mathutils.Vector((1e9,)*3); mx=-mn
for o in ms:
    dg=bpy.context.evaluated_depsgraph_get(); e=o.evaluated_get(dg); me=e.to_mesh()
    for v in me.vertices:
        w=e.matrix_world@v.co; mn=mathutils.Vector(map(min,mn,w)); mx=mathutils.Vector(map(max,mx,w))
ctr=(mn+mx)/2; h=mx.z-mn.z
sc.render.engine='CYCLES'; sc.cycles.samples=32; sc.cycles.device='CPU'; sc.cycles.use_denoising=True
sc.render.resolution_x=int(res*0.55); sc.render.resolution_y=res
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new("W"); sc.world=w; w.use_nodes=True
bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=0.9
sc.render.film_transparent=True
L=bpy.data.lights.new("key",'SUN'); L.energy=1.6; L.angle=0.6; lo=bpy.data.objects.new("key",L); sc.collection.objects.link(lo)
cam=bpy.data.cameras.new("c"); cam.type='ORTHO'; cam.ortho_scale=h*1.08
co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); sc.camera=co
for name in views:
    an=math.radians(ANG[name]); d=h*3
    co.location=(ctr.x+d*math.sin(an), ctr.y-d*math.cos(an), ctr.z)
    co.rotation_euler=(math.radians(90),0,an)
    lo.rotation_euler=(math.radians(55),0,an+math.radians(25))
    sc.render.filepath=f"{outp}_{name}.png"; bpy.ops.render.render(write_still=True)
