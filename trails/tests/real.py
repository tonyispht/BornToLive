import json,sys,re
from base import *
import base
# real.py <trail> <town mile> <night mile>: pack sheet (sore body, ibuprofen, boxes from home), a thumb at the road, a dry spring, eyes in the dark
w=sys.argv[1]; TM=float(sys.argv[2]); only=sys.argv[3] if len(sys.argv)>3 else ''; F='/home/claude/dev/BornToLive/miles/'; ok0=ok
def rt(r):
    u=r.request.url.split('?')[0]
    if u.endswith(f'miles/{w}.js'):
        s=open(F+w+'.js').read(); s,a=re.subn(r'realism = makeRealism\(',r'realism = window.__RE = makeRealism(',s); s=s.replace('bathSpot?.work?.aim(dt);','bathSpot?.work?.aim(dt); if (bathSpot?.work) window.__D = { n: (window.__D?.n||0)+1, r: bathSpot.work.reach?.toArray(), q: [bathSpot.x,bathSpot.y,bathSpot.z,bathSpot.yaw], third, arK: player.gait.arK, sq: player.gait.sq, hand: (()=>{const v=player.group.position.clone(); player.bones["hand.R"].getWorldPosition(v); return v.toArray()})() };'); s,b_=re.subn(r'\n(\s*)trail = createTrail\(',r'\n\1trail = window.__TR = createTrail(',s); print('hook',a,b_); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    def run(tag,**k):
        h=json.loads(hike(w,look=LOOKS['Ridge runner'],**k)); c,g=page(b,412,760,True,{w+'-hike-v1':json.dumps(h),'at-net':'0'},w); walk(g); J=g.evaluate
        J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()"); return c,g,J
    def shot(g,n,d=2500): g.evaluate("window.OFF=0"); g.wait_for_timeout(d); g.screenshot(path=f'real-{w}-{n}.png',timeout=120000); g.evaluate("window.OFF=1")
    vis="[...document.querySelectorAll('#event button')].filter(e=>e.getClientRects().length).map(e=>e.textContent)"
    if 'p' in only or not only:
        c,g,J=run('pack',s=3*MI,hiked=3*MI,day=1,hour=10,food=8,ache={'k':66,'s':48,'h':10},shoeMi=455,mm={'shoe':1})
        J("document.querySelector('#pack,#packBtn,[data-open=pack]')?.click()"); g.wait_for_timeout(1500); say('sheet',J("document.querySelector('#sheet').innerText.replace(/\\n+/g,' | ').slice(0,900)")); shot(g,'pack')
        J("[...document.querySelectorAll('#sheet button')].find(e=>/ibuprofen/.test(e.textContent))?.click()"); g.wait_for_timeout(500); say('ibu',J("[__btl.trail.S().ibuN,document.querySelector('#sheet .good')?.textContent]"))
        J("[...document.querySelectorAll('#sheet button')].find(e=>/boxes/.test(e.textContent))?.click()"); g.wait_for_timeout(1500); say('boxes',J(vis)); J("document.querySelector('[data-bath=\"cg:0\"]').click()"); g.wait_for_timeout(1200); J("document.querySelector('[data-bath=\"cg:1\"]').click()"); g.wait_for_timeout(1200); say('after',J(vis),J("[__btl.trail.S().mail,__btl.trail.S().cash]")); shot(g,'boxes'); J("[...document.querySelectorAll('#event button')].pop().click()"); g.wait_for_timeout(800); say('closed',J("document.querySelector('#event').className")); c.close()
    if 'h' in only or not only:
        c,g,J=run('hitch',s=(TM-.02)*MI,hiked=60*MI,day=8,hour=10,food=6,smell=80); say(J("([m])=>{const e=__TR.points.find(e=>e.kind==='town'&&Math.abs(e.m-m)<.6);const S=__btl.trail.S();return [e&&e.name,e&&e.s/1609.344,S.s/1609.344]}",[TM])); J("document.querySelector('#walk').click()")
        for _ in range(60):
            if J("[...document.querySelectorAll('#event button')].some(e=>/thumb/.test(e.textContent))"): break
            g.wait_for_timeout(700)
        say(J(vis)); J("[...document.querySelectorAll('#event button')].find(e=>/thumb/.test(e.textContent))?.click()"); g.wait_for_timeout(1500); say(J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ')")); shot(g,'thumb',5000); say(J('window.__D'))
        J("[...document.querySelectorAll('#event button')].find(e=>/sign/.test(e.textContent))?.click()"); g.wait_for_timeout(700)
        for _ in range(25):
            e=J("[...document.querySelectorAll('#event button')].findIndex(e=>/Wait for a ride/.test(e.textContent))")
            if e<0: break
            say(J("document.querySelector('#event .good')?.textContent")); J("i=>document.querySelectorAll('#event button')[i].click()",e); g.wait_for_timeout(700)
        g.wait_for_timeout(2500); say('in town',J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ').slice(0,260)")); c.close()
    if 'n' in only or not only:
        c,g,J=run('night',s=30*MI,hiked=30*MI,day=3,hour=22.5,food=8,water=3); J("__RE.eyes.soon()"); J("window.OFF=0;document.querySelector('#walk').click()")
        for i in range(8):
            g.wait_for_timeout(1500); st=J("__RE.eyes.state")
            if st['eyes'] and st['spider']: J("document.querySelector('#walk').click()"); g.wait_for_timeout(2500); g.screenshot(path=f'real-{w}-eyes.png',timeout=120000); say(st,J("document.querySelector('#toast')?.innerText")); break
        c.close()
    if 'd' in only or not only:
        c,g,J=run('dry',s=100*MI,hiked=100*MI,day=12,hour=12); say('sources',J("(()=>{const W=__TR.points.filter(e=>e.kind==='water');const S=__btl.trail.S();const o={},s0=String(S.start);for(const m of ['04-01','06-15','09-10','11-20']){S.start=s0.slice(0,-5)+m;o[m]=W.filter(e=>__TR.dry(e)).length}return [W.length,o,s0]})()")); c.close()
    b.close()
