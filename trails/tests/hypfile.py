from base import *
import base64
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':560,'height':700},service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:250],flush=True)); J=g.evaluate
    g.goto(R+'BornToLive/?q=med'); g.wait_for_function("window.__app&&__app.UI.ready"); g.wait_for_timeout(2500); J("document.querySelector('dialog[open]')?.close()")
    print('unknown',J("s=>Object.keys(s).filter(k=>!(k in __app.S))",json.load(open('hyp.json'))))
    f=J("""async s=>{const A=__app; A.UI.preset({n:'Hypno',who:'Hypno',s}); await new Promise(r=>setTimeout(r,16000)); const t=await A.UI.shot(240,320,3); const o={...s,sex:1}; return JSON.stringify({game:'Born To Live',kind:'character',v:A.VERSION,name:'Hypno',s:o,t})}""",json.load(open('hyp.json'))); open('Hypno - Born To Live.json','w').write(f); o=json.loads(f); open('hthumb.webp','wb').write(base64.b64decode(o['t'].split(',')[1])); print(len(f)); b.close()
from PIL import Image; i=Image.open('hthumb.webp').convert('RGB'); i.resize((480,640)).save('hthumb.png')
