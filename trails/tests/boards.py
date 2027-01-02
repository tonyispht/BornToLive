from base import *
import sys,re,os
# boards.py <trail> <mile> <half the width of the boards, m> dev|old [stick] [picture]: who walks with you or comes towards you must stay on a boardwalk or bridge (AT-51).
# Friends (tramily), your own characters and strangers, both ways along the trail. Prints, per kind: looks, how many were off the boards, the furthest from the middle, and the nearest anybody came to you.
T,M,HALF,how=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),sys.argv[4]; stick='stick' in sys.argv; here=os.path.dirname(os.path.abspath(__file__)); F=os.path.join(here,'../dev/'+('BornToLive' if how=='dev' else 'old')+'/miles/')
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
    if m and os.path.exists(F+m[1]):
        if m[1]!=T+'.js': return r.fulfill(path=F+m[1])
        s=open(F+m[1]).read(); N=[]
        for a,z in ((r'(const|let|var) (walkers\w*) = (?=[^;]{0,20}new Map\(\)\s*, P\w* = )',r'\1 \2 = window.__WK = '),(r'pals \|\|= makePals\(',r'pals ||= window.__PL = makePals('),(r'\(120 \+ Math\.random\(\) \* 220\)','6'),(r'\(300 \+ Math\.random\(\) \* 700\)','20')): s,n=re.subn(a,z,s); N.append(n)
        assert all(N),N; return r.fulfill(body=s,content_type='text/javascript')
    return ok(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for way in os.environ.get('WAY','nobo,sobo').split(','):
        c=b.new_context(viewport={'width':440,'height':796},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
        h=json.loads(hike(T,s=M*MI,hiked=150*MI,look=LOOKS['Ridge runner'],day=12,hour=13,tram=[{'id':'moss','mi':3,'next':4000},{'id':'juniper','mi':3,'next':4000}])); h['S']['route']=way
        g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0'})
        g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000); T0=time.time(); exec(open(here+'/pal.py.pre').read())
        g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()")
        q=g.evaluate("""async([m,way,stick,half,kx])=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n)),D=G.D; await G.at(m,{hour:13,weather:'clear'}); const S=G.env; S.route=way; S.tram=[{id:'moss',mi:3,next:4000},{id:'juniper',mi:3,next:4000}]; for(let i=0;i<40;i++){G.frame1(.05);await nap(120)}
          const R={}, off=(x,z)=>{ let b=[1e9,0]; const s0=S.s; for(let s=s0-110;s<s0+110;s+=.5){const q=D.pathPos(s,{}),d=Math.hypot(q.x-x,q.z-z); if(d<b[0]) b=[d,s];} return b; };
          const look=(k,g,o)=>{ if(!g.parent) return; const [d,s]=off(g.position.x,g.position.z), r=R[k]||(R[k]={looks:0,off:0,far:0,near:99}); if(Math.abs(s-m*D.MI)>kx) return; r.looks++; if(d>half-.05) r.off++; r.far=Math.max(r.far,+d.toFixed(2)); const P=__btl.foot.P; r.near=Math.min(r.near,+Math.hypot(P.x-g.position.x,P.z-g.position.z).toFixed(2)); };
          G.walk(true); let shots=0; for(let i=0;i<1500;i++){ if(stick){ const q=__btl.foot.ahead(5),P=__btl.foot.P; __btl.foot.face(Math.atan2(P.x-q.x,P.z-q.z)); __btl.foot.push(0,-.5); } G.stepOnly(.05); if(i%5===0&&i>=100){ for(const w of G.passers.live) look(w.dir===(way==='sobo'?-1:1)?'overtaking':'oncoming',w.p.group); for(const [,w] of window.__WK||[]) look('friends',w.p.group); for(const [,w] of __PL?.live||[]) look('own hikers',w.p.group); } if(i%60===0) await nap(30); if(i>200&&G.passers.live.some(w=>{const a=(w.s-S.s)*(way==='sobo'?-1:1);return a>4&&a<9})&&shots<1){ shots=1; G.walk(false); for(let k=0;k<4;k++){G.frame1(.01);await nap(150)} window.__SHOT=1; await new Promise(r=>{window.__GO=r; setTimeout(r,9000)}); G.walk(true);} }
          return [R,(S.s-m*D.MI).toFixed(0),!!G.roam]; }""",[M,way,stick,HALF,float(os.environ.get('SPAN','400'))]) if 'picture' not in sys.argv else None
        if q is None:
            g.evaluate("""([m,way])=>{window.__RUN=(async()=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n)),d=way==='sobo'?-1:1; await G.at(m,{hour:13,weather:'clear'}); const S=G.env; S.route=way; S.tram=[{id:'moss',mi:3,next:4000},{id:'juniper',mi:3,next:4000}]; for(let i=0;i<60;i++){G.frame1(.05);await nap(120)} G.walk(true); for(let i=0;i<4000;i++){G.stepOnly(.05); if(i%40===0) await nap(20); if(i>300&&G.passers.live.some(w=>{const a=(w.s-S.s)*d;return w.dir!==d&&a>3&&a<6})) break;} for(let i=0;i<6;i++){G.frame1(.01);await nap(150)} return 1})()}""",[M,way]); g.evaluate("__RUN"); g.screenshot(path=f'boards-{T}-{how}-{way}.png',timeout=120000)
        say(T,M,how,way,'stick' if stick else 'auto',json.dumps(q)); c.close()
    b.close()
