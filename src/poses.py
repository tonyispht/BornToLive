#!/usr/bin/env python3
"""Turns MakeHuman .bvh poses into the game's compact pose table (one rotation per bone)."""
import glob,os,json,math,zlib,re,sys,hashlib
import numpy as np
SRC,IDX,DATA=sys.argv[1:4]; H=json.load(open(IDX)); B=H['bones']; names=[b[0] for b in B]
def rot(ax,d):
    a=math.radians(d); c,s=math.cos(a),math.sin(a)
    return np.array({'X':[[1,0,0],[0,c,-s],[0,s,c]],'Y':[[c,0,s],[0,1,0],[-s,0,c]],'Z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def parse(f):
    L=open(f,encoding='utf8',errors='replace').read().split('\n'); J=[];st=[];i=0;end=False
    while not L[i].strip().startswith('MOTION'):
        w=L[i].split(); i+=1
        if not w: continue
        if w[0] in('ROOT','JOINT'): J.append(dict(n=w[1],p=st[-1] if st else None,o=None,ch=[])); cur=len(J)-1
        elif w[0]=='End': end=True
        elif w[0]=='{': st.append(None if end else cur)
        elif w[0]=='}': 
            if st.pop() is None: end=False
        elif w[0]=='OFFSET' and not end: J[cur]['o']=np.array([float(x) for x in w[1:4]])
        elif w[0]=='CHANNELS': J[cur]['ch']=w[2:]
    vals=None
    for l in L[i:]:
        w=l.split()
        if len(w)>50: vals=[float(x) for x in w]; break
    k=0
    for j in J:
        R=np.eye(3)
        for c in j['ch']:
            if c.endswith('rotation'): R=R@rot(c[0],vals[k])
            k+=1
        j['R']=R
    assert k==len(vals),(f,k,len(vals)); return J
C=np.array([[1,0,0],[0,0,1],[0,-1,0.]])
def vec(R):
    q=np.clip((np.trace(R)-1)/2,-1,1); a=math.acos(q)
    if a<1e-5: return np.zeros(3)
    v=np.array([R[2,1]-R[1,2],R[0,2]-R[2,0],R[1,0]-R[0,1]])
    if a>math.pi-1e-3:
        w,V=np.linalg.eigh((R+R.T)/2); u=V[:,-1]; u=u*(1 if u@v>=0 else -1); return u*a
    return v/np.linalg.norm(v)*a
LAB={'benchmark':'Front split','tpose':'T-pose','fly01':'Fly 1','fly02':'Fly 2','gym01':'Gym','sit01':'Sit','run01':'Run'}
FIX={'gpedroso_spider_man':'Wall crawler 1','culturalibre_spider_man_2':'Wall crawler 2','gpedroso_hadouken':'Energy blast','elvs_super_him_standing_pose_1':'Heroic 1','elvs_super_him_standing_pose_2':'Heroic 2','elvs_epic_haute_couture_1':'Haute couture 1','elvs_epic_haute_couture_2':'Haute couture 2','culturalibre_cl_fight_01':'Fight stance','sohh_sohh_embarrassed':'Embarrassed','punkduck_pd_fashion01':'Fashion 1','punkduck_pd_fashion02':'Fashion 2','punkduck_pd_fashion_handbag':'Handbag','mindfront_sitting_in_armchair_holding_wine_glass':'Armchair, wine glass','mindfront_standing_holding_wine_glass':'Holding a wine glass','jjones_leaning_on_counter_hands_folded':'Leaning on a counter','xhado84_sitting_floor_3':'On the floor','wolgade_sit_on_ground_01':'On the ground','callharvey3d_sittingfloor2':'Sitting on the floor','callharvey3d_sittingfloorstretch2':'Floor stretch','callharvey3d_sittingdefault':'Upright','callharvey3d_sittingnatural':'Natural','callharvey3d_sittinglegscrossed':'Legs crossed','milkman_sit_01a':'Casual sit','sweetan008_sitting-pose':'Relaxed sit','callharvey3d_standingatattention':'At attention','callharvey3d_standingatease':'At ease','callharvey3d_standingdefault':'Standing','callharvey3d_standingmodest':'Modest','callharvey3d_standingmodestembarrassed':'Shy','callharvey3d_standingnatural':'Natural stand','henny_cyclist_2':'Cyclist 2','henny_cyclist_normal':'Cyclist','henny_cyclist_normal_tough':'Cyclist, tough','henny_cyclist_talking':'Cyclist, talking','henny_cyclist_waving':'Cyclist, waving','henny_pose_for_a_race_bicycle':'Racing cyclist','punkduck_cyclist01':'Cyclist 3','blindsaypatten_david':'David','callharvey3d_fallinginvertedimpact':'Falling upside down','culturalibre_gun':'Aiming 1','culturalibre_gun_2_female':'Aiming 2','culturalibre_gun_2_male':'Aiming 3','culturalibre_gun_3':'Aiming 4','elvs_what_have_i_done':'What have I done','spreadcore_arms_up_pose_001':'Arms up','spreadcore_summoning_pose':'Summoning','joachip_tennis_serve':'Tennis serve','punkduck_tennis_serve_wind-up':'Tennis serve wind-up','punkduck_tennis_two-handed_backhand':'Tennis backhand','punkduck_tennis_forehand_volley':'Tennis volley','punkduck_freestyle01':'Freestyle swim','gschabau_snorkel_diver_01':'Snorkel diver 1','punkduck_snorkel_diver_02':'Snorkel diver 2','elvs_yoga_cobra_pose_1':'Yoga cobra','elvs_yoga_star_pose_1':'Yoga star','elvs_yoga_triangle_pose_1':'Yoga triangle','elvs_pushups_1':'Push-up','culturalibre_warhammer_01':'Warhammer','milkman_swinging_01':'On a swing'}
CAT={'poses01':'Sitting','poses02':'Sport','poses03':'Standing','poses04':'Dramatic','poses05':'Fighting'}
def label(k):
    if k in FIX: return FIX[k]
    if k in LAB: return LAB[k]
    t=k.split('_',1)[1] if '_' in k else k; t=re.sub(r'(\D)0*(\d+)$',r'\1 \2',t).replace('_',' ').replace('  ',' ').strip(); return t[0].upper()+t[1:]
AIR=re.compile(r'fly0|falling|float|leap|snorkel|freestyle|fallinginverted'); SEAT=re.compile(r'anrico_sitting|sittingdefault|sittinglegscrossed|sittingnatural|milkman_|wine_glass|sweetan|sit01')
NEW=json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'new_poses.json')))
BY={}
for f in glob.glob(SRC+'n/*/manifest.json'):
    for a in json.load(open(f))['assets']:
        for x in a['files']: BY[os.path.basename(x)[:-4]]=a['author']
