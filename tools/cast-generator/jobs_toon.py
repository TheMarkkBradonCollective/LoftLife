import json,sys
M='models_toon/ll_'
DRE=dict(morphs={"gender_male":0.85},skin="#6b4127",hair="#141010",body="src/ll_cast_body_cartoon.glb")
MYAH=dict(morphs={"gender_female":0.9},skin="#8a5638",hair="#141010",body="src/ll_cast_body_cartoon.glb")
def g(ids): return [M+i+'.glb' for i in ids]
DRE_MAIN=['tee_white_logo','cargo_black','sneaker_pink','chain_silver','watch_silver','bracelet_silver','hair_dre_coils','facialhair_dre_goatee']
MYAH_MAIN=['crop_tank_black','cargo_black_chain','sneaker_pink','hoops_silver','wristbands_black','hair_myah_curls']
def char(base,items,x=0,yaw=0,extra=()):
    d=dict(base); d.update(x=x,yaw=yaw,items=g(items)+list(extra)); return d
jobs=[]
OUT='/workspace/loftlife-characters/3d/previews/'
jobs.append(dict(out=OUT+'dre-and-myah-main-cartoon.png',w=1400,h=1400,cam=dict(z=5.6,y=0.95,ly=0.86,fov=24),chars=[char(DRE,DRE_MAIN,-0.5),char(MYAH,MYAH_MAIN,0.5)]))
json.dump(jobs,open('/tmp/tmain.json','w'))
DRE_FITS=[DRE_MAIN,
 ['tee_black_logo','cargo_lavender','sneaker_bwp','snapback_black','chain_silver','facialhair_dre_goatee'],
 ['hoodie_black','sweats_grey','sneaker_white','beanie_black','facialhair_dre_goatee'],
 ['varsity_lavender','jeans_ripped_lightblue','hightop_blue','sunglasses_black','studs_silver','hair_dre_coils','facialhair_dre_goatee'],
 ['puffer_black','plaid_pants','boots_tan','hair_dre_coils','facialhair_dre_goatee'],
 ['tank_black','shorts_black_denim','sneaker_black','watch_silver','chain_silver','hair_dre_coils','facialhair_dre_goatee'],
 ['hoodie_grey','cargo_black','sneaker_bwp','hair_dre_coils','facialhair_dre_goatee']]
MYAH_FITS=[MYAH_MAIN,
 ['crop_tee_black_logo','jeans_ripped_lightblue','sneaker_white','necklace_logo','sunglasses_black','hair_myah_curls'],
 ['crop_hoodie_grey','leggings_black','sneaker_lavender','hoops_silver','hair_myah_curls'],
 ['tube_top_black','skirt_pleated_black','boots_combat_black','hoops_silver','necklace_logo','hair_myah_curls'],
 ['sports_top_pink','cargo_camo','sneaker_black_white','watch_silver','bracelet_silver','hair_myah_curls'],
 ['crop_tank_white','cargo_charcoal','sneaker_pink','hoops_silver','wristbands_black','hair_myah_curls'],
 ['crop_tank_black','shorts_black_denim','boots_combat_black','hoops_silver','hair_myah_curls']]
jobs=[]
n=len(DRE_FITS); sp=0.78
jobs.append(dict(out=OUT+'dre-wardrobe-outfits-cartoon.png',w=2400,h=1000,cam=dict(z=9.6,y=0.95,ly=0.86,fov=13*1.0),chars=[char(DRE,f,(k-(n-1)/2)*sp) for k,f in enumerate(DRE_FITS)]))
jobs.append(dict(out=OUT+'myah-wardrobe-outfits-cartoon.png',w=2400,h=1000,cam=dict(z=9.6,y=0.95,ly=0.86,fov=13),chars=[char(MYAH,f,(k-(n-1)/2)*sp) for k,f in enumerate(MYAH_FITS)]))
json.dump(jobs,open('/tmp/tfits.json','w'))

jobs.insert(0,dict(out=OUT+'dre-and-myah-main-cartoon.png',w=1400,h=1400,cam=dict(z=5.6,y=0.95,ly=0.86,fov=24),chars=[char(DRE,DRE_MAIN,-0.5,0.12),char(MYAH,MYAH_MAIN,0.5,-0.12)]))
for name,base,fit in (('dre',DRE,DRE_MAIN),('myah',MYAH,MYAH_MAIN)):
    jobs.append(dict(out=OUT+f'{name}-turnaround-cartoon.png',w=2000,h=1000,cam=dict(z=7.4,y=0.95,ly=0.86,fov=16),chars=[char(base,fit,(k-1.5)*0.75,yaw) for k,yaw in enumerate([0,0.75,1.5708,3.1416])]))
    jobs.append(dict(out=OUT+f'{name}-closeup-cartoon.png',w=1000,h=1000,cam=dict(z=1.5,y=1.45,ly=1.40,fov=26),chars=[char(base,fit,0,0.35 if name=='dre' else -0.35)]))
json.dump(jobs,open('/tmp/tfinal.json','w'))
ex=[]
for name,base,fit in (('Dre',DRE,DRE_MAIN),('Myah',MYAH,MYAH_MAIN)):
    c=char(base,fit,0,0); c['anim']='none'
    ex.append(dict(out=f'/tmp/{name}-texport.png',w=400,h=400,cam=dict(z=4,y=1,ly=0.9,fov=30),chars=[c],export=f'/workspace/loftlife-characters/3d/{name}-cartoon.glb',exportName=f'LoftLife_{name}'))
json.dump(ex,open('/tmp/texport.json','w'))
