from base import *
import sys,re,os
# fctaps.py <trail> dev|live|old: the weather at the top right takes taps now (AT-65, the forecast). Nothing else may lose a tap to it:
#  - on eight screens, by day and by night (the headlamp button is there then), with and without the owner's buttons:
#    a tap anywhere on a button, the mile number or the little status bars never lands on the weather, and the weather's own tap does;
#  - in the small view (a tap on the mile number) the weather is gone, and so is its tap;
#  - while the film camera hides the controls, a tap on the weather's place opens no forecast: it brings the controls back like a tap anywhere else.
T,how=sys.argv[1],sys.argv[2]; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; bad=[]
M={'at':101.26,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]; SZ=[(1280,800),(1024,768),(800,600),(320,480),(360,604),(412,760),(780,360),(844,340)]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
LOOK="""()=>{const R=document.querySelector('#right'),rr=R.getBoundingClientRect(),cs=getComputedStyle(R),shown=rr.width>2&&cs.display!=='none'&&cs.visibility!=='hidden',name=e=>(e.id||e.textContent.trim().slice(0,14)||e.tagName);
 const vis=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>4&&r.height>4&&s.visibility!=='hidden'&&s.display!=='none'&&+s.opacity>.05&&!e.closest('.hidden')&&r.top<innerHeight&&r.left<innerWidth&&r.bottom>0&&r.right>0};
 const B=[...document.querySelectorAll('button,#mile,#chips .meters,#profile,#ownerChip,#fps,select,input,a')].filter(vis),lost=[],under=[];
 for(const b of B){const r=b.getBoundingClientRect(),x=Math.min(rr.right,r.right)-Math.max(rr.left,r.left),y=Math.min(rr.bottom,r.bottom)-Math.max(rr.top,r.top); if(shown&&x>0&&y>0) under.push(name(b)+' '+Math.round(x)+'x'+Math.round(y));
  for(const [fx,fy] of [[.5,.5],[.12,.12],[.88,.12],[.12,.88],[.88,.88]]){const e=document.elementFromPoint(r.left+r.width*fx,r.top+r.height*fy); if(e&&(e===R||R.contains(e))) lost.push(name(b)+'@'+fx+','+fy)}}
 const c=shown?document.elementFromPoint(rr.left+rr.width/2,rr.top+rr.height*.62):null;
 return {shown,box:[rr.left,rr.top,rr.width,rr.height].map(Math.round),n:B.length,lost,under,own:!!c&&(c===R||R.contains(c)),ids:B.map(e=>e.id).filter(Boolean).join(' ')}}"""
