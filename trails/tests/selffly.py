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
    def push(dx,dy,ms,then=None):
        x,y=206,640; d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x+dx*k/6,'y':y+dy*k/6}]}) for k in range(1,7)]; g.wait_for_timeout(ms); then and then(); d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    def holdb(w,ms,then=None):
        q=g.evaluate("w=>{const r=document.querySelector('#beastBar [data-fly='+w+']').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]}",w); d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':q[0],'y':q[1]}]}); g.wait_for_timeout(ms); then and then(); d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    off(True); print('button',g.evaluate("(()=>{const e=document.querySelector('#selfFly'),r=e.getBoundingClientRect();return [e.textContent,e.className,r.left,r.top]})()")); shot('fly-0.png')
    g.evaluate("document.querySelector('#selfFly').click()"); g.wait_for_timeout(3500); st('up'); shot('fly-1.png'); push(0,-22,3000,lambda:st('light push')); g.wait_for_timeout(1500); holdb('climb',4000,lambda:st('climbing')); st('let go')
    push(0,-60,1500,lambda:st('full push')); g.wait_for_timeout(5000); st('flying by itself'); shot('fly-2.png'); push(50,0,1500,lambda:st('turning')); push(0,-50,5000,lambda:st('stick up')); holdb('boost',7000,lambda:st('boost')); shot('fly-3.png'); holdb('dive',2500,lambda:st('dive'))
    g.evaluate("document.querySelector('#beastBar [data-fly=hover]').click()"); g.wait_for_timeout(3000); st('hover'); g.evaluate("document.querySelector('#stBack').click()"); g.wait_for_timeout(25000); st('back to the trail')
    if g.evaluate("__FL.air"): g.evaluate("document.querySelector('#selfFly').click()"); g.wait_for_timeout(25000); st('land')
    shot('fly-4.png'); print('bar',g.evaluate("[...document.querySelectorAll('#beastBar button,#visitBar button,#visitBar span')].map(e=>e.textContent)")); g.evaluate("document.querySelector('#visitBar [data-h=home]').click()"); g.wait_for_timeout(3000); print('before',S0,'after',g.evaluate("(()=>{const s=__btl.trail.S();return [s.s,s.hiked,s.mode,s.food,s.water,!!s.visit]})()")); b.close()
