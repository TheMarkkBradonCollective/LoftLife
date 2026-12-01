import sys, shutil, time
from gradio_client import Client, handle_file
name, img = sys.argv[1], sys.argv[2]
import os
c = Client("trellis-community/TRELLIS", verbose=False, token=os.environ.get("HF_TOKEN"))
try: c.predict(api_name="/start_session")
except Exception as e: print("ss", e)
pre = c.predict(handle_file(img), api_name="/preprocess_image")
shutil.copy(pre, f"raw/{name}-trellis1-pre.png")
out = c.predict(handle_file(f"raw/{name}-trellis1-pre.png"), [], int(sys.argv[3]) if len(sys.argv)>3 else 0, 7.5, 12, 3.0, 12, "stochastic", 0.9, 2048, api_name="/generate_and_extract_glb")
print(out)
shutil.copy(out[2] or out[1], f"raw/{name}-trellis1-raw{sys.argv[3] if len(sys.argv)>3 else ""}.glb"); print("OK")
