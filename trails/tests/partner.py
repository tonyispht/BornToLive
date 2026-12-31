from base import *
import sys,base,re,os
# partner.py <trail> <mile, 0.2 before a shelter> <friend id> dev|old: a hiking partner must walk with his pack on past a shelter, never sit or lose the pack while moving (AT-20)
T=sys.argv[1]; mile=float(sys.argv[2]); who=sys.argv[3]; how=sys.argv[4]; ok0=ok; F='/home/claude/dev/'+('BornToLive' if how=='dev' else 'old')+'/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
    if m and os.path.exists(F+m[1]):
        if not m[1].endswith('.js') or m[1] in('sw.js','files.js'): return r.fulfill(path=F+m[1])
        s=open(F+m[1]).read(); s,n=re.subn(r'(const|let|var) (walkers\w*) = (?=[^;]{0,20}new Map\(\)\s*, P\w* = )',r'\1 \2 = window.__WK = ',s); m[1]==T+'.js' and print('hooks',n); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); keep={T+'-hike-v1':hike(T,s=mile*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=4,hour=8.7,tram=[{'id':who,'mi':3,'next':400}]),T+'-net':'0'}
    c,g=page(b,412,700,True,keep,T); walk(g); g.wait_for_timeout(3000)
    g.evaluate("()=>{window.OFF=0;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!OFF)return o.apply(this,a)}}OFF=1}"); d=c.new_cdp_session(g); s0=g.evaluate("__btl.trail.S().s"); bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    g.evaluate("id=>{window.LG=[];setInterval(()=>{const w=window.__WK?.get(id);if(w)window.PP=w.p;if(w)LG.push([Math.round(__btl.trail.S().s),+(w.p.gait.sit||0).toFixed(2),!!w.p.stowed,w.p.group.visible&&!!w.p.group.parent])},150)}",who)
    for _ in range(8):
        if '4' in g.evaluate("document.querySelector('#pace').textContent"): break
        g.evaluate("document.querySelector('#pace').click()"); g.wait_for_timeout(200)
    g.wait_for_timeout(12000); g.evaluate("document.querySelector('#walk').click()")
    for _ in range(16):
        g.wait_for_timeout(5000); L=g.evaluate("LG")
        if how=='old' and L and L[-1][2] and _>1 or g.evaluate("__btl.trail.S().s")-s0>420: break
        if g.evaluate("__btl.trail.S().s")==globals().get('last'): g.evaluate("[...document.querySelectorAll('.modal:not(.hidden) button')].filter(b=>/walk on|keep|hike on|close|back|leave|pass/i.test(b.textContent)).at(-1)?.click()"); g.evaluate("document.querySelector('#walk').click()")
        last=g.evaluate("__btl.trail.S().s")
    if how=='dev' and len(sys.argv)>5:
        st=lambda n:print(n,g.evaluate("[+(PP.gait.sit||0).toFixed(2),PP.stowed,!!PP.group.parent,PP.group.visible,Math.round(__btl.trail.S().s)]"),g.evaluate("[...document.querySelectorAll('.modal:not(.hidden) button,#arrive:not(.hidden) button')].map(b=>b.textContent.trim().slice(0,24)).slice(0,14)"))
        st('at the shelter'); g.wait_for_timeout(9000); st('9 s later'); g.evaluate("document.querySelector('[data-act=pass]').click()"); g.wait_for_timeout(1500); g.evaluate("{const w=document.querySelector('#walk');if(!w.classList.contains('stop'))w.click()}"); g.wait_for_timeout(26000); st('walked on')
    if how=='old': g.evaluate("OFF=0"); g.wait_for_timeout(9000); g.screenshot(path='partner-old.png',timeout=120000)
    say(T,how,'walked',round(g.evaluate("__btl.trail.S().s")-s0),'m | looks',len(L),'| seated',sum(x[1]>.2 for x in L),'| without pack',sum(x[2] for x in L),'| not there',sum(not x[3] for x in L),'| first wrong at m',next((round(x[0]-s0) for x in L if x[2]),None)); b.close()
