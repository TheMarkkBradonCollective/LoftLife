"""Build the LoftLife creator starter wardrobe (free pieces) fitted to the creator base body.

  python3 build_creator_body.py          # -> out_body/ll_creator_body.glb (cartoon body, same rig)
  python3 build_creator.py [ids...]      # -> public/models/loftlife-creator/ll_<id>.glb + manifest.json

Every piece is skinned to the same 53-bone CharacterCreator rig and carries the same shape-key
names as the body (gender / weight / muscle / breast / face ...), so one file fits every base
body and every slider position.  `tint` pieces are recoloured in game (creator colour pickers).
"""
import json,sys,os,time
os.environ.setdefault('LL_BODY','cartoon')
os.environ.setdefault('LL_BODY_PATH','out_body/ll_creator_body.glb')
from creator_hair import *
HERE=os.path.dirname(os.path.abspath(__file__))
OUT=os.environ.get('LL_OUT',os.path.join(HERE,'..','..','public','models','loftlife-creator')+os.sep)
os.makedirs(OUT,exist_ok=True)
DARK='tex/logo_lockup_dark.png'; LIGHT='tex/logo_lockup_light.png'
PINK,LAV,BLUE,INK='#F26AA8','#A98BD8','#69C4F4','#2D2D2D'
# id, slot, label, tint(default colour or None), builder
ITEMS=[
 # ---- hair (all hair is tinted by the hair colour picker)
 ('hair_buzz','hair','Buzz Cut','hair',lambda:buzz('hair_buzz')),
 ('hair_coils_fade','hair','Curly Top + Fade','hair',lambda:coil_hair('hair_coils_fade')),
 ('hair_afro','hair','Big Afro','hair',lambda:curly_long_hair('hair_afro',guide='src/hair_afro01.glb',voxel=0.03,r=0.024,ymin=1.3,seed=5)),
 ('hair_long_curls','hair','Long Curls','hair',lambda:curly_long_hair('hair_long_curls')),
 ('hair_high_puff','hair','High Puff','hair',lambda:puff('hair_high_puff')),
 ('hair_short_crop','hair','Short Crop','hair',lambda:solid_hair('hair_short_crop','src/hair_short02.glb',voxel=0.005,close=1,blur=0.9)),
 ('hair_textured_top','hair','Textured Top','hair',lambda:solid_hair('hair_textured_top','src/hair_short04.glb',voxel=0.005,close=1,blur=0.9)),
 ('hair_bob','hair','Bob','hair',lambda:solid_hair('hair_bob','src/hair_bob01.glb')),
 ('hair_side_bob','hair','Side-Swept Bob','hair',lambda:solid_hair('hair_side_bob','src/hair_bob02.glb')),
 ('hair_ponytail','hair','Ponytail','hair',lambda:solid_hair('hair_ponytail','src/hair_ponytail01.glb')),
 ('hair_long_straight','hair','Long Straight','hair',lambda:solid_hair('hair_long_straight','src/hair_long01.glb')),
 ('hair_braid','hair','Side Braid','hair',lambda:solid_hair('hair_braid','src/hair_braid01.glb')),
 ('facial_goatee','facial_hair','Goatee','hair',lambda:goatee('facial_goatee')),
 ('facial_stubble','facial_hair','Stubble','hair',lambda:stubble('facial_stubble')),
 # ---- tops
 ('top_basic_tank','top','Basic Tank','#f2f2f4',lambda:tank('top_basic_tank','#f2f2f4',crop=0.97)),
 ('top_tee','top','Plain Tee','#f7f7f9',lambda:tee('top_tee','#f7f7f9')),
 ('top_tee_logo_white','top','White LoftLife Tee',None,lambda:tee('top_tee_logo_white','#f7f7f9',logo=DARK)),
 ('top_tee_logo_black','top','Black LoftLife Tee',None,lambda:tee('top_tee_logo_black','#232326',logo=LIGHT)),
 ('top_hoodie','top','Hoodie','#202024',lambda:hoodie('top_hoodie','#202024')),
 ('top_crop_hoodie','top','Cropped Hoodie','#b3b5ba',lambda:hoodie('top_crop_hoodie','#b3b5ba',crop=1.02,pocket=False)),
 ('top_crop_tank','top','Crop Tank','#232326',lambda:tank('top_crop_tank','#232326',crop=1.05)),
 ('top_crop_tee_logo','top','LoftLife Crop Tee',None,lambda:tee('top_crop_tee_logo','#232326',logo=LIGHT,crop=1.04,sleeve=0.34,logo_y=1.205,logo_size=(0.14,0.036))),
 ('top_sports','top','Sports Crop Top',PINK,lambda:sports_top('top_sports',PINK)),
 ('top_tube','top','Tube Top','#1f1f23',lambda:tube_top('top_tube','#1f1f23')),
 ('top_varsity_lavender','top','Lavender Varsity Jacket',None,lambda:jacket('top_varsity_lavender',LAV,'#f4f1ea','#7d63b8',logo='tex/logo_mark.png')),
 ('top_puffer','top','Puffer Jacket','#1d1d21',lambda:jacket('top_puffer','#1d1d21','#1d1d21','#121214',puffer=True)),
 # ---- bottoms
 ('bottom_basic_shorts','bottom','Basic Shorts','#2b2b30',lambda:shorts('bottom_basic_shorts','#2b2b30',hem_u=0.40)),
 ('bottom_cargo','bottom','Cargo Pants','#2a2a2e',lambda:pants('bottom_cargo','#2a2a2e')),
 ('bottom_jeans_ripped','bottom','Light Ripped Jeans',None,lambda:pants('bottom_jeans_ripped','#8fb4dc',baggy=0.072,pockets=False,rip=True)),
 ('bottom_denim_shorts','bottom','Denim Shorts','#26262b',lambda:shorts('bottom_denim_shorts','#26262b',hem_u=0.62)),
 ('bottom_sweats','bottom','Sweatpants','#a9abb0',lambda:pants('bottom_sweats','#a9abb0',baggy=0.078,pockets=False,cuffed=True)),
 ('bottom_leggings','bottom','Leggings','#1c1c20',lambda:pants('bottom_leggings','#1c1c20',baggy=0,leggings=True,pockets=False,top=0.97,hem_u=1.86)),
 ('bottom_skirt_pleated','bottom','Pleated Mini Skirt','#1f1f23',lambda:pleated_skirt('bottom_skirt_pleated','#1f1f23')),
 ('bottom_plaid','bottom','Plaid Pants',None,lambda:pants('bottom_plaid','#ffffff',baggy=0.078,pockets=False,vcolor=plaid)),
 # ---- shoes
 ('shoes_sneaker_pink','shoes','Pink/White Sneakers',None,lambda:sneaker('shoes_sneaker_pink','#ffffff',PINK,'#ffffff')),
 ('shoes_sneaker_white','shoes','All-White Sneakers',None,lambda:sneaker('shoes_sneaker_white','#f8f8fa','#efeff2','#ffffff')),
 ('shoes_sneaker_black','shoes','All-Black Sneakers',None,lambda:sneaker('shoes_sneaker_black','#202024','#18181b','#1b1b1e',lace='#2a2a2e')),
 ('shoes_sneaker_lavender','shoes','Lavender Sneakers',None,lambda:sneaker('shoes_sneaker_lavender','#ffffff',LAV,'#ffffff')),
 ('shoes_hightop_blue','shoes','Blue High-Tops',None,lambda:sneaker('shoes_hightop_blue','#ffffff',BLUE,'#ffffff',high=True)),
 ('shoes_boots_combat','shoes','Combat Boots',None,lambda:sneaker('shoes_boots_combat','#1d1d21','#1d1d21','#141416',lace='#2a2a2e',boot=True)),
 ('shoes_boots_tan','shoes','Tan Work Boots',None,lambda:sneaker('shoes_boots_tan','#c58a45','#8a5a2b','#5a3a1e',lace='#3a2a1a',boot=True)),
 # ---- extras (optional, any number)
 ('acc_sunglasses','accessory','Sunglasses',None,lambda:sunglasses('acc_sunglasses')),
 ('acc_beanie','accessory','Beanie','#1c1c20',lambda:beanie('acc_beanie')),
 ('acc_snapback','accessory','LoftLife Snapback',None,lambda:snapback('acc_snapback',logo=True)),
 ('jewel_hoops','jewelry','Silver Hoops',None,lambda:hoops('jewel_hoops')),
 ('jewel_studs','jewelry','Stud Earrings',None,lambda:studs('jewel_studs')),
 ('jewel_chain','jewelry','Silver Chain',None,lambda:chain('jewel_chain')),
 ('jewel_watch','jewelry','Silver Watch',None,lambda:watch('jewel_watch')),
]
TINT_SUFFIX=('','_rib','_band','_cuff','_upper','_body','_shell')
def tag_tint(path,id,slot,tint):
    """Mark the recolourable materials (extras.tint -> three.js material.userData.tint)."""
    if not tint: return []
    b=open(path,'rb').read(); import struct
    l=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+l]); rest=b[20+l:]
    names=[]
    for m in j['materials']:
        n=m['name']
        if (slot!='hair' and any(n==f'LL_{id}{s}' for s in TINT_SUFFIX)) or (slot in('hair','facial_hair') and n.startswith('Hair_')):
            m.setdefault('extras',{})['tint']={'slot':'hair' if slot in ('hair','facial_hair') else slot,'gain':1.0}; names.append(n)
    js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+len(rest))+struct.pack('<II',len(js),0x4E4F534A)+js+rest
    open(path,'wb').write(out); return names
only=set(sys.argv[1:])
man=[]
for id,slot,label,tint,fn in ITEMS:
    if only and id not in only: continue
    t=time.time(); parts=fn()
    path=OUT+f'll_{id}.glb'
    r=write(path,f'LL_{id}',parts,meta={'loftlife':{'id':id,'slot':slot,'label':label,'creator':True}})
    tinted=tag_tint(path,id,slot,tint); r['bytes']=os.path.getsize(path)
    r.update(id=id,slot=slot,label=label,tint=('hair' if tint=='hair' else tint),tintMaterials=tinted); man.append(r)
    print(f"{id:26s} {r['tris']:6d} tris {r['bytes']/1024:7.0f} KB tint={len(tinted)} {time.time()-t:.1f}s",flush=True)
REPORT=os.path.join(HERE,'out_body','wardrobe-report.json')
if only and os.path.exists(REPORT):   # partial rebuild: merge into the full report, keep ITEMS order
    old={r['id']:r for r in json.load(open(REPORT))}; old.update({r['id']:r for r in man})
    man=[old[i[0]] for i in ITEMS if i[0] in old]
json.dump(man,open(REPORT,'w'),indent=1)
