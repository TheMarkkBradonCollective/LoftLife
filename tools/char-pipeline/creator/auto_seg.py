"""auto_seg.py OUTFIT -> pipeline/creator/seg/OUTFIT.json from catalog/outfits.tsv bands + colour prototypes
k-means'd from gen/OUTFIT_front.png inside each band (background flood-filled away, skin-coloured pixels removed)."""
import sys, json, numpy as np
from PIL import Image
from scipy import ndimage
from scipy.cluster.vq import kmeans2
R='/workspace/loftlife-characters/'; o=sys.argv[1]
row=[l.rstrip('\n').split('\t') for l in open(R+'catalog/outfits.tsv') if l.startswith(o+'\t')][0]
base='base_'+row[1]; pieces=[p.split('=') for p in row[3].split(',')]
def load(f):
    im=np.asarray(Image.open(f).convert('RGB')).astype(np.float32)/255
    bgc=(im.min(2)>0.93)&((im.max(2)-im.min(2))<0.05); lab,_=ndimage.label(bgc)
    border=set(np.unique(np.r_[lab[0],lab[-1],lab[:,0],lab[:,-1]]))-{0}; bg=np.isin(lab,list(border))
    ys=np.where((~bg).any(1))[0]; return im,bg,ys.min(),ys.max()
bim,bbg,bt,bb=load(R+f'gen/{base}_front.png')
# skin prototypes from the base body: torso/arms pixels that are skin-like
sk=bim[~bbg]; sk=sk[(sk[:,0]>sk[:,2]+0.10)&(sk.max(1)-sk.min(1)>0.12)&(sk.max(1)<0.95)]
skin,_=kmeans2(sk[::7].astype(np.float64),6,seed=1,minit='++')
im,bg,top,bot=load(R+f'gen/{o}_front.png'); H=bot-top
def band(lo,hi):
    r0=int(bot-hi*H); r1=int(bot-lo*H); px=im[max(r0,0):r1][~bg[max(r0,0):r1]]
    d=np.sqrt(((px[:,None]-skin[None])**2).sum(2)).min(1); px=px[d>0.10]
    return px
hp=band(0.90,1.0)
cfg={'base':base,'skin':[(skin*255).round().tolist(),-1,1.01]}
for slot,spec in pieces:
    item,lo,hi=spec.split(':'); lo=float(lo); hi=float(hi)
    cls={'dress':'top'}.get(slot,slot)
    px=band(lo+0.01,hi-0.01) if cls!='shoes' else band(0.0,max(hi-0.005,0.02))
    k=min(6,max(2,len(px)//400))
    c,_=kmeans2(px[::3].astype(np.float64),k,seed=2,minit='++')
    cfg[cls]=[(np.clip(c,0,1)*255).round().tolist(),(-1 if cls=='shoes' else lo),hi]
if len(hp)>300:
    hc,_=kmeans2(hp[::3].astype(np.float64),3,seed=3,minit='++'); cfg['hair']=[(np.clip(hc,0,1)*255).round().tolist(),0.80,1.01]
json.dump(cfg,open(R+f'pipeline/creator/seg/{o}.json','w'),indent=1); print(o,{k:(len(v[0]),v[1],v[2]) for k,v in cfg.items() if k!='base'})
