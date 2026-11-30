import numpy as np
from core import *
def ss(a,b,x):
    t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
ARMW=GR['arm']; LEGW=GR['leg']; HEADW=GR['head']+GR['neck']
CHEST=ss(1.13,1.19,Y)*ss(1.34,1.27,Y)*ss(0.02,0.07,Z)*(ARMW<0.4)
def rot_to(z_axis,x_hint):
    zz=z_axis/np.linalg.norm(z_axis); xx=x_hint-zz*(x_hint@zz); xx/=np.linalg.norm(xx); yy=np.cross(zz,xx); return np.stack([xx,yy,zz],1)

# ----------------------------------------------------------------- tops
def top_mask(hem=0.86,sleeve=0.42,neck=1.40,front_neck=1.385,crop=None,strap=None):
    m=(HEADW<0.35)&(Y<neck)&(LEGW<0.5)&(Y>hem)
    m&=~((Z>0.04)&(Y>front_neck))
    arm=ARMW>0.5
    m&=~(arm&(ARMU>sleeve))
    return m
def top_offset(base=0.012,box=0.026,sleeve_flare=0.022,sleeve=0.42):
    off=base+box*ss(1.12,0.86,Y)*(ARMW<0.5)
    off=off+np.where(ARMW>0.3,sleeve_flare*np.clip(ARMU/max(sleeve,1e-3),0,1),0)
    return off
def split(part_mask_fn, shell_args, mats):
    """Make one shell, then split its faces into several materials by a per-face predicate list."""
    pass
def shell_split(mask,offset,regions,disp=None,hem_r=0.005,hem_mat=None,base_faces=None,vcolor=None,smooth=16):
    """One shell, faces split into materials (earlier regions win). Hems are smoothed on the
    whole shell first, so every material piece shares the same clean edge."""
    base=np.asarray(mask,bool)[F0].all(1)
    if base_faces is not None: base&=base_faces
    whole=shell(mask,offset,regions[-1][1],disp=disp,faces_mask=base)
    if smooth: smooth_surface(whole,np.broadcast_to(np.asarray(offset,float),(NV,)),iters=smooth,min_frac=0.7-0.5*CHEST); gaussian_region(whole,CHEST,sigma=0.026)
    hem_mat=hem_mat or regions[0][1]
    smooth_hems(whole)
    clearance(whole)
    extra=smooth_hems(whole,iters=6,hem_r=hem_r,hem_mat=hem_mat)
    # map smoothed positions back per body vertex
    pos=np.zeros((NV,3)); pos[whole.src]=whole.P
    TD={t:np.zeros((NV,3)) for t in KEEP}
    for t in KEEP: TD[t][whole.src]=whole.T[t]
    _,wc=np.unique(WELD[whole.src],return_inverse=True)
    nrm=np.zeros((NV,3)); nrm[whole.src]=vnormals(whole.P,whole.F,wc.ravel())
    fidx=np.where(base)[0]
    global LAST_POS,LAST_NRM,LAST_TD; LAST_POS,LAST_NRM,LAST_TD=pos,nrm,TD
    parts=[]; taken=np.zeros(len(F0),bool)
    for fm,m in regions:
        sel=base&~taken
        if fm is not None: sel&=fm
        if sel.any():
            p=shell(mask,offset,m,disp=disp,faces_mask=sel); p.P=pos[p.src]; p.Nrm=nrm[p.src]; p.T={t:TD[t][p.src] for t in KEEP}
            if vcolor is not None: p.color=vcolor(p.P)
            parts.append(p)
        taken|=sel
    return parts+extra
FC=P0[F0].mean(1)  # face centroids
FX,FY,FZ=FC[:,0],FC[:,1],FC[:,2]
FARMU=ARMU[F0].mean(1); FARMW=ARMW[F0].mean(1); FLEGU=LEGU[F0].mean(1)

def decal(parts_shell_mask,offset,tex,center,size,name,lift=0.003):
    """Front-projected decal patch from the garment surface (front faces inside a rectangle)."""
    cx,cy=center; w,h=size
    fm=(FZ>0.03)&(np.abs(FX-cx)<w/2+0.02)&(np.abs(FY-cy)<h/2+0.02)
    p=shell(parts_shell_mask,np.asarray(offset)+lift,mat(name,'#ffffff',rough=0.7,tex=tex,blend=True),faces_mask=fm)
    p.P=LAST_POS[p.src]+LAST_NRM[p.src]*lift; p.Nrm=LAST_NRM[p.src]; p.T={t:LAST_TD[t][p.src] for t in KEEP}
    u=(p.P[:,0]-(cx-w/2))/w; v=1-(p.P[:,1]-(cy-h/2))/h
    p.UV=np.stack([u,v],1)
    # drop faces fully outside 0..1 so the patch stays tight
    inside=((p.UV>=-0.15)&(p.UV<=1.15)).all(1)
    p.F=p.F[inside[p.F].all(1)]
    return p

def tee(id,color,logo=None,hem=0.86,sleeve=0.40,crop=None,logo_size=(0.17,0.043),logo_y=1.21):
    m=top_mask(hem=hem if crop is None else crop,sleeve=sleeve)
    off=top_offset(sleeve=sleeve)+0.012*CHEST
    collar=(FY>1.36)&(FARMW<0.3)
    cuff=(FARMW>0.5)&(FARMU>sleeve-0.06)
    hemband=(FY<(hem if crop is None else crop)+0.035)&(FARMW<0.3)
    body=mat(f'LL_{id}',color,rough=0.85)
    trim=mat(f'LL_{id}_rib',color,rough=0.95)
    parts=shell_split(m,off,[(collar|cuff|hemband,trim),(None,body)])
    if logo: parts.append(decal(m,off,logo,(0.0,logo_y),logo_size,f'LL_{id}_logo'))
    return parts

