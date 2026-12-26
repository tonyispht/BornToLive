#!/usr/bin/env python3
"""Packs MakeHuman hair (.mhclo + .obj + texture) and eye textures into the game's data files."""
import sys,re,glob,json,os,zlib,hashlib,io,math
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
UP,IDX,DATA=sys.argv[1:4]; H=json.load(open(IDX))
def inflate(ref):
    f,o,n=ref; return np.frombuffer(zlib.decompress(open(DATA+'/'+H['files'][f][0],'rb').read()[o:o+n],-15),np.uint8)
def d16(a): a=np.asarray(a,np.int64); return np.diff(a,prepend=0).astype(np.int64)&0xffff
def pl(a): a=np.asarray(a).astype(np.int64)&0xffff; return bytes((a&255).astype(np.uint8))+bytes((a>>8).astype(np.uint8))
def parse(m):
    t=open(m,errors='replace').read(); sc=[]
    for ax in 'xyz': a=re.search(rf'^{ax}_scale\s+(\d+)\s+(\d+)\s+(\S+)',t,re.M); sc.append([int(a[1]),int(a[2]),float(a[3])])
    ref=[];w=[];of=[]; on=False
    for l in t.split('\n'):
        p=l.split()
        if not p: continue
        if p[0]=='verts': on=True; continue
        if on:
            if not re.match(r'^\d+$',p[0]): 
                if ref: break
                continue
            if len(p)>=9: ref.append([int(x) for x in p[:3]]); w.append([float(x) for x in p[3:6]]); of.append([float(x) for x in p[6:9]])
            else: ref.append([int(p[0])]*3); w.append([1,0,0]); of.append([0,0,0])
    d=re.search(r'^delete_verts\s*\n(.*)',t,re.M)
    o=open(m[:-6]+'.obj',errors='replace').read(); vt=np.array([[float(x) for x in l.split()[:2]] for l in re.findall(r'^vt (.*)$',o,re.M)] or [[0,0]]); qv=[];qt=[]
    for f in re.findall(r'^f (.*)$',o,re.M):
        c=[x.split('/') for x in f.split()]; v=[int(x[0])-1 for x in c]; u=[int(x[1])-1 if len(x)>1 and x[1] else 0 for x in c]
        if len(v)==3: v.append(v[2]); u.append(u[2])
        qv+=v[:4]; qt+=u[:4]
    return sc,np.array(ref),np.array(w),np.array(of),vt,np.array(qv),np.array(qt)
def geo(ref,w,of,vt,qv,qt):
    wm=max(1.0,np.abs(w).max()*1.0001); om=max(.01,np.abs(of).max()*1.0001); kw=wm/32767; ko=om/32767
    w0=np.round(w[:,0]/kw); w1=np.round(w[:,1]/kw); ws=np.round((w.sum(1)-1)/kw); u=np.round(vt*8192).clip(-32768,32767)
    b=b''.join(pl(d16(ref[:,c])) for c in range(3))+pl(w0)+pl(w1)+pl(ws)+b''.join(pl(np.round(of[:,c]/ko)) for c in range(3))+pl(d16(u[:,0].astype(int)&0xffff))+pl(d16(u[:,1].astype(int)&0xffff))+pl(d16(qv))+pl(d16(qt))
    c=zlib.compressobj(9,zlib.DEFLATED,-15); z=c.compress(b)+c.flush(); return z,wm,om
def lum(im): a=np.asarray(im.convert('RGBA')).astype(float)/255; return (a[...,:3]**2.2).mean(-1),a[...,3]
NAMES=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'new_hair.json')))
new={v[0] for v in NAMES.values()}; H['assets']=[e for e in H['assets'] if not(e['c'] in('hair','brow') and e['l'] in new)]; H['files']=[f for f in H['files'] if not f[0].startswith(('style-','irises.','iris-pictures.'))]
[os.remove(x) for p in('style-*','irises.*','iris-pictures.*') for x in glob.glob(DATA+'/'+p)]
for e in [x for x in H['assets'] if x['c']=='hair'][:0]: pass
def put(name,blob):
    blob+=b'\0'*(-len(blob)%4); fn=f'{name}.{hashlib.sha256(blob).hexdigest()[:8]}.bin'; open(DATA+'/'+fn,'wb').write(blob); H['files'].append([fn,len(blob)]); return len(H['files'])-1
