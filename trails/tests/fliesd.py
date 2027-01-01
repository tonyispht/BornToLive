from base import *
import base
# flies.py [trail] [hour]: fireflies at night
T=sys.argv[1] if len(sys.argv)>1 else 'at'; H=float(sys.argv[2]) if len(sys.argv)>2 else 22; ok0=ok
F_='/home/claude/dev/BornToLive/miles/'
import re
def rt(r):
    u=r.request.url
    if any('8132/'+x+'/?' in u for x in D.values()): return r.fulfill(path=F_+'index.html',content_type='text/html')
    if re.search(r'/BornToLive/miles/'+T+r'\.js',u):
        q=open(F_+T+'.js').read(); i=q.index('motes.frustumCulled = false'); print(q[i-1900:i][:300]); q=q.replace('motes.frustumCulled = false','motes.frustumCulled = false; window.MO = { motes, moteMat, moteU }',1); return r.fulfill(body=q,content_type='text/javascript')
    return ok0(r)
base.ok=rt
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=30*MI,look=LOOKS['Ridge runner'],day=60,hour=H,mode='peaceful'),T+'-net':'0'},T); g.on('console',lambda m:m.type in('error','warning') and 'ERR_' not in m.text and print(m.text[:700])); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    J("(()=>{const P=__btl.foot.P,a=MO.motes.geometry.attributes.position.array;for(let i=0;i<a.length;i+=3){a[i]=P.x+Math.random()*24-12;a[i+1]=P.y+1.6+Math.random()*6-3;a[i+2]=P.z+Math.random()*24-12}})()")
    for i in range(3): g.wait_for_timeout(3500); g.screenshot(path=f'fl{i}.png',timeout=200000)
    b.close()
from PIL import Image
o=Image.new('RGB',(1236,520)); [o.paste(Image.open(f'fl{i}.png').convert('RGB').crop((0,120,412,640)),(412*i,0)) for i in range(3)]; o.save('fls.png')
