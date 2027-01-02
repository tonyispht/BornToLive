from base import *
import sys,re,os
# roadcover.py <trail> dev|live <from mile> <to mile>: walk a road walk and look at the asphalt and the cars on the way (owner 2027-01-02, AT-62).
# bare = places on a road within 120 m of you where no asphalt is whole (faded or missing: the forest floor showed between the painted lines); cars = how many at once; close = the nearest two cars came, metres
# (under 3 = inside each other); eyes = looks at which 👀 showed while the trail ran along the road.
T,how,A,B=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]); F='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if how=='dev':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
JS="""async([a,b])=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n)),MI=1609.344; await G.at(a,{hour:13,weather:'clear'}); await G.landIn?.(); await G.at(a,{hour:13,weather:'clear'});
 const look=()=>{ const at=G.probe.path(G.env.s), L=[...G.trail.roads.live.values()].filter(o=>o.sp&&o.mesh.geometry.attributes.color), R=L.map(o=>{const C=o.mesh.geometry.attributes.color.array,per=C.length/4/o.sp.length; return {o,al:i=>{let m=0; for(let j=0;j<per;j++) m=Math.max(m,C[(i*per+j)*4+3]); return m}}});
  let n=0,bare=0; for(const r of R) for(let i=1;i<r.o.sp.length-1;i++){ const q=r.o.sp[i]; if(Math.hypot(q.x-at.x,q.z-at.z)>120) continue; n++; let best=r.al(i); for(const r2 of R){ if(r2===r||best>=.9) continue; let bd=1e9,bi=0; r2.o.sp.forEach((p,k)=>{const d=Math.hypot(p.x-q.x,p.z-q.z); if(d<bd){bd=d;bi=k}}); if(bd<r2.o.W/2) best=Math.max(best,r2.al(bi)); } if(best<.9) bare++; }
  const cars=[...G.trail.roads.live.values()].filter(o=>!o.over).flatMap(o=>o.cars.map(c=>c.g.position)); let close=99; for(let i=0;i<cars.length;i++) for(let j=0;j<i;j++) close=Math.min(close,cars[i].distanceTo(cars[j]));
  const dir=G.env.route==='sobo'?-1:1, p0=G.probe.path(G.env.s-3*dir), p1=G.probe.path(G.env.s+3*dir), l=Math.hypot(p1.x-p0.x,p1.z-p0.z)||1; return {n,bare,cars:cars.length,close:+close.toFixed(1),pieces:L.length,eyes:!document.querySelector('#roadBtn').classList.contains('hidden'),along:G.trail.roads.shoulder(at,(p1.x-p0.x)/l,(p1.z-p0.z)/l)>0}; };
 const out=[]; let last=0,sum={looks:0,bare:0,worst:0,cars:0,close:99,pieces:0,eyesAlong:0,eyesCross:0,along:0}; const end=b*MI;
 for(let i=0;G.env.s<end;i++){ G.env.s+=1.2; G.stepOnly(0.1); if(i%25===0) await nap(2); if(G.env.s-last>40){ last=G.env.s; G.frame1(0.05); const v=look(); v.m=+(G.env.s/MI).toFixed(3); out.push(v); sum.looks+=v.n; sum.bare+=v.bare; sum.worst=Math.max(sum.worst,v.bare); sum.cars=Math.max(sum.cars,v.cars); sum.close=Math.min(sum.close,v.close); sum.pieces=Math.max(sum.pieces,v.pieces); if(v.along){sum.along++; if(v.eyes) sum.eyesAlong++;} else if(v.eyes) sum.eyesCross++; } }
 return [sum,out]; }"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':440,'height':796},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
    h=json.loads(hike(T,s=A*MI,hiked=150*MI,look=LOOKS['Ridge runner'],day=2,hour=13))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0'})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()")
    s,out=g.evaluate(JS,[A,B]); say(T,how,json.dumps(s))
    if 'all' in sys.argv:
        for v in out: print(' ',json.dumps(v))
    g.screenshot(path=f'rc_{T}_{how}.png',timeout=300000); b.close()
