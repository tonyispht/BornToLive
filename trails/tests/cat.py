from base import *
import sys,base
# cat.py trowel|stick squat|view [mile] [trail]: the cat hole: digging, the blur, the film of the view
kind=sys.argv[1]; how=sys.argv[2]; mile=float(sys.argv[3]) if len(sys.argv)>3 else 30.6; T=sys.argv[4] if len(sys.argv)>4 else 'at'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,700,True,{T+'-hike-v1':hike(T,s=mile*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=20,hour=10,poo=70),T+'-net':'0'},T); walk(g); J=g.evaluate; d=c.new_cdp_session(g)
    J("k=>{const G=__btl.trail.S().gear;if(k==='stick'){for(const n in G)if(/trowel/.test(n))delete G[n]}else{G.trowel??={v:'plastic',on:true}}}",kind); print('gear',J("Object.entries(__btl.trail.S().gear).filter(e=>/trowel/.test(e[0])).map(e=>JSON.stringify(e))"))
    q=J("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    def drag(x,y,dx,dy,ms=0): d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*k/8,'y':y+dy*k/8}]}) for k in range(1,9)]; g.wait_for_timeout(ms); d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    drag(q[0],q[1],-40,0,9000); g.wait_for_timeout(1500); say('off',J("document.body.className"))
    click=lambda k:J("k=>{const e=document.querySelector(`[data-bath=${k}]`);e&&e.click();return !!e}",k); J("document.querySelector('#bathBtn').click()"); g.wait_for_timeout(800); print('cat',click('cat')); g.wait_for_timeout(600); print('anyway',click('anyway')); shots=[]
    def shot(n): g.screenshot(path=f'cat-{n}.png',timeout=120000); shots.append(f'cat-{n}.png')
    for k in range(3): g.wait_for_timeout(4500); shot(f'dig{k}')
    for _ in range(40):
        if J("!!document.querySelector('[data-bath=squat]')"): break
        g.wait_for_timeout(2000)
    say('hole dug',J("[...document.querySelectorAll('[data-bath]')].map(e=>e.textContent)")); shot('hole'); click(how)
    if how=='squat': g.wait_for_timeout(6000); shot('squat'); print('blur',J("(()=>{const e=document.querySelector('#censor');return e&&[e.style.opacity,e.style.width,e.style.transform,e.style.backdropFilter]})()"))
    else:
        for k in range(5): g.wait_for_timeout(5500); shot(f'view{k}')
    for _ in range(60):
        if J("!!document.querySelector('[data-bath=cover]')"): break
        g.wait_for_timeout(2000)
    say('done',J("document.querySelector('#event').innerText")); click('cover'); g.wait_for_timeout(5000); shot('fill'); g.wait_for_timeout(16000); say('end',J("[document.body.className,document.querySelector('#toast').textContent,Math.round(__btl.trail.S().poo),getComputedStyle(document.querySelector('#fade')).opacity]")); shot('end'); b.close()
    o=Image.new('RGB',(412*len(shots),700)); [o.paste(Image.open(n).convert('RGB'),(412*i,0)) for i,n in enumerate(shots)]; o.save(f'cat-{kind}-{how}.png')