def tank(id,color,crop=1.05,logo=None,strap_in=0.055,strap_out=0.115):
    ax=np.abs(X)
    neck_line=1.285+0.05*ss(0.0,0.09,ax)            # scoop neck, front
    back_line=1.30+0.04*ss(0.0,0.09,ax)
    strap=(ax>strap_in)&(ax<strap_out)
    m=(HEADW<0.35)&(LEGW<0.5)&(Y>crop)&(ARMW<0.45)&(Y<1.43)
    m&=~((Z>0.0)&(Y>neck_line)&~strap)
    m&=~((Z<=0.0)&(Y>back_line)&~strap)
    m&=~((ax>strap_out)&(Y>1.235))                  # armholes
    off=0.007+0.006*ss(1.15,1.05,Y)+0.014*CHEST
    parts=shell_split(m,off,[((FY<crop+0.02),mat(f'LL_{id}_rib',color,rough=0.95)),(None,mat(f'LL_{id}',color,rough=0.75))],hem_r=0.004)
    if logo: parts.append(decal(m,off,logo,(0.0,1.19),(0.11,0.028),f'LL_{id}_logo'))
    return parts

def tube_top(id,color):
    m=(Y>1.10)&(Y<1.30)&(ARMW<0.4)&(HEADW<0.2)
    return [shell(m,0.008,mat(f'LL_{id}',color,rough=0.7))]

def hoodie(id,color,crop=None,logo=None,pocket=True):
    hem=0.80 if crop is None else crop
    m=(HEADW<0.6)&(LEGW<0.5)&(Y>hem)
    m&=~((Z>0.03)&(Y>1.39)); m&=~(HEADW>0.2)
    m&=~((ARMW>0.5)&(ARMU>1.86))
    off=0.02+0.022*ss(1.12,0.86,Y)*(ARMW<0.5)+np.where(ARMW>0.3,0.012+0.012*np.sin(np.clip(ARMU/1.86,0,1)*np.pi),0)
    cuff=(FARMW>0.5)&(FARMU>1.76); band=(FY<hem+0.05)&(FARMW<0.3)
    body=mat(f'LL_{id}',color,rough=0.95); rib=mat(f'LL_{id}_rib',color,rough=1.0)
    parts=shell_split(m,off,[(cuff|band,rib),(None,body)])
    # hood: folded down into a soft roll behind the neck
    neck=(HEADW>0.3)&(np.abs(Y-1.40)<0.012)
    zc=Z[neck].mean(); ax_=np.abs(X[neck]).max(); bz=(Z[neck].max()-Z[neck].min())/2
    th=np.linspace(np.deg2rad(55),np.deg2rad(305),40)
    path=np.column_stack([np.sin(th)*(ax_+0.035),1.40+0.012*np.cos(th)-0.01,zc+np.cos(th)*(bz+0.035)-0.02])
    V,F=tube(path,0.028,10,closed=False)
    V[:,1]=1.40+(V[:,1]-1.40)*0.7
    parts.append(rigid(V,F,rib))
    if pocket:
        V,F=box((0,0.93,0),(0.26,0.12,0.01))
        n=nearest(V); V=P0[n]+NB[n]*0.05; V[:,2]=np.where(V[:,2]>0,V[:,2],V[:,2])
        c=np.array([0,0.94,0.0]); fr=P0[(np.abs(X)<0.02)&(np.abs(Y-0.94)<0.02)&(Z>0)][:,2].max()
        V,F=box((0,0.935,fr+0.045),(0.25,0.11,0.012))
        parts.append(rigid(V,F,rib))
    # drawstrings
    for sx in (-0.035,0.035):
        fr=P0[(np.abs(X-sx)<0.015)&(np.abs(Y-1.30)<0.02)&(Z>0)][:,2].max()
        V,F=tube([[sx,1.37,fr+0.035],[sx*1.1,1.30,fr+0.04],[sx*1.15,1.22,fr+0.035]],0.004,6,closed=False)
        parts.append(rigid(V,F,mat(f'LL_{id}_cord','#f5f5f5',rough=0.8)))
    if logo: parts.append(decal(m,off,logo,(0,1.21),(0.15,0.038),f'LL_{id}_logo'))
    return parts

def jacket(id,body_color,sleeve_color,trim_color,logo=None,puffer=False):
    m=(HEADW<0.35)&(LEGW<0.5)&(Y>0.83)
    m&=~((Z>0.02)&(Y>1.37)&(np.abs(X)<0.07))
    m&=~((ARMW>0.5)&(ARMU>1.86))
    if puffer:
        base=0.035+0.022*(0.5+0.5*np.cos((Y-0.85)/0.085*2*np.pi))
        sl=np.where(ARMW>0.3,0.004*(0.5+0.5*np.cos(ARMU/0.27*2*np.pi)),0)
        off=base*(ARMW<0.5)+np.where(ARMW>=0.5,0.03+0.012*(0.5+0.5*np.cos(ARMU/0.27*2*np.pi)),0)
        off=np.where(ARMW>=0.5,off,off)
    else:
        off=0.026+0.018*ss(1.12,0.86,Y)*(ARMW<0.5)+np.where(ARMW>0.3,0.018,0)
    cuff=(FARMW>0.5)&(FARMU>1.76); band=(FY<0.87)&(FARMW<0.3); collar=(FY>1.35)&(FARMW<0.3)
    sleeve=FARMW>0.5
    regions=[(cuff|band|collar,mat(f'LL_{id}_trim',trim_color,rough=0.95)),(sleeve,mat(f'LL_{id}_sleeve',sleeve_color,rough=0.6 if not puffer else 0.35)),(None,mat(f'LL_{id}',body_color,rough=0.7 if not puffer else 0.35))]
    parts=shell_split(m,off,regions)
    if not puffer:
        # snap buttons down the front placket
        for y in np.linspace(0.92,1.30,5):
            fr=P0[(np.abs(X)<0.02)&(np.abs(Y-y)<0.02)&(Z>0)]
            if len(fr)==0: continue
            n=nearest(np.array([[0,y,fr[:,2].max()]]))[0]
            o=off[n]+0.004; V,F=icosphere(P0[n]+NB[n]*o,0.008,1,(1,1,0.5))
            parts.append(rigid(V,F,mat(f'LL_{id}_snap','#e9e6f2',rough=0.3,metal=0.6)))
    if logo: parts.append(decal(m,off,logo,(0.075,1.235),(0.075,0.052),f'LL_{id}_logo'))
    return parts

