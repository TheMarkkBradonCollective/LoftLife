# blender -b -P render_pose.py -- in.glb out.png clipname frac
import bpy, sys, math, mathutils
a=sys.argv[sys.argv.index("--")+1:]; src,outp,clip,frac=a[0],a[1],a[2],float(a[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc=bpy.context.scene
arm=[o for o in sc.objects if o.type=='ARMATURE'][0]
act=[x for x in bpy.data.actions if clip.lower() in x.name.lower()][0]
arm.animation_data_create(); arm.animation_data.action=act
f0,f1=act.frame_range; sc.frame_set(int(f0+(f1-f0)*frac))
bpy.context.view_layer.update()
sc.render.engine='CYCLES'; sc.cycles.samples=16; sc.cycles.device='CPU'
sc.render.resolution_x=900; sc.render.resolution_y=820
sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new("W"); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.9
sc.render.film_transparent=True
L=bpy.data.lights.new("k",'SUN'); L.energy=1.5; lo=bpy.data.objects.new("k",L); sc.collection.objects.link(lo); lo.rotation_euler=(math.radians(50),0,math.radians(30))
cam=bpy.data.cameras.new("c"); cam.type='ORTHO'; cam.ortho_scale=2.2
co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); sc.camera=co
co.location=(3.5*math.sin(math.radians(35)),-3.5*math.cos(math.radians(35)),0.95); co.rotation_euler=(math.radians(90),0,math.radians(35))
sc.render.filepath=outp; bpy.ops.render.render(write_still=True)
print("frames",f0,f1,[x.name for x in bpy.data.actions])
