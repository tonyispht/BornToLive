from base import *
import base,re
# movie.py [trail] [mode]: movie mode past a shelter, a water source, a road and a town: no panel, no notice, walking on; the hike as it was afterwards; stay here in Peaceful; the end of the trail
T=sys.argv[1] if len(sys.argv)>1 else 'at'; M=sys.argv[2] if len(sys.argv)>2 else 'challenge'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=20,hour=10,mode=M),T+'-net':'0'},T); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())"); g.wait_for_timeout(1000)
    st="(()=>{const s=__btl.trail.S();return JSON.stringify({s:Math.round(s.s),h:Math.round(s.hiked),day:s.day,hour:+s.hour.toFixed(1),mode:s.mode,food:+s.food.toFixed(2),en:Math.round(s.energy),visit:!!s.visit,route:s.route})})()"
    say('before',J(st)); J("document.querySelector('#menuBtn').click()"); g.wait_for_timeout(2500); g.screenshot(path=f'mv-{T}-menu.png',timeout=200000); J("document.querySelector('#movieBtn').click()"); g.wait_for_timeout(1500); g.screenshot(path=f'mv-{T}-ask.png',timeout=200000)
    say('choices',J("[...document.querySelectorAll('#event button')].map(e=>e.textContent)")); before=J(st); J("document.querySelector('#event button').click()"); g.wait_for_timeout(5000); g.screenshot(path=f'mv-{T}-bar.png',timeout=200000); g.wait_for_timeout(9000)
    vis="[...document.body.querySelectorAll('*')].filter(e=>e.id!=='view'&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).opacity>0&&e.getClientRects().length&&!['SCRIPT','STYLE'].includes(e.tagName)&&!/^(fade|whiteout)$/.test(e.id)).map(e=>e.id||e.tagName).slice(0,10)"
    say('playing',J("__btl.trail.S().visit&&!!__movie.on"),'seen on screen',J(vis)); g.screenshot(path=f'mv-{T}-play.png',timeout=200000)
    F=open(f'/home/claude/{D[T]}/src/shelters.js').read() if False else ''
    pts=J("__movie.points()"); K={}
    for k,m in pts:
        if k not in K and 5<m<400: K[k]=m
    sh=J("(()=>{const e=document.querySelector('#guideList');return null})()"); say('kinds',K)
    g.set_viewport_size({'width':300,'height':420}); J("()=>{document.querySelector('#movieBar [data-mv=pace]').click()}")
    import itertools
    for k,m in list(K.items())[:9]:
        J("m=>__movie.go(m-.012)",m); g.wait_for_timeout(1500); a=J("__btl.trail.S().s"); ev=set(); t0=time.time()
        while time.time()-t0<60:
            q=J("(()=>{const o=[...document.querySelectorAll('#event,#arrive,#camp')].filter(e=>!e.classList.contains('hidden')).map(e=>e.id);return {s:__btl.trail.S().s,o,v:+__movie.speed().toFixed(2)}})()"); ev.update(q['o'])
            if (q['s']-m*MI)>6: break
            g.wait_for_timeout(700)
        say('past',k,round(m,1),'moved',round(q['s']-a),'m','speed',q['v'],'PASSED' if q['s']>m*MI+3 else 'STUCK','panels',ev or '-')
    sp=[]
    for m in (20,45.3,60.1): J("m=>__movie.go(m)",m); g.wait_for_timeout(4000); sp.append(J("+__movie.speed().toFixed(2)"))
    say('even speed on three slopes',sp); J("()=>{document.querySelector('#movieBar [data-mv=run]').click()}"); g.wait_for_timeout(2500); say('run',J("+__movie.speed().toFixed(2)"))
    g.keyboard.press('Escape'); g.wait_for_timeout(3500); say('after Esc',J(st),'same' if J(st)==before else 'DIFFERENT '+before, 'left open',J("document.querySelector('#event').classList.contains('hidden')?'':document.querySelector('#event').textContent")); g.set_viewport_size({'width':412,'height':760}); g.wait_for_timeout(2500); g.screenshot(path=f'mv-{T}-after.png',timeout=200000)
    if M=='peaceful': J("document.querySelector('#event button').click()"); g.wait_for_timeout(3000); say('stay here',J(st))
    J("()=>{__movie.ask()}"); g.wait_for_timeout(1000); say('choices now',J("[...document.querySelectorAll('#event button')].map(e=>e.textContent)")); J("()=>{[...document.querySelectorAll('#event button')].pop().click()}"); g.wait_for_timeout(800)
    tot=J("__btl.trail.total||0"); J("()=>{__movie.start(10,1)}"); g.wait_for_timeout(1500); J("()=>{__movie.go(99999)}") ; g.wait_for_timeout(4000); say('at the end: playing',J("!!__movie.on"),J("document.querySelector('#toast').textContent"),J(st)); b.close()
