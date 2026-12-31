from base import *
# picture cost on High: triangles, passes, and the time of one picture on this (software) chip, which goes with the pixels' work
mode,q=sys.argv[1],sys.argv[2]; m=float(sys.argv[3]); L=LOOKS['Ridge runner']; R=R.replace('8132','8133') if mode=='live' else R
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={'at-hike-v1':hike('at',s=m*MI,hiked=364.3*MI,look=L,day=26,hour=10.8),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':412,'height':892},service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('console',lambda m:print('LOG',m.text[:500]) if m.type=='error' and 'THREE' in m.text else None); g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
    c.add_init_script("""(()=>{window.CC={d:0,t:0,f:0,P:{}};const P=WebGL2RenderingContext.prototype;let fb='screen',vp='';const o1=P.bindFramebuffer;const ids=new Map();P.bindFramebuffer=function(t,f){fb=f?(ids.has(f)||ids.set(f,ids.size),ids.get(f)):'screen';return o1.apply(this,arguments)};const o2=P.viewport;P.viewport=function(x,y,w,h){vp=w+'x'+h;return o2.apply(this,arguments)};
     for(const [k,n] of [['drawElements',a=>a[1]/3],['drawArrays',a=>a[2]/3],['drawElementsInstanced',a=>a[1]/3*a[4]],['drawArraysInstanced',a=>a[2]/3*a[3]]]){const o=P[k];P[k]=function(...a){const t=n(a);CC.d++;CC.t+=t;const q=(CC.P[fb+' '+vp]??=[0,0]);q[0]++;q[1]+=t;return o.apply(this,a)}};(function f(){CC.f++;requestAnimationFrame(f)})()})()""")
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
    if mode=='classic': g.goto(R+'AppalachianTrail/classic/?q='+q); g.wait_for_function("window.__booted"); g.wait_for_timeout(2000); g.evaluate("document.querySelector('#go').click()")
    else: g.goto(R+'AppalachianTrail/?q='+q); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    g.wait_for_timeout(25000); g.evaluate("Object.assign(CC,{d:0,t:0,f:0,P:{}})"); t=time.time(); g.wait_for_timeout(60000)
    r=g.evaluate("CC"); f=max(1,r['f']); say(mode,q,'ms/picture',round((time.time()-t)*1000/f),'draws',round(r['d']/f),'ktri',round(r['t']/f/1e3)); 
    for k,v in sorted(r['P'].items(),key=lambda x:-x[1][1])[:3]: print('    ',k,'draws',round(v[0]/f,1),'ktri',round(v[1]/f/1e3,1))
    g.screenshot(path=f'hi-{mode}-{q}-{m}.png'); b.close()
