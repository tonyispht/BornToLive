from base import *
import sys,re,os
# aislefit.py <trail> dev|live|old: how much of the store's own-choice aisle is below the fold, on six screens (AT-66 added two foods to it).
T,how=sys.argv[1],sys.argv[2]; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; M={'at':101.26,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
GO="""async()=>{const G=__game,S=G.env,MI=1609.344,nap=n=>new Promise(r=>setTimeout(r,n)),until=async(f,n=900)=>{for(let k=0;k<n;k++){ if(f()) return true; G.stepOnly(0.1); if(k%20===0) await nap(4); } return !!f()};
 const TW=G.trail.points.filter(e=>e.kind==='town'&&e.s>S.s&&e.level>=1).sort((a,b)=>a.s-b.s), e=TW.find(x=>x.level>=2)||TW[0]; await G.at(e.s/MI-0.01,{hour:13,weather:'clear'}); G.run(0.3,0.1); S.cash=300; S.food=1; S.pantry={}; G.trail.fire(e); await nap(300);
 const B=()=>[...document.querySelectorAll('#event button')], vis=()=>!document.querySelector('#event').classList.contains('hidden')&&document.querySelector('#event').getBoundingClientRect().height>10, tap=async re=>{const b=B().find(x=>re.test(x.textContent)&&!x.disabled); if(!b) return false; b.click(); await nap(350); G.run(0.2,0.1); return true};
 for(const re of [/shuttle/i,/thumb|hitch/i,/walk/i]) if(await tap(re)) break;
 for(let k=0;k<12&&!(vis()&&B().some(b=>/🛒/.test(b.textContent)));k++){ await until(()=>vis(),300); if(B().some(b=>/🛒/.test(b.textContent))) break; if(!(await tap(/./))) break; }
 const hub=[document.querySelector('#event').scrollHeight,document.querySelector('#event').clientHeight]; await tap(/🛒/); await tap(/Pick your own food/); return {town:e.name,hub,n:B().length}}"""
FIT="""async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const ev=document.querySelector('#event'),L=[...ev.querySelectorAll('button')],last=L[L.length-1].getBoundingClientRect(),r=ev.getBoundingClientRect(); return {list:ev.scrollHeight,panel:ev.clientHeight,below:Math.max(0,Math.round(last.bottom-r.bottom)),back:L[L.length-1].textContent,rows:new Set(L.map(b=>Math.round(b.getBoundingClientRect().top))).size,fit:ev.dataset.fit,zoom:ev.style.zoom||'1',cols:new Set(L.map(b=>Math.round(b.getBoundingClientRect().left))).size,font:getComputedStyle(L[0]).fontSize,cut:L.filter(b=>b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1).length,top:Math.round(r.top)}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000); g.on('pageerror',lambda e:None)
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=12,hour=11,cash=300))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()")
    g.evaluate("async(m)=>{const G=__game; await G.at(m,{hour:11,weather:'clear'}); await G.landIn?.(); await G.at(m,{hour:11,weather:'clear'}); G.run(0.3,0.1)}",M)
    g.evaluate("__btl.fit()")      # the real game starts this when the trail has loaded (host.js, B.done); the test mode does not come by there
    say(T,how,g.evaluate(GO))
    for W,H in ((360,604),(412,760),(412,820),(412,880),(780,360),(1280,800)):
        g.set_viewport_size({'width':W,'height':H}); g.wait_for_timeout(700); g.evaluate("__game.run(0.2,0.1)"); v=g.evaluate(FIT); print(f'   {W}x{H}: the list is {v["list"]} px in a panel of {v["panel"]} (top at {v["top"]}), {v["rows"]} rows of {v["cols"]}, tightness {v["fit"]}, zoom {v["zoom"]}, letters {v["font"]}; the last button ({v["back"].strip()}) is {v["below"]} px below the fold; {v["cut"]} buttons cut',flush=True)
        if 'pics' in sys.argv: g.evaluate("__game.frame1(0.05)"); g.wait_for_timeout(400); g.screenshot(path=f'aisle_{T}_{how}_{W}x{H}.png',timeout=300000)
    b.close()
