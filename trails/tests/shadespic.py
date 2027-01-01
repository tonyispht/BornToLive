from base import *
# shadespic.py: pictures for AT-36 at the player's own place (A.T. 123.81, day 9, 7:54 pm, clear, first person): the offer, the view without and with sunglasses, and the face with them
def clear(h,view): v=json.loads(h); v['cfg'].update(weather='clear',view=view); return json.dumps(v)
W,Hh,Q=int((sys.argv[1:2] or [960])[0]),int((sys.argv[2:3] or [540])[0]),(sys.argv[3:4] or ['high'])[0]; PART=(sys.argv[4:5] or ['wear'])[0]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg='AppalachianTrail/?'
    c=b.new_context(viewport={'width':W,'height':Hh},service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/'+pg in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000)
    bad=[]; g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.on('console',lambda m: print('CON',m.text[:300],flush=True) if 'WebGLProgram' in m.text or 'sunglasses' in m.text else None)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':clear(hike('at',s=123.81*MI,hiked=125.7*MI,look=LOOKS['Ridge runner'],day=9,hour=19.85,mode='peaceful'),'first'),'at-net':'0'}); g.goto(R+pg+'q='+Q); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    # every quarter of an hour of the evening: is the sun in the eyes here? (a ridge may hide it)
    L=[]
    for q in range(8):
        h=18.25+q*.25 if PART=='scan' else 19.85; g.evaluate("h=>{__btl.trail.S().hour=h}",h); g.wait_for_timeout(2500); g.evaluate("__btl.shades.face(0)"); g.wait_for_timeout(2500); L.append((h,g.evaluate("[__btl.shades.sun().low,+__btl.shades.sun().y.toFixed(3),!!document.querySelector('#shadeAsk')]")))
        if PART=='scan': g.screenshot(path=f'sp_h{q}.png',timeout=200000)
        if PART!='scan' and L[-1][1][0]: break
    say(L)
    if PART=='scan': b.close(); sys.exit()
    for i in range(60):
        if g.evaluate("!!document.querySelector('#shadeAsk')"): break
        g.wait_for_timeout(500)
    g.screenshot(path='sp_ask.png',timeout=200000); h=g.evaluate("__btl.trail.S().hour"); g.click('#shadeAsk .yes')
    for i in range(100):
        g.evaluate("h=>{__btl.trail.S().hour=h}",h)
        if g.evaluate("__btl.shades.tint>.9&&__btl.shades.state().drawn"): break
        g.wait_for_timeout(500)
    say(g.evaluate("__btl.shades.state()")); g.screenshot(path='sp_on.png',timeout=200000)
    # the face: third person, close by, seen from the front
    g.evaluate("document.querySelector('#viewBtn').click()"); g.mouse.move(W/2,Hh*.45)
    for i in range(14): g.mouse.wheel(0,-240)
    g.mouse.down(); g.mouse.move(W/2+int(W*.3),Hh*.45,steps=6); g.wait_for_timeout(1500); g.screenshot(path='sp_f1.png',timeout=200000); g.mouse.move(W/2+int(W*.48),Hh*.45,steps=6); g.wait_for_timeout(1500); g.screenshot(path='sp_f2.png',timeout=200000); g.mouse.up()
    say(g.evaluate("__btl.shades.state()")); b.close()
