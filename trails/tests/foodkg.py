from base import *
# foodkg.py <trail> [dev|live]: PCT-16, the food number on the little status bars must be the weight the pack shows, in the player's unit (kg or lb).
# dev = the build in /home/claude/dev (./mk.sh <trail>), live = the build in the repo. Picture fk_<trail>_<unit>.png of the lower part of a small phone.
import os
T=sys.argv[1]; DEV=(sys.argv[2:] or ['dev'])[0]=='dev'; M={'at':300.2,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]; bad=[]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def dev(r):
    u=r.request.url.split('?')[0]
    if '8132/'+D[T]+'/' in r.request.url and u.endswith('/'): return r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html')
    if '/BornToLive/miles/' in u:
        f='/home/claude/dev/BornToLive/miles/'+u.split('/BornToLive/miles/')[1]
        if os.path.isfile(f): return r.fulfill(path=f)
    return ok(r)
CHIP="""(()=>{const L=[...document.querySelectorAll('#chips .meters .mt')].map(e=>[e.querySelector('i')?.textContent,e.querySelector('b')?.textContent.replace(e.querySelector('i')?.textContent||'',''),e.getAttribute('aria-label')]); const f=L.find(x=>x[0]==='🥪'), p=L.find(x=>x[0]==='🎒'), w=L.find(x=>x[0]==='💧'); return {food:f&&f[1],label:f&&f[2],pack:p&&p[1],water:w&&w[1],S:__btl.trail.S().food}})()"""
ROW="""(()=>{const r=[...document.querySelectorAll('#pk_rows *')].map(e=>e.textContent).filter(t=>/^Food/.test(t)&&t.length<60)[0]||''; return r})()"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for wt,dist,word in (('kg','km','kilograms'),('lb','mi','pounds')):
        c=b.new_context(viewport={'width':360,'height':604},has_touch=True,service_workers='block'); c.route('**/*',dev if DEV else ok); g=c.new_page(); g.set_default_timeout(240000)
        g.on('pageerror',lambda e:(bad.append('error'),print('ERR',str(e)[:300],flush=True)))
        g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=M*MI,hiked=1370*MI,look=LOOKS['Ridge runner'],day=83,hour=11.8,food=17.1,water=1.3),T+'-net':'0','trails-units':json.dumps({'dist':dist,'wt':wt})})
        g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(4000)
        v=g.evaluate(CHIP); say(wt,v); g.screenshot(path=f'fk_{T}_{wt}.png',clip={'x':0,'y':380,'width':360,'height':224},timeout=200000)
        lb=v['S']; want=f"{lb*(0.45359237 if wt=='kg' else 1):.1f}"
        need(f'{T} {wt}: the food bar shows {want}',v['food'],want); need(f'{T} {wt}: its name says {word}',word in (v['label'] or ''))
        g.evaluate("document.querySelector('#chips .meters').click()"); g.wait_for_timeout(2500); row=g.evaluate(ROW); say(wt,'pack row:',row)
        need(f'{T} {wt}: the pack says the same ({want} {wt})',f'{want} {wt}' in row)
        c.close()
    b.close()
print('foodkg',T,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
