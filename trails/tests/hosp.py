from base import *
import base
# hosp.py [trail]: black out on a Real Hike, out of hospital: rested, a little food and water
T=sys.argv[1] if len(sys.argv)>1 else 'at'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,700,True,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=30*MI,look=LOOKS['Ridge runner'],day=20,hour=12,food=0,water=0,energy=3,blisters=60,mode='challenge'),T+'-net':'0'},T); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    st="(()=>{const s=__btl.trail.S();return JSON.stringify({en:Math.round(s.energy),food:+s.food.toFixed(2),water:+s.water.toFixed(2),bl:Math.round(s.blisters),ache:s.ache,day:s.day,hunger:s.hunger})})()"
    say('before',J(st)); J("(()=>{const s=__btl.trail.S();s.energy=0;s.food=0;s.water=0;s.parch=99;s.spent=99;s.ache={k:60,s:40,h:20}})()"); J("document.querySelector('#walk').click()")
    for _ in range(90):
        g.wait_for_timeout(1000)
        if J("!!document.querySelector('#recovGo')"): break
        J("(()=>{const s=__btl.trail.S();s.parch=Math.max(s.parch||0,99);s.spent=Math.max(s.spent||0,99)})()")
    g.wait_for_timeout(5000); g.screenshot(path='hosp.png',timeout=200000); J("document.querySelector('#recovGo').click()"); g.wait_for_timeout(1500); say('after',J(st),J("document.querySelector('#toast').textContent")); b.close()
