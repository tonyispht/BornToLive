from base import *
import base
# gait.py [trail]: a computer (mouse, no touch). The stick is off and can come back; the 🏃 button walks, runs, sprints with keys and controller; 🐞 opens the report; 🛠 for the owner without developer mode, in Peaceful
T=sys.argv[1] if len(sys.argv)>1 else 'at'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
MILE={'at':2106.75,'pct':1500.2,'cdt':2800.2,'ft':1000}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,1280,800,False,{T+'-hike-v1':hike(T,s=MILE[T]*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11,mode='peaceful'),T+'-net':'0','adminKey':'test'},T); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    vis="s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>3&&c.visibility!=='hidden'&&+c.opacity>.05}"
    g.set_viewport_size({'width':1280,'height':800}); g.wait_for_timeout(4000)
    say('stick',J(vis,'#stick'),'arrows',J(vis,'#stL'),'dev button',J(vis,'#devBtn'),'bug button',J(vis,'#bugBtn')); g.screenshot(path='gait0.png',timeout=200000)
    g.evaluate("()=>{window.__pad=null;navigator.getGamepads=()=>[window.__pad];window.mkpad=()=>({connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))})}")
    g.set_viewport_size({'width':480,'height':320}); g.wait_for_timeout(1500)
    sp=lambda n=8000: J("n=>new Promise(k=>{let m=0,P=__btl.foot.P,x=P.x,z=P.z,t=performance.now(),L=[];const f=()=>{const d=Math.hypot(P.x-x,P.z-z),q=(performance.now()-t)/1000;if(q>.05){L.push(d/Math.min(q,1e9));x=P.x;z=P.z;t=performance.now()}if((m+=q)>n/1000)k(+(L.slice(-4).reduce((a,b)=>a+b,0)/4).toFixed(2));else requestAnimationFrame(f)};f()})",n)
    lab=lambda:J("document.querySelector('#runBtn').textContent+(document.querySelector('#runBtn').classList.contains('on')?' on':'')+' | '+document.querySelector('#toast').textContent")
    for n,dn,up in (('arrow key',lambda:g.keyboard.down('ArrowUp'),lambda:g.keyboard.up('ArrowUp')),('controller pad',lambda:J("()=>{window.__pad=mkpad();__pad.buttons[12]={pressed:true,value:1}}"),lambda:J("()=>{window.__pad=mkpad()}"))):
        if n[0]=='c': J("()=>{window.__pad=mkpad()}"); g.wait_for_timeout(4000)
        dn(); g.wait_for_timeout(3000); a=J("__btl.foot.v?.()??null")
        for k in range(4): say(n,lab(),'m/s on screen',J("__btl.foot.gait()")); J("document.querySelector('#runBtn').click()"); g.wait_for_timeout(2500)
        J("document.querySelector('#runBtn').click()"); J("document.querySelector('#runBtn').click()") ; up(); g.wait_for_timeout(2500)
    g.set_viewport_size({'width':1280,'height':800}); g.wait_for_timeout(1500)
    J("(()=>{const s=document.querySelector('#stickSel');s.value='1';s.onchange()})()"); g.wait_for_timeout(1500); say('stick switched on',J(vis,'#stick'),J("__btl.ui.data.stick"))
    J("document.querySelector('#bugBtn').click()"); g.wait_for_timeout(6000); say('report open',J("!!document.querySelector('#reportBox')&&document.querySelectorAll('#reportBox canvas').length")); g.screenshot(path='gait1.png',timeout=200000); b.close()
