from base import *
import sys
# grown.py <trail> <mile>: sprint 40 s without drawing, then a picture: the woods grown bit by bit must stand there, and nothing may go wrong
T=sys.argv[1]; mile=float(sys.argv[2])
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']
    keep={T+'-hike-v1':hike(T,s=mile*MI,hiked=mile*MI,look=L,day=1,hour=11),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':T,'t':5}),T+'-net':'0'}
    c=b.new_context(viewport={'width':360,'height':560},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); BAD=set(); g.on('response',lambda r:BAD.add(r.url.split('8132')[1].rsplit('/',1)[0]) if r.status==404 else None); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:400],flush=True)); g.on('console',lambda m:print('CON',m.text[:300],flush=True) if (m.type=='error' and 'ERR_' not in m.text and '404' not in m.text) or 'steady' in m.text or 'shader' in m.text.lower() else None)
    c.add_init_script("{const P=WebGL2RenderingContext.prototype;window.OFF=false;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}}")
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+D[T]+'/?q=high'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500)
    g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("OFF=true;document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail"); g.wait_for_timeout(9000)
    d=c.new_cdp_session(g); s0=g.evaluate("__btl.trail.S().s"); bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bx[0],'y':bx[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':bx[0],'y':bx[1]-k}]}) for k in range(5,110,5)]
    g.wait_for_timeout(40000); d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); g.wait_for_timeout(1500); say(T,'metres',round(g.evaluate("__btl.trail.S().s")-s0)); g.evaluate("OFF=false"); g.wait_for_timeout(22000); g.screenshot(path=f'grown-{T}.png',timeout=120000); print('404 under',BAD); b.close()
