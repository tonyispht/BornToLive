import sys; A0=sys.argv; sys.argv=sys.argv[:1]
exec(open('four.py').read().split("with sync_playwright")[0])
# fourkit.py: the owner's tools in the four views, on one view: scenes, single animals, camera, hour, sky, picture, full game
P={'appalachian-trail':{'aaaa1111':['Juniper',30*MI]},'pacific-crest-trail':{},'continental-divide-trail':{},'florida-trail':{}}; zoo=[]
def sock2(ws):
    sock(ws)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':860},has_touch=True,service_workers='block',accept_downloads=True); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '&pane=' in r.request.url else ok(r)); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});{const s=WebSocket.prototype.send;}"); c.route_web_socket('**/room',sock); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],(e.stack or '')[:300],flush=True)); J=g.evaluate
    g.goto(R+'PCT/news.json'); J("localStorage.setItem('adminKey','test')"); g.goto(R+'AppalachianTrail/four/'); g.wait_for_function("V[0].state==='on'"); g.wait_for_timeout(8000); say('on')
    im=[]; snap=lambda n:(g.screenshot(path=n,timeout=120000),im.append(n)); pets=lambda:J("paneOf(V[0]).api.pets().pets.map(p=>p.beast+' '+p.how)")
    J("document.querySelector('.kitB').click()"); g.wait_for_timeout(800); snap('k0.png'); J("document.querySelector('[data-k^=\"add:\"]').click()"); say('one',pets()); J("document.querySelector('[data-k=\"tab:scene\"]').click()")
    for i in range(8): J(f"document.querySelector('[data-k=\"scene:{i}\"]').click()"); print(i,pets())
    J("document.querySelector('[data-k=\"scene:0\"]').click()"); g.wait_for_timeout(9000); snap('k1.png')
    J("document.querySelector('[data-k=\"tab:view\"]').click()")
    for k in ['yaw:3.14','hour:19.6','sky:snow']: J(f"document.querySelector('[data-k=\"{k}\"]').click()")
    g.wait_for_timeout(9000); snap('k2.png')
    with g.expect_download(timeout=60000) as d: J("document.querySelector('[data-k=\"shot:1\"]').click()")
    d.value.save_as('kshot.jpg'); say('picture',d.value.suggested_filename); say('sent',sorted({(w,t) for w,t,_ in said})); J("document.querySelector('[data-k=\"x\"]').click()"); print('closed',J("!document.querySelector('#info').classList.contains('kit')")); b.close()
from PIL import Image
o=Image.new('RGB',(412*3+20,860)); [o.paste(Image.open(n).convert('RGB'),(i*422,0)) for i,n in enumerate(im)]; o.save('kit.png')
