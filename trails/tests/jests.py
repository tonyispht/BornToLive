import json
from base import *
import sys,base,re
# jests.py camp|thief|food|lines|awk: hidden camps, the squirrel, hunger, what hikers say, company at the cat hole
what=sys.argv[1]; F='/home/claude/dev/BornToLive/miles/'; ok0=ok
def rt(r):
    if r.request.url.split('?')[0].endswith('miles/at.js'):
        s=open(F+'at.js').read(); s,a=re.subn(r'(\bjests\d* = )(makeJests\w*\()',r'\1window.__JE = \2',s); s,b=re.subn(r'(function (jestLine\w*)\()',r'setTimeout(()=>{window.__JL=\2});\n\1',s,count=1); print('hooks',a,b); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); k=int(sys.argv[2]) if len(sys.argv)>2 else 1
    import math
    def camp(k): h=abs(math.sin(k*91.7+3.1)*43758.5453)%1; h2=abs(math.sin(k*37.3+8.7)*24634.6345)%1; return (k+.15+h2*.7)*7 if h<.62 else None
    while what=='camp' and not camp(k): k+=1
    s=camp(k)-0.06 if what=='camp' else 30.2; c,g=page(b,412,760,True,{'at-hike-v1':hike('at',s=s*MI,hiked=60*MI,look=LOOKS['Ridge runner'],day=8,hour=11,food=8,hunger=1.6 if what=='food' else 0,poo=70,smell=75 if what=='lines' else 10),'at-net':'0'},'at'); walk(g); J=g.evaluate; shots=[]
    def shot(): g.screenshot(path=f'je{len(shots)}.png',timeout=120000); shots.append(f'je{len(shots)}.png')
    if what=='lines':
        for lb in (30,45,10): print(lb,J("lb=>{const s=JSON.parse(JSON.stringify(__btl.trail.S()));const o=[];for(let i=0;i<60&&o.length<9;i++){const q=__JL(s,lb);if(q)o.push(q.join(' — '))}return o}",lb))
    if what=='camp':
        g.wait_for_timeout(9000); print(k,camp(k),J("__JE.state")); q=J("__JE.state.camps[0]")
        if q:
            J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()"); d=c.new_cdp_session(g); r=J("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); tp=lambda k,x=0,y=0:d.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[{'x':x,'y':y}] if k!='touchEnd' else []}); tp('touchStart',*r); mid=False
            J("s=>{__btl.trail.S().s=s}",camp(k)*MI); g.wait_for_timeout(3000)
            for _ in range(400):
                q=J("__JE.state"); cm=q['camps'][0]; dx=cm['x']-q['me'][0]; dz=cm['z']-q['me'][1]; dist=math.hypot(dx,dz); v=q['view']; fx,fz=-math.sin(v),-math.cos(v); rx,rz=-fz,fx; fw=(dx*fx+dz*fz)/dist; rt_=(dx*rx+dz*rz)/dist; tp('touchMove',r[0]+rt_*48,r[1]-fw*48)
                if not mid and dist<24: mid=True; J("window.OFF=0"); g.wait_for_timeout(3500); shot(); J("window.OFF=1")
                if dist<5.5 or J("document.querySelector('#event').getClientRects().length>0"): break
                g.wait_for_timeout(250)
            tp('touchEnd'); J("window.OFF=0"); g.wait_for_timeout(5000); print('dist',dist,J("__JE.state"),J("document.querySelector('#event').innerText")); shot()
            if J("!!document.querySelector('[data-bath=\"cg:gift\"]')"): J("document.querySelector('[data-bath=\"cg:gift\"]').click()"); g.wait_for_timeout(2500); print(J("document.querySelector('#event').className")); shot()
    if what=='thief':
        J("__JE.rob()"); 
        for i in range(5): g.wait_for_timeout(3500); print(J("__JE.state.thief"),J("document.querySelector('#toast').textContent")); shot()
    if what=='food':
        J("__JE.feed()"); J("document.querySelector('#walk').click()"); g.wait_for_timeout(5000); print(J("__JE.state.food")); shot(); g.wait_for_timeout(6000); shot()
        for _ in range(20):
            if 'rock' in J("document.querySelector('#toast').textContent") or 'ushroom' in J("document.querySelector('#toast').textContent") or 'onut' in J("document.querySelector('#toast').textContent"): break
            g.wait_for_timeout(1000)
        print(J("document.querySelector('#toast').textContent")); shot()
    if shots: o=Image.new('RGB',(412*len(shots),760)); [o.paste(Image.open(n).convert('RGB'),(412*i,0)) for i,n in enumerate(shots)]; o.save('jests.png')
    b.close()
