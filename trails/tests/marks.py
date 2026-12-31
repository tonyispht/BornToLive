from base import *
import sys
# marks.py <trail> <mile> <every m> <page folder: dev|old>: the marked trees must stand there from far off, at their full size, and never grow or turn up while you walk (AT-16)
T=sys.argv[1]; mile=float(sys.argv[2]); ev=int(sys.argv[3]); how=sys.argv[4] if len(sys.argv)>4 else 'dev'
import base,re,os; ok0=ok; F='/home/claude/dev/'+('BornToLive' if how=='dev' else 'old')+'/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
    if m and os.path.exists(F+m[1]):
        if not m[1].endswith('.js') or m[1] in('sw.js','files.js'): return r.fulfill(path=F+m[1])
        return r.fulfill(body=re.sub(r'([A-Za-z_$][\w$]*)\.dot ?= ?([A-Za-z_$][\w$]*)\.dot\b',r'window.__W=\1,\1.dot=\2.dot',open(F+m[1]).read(),count=1),content_type='text/javascript')
    return ok0(r)
base.ok=rt
SEE="""()=>{const W=__W,P=__btl.foot.P,LK=W.q.lod,out={};const names=['trunk','pinetrunk','cypresstrunk'].filter(n=>W.kindOf[n]);const cell={};for(const n of names)cell[W.kindOf[n][0].cell]=n;
 for(const c of W.chunks.values())for(const g of c.packed)if(names.includes(g.k.name))for(let i=0;i<g.n;i++){const x=g.m[i*16+12],z=g.m[i*16+14],d=Math.hypot(x-P.x,z-P.z);let size=1;if(g.k.cell<0){const h=v=>v-Math.floor(v),far=g.k.far,e=Math.min(far[far.length-1]*LK,80)*(.6+.4*h(7.13)),t=Math.min(1,Math.max(0,(d-e*.68)/(e*.32)));size=1-t*t*(3-2*t)}out[Math.round(x)+','+Math.round(z)]=[d,size]}
 for(const o of W.outer.values())for(let i=0;i<o.n;i++)if(cell[o.B[i*4+2]])out[Math.round(o.A[i*4])+','+Math.round(o.A[i*4+2])]=[Math.hypot(o.A[i*4]-P.x,o.A[i*4+2]-P.z),1];return out}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); s=mile*MI; DIR={'route':'sobo'} if T=='at' else {}; keep={T+'-hike-v1':hike(T,s=s,hiked=6*MI,look=LOOKS['Ridge runner'],day=1,hour=11,**DIR),T+'-net':'0'}
    c,g=page(b,412,700,True,keep,T); walk(g); g.wait_for_timeout(4000); g.screenshot(path=f'marks-{T}-{how}.png',timeout=120000)
    g.evaluate("()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{}}"); d=c.new_cdp_session(g); s0=g.evaluate("__btl.trail.S().s"); bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    g.evaluate("f=>{window.LOG={};setInterval(()=>{const o=eval('('+f+')')();for(const k in o)(LOG[k]??=[]).push(o[k].map(v=>+v.toFixed(2)))},150)}",SEE)
    d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bx[0],'y':bx[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':bx[0],'y':bx[1]-k}]}) for k in range(5,110,5)]; g.wait_for_timeout(45000)
    L=g.evaluate("LOG"); say(T,how,'walked',round(g.evaluate("__btl.trail.S().s")-s0),'m, marked trees seen',len(L)); near=[v for v in L.values() if min(x[0] for x in v)<20]
    print('  came within 20 m:',len(near),'| first there at (m)',[round(v[0][0]) for v in near],'| smallest size shown on the way in',[min(x[1] for x in v[:[x[0] for x in v].index(min(x[0] for x in v))+1]) for v in near]); b.close()