AT="async([m,h,w])=>{const G=__game; await G.at(m,{hour:h,weather:w||'clear'}); await G.landIn?.(); await G.at(m,{hour:h,weather:w||'clear'}); for(let i=0;i<12;i++) G.stepOnly(0.1); G.run(4,2)}"      # 'auto' = the hike's own weather, which has a forecast that costs 1% of the phone
def start(b,owner):
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:200]))
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=7,hour=11)); keep={T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})}
    if owner: keep.update({'adminKey':'x','trails-fps':'1','trails-last-animal':'eagle'})
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000); g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800)
    g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start();__btl.fit()"); return c,g,errs
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); seen=set()
    for owner in (0,1):
        c,g,errs=start(b,owner); who='owner' if owner else 'player'
        for hour in (11,21):
            g.evaluate(AT,[M,hour])
            for w,h in SZ:
                g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(1200); g.evaluate("()=>{for(let i=0;i<3;i++)__game.stepOnly(0.05)}"); g.wait_for_timeout(300); v=g.evaluate(LOOK); seen|=set(v['ids'].split())
                fine=v['shown'] and v['own'] and v['lost']==[] and v['under']==[]
                need(f"{T} {who} {w}x{h} at {hour}h: the weather takes its own tap and no other control's ({v['n']} controls)",fine); fine or say('    ',v)
        say(who,'controls met:',' '.join(sorted(seen))[:900])
        if not owner:
            # the small view: the weather is not shown, and its place is the view's again
            g.set_viewport_size({'width':412,'height':760}); g.wait_for_timeout(800); g.evaluate(AT,[M,11]); v0=g.evaluate(LOOK); x,y=v0['box'][0]+v0['box'][2]/2,v0['box'][1]+v0['box'][3]*.62
            g.evaluate("document.querySelector('#mile').click()"); g.wait_for_timeout(400); v=g.evaluate(LOOK); g.touchscreen.tap(x,y); g.wait_for_timeout(500)
            need(f'{T}: in the small view the weather is gone and a tap on its place opens nothing',(v['shown'],g.evaluate("document.querySelector('#sheet').classList.contains('hidden')")),(False,True))
            g.evaluate("document.querySelector('#sheet [data-close]')?.click(); document.querySelector('#hud').classList.contains('mini')&&document.querySelector('#mile').click()"); g.wait_for_timeout(400)
            # the film camera: after a quiet spell the controls fade. A tap on the weather's place must act like a tap on the view
            for w,h in ((412,760),(1280,800)):
                g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(1000); g.evaluate(AT,[M,11,'auto']); g.evaluate("()=>{const S=__game.env; S.batt=80; S.gear.phone.on=true}")
                k=g.evaluate("""async()=>{const G=__game; G.cfg.cine=1; G.walk(true); G.cine.idle(); for(let i=0;i<400&&!document.body.classList.contains('cine');i++){G.stepOnly(0.1); if(i%20==0) await new Promise(r=>setTimeout(r,2))}
                  const R=document.querySelector('#right'),r=R.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height*.62);
                  return {cine:document.body.classList.contains('cine'),k:+G.cine.k.toFixed(2),view:G.cfg.view,walking:G.mode(),x:r.left+r.width/2,y:r.top+r.height*.62,hit:!!e&&(e===R||R.contains(e)),el:e&&(e.id||e.tagName),batt:G.env.batt}}""")
                need(f'{T} {w}x{h}: the film camera comes on after a quiet spell (the test needs it)',k['cine']); say('    ',k)
                g.touchscreen.tap(k['x'],k['y']); g.wait_for_timeout(500)
                after=g.evaluate("""async(b0)=>{const G=__game,open=!document.querySelector('#sheet').classList.contains('hidden'); for(let i=0;i<40;i++){G.stepOnly(0.1); if(i%20==0) await new Promise(r=>setTimeout(r,2))}
                  return {open,cine:document.body.classList.contains('cine'),k:+G.cine.k.toFixed(2),paid:+(b0-G.env.batt).toFixed(2)}}""",k['batt'])
                need(f'{T} {w}x{h}: a tap on the hidden weather opens no forecast and costs no battery',(after['open'],after['paid']<0.5),(False,True))
                need(f'{T} {w}x{h}: that tap brings the controls back, like a tap anywhere on the view',after['cine'],False); say('    ',after)
                g.evaluate("document.querySelector('#sheet [data-close]')?.click(); __game.walk(false)"); g.wait_for_timeout(300)
                # and once the controls are back the weather opens the forecast again
                g.evaluate("()=>{for(let i=0;i<30;i++)__game.stepOnly(0.1)}"); v=g.evaluate(LOOK); g.touchscreen.tap(v['box'][0]+v['box'][2]/2,v['box'][1]+v['box'][3]*.62); g.wait_for_timeout(500)
                need(f'{T} {w}x{h}: with the controls back, a tap on the weather opens the forecast',g.evaluate("!document.querySelector('#sheet').classList.contains('hidden')&&/Forecast|Reading the sky/.test(document.querySelector('#sheet h2')?.textContent||'')"))
                g.evaluate("document.querySelector('#sheet [data-close]')?.click()"); g.wait_for_timeout(300)
        mine=[e for e in errs if 'getBoundingClientRect' not in e and "reading 'textContent'" not in e and "setting 'textContent'" not in e and "setting 'value'" not in e]
        need(f'{T} {who}: no errors on the page',mine,[]); c.close()
    b.close()
print('fctaps',T,how,'all ok' if not bad else 'FAILED: '+'; '.join(bad))
sys.exit(1 if bad else 0)
