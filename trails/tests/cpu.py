from base import *
from prof import top
import prof
# the game's own work for one picture, drawing switched off: new game against the earlier one, High, walking
mode=sys.argv[1]; m=341.88; L=LOOKS['Ridge runner']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={'at-hike-v1':hike('at',s=m*MI,hiked=364.3*MI,look=L,day=26,hour=10.8),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':412,'height':892},service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
    if mode=='classic': g.goto(R+'AppalachianTrail/classic/?q=high'); g.wait_for_function("window.__booted"); g.wait_for_timeout(2000); g.evaluate("document.querySelector('#go').click()")
    else:
        g.goto(R+'AppalachianTrail/?q=high'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail")
    g.evaluate("""()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{};
      let up=0;for(const k of ['bufferSubData','bufferData','texSubImage2D','texImage2D']){const o=P[k];P[k]=function(...a){const x=a.find(v=>v&&v.byteLength);if(x)up+=x.byteLength;return o.apply(this,a)}};
      window.FT=[];window.UP=()=>up;const ra=window.requestAnimationFrame;window.requestAnimationFrame=f=>ra(t=>{const a=performance.now();f(t);FT.push(performance.now()-a)})}""")
    g.wait_for_timeout(50000); g.evaluate("document.querySelector('#walk').click()"); g.wait_for_timeout(6000)
    d=c.new_cdp_session(g); d.send('Profiler.enable'); d.send('Profiler.setSamplingInterval',{'interval':500}); g.evaluate("FT.length=0;window.U0=UP()"); d.send('Profiler.start'); g.wait_for_timeout(20000); r=d.send('Profiler.stop')['profile']
    f=sorted(g.evaluate("FT")); n=len(f); say(mode,'frames',n,'script per picture: median',round(f[n//2],2),'mean',round(sum(f)/n,2),'ms; uploaded KB per picture',round(g.evaluate("UP()-U0")/n/1024)); top(r,30); b.close()
