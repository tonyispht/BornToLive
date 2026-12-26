#!/usr/bin/env python3
"""Paints the jungle's foliage atlas and its tiling ground, bark and rock. Everything here is drawn by this script."""
import numpy as np, cv2, sys, math, io
from PIL import Image
OUT=sys.argv[1]; SS=2; N=2048; rng=np.random.default_rng(7); U=lambda a,b:float(rng.uniform(a,b))
def lin(h):
    c=np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
    if c[1]>c[0]*1.05 and c[1]>c[2]: l=c@[.3,.59,.11]; c=l+(c-l)*.74; c=c*np.array([.93,.98,.98])   # foliage, not paint
    return c
def mix(a,b,t): return a+(b-a)*t
def ss(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def noise(h,w,f,oct=4,tile=False,seed=0):
    r=np.random.default_rng(seed); out=np.zeros((h,w)); amp=1; tot=0
    for o in range(oct):
        gh,gw=max(2,int(f*2**o*h/w)),max(2,int(f*2**o)); g=r.random((gh,gw)); g=np.pad(g,((0,3),(0,3)),mode='wrap')
        y=np.arange(h)/h*gh; x=np.arange(w)/w*gw; yi=y.astype(int); xi=x.astype(int); fy=(y-yi)[:,None]; fx=(x-xi)[None]; fy=fy*fy*(3-2*fy); fx=fx*fx*(3-2*fx)
        a=g[yi][:,xi]; b=g[yi][:,xi+1]; c=g[yi+1][:,xi]; d=g[yi+1][:,xi+1]; out+=amp*((a*(1-fx)+b*fx)*(1-fy)+(c*(1-fx)+d*fx)*fy); tot+=amp; amp*=.5
    return out/tot
class Cell:
    def __init__(s,w,h):
        s.w,s.h=w*SS,h*SS; s.C=np.zeros((s.h,s.w,3)); s.A=np.zeros((s.h,s.w)); s.N=np.zeros((s.h,s.w,2)); s.T=np.zeros((s.h,s.w)); s.O=np.ones((s.h,s.w)); s.nz=noise(s.h,s.w,9,5,seed=w+h); s.nf=noise(s.h,s.w,s.w/7,3,seed=w+h+1); s.nm=noise(s.h,s.w,s.w/60,4,seed=w+h+2)
    def leaf(s,x,y,ang,L,W,prof,c0,c1,veins=0,slant=.6,rib=.035,bend=0.,tilt=0.,lobes=0,holes=0,dome=.5,vs=.5,gloss=0,rag=0,shade=.35,vein_c=None,tr=1.,edge=None):
        """base (x,y) from the bottom-left in cell units; ang from straight up, clockwise"""
        x*=SS;y=s.h-y*SS;L*=SS;W*=SS; R=L+W; x0,x1=int(max(0,x-R)),int(min(s.w,x+R)); y0,y1=int(max(0,y-R)),int(min(s.h,y+R))
        if x1<=x0 or y1<=y0: return
        yy,xx=np.mgrid[y0:y1,x0:x1]; dx=xx-x;dy=yy-y; sa,ca=math.sin(ang),math.cos(ang); u=dx*sa-dy*ca; v=dx*ca+dy*sa
        if abs(bend)>1e-3: k=bend/L; r=1/k; th=np.arctan2(u*np.sign(r),(r-v)*np.sign(r)); t=th/k/L; q=(r-np.hypot(u,r-v)*np.sign(r)); 
        else: t=u/L;q=v
        a,b=prof; tc=np.clip(t,1e-4,1-1e-4); pk=(a/(a+b))**a*(b/(a+b))**b; hw=W*.5*(tc**a*(1-tc)**b)/pk
        if lobes: hw=hw*(.42+.58*np.abs(np.sin(np.pi*(tc*lobes+np.abs(q)/W*.4)))**.55)
        if rag: j=noise(1,512,rag,2,seed=int(L*7+x))[0]; hw=hw*(1-.0*j[(tc*511).astype(int)])
        S=q/np.maximum(hw,1e-3); m=np.clip((hw-np.abs(q))+.5,0,1)*((t>0)&(t<1))
        aS=np.abs(S)
        if holes:
            ph=tc*holes-aS*.55; f=ph-np.floor(ph); cut=(aS>.42)&(f<.2*ss(.42,1.,aS)+.05)&(tc>.12)&(tc<.93); m=m*(~cut)
            hl=(np.abs(aS-.28)<.07)&(np.abs(f-.5)<.13)&(tc>.2)&(tc<.8); m=m*(~hl)
        if rag:
            for _ in range(rag): tt=U(.2,.9); sd=1 if U(0,1)>.5 else -1; m=m*(~((S*sd>U(.25,.7))&(np.abs(tc-tt-aS*slant*.12)<.004+.006*aS)))
        if not m.any(): return
        base=mix(c0,c1,ss(0,1,tc)[...,None]); n=s.nz[y0:y1,x0:x1]; fn=s.nf[y0:y1,x0:x1]; md=s.nm[y0:y1,x0:x1]; big=min(1,W/60); base=base*((.72+.56*fn*(.4+.6*big)+(.17*(1-big)))*(1+1.1*(md-.5)))[...,None]; base=mix(base,base*np.array([1.5,1.12,.7]),(ss(.52,.75,md)*.55)[...,None])
        ribw=rib*(1.25-tc); mid=np.exp(-(S/ np.maximum(ribw*W/np.maximum(hw*2,1),.02))**2); vn=0; dvn=0
        if veins: ph=(tc-aS*slant/ max(L/W,1)*1.)*veins; f=ph-np.floor(ph); vn=np.exp(-((f-.5)/.09)**2)*(1-mid)*ss(1.05,.8,aS); base=base*(1-.10*np.cos(2*np.pi*f)[...,None]*vs*1.5)
        vc=vein_c if vein_c is not None else mix(c1,np.array([.72,.8,.42]),.55); base=mix(base,vc,(np.clip(mid*.85+vn*vs*.35,0,1))[...,None])
        if edge is not None: base=mix(base,edge,(ss(.78,1.,aS)*.7)[...,None])
        if tr>.5 and edge is None: wear=ss(.62,.86,md*.62+.30*ss(.55,1.,aS)*fn+.34*ss(.80,1.,tc)+.12*fn); base=mix(base,np.array([.34,.24,.11])*(.6+.7*fn)[...,None],(wear*.8)[...,None]); base=base*(1-.35*ss(.70,.80,fn)*big)[...,None]
        base=base*(1-shade*ss(.25,.0,tc))[...,None]
        # relief: a folded, quilted blade
        nx=S*dome*1.1-np.sign(S)*.28*(1-mid)+0; ny=np.zeros_like(nx)
        if veins: g=np.sin(2*np.pi*f)*.38*vs; ny=ny+g; nx=nx+np.sign(S)*g*slant*.6
        nx=nx+tilt+(fn-.5)*.35*big; X=nx*ca+ny*sa; Y=nx*sa-ny*ca   # to image axes, y down
        tcks=tr*(1-.75*mid-.25*vn*vs)
        # soft contact shadow under this leaf
        sh=cv2.GaussianBlur(m.astype(np.float32),(0,0),max(1.5,W*.07)); o=int(W*.05)+1; sh=np.roll(sh,(o,o//2),(0,1)); s.O[y0:y1,x0:x1]*=1-.42*sh*(1-m)
        M=m[...,None]; s.C[y0:y1,x0:x1]=mix(s.C[y0:y1,x0:x1],base,M); s.N[y0:y1,x0:x1]=mix(s.N[y0:y1,x0:x1],np.stack([X,-Y],-1),M); s.T[y0:y1,x0:x1]=mix(s.T[y0:y1,x0:x1],tcks,m); s.O[y0:y1,x0:x1]=mix(s.O[y0:y1,x0:x1],np.ones_like(m),m); s.A[y0:y1,x0:x1]=np.maximum(s.A[y0:y1,x0:x1],m)
    def stem(s,pts,w0,w1,c):
        P=np.array(pts,float); T=np.linspace(0,1,len(P)); K=np.linspace(0,1,160); X=np.interp(K,T,P[:,0])*SS; Y=s.h-np.interp(K,T,P[:,1])*SS
        if len(P)>2: X=cv2.GaussianBlur(np.r_[[X[0]]*12,X,[X[-1]]*12][None].astype(np.float32),(0,0),6)[0][12:-12]
        for i in range(159):
            w=max(1,(w0+(w1-w0)*K[i])*SS); m=np.zeros((s.h,s.w),np.uint8) if False else None
            p0=(int(X[i]*16),int(Y[i]*16)); p1=(int(X[i+1]*16),int(Y[i+1]*16)); 
            for A,val in((s.C,c*(.8+.4*s.nz[min(s.h-1,max(0,int(Y[i]))),min(s.w-1,max(0,int(X[i])))])),): cv2.line(A,p0,p1,tuple(float(q) for q in val),int(round(w)),cv2.LINE_AA,4)
            cv2.line(s.A,p0,p1,1.,int(round(w)),cv2.LINE_AA,4); cv2.line(s.T,p0,p1,.15,int(round(w)),cv2.LINE_AA,4); cv2.line(s.O,p0,p1,1.,int(round(w)),cv2.LINE_AA,4); cv2.line(s.N,p0,p1,(0.,0.),int(round(w)),cv2.LINE_AA,4)
    def spots(s,n,cols,r):
        for _ in range(n): c=cols[int(U(0,len(cols)))]; x,y=int(U(0,s.w)),int(U(0,s.h)); q=max(1,int(U(.4,1)**3*r*SS)); m=np.zeros((q*4+1,q*4+1),np.float32); cv2.ellipse(m,(q*2,q*2),(q,int(q*U(.5,1))),U(0,180),0,360,1,-1,cv2.LINE_AA); m=cv2.GaussianBlur(m,(0,0),max(.6,q*.25)); y0,x0=y-q*2,x-q*2; Y0,X0=max(0,y0),max(0,x0); Y1,X1=min(s.h,y0+q*4+1),min(s.w,x0+q*4+1); k=m[Y0-y0:Y1-y0,X0-x0:X1-x0]*c[3]; s.C[Y0:Y1,X0:X1]=mix(s.C[Y0:Y1,X0:X1],np.array(c[:3]),k[...,None])
    def out(s):
        A=np.clip(s.A,0,1); k=cv2.resize(A,(s.w//SS,s.h//SS),interpolation=cv2.INTER_AREA); pr=lambda X:cv2.resize((X*(A[...,None] if X.ndim==3 else A)).astype(np.float32),(s.w//SS,s.h//SS),interpolation=cv2.INTER_AREA)
        d=np.maximum(k,1e-3); C=pr(s.C*s.O[...,None])/d[...,None]; Nn=pr(s.N)/d[...,None]; T=pr(s.T*s.O)/d
        # colour bleeds outward so distant leaves keep clean edges
        for F in (C,Nn): 
            M=(k>.5).astype(np.float32); acc=F*M[...,None]; w=M.copy()
            for sg in(2,6,18,60): a2=cv2.GaussianBlur((F*M[...,None]).astype(np.float32),(0,0),sg); w2=cv2.GaussianBlur(M,(0,0),sg); fill=a2/np.maximum(w2,1e-4)[...,None]; z=(w<.01)&(w2>.002); acc[z]=fill[z]; w[z]=1
            z=w<.01; acc[z]=F[M>.5].mean(0) if (M>.5).any() else 0; F[:]=acc
        return np.clip(C,0,1),k,np.clip(Nn,-1,1),np.clip(T,0,1)
G=lambda *a:[lin(x) for x in a]
atlas=np.zeros((N,N,4)); nrm=np.zeros((N,N,3)); nrm[...,:2]=.5
def put(c,x,y):
    C,A,Nn,T=c.out(); h,w=A.shape; atlas[y:y+h,x:x+w,:3]=C; atlas[y:y+h,x:x+w,3]=A; nrm[y:y+h,x:x+w,:2]=Nn*.5+.5; nrm[y:y+h,x:x+w,2]=T
blem=[(.10,.09,.03,.55),(.45,.42,.12,.35),(.30,.20,.07,.6),(.06,.14,.04,.35)]
# ---- row 1, 1024 tall
c=Cell(512,1024); g=G('#1f4a17','#3f7d22'); c.leaf(256,6,0,1010,440,(.42,.36),g[0],g[1],veins=62,slant=.55,rib=.04,rag=7,vs=.9,dome=.35); c.spots(90,blem,5); put(c,0,0)      # banana
c=Cell(512,1024)                                                                                                                                                             # pinnate palm frond
for side_first in (0,1):
    pass
n=54
for i in range(n):
    t=i/(n-1); y=70+t*880; l=250*math.sin(math.pi*(.17+.74*t))**.8*U(.93,1.05)
    for sd in(-1,1): a=sd*(1.22-.82*t**1.3+U(-.07,.07)); g=mix(lin('#1c4719'),lin('#336b20'),U(0,1)); c.leaf(256+sd*3,y+U(-4,4),a,l,21+U(-2,3),(.3,.75),g*U(.8,1.05),mix(g,lin('#6d9a35'),.45),veins=0,rib=.09,bend=sd*U(.15,.42),dome=.6,tilt=U(-.25,.25))
c.stem([(256,0),(256,500),(256,985)],8,2.5,lin('#5d7a2a')); c.spots(40,blem,4); put(c,512,0)
c=Cell(512,1024); n=44                                                                                                                                                       # fern
for i in range(n):
    t=i/(n-1); y=60+t*930; l=235*(1-t)**.72*ss(-.12,.16,t)+8; 
    for sd in(-1,1): g=mix(lin('#285a1c'),lin('#4b8a28'),U(0,1)); c.leaf(256,y+U(-3,3),sd*(1.36-.42*t+U(-.05,.05)),float(l),float(l*.2+7),(.12,.62),g*.85,mix(g,lin('#86b03e'),.4),lobes=max(4,int(l/11)),rib=.05,bend=-sd*.28,dome=.4,tilt=U(-.2,.2))
c.stem([(256,0),(256,1000)],6,1.5,lin('#4a5f22')); put(c,1024,0)
c=Cell(256,1024); X=[128+26*math.sin(k*.9)+10*math.sin(k*2.3) for k in range(12)]; Y=[1020-k*92 for k in range(12)]; c.stem(list(zip(X,Y)),5,3,lin('#4c4524'))              # leafy hanging vine
for i in range(74):
    t=U(0,1); k=t*11; x=np.interp(k,range(12),X); y=1010-t*990; g=mix(lin('#23501c'),lin('#5c9430'),U(0,1)**1.3); c.leaf(float(x),y,U(-2.4,2.4)+math.pi*0+ (math.pi if U(0,1)<.65 else 0)+U(-.4,.4),U(34,72),U(22,44),(.45,.75),g*.8,g*1.1,veins=9,slant=.5,rib=.06,vs=.6,tilt=U(-.4,.4),bend=U(-.4,.4))
put(c,1536,0)
c=Cell(256,1024)                                                                                                                                                             # strap leaves, grass
for x,l,w,b in((44,980,46,.10),(120,1000,60,-.08),(204,960,52,.07)): g=mix(lin('#2c5a1b'),lin('#4d8327'),U(0,1)); c.leaf(x,4,0,l,w,(.16,.5),g*.75,mix(g,lin('#a4b850'),.4),veins=0,rib=.12,dome=.7,bend=b)
put(c,1792,0)
# ---- row 2, 512 cells
c=Cell(512,512); g=G('#1a4a1c','#2f7426'); c.leaf(256,4,0,500,300,(.5,.62),g[0],g[1],veins=24,slant=.95,rib=.05,vs=1.,dome=.55,vein_c=lin('#8fb95a')); c.spots(26,blem,4); put(c,0,1024)       # calathea
c=Cell(512,512)                                                                                                                                                              # fan palm
for i in range(23): a=(i-11)/11*1.95; g=mix(lin('#1f4f1c'),lin('#3e7d25'),U(0,1)); c.leaf(256,150,a,(318-78*(abs(i-11)/11)**.8)*U(.95,1.02),32,(.42,.62),g*.85,mix(g,lin('#7fa53c'),.35),rib=.1,dome=.9,bend=U(-.12,.12),tilt=(-1)**i*.25)
c.stem([(256,0),(256,160)],7,6,lin('#5a7029')); put(c,512,1024)
def branch(c,n,smin,smax,w,cols,spread=1.,twig='#4a3b22'):
    c.stem([(256,0),(250,150),(262,300),(256,430)],7,2,lin(twig)); T=[]
    for i in range(11): sd=(-1)**i; y=50+i*36; L=U(120,215)*(1-.35*i/11); a=sd*U(.6,1.15); T.append((256,y,a,L)); c.stem([(256,y),(256+math.sin(a)*L,y+math.cos(a)*L)],3,1,lin(twig))
    T.append((256,60,0,400))
    for i in range(n): b=T[int(U(0,len(T)))]; q=U(.12,1.03)*b[3]; x=b[0]+math.sin(b[2])*q; y=b[1]+math.cos(b[2])*q; k=i/n; g=mix(cols[0],cols[1],U(0,1)); g=mix(g,cols[2],max(0,U(-.9,1)))*(.55+.5*k); c.leaf(x,y,b[2]+U(-1.25,1.25)*spread,U(smin,smax),U(w*.75,w*1.2),(.5,.72),g*.9,g*1.12,veins=10,slant=.6,rib=.06,vs=.5,tilt=U(-.5,.5),bend=U(-.4,.4))
c=Cell(512,512); branch(c,190,44,74,30,G('#1d4a18','#37721f','#7ba235')); put(c,1024,1024)                                                                                 # canopy, broad
c=Cell(512,512); branch(c,150,64,112,22,G('#23501a','#437c22','#9db446'),.8); put(c,1536,1024)                                                                             # canopy, slender
c=Cell(512,512); g=G('#1b4b1d','#2f7527'); c.leaf(256,10,0,492,470,(.42,.55),g[0],g[1],veins=11,slant=1.,rib=.045,holes=11,vs=.9,dome=.5,vein_c=lin('#7fae52')); c.spots(16,blem,4); put(c,0,1536)   # monstera
c=Cell(512,512)                                                                                                                                                              # low leafy cover
for i in range(80): a=U(-1.5,1.5); r=U(20,205)*(1-.25*abs(a)); k=i/80; g=mix(lin('#1f4c19'),lin('#4d8a2a'),U(0,1)**1.2)*(.6+.5*k); c.leaf(256+math.sin(a)*r,30+math.cos(a)*r*1.25,a*.9+U(-.8,.8),U(60,110),U(30,52),(.48,.7),g*.85,g*1.12,veins=9,slant=.7,rib=.06,vs=.7,tilt=U(-.4,.4),bend=U(-.4,.4))
for i in range(12): a=U(-1,1); c.stem([(256,0),(256+math.sin(a)*160,60+math.cos(a)*170)],3,1.4,lin('#3d5a20'))
put(c,512,1536)
c=Cell(256,512); c.stem([(128,0),(120,250),(134,500)],7,4,lin('#7d1f16'))                                                                                                   # heliconia bracts
for i in range(9): y=90+i*44; sd=(-1)**i; g=lin('#c22516')*U(.85,1.1); c.leaf(126,y,sd*(1.02-.06*i),120-i*6,38,(.28,.85),g,mix(g,lin('#f2a02a'),.55),rib=.16,dome=.9,bend=-sd*.55,vein_c=lin('#8c1510'),shade=.25,edge=lin('#e9b13a'))
put(c,1024,1536)
c=Cell(256,512)                                                                                                                                                              # small violet flowers
for i in range(9): a=U(-.5,.5); L=U(200,430); x=128+math.sin(a)*L*.4; c.stem([(128,0),(128+(x-128)*.4,L*.5),(x,L)],3,2,lin('#3f6a24'))
for i in range(15):
    a=U(-.55,.55); L=U(190,450); x=128+math.sin(a)*L*.42; col=mix(lin('#a03bb0'),lin('#d873c4'),U(0,1))
    for k in range(5): c.leaf(x,L,k*1.2566+U(-.2,.2),U(24,34),U(17,24),(.55,.4),col*.8,col*1.1,rib=.05,dome=.5,shade=.1,vein_c=col*.6)
    c.leaf(x,L-3,0,8,8,(.5,.5),lin('#f0c93c'),lin('#f0c93c'),rib=.01)
for i in range(16): c.leaf(128+U(-20,20),U(0,60),U(-1.3,1.3),U(70,130),U(14,24),(.4,.7),lin('#2c5d1c'),lin('#5a9430'),rib=.08)
put(c,1280,1536)
c=Cell(512,512)                                                                                                                                                              # curtain of thin hanging roots and moss
for i in range(66): x=U(14,498); L=U(150,505)**1.0; col=mix(lin('#4d4a20'),lin('#8c8a3a'),U(0,1))*U(.7,1.1); P=[(x+U(-1,1)*(3+k*1.6),510-L*k/9) for k in range(10)]; c.stem(P,U(1.6,3.6),.9,col)
for i in range(150): x=U(10,500); y=U(60,500); c.leaf(x,y,math.pi+U(-.5,.5),U(14,30),U(5,9),(.4,.7),lin('#4f6a22'),lin('#9aa83e'),rib=.1)
put(c,1536,1536)
for sx in(512,1024,1536):   # keep neighbours from bleeding into each other
    pass
q=Image.fromarray((np.clip(atlas,0,1)*255+.5).astype(np.uint8)); q.save(OUT+'/leaves.png'); Image.fromarray((np.clip(nrm,0,1)*255+.5).astype(np.uint8)).save(OUT+'/leaves_n.png')
# ================= tiling surfaces, height in alpha
T=1024
def stamp(C,Hh,x,y,mask,col,h,rough=0):
    k=mask.shape[0]; ys=(np.arange(k)+y-k//2)%T; xs=(np.arange(k)+x-k//2)%T; I=np.ix_(ys,xs); m=mask[...,None]; C[I]=C[I]*(1-m)+col*m; Hh[I]=Hh[I]*(1-mask)+h*mask
def shadow(C,x,y,mask,k0): k=mask.shape[0]; ys=(np.arange(k)+y-k//2+3)%T; xs=(np.arange(k)+x-k//2+2)%T; I=np.ix_(ys,xs); C[I]*=(1-k0*mask[...,None])
def leafmask(L,W,a):
    k=int(L*1.3)|1; yy,xx=np.mgrid[:k,:k]-k//2; u=xx*math.cos(a)+yy*math.sin(a); v=-xx*math.sin(a)+yy*math.cos(a)+.0; t=u/L+.5; tc=np.clip(t,1e-3,1-1e-3); hw=W*.5*(tc**.5*(1-tc)**.7)/.43; m=np.clip(hw-np.abs(v)+.5,0,1)*((t>0)&(t<1)); S=np.clip(v/np.maximum(hw,1),-1,1); return m,S,tc
g1=noise(T,T,6,6,seed=3); g2=noise(T,T,40,4,seed=5); C=mix(lin('#2a1d11'),lin('#4b3822'),g1[...,None])*(.7+.6*g2)[...,None]; Hh=.25*g1+.15*g2
litter=G('#6b4524','#8a5a2c','#503319','#9a7436','#3e2a18','#5f5a26','#77702f','#7c3a1c')
for i in range(1500):
    L=U(26,96); m,S,t=leafmask(L,L*U(.28,.5),U(0,6.28)); col=litter[int(U(0,len(litter)))]*U(.45,1.05); x,y=int(U(0,T)),int(U(0,T)); shadow(C,x,y,cv2.GaussianBlur(m.astype(np.float32),(0,0),2.5),.5); vein=1-.35*np.exp(-(S/.08)**2); stamp(C,Hh,x,y,m,(col[None,None]*(vein*(1+.35*S*U(-1,1)))[...,None]),.35+i/1500*.4+.12*(1-S**2))
for i in range(130):
    a=U(0,6.28); L=U(60,240); x,y=U(0,T),U(0,T); k=int(L*1.1)|1; M=np.zeros((k,k),np.float32); cv2.line(M,(int(k/2-math.cos(a)*L/2),int(k/2-math.sin(a)*L/2)),(int(k/2+math.cos(a+.1)*L/2),int(k/2+math.sin(a+.1)*L/2)),1,int(U(2,6)),cv2.LINE_AA); shadow(C,int(x),int(y),cv2.GaussianBlur(M,(0,0),2),.6); stamp(C,Hh,int(x),int(y),M,lin('#4d3a26')*U(.6,1.2),.85)
def save(C,Hh,n,q=1024): I=np.dstack([np.clip(C,0,1),np.clip(Hh,0,1)]); Image.fromarray((I*255+.5).astype(np.uint8)).resize((q,q),Image.LANCZOS).save(f'{OUT}/{n}.png')
save(C,Hh,'ground')
# moss and short plants
g=noise(T,T,90,3,seed=11); g3=noise(T,T,9,5,seed=12); C=mix(lin('#23330e'),lin('#62791f'),(g*.65+g3*.5-.1)[...,None]); Hh=g3*.45+g*.25
for i in range(5200): L=U(8,26); m,S,t=leafmask(L,L*U(.25,.55),U(0,6.28)); col=mix(lin('#2c4712'),lin('#93a83a'),U(0,1)**1.5)*U(.6,1.1); x,y=int(U(0,T)),int(U(0,T)); shadow(C,x,y,m,.3); stamp(C,Hh,x,y,m,(col[None,None]*(1-.25*np.abs(S))[...,None]),.4+.4*U(0,1))
save(C,Hh,'moss')
# bark: deep vertical plates
yy,xx=np.mgrid[:T,:T]/T; w=noise(T,T,5,4,seed=21); w2=noise(T,T,14,4,seed=22); r=np.zeros((T,T))
for k,f in enumerate((13,29,61)): ph=(xx+.035*(w-.5)*(3-k)+.012*(w2-.5))*f+ (np.round(w*6)*.0); v=np.abs((ph%1)-.5)*2; r+=v**.6*(.55,.3,.15)[k]
cr=noise(T,T,7,5,seed=23); hz=np.abs(((yy*9+w*2.2)%1)-.5)*2; r=r*.9+.1*np.minimum(1,hz*2.2+w2*.8); Hh=np.clip(r*1.05-.12+.2*(w2-.5),0,1); f=noise(T,T,120,3,seed=24); C=mix(lin('#1d150f'),lin('#7b6a55'),(Hh**1.3)[...,None])*(.72+.56*f)[...,None]; li=ss(.56,.72,noise(T,T,11,5,seed=25))*Hh; C=mix(C,lin('#8f9a86')*(.7+.5*f)[...,None],(li*.55)[...,None]); save(C,Hh,'bark')
# rock: fractured, lichened
a=noise(T,T,5,7,seed=31); b=noise(T,T,19,5,seed=32); rd=1-np.abs(noise(T,T,7,5,seed=33)*2-1); cr=.55*ss(.965,.998,1-np.abs(noise(T,T,6,6,seed=34)*2-1)); Hh=np.clip(a*.55+b*.3+.25*rd-.12-cr*.35,0,1); C=mix(lin('#2b2b27'),lin('#8d8b80'),(Hh**1.2)[...,None])*(.75+.5*noise(T,T,150,2,seed=35))[...,None]; C*=(1-.6*cr)[...,None]; li=ss(.6,.68,noise(T,T,24,4,seed=36)); C=mix(C,lin('#b9bba6'),(li*.35)[...,None]); save(C,Hh,'rock')
n=noise(256,256,8,3,seed=41); n2=noise(256,256,20,3,seed=42); Image.fromarray((np.dstack([n,n2,noise(256,256,5,2,seed=43)])*255).astype(np.uint8)).save(OUT+'/noise.png')
