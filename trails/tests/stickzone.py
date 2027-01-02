from base import *
import sys,re,os
# stickzone.py <trail> dev|live|old: where a thumb brings up the walking stick (owner 2027-01-02: "it should have just a small area around the location of the button").
# On it and just beside it: yes. Well above it, or far to the side at its height: no (that is a look around, or a tap on the woods). Three screens; then the same after the stick was moved.
T,how=sys.argv[1],sys.argv[2]; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; bad=[]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
TRY="""async([dx,dy])=>{const el=document.querySelector('#stick'),r=el.getBoundingClientRect(),x=r.left+r.width/2+dx,y=r.top+r.height/2+dy,t=document.elementFromPoint(x,y)||document.body,ev=(n,X,Y)=>t.dispatchEvent(new PointerEvent(n,{pointerId:7,pointerType:'touch',isPrimary:true,clientX:X,clientY:Y,bubbles:true,cancelable:true,button:0}));
 ev('pointerdown',x,y); ev('pointermove',x+4,y-14); ev('pointermove',x+6,y-26); await new Promise(r=>setTimeout(r,60)); const on=el.className!=='rest'; ev('pointerup',x+6,y-26); await new Promise(r=>setTimeout(r,60)); return [on,Math.round(r.width),t.id||t.tagName]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for n,w,h in (('phone',412,760),('sideways',780,360),('deck',1280,800)):
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(240000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True))
        g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=300.2*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=3,hour=11,mode='peaceful'),T+'-net':'0'})
        g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.evaluate("window.__btl.ui.data.stick=1; document.body.classList.remove('nostick')"); g.wait_for_timeout(1500)
        for name,dx,dy,want in (('on the stick',0,0,True),('its edge',26,10,True),('150 px above it',0,-150,False),('90 px above it',0,-90,False),('a quarter of the screen to the left',-w*0.24,0,False)):
            v=g.evaluate(TRY,[dx,dy]); say(n,name,v); need(f'{T} {n}: {name} brings up the stick',v[0],want)
        if n=='phone': g.screenshot(path=f'sz_{T}_{how}.png',timeout=200000)
        c.close()
    b.close()
print('stickzone',T,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
