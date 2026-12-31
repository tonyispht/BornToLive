from base import *
import sys,base,re
# body.py breath|magic [kind]|storm|gear [trail]: a long sprint leaves you winded; the kinds of trail magic; a stroke of lightning; the gear list and the pack line
what=sys.argv[1]; T='at'; ok0=ok; F='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    if u.endswith('miles/'+T+'.js'):
        s=open(F+T+'.js').read(); s,n=re.subn(r'(\bfx\d* = )(makeFx\w*\()',r'\1window.__FX = \2',s); s,m=re.subn(r'(\bbreath\d* = )(makeBreath\w*\()',r'\1window.__BR = \2',s); s,q=re.subn(r'(function build\w*\(e\d*\) \{\n\s+const g\w* = \[\],)',r'\1 __zz = (window.__E||=[]).push(e),',s); s,z=re.subn(r'(const points\w* = )(\[\.\.\.towns)',r'\1window.__PTS = \2',s); print('pts',z); s,k=re.subn(r'(magicOf\w* = \(e\) => )',r'\1window.__K || ',s); print('hooks',n,m,k,q); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); hr=22 if what=='storm' else 11; s0=255.3 if what=='storm' else 30.6
    c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=s0*MI,hiked=60*MI,look=LOOKS['Ridge runner'],day=9,hour=hr),T+'-net':'0'},T); J=g.evaluate
    if what=='magic': J("k=>window.__K=k",sys.argv[2])
    walk(g)
    if what=='breath':
        J("(()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{}})()"); J("document.querySelector('#runBtn').click()"); st=lambda n:say(n,J("[+__BR.left.toFixed(2),__BR.out,+__BR.k.toFixed(2),document.querySelector('#runBtn').className,document.querySelector('#toast').textContent,+(__btl.trail.S().s/1609.344).toFixed(3),Math.round(__btl.trail.S().energy)]")); st('run')
        J("(()=>{const o=__BR.tick;__BR.tick=(dt,e)=>o(dt*6,e)})()"); was=False
        for i in range(60):
            g.wait_for_timeout(1500); q=J("__BR.out")
            if q!=was or i%8==0: st('…'); 
            if was and not q: break
            was=q
    if what=='gear':
        print(J("(()=>{const s=__btl.trail.S();return Object.keys(s.gear)})()")); J("document.querySelector('#packBtn').click()"); g.wait_for_timeout(1500); g.screenshot(path='body-gear.png',timeout=120000); print(J("document.querySelector('#sheet').innerText.slice(0,900)"))
    if what=='storm':
        for k,d in enumerate((900,2200)): J("d=>{clearInterval(window.IV);window.IV=setInterval(()=>__FX.strike(0.12,d),60)}",d); g.wait_for_timeout(3500); g.screenshot(path=f'body-storm{k}.png',timeout=120000); g.wait_for_timeout(3000)
    if what=='magic':
        J("(()=>{const e=window.__PTS.filter(q=>q.kind==='magic')[1];window.__EV=e;const S=__btl.trail.S();S.s=e.s-9})()"); g.wait_for_timeout(9000); J("(()=>{__btl.trail.S().s=window.__EV.s-5.2})()"); g.wait_for_timeout(3000); g.screenshot(path=f'body-m-{sys.argv[2]}.png',timeout=120000); J("document.querySelector('#walk').click()"); [g.wait_for_timeout(1000) for _ in range(40) if not J("document.querySelectorAll('#event button').length")]; print(J("document.querySelector('#event').innerText")); g.screenshot(path=f'body-n-{sys.argv[2]}.png',timeout=120000); J("document.querySelector('#event button').click()"); g.wait_for_timeout(2500); print(J("[document.querySelector('#toast').textContent,__btl.trail.S().energy]"))
    b.close()
