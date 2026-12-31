from base import *
import base,re
# fpsq.py: the FPS counter says the graphics level that runs, and (Auto) when the game picks it; and pictures for the ad
ok0=ok; base.ok=lambda r: r.fulfill(path='/home/claude/serve2/BornToLive/miles/index.html',content_type='text/html') if re.search('8132/(AppalachianTrail|PCT|CDT|FloridaTrail)/[?]',r.request.url) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); n0=b.new_context; b.new_context=lambda **k:n0(**{**k,'device_scale_factor':2})
    c,g=page(b,432,540,True,{'at-hike-v1':hike('at',s=1840.2*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=150,hour=10),'at-net':'0','trails-fps':'1'}); walk(g); f=lambda t:say(t,g.evaluate("document.querySelector('#fps').textContent"))
    g.evaluate("window.FR=1"); f('opened with ?q=low:')
    for v in ('auto','med','high','ultra','low','auto'): g.evaluate("v=>{const q=document.querySelector('#quality');q.value=v;q.onchange({target:q})}",v); g.wait_for_timeout(3500 if v!='ultra' else 6000); f(v+':')
    g.wait_for_function("+getComputedStyle(document.querySelector('#toast')).opacity<0.03"); g.evaluate("()=>{const e=document.querySelector('#fps');e.replaceWith(Object.assign(e.cloneNode(),{textContent:'51 FPS · High (Auto)'}))}"); g.wait_for_timeout(1500); g.screenshot(path='fps-hi.png',timeout=150000); b.close()
