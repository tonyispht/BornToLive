from base import *
import base
# hole.py [trail] [name]: the hiker behind a trunk and in thick leaves, seen through the soft hole
T=sys.argv[1] if len(sys.argv)>1 else 'at'; N=sys.argv[2] if len(sys.argv)>2 else 'new'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,900,900,False,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=40,hour=12,mode='peaceful'),T+'-net':'0'},T); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    aim="""(far)=>{const F=__btl.foot,P=F.P,L=F.trees(30).filter(q=>q.r>.12).map(q=>({...q,d:Math.hypot(q.x-P.x,q.z-P.z)})).filter(q=>q.d>far&&q.d<26).sort((a,b)=>a.d-b.d);for(const q of L){const ux=(q.x-P.x)/q.d,uz=(q.z-P.z)/q.d;if(F.trees(30).some(o=>{const ex=o.x-P.x,ez=o.z-P.z,f=ex*ux+ez*uz;return f>.3&&f<q.d-.5&&Math.abs(ex*uz-ez*ux)<o.r+.7}))continue;F.face(Math.atan2(-ux,-uz));window.__tree=q;window.__q=q;return {d:+q.d.toFixed(1),r:+q.r.toFixed(2),n:L.length}}return null}"""
    say(J(aim,4)); g.keyboard.down('w')
    for _ in range(60):
        g.wait_for_timeout(300)
        if J("Math.hypot(__q.x-__btl.foot.P.x,__q.z-__btl.foot.P.z)")<1.1: break
    g.keyboard.up('w'); g.wait_for_timeout(1500); J("(()=>{const F=__btl.foot,P=F.P;F.face(Math.atan2((__q.x-P.x),(__q.z-P.z))+.12)})()"); g.wait_for_timeout(6000); J("document.querySelector('#menuBtn').blur()"); g.screenshot(path=f'hole-{N}.png',timeout=200000); b.close()
