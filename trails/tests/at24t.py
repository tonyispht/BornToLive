from base import *
import sys,base,re
# at24t.py cliff|hospital|road|rain: goofus's report AT-24, each in the running game
W=sys.argv[1]; ok0=ok; F='/home/claude/dev/'+__import__('os').environ.get('B','BornToLive')+'/miles/'; mile={'cliff':0.6,'hospital':0.6,'road':float(sys.argv[2]) if len(sys.argv)>2 else 274.6,'rain':81.17}[W]
def rt(r):
    u=r.request.url.split('?')[0]
    if u.endswith('8132/AppalachianTrail/'): return r.fulfill(path=F+'index.html',content_type='text/html')
    if u.endswith('/miles/at.js'):
        s=open(F+'at.js').read()
        def p(a,b,n=1):
            global s_; q,k=re.subn(a,b,s); print('patch',k); return q
        if W=='cliff': s=p(r'drop1 > 1 && drop4 > 4\.3 && roam\.auto',r'(window.__CL || drop1 > 1 && drop4 > 4.3) && roam.auto')
        if W=='hospital': s=p(r'\n(\s*)function collapse\((\w+)\) \{',r'\n\1window.__CO = collapse; function collapse(\2) {')
        s=p(r'(\w+)\.shoulder\((\w+), (\w+), (\w+)\)',r'(window.__LK = () => [laneK, \2.x, \2.z], \1.shoulder(\2, \3, \4))')
        if W=='road': s=p(r'(function realRoad\w*\((\w+), (\w+), (\w+), (\w+), (\w+)\) \{)(?=[\s\S]{0,200}?(\bD\d*)\.frame)',r'\1 { const c = []; for (let i = -34; i <= 34; i++) { const q = \7.pathPos(\5 + i * 4, {}); c.push({ x: q.x, z: q.z, y: q.y }); } return { chain: c, name: "Test road" }; }'); s=p(r'(\w+)\.next = 7 \+ Math\.random\(\) \* 14',r'\1.next = 5')
        if W=='rain': s=p(r'(\brainNow = \(\) => )',r'\1window.__RAIN != null ? window.__RAIN : ')
        return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); x={'poo':97,'pee':60,'needT':0} if W=='hospital' else {}
    c,g=page(b,560,700,True,{'at-hike-v1':hike('at',s=mile*MI,hiked=mile*MI,look=LOOKS['Ridge runner'],day=4,hour=9,**x),'at-net':'0'}); g.evaluate("window.__RAIN=1") if W=='rain' else 0; walk(g)
    J=lambda e:g.evaluate(e); S="(()=>{const s=__btl.trail.S();return {mile:+(s.s/1609.344).toFixed(3),poo:Math.round(s.poo),soil:s.soil||0,falls:s.falls||0,day:s.day,hour:+s.hour.toFixed(2),wet:+(s.wet||0).toFixed(2)}})()"; T=lambda:J("document.querySelector('#toast').textContent"); say('start',J(S))
    if W=='cliff':
        d=c.new_cdp_session(g); q=J("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':q[0],'y':q[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':q[0]-k,'y':q[1]}]}) for k in range(5,60,5)]; g.wait_for_timeout(9000); d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); g.wait_for_timeout(1500); print('off trail',J("document.body.className"),J("document.querySelector('#next').textContent")); J("window.__CL=1;document.querySelector('#stBack').click()"); g.wait_for_timeout(4000); print('toast',T(),'| class',J("document.body.className"),J(S))
    if W=='hospital':
        J("__CO('spent')"); g.wait_for_timeout(6000); J("document.querySelector('#recovGo').click()"); g.wait_for_timeout(9000); print('back',J(S),'| toast',T())
    if W=='rain':
        J("()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}window.OFF=1}"); J("document.querySelector('#walk').click()"); g.wait_for_timeout(1000)
        for _ in range(40):
            if J("!!document.querySelector('[data-act=dry]')"): break
            g.wait_for_timeout(2500); q=J("[...document.querySelectorAll('#event:not(.hidden) button,#arrive:not(.hidden) button')].filter(e=>e.offsetParent).map(e=>e.textContent.trim())")
            if q: print('panel',q[:8],J("window.__RAIN")); J("([...document.querySelectorAll('#event:not(.hidden) button,#arrive:not(.hidden) button')].filter(b=>/walk on|pass it|keep|leave|hike on|not now|bye|nod|wave/i.test(b.textContent)).at(-1)||[...document.querySelectorAll('#event:not(.hidden) button')].at(-1))?.click()"); g.wait_for_timeout(1500)
            J("{const w=document.querySelector('#walk');if(!w.classList.contains('stop')&&!document.querySelector('[data-act=dry]'))w.click()}")
        say('at shelter',J(S)); J('OFF=0'); J("document.querySelector('[data-act=dry]').click()"); g.wait_for_timeout(6000); print(J("document.querySelector('#camp').innerText"),J(S)); g.screenshot(path='dry.png',timeout=120000); J("document.querySelector('#campDry').click()"); g.wait_for_timeout(1000); print(J("document.querySelector('#camp').innerText"),J(S)); J("window.__RAIN=0;document.querySelector('#campDry').click()"); g.wait_for_timeout(1000); print(J("document.querySelector('#camp').innerText")); J("document.querySelector('#campBack').click()"); g.wait_for_timeout(1500); print('back at shelter',J("!!document.querySelector('[data-act=sleep]')")); J("document.querySelector('[data-act=pass]').click()"); g.wait_for_timeout(3000); print('walking',J(S))
    if W=='road':
        J("()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}window.OFF=1;window.LG=[];setInterval(()=>{const s=__btl.trail.S(),k=window.__LK?.();if(k)LG.push([+(s.s/1609.344).toFixed(2),+k[0].toFixed(1)])},500)}"); J("document.querySelector('#pace').click()"); J("document.querySelector('#walk').click()")
        for k in range(11):
            g.wait_for_timeout(15000); L=J("LG"); print(k,L[-1],'widest',max(abs(q[1]) for q in L),J("[...document.querySelectorAll('.modal:not(.hidden) h2')].map(e=>e.textContent)"),flush=True)
            if J("!!document.querySelector('.modal:not(.hidden) button')"): J("[...document.querySelectorAll('.modal:not(.hidden) button')].filter(b=>/walk on|keep|cross|pass|back|not now|close|hike/i.test(b.textContent)).at(-1)?.click()"); g.wait_for_timeout(800); J("{const w=document.querySelector('#walk');if(!w.classList.contains('stop'))w.click()}")
            if abs(L[-1][1])>2 and not globals().get('sh'): sh=1; J("OFF=0"); g.wait_for_timeout(6000); g.screenshot(path='road.png',timeout=120000); J("OFF=1")
    b.close()
