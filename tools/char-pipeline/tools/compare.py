from PIL import Image, ImageDraw, ImageOps
import sys
def H(im,h): im=im.convert('RGBA'); return im.resize((max(1,round(im.width*h/im.height)),h),Image.LANCZOS)
def trim(im):
    im=im.convert('RGBA'); bg=Image.new('RGBA',im.size,(255,255,255,255)); bg.alpha_composite(im)
    bb=ImageOps.invert(bg.convert('L')).point(lambda v:255 if v>8 else 0).getbbox(); return bg.crop(bb) if bb else bg
OLD={'dre':'refs/current_dre_myah_tpose.png','myah':'refs/current_myah_turnaround.png'}
for n in sys.argv[1:]:
    h=900; P=[('2D lineup',H(Image.open(f'crops/{n}.png'),h)),('NEW v2 front',H(trim(Image.open(f'previews/{n}_v2_hi_front.png')),h)),('NEW v2 back',H(trim(Image.open(f'previews/{n}_v2_hi_back.png')),h))]
    oldim=H(Image.open(OLD[n]),560)
    W=max(sum(p.width+40 for _,p in P)+40, oldim.width+80); S=Image.new('RGB',(W,h+60+560+100),'white'); d=ImageDraw.Draw(S); x=40
    for t,p in P: S.paste(p,(x,50),p); d.text((x,15),t,fill='black'); x+=p.width+40
    d.text((40,h+75),'CURRENT (old) render, for reference',fill='black'); S.paste(oldim,(40,h+100),oldim)
    S.save(f'previews/compare_{n}.png'); print(n,S.size)
