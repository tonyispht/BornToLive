from base import *
# shadesfit.py: the sunglasses card on a Steam Deck, a phone upright and a phone sideways, with every button in use: what it lies on (should be nothing), then the face with the glasses on
def clear(h): v=json.loads(h); v['cfg']['weather']='clear'; return json.dumps(v)
UNDER="""(()=>{const a=document.querySelector('#shadeAsk')?.getBoundingClientRect();if(!a)return 'no card';const O=[];for(const e of document.querySelectorAll('button,#fps,#ownerChip,#compass,#mile,#right,#next,#chips,#profile,#toast,#stick')){const b=e.getBoundingClientRect(),s=getComputedStyle(e);if(e.closest('#shadeAsk,.modal,.hidden,dialog')||b.width<4||s.visibility==='hidden'||+s.opacity<.05||e.id==='toast'&&!e.textContent.trim())continue;const x=Math.min(a.right,b.right)-Math.max(a.left,b.left),y=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(x>2&&y>2)O.push((e.id||e.textContent.slice(0,12))+' '+Math.round(x)+'x'+Math.round(y))}return [[a.left,a.top,a.right,a.bottom].map(Math.round),O.join(', ')||'on nothing',a.right<=innerWidth&&a.bottom<=innerHeight]})()"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg='AppalachianTrail/?'
    c=b.new_context(viewport={'width':780,'height':360},service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/'+pg in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000)
    g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':clear(hike('at',s=255.5*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=19.3)),'at-net':'0','trails-fps':'1','adminKey':'x','trails-last-animal':'eagle'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    for d,(n,w,h) in enumerate((('side',780,360),('phone',412,760),('deck',1280,800))):
        g.set_viewport_size({'width':w,'height':h}); g.evaluate("d=>{const S=__btl.trail.S();S.day=10+d;S.hour=19.3}",d); g.wait_for_timeout(1500); g.evaluate("__btl.shades.face(0)")
        for i in range(300):
            if i and not i%150 and not g.evaluate("!!document.querySelector('#shadeAsk')"): g.evaluate("()=>{const S=__btl.trail.S();S.day+=3;S.hour=19.3}"); g.wait_for_timeout(1500); g.evaluate("__btl.shades.face(0)")      # a wet day: try another
            if g.evaluate("!!document.querySelector('#shadeAsk')"): break
            g.wait_for_timeout(400)
        g.wait_for_timeout(900); say(n,g.evaluate(UNDER)); g.screenshot(path=f'fit_{n}.png',timeout=200000)
        if d<2 and g.evaluate("!!document.querySelector('#shadeAsk')"): g.evaluate("document.querySelector('#shadeAsk .no').click()")
    g.set_viewport_size({'width':700,'height':500}); g.evaluate("(()=>{const s=document.querySelector('#shadeSel');s.value='on';s.onchange()})()")
    for i in range(80):
        if g.evaluate("__btl.shades.state().drawn"): break
        g.wait_for_timeout(400)
    for i in range(14): g.mouse.move(350,200); g.mouse.wheel(0,-240)
    for k in range(4):
        g.mouse.move(250,200); g.mouse.down(); g.mouse.move(430,195,steps=5); g.mouse.up(); g.wait_for_timeout(1200); g.screenshot(path=f'face{k}.png',timeout=200000)
    say(g.evaluate("__btl.shades.state()")); b.close()
