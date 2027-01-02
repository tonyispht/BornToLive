from base import *
# chipsbg.py <trail> [dev|live] [mile]: PCT-11, the dark plate behind the little status bars must lie behind every one of them, on a computer, a Steam Deck and both ways on a phone.
# dev = the build in /home/claude/dev (./mk.sh <trail>), live = the build in the repo. Takes pictures cb_<trail>_<screen>.png of the lower part of the screen.
import os
T=sys.argv[1]; DEV=(sys.argv[2:] or ['dev'])[0]=='dev'; M=float((sys.argv[3:] or [{'at':300.2,'pct':1280.94,'cdt':900.2,'ft':300.0}[T]])[0]); bad=[]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def dev(r):
    u=r.request.url.split('?')[0]
    if '8132/'+D[T]+'/' in r.request.url and u.endswith('/'): return r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html')
    if '/BornToLive/miles/' in u:
        f='/home/claude/dev/BornToLive/miles/'+u.split('/BornToLive/miles/')[1]
        if os.path.isfile(f): return r.fulfill(path=f)
    return ok(r)
LOOK="""(()=>{const m=document.querySelector('#chips .meters'); if(!m) return null; const R=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(x=>Math.round(x*10)/10)}, a=R(m), L=[...m.querySelectorAll('.mt')].map(R);
 const out=L.filter(r=>r[0]<a[0]-.5||r[2]>a[2]+.5||r[1]<a[1]-.5||r[3]>a[3]+.5).length, c=document.querySelector('#chips'), b=R(c);
 return {n:L.length,out,plate:a,last:L[L.length-1],chips:b,offScreen:a[0]<0||a[2]>innerWidth||L.some(r=>r[0]<0||r[2]>innerWidth||r[3]>innerHeight),laundry:!!c.querySelector('.stat'),ver:document.querySelector('meta[name=game-version]')?.content}})()"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg=D[T]+'/?'
    c=b.new_context(viewport={'width':1920,'height':902},service_workers='block'); c.route('**/*',dev if DEV else ok); g=c.new_page(); g.set_default_timeout(240000)
    g.on('pageerror',lambda e:(bad.append('error'),print('ERR',str(e)[:300],flush=True)))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=M*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=80,hour=9.19,soil=1),T+'-net':'0'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    for n,w,h in (('computer',1920,902),('laptop',1366,700),('deck',1280,800),('tablet',900,600),('phone',412,760),('small',360,640),('side',780,360)):
        g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(5000); v=g.evaluate(LOOK); say(n,v)
        g.screenshot(path=f'cb_{T}_{n}.png',clip={'x':max(0,w/2-480),'y':max(0,h-330),'width':min(w,960),'height':min(h,330)},timeout=200000)
        need(f'{T} {n}: the status bars are there',bool(v and v['n']>=7)); 
        if v: need(f'{T} {n}: bars outside the dark plate',v['out'],0); need(f'{T} {n}: bars off the screen',v['offScreen'],False)
    b.close()
print('chipsbg',T,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
