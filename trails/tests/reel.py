from base import *
import sys,base
# reel.py [trail] [places]: the developer's cinema: pictures of every shot, nothing written on them, and the hike as it was afterwards
T=sys.argv[1] if len(sys.argv)>1 else 'at'; N=int(sys.argv[2]) if len(sys.argv)>2 else 4; W,H=(412,732) if len(sys.argv)<4 or sys.argv[3]=='p' else (900,506); ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
from PIL import Image
K='a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1'
import io
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,W,H,True,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=20,hour=10,poo=20),T+'-net':'0','adminKey':'test','at-dev':K,T+'-dev':K},T); walk(g); J=g.evaluate
    J("localStorage.setItem('showcase-owner','test')") if False else None
    before=J("JSON.stringify((({s,hiked,day,hour,start,mode,poo})=>({s,hiked,day,hour,start,mode,poo}))(__btl.trail.S()))"); print('before',before,'button',J("!!document.querySelector('#devReel')")); J("__btl.trail.reelStart?__btl.trail.reelStart():document.querySelector('#devReel').click()"); g.wait_for_timeout(500); print('class',J("document.body.className")); shots=[]; seen=set(); import time; t0=time.time(); places=set()
    while time.time()-t0<int(sys.argv[5] if len(sys.argv)>5 else 480) and len(places)<=N:
        q=J("(()=>{const r=window.__reelNow&&window.__reelNow();return r&&{m:r.place.m,w:r.place.w,mood:r.mood.join(' '),st:r.state,shot:r.shot,t:r.t}})()")
        if not q: print('no reel'); break
        places.add(q['m']); key=(q['m'],q['shot'])
        if q['st']=='show' and q['t']>3 and key not in seen: seen.add(key); im=Image.open(io.BytesIO(g.screenshot(timeout=120000))).convert('RGB'); shots.append(im); print(len(shots),round(time.time()-t0),q)
        g.wait_for_timeout(400)
    vis=J("[...document.body.querySelectorAll('*')].filter(e=>e.id!=='view'&&e.id!=='reelVeil'&&getComputedStyle(e).visibility!=='hidden'&&e.getClientRects().length&&!['SCRIPT','STYLE'].includes(e.tagName)).map(e=>e.id||e.tagName).slice(0,10)"); print('visible',vis)
    g.mouse.click(200,300); g.wait_for_timeout(900); print('one tap',J("document.body.classList.contains('reel')")); J("(()=>{for(let i=0;i<2;i++)dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))})()"); g.wait_for_timeout(3000); print('after',J("document.body.classList.contains('reel')"),J("JSON.stringify((({s,hiked,day,hour,start,mode,poo})=>({s,hiked,day,hour,start,mode,poo}))(__btl.trail.S()))")); g.screenshot(path='reel-after.png',timeout=120000); b.close()
    k=6; n=len(shots); w,h=(W,H) if W<H else (W*2//3,H*2//3); o=Image.new('RGB',(w*min(k,n),h*((n+k-1)//k))); [o.paste(im.resize((w,h)),(w*(i%k),h*(i//k))) for i,im in enumerate(shots)]; o.save(f'reel-{T}.png')
