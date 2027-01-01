from base import *
f=open('Hypno - Born To Live.json').read(); src=open('/home/claude/dev/BornToLive/miles/index.html').read().replace("window.__app={","window.__Keep=Keep;window.__app={",1); js=open('/home/claude/dev/BornToLive/miles/at.js').read().replace('window.__booted = true;','window.__booted = true; window.__L=(y,p)=>{yawOff=y;pitchOff=p;};window.__D=(d)=>{cfg.camDist=d;};')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',lambda r:r.fulfill(body=src,content_type='text/html') if '8132/AppalachianTrail/?' in r.request.url else r.fulfill(body=js,content_type='text/javascript') if '/at.js' in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:250],flush=True)); J=g.evaluate
    g.goto(R+'PCT/news.json'); J("localStorage.setItem('mfh-seen','v2029.01.01.0000')"); J("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-net':'0','at-hike-v1':hike('at',s=109.638*MI,hiked=109.5*MI,look=LOOKS['Ridge runner'],day=9,hour=11,name='Hypno')}); g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready&&document.querySelector('#lineup')"); g.wait_for_timeout(3000)
    g.wait_for_timeout(1000); K=J("Object.keys(localStorage).filter(k=>/btl|atelier/.test(k)).map(k=>k+':'+localStorage.getItem(k).length)"); print(K)
    s=J("t=>{const A=__app,r=__Keep.read(t);return JSON.stringify({...A.DEF,...A.migrate(r.s),name:'Hypno'})}",f); g.goto(R+'PCT/news.json')
    print(J("""s=>{const out=[];for(const k of Object.keys(localStorage)){let v;try{v=JSON.parse(localStorage.getItem(k))}catch(e){continue} if(v&&v.hairRoot&&'hair' in v){localStorage.setItem(k,s);out.push(k)} else if(Array.isArray(v)&&v[0]?.s&&/hairRoot/.test(v[0].s)){v[0].s=s;localStorage.setItem(k,JSON.stringify(v));out.push(k)}}return out}""",s)); g.wait_for_timeout(1500)
    g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready&&document.querySelector('#lineup')"); g.wait_for_timeout(30000); g.screenshot(path='ht0.png',timeout=120000); say(J("__app.UI.store().map(c=>c.n)"))
    J("document.querySelector('dialog[open]')?.close()"); J("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(15000)
    for i,(y,d) in enumerate([(0,4),(2.9,2)]): J(f"__L({y},0);__D({d})"); g.wait_for_timeout(7000); g.screenshot(path=f'ht{i+1}.png',timeout=120000)
    b.close()
from PIL import Image
o=Image.new('RGB',(412*3+20,760)); [o.paste(Image.open(f'ht{i}.png').convert('RGB'),(422*i,0)) for i in range(3)]; o.save('ht.png')