# ----------------------------------------------------------------- bottoms
def pants(id,color,baggy=0.088,top=0.975,hem_u=1.89,pockets=True,pocket_color=None,rip=False,leggings=False,cuffed=False,vcolor=None):
    m=(Y<top)&(GR['torso']<0.7)&(ARMW<0.3)&((LEGW<0.5)|(LEGU<hem_u))
    if leggings: off=np.full(NV,0.006)
    else: off=0.013+0.006*ss(0.95,0.80,Y)
    disp=np.zeros_like(P0)
    if baggy and not leggings:
        legv=(LEGW>0.5)
        r=np.linalg.norm(P0-LEGAX,axis=1); d=(P0-LEGAX)/np.maximum(r,1e-6)[:,None]
        R=baggy*ss(0.25,0.95,LEGU)+0.004*np.clip(LEGU-1,0,1)
        if cuffed: R=R*(1-0.45*ss(1.7,1.88,LEGU))
        target=np.maximum(r+off,R)
        blend=ss(0.82,0.70,Y)*legv
        newP=LEGAX+d*target[:,None]
        disp=(newP-(P0+NB*off[:,None]))*blend[:,None]
        disp[:,1]-= 0.025*ss(1.75,1.93,LEGU)*blend  # let the hem stack onto the shoe
    fm=None
    if rip:
        knee=(np.abs(FLEGU-1.0)<0.12)&(FZ>FC[:,2]*0+0.0)
        # front-facing faces near the knee
        fn=np.cross(P0[F0[:,1]]-P0[F0[:,0]],P0[F0[:,2]]-P0[F0[:,0]]); front=(fn[:,2]>0)
        fm=~(knee&front&(np.abs(FLEGU-1.0)<0.07+0.03*np.sin(FX*300)))
    band=(FY>top-0.04)&(FARMW<0.3)
    hemf=(FLEGU>hem_u-0.08)&(FY<0.6)
    body=mat(f'LL_{id}',color,rough=0.9 if not leggings else 0.55)
    regions=[(band,mat(f'LL_{id}_band',color if not leggings else color,rough=0.95)),(None,body)]
    if cuffed: regions.insert(0,(hemf,mat(f'LL_{id}_cuff',color,rough=1.0)))
    parts=shell_split(m,off,regions,disp=disp,base_faces=fm,vcolor=vcolor)
    if rip:
        # frayed white threads across the knee holes
        for s,sx in (('l',1),('r',-1)):
            a,b=BP['calf_'+s],BP['thigh_'+s]
            for k,t in enumerate(np.linspace(-0.04,0.04,4)):
                c=BP['calf_'+s]+np.array([0,t+0.0,0]); 
                sel=(np.abs(LEGU-(1.0+t/0.4))<0.02)&(SIDE==s)&(Z>BP['calf_'+s][2])
                if sel.sum()<2: continue
                q=P0[sel]+NB[sel]*0.02; q=q[np.argsort(q[:,0])]
                q=np.vstack([q[0],q[-1]])
                q[:,1]=c[1]; q[:,2]=max(q[:,2])+0.012
                V,F=tube(q,0.0025,5,closed=False)
                parts.append(rigid(V,F,mat(f'LL_{id}_thread','#eef3fb',rough=1)))
    if pockets and not leggings:
        pc=pocket_color or color
        for s,sx in (('l',1),('r',-1)):
            for u,size in ((0.58,(0.010,0.13,0.10)),(1.42,(0.009,0.10,0.085))):
                a=np.array(BP['thigh_'+s] if u<1 else BP['calf_'+s]); b=np.array(BP['calf_'+s] if u<1 else BP['foot_'+s]); t=u-int(u)
                c=a+(b-a)*t; axis=(b-a)/np.linalg.norm(b-a)
                R0=np.maximum(np.linalg.norm(P0-LEGAX,axis=1)+off,baggy*ss(0.25,0.95,LEGU))
                near=(np.abs(LEGU-u)<0.04)&(SIDE==s)&(LEGW>0.5)
                rad=np.percentile(R0[near],55) if baggy else 0.07
                out=np.array([sx*0.8,0,0.6]); out-=axis*(out@axis); out/=np.linalg.norm(out)
                Rm=rot_to(out,np.array([0,0,1.0]))   # local z = outward
                Rm=np.stack([Rm[:,0],-axis if (Rm[:,1]@-axis)>=0 else axis,out],1) if False else Rm
                V,F=box([0,0,0],(size[2],size[1],size[0]))
                V=V@np.stack([np.cross(axis,out),axis,out],1).T + c+out*(rad+size[0]/2-0.002)
                parts.append(rigid(V,F,mat(f'LL_{id}_pocket',pc,rough=0.9)))
                V,F=box([0,0,0],(size[2]+0.012,0.03,size[0]+0.006))
                V=V@np.stack([np.cross(axis,out),axis,out],1).T + c+out*(rad+size[0]/2+0.001)-axis*(size[1]/2-0.012)
                parts.append(rigid(V,F,mat(f'LL_{id}_flap',pc,rough=0.85)))
    return parts

