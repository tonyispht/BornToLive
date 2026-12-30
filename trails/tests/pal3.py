from playwright.sync_api import sync_playwright
import time
T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
from PIL import Image
W=Image.new('RGB',(412*4,760))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for n,(i,d,m) in enumerate((('pct','PCT',300),('cdt','CDT',900),('ft','FloridaTrail',200))):
        c=b.new_context(viewport={'width':412,'height':760},service_workers='block'); c.route('**/*',lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()); g=c.new_page(); g.set_default_timeout(200000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.on('console',lambda m:print('LOG',m.text[:300],flush=True) if m.type=='error' and 'load' not in m.text else None)
        g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(f'http://127.0.0.1:8132/{d}/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000); exec(open('pal.py.pre').read())
        g.evaluate(f"__btl.go('{i}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start();__btl.trail={S:()=>__game.S,save(){},toast(){},temp:()=>60}")
        g.evaluate("async m=>{const G=__game;await G.at(m,{hour:11,yaw:.35,pitch:.05,weather:'clear'});G.walk(true);for(let i=0;i<45;i++){G.frame1(.06);await new Promise(r=>setTimeout(r,40))}}",m); g.screenshot(path='x.png'); W.paste(Image.open('x.png').convert('RGB'),(412*n,0)); W.save('jl.png')
        say(i,'people',g.evaluate("(()=>{let n=0;__game.scene.traverse(o=>{if(o.name==='person')n++});return n})()"),g.evaluate("JSON.stringify(__game.S.palMi)"))
        if i=='ft':
            g.evaluate("()=>{document.querySelector('#menuBtn,#menuB,[data-menu]')?.click()}"); g.wait_for_timeout(400); g.evaluate("document.querySelector('#menu')?.classList.remove('hidden')"); g.wait_for_timeout(700); g.screenshot(path='x.png'); W.paste(Image.open('x.png').convert('RGB'),(412*3,0)); W.save('jl.png'); say('menu scroll',g.evaluate("(()=>{const m=document.querySelector('#menu');return [m.scrollHeight,m.clientHeight]})()"))
        c.close()
    b.close()
