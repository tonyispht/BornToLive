from base import *
import re,os
F='/home/claude/dev/old/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
    if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
# toast.py: where the notices stand on a Steam Deck, a phone upright and a phone sideways
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg='AppalachianTrail/?'
    c=b.new_context(viewport={'width':1280,'height':800},service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(240000)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':hike('at',s=300,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11),'at-net':'0'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    g.wait_for_timeout(75000); print('notice shown:',g.evaluate("(()=>{const e=document.querySelector('#newVer');return !!e&&!e.hidden&&getComputedStyle(e).display!=='none'&&e.getBoundingClientRect().width>0})()"),g.evaluate("(()=>{const e=document.querySelector('#newVer');if(!e)return null;const r=e.getBoundingClientRect(),f=document.querySelector('#fsBtn')?.getBoundingClientRect();return {notice:[r.left,r.top,r.right,r.bottom].map(Math.round),fs:f&&[f.left,f.top,f.right,f.bottom].map(Math.round)}})()"),flush=True)
    for n,w,h in (('phone',412,760),('small',360,604),('side',780,360),('deck',1280,800)):
        g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(6000); g.screenshot(path='nv_'+n+'.png',timeout=200000)
        say(n,g.evaluate("""(()=>{const L=[...document.querySelectorAll('button,#fps,#ownerChip')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>4&&s.visibility!=='hidden'&&+s.opacity>.05&&!e.closest('.modal,.hidden,dialog')&&r.top<innerHeight&&r.left<innerWidth}),O=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){if(L[i].contains(L[j])||L[j].contains(L[i]))continue;const a=L[i].getBoundingClientRect(),b=L[j].getBoundingClientRect(),x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(x>2&&y>2)O.push((L[i].id||L[i].textContent)+' on '+(L[j].id||L[j].textContent))}return O.length?O:'nothing on top of another ('+L.length+' buttons)'})()"""))
    b.close()
