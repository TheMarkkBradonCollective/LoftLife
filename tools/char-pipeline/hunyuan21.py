import sys, shutil, time, os
from gradio_client import Client, handle_file
name=sys.argv[1]; space=sys.argv[2] if len(sys.argv)>2 else "tencent/Hunyuan3D-2.1"
c=Client(space, verbose=False, token=os.environ.get("HF_TOKEN"))
t=time.time()
f=handle_file(f"gen/{name}_front.png"); b=handle_file(f"gen/{name}_back.png")
r=c.predict(f, None, None, None, None, 30, 5.0, 1234, 384, True, 8000, False, api_name="/generation_all")
print(r, time.time()-t)
shutil.copy(r[0] if isinstance(r[0],str) else r[0]['value'], f"raw/{name}-hy21-shape.glb")
shutil.copy(r[1] if isinstance(r[1],str) else r[1]['value'], f"raw/{name}-hy21-tex.glb")
print("OK")
