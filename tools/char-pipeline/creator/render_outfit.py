# blender -b -P render_outfit.py -- body.glb out_prefix clip frac piece1.glb piece2.glb ...   (wearables rebound to the body skeleton by bone name, like the game)
import bpy, sys, math
a=sys.argv[sys.argv.index("--")+1:]; body,outp,clip,frac=a[0],a[1],a[2],float(a[3]); pieces=a[4:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=body)
sc=bpy.context.scene
arm=[o for o in sc.objects if o.type=='ARMATURE'][0]
for p in pieces:
    before=set(sc.objects); bpy.ops.import_scene.gltf(filepath=p); new=[o for o in sc.objects if o not in before]
    for o in new:
        if o.type=='MESH':
            for m in o.modifiers:
                if m.type=='ARMATURE': m.object=arm
            mw=o.matrix_world.copy(); o.parent=arm; o.matrix_world=mw
    for o in new:
        if o.type=='ARMATURE': bpy.data.objects.remove(o)
        elif o.type=='EMPTY': bpy.data.objects.remove(o)
if clip!='rest':
    act=[x for x in bpy.data.actions if x.name.lower().startswith(clip.lower())][0]
    arm.animation_data_create(); arm.animation_data.action=act; f0,f1=act.frame_range; sc.frame_set(int(f0+(f1-f0)*frac))
else:
    if arm.animation_data: arm.animation_data.action=None
    for pb in arm.pose.bones: pb.matrix_basis.identity()
# --- tint emulation (same rule as characterCreatorAvatar.ts): env TINT="skin=#hex,hair=#hex,top=#hex,bottom=#hex,shoes=#hex"
import os
T=dict(kv.split('=') for kv in os.environ.get('TINT','').split(',') if '=' in kv)
def lin(h):
    c=[int(h[i:i+2],16)/255 for i in (1,3,5)]; return [x/12.92 if x<=0.04045 else ((x+0.055)/1.055)**2.4 for x in c]
for m in bpy.data.materials:
    t=m.get('tint'); slot=None; gain=1.0
    if t is not None:
        slot=t.get('slot'); gain=float(t.get('gain',1))
    key='skin' if m.name.startswith('Skin') else ('hair' if (m.name.startswith('Hair') or slot=='hair') else slot)
    if not key or key not in T or not m.use_nodes: continue
    nt=m.node_tree; bsdf=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]
    def up(sock):
        for l in nt.links:
            if l.to_socket==sock:
                n=l.from_node
                if n.type=='TEX_IMAGE': return n
                for i in n.inputs:
                    r=up(i)
                    if r: return r
        return None
    img=up(bsdf.inputs['Base Color'])
    if img is None: continue
    mix=nt.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; mix.blend_type='MULTIPLY'; mix.inputs[0].default_value=1
    c=lin(T[key]); mix.inputs[7].default_value=(c[0]*gain,c[1]*gain,c[2]*gain,1)
    nt.links.new(img.outputs[0],mix.inputs[6]); nt.links.new(mix.outputs[2],bsdf.inputs['Base Color'])
bpy.context.view_layer.update()
sc.render.engine='CYCLES'; sc.cycles.samples=20; sc.cycles.device='CPU'; sc.cycles.use_denoising=True
sc.render.resolution_x=560; sc.render.resolution_y=1000; sc.view_settings.view_transform='Standard'
w=bpy.data.worlds.new("W"); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0.9
sc.render.film_transparent=True
L=bpy.data.lights.new("k",'SUN'); L.energy=1.6; L.angle=0.6; lo=bpy.data.objects.new("k",L); sc.collection.objects.link(lo)
cam=bpy.data.cameras.new("c"); cam.type='ORTHO'; cam.ortho_scale=2.0
co=bpy.data.objects.new("c",cam); sc.collection.objects.link(co); sc.camera=co
for name,ang in (('front',0),('34',35),('back',180)):
    an=math.radians(ang); co.location=(3.5*math.sin(an),-3.5*math.cos(an),0.92); co.rotation_euler=(math.radians(90),0,an)
    lo.rotation_euler=(math.radians(55),0,an+math.radians(25))
    sc.render.filepath=f"{outp}_{name}.png"; bpy.ops.render.render(write_still=True)
