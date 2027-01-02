from base import *
import base,re,math
# privy.py <trail> <mile at a shelter with a privy> [dev|old] [sobo|nobo]: report AT-42, the walk to a shelter's privy and back must go round the shelter, never through its walls.
# From eight places round the shelter (and from the trail itself) the whole way there and back is measured against the building, and the hiker is photographed on the way.
T=sys.argv[1]; MILE=float(sys.argv[2]); DEVB=(sys.argv[3:] or ['dev'])[0]=='dev'; WAY=(sys.argv[4:] or ['sobo'])[0]; ok0=ok; F_='/home/claude/dev/BornToLive/miles/' if DEVB else '/home/claude/serve2/BornToLive/miles/'; bad=[]
HOOK="window.__T = { get w() { return townWalk; }, get a() { return active; }, get bath() { return bath; }, here: () => here3(), put(x, z, yaw) { if (!roam) startRoam(yaw); roam.x = x; roam.z = z; roam.yaw = yaw; roam.free = true; roam.auto = false; }, hits(P) { const rc = new THREE_.Raycaster(), roots = [active?.G, ...privyObjs.values()].filter(Boolean), V = (q, h) => active.G.position.clone().set(q.x, groundH(q.x, q.z) + h, q.z); let worst = null; for (let i = 1; i < P.length; i++) { if (Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z) < 0.05) continue; for (const h of [1.0, 1.5]) { const o = V(P[i - 1], h), e = V(P[i], h); rc.set(o, e.clone().sub(o).normalize()); rc.far = o.distanceTo(e) - (i === P.length - 1 ? 0.45 : 0); const x = rc.intersectObjects(roots, true).filter((q) => q.object.isMesh && !q.object.isSkinnedMesh)[0]; if (x) worst = worst === null ? x.distance : Math.min(worst, x.distance); } } return worst === null ? null : +worst.toFixed(2); }, time() { const pv = privyNear(), f = here3(), t = performance.now(); const w = wayRound(f, { ...pv.door }, [active?.G, active?.social?.group, ...privyObjs.values()], { trunks: world.standing(f.x, f.z, 12), ground: groundH }); return [Math.round(performance.now() - t), w.length]; }, go() { const pv = privyNear(); if (!pv) return 0; bathStart(() => {}); usePrivy(pv); return 1; } };\n  async function usePrivy(pv) {"
def rt(r):
    u=r.request.url
    if any('8132/'+x+'/?' in u for x in D.values()): return r.fulfill(path=F_+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/(\w+)\.js',u)
    if m and m[1]==T: js=open(F_+m[1]+'.js').read(); three=(re.search(r'new (THREE\d*)\.Raycaster\(\)',js) or [0,'THREE'])[1]; s_,n=re.subn(r'async function usePrivy\(pv\) \{',lambda _:HOOK.replace('THREE_',three),js,count=1); n or print('FAIL no hook: the build must be made with DEV=1 (./mk.sh)'); return r.fulfill(body=s_,content_type='text/javascript')
    return ok0(r)
base.ok=rt
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
# everything measured in the shelter's own frame: x along the front, z towards the trail. The building is |x| < W2/2, |z| < Dp/2
MEASURE="""()=>{const a=__T.a,w=__T.w;if(!a||!w)return null;const L=(p)=>{const v=a.G.worldToLocal(a.G.position.clone().set(p.x,a.G.position.y,p.z));return [v.x,v.z]};const P=w.p.map(L),d=a.dims;let worst=9,len=0,at=null,box=9;const bx=L(a.privy().box),tot=P.reduce((s,q,i)=>i?s+Math.hypot(q[0]-P[i-1][0],q[1]-P[i-1][1]):0,0),dr=L(a.privy().door),flip=Math.hypot(P[0][0]-dr[0],P[0][1]-dr[1])<0.3;
 for(let i=1;i<P.length;i++){const l=Math.hypot(P[i][0]-P[i-1][0],P[i][1]-P[i-1][1]);len+=l;for(let k=0;k<=Math.ceil(l/0.04);k++){const t=k/Math.max(1,Math.ceil(l/0.04)),x=P[i-1][0]+(P[i][0]-P[i-1][0])*t,z=P[i-1][1]+(P[i][1]-P[i-1][1])*t,q=Math.max(Math.abs(x)-d.W2/2,Math.abs(z)-d.Dp/2);if(q<worst){worst=q;at=[+x.toFixed(2),+z.toFixed(2)]}const run=len-l+l*t,left=flip?run:tot-run;if(left>0.9)box=Math.min(box,Math.hypot(x-bx[0],z-bx[1]))}}
 return {hit:__T.hits(w.p),line:__T.hits([w.p[0],w.p[w.p.length-1]]),n:P.length,box:+box.toFixed(2),worst:+worst.toFixed(2),at,len:+len.toFixed(1),straight:+Math.hypot(P[P.length-1][0]-P[0][0],P[P.length-1][1]-P[0][1]).toFixed(1),path:P.map(p=>[+p[0].toFixed(1),+p[1].toFixed(1)])}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=MILE*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=11,hour=14.2,route=WAY,pee=60,poo=40),T+'-net':'0'},T); g.on('pageerror',lambda e:bad.append('error')); walk(g); J=g.evaluate
    for _ in range(40):
        if J("!!(window.__T&&__T.a&&__T.a.privy&&__T.a.dims)"): break
        g.wait_for_timeout(1500)
    sh=J("(()=>{const a=__T.a;return a&&a.privy?{n:a.data.n,style:a.style,d:a.dims,door:(()=>{const q=a.privy().door,v=a.G.worldToLocal(q.clone());return [+v.x.toFixed(1),+v.z.toFixed(1)]})()}:null})()"); say(T,WAY,'shelter',sh)
    if not sh: print('FAIL no shelter with a privy at this mile'); sys.exit(1)
    W2,Dp=sh['d']['W2'],sh['d']['Dp']; spots={'fire seat, left':(-2.2,Dp/2+3.2),'fire seat, right':(2.0,Dp/2+3.4),'left of it':(-W2/2-2.5,0.3),'behind, left':(-W2/2-1.5,-Dp/2-2.5),'behind':(0,-Dp/2-2.2),'front, far left':(-W2/2-4,Dp/2+5),'right front':(W2/2+3,Dp/2+4)}; pb=J("(()=>{const a=__T.a,L=(p)=>{const v=a.G.worldToLocal(p.clone());return [v.x,v.z]},b=L(a.privy().box),d=L(a.privy().door),l=Math.hypot(b[0]-d[0],b[1]-d[1]);return [b[0]+(b[0]-d[0])/l*2.4,b[1]+(b[1]-d[1])/l*2.4]})()"); spots['behind the privy']=tuple(pb); names=list(spots)+['the trail']; shots=[]
    for i,name in enumerate(names):
        if name!='the trail': J("([x,z])=>{const a=__T.a,v=a.G.localToWorld(a.G.position.clone().set(x,0,z));__T.put(v.x,v.z,a.G.rotation.y+Math.PI)}",list(spots[name])); g.wait_for_timeout(2500)
        else: J("document.querySelector('#walk')?.click()"); g.wait_for_timeout(9000); J("document.querySelector('#walk')?.click()"); g.wait_for_timeout(1500)      # the Walk button finds the path again
        if i==0: ms=J('__T.time()'); need(f'working out the way takes no freeze ({ms[0]} ms on this machine, {ms[1]} points)',ms[0]<120)
        need(name+': the privy is offered',J("__T.go()"),1); g.wait_for_timeout(1200); out=J(MEASURE)
        if not out: bad.append(name); print('FAIL',name,'no walk'); continue
        print('     '+name+': a straight line '+('would go through something after %s m'%out['line'] if out['line'] is not None else 'is free'),flush=True)
        need(f"{name}: nothing stands in the way taken ({out['n']} points, {out['len']} m for {out['straight']} m)",out['hit'],None)
        if T=='at': need(f"{name}: the way there stays out of the shelter (nearest {out['worst']} m at {out['at']})",out['worst']>=0.3)
        need(f"{name}: and never through the privy's own walls (nearest {out['box']} m from its middle)",out['box']>=0.8)
        seen=[]; back=None
        for k in range(200):
            v=J("(()=>{const w=__T.w,a=__T.a;if(!__T.bath)return 'end';if(!w)return null;const q=a.G.worldToLocal(a.G.position.clone().set(w.cur.x,a.G.position.y,w.cur.z)),d=a.privy().door;return [q.x,q.z,w.d/w.len,Math.hypot(w.p[0].x-d.x,w.p[0].z-d.z)<0.3]})()")
            if v=='end': break
            if v:
                seen.append(max(abs(v[0])-W2/2,abs(v[1])-Dp/2))
                if v[3] and back is None: back=J(MEASURE)      # the first point is the door: this is the way back
                if i in (0,len(names)-2) and not v[3] and 0.3<v[2]<0.8 and len([s for s in shots if s[0]==i])<2: n=f'privy-{T}-{i}-{len(shots)}.png'; g.screenshot(path=n,timeout=200000); shots.append((i,n))
            g.wait_for_timeout(200)
        need(f"{name}: the hiker was seen walking, never inside it (nearest {round(min(seen),2) if seen else None} m, {len(seen)} looks)",bool(seen) and (T!='at' or min(seen)>=0.25))
        if back: need(f"{name}: the way back is as free (nearest {back['worst']} m)",back['hit'] is None and (T!='at' or back['worst']>=0.3))
        else: need(name+': the way back was measured',False)
        for k in range(60):
            if J("!__T.bath"): break
            g.wait_for_timeout(500)
        need(name+': back where it began, bathroom over',J("!__T.bath&&!__T.w")); g.wait_for_timeout(600)
    b.close()
    if shots:
        from PIL import Image
        o=Image.new('RGB',(412*len(shots),760)); [o.paste(Image.open(n).convert('RGB'),(412*i,0)) for i,(_,n) in enumerate(shots)]; o.save(f'privy-{T}.png')
print('privy',T,'FAILED: '+', '.join(bad) if bad else 'all ok')
