from base import *
import base
# bonk.py [trail]: into a tree: walking stops at it, sprinting knocks out, flying fast knocks out and falls, a slow drift does not. Letting go in the air hovers at that height
T=sys.argv[1] if len(sys.argv)>1 else 'at'; ok0=ok
import re
F_='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url
    if any('8132/'+x+'/?' in u for x in D.values()): return r.fulfill(path=F_+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/(\w+)\.js',u)
    if m and m[1]==T: s_,n=re.subn(r'(\bflight\w* = )(makeFlight\w*\()',r'\1window.__FL = \2',open(F_+m[1]+'.js').read()); print('hooks',n); return r.fulfill(body=s_,content_type='text/javascript')
    return ok0(r)
base.ok=rt
MILE={'at':30.6,'pct':1500.2,'cdt':2400.5,'ft':1000}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,420,640,False,{T+'-hike-v1':hike(T,s=MILE[T]*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11,mode='peaceful'),T+'-net':'0','adminKey':'test'},T); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    aim="""(far)=>{const F=__btl.foot,P=F.P,L=F.trees(30).filter(q=>q.r>.12).map(q=>({...q,d:Math.hypot(q.x-P.x,q.z-P.z)})).filter(q=>q.d>far&&q.d<26).sort((a,b)=>a.d-b.d);for(const q of L){const ux=(q.x-P.x)/q.d,uz=(q.z-P.z)/q.d;if(F.trees(30).some(o=>{const ex=o.x-P.x,ez=o.z-P.z,f=ex*ux+ez*uz;return f>.3&&f<q.d-.5&&Math.abs(ex*uz-ez*ux)<o.r+.7}))continue;F.face(Math.atan2(-ux,-uz));window.__tree=q;return {d:+q.d.toFixed(1),r:+q.r.toFixed(2),n:L.length}}return null}"""
    def until(js,n=60,step=250):
        t=time.time()
        while time.time()-t<n:
            q=J(js)
            if q: return q
            g.wait_for_timeout(step)
        return None
    fall="(()=>{const f=__btl.foot.fall;return f&&{landed:f.landed,y:+f.y.toFixed(1),rest:+f.rest.toFixed(1)}})()"
    say('walk at tree',J(aim,3)); g.keyboard.down('w'); g.wait_for_timeout(9000); say('walking: knocked out?',J(fall)); g.keyboard.up('w'); g.wait_for_timeout(1500)
    J("document.querySelector('#stBack')?.click()"); g.wait_for_timeout(5000); a=J(aim,7); say('sprint at tree',a); g.keyboard.down('w'); g.wait_for_timeout(1200); [ (J("document.querySelector('#runBtn').click()"),g.wait_for_timeout(300)) for _ in range(2)]
    say('gait',J("__btl.foot.gait()")); q=until(fall); say('sprinting: knocked out',q); g.keyboard.up('w'); g.wait_for_timeout(2500); g.screenshot(path=f'bonk-{T}-run.png',timeout=200000); say('up again',until("!__btl.foot.fall&&'yes'")); g.wait_for_timeout(1500); say('sprint is still chosen, walks again',J("__btl.foot.gait()"))
    J("document.querySelector('#stBack')?.click()"); g.wait_for_timeout(4000); J("document.querySelector('#selfFly').click()"); g.wait_for_timeout(7000); alt=lambda:J("document.querySelector('#flyTag').textContent")
    say('up',alt()); g.keyboard.down('w'); g.wait_for_timeout(6000); say('flying',alt()); g.keyboard.up('w'); g.wait_for_timeout(5000); x=alt(); g.wait_for_timeout(6000); say('let go: hovers',x,'then',alt())
    g.keyboard.down('c'); t0=time.time()
    while time.time()-t0<60 and int((alt() or '0').split(' ft')[0].replace(',','') or 0)>14: g.wait_for_timeout(200)
    g.keyboard.up('c'); g.wait_for_timeout(3000); say('down to',alt()); a=J(aim,8); say('fly at tree',a); J("(()=>{const F=__FL.F,P=__btl.foot.P,q=window.__tree;F.yaw=F.face=Math.atan2(-(q.x-F.x),-(q.z-F.z));__FL.hover()})()"); q=until(fall,40,100); g.keyboard.up('w'); g.keyboard.up('Shift'); say('flying: knocked out',q); g.wait_for_timeout(500); g.screenshot(path=f'bonk-{T}-air.png',timeout=200000); say('down',until("__btl.foot.fall?.landed&&'on the ground'")); g.wait_for_timeout(1200); g.screenshot(path=f'bonk-{T}-lie.png',timeout=200000); say('up again',until("!__btl.foot.fall&&'yes'")); g.wait_for_timeout(2500); g.screenshot(path=f'bonk-{T}-up.png',timeout=200000); b.close()
