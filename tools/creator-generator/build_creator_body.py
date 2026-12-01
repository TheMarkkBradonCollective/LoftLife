"""Build ll_cast_body_cartoon.glb from CharacterCreator base_body_anim.glb.
Same nodes / skin / 53 joints / inverse bind matrices / 12 animations / 92 morph targets;
only vertex data + materials change."""
import json,struct,sys,numpy as np
import glb as G, toon, stylize
from core_vn import vnormals
SRC='src/base_body_anim.glb'; OUT=sys.argv[1] if len(sys.argv)>1 else 'out_body/ll_creator_body.glb'
g=G.GLB(SRC); j=json.loads(json.dumps(g.j)); binb=bytearray(g.bin)
def acc_write(i,arr):
    a=j['accessors'][i]; dt=G.CT[a['componentType']]; n=G.NC[a['type']]
    arr=np.asarray(arr,float).reshape(-1,n)
    def enc(x):
        if a.get('normalized'):
            if dt==np.int16: return np.clip(np.round(x*32767),-32767,32767).astype(np.int16)
            if dt==np.int8: return np.clip(np.round(x*127),-127,127).astype(np.int8)
            raise ValueError(dt)
        return x.astype(dt)
    if 'bufferView' not in a and 'sparse' not in a:
        assert np.abs(arr).max(initial=0)<1e-6; return
    if 'sparse' in a:
        sp=a['sparse']; idx=g.view(sp['indices']['bufferView'],G.CT[sp['indices']['componentType']],sp['count'],sp['indices'].get('byteOffset',0)).astype(np.int64)
        vals=enc(arr[idx]); bv=j['bufferViews'][sp['values']['bufferView']]; o=bv.get('byteOffset',0)+sp['values'].get('byteOffset',0)
        # anything outside idx must stay zero (sparse base is zero)
        out=np.ones(len(arr),bool); out[idx]=False
        mx=np.abs(arr[out]).max(initial=0)
        if mx>=1e-6:   # the stylised morph touches more vertices: write a fresh sparse block
            nidx=np.where(np.abs(arr).max(1)>=1e-7)[0].astype(np.uint32); nv=enc(arr[nidx])
            pad=(-len(binb))%4; binb.extend(b'\0'*pad)
            j['bufferViews'].append({'buffer':0,'byteOffset':len(binb),'byteLength':nidx.nbytes}); binb.extend(nidx.tobytes())
            pad=(-len(binb))%4; binb.extend(b'\0'*pad)
            j['bufferViews'].append({'buffer':0,'byteOffset':len(binb),'byteLength':nv.nbytes}); binb.extend(np.ascontiguousarray(nv).tobytes())
            a['sparse']={'count':int(len(nidx)),'indices':{'bufferView':len(j['bufferViews'])-2,'componentType':5125},'values':{'bufferView':len(j['bufferViews'])-1}}
            j['buffers'][0]['byteLength']=len(binb)
            if 'min' in a: a['min']=[float(v) for v in arr.min(0)]; a['max']=[float(v) for v in arr.max(0)]
            return
    else:
        vals=enc(arr); bv=j['bufferViews'][a['bufferView']]; o=bv.get('byteOffset',0)+a.get('byteOffset',0)
        st=bv.get('byteStride'); es=n*np.dtype(dt).itemsize
        if st and st!=es:
            raw=np.frombuffer(binb,np.uint8,count=st*len(vals),offset=o).reshape(len(vals),st).copy()
            raw[:,:es]=np.ascontiguousarray(vals).view(np.uint8).reshape(len(vals),es)
            binb[o:o+raw.size]=raw.tobytes()
            vals=None
    if vals is not None:
        b=vals.tobytes(); binb[o:o+len(b)]=b
    if 'min' in a: a['min']=[float(v) for v in arr.min(0)]; a['max']=[float(v) for v in arr.max(0)]
hi=toon.HI
NOSE_K=0.55   # keep 62% of nose projection
def nose(P,m):
    # pull the nose in toward the face plane -> simpler, rounder cartoon nose
    z0=0.135
    P=P.copy(); dz=np.maximum(P[:,2]-z0,0); P[:,2]-=dz*(1-NOSE_K)*m
    return P
def ss2(P):
    x,y,z=P[:,0],P[:,1],P[:,2]
    return toon.ss(0.03,0.016,np.abs(x))*toon.ss(1.508,1.516,y)*toon.ss(1.565,1.545,y)*toon.ss(0.13,0.145,z)
