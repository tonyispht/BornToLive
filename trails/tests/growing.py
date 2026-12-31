from base import *
import sys
mile=float(sys.argv[1]); q=sys.argv[2]; how=sys.argv[3]; sec=int(sys.argv[4]); slow=float(sys.argv[5]) if len(sys.argv)>5 else 1
# imp.py <mile> <quality> <stand|walk|run> <seconds>: does the edge of the far woods stay put? Every move of it makes trees grow or shrink in the distance
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']
    keep={'at-hike-v1':hike('at',s=mile*MI,hiked=6*MI,look=L,day=1,hour=10.98,route='sobo'),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':440,'height':796},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(200000); g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q='+q); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(2500); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(400); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail&&window.__W")
    g.evaluate("""()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{};window.H=[];window.MISS=()=>{const W=__W,[px,pz]=[__btl.foot.P.x,__btl.foot.P.z],k=Math.ceil(W.q.r/24),cx=Math.floor(px/24),cz=Math.floor(pz/24);let a=0,b=0,near=99;for(let j=-k-3;j<=k+3;j++)for(let i=-k-3;i<=k+3;i++){const id=(cx+i)+','+(cz+j),r=Math.max(Math.abs(i),Math.abs(j));if(r<=k){if(!W.chunks.has(id)){a++;near=Math.min(near,r)}}else if(!W.chunks.has(id)&&!W.outer.has(id))b++}return [a,near,b]};window.MM=[];setInterval(()=>MM.push(MISS()),100);let ch=0;const W=__W,D=W.drop;window.DR=0;W.drop=function(c){DR++;return D.call(this,c)};const t0=performance.now();setInterval(()=>H.push([Math.round((performance.now()-t0)/100)/10,Math.round(__U.value),W.chunks.size,W.outer.size,W.fixed||0,DR]),100)}""")
    d=c.new_cdp_session(g); d.send('Emulation.setCPUThrottlingRate',{'rate':slow}); s0=g.evaluate("__btl.trail.S().s")
    g.wait_for_timeout(3000)
    if how=='run': bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bx[0],'y':bx[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':bx[0],'y':bx[1]-k}]}) for k in range(5,110,5)]
    elif how=='fast':
        for _ in range(8):
            if '20' in g.evaluate("document.querySelector('#pace').textContent"): break
            g.evaluate("document.querySelector('#pace').click()"); g.wait_for_timeout(200)
        print('pace',g.evaluate("document.querySelector('#pace').textContent")); g.evaluate("document.querySelector('#walk').click()")
    elif how=='walk': g.evaluate("document.querySelector('#walk').click()")
    g.wait_for_timeout(sec*1000); H=g.evaluate("H"); out=[]; last=None
    for h in H:
        if last is None or h[1:]!=last: out.append(h); last=h[1:]
    v=[h[1] for h in H]; print(how,q,'m',round(g.evaluate("__btl.trail.S().s")-s0),'edge min',min(v),'max',max(v),'travel',sum(abs(a-b) for a,b in zip(v,v[1:])),'dips',sum(1 for a,b in zip(v,v[1:]) if a-b>3),'| repaired',H[-1][4],'dropped',H[-1][5],'| start',H[0],'end',H[-1]); M=g.evaluate('MM')[40:]; n=len(M); print('   share of time: a grown patch missing',round(sum(m[0]>0 for m in M)/n,2),'mean',round(sum(m[0] for m in M)/n,1),'| missing within 2 patches',round(sum(m[1]<=2 for m in M)/n,2),'| pictures of trees missing',round(sum(m[2]>0 for m in M)/n,2),'mean',round(sum(m[2] for m in M)/n,1)); 0 and print('   ',out[:14] if how=='stand' else out[::max(1,len(out)//14)][:14]); b.close()
