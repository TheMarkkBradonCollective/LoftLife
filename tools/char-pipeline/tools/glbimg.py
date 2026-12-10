# glbimg.py in.glb out.glb img0 [img1 ...]  -> replace embedded images (by index) with given files (png/jpg); rebuilds BIN.
import sys, json, struct
def read(p):
    b=open(p,'rb').read(); assert b[:4]==b'glTF'
    o=12; J=None; B=b''
    while o<len(b):
        L,T=struct.unpack('<II',b[o:o+8]); c=b[o+8:o+8+L]; o+=8+L
        if T==0x4E4F534A: J=json.loads(c)
        elif T==0x004E4942: B=c
    return J,B
def write(p,J,B):
    js=json.dumps(J,separators=(',',':')).encode(); js+=b' '*((4-len(js)%4)%4); B+=b'\0'*((4-len(B)%4)%4)
    out=struct.pack('<III',0x46546C67,2,12+8+len(js)+8+len(B))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(B),0x004E4942)+B
    open(p,'wb').write(out)
def replace(J,B,repl):  # repl: {imgidx: bytes}
    views=J['bufferViews']; chunks=[]
    for i,v in enumerate(views):
        chunks.append(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
    for ii,data in repl.items():
        im=J['images'][ii]; chunks[im['bufferView']]=data
        im['mimeType']='image/png' if data[:4]==b'\x89PNG' else 'image/jpeg'
    nb=b''
    for v,c in zip(views,chunks):
        pad=(4-len(nb)%4)%4; nb+=b'\0'*pad; v['byteOffset']=len(nb); v['byteLength']=len(c); nb+=c
    J['buffers'][0]['byteLength']=len(nb); return J,nb
if __name__=='__main__':
    J,B=read(sys.argv[1]); repl={i:open(f,'rb').read() for i,f in enumerate(sys.argv[3:])}
    J,B=replace(J,B,repl); write(sys.argv[2],J,B); print('images',len(J.get('images',[])),'->',sys.argv[2])
