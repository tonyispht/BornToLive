from base import *
import sys,re,os
# adshots.py dev|live [forecast,meal,share,phone]: pictures of AT-65 and AT-66 for the ad pictures and the Trailhead, from the A.T. build, High graphics (Q=med for Medium).
# 540x675 at twice the size = 1080x1350 (an ad); "phone" = 412x760 at twice the size for the Trailhead. Files ash_<name>.png. About two minutes each.
how=sys.argv[1]; WANT=(sys.argv[2] if len(sys.argv)>2 else 'forecast,meal,share').split(','); F='/home/claude/dev/BornToLive/miles/'; T='at'
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
def start(b,w,h,**S):
    c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(1200000); g.on('pageerror',lambda e:None)
    hk=json.loads(hike(T,look=LOOKS['Ridge runner'],**S)); g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(hk),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q='+os.environ.get('Q','high')); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000); g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800)
    g.evaluate("window.__days=1;document.querySelector('#trlLoad')?.remove();__game.start();__btl.fit();window.nap=n=>new Promise(r=>setTimeout(r,n));window.fr=async(n,dt=.05)=>{for(let i=0;i<n;i++){__game.stepOnly(dt);await Promise.resolve();if(i%10==0)await nap(3)}}"); return c,g
def pic(g,n,frames=6):
    g.evaluate("async(n)=>{for(let i=0;i<n;i++){__game.frame1(.04);await nap(40)}}",frames); g.wait_for_timeout(600); g.screenshot(path=f'ash_{n}.png',timeout=600000); print('shot',n,flush=True)
AT="async([m,h,w])=>{const G=__game; await G.at(m,{hour:h,weather:w}); await G.landIn?.(); await G.at(m,{hour:h,weather:w}); await fr(40); G.run(4,2)}"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for n in WANT:
        if n in ('forecast','phone'):
            # the player's own winter: day 7, 23 February, snow at 9.30 am, with a climb ahead so that the card has both places
            w,h=(540,675) if n=='forecast' else (412,760); c,g=start(b,w,h,s=105.76*MI,hiked=105.76*MI,day=7,hour=9.5,start='2027-02-17',batt=80,mpd=16,wseed=4)
            g.evaluate(AT,[105.76,9.5,'auto']); g.evaluate("()=>{const s=document.createElement('style'); s.textContent='#sheet{top:"+('108px' if n=='forecast' else '178px')+"!important;transform:translate(-50%,0)!important}#fsBtn,#bugBtn,#toast{display:none!important}'; document.head.append(s); document.querySelector('#right').click()}"); g.wait_for_timeout(500); pic(g,n); print('card',g.evaluate("(()=>{const r=document.querySelector('#sheet').getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(Math.round)})()"),flush=True); c.close()
        if n=='meal':
            c,g=start(b,540,675,s=101.26*MI,hiked=101.26*MI,day=12,hour=18,cash=300); g.evaluate(AT,[101.3,18,'clear'])
            g.evaluate("""async()=>{const G=__game,S=G.env; S.gear.stove.on=false; S.pantry={potatoes:2,pbar:2,pbwrap:1}; S.food=1.39; S.energy=48; S.hunger=1.2; document.head.insertAdjacentHTML('beforeend','<style>#hud,#fsBtn,#bugBtn,#toast{display:none!important}</style>'); document.querySelector('#lunchBtn').click();
              for(let k=0;k<900&&!document.querySelector('[data-bath="br:potatoes"]');k++){G.stepOnly(0.1); if(k%20===0) await nap(4)} document.querySelector('[data-bath="br:potatoes"]').click(); await nap(300); await fr(30)}"""); pic(g,n,10); c.close()
        if n=='share':
            c,g=start(b,540,675,s=101.26*MI,hiked=101.26*MI,day=12,hour=18.6,cash=300)
            g.evaluate("""async()=>{const G=__game,S=G.env,L=(G.D.META.shelters||[]).map(x=>x.m).filter(x=>x>102).sort((a,b)=>a-b); await G.at(L[0]-0.02,{hour:18.6,weather:'clear'}); await G.landIn?.(); await G.at(L[0]-0.02,{hour:18.6,weather:'clear'}); for(let i=0;i<200&&!(G.shelter&&G.shelter.social);i++) G.stepOnly(0.1); await fr(60);
              S.food=0.1; S.pantry={}; S.hungerSaid=2; S.hunger=1.6; document.head.insertAdjacentHTML('beforeend','<style>#hud,#fsBtn,#bugBtn,#toast{display:none!important}</style>'); G.arrive(); await fr(20); document.querySelector('#arrive [data-act="beg"]').click(); await nap(300); await fr(20)}"""); pic(g,n,10); c.close()
    b.close()
