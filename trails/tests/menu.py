import sys; sys.path.insert(0,'/home/claude/t')
from base import *
SZ=[(1366,650,0),(1600,900,0),(800,600,0),(320,480,1),(360,640,1),(412,690,1),(412,760,1),(844,340,1),(844,390,1)]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    L=LOOKS['Ridge runner']; c,g=page(b,412,760,True,{'at-hike-v1':hike('at',s=341.9*MI,hiked=341.9*MI,look=L,day=60,hour=11),'at-net':'0'}); walk(g)
    g.evaluate("document.querySelector('#menuBtn').click()"); g.wait_for_timeout(500)
    print(g.evaluate("[...document.querySelectorAll('#menu .mTab')].map(t=>t.dataset.tab+': '+[...t.querySelectorAll('.opt>span:first-child,.tile1,.tiles>*,summary')].filter(e=>!e.closest('.hidden')).map(e=>e.textContent.trim().slice(0,28)).join(' | ')).join('\\n')"))
    for mode in ('new',):
        if mode=='old': g.evaluate("""()=>{ for(const s of document.styleSheets){ try{ for(let i=s.cssRules.length-1;i>=0;i--){ const r=s.cssRules[i]; if(r.media&&/560px, 97vw|600px; padding|880px, 97vw|width: 600px/.test(r.cssText)) s.deleteRule(i); } }catch(e){} } document.querySelector('#stickSel').closest('.opt').remove(); }""")
        for w,h,t in SZ:
            g.set_viewport_size({'width':w,'height':h}); g.wait_for_timeout(700)
            say(mode,w,h,g.evaluate("""()=>{const m=document.querySelector('#menu'),B=m.querySelector('.mBody');const o=[m.scrollHeight-m.clientHeight];for(const t of B.querySelectorAll('.mTab')){const c=[...t.children].filter(e=>e.offsetHeight);const top=t.getBoundingClientRect().top;o.push(t.dataset.tab+':'+Math.round(Math.max(...c.map(e=>e.getBoundingClientRect().bottom))-top))}return o.join(' ')+' room '+Math.round(innerHeight*.96-(B.getBoundingClientRect().top-m.getBoundingClientRect().top)-14)}"""))
    b.close()
