from base import *
import sys,json
from PIL import Image
# hypv.py <out> <variants.json>: [[label, {overrides}], ...] close-ups at double size, several variants in one page
out=sys.argv[1]; V=json.load(open(sys.argv[2])); s=json.load(open('hyp.json')); views=sys.argv[3].split(',') if len(sys.argv)>3 else ['face']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':560,'height':700},service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); seen=set(); g.on('pageerror',lambda e:str(e)[:80] in seen or seen.add(str(e)[:80]) or print('ERR',str(e)[:200],flush=True))
    g.goto(R+'BornToLive/?q=low'); g.wait_for_function("window.__app&&__app.UI.ready"); g.wait_for_timeout(2500); J=g.evaluate; J("document.querySelector('dialog[open]')?.close()"); g.add_style_tag(content='body>*:not(canvas):not(:has(canvas)),#app>*:not(canvas):not(:has(canvas)),dialog,#panel,#views,#tools,header,#toast{opacity:0!important}'); J("__app.UI.free=()=>({x:0,y:0,w:innerWidth,h:innerHeight,cx:0,cy:0})"); im=[]
    for lab,o in V:
        J("async s=>{const A=__app;A.UI.preset({n:'Hypno',who:'Hypno',s});await new Promise(r=>setTimeout(r,3500))}",{**s,**o}); g.wait_for_timeout(6000)
        for v in views:
            J("v=>{const C=__app.Cam,n=v.startsWith('b')&&v!=='bust'?'bust':v==='side'?'bust':v;C.t.th=.1;C.go(n==='top'?'face':n,true);C.t.ph=.02;C.t.th=v==='back'?3.05:v==='side'?1.0:v==='three'?.6:.1;C.refit?.();if(v==='top'){C.go('face',true);C.t.ph=.95;C.t.th=.5;}if(v==='full'){C.t.y=1.22;C.t.d=5.6}else if(v!=='top'){C.t.y+=.05;C.t.d*=v==='face'?1.16:1.25}for(const k in C.t)C[k]=C.t[k];window.__ck=Object.keys(C.t).map(k=>k+':'+(typeof C.t[k]==='number'?C.t[k].toFixed(2):'?'))+''}",'bust' if v=='three' else v); g.wait_for_timeout(5200); g.screenshot(path='hy.png',timeout=120000); im.append(Image.open('hy.png').convert('RGB')); say(lab,v,J('__ck'))
    b.close()
W=Image.new('RGB',(560*len(im),700))
for i,m in enumerate(im): W.paste(m,(560*i,0))
W.save(out)
