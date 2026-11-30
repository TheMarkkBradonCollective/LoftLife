# blender -b -P render_views.py -- in.glb outprefix [res]
import bpy, sys, math, mathutils
argv = sys.argv[sys.argv.index("--")+1:]
src, outp = argv[0], argv[1]
res = int(argv[2]) if len(argv)>2 else 900
rotz = float(argv[3]) if len(argv)>3 else 0.0
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
for o in bpy.context.scene.objects:
    if o.parent is None: o.rotation_mode='XYZ'; o.rotation_euler.z+=math.radians(rotz)
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
mn=mathutils.Vector((1e9,)*3); mx=-mn
for o in meshes:
    for c in o.bound_box:
        w=o.matrix_world@mathutils.Vector(c); mn=mathutils.Vector(map(min,mn,w)); mx=mathutils.Vector(map(max,mx,w))
ctr=(mn+mx)/2; h=mx.z-mn.z
sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.device='CPU'
sc.cycles.use_denoising=True
sc.render.resolution_x=int(res*0.62); sc.render.resolution_y=res
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new("W"); sc.world=w; w.use_nodes=True
bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(1,1,1,1); bg.inputs[1].default_value=0.55
sc.render.film_transparent=True
# key light
L=bpy.data.lights.new("key",'SUN'); L.energy=3.0; lo=bpy.data.objects.new("key",L); sc.collection.objects.link(lo)
lo.rotation_euler=(math.radians(50),0,math.radians(30))
cam=bpy.data.cameras.new("c"); cam.type='ORTHO'; cam.ortho_scale=h*1.12
co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); sc.camera=co
for name,ang in [("front",0),("34",40),("side",90),("back",180)]:
    a=math.radians(ang); d=h*3
    co.location=(ctr.x+d*math.sin(a), ctr.y-d*math.cos(a), ctr.z)
    co.rotation_euler=(math.radians(90),0,a)
    lo.rotation_euler=(math.radians(50),0,a+math.radians(30))
    sc.render.filepath=f"{outp}_{name}.png"
    bpy.ops.render.render(write_still=True)
