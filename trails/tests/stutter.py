from base import *
import sys
# stutter.py <mile> <seconds> <slow-down> [walk|run] [trail]: pictures that took far longer than their neighbours while walking on High, drawing switched off. Compare versions on the same computer only
mile=float(sys.argv[1]); sec=int(sys.argv[2]); slow=float(sys.argv[3]); how=sys.argv[4] if len(sys.argv)>4 else 'walk'; T=sys.argv[5] if len(sys.argv)>5 else 'at'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']
    keep={T+'-hike-v1':hike(T,s=mile*MI,hiked=mile*MI,look=L,day=1,hour=9.5),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':T,'t':5}),T+'-net':'0'}
    c=b.new_context(viewport={'width':412,'height':892},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+D[T]+'/?q=high'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500)
    ver=g.evaluate("document.querySelector('meta[name=game-version]')?.content")
    g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail")
    g.evaluate("""()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{};window.LK=0;const l=P.linkProgram;P.linkProgram=function(x){LK++;return l.call(this,x)};
      window.FT=[];const ra=window.requestAnimationFrame;window.requestAnimationFrame=f=>ra(t=>{const a=performance.now();f(t);const e=performance.now()-a;if(e>1.5)FT.push(e)})}""")
    g.wait_for_timeout(45000); d=c.new_cdp_session(g); d.send('Emulation.setCPUThrottlingRate',{'rate':slow}); s0=g.evaluate("__btl.trail.S().s")
    if how=='run': bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bx[0],'y':bx[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':bx[0],'y':bx[1]-k}]}) for k in range(5,110,5)]
    else: g.evaluate("document.querySelector('#walk').click()")
    g.wait_for_timeout(3000); g.evaluate("FT.length=0;LK=0"); g.wait_for_timeout(sec*1000)
    f=g.evaluate("FT"); s=sorted(f); n=len(f); m=s[n//2]
    print(ver,T,how,'metres',round(g.evaluate("__btl.trail.S().s")-s0),'pictures',n,'middle',round(m,1),'p99',round(s[int(n*.99)],1),'| over 2x middle',sum(x>2*m for x in f),'over 4x',sum(x>4*m for x in f),'over 100 ms',sum(x>100 for x in f),'| programs built',g.evaluate("LK"),'| worst',[round(x) for x in s[-8:]],flush=True); b.close()
