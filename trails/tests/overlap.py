from base import *
# toast.py: where the notices stand on a Steam Deck, a phone upright and a phone sideways
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg='AppalachianTrail/?'
    c=b.new_context(viewport={'width':1280,'height':800},service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/'+pg in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':hike('at',s=300,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11),'at-net':'0','trails-fps':'1','adminKey':'x','trails-last-animal':'eagle'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    for n,w,h in (('deck',1280,800),('phone',412,760),('side',780,360)):
        g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(6000); g.screenshot(path='bt_'+n+'.png',timeout=200000)
        say(n,g.evaluate("""(()=>{const L=[...document.querySelectorAll('button,#fps,#ownerChip')].filter(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>4&&s.visibility!=='hidden'&&+s.opacity>.05&&!e.closest('.modal,.hidden,dialog')&&r.top<innerHeight&&r.left<innerWidth}),O=[];for(let i=0;i<L.length;i++)for(let j=i+1;j<L.length;j++){if(L[i].contains(L[j])||L[j].contains(L[i]))continue;const a=L[i].getBoundingClientRect(),b=L[j].getBoundingClientRect(),x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(x>2&&y>2)O.push((L[i].id||L[i].textContent)+' on '+(L[j].id||L[j].textContent))}return O.length?O:'nothing on top of another ('+L.length+' buttons)'})()"""))
    b.close()
