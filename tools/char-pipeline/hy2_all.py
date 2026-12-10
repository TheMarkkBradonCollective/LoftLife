import sys, shutil, time, os
from gradio_client import Client, handle_file
name=sys.argv[1]; steps=int(sys.argv[2]) if len(sys.argv)>2 else 30
c=Client("tencent/Hunyuan3D-2", verbose=False)
t=time.time()
r=c.predict(None, handle_file(f"gen/{name}_front.png"), None,None,None,None, steps, 5.0, 1234, 384, True, 8000, False, api_name="/generation_all")
print(str(r)[:400], time.time()-t)
g=lambda x: x if isinstance(x,str) else x['value']
shutil.copy(g(r[0]), f"raw/{name}-hy2-white.glb"); shutil.copy(g(r[1]), f"raw/{name}-hy2-tex.glb"); print("OK")