for mi,m in enumerate(j['meshes']):
    for pi,p in enumerate(m['primitives']):
        A=p['attributes']; P=g.acc(A['POSITION']); J=g.acc(A['JOINTS_0']).astype(int); W=g.acc(A['WEIGHTS_0'])
        P_src=P
        if mi==0:   # cartoon body pass (arms/torso/legs/hands); head untouched by it
            P=stylize.STY(P_src); STY_T={}
            for tn,t in zip(j['meshes'][0]['extras']['targetNames'],p.get('targets',[])):
                T=g.acc(t['POSITION'])
                STY_T[tn]=stylize.STY(P_src+T)-P if np.abs(T).max(initial=0)>0 else T
        hw=toon.headw(J,W); NM=ss2(toon.deform(P,hw))*hw
        def D(Q):
            Q=toon.deform(Q,hw)
            return nose(Q,NM) if mi==0 else Q
        if mi==3 and pi==1:   # iris: extra in-plane enlargement for big cartoon irises
            Q0=D(P); IC={s:Q0[(P[:,0]>0) if s=='l' else (P[:,0]<0)].mean(0) for s in 'lr'}
            def D(Q,_D=D,P=P,IC=IC):
                Q=_D(Q)
                for s in 'lr':
                    sel=(P[:,0]>0) if s=='l' else (P[:,0]<0)
                    c=IC[s]; Q[sel,:2]=c[:2]+(Q[sel,:2]-c[:2])*1.06
                return Q
        NP=D(P); acc_write(A['POSITION'],NP); fac=toon.factors(P,hw); OUT_T={}
        for tn,t in zip(j['meshes'][0]['extras']['targetNames'],p.get('targets',[])):
            T=g.acc(t['POSITION']); nz=np.abs(T).sum(1)>0
            if mi==0: T=STY_T[tn]; nz=nz|(np.abs(T).sum(1)>1e-7)
            T2=toon.deform_delta(P,hw,tn,T,fac)
            T2[~nz]=0   # keep sparse targets sparse (vertices the morph never touched)
            acc_write(t['POSITION'],T2)
            if mi==0: OUT_T[tn]=(t,T2)
        if mi==0:
            I=g.acc(p['indices']).reshape(-1,3).astype(np.int64)
            Nn=vnormals(NP,I); No=g.acc(A['NORMAL']); k=np.maximum(NM,np.clip(1-1.5*hw,0,1))[:,None]
            Nb=No*(1-k)+Nn*k; Nb/=np.linalg.norm(Nb,axis=1,keepdims=True); acc_write(A['NORMAL'],Nb)
            # morph NORMAL deltas: re-derive from the stylised morphed surface (the source ones carry
            # the realistic anatomy and would shade it back in)
            for tn,(t,T2) in OUT_T.items():
                if 'NORMAL' not in t: continue
                TN0=g.acc(t['NORMAL'])
                if np.abs(T2).max(initial=0)==0: acc_write(t['NORMAL'],np.zeros_like(TN0)); continue
                Nm=vnormals(NP+T2,I); Nmo=No+TN0; Nmo/=np.maximum(np.linalg.norm(Nmo,axis=1,keepdims=True),1e-9)
                Nt=Nmo*(1-k)+Nm*k; Nt/=np.maximum(np.linalg.norm(Nt,axis=1,keepdims=True),1e-9)
                D_=Nt-Nb; D_[np.abs(D_).max(1)<2e-3]=0
                acc_write(t['NORMAL'],D_)
        elif mi in (3,):
            pass