out=[];tab=[];zup=0
for f in sorted(glob.glob(SRC+'/z_*/poses/*/*.bvh')+glob.glob(SRC+'/z_*/poses/*.bvh'))+sorted(f for f in glob.glob(SRC+'n/*/assets/poses/*.bvh') if os.path.basename(f)[:-4] in NEW):
    pack=re.search(r'z_([^/]+)/',f)[1]; k=os.path.basename(f)[:-4]; J=parse(f); ix={j['n']:i for i,j in enumerate(J)}
    def pos(i):
        p=np.zeros(3)
        while i is not None: p=p+J[i]['o']; i=J[i]['p']
        return p
    up=pos(ix['head'])-pos(ix['foot.L']); z=abs(up[2])>abs(up[1]); zup+=z
    for j in J: j['Q']=C@j['R']@C.T if z else j['R']
    row=[]
    for n,(nm,par,*_) in enumerate(B):
        want=names[par] if par>=0 else None; R=np.eye(3); i=ix[nm]
        while i is not None and J[i]['n']!=want: R=J[i]['Q']@R; i=J[i]['p']
        row.append([0,0,0] if nm=='jaw' else vec(R))
    tab.append(row); cat=CAT.get(pack) or ('Fighting' if 'fight' in k else 'Sitting' if 'sit' in k else 'Sport' if k in('run01','gym01','benchmark') else 'Dramatic' if 'fly' in k else 'Standing')
    m=f[:-4]+'.meta'; by=k.split('_')[0] if '_' in k else 'MakeHuman'
    if os.path.exists(m): by=(re.search(r'^author\s+(.+)$',open(m,errors='replace').read(),re.M) or [0,by])[1].strip()
    if k in NEW and SRC+'n/' in f: n=NEW[k]; out.append(dict(k=k.lower(),l=n[0],c=n[1],by=BY.get(k,by),**({n[2]:1} if len(n)>2 else {}))); continue
    if k=='tpose': cat='Reference'
    out.append(dict(k=k,l=label(k),c=cat,by=by,**({'air':1} if AIR.search(k) else {}),**({'seat':1} if SEAT.search(k) and 'standing_holding' not in k else {})))
def base(o): return re.sub(r' \d+$','',o['l'])
seen={}
for o in out: seen.setdefault((o['c'],base(o)),[]).append(o)
for (c,n),g in seen.items():
    for i,o in enumerate(g): o['l']=n+(' '+str(i+1) if len(g)>1 else '')
A=np.round(np.array(tab)/math.pi*32767).astype('<i2'); print(A.shape,'z-up',zup,'max angle',abs(np.array(tab)).max())
co=zlib.compressobj(9,zlib.DEFLATED,-15); d=co.compress(A.transpose(2,0,1).tobytes())+co.flush(); n=len(d); d+=b'\0'*(-n%4)
H['files']=[x for x in H['files'] if not x[0].startswith(('poses.','pose-pictures.'))]; fn='poses.'+hashlib.sha256(d).hexdigest()[:8]+'.bin'
for g in glob.glob(DATA+'/poses.*.bin'): os.remove(g)
open(DATA+'/'+fn,'wb').write(d); H['files'].append([fn,len(d)]); H['poses']={'list':out,'bin':[len(H['files'])-1,0,n]}; json.dump(H,open(IDX,'w'),separators=(',',':'),ensure_ascii=False); print(fn,n); 
from collections import Counter; print(Counter(o['c'] for o in out)); print([o['l'] for o in out]); print(sorted(set(o['by'] for o in out)))
