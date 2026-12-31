from base import *
import base
# morning.py: a night at a shelter, breakfast, the privy, and off (report AT-28)
ok0=ok; base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,760,True,{'at-hike-v1':hike('at',s=2.76*MI,hiked=2.76*MI,look=LOOKS['Ridge runner'],day=8,hour=20.5,poo=60,food=8),'at-net':'0'},'at'); walk(g); J=g.evaluate
    J("(()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(window.ON)return o.apply(this,a)}}})()")
    J("document.querySelector('#walk').click()"); has=lambda q:J("q=>{const e=document.querySelector(q);return !!e&&e.getClientRects().length>0&&!e.disabled}",q)
    def until(q,n=90):
        for _ in range(n):
            if has(q): return True
            g.wait_for_timeout(1000)
        print('never',q); g.screenshot(path='morning-x.png'); return False
    click=lambda q:J("q=>document.querySelector(q).click()",q)
    until('#arrive [data-act=sleep]'); say('shelter',J("[...document.querySelectorAll('#arrive button')].map(e=>e.textContent)")); click('#arrive [data-act=sleep]'); until('#campGo'); g.wait_for_timeout(1500); click('#campGo'); until('#campMorning button',150); say('morning',J("[...document.querySelectorAll('#camp button')].map(e=>e.textContent)")); click('#campMorning [data-mk]'); g.wait_for_timeout(3000); say('eaten',J("[...document.querySelectorAll('#camp button')].filter(e=>e.getClientRects().length).map(e=>e.textContent)")); J("window.ON=1"); g.wait_for_timeout(2500); g.screenshot(path='morning.png',timeout=120000); J("window.ON=0"); click('#campPrivy'); until('[data-bath=privy]'); click('[data-bath=privy]')
    for _ in range(60):
        k=J("(()=>{const l=[...document.querySelectorAll('[data-bath]')].filter(e=>e.getClientRects().length).map(e=>e.dataset.bath);return l})()")
        if has('#camp'): break
        if k and k[0]!='privy': click(f'[data-bath={k[0]}]')
        g.wait_for_timeout(1500)
    say('back',[has('#camp'),J("Math.round(__btl.trail.S().poo)")]); click('#campGo'); g.wait_for_timeout(3000); say('on the trail',J("[document.querySelector('#hud').className,document.querySelector('#camp').className]")); b.close()
