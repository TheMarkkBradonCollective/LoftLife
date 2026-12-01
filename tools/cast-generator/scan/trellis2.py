import sys, shutil, time
from gradio_client import Client, handle_file
name, img = sys.argv[1], sys.argv[2]
seed = int(sys.argv[3]) if len(sys.argv)>3 else 0
import os
c = Client("microsoft/TRELLIS.2", verbose=False, token=os.environ.get("HF_TOKEN"))
t=time.time()
try: c.predict(api_name="/start_session")
except Exception as e: print("start_session", e)
pre = c.predict(handle_file(img), api_name="/preprocess_image")
print("pre", pre, time.time()-t)
shutil.copy(pre if isinstance(pre,str) else pre["path"], f"raw/{name}-trellis2-pre.png")
html = c.predict(handle_file(f"raw/{name}-trellis2-pre.png"), seed, sys.argv[4] if len(sys.argv)>4 else "1024", api_name="/image_to_3d")
print("gen done", time.time()-t, str(html)[:200])
out = c.predict(500000, 2048, api_name="/extract_glb")
print("extract", out, time.time()-t)
p = out[1] if out[1] else out[0]
shutil.copy(p, f"raw/{name}-trellis2-raw.glb")
print("OK", name)
