from base import *
import sys,re,os
T,how,M=sys.argv[1],sys.argv[2],float(sys.argv[3]); JSF=sys.argv[4]; F='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if how=='dev':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':int(os.environ.get('W','440')),'height':int(os.environ.get('H','796'))},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(580000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
    h=json.loads(hike(T,s=M*MI,hiked=150*MI,look=LOOKS['Ridge runner'],day=2,hour=13))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0'})
    g.goto(R+D[T]+'/?test&q='+os.environ.get('Q','low')); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()")
    v=g.evaluate(open(JSF).read(),M); print(json.dumps(v) if not isinstance(v,list) else '\n'.join(json.dumps(x) for x in v))
    if os.environ.get('SHOT'): g.screenshot(path=os.environ['SHOT'],timeout=300000)
    b.close()
