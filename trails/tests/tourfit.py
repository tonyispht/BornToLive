from base import *
import sys,re,os
# tourfit.py <trail> dev|live|old: the tour (☰ > How to play) on four screens. Every card must lie on the screen with its buttons in sight, whatever is
# written on it. AT-65 added a sentence to "Where you are" (tap the weather for the forecast): that card must say so. Prints each card's height and
# whether it lies over the thing it points at (some did before; that is only reported).
T,how=sys.argv[1],sys.argv[2]; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; M={'at':101.26,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]; bad=[]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
TOUR="""async()=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n)); G.tour.end(); await nap(200); G.run(0.2,0.1); G.tour.start(); await nap(500); const out=[];
 for(let i=0;i<18&&G.tour.step>=0;i++){ G.frame1(0.05); await nap(350); const c=document.querySelector('#tour .card'),r=c.getBoundingClientRect(),g=document.querySelector('#tour .ring').getBoundingClientRect(),go=c.querySelector('[data-tour=next]').getBoundingClientRect();
  out.push({t:c.querySelector('h2').textContent,say:c.querySelector('p').textContent,h:Math.round(r.height),fits:r.top>=0&&r.bottom<=innerHeight+0.5&&r.left>=0&&r.right<=innerWidth+0.5&&c.scrollHeight<=c.clientHeight+1&&go.bottom<=innerHeight+0.5&&go.height>20,over:g.width>2&&!(r.bottom<=g.top||r.top>=g.bottom||r.right<=g.left||r.left>=g.right)});
  c.querySelector('[data-tour=next]').click(); await nap(250); } return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000); g.on('pageerror',lambda e:None)
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=12,hour=11))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start();__btl.fit()")
    g.evaluate("async(m)=>{const G=__game; await G.at(m,{hour:11,weather:'clear'}); await G.landIn?.(); await G.at(m,{hour:11,weather:'clear'}); G.run(0.3,0.1)}",M)
    for n,W,H in (('small phone',360,604),('phone',412,760),('sideways',780,360),('deck',1280,800)):
        g.set_viewport_size({'width':W,'height':H}); g.wait_for_timeout(700); L=g.evaluate(TOUR); off=[x['t'] for x in L if not x['fits']]
        need(f'{T}: {n} ({W}x{H}): all {len(L)} cards of the tour lie on the screen with Next in sight',off,[])
        w=[x for x in L if 'Where you are' in x['t']]; need(f'{T}: {n}: "Where you are" says that a tap on the weather gives the forecast',bool(w) and 'tap the weather for the forecast' in w[0]['say'])
        print('   '+' · '.join(f"{x['t'].split(' ',1)[-1][:16]} {x['h']}{'*' if x['over'] else ''}" for x in L),'   (* = lies over what it points at)',flush=True)
    b.close()
print('tourfit',T,how,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
