from base import *
import base,os,re
# fpsboard.py <trail>: the hiker's row for the leaderboard carries the average frames a second of this visit (stats.fps), for the owner's dashboard. The post is caught here and never sent.
T=sys.argv[1]; got=[]; F='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if '/api/board' in u and r.request.method=='POST': got.append(json.loads(r.request.post_data)); return r.fulfill(json={'ok':True},headers={'Access-Control-Allow-Origin':'*'})
    if '8132/'+D[T]+'/' in r.request.url and u.endswith('/'): return r.fulfill(path=F+'index.html',content_type='text/html')
    if '/BornToLive/miles/' in u:
        f=F+u.split('/BornToLive/miles/')[1]
        if os.path.isfile(f): return r.fulfill(path=f)
    return ok(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS+['--disable-blink-features=AutomationControlled']); c=b.new_context(viewport={'width':300,'height':300},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(240000)
    g.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=300.2*MI,hiked=310*MI,look=LOOKS['Ridge runner'],day=20,hour=11),T+'-net':'0'})
    g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    for i in range(40):
        g.wait_for_timeout(5000)
        if any('fps' in (x.get('stats') or {}) for x in got): break
    say('posts',len(got),[ (x.get('name'),x.get('stats',{}).get('fps')) for x in got]); v=[x['stats'].get('fps') for x in got if x.get('stats')]; good=bool(v) and isinstance(v[-1],(int,float)) and 0<v[-1]<200
    print('fpsboard',T,'all ok' if good else 'FAILED'); b.close(); sys.exit(0 if good else 1)
