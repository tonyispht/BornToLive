#!/usr/bin/env python3
"""Bakes MakeHuman expressions (.mhpose) into face shapes, using MakeHuman's face pose units and default rig (CC0)."""
import json,glob,os,sys,re,math,zlib,hashlib
import numpy as np
EXP,MH,IDX,DATA,V0F=sys.argv[1:6]
src=open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'poses.py')).read(); g={}
exec(src[:src.index("LAB={")].replace("SRC,IDX,DATA=sys.argv[1:4]",f"SRC,IDX,DATA='',{IDX!r},{DATA!r}"),g); C=g['C']; rot=g['rot']
f=MH+'/poseunits/face-poseunits.bvh'; J=g['parse'](f); rows=[[float(x) for x in l.split()] for l in open(f) if len(l.split())>50 and l.strip()[0] in '-0123456789']
names=json.load(open(MH+'/poseunits/face-poseunits.json'))['framemapping']; print('units',len(names),'frames',len(rows),'joints',len(J))
ix={j['n']:i for i,j in enumerate(J)}
def pos(i):
    p=np.zeros(3)
    while i is not None: p=p+J[i]['o']; i=J[i]['p']
    return p
up=pos(ix['head'])-pos(ix['foot.L']); Z=abs(up[2])>abs(up[1]); print('z-up',Z)
def quats(vals):
    k=0; out=[]
    for j in J:
        R=np.eye(3)
        for c in j['ch']:
            if c.endswith('rotation'): R=R@rot(c[0],vals[k])
            k+=1
        out.append(C@R@C.T if Z else R)
    return out
U={n:quats(rows[i]) for i,n in enumerate(names)}
sk=json.load(open(MH+'/rigs/default.mhskel')); W=json.load(open(MH+'/rigs/default_weights.mhw'))['weights']
V=np.fromfile(V0F,dtype='<f4').reshape(-1,3).astype(float); NV=len(V)
bones=sk['bones']; joints=sk['joints']; order=[]; 
def add(b):
    if b in order: return
    p=bones[b]['parent']
    if p: add(p)
    order.append(b)
[add(b) for b in bones]
wsum=np.zeros(NV)
for b,l in W.items():
    for v,w in l:
        if v<NV: wsum[v]+=w
def powm(R,w):
    v=g['vec'](R); a=np.linalg.norm(v)*w
    if a<1e-9: return np.eye(3)
    x,y,z=v/np.linalg.norm(v); c,s=math.cos(a),math.sin(a); t=1-c
    return np.array([[t*x*x+c,t*x*y-s*z,t*x*z+s*y],[t*x*y+s*z,t*y*y+c,t*y*z-s*x],[t*x*z-s*y,t*y*z+s*x,t*z*z+c]])
H=json.load(open(IDX)); L=[]; idx=[];D=[]
for e in sorted(glob.glob(EXP+'/*.mhpose')):
    m=json.load(open(e)); k=os.path.basename(e)[:-7]; M={}
    for b in order:
        R=np.eye(3)
        if b in ix and not re.match(r'(head|neck|spine|root)',b):
            for u,w in m['unit_poses'].items():
                R=powm(U[u][ix[b]],w)@R
        h=V[joints[bones[b]['head']]].mean(0); T=np.eye(4); T[:3,:3]=R; T[:3,3]=h-R@h
        p=bones[b]['parent']; M[b]=(M[p]@T) if p else T
    P=np.zeros((NV,3)); Vh=np.c_[V,np.ones(NV)]
    for b,l in W.items():
        l=[(v,w) for v,w in l if v<NV]
        if not l: continue
        vi=np.array([v for v,_ in l]); w=np.array([w for _,w in l]); P[vi]+=(Vh[vi]@M[b][:3].T)*(w/wsum[vi])[:,None]
    P[wsum==0]=V[wsum==0]; d=P-V; I=np.where(np.abs(d).max(1)>.0015)[0]; q=np.round(d[I]*4000).astype('<i2'); q=np.clip(q,-32767,32767); idx.append(I);D.append(q)
    up=m['unit_poses']; shut=(up.get('LeftUpperLidClosed',0)+up.get('RightUpperLidClosed',0))/2
    L.append([k,len(I),round(shut,2)]); 
I=np.concatenate(idx); Q=np.concatenate(D); dI=np.concatenate([np.diff(i,prepend=0) for i in idx]).astype('<u2')
raw=dI.tobytes()+Q.T.astype('<i2').tobytes(); co=zlib.compressobj(9,zlib.DEFLATED,-15); z=co.compress(raw)+co.flush(); n=len(z); z+=b'\0'*(-n%4)
print(L); print('points',len(I),'bytes',n,'max move',abs(Q).max()/4000)
fn='faces.'+hashlib.sha256(z).hexdigest()[:8]+'.bin'; [os.remove(x) for x in glob.glob(DATA+'/faces.*')]
H['files']=[x for x in H['files'] if not x[0].startswith(('faces.','face-pictures.'))]
# pose files come before these, so their numbers stay put
open(DATA+'/'+fn,'wb').write(z); H['files'].append([fn,len(z)]); H['faces']={'list':L,'bin':[len(H['files'])-1,0,n]}; json.dump(H,open(IDX,'w'),separators=(',',':'),ensure_ascii=False)
