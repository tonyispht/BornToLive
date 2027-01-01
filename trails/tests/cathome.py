from base import *
import sys
# cathome.py <trail>: own camp, night, morning, 🧻 cat hole: the hiker walks off, is seen all along, digs far from camp, comes back to the card
w=sys.argv[1]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); h=json.loads(hike(w,s=61.7*MI,hiked=61*MI,look=LOOKS['Ridge runner'],day=8,hour=20,food=8,poo=60)); h['S']['bed']={'kind':'tent'}
    c,g=page(b,412,760,True,{w+'-hike-v1':json.dumps(h),'at-net':'0'},w); walk(g); J=g.evaluate
    J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()")
    has=lambda q:J("q=>{const e=document.querySelector(q);return !!e&&e.getClientRects().length>0&&!e.disabled}",q)
    def until(q,n=110):
        for _ in range(n):
            if has(q): return True
            g.wait_for_timeout(700)
        print('never',q,J("[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.textContent.slice(0,40))")); g.screenshot(path='bed-x.png'); return False
    n=[0]
    def shot(d=2500): J("window.OFF=0"); g.wait_for_timeout(d); g.screenshot(path=f'cathome-{w}-{n[0]}.png',timeout=120000); n[0]+=1; J("window.OFF=1")
    click=lambda q:J("q=>document.querySelector(q)?.click()",q); txt=lambda:J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ').slice(0,160)")
    click('#tentBtn'); until('[data-wc=tent]'); click('[data-wc=tent]'); until('#arrive [data-act=sleep]'); click('#arrive [data-act=sleep]'); until('#campGo'); g.wait_for_timeout(1500); click('#campGo'); until('#campPrivy',150); click('#campPrivy'); until('[data-bath=cat]'); say('menu',txt()); shot(); click('[data-bath=cat]'); J("window.OFF=0"); g.wait_for_timeout(2500); shot(200); say(txt())
    until('[data-bath=squat]'); say(txt()); shot(); click('[data-bath=squat]'); g.wait_for_timeout(2500); shot(); until('[data-bath=cover]'); say(txt()); shot(); click('[data-bath=cover]')
    for _ in range(80):
        if 'Back to camp' in txt(): break
        g.wait_for_timeout(300)
    shot(1200); until('#campPrivy'); shot(); say('back',J("[document.querySelector('#campText')?.textContent,__btl.trail.S().catholes]")); b.close()
