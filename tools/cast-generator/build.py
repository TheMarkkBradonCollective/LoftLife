import json,sys,os,time
# Cast wearables are fitted to the cartoon cast body (build_body.py) unless LL_BODY=standard.
os.environ.setdefault('LL_BODY','cartoon')
from wardrobe import *
OUT=os.environ.get('LL_OUT',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','models','loftlife-cast')+os.sep)
os.makedirs(OUT,exist_ok=True)
DARK='tex/logo_lockup_dark.png'; LIGHT='tex/logo_lockup_light.png'
PINK,LAV,BLUE,INK='#F26AA8','#A98BD8','#69C4F4','#2D2D2D'
ITEMS=[
 # id, slot, owner, label, builder
 ('tee_white_logo','top','dre','White LoftLife Tee',lambda:tee('tee_white_logo','#f7f7f9',logo=DARK)),
 ('tee_black_logo','top','dre','Black LoftLife Tee',lambda:tee('tee_black_logo','#232326',logo=LIGHT)),
 ('hoodie_black','top','dre','Black Hoodie',lambda:hoodie('hoodie_black','#202024')),
 ('hoodie_grey','top','dre','Grey Hoodie',lambda:hoodie('hoodie_grey','#a7a9ae')),
 ('tank_black','top','dre','Black Tank',lambda:tank('tank_black','#202024',crop=0.86,strap_in=0.05,strap_out=0.13)),
 ('varsity_lavender','top','dre','Lavender Varsity Jacket',lambda:jacket('varsity_lavender',LAV,'#f4f1ea','#7d63b8',logo='tex/logo_mark.png')),
 ('puffer_black','top','dre','Black Puffer Jacket',lambda:jacket('puffer_black','#1d1d21','#1d1d21','#121214',puffer=True)),
 ('cargo_black','bottom','dre','Black Cargo Pants',lambda:pants('cargo_black','#2a2a2e')),
 ('cargo_lavender','bottom','dre','Lavender Cargo Pants',lambda:pants('cargo_lavender','#b9a0e3')),
 ('jeans_ripped_lightblue','bottom','both','Light Blue Ripped Jeans',lambda:pants('jeans_ripped_lightblue','#8fb4dc',baggy=0.072,pockets=False,rip=True)),
 ('shorts_black_denim','bottom','both','Black Denim Shorts',lambda:shorts('shorts_black_denim','#26262b',hem_u=0.62)),
 ('sweats_grey','bottom','dre','Grey Sweatpants',lambda:pants('sweats_grey','#a9abb0',baggy=0.078,pockets=False,cuffed=True)),
 ('plaid_pants','bottom','dre','Plaid Pants',lambda:pants('plaid_pants','#ffffff',baggy=0.078,pockets=False,vcolor=plaid)),
 ('sneaker_pink','shoes','both','Pink/White Sneakers',lambda:sneaker('sneaker_pink','#ffffff',PINK,'#ffffff')),
 ('sneaker_bwp','shoes','dre','Black/White/Pink Sneakers',lambda:sneaker('sneaker_bwp','#ffffff','#1e1e22','#ffffff',lace=PINK)),
 ('sneaker_white','shoes','both','All-White Sneakers',lambda:sneaker('sneaker_white','#f8f8fa','#efeff2','#ffffff')),
 ('sneaker_black','shoes','dre','All-Black Sneakers',lambda:sneaker('sneaker_black','#202024','#18181b','#1b1b1e',lace='#2a2a2e')),
 ('hightop_blue','shoes','dre','Blue High-Tops',lambda:sneaker('hightop_blue','#ffffff',BLUE,'#ffffff',high=True)),
 ('boots_tan','shoes','dre','Tan Work Boots',lambda:sneaker('boots_tan','#c58a45','#8a5a2b','#5a3a1e',lace='#3a2a1a',boot=True)),
 ('chain_silver','jewelry','dre','Silver Cuban Chain',lambda:chain('chain_silver')),
 ('watch_silver','jewelry','both','Silver Watch',lambda:watch('watch_silver')),
 ('bracelet_silver','jewelry','both','Silver Chain Bracelet',lambda:bracelet('bracelet_silver','r')),
 ('studs_silver','jewelry','dre','Stud Earrings',lambda:studs('studs_silver')),
 ('sunglasses_black','accessory','both','Black Sunglasses',lambda:sunglasses('sunglasses_black')),
 ('snapback_black','accessory','dre','Black LoftLife Snapback',lambda:snapback('snapback_black',logo=True)),
 ('beanie_black','accessory','dre','Black Beanie',lambda:beanie('beanie_black')),
 ('hair_dre_coils','hair','dre','Dre Curly Top + Fade',lambda:coil_hair('dre_coils')),
 ('facialhair_dre_goatee','facial_hair','dre','Dre Goatee',lambda:goatee('dre_goatee')),
 # Myah
 ('crop_tank_black','top','myah','Black Crop Tank',lambda:tank('crop_tank_black','#232326')),
 ('crop_tank_white','top','myah','White Crop Tank',lambda:tank('crop_tank_white','#f6f6f8')),
 ('crop_tee_black_logo','top','myah','Black LoftLife Crop Tee',lambda:tee('crop_tee_black_logo','#232326',logo=LIGHT,crop=1.04,sleeve=0.34,logo_y=1.205,logo_size=(0.14,0.036))),
 ('crop_hoodie_grey','top','myah','Grey Cropped Hoodie',lambda:hoodie('crop_hoodie_grey','#b3b5ba',crop=1.02,pocket=False)),
 ('tube_top_black','top','myah','Black Tube Top',lambda:tube_top('tube_top_black','#1f1f23')),
 ('sports_top_pink','top','myah','Pink Sports Crop Top',lambda:sports_top('sports_top_pink',PINK)),
 ('cargo_black_chain','bottom','myah','Black Cargo Pants (chain)',lambda:pants('cargo_black_chain','#2a2a2e',baggy=0.082,top=0.955)+waist_chain('cargo_black_chain_chain')),
 ('cargo_charcoal','bottom','myah','Charcoal Cargo Pants',lambda:pants('cargo_charcoal','#45464c',baggy=0.082,top=0.955)),
 ('cargo_camo','bottom','myah','Camo Cargo Pants',lambda:pants('cargo_camo','#ffffff',baggy=0.082,top=0.955,vcolor=camo,pocket_color='#4b5233')),
 ('leggings_black','bottom','myah','Black Leggings',lambda:pants('leggings_black','#1c1c20',baggy=0,leggings=True,pockets=False,top=0.97,hem_u=1.86)),
 ('skirt_pleated_black','bottom','myah','Black Pleated Mini Skirt',lambda:pleated_skirt('skirt_pleated_black','#1f1f23')),
 ('sneaker_black_white','shoes','myah','Black/White Sneakers',lambda:sneaker('sneaker_black_white','#ffffff','#1e1e22','#ffffff')),
 ('sneaker_lavender','shoes','myah','Lavender Sneakers',lambda:sneaker('sneaker_lavender','#ffffff',LAV,'#ffffff')),
 ('boots_combat_black','shoes','myah','Black Combat Boots',lambda:sneaker('boots_combat_black','#1d1d21','#1d1d21','#141416',lace='#2a2a2e',boot=True)),
 ('hair_myah_curls','hair','myah','Myah Long Curls',lambda:curly_long_hair('myah_curls')),
 ('hoops_silver','jewelry','myah','Silver Hoop Earrings',lambda:hoops('hoops_silver')),
 ('necklace_logo','jewelry','myah','LoftLife Logo Necklace',lambda:logo_necklace('necklace_logo')),
 ('wristbands_black','jewelry','myah','Black Wristbands',lambda:wristbands('wristbands_black')),
]
only=set(sys.argv[1:])
man=[]
for id,slot,owner,label,fn in ITEMS:
    if only and id not in only: continue
    t=time.time(); parts=fn()
    r=write(OUT+f'll_{id}.glb',f'LL_{id}',parts,meta={'loftlife':{'id':id,'slot':slot,'owner':owner,'label':label}})
    r.update(id=id,slot=slot,owner=owner,label=label); man.append(r)
    print(f"{id:28s} {r['tris']:6d} tris {r['bytes']/1024:7.0f} KB  {time.time()-t:.1f}s",flush=True)
if not only: json.dump(man,open(OUT+'../build-report.json','w'),indent=1)
