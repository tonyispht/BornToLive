from base import *
# toast.py: where the notices stand on a Steam Deck, a phone upright and a phone sideways
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg='AppalachianTrail/?'
    c=b.new_context(viewport={'width':1280,'height':800},service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/'+pg in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':hike('at',s=300,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11),'at-net':'0','trails-fps':'1'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    for n,w,h in (('deck',1280,800),('phone',412,760),('side',780,360)):
        g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(5000); g.evaluate("__btl.trail.toast('🦅 Bald eagle','white head and tail: at least five years old',60)"); g.wait_for_timeout(2500); g.screenshot(path='to_'+n+'.png',timeout=200000)
        say(n,g.evaluate("(()=>{const r=document.querySelector('#toast').getBoundingClientRect(),H=[];for(const e of document.querySelectorAll('#fps,#next,#mile,#steer button,#campPill,#bathBtn,#bottom button')){const q=e.getBoundingClientRect();if(q.width&&getComputedStyle(e).visibility!=='hidden'&&q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top)H.push(e.id)}return [r.x|0,r.y|0,r.width|0,r.height|0,'over:',H]})()"))
    b.close()