last=max(i for i,e in enumerate(H['assets']) if e['c']=='hair')+1
ref_l=[]
for e in H['assets']:
    if e['c']=='hair' and e.get('map'):
        f,o,n=e['map']; L,A=lum(Image.open(io.BytesIO(open(DATA+'/'+H['files'][f][0],'rb').read()[o:o+n]))); ref_l.append((L*A).sum()/A.sum())
target=float(np.median(ref_l)); print('usual hair brightness',round(target,3),np.round(sorted(ref_l),3))
for m in sorted(glob.glob(UP+'/**/*.mhclo',recursive=True)):
    k=os.path.basename(m)[:-6]
    if k not in NAMES: continue
    lab,cat=NAMES[k][:2]; opt=NAMES[k][2] if len(NAMES[k])>2 else {}
    sc,ref,w,of,vt,qv,qt=parse(m); z,wm,om=geo(ref,w,of,vt,qv,qt)
    same=[e['l'] for e in H['assets'] if e['c']==cat and e['nv']==len(ref) and np.abs(np.frombuffer(inflate(e['geo'])[:0],np.uint8)).sum()==0 and bytes(inflate(e['geo'])[:len(ref)*6])==zlib.decompress(z,-15)[:len(ref)*6]]
    e=dict(c=cat,l=lab,nv=len(ref),nt=len(vt),nf=len(qv)//4,wm=wm,om=om,sc=sc,z=50,geo=None,hair=1,a=1,avg=[.196]*3,**opt)
    mt=open(m[:-6]+'.mhmat').read(); t=re.search(r'^diffuseTexture\s+(\S+)',mt,re.M); blob=z+b'\0'*(-len(z)%4); g=len(z); mp=None; info=''
    if t:
        im=Image.open(os.path.dirname(m)+'/'+t[1]).convert('RGBA'); s=min(1024,max(im.size)); q=(max(1,im.width*s//max(im.size)),max(1,im.height*s//max(im.size)))
        # shrink with alpha kept apart so edges do not darken
        a=np.asarray(im).astype(np.float32)/255; al=a[...,3:]; pm=Image.fromarray((np.concatenate([a[...,:3]*np.maximum(al,1/255),al],-1)*255+.5).astype(np.uint8)).resize(q,Image.LANCZOS); b=np.asarray(pm).astype(np.float32)/255; al=b[...,3]; al=np.clip(al/np.percentile(al[al>.02],99.5),0,1)**(.5 if cat=='brow' else 1); L=np.clip((b[...,:3]/np.maximum(b[...,3],1/255)[...,None]),0,1); Y=(L**2.2).mean(-1); M=al>.3
        lo,hi=np.percentile(Y[M],[2,98]); med=np.median(Y[M]); g0=opt.get('contrast',1); Y=np.clip((Y-lo*.8)/max(hi-lo*.8,1e-3),0,1); mean=Y[M].mean(); gam=math.log(.36)/math.log(max(.02,min(.98,mean))); Y=Y**gam; Y=Y*(target/max(Y[M].mean(),1e-3)) ; Y=np.clip(Y,0,1)
        # bleed colour outward so mip levels keep clean edges
        out=np.zeros(b.shape,np.uint8); v=np.round(255*np.where(M,Y,np.median(Y[M]))**(1/2.2)); out[...,:3]=v[...,None]; out[...,3]=np.round(al*255); I=Image.fromarray(out); f=io.BytesIO(); I.save(f,'WEBP',quality=86,alpha_quality=90,method=6,exact=True); d=f.getvalue(); mp=(len(blob),len(d)); blob+=d
        gx=np.abs(np.diff(Y,axis=1))[:-1][M[:-1,:-1]].mean(); gy=np.abs(np.diff(Y,axis=0))[:,:-1][M[:-1,:-1]].mean(); info=f'tex {q} strands {"along u" if gy>gx*1.15 else "along v"} {gx/gy:.2f}'
        if gy>gx*1.15 and 'side' not in opt: e['side']=1
    fi=put('style-'+lab.lower().replace(' ','-'),blob); e['geo']=[fi,0,g]
    if mp: e['map']=[fi,mp[0],mp[1]]
    H['assets'].insert(last,e); last+=1; print(lab,len(ref),len(qv)//4,len(blob),info,'SAME AS '+str(same) if same else '')
# ---- irises, unrolled from pupil edge to rim
E=[('blurple.png','Violet spark'),('brown_eye_02.png','Dark brown'),('makehuman_eye_diffuse_amber.png','Amber'),('makehuman_eye_diffuse_blue.png','Steel blue'),('makehuman_eye_diffuse_grey.png','Grey'),('makehuman_eye_diffuse_hazel.png','Hazel'),('makehuman_eye_diffuse_sea_breeze.png','Sea breeze'),('catyellowrainbow.png','Cat rainbow'),('midnight_rainbow.png','Midnight rainbow'),('fruitcake.png','Fire opal'),('saphire_rainbow.png','Sapphire rainbow'),('sapphireblueeye.png','Sapphire'),('lightblue_sml_pupil_eye.png','Light blue')]
W,R=768,64; at=np.zeros((len(E)*R,W,3),np.uint8); pics=Image.new('RGB',(12*128,-(-len(E)//12)*128),(0x2a,0x22,0x25)); L=[]
def samp(a,x,y): x0=np.floor(x).astype(int);y0=np.floor(y).astype(int);fx=(x-x0)[...,None];fy=(y-y0)[...,None]; return (a[y0,x0]*(1-fx)+a[y0,x0+1]*fx)*(1-fy)+(a[y0+1,x0]*(1-fx)+a[y0+1,x0+1]*fx)*fy
for i,(f,l) in enumerate(E):
    a=np.asarray(Image.open(glob.glob(UP+'/**/'+f,recursive=True)[0]).convert('RGB')).astype(float); Y=a.mean(-1)
    best=None; th=np.linspace(0,2*np.pi,96,endpoint=False)
    for cy in np.arange(706,730,1.5):
        for cx in np.arange(290,310,1.5):
            for r in np.arange(98,126,2): 
                d=(Y[(cy+np.sin(th)*(r+5)).astype(int),(cx+np.cos(th)*(r+5)).astype(int)]-Y[(cy+np.sin(th)*(r-5)).astype(int),(cx+np.cos(th)*(r-5)).astype(int)]); s=np.minimum(d,90).mean()-d.std()*.5
                if best is None or s>best[0]: best=(s,cx,cy,r)
    _,cx,cy,r=best; pr=[Y[(cy+np.sin(th)*q).astype(int),(cx+np.cos(th)*q).astype(int)].mean() for q in range(4,int(r))]; mx=np.max(pr[:int(r*.7)]); pu=next(q for q,v in enumerate(pr) if v>pr[3]+.3*(mx-pr[3]) and q>6)+4
    an=np.arange(W)/W*2*np.pi; rr=np.linspace(pu+2,r*.945,R)[:,None]; S=samp(a,cx+np.cos(an)*rr,cy-np.sin(an)*rr)
    # undo the painted-in lid shadow: even brightness around the ring
    y=S.mean((0,2)); k=np.exp(-.5*(np.arange(-96,97)/40)**2); k/=k.sum(); sm=np.convolve(np.r_[y[-96:],y,y[:96]],k,'valid'); S=np.clip(S*(np.percentile(sm,70)/np.maximum(sm,12))[None,:,None]**.85,0,255); at[i*R:(i+1)*R]=S
    g=np.mgrid[-64:64,-64:64]+.5; q=np.hypot(g[0],g[1])/60; A=(np.arctan2(-g[0],g[1])%(2*np.pi))/(2*np.pi)*W; t=np.clip((q-.36)/.64,0,1)*(R-1); im=S[np.round(t).astype(int),A.astype(int)%W]*(q[...,None]>.36); im=np.where(q[...,None]<=1,im,[0x2a,0x22,0x25]); pics.paste(Image.fromarray(im.astype(np.uint8)),(i%12*128,i//12*128)); L.append(l); print(l,'centre',cx,cy,'rim',r,'pupil',pu)
Image.fromarray(at).save('shots/atlas.png'); pics.save('shots/irpics.png')
def webp(im,q): f=io.BytesIO(); im.save(f,'WEBP',quality=q,method=6); return f.getvalue()
d=webp(Image.fromarray(at),92); a=put('irises',d); p=webp(pics,88); b=put('iris-pictures',p); H['irises']={'list':L,'tex':[a,0,len(d)],'thumbs':[b,0,len(p)]}
json.dump(H,open(IDX,'w'),separators=(',',':'),ensure_ascii=False)
