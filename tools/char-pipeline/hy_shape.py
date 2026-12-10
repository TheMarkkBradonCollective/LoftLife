import sys, shutil, time, os
from gradio_client import Client, handle_file
name=sys.argv[1]; space=sys.argv[2]; mv=len(sys.argv)>3 and sys.argv[3]=="mv"
c=Client(space, verbose=False, token=os.environ.get("HF_TOKEN"))
t=time.time()
f=handle_file(f"gen/{name}_front.png"); b=handle_file(f"gen/{name}_back.png")
args=[None,f,b,None,None] if mv else [f,None,None,None,None]
if "2mv" in space: args=[None]+args
r=c.predict(*args, 30, 5.0, 1234, 384, True, 8000, False, api_name="/shape_generation")
print(str(r)[:300], time.time()-t)
p=r[0] if isinstance(r[0],str) else r[0]['value']
tag=space.split('/')[-1]+("-mv" if mv else "")
shutil.copy(p, f"raw/{name}-{tag}-shape{os.path.splitext(p)[1]}")
print("OK", tag)