# vertex colour: cartoon lips (from where the CC albedo had lip colour), everything else white
B0=G.body(SRC); P0=B0['P']; UV=B0['UV']; F0=B0['I']
import io
from PIL import Image
bv=j['bufferViews'][j['images'][1]['bufferView']]; o=bv.get('byteOffset',0)
im=np.asarray(Image.open(io.BytesIO(g.bin[o:o+bv['byteLength']])).convert('RGB'),float)/255
h,w=im.shape[:2]; px=np.clip((UV[:,0]%1)*w,0,w-1).astype(int); py=np.clip((UV[:,1]%1)*h,0,h-1).astype(int)
c=im[py,px]; face=(P0[:,1]>1.45)&(P0[:,2]>0.08); r=c/np.median(c[face],0)
X0,Y0,Z0=P0.T
ell=np.sqrt((X0/0.025)**2+((Y0-1.4865)/np.where(Y0>1.4865,0.0145,0.019))**2)
lip=toon.ss(1.0,0.75,ell)*toon.ss(0.105,0.125,Z0)
LIPC=np.array([0.72,0.50,0.50])
col=1-(1-LIPC)[None,:]*lip[:,None]
col8=np.concatenate([np.round(col*255),np.full((len(col),1),255)],1).astype(np.uint8)
pad=(-len(binb))%4; binb+=b'\0'*pad
j['bufferViews'].append({'buffer':0,'byteOffset':len(binb),'byteLength':col8.nbytes,'target':34962}); binb+=col8.tobytes()
j['accessors'].append({'bufferView':len(j['bufferViews'])-1,'componentType':5121,'normalized':True,'count':len(col8),'type':'VEC4'})
j['meshes'][0]['primitives'][0]['attributes']['COLOR_0']=len(j['accessors'])-1
j['buffers'][0]['byteLength']=len(binb)
# cartoon eye texture (sclera + iris share CC's eye atlas): flat whites, big dark-brown iris, large pupil, baked highlight
from PIL import ImageDraw, ImageFilter
EW=1024; eye=Image.new('RGB',(EW,EW),(236,232,226)); dr=ImageDraw.Draw(eye)
for cx,cy in ((300,718),(723,302)):
    dr.ellipse([cx-300,cy-300,cx+300,cy+300],fill=(246,243,239))
eye=eye.filter(ImageFilter.GaussianBlur(18)); dr=ImageDraw.Draw(eye)
for cx,cy in ((300,718),(723,302)):
    R=134
    dr.ellipse([cx-R,cy-R,cx+R,cy+R],fill=(40,40,40))
    for k in range(40):
        r=R-6-k*2.2; t=k/39; col=tuple(int(a+(b-a)*t) for a,b in zip((120,120,120),(250,250,250)))
        dr.ellipse([cx-r,cy-r,cx+r,cy+r],fill=col)
    dr.ellipse([cx-58,cy-58,cx+58,cy+58],fill=(8,6,6))
dr.ellipse([893,893,1019,1019],fill=(0,0,0))
hl=Image.new('L',(EW,EW),0); dh=ImageDraw.Draw(hl)
for cx,cy in ((300,718),(723,302)):
    dh.ellipse([cx-62,cy-78,cx-22,cy-38],fill=255); dh.ellipse([cx+36,cy+30,cx+54,cy+48],fill=200)
eye.paste((255,255,255),(0,0),hl.filter(ImageFilter.GaussianBlur(2)))
buf=io.BytesIO(); eye.save(buf,'PNG'); eb=buf.getvalue()
pad=(-len(binb))%4; binb+=b'\0'*pad
j['bufferViews'].append({'buffer':0,'byteOffset':len(binb),'byteLength':len(eb)}); binb+=eb
j['images'][4]={'name':'eye_cartoon','mimeType':'image/png','bufferView':len(j['bufferViews'])-1}
j['buffers'][0]['byteLength']=len(binb)
eye.save('out_body/eye_cartoon.png')
# materials: flat, toon-ish skin (no albedo/normal map), tint gain 1 so in-game skinTone is the literal colour
for mat in j['materials']:
    if mat['name']=='Skin':
        pb=mat['pbrMetallicRoughness']; pb.pop('baseColorTexture',None); mat.pop('normalTexture',None)
        pb['baseColorFactor']=[0.48,0.29,0.19,1.0]; pb['roughnessFactor']=0.62
        mat.setdefault('extras',{})['tint']={'gain':1.0}
    if mat['name']=='Eye': mat['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1.0]
    if mat['name']=='Iris': mat['pbrMetallicRoughness']['baseColorFactor']=[0.147,0.071,0.028,1.0]  # = in-game eyeStyle warm_brown tint
j['asset']['generator']='LoftLife creator base body (from CharacterCreator CC0)'
j.setdefault('extras',{})['loftlife']={'castBody':'creator','headScale':toon.HEAD_S,'eyeScale':toon.EYE_S}
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4)
bb=bytes(binb); bb+=b'\0'*((4-len(bb)%4)%4)
import os; os.makedirs(os.path.dirname(OUT) or '.',exist_ok=True)
with open(OUT,'wb') as f:
    f.write(struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(bb))); f.write(struct.pack('<II',len(js),0x4E4F534A)); f.write(js); f.write(struct.pack('<II',len(bb),0x004E4942)); f.write(bb)
print('wrote',OUT,os.path.getsize(OUT))