def shorts(id,color,hem_u=0.42,ripped_hem=False):
    m=(Y<0.95)&(GR['torso']<0.7)&(ARMW<0.3)&((LEGW<0.5)|(LEGU<hem_u))
    off=0.014+0.012*ss(0.2,hem_u,LEGU)*(LEGW>0.5)
    band=(FY>0.91)
    return shell_split(m,off,[(band,mat(f'LL_{id}_band',color,rough=0.95)),(None,mat(f'LL_{id}',color,rough=0.9))])

def pleated_skirt(id,color,length=0.30):
    """Cone from the waist, radius modulated in 16 pleats. Skinned to nearest pelvis/thigh vertices."""
    top=0.93; bot=top-length
    rings=12; seg=64; V=[];F=[]
    cz=BP['pelvis'][2]
    for i in range(rings+1):
        t=i/rings; y=top-length*t
        for k in range(seg):
            a=2*np.pi*k/seg
            sel=(np.abs(Y-y)<0.012)&(LEGW+GR['pelvis']>0.5)&(ARMW<0.2)
            base=0.16 if i==0 else 0
            rx=0.165+0.07*t; rz=0.125+0.06*t
            pleat=1+0.06*t*(1 if (k//2)%2 else -1)
            V.append([np.sin(a)*rx*pleat,y,cz+np.cos(a)*rz*pleat])
    V=np.array(V)
    # pull the waist ring onto the body surface
    for k in range(seg):
        q=V[k]; n=nearest(q[None])[0]; V[k]=P0[n]+NB[n]*0.012; V[k,1]=top
    for i in range(rings):
        for k in range(seg):
            a=i*seg+k; b=i*seg+(k+1)%seg; c=(i+1)*seg+k; d=(i+1)*seg+(k+1)%seg
            F+=[[a,c,d],[a,d,b]]
    # skin weights: top half from pelvis, bottom from thighs via nearest body vertex above
    src=nearest(np.column_stack([V[:,0]*0.75,np.maximum(V[:,1],0.80),V[:,2]*0.8+0.2*cz]))
    p=Part(V,np.array(F),src,mat(f'LL_{id}',color,rough=0.9),uv=np.zeros((len(V),2)))
    band_V,band_F=V[:seg*2],np.array(F[:seg*2])
    return [p]

# ----------------------------------------------------------------- shoes
def nearest_in(Q,mask):
    idx=np.where(mask)[0]; Pm=P0[idx]; out=np.zeros(len(Q),np.int64)
    for i in range(0,len(Q),512):
        d=((Q[i:i+512,None,:]-Pm[None])**2).sum(-1); out[i:i+512]=idx[d.argmin(1)]
    return out
def loft(s,N,M,width,top,bottom,z0=-0.048,z1=0.238,lat_exp=0.45,end_exp=4):
    f=BP['foot_'+s]; b=BP['ball_'+s]; sx=1 if s=='l' else -1
    T=np.linspace(0,1,N); A=np.linspace(0,2*np.pi,M,endpoint=False)
    V=np.zeros((N,M,3)); TT=np.zeros((N,M)); AA=np.zeros((N,M)); UPR=np.zeros((N,M))
    for i,t in enumerate(T):
        e=max(1-abs(2*t-1)**end_exp,0)**0.5
        cx=f[0]+(b[0]-f[0])*t*1.2+0.004*sx; cz=z0+(z1-z0)*t
        w=width(t)*e; ht=top(t); hb=bottom(t)
        mid=(ht+hb)/2; hh=(ht-hb)/2*(0.35+0.65*e) if t>0.5 else (ht-hb)/2*(0.6+0.4*e)
        for k,a in enumerate(A):
            ca,sa=np.cos(a),np.sin(a)
            lat=np.sign(ca)*abs(ca)**lat_exp*w/2; up=np.sign(sa)*abs(sa)**0.55
            V[i,k]=[cx+lat,mid+up*hh,cz]; TT[i,k]=t; AA[i,k]=a; UPR[i,k]=up
    F=[]
    for i in range(N-1):
        for k in range(M):
            a0=i*M+k; a1=i*M+(k+1)%M; b0=(i+1)*M+k; b1=(i+1)*M+(k+1)%M
            F+=[[a0,b0,b1],[a0,b1,a1]]
    return V.reshape(-1,3),np.array(F),TT.ravel(),AA.ravel(),UPR.ravel()
def sneaker(id,upper,accent,sole,lace='#ffffff',high=False,boot=False,heel_color=None,sole_h=None):
    M_=lambda n,c,r=0.6: mat(f'LL_{id}_{n}',c,rough=r)
    parts=[]
    collar=0.20 if high else (0.23 if boot else 0.105)
    sh=sole_h or (0.042 if boot else 0.032)
    for s in 'lr':
        legm=(SIDE==s)&(Y<0.3)&(LEGW>0.5)
        # sole
        sw=lambda t:(0.104 if boot else 0.098)+0.018*np.sin(np.pi*min(t*1.25,1))
        spring=lambda t:0.012*ss(0.8,1.0,t)
        V,F,TT,AA,UP=loft(s,26,24,sw,lambda t:sh+spring(t),lambda t:-0.006+spring(t),lat_exp=0.25,end_exp=3,z1=0.25)
        src=nearest_in(np.column_stack([V[:,0],np.maximum(V[:,1],0.01),V[:,2]]),legm)
        parts.append(Part(V,F,src,M_('sole',sole,0.85),uv=np.zeros((len(V),2))))
        # upper
        uw=lambda t:(0.094 if boot else 0.088)+0.020*np.sin(np.pi*min(t*1.2,1))
        def top(t):
            return collar+(0.062-collar)*ss(0.28 if not high and not boot else 0.40,0.92,t)
        V,F,TT,AA,UP=loft(s,30,28,uw,top,lambda t:sh*0.55,lat_exp=0.5,end_exp=5,z0=-0.040,z1=0.245)
        src=nearest_in(V,legm)
        fc_t=TT[F].mean(1); fc_up=UP[F].mean(1); fc_a=AA[F]; fc_y=V[F][:,:,1].mean(1)
        lat=np.cos(AA)[F].mean(1)
        toe=(fc_t>0.80)&(fc_up<0.8)
        heel=(fc_t<0.20)
        col=(fc_y>(collar-0.022))&(fc_t<0.45)
        lacez=(fc_t>0.40)&(fc_t<0.78)&(np.abs(lat)<0.35)&(fc_up>0.6)
        side=(fc_t>0.36)&(fc_t<0.82)&(np.abs(lat)>0.3)&(np.abs(lat)<0.62)&(fc_up>0.35)
        if boot:
            regions=[(lacez,M_('tongue',lace,0.8)),(col,M_('collar',accent,0.7)),(None,M_('upper',upper,0.45))]
        else:
            regions=[(lacez,M_('tongue',lace,0.8)),(toe|heel|col|side,M_('accent',accent,0.55)),(None,M_('upper',upper,0.5))]
        taken=np.zeros(len(F),bool)
        for fm,mt in regions:
            sel=~taken
            if fm is not None: sel&=fm
            if sel.any(): parts.append(Part(V,F[sel],src,mt,uv=np.zeros((len(V),2))))
            taken|=sel
        # laces: little bars across the tongue
        Vg=V.reshape(30,28,3)
        for t in np.linspace(0.45,0.74,4 if not boot else 6):
            i=int(round(t*29)); ring=Vg[i]; topi=np.argmax(ring[:,1]); p=ring[topi]
            w=uw(t)*0.42
            Vb,Fb=box(p+np.array([0,0.004,0]),(w,0.006,0.012))
            parts.append(Part(Vb,Fb,nearest_in(Vb,legm),M_('lace_'+('bar'),lace if not boot else '#2a2a2a',0.8),uv=np.zeros((len(Vb),2))))
    return parts

# ----------------------------------------------------------------- accessories
def surface_point(q,off):
    n=nearest(np.atleast_2d(q)); return P0[n]+NB[n]*off
def chain(id,color='#d9dde3',drop=0.075,r=0.0062,links=64,y0=1.40):
    neck=(HEADW>0.3)&(np.abs(Y-y0)<0.01)
    a=np.abs(X[neck]).max()*1.15; zc=Z[neck].mean(); bz=(Z[neck].max()-Z[neck].min())/2*1.25
    th=np.linspace(0,2*np.pi,96,endpoint=False)
    path=np.column_stack([a*np.sin(th),y0-drop*np.clip(np.cos(th),0,1)**1.6,zc+bz*np.cos(th)])
    path=surface_point(path,0.011)
    # smooth
    for _ in range(4): path=(np.roll(path,1,0)+path*2+np.roll(path,-1,0))/4
    geoms=[tube(path,r*0.45,6)]
    L=np.cumsum(np.r_[0,np.linalg.norm(np.diff(path,axis=0),axis=1)]); tot=L[-1]
    for k in range(links):
        s=tot*k/links; i=np.searchsorted(L,s)%len(path); c=path[i]; t=path[(i+1)%len(path)]-path[i-1]; t/=np.linalg.norm(t)
        V,F=torus_ring(c,np.cross(t,[0,0,1]) if k%2 else np.cross(t,[0,1,0]),r*0.95,r*0.42,10,5,radial0=t)
        geoms.append((V,F))
    V,F=merge(geoms)
    return [rigid(V,F,mat(f'LL_{id}',color,rough=0.25,metal=1.0))]
def wrist_ring(side,u,extra,thick,width=0.012):
    s=side; a=BP['lowerarm_'+s]; b=BP['hand_'+s]; t=u-1; c=a+(b-a)*t; ax=(b-a)/np.linalg.norm(b-a)
    near=(np.abs(ARMU-u)<0.03)&(SIDE==s)&(ARMW>0.5)
    R=np.percentile(ARMR[near],85)+extra
    return c,ax,R
def watch(id,side='l',band='#cfd4da',face='#f4f6f8'):
    c,ax,R=wrist_ring(side,1.88,0.004,0)
    V1,F1=torus_ring(c,ax,R+0.004,0.0065,28,8)
    out=np.array([1.0 if side=='l' else -1.0,0.3,0]); out-=ax*(out@ax); out/=np.linalg.norm(out)
    V2,F2=icosphere(c+out*(R+0.012),0.016,2,(1,1,1))
    # flatten the face along 'out'
    d=(V2-(c+out*(R+0.012)))@out; V2=V2-out[None]*d[:,None]*0.55
    return [rigid(V1,F1,mat(f'LL_{id}_band',band,rough=0.3,metal=1.0)),rigid(V2,F2,mat(f'LL_{id}_case',band,rough=0.25,metal=1.0))]
def bracelet(id,side='r',color='#d9dde3',thick=0.0045,u=1.9,extra=0.006):
    c,ax,R=wrist_ring(side,u,extra,0)
    V,F=torus_ring(c,ax,R,thick,28,6)
    return [rigid(V,F,mat(f'LL_{id}',color,rough=0.3,metal=1.0))]
def wristbands(id,color='#1e1e22'):
    parts=[]
    for s in 'lr':
        c,ax,R=wrist_ring(s,1.86,0.003,0)
        V,F=torus_ring(c,ax,R+0.002,0.011,28,10)
        V=V-ax*(((V-c)@ax)[:,None])*0.0  # keep
        d=(V-c)@ax; V=V+ax[None]*d[:,None]*0.9  # stretch into a band
        parts.append(rigid(V,F,mat(f'LL_{id}',color,rough=0.6)))
        # a stud
        out=np.array([1.0 if s=='l' else -1.0,0.2,0]); out-=ax*(out@ax); out/=np.linalg.norm(out)
        V2,F2=icosphere(c+out*(R+0.014),0.004,1)
        parts.append(rigid(V2,F2,mat(f'LL_{id}_stud','#d9dde3',rough=0.3,metal=1)))
    return parts
def ear_points():
    pts={}
    for s,sx in (('l',1),('r',-1)):
        sel=(HEADW>0.8)&(Y>1.45)&(Y<1.62)&(X*sx>0)
        i=np.argmax(np.abs(X)*sel); pts[s]=P0[i]
    return pts
def hoops(id,color='#d9dde3',R=0.03):
    parts=[]
    for s,p in ear_points().items():
        sx=1 if s=='l' else -1
        lobe=p+np.array([0.0,-0.03,0.0])
        sel=(HEADW>0.8)&(np.abs(Y-(p[1]-0.028))<0.012)&(X*sx>0)
        lobe=P0[np.argmax(np.abs(X)*sel)]
        c=lobe+np.array([0.004*sx,-R+0.002,0.0])
        V,F=torus_ring(c,np.array([1.0,0,0]),R,0.0022,32,6)
        parts.append(Part(V,F,np.full(len(V),np.argmax((HEADW>0.95)*(Y>1.5)*(np.abs(X-lobe[0])<0.03)*(np.abs(Z-lobe[2])<0.03))),mat(f'LL_{id}',color,rough=0.2,metal=1),uv=np.zeros((len(V),2))))
    return parts
def studs(id,color='#e8ecf2'):
    parts=[]
    for s,p in ear_points().items():
        sx=1 if s=='l' else -1
        sel=(HEADW>0.8)&(np.abs(Y-(p[1]-0.028))<0.012)&(X*sx>0)
        lobe=P0[np.argmax(np.abs(X)*sel)]
        V,F=icosphere(lobe+np.array([0.004*sx,0,0.002]),0.0045,1)
        hv=np.argmax((HEADW>0.95)*(Y>1.5)*(np.abs(X-lobe[0])<0.03)*(np.abs(Z-lobe[2])<0.03))
        parts.append(Part(V,F,np.full(len(V),hv),mat(f'LL_{id}',color,rough=0.15,metal=1),uv=np.zeros((len(V),2))))
    return parts

# ----------------------------------------------------------------- hair (stylized coils)
def hairline(z):
    return np.interp(z,[-0.2,-0.03,0.03,0.07,0.3],[1.49,1.50,1.548,1.600,1.600])
def scalp_mask():
    m=(HEADW>0.8)&(Y>hairline(Z))
    m&=~((np.abs(X)>0.058)&(Y<1.556)&(Z>-0.045)&(Z<0.045))
    return m
def coil_hair(id,color='#141010',seed=3,crown_front=1.615,lift=0.018,r=0.0145):
    """Cartoony coily top over a short fade. The fade is a thin shell on the scalp; coils are low-poly blobs."""
    rng=np.random.default_rng(seed)
    scalp=scalp_mask()
    fade=shell(scalp,0.0028,mat(f'Hair_{id}_fade','#1d1816',rough=1.0)); smooth_hems(fade)
    crown=scalp&(Y>hairline(Z)+0.012)&(np.abs(X)<0.076)
    idx=np.where(crown)[0]; idx=idx[np.unique(WELD[idx],return_index=True)[1]]
    geoms=[];src=[]
    for i in idx:
        for layer in range(1):
            h=HS*(lift*0.8+0.012*ss(1.60,1.66,Y[i]))
            c=P0[i]+NB[i]*h+rng.normal(0,0.0035,3)
            V,F=icosphere(c,HS*r*(0.8+0.4*rng.random()),1,(1,0.9,1)); geoms.append((V,F)); src+=[i]*len(V)
    V,F=merge(geoms)
    top=Part(V,F,np.array(src),mat(f'Hair_{id}',color,rough=0.85),uv=np.zeros((len(V),2)))
    return [fade,top]

def goatee(id,color='#1a1412'):
    chin=(HEADW>0.9)&(Z>0.09)&(Y>1.456)&(Y<1.474)&(np.abs(X)<0.011)
    stache=(HEADW>0.9)&(Z>0.11)&(np.abs(Y-1.496)<0.0042)&(np.abs(X)<0.024)
    soul=(HEADW>0.9)&(Z>0.1)&(Y>1.476)&(Y<1.484)&(np.abs(X)<0.008)
    m=chin|stache|soul
    p=shell(m,0.0022,mat(f'Hair_{id}',color,rough=1.0)); smooth_hems(p,iters=10)
    return [p]

# ----------------------------------------------------------------- more pieces
HEAD_V=int(np.argmax((HEADW>0.98)*(Y>1.6)*(np.abs(X)<0.01)*(Z>0.05)))   # forehead vertex (rigid anchor)
def toon_rigid(V):
    return toon.deform_rigid(np.asarray(V,float)) if TOON else np.asarray(V,float)
HS=(toon.HEAD_S if TOON else 1.0)
def head_rigid(V,F,m,uv=None,orig=True):
    if orig: V=toon_rigid(V)
    return Part(V,F,np.full(len(V),HEAD_V),m,uv=uv if uv is not None else np.zeros((len(V),2)))
def sunglasses(id,frame='#141416',lens='#1b1d24'):
    parts=[]
    geoms=[]
    for sx in (-1,1):
        V,F=icosphere(np.array([sx*0.032,1.553,0.148]),1.0,2,(0.024,0.017,0.006))
        geoms.append((V,F))
    V,F=merge(geoms); parts.append(head_rigid(V,F,mat(f'LL_{id}_lens',lens,rough=0.08,metal=0.4)))
    fr=[]
    for sx in (-1,1):
        fr.append(torus_ring(np.array([sx*0.032,1.553,0.149]),np.array([0,0,1.0]),1.0,0.0022,28,6))
    V,F=merge(fr)
    # squash rings to the lens oval
    for k in range(2):
        pass
    V=V.copy(); cx=np.sign(V[:,0])*0.032; V[:,0]=cx+(V[:,0]-cx)*0.0255; V[:,1]=1.553+(V[:,1]-1.553)*0.0185
    Vb,Fb=tube([[-0.009,1.558,0.152],[0,1.561,0.153],[0.009,1.558,0.152]],0.0022,6,closed=False)
    Va,Fa=tube([[0.057,1.556,0.145],[0.071,1.558,0.11],[0.074,1.558,0.03],[0.07,1.55,-0.0]],0.002,6,closed=False)
    Vc,Fc=tube([[-0.057,1.556,0.145],[-0.071,1.558,0.11],[-0.074,1.558,0.03],[-0.07,1.55,-0.0]],0.002,6,closed=False)
    V,F=merge([(V,F),(Vb,Fb),(Va,Fa),(Vc,Fc)])
    parts.append(head_rigid(V,F,mat(f'LL_{id}_frame',frame,rough=0.4)))
    return parts
def beanie(id,color='#1c1c20'):
    m=(HEADW>0.8)&(Y>1.565)
    m&=~((Z>0.05)&(Y<1.605))
    off=0.022+0.012*ss(1.62,1.68,Y)
    cuff=(FY<1.605)
    return shell_split(m,off,[(cuff,mat(f'LL_{id}_cuff',color,rough=1.0)),(None,mat(f'LL_{id}',color,rough=1.0))],hem_r=0.007)
def snapback(id,color='#1c1c20',brim_color='#1c1c20',logo=None):
    m=(HEADW>0.8)&(Y>1.585)&~((Z>0.06)&(Y<1.615))
    off=0.02+0.01*ss(1.6,1.68,Y)
    parts=shell_split(m,off,[(None,mat(f'LL_{id}',color,rough=0.85))],hem_r=0.005)
    # brim: curved plate in front, tilted down a little
    V=[];F=[]; nu,nv=18,5
    for i in range(nu+1):
        a=-0.95+1.9*i/nu
        for k in range(nv+1):
            r=0.085+0.075*k/nv
            V.append([np.sin(a)*r*0.95,1.606-0.022*(k/nv)-0.004*(1-np.cos(a)),0.03+np.cos(a)*r])
    for i in range(nu):
        for k in range(nv):
            a0=i*(nv+1)+k; a1=a0+1; b0=(i+1)*(nv+1)+k; b1=b0+1; F+=[[a0,b0,b1],[a0,b1,a1]]
    V=np.array(V); F=np.array(F)
    th=np.vstack([V,V-np.array([0,0.006,0])]); FF=np.vstack([F,F[:,::-1]+len(V)])
    # side walls of the brim
    nn=nv+1
    for i in range(nu):
        for k in (0,nv):
            a0=i*nn+k; b0=(i+1)*nn+k; FF=np.vstack([FF,[[a0,b0,b0+len(V)],[a0,b0+len(V),a0+len(V)]]])
    parts.append(head_rigid(th,FF,mat(f'LL_{id}_brim',brim_color,rough=0.8)))
    top=int(np.argmax(np.where(m,P0[:,1],-9))); bc=P0[top]+NB[top]*(off[top]+0.004)
    V,F=icosphere(bc,0.007,1); parts.append(head_rigid(V,F,mat(f'LL_{id}_button',color,rough=0.8),orig=False))
    if logo:
        # flat front patch on the crown
        c=np.array([0,1.645,0.125])
        V=np.array([[-0.034,-0.022,0],[0.034,-0.022,0],[0.034,0.022,0],[-0.034,0.022,0]])
        tilt=np.deg2rad(-18); R=np.array([[1,0,0],[0,np.cos(tilt),-np.sin(tilt)],[0,np.sin(tilt),np.cos(tilt)]])
        n=nearest(toon_rigid(c[None]))[0]; base=P0[n]+NB[n]*(off[n]+0.005)
        V=(V*HS)@R.T+base
        parts.append(head_rigid(V,np.array([[0,1,2],[0,2,3]]),orig=False,m=mat(f'LL_{id}_logo','#ffffff',rough=0.6,tex='tex/logo_mark.png',blend=True),uv=np.array([[0,1],[1,1],[1,0],[0,0]])))
    return parts
def logo_necklace(id,color='#d9dde3'):
    parts=chain(id+'_chain',color,drop=0.11,r=0.0028,links=80,y0=1.405)
    # pendant: Friendr mark disc pair hanging at the front
    neck=(HEADW>0.3)&(np.abs(Y-1.405)<0.01); zc=Z[neck].mean()
    n=nearest(np.array([[0,1.275,0.2]]))[0]; c=P0[n]+NB[n]*0.03
    V=np.array([[-0.024,-0.017,0],[0.024,-0.017,0],[0.024,0.017,0],[-0.024,0.017,0]])+c
    parts.append(rigid(V,np.array([[0,1,2],[0,2,3]]),mat(f'LL_{id}_mark','#ffffff',rough=0.3,tex='tex/logo_mark.png',blend=True),uv=np.array([[0,1],[1,1],[1,0],[0,0]])))
    Vb,Fb=box(c-np.array([0,0,0.003]),(0.05,0.036,0.004)); 
    return parts
def waist_chain(id,color='#cfd4da',side=1):
    # drapes from the front belt loop to the back pocket on one hip
    a=np.array([side*0.11,0.93,0.12]); b=np.array([side*0.15,0.93,-0.10])
    pts=[]
    for t in np.linspace(0,1,40):
        p=a+(b-a)*t; p[1]-=0.17*np.sin(np.pi*t); pts.append(p)
    pts=np.array(pts)
    # push to the pants surface
    n=nearest(pts); out=P0[n]+NB[n]*0.032
    pts=np.where((((pts-P0[n])*NB[n]).sum(1)<0.032)[:,None],out,pts)
    for _ in range(3): pts[1:-1]=(pts[:-2]+pts[1:-1]*2+pts[2:])/4
    geoms=[]
    for k in range(len(pts)-1):
        t=pts[k+1]-pts[k]
        if np.linalg.norm(t)<1e-4: continue
        c=(pts[k]+pts[k+1])/2
        geoms.append(torus_ring(c,np.cross(t,[0,0,1]) if k%2 else np.cross(t,[1,0,0]),0.0055,0.0018,10,5,radial0=t/np.linalg.norm(t)))
    V,F=merge(geoms)
    src=nearest_in(np.column_stack([V[:,0]*0.9,np.maximum(V[:,1],0.86),V[:,2]]),(GR['pelvis']+GR['thigh_l']+GR['thigh_r'])>0.5)
    return [Part(V,F,src,mat(f'LL_{id}',color,rough=0.25,metal=1),uv=np.zeros((len(V),2)))]
def sports_top(id,color):
    ax=np.abs(X)
    m=(HEADW<0.35)&(LEGW<0.5)&(ARMW<0.45)&(Y>1.10)&(Y<1.43)
    m&=~((Z>0.0)&(Y>1.27+0.06*ss(0.02,0.08,ax))&~((ax>0.05)&(ax<0.10)))
    m&=~((Z<=0.0)&(Y>1.25)&~((ax<0.07)))
    m&=~((ax>0.11)&(Y>1.22))
    off=0.006+0.014*CHEST
    return shell_split(m,off,[((FY<1.13),mat(f'LL_{id}_band',color,rough=0.9)),(None,mat(f'LL_{id}',color,rough=0.55))],hem_r=0.004)
def plaid(P,c1='#b3202a',c2='#151515',period=0.07):
    t1=(np.abs(((P[:,1])/period)%1-0.5)<0.18).astype(float)
    t2=(np.abs(((P[:,0]+P[:,2]*0.7)/period)%1-0.5)<0.18).astype(float)
    a=np.array(hex2lin(c1)[:3]); b=np.array(hex2lin(c2)[:3])
    k=np.clip(t1*0.55+t2*0.55,0,1)[:,None]
    return a*(1-k)+b*k
def camo(P,cols=('#4b5233','#7a6a45','#2d2a22','#5d6b3a')):
    f=np.sin(P[:,0]*61+np.sin(P[:,1]*37)*2)+np.sin(P[:,1]*43+P[:,2]*29)+np.sin(P[:,2]*53+P[:,0]*31+1.7)
    q=np.digitize(f,[-0.9,0.0,0.8])
    C=np.array([hex2lin(c)[:3] for c in cols])
    return C[q]
def denim_tint(P):
    return np.ones((len(P),3))

def curly_long_hair(id,color='#141010',voxel=0.037,r=0.027,seed=7,guide='src/hair_long01.glb',ymin=1.0):
    """Cartoony long curls: low-poly curl blobs scattered over the CC0 long-hair volume, skinned like it."""
    import glb as G2
    g=G2.GLB(guide); p=g.j['meshes'][0]['primitives'][0]; A=p['attributes']
    HP=g.acc(A['POSITION']); HN=g.acc(A['NORMAL']); HJ=g.acc(A['JOINTS_0']).astype(np.int64); HW=g.acc(A['WEIGHTS_0'])
    names=g.j['meshes'][0]['extras']['targetNames']; HT={n:g.acc(t['POSITION']) for n,t in zip(names,p['targets']) if n in KEEP}
    HF=np.ones(len(HP))
    if TOON:
        hw=toon.headw(HJ,HW); fac=toon.factors(HP,hw)
        HT={n:toon.deform_delta(HP,hw,n,T,fac)*(np.abs(T).sum(1)>0)[:,None] for n,T in HT.items()}
        HP=toon.deform(HP,hw); HF=fac[1]
    rng=np.random.default_rng(seed)
    keep=HP[:,1]>ymin
    vk=np.floor(HP/voxel).astype(np.int64); vk[~keep]=-999999
    _,first=np.unique(vk,axis=0,return_index=True); first=[i for i in first if keep[i]]
    geoms=[];src=[]
    for i in first:
        c=HP[i]+HN[i]*0.006+rng.normal(0,0.003,3)
        rr=r*(0.75+0.5*rng.random())*(0.85 if HP[i,1]>1.5 else 1.0)
        V,F=icosphere(c,rr,1,(1,0.85+0.3*rng.random(),1)); geoms.append((V,F)); src+=[i]*len(V)
    V,F=merge(geoms); src=np.array(src)
    part=Part(V,F,np.zeros(len(V),np.int64),mat(f'Hair_{id}',color,rough=0.85),uv=np.zeros((len(V),2)),deltas={t:HT[t][src] for t in KEEP})
    part.J=HJ[src]; part.W=HW[src]
    cap=shell(scalp_mask_long(),0.004,mat(f'Hair_{id}_cap',color,rough=1.0)); smooth_hems(cap)
    return [cap,part]
def scalp_mask_long():
    hl=np.interp(Z,[-0.2,-0.03,0.03,0.07,0.3],[1.47,1.49,1.55,1.605,1.605])
    m=(HEADW>0.8)&(Y>hl)
    m&=~((np.abs(X)>0.058)&(Y<1.556)&(Z>-0.045)&(Z<0.045))
    return m
