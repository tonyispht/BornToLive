import json,sys,re,math
from base import *
import base
# can.py <trail> [shelter]: carry the canister out with the real hiker, set it down, pick it up, leave it
w=sys.argv[1]; sh=len(sys.argv)>2; F='/home/claude/dev/BornToLive/miles/'; ok0=ok
def rt(r):
    u=r.request.url.split('?')[0]
    if u.endswith(f'miles/{w}.js'):
        s=open(F+w+'.js').read(); s,a=re.subn(r'(async function (canWalk\w*)\()',r'setTimeout(()=>{window.__CW=\2});\n\1',s,count=1); print('hook',a); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); h=json.loads(hike(w,s=(2.76 if sh else 61.7)*MI,hiked=61*MI,look=LOOKS['Ridge runner'],day=8,hour=17.5,food=8)); h['S']['bed']={'kind':'tent'}; h['S']['gear']['bear']={'on':True,'v':'can'}
    c,g=page(b,412,760,True,{w+'-hike-v1':json.dumps(h),'at-net':'0'},w); walk(g); J=g.evaluate
    J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()")
    has=lambda q:J("q=>{const e=document.querySelector(q);return !!e&&e.getClientRects().length>0&&!e.disabled}",q)
    def until(q,n=110):
        for _ in range(n):
            if has(q): return True
            g.wait_for_timeout(700)
        print('never',q,J("[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.textContent.slice(0,40))")); return False
    n=[0]
    def shot(d=1500): J("window.OFF=0"); g.wait_for_timeout(d); g.screenshot(path=f'can-{w}-{n[0]}.png',timeout=120000); n[0]+=1; J("window.OFF=1")
    click=lambda q:J("q=>document.querySelector(q)?.click()",q); txt=lambda:J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ').slice(0,220)")
    if sh: click('#walk')
    else: click('#tentBtn'); until('[data-wc=tent]'); click('[data-wc=tent]')
    until('#arrive [data-act="f:store"]'); g.wait_for_timeout(1500); click('#arrive [data-act="f:store"]'); until('[data-bath="cg:down"]'); g.wait_for_timeout(1500); say(txt()); shot()
    J("__CW.now.go(0,1)"); g.wait_for_timeout(2500); J("window.OFF=0"); g.wait_for_timeout(1500); shot(100); J("__CW.now.go(.4,.9)")
    wa=J("__CW.now.wa")
    for i in range(160):
        s=J("__CW.now.state"); 
        if i%12==0: say(round(s['d']),txt()[60:])
        if J("document.querySelectorAll('.canL .y').length")==4: break
        J("([i])=>{const C=__CW.now;if(i%6==0)C.face(C.wa+Math.sin(i*.13)*.5);C.go(0,1)}",[i]) if s['d']<115 else J("([i])=>__CW.now.go(Math.sin(i*.2)>0?.9:-.9,.5)",[i])
        g.wait_for_timeout(250)
    J("__CW.now.go(null)"); say('there',txt()); shot(); click('[data-bath="cg:down"]'); until('[data-bath="cg:leave"]'); g.wait_for_timeout(1500); say(txt()); shot(6000); click('[data-bath="cg:lift"]'); until('[data-bath="cg:down"]'); click('[data-bath="cg:down"]'); until('[data-bath="cg:leave"]'); click('[data-bath="cg:leave"]'); until('#arrive [data-act="f:store"]'); say('back',J("document.querySelector('#arrive [data-act=\"f:store\"]').textContent")); shot(); b.close()
