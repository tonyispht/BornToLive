from base import *
import sys,base,re,os
# selffly.py [trail] [mile]: the developer's own flight on a trail, as at home: up, drift, fly off, climb, boost, dive, hover, land, and back to a hike for which nothing counted. A made-up key; nothing leaves this machine
T=sys.argv[1] if len(sys.argv)>1 else 'at'; mile=float(sys.argv[2]) if len(sys.argv)>2 else 0.6; ok0=ok; F='/home/claude/dev/BornToLive/miles/'
def rt(r):
    u=r.request.url.split('?')[0]
    if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
    m=re.search(r'/BornToLive/miles/(\w+)\.js$',u)
    if m and m[1]==T: s,n=re.subn(r'(\bflight\w* = )(makeFlight\w*\()',r'\1window.__FL = \2',open(F+m[1]+'.js').read()); print('hooks',n); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
K='a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); keep={T+'-hike-v1':hike(T,s=mile*MI,hiked=mile*MI,look=LOOKS['Ridge runner'],day=1,hour=11),T+'-net':'0','adminKey':'test',T+'-dev':K,'at-dev':K}
    c,g=page(b,412,820,True,keep,T); walk(g); d=c.new_cdp_session(g); S0=g.evaluate("(()=>{const s=__btl.trail.S();return [s.s,s.hiked,s.mode,s.food,s.water]})()")
    st=lambda t:say(t,g.evaluate("(()=>{const F=__FL.F;return {mode:F.mode,alt:+F.alt.toFixed(1),mph:Math.round((F.speed||0)*2.237),hover:F.hover,pitch:+F.pitch.toFixed(2),tag:document.querySelector('#flyTag').textContent}})()"))
    off=lambda v:g.evaluate("v=>{if(!window.OW){window.OW=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}}window.OFF=v}",v)
    def shot(n): off(False); g.wait_for_timeout(5000); g.screenshot(path=n,timeout=120000); off(True)
    g.evaluate("window.__pad=null;navigator.getGamepads=()=>[window.__pad];window.mkpad=()=>({connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))})")
    off(True); G=lambda:g.evaluate("(()=>{const F=__FL.F;return {alt:+F.alt.toFixed(1),flying:!F.hover&&F.v>9,mph:Math.round((F.speed||0)*2.237)}})()")
    def up(): g.evaluate("document.querySelector('#selfFly').click()"); g.wait_for_timeout(4000)
    def down(): g.evaluate("window.__FL.off()"); g.wait_for_timeout(1500)
    up(); g.keyboard.down('w'); g.wait_for_timeout(200); g.keyboard.up('w'); g.wait_for_timeout(1500); say('a tap drifts',G())
    g.keyboard.down('ArrowUp'); g.wait_for_timeout(4000); a=G(); g.wait_for_timeout(3000); b_=G(); g.keyboard.up('ArrowUp'); say('arrow up held: flies and climbs',a,b_); g.keyboard.down('ArrowDown'); g.wait_for_timeout(3500); c_=G(); g.keyboard.up('ArrowDown'); say('arrow down: dives',c_)
    g.keyboard.press('h'); g.wait_for_timeout(2500); say('H hovers',G())
    for n,js in (('control pad',"__pad.buttons[12]={pressed:true,value:1}"),('left stick',"__pad.axes[1]=-1")):
        g.evaluate("()=>{window.__pad=mkpad()}"); g.wait_for_timeout(3000); g.evaluate("()=>{"+js+"}"); g.wait_for_timeout(5000); a=G(); g.wait_for_timeout(2500); b_=G(); g.evaluate("()=>{window.__pad=mkpad()}"); say(n+' up: flies and climbs',a,b_); g.evaluate("()=>{"+js.replace('[12]','[13]').replace('=-1','=1')+"}"); g.wait_for_timeout(3000); say(n+' down: dives',G()); g.evaluate("()=>{window.__pad=mkpad()}"); g.keyboard.press('h'); g.wait_for_timeout(2500)
    b.close()
