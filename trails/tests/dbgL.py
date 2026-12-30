from playwright.sync_api import sync_playwright
from io import BytesIO
from PIL import Image
import sys,time
T0=time.time()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    c=b.new_context(viewport={'width':412,'height':760}); g=c.new_page(); g.route('**/*',lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()); g.set_default_timeout(400000); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.on('console',lambda m:print('LOG',m.text[:300]) if m.type=='error' and 'load' not in m.text else None)
    g.add_init_script("window.__notour=1;localStorage.setItem('at-net','0');localStorage.setItem('btl.hi','1')")
    g.goto('http://127.0.0.1:8132/AppalachianTrail/?test&q=med'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    PRE=open(sys.argv[1]+'.pre').read(); exec(PRE)
    g.evaluate("__btl.go('at','Appalachian Trail','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()")
    ims=[]
    def at(m=30,h=13,y=0,pi=.05):
        g.evaluate("async([m,h,y,p])=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n));const o={hour:h,yaw:y,pitch:p,weather:'clear'};await G.at(m,o);await G.landIn?.();G.run(4,.1);await nap(1500);G.walk(true);G.run(1);await G.at(m,o);G.walk(true);for(let i=0;i<4;i++){G.frame1(.06);await nap(60)}}",[m,h,y,pi]); 
    def snap(): 
        g.evaluate("for(let i=0;i<4;i++)__game.frame1(.06)"); g.wait_for_timeout(200); print('snap',round(time.time()-T0),flush=True); ims.append(Image.open(BytesIO(g.screenshot())).convert('RGB'))
    g.add_style_tag(content='body>*:not(#view){visibility:hidden!important}')
    g.evaluate("()=>{window.L=()=>{let s;__game.scene.traverse(o=>{if(o.isDirectionalLight)s=o});return s};window.R=__game.renderer}")
    exec(open(sys.argv[1]).read())
    o=Image.new('RGB',(412*len(ims),760))
    for i,x in enumerate(ims): o.paste(x,(412*i,0))
    o.save('dbg.png'); b.close()
