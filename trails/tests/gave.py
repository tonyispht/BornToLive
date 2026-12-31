from base import *
import base,re,sys
# gave.py [trail]: the thank-you for a donation, with a made-up count. Nothing leaves this machine
T=sys.argv[1] if len(sys.argv)>1 else 'at'; N=[5]; Q=[0]; ok0=ok
def r2(r):
    u=r.request.url
    if re.search('8132/(AppalachianTrail|PCT|CDT|FloridaTrail)/[?]',u): return r.fulfill(path='/home/claude/serve2/BornToLive/miles/index.html',content_type='text/html')
    if u.endswith('/api/trails/donations'): Q[0]+=1; return r.fulfill(json={'count':N[0],'people':N[0],'total':85,'currency':'USD'},headers={'access-control-allow-origin':'*'})
    ok0(r)
base.ok=r2
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS+['--autoplay-policy=no-user-gesture-required']); keep={T+'-hike-v1':hike(T,s=0.6*MI,hiked=0.6*MI,look=LOOKS['Ridge runner'],day=1,hour=11),T+'-net':'0'}
    c,g=page(b,412,820,True,keep,T); c.add_init_script("0"); g.evaluate("""()=>{window.OSC=0;const o=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){if(Math.abs(this.frequency.value-784)<1)OSC++;return o.apply(this,a)};const d=Date.now;window.SKIP=0;Date.now=()=>d()+SKIP;new MutationObserver(l=>{for(const m of l)for(const n of m.addedNodes)if(n.id=='gavePill')(window.PILL??=[]).push(n.textContent)}).observe(document.body,{childList:true})}""")
    walk(g); g.mouse.click(200,300); g.wait_for_timeout(9000); st=lambda t:say(t,'asked',Q[0],'pills',g.evaluate("window.PILL||[]"),'bells',g.evaluate("OSC"),g.evaluate("localStorage['trails-gives']??'(default on)'"))
    st('after start, no new donation:'); g.evaluate("SKIP+=3e5"); g.wait_for_timeout(33000); st('five minutes on, still none:')
    g.evaluate("document.querySelector('#menuBtn').click()"); N[0]=6; g.evaluate("SKIP+=3e5"); g.wait_for_timeout(34000); st('donation while the menu is open:'); g.evaluate("document.querySelector('#menu [data-close]').click()"); g.wait_for_selector('#gavePill.on',timeout=20000); g.evaluate("(()=>{const e=document.querySelector('#gavePill').cloneNode(true);e.id='gavePill2';const s=document.createElement('style');s.textContent=document.querySelector('#gaveCss').textContent.replaceAll('#gavePill','#gavePill2');document.head.append(s);e.classList.add('on');document.body.append(e);document.querySelector('#gavePill').style.visibility='hidden'})()"); st('menu closed:'); g.wait_for_timeout(1000); g.screenshot(path='gave.png',timeout=120000); g.wait_for_timeout(7000); print('gone again',g.evaluate("!document.querySelector('#gavePill')"))
    g.evaluate("(()=>{const s=document.querySelector('#gaveSel');s.value='0';s.onchange()})()"); q=Q[0]; N[0]=7; g.evaluate("SKIP+=3e5"); g.wait_for_timeout(35000); st('switched off:'); print('asked while off:',Q[0]-q); b.close()
