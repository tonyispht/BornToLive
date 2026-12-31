from base import *
import collections,sys
# every long picture while walking: what the script was doing in it. hitch.py <mile> <seconds> <slow-down> [quality] [walk|run]
def tasks(prof,limit):
    N={x['id']:x for x in prof['nodes']}; par={}
    for x in prof['nodes']:
        for k in x.get('children',[]): par[k]=x['id']
    name=lambda i:N[i]['callFrame']['functionName'] or '(anon:%d)'%(N[i]['callFrame']['lineNumber']+1)
    out=[]; cur=None; t=0
    for s,d in zip(prof['samples'],prof['timeDeltas']):
        t+=d; n=name(s)
        if n in('(idle)','(program)','(root)'):
            if cur and n=='(idle)': out.append(cur); cur=None
            continue
        if cur is None: cur={'t':t,'ms':0,'tot':collections.Counter(),'self':collections.Counter()}
        cur['ms']+=d/1000; cur['self'][n]+=d/1000; seen=set(); k=s
        while k:
            q=name(k)
            if q not in seen: seen.add(q); cur['tot'][q]+=d/1000
            k=par.get(k)
    if cur: out.append(cur)
    return [o for o in out if o['ms']>limit],out
if __name__=='__main__':
  mile=float(sys.argv[1]); sec=int(sys.argv[2]); slow=float(sys.argv[3]); q=sys.argv[4] if len(sys.argv)>4 else 'high'; how=sys.argv[5] if len(sys.argv)>5 else 'walk'
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS+['--js-flags=--expose-gc'])
    L=LOOKS['Ridge runner']; keep={'at-hike-v1':hike('at',s=mile*MI,hiked=mile*MI,look=L,day=1,hour=9.5),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':412,'height':892},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q='+q); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500)
    g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail")
    g.evaluate(r"""()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{};
      window.EV=[];window.__gl=document.querySelector('#view,canvas#gl,canvas').getContext('webgl2');{const gs=P.useProgram;P.useProgram=function(x){window.__gl=this;return gs.call(this,x)}};let now=0,up=0;const W=(k,f)=>{const o=P[k];P[k]=function(...a){f(a);return o.apply(this,a)}};
      for(const k of ['bufferSubData','bufferData','texSubImage2D','texImage2D','texStorage2D','compressedTexSubImage2D'])W(k,a=>{const x=a.find(v=>v&&v.byteLength);if(x)up+=x.byteLength;else if(k=='texSubImage2D'||k=='texImage2D'){const i=a[a.length-1];if(i&&i.width)up+=i.width*i.height*4}});
      W('linkProgram',(a)=>{const src=(gl=>{try{return P.getAttachedShaders.call(gl,a[0]).map(s=>P.getShaderSource.call(gl,s)).join('')}catch(e){return ''}})(window.__gl);const cnt=['PointLight pointLights','SpotLight spotLights','DirectionalLight directionalLights','HemisphereLight hemisphereLights','spotShadowMap','spotLightMap','directionalShadowMap','pointShadowMap'].map(k=>k.split(' ').pop()+'='+((src.match(new RegExp(k+'\\s*\\[\\s*(\\d+)'))||[])[1]||0)).join(' ');EV.push([performance.now(),'lights',cnt]);const st=new Error().stack;const by=/renderer\.compile|\.compile |job/.test(st)?'ahead':'IN THE PICTURE';a[0].__by=by;a[0].__st=st.split('\n').slice(2,16).map(x=>x.trim().replace(/\(?http.*\/(\w+\.\w+).*?(:\d+):\d+\)?/,'$1$2')).join(' < ');EV.push([performance.now(),'link '+by])});
      {const o=P.getProgramParameter;P.getProgramParameter=function(pr,k){const a=performance.now(),r=o.call(this,pr,k),d=performance.now()-a;if(d>4)EV.push([a,'wait',Math.round(d),pr.__by,(pr.__st||'before')+' || used: '+new Error().stack.split('\n').slice(2,14).map(x=>x.trim().split(' ')[1]).join(' < ')]);return r}}W('generateMipmap',()=>EV.push([performance.now(),'mip']));
      window.NOW=0;for(const k of Object.getOwnPropertyNames(P)){let o;try{o=P[k]}catch(e){continue}if(typeof o!='function')continue;P[k]=function(...a){const s=performance.now(),r=o.apply(this,a),d=performance.now()-s;if(d>60)EV.push([s,'SLOW GL '+k,Math.round(d)]);else if(/^(texImage2D|texStorage2D|generateMipmap|renderbufferStorage|compileShader|linkProgram|readPixels|texStorage3D|finish)/.test(k))EV.push([s,'gl:'+k,a.filter(x=>typeof x=='number').join(',')]);return r}}window.FT=[];const ra=window.requestAnimationFrame;window.requestAnimationFrame=f=>ra(t=>{const a=performance.now();up=0;f(t);const e=performance.now()-a;FT.push([a,e,up])})}""")
    print('quality',g.evaluate("__btl.trail.quality()")); g.wait_for_timeout(45000)
    d=c.new_cdp_session(g); d.send('Emulation.setCPUThrottlingRate',{'rate':slow}); d.send('Profiler.enable'); d.send('Profiler.setSamplingInterval',{'interval':400}); s0=g.evaluate("__btl.trail.S().s")
    if how=='run': bx=g.evaluate("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':bx[0],'y':bx[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':bx[0],'y':bx[1]-k}]}) for k in range(5,110,5)]
    elif how=='walk': g.evaluate("document.querySelector('#walk').click()")
    g.wait_for_timeout(4000); g.evaluate("FT.length=0;EV.length=0"); d.send('Profiler.start'); m0=g.evaluate("(function markMe(){const a=performance.now();let x=0;while(performance.now()-a<30)x+=Math.sqrt(x+1);return a})()"); g.wait_for_timeout(sec*1000); r=d.send('Profiler.stop')['profile']
    ft=g.evaluate("FT"); ev=g.evaluate("EV"); f=sorted(x[1] for x in ft); n=len(f)
    print('metres walked',round(g.evaluate("__btl.trail.S().s")-s0),'frames',n,'median',round(f[n//2],1),'p99',round(f[int(n*.99)],1),'worst',[round(x) for x in f[-12:]],'>25ms',sum(x>25 for x in f),'>50ms',sum(x>50 for x in f)); print('LIGHTS', collections.Counter((round((e[0]-m0)/1000,1),e[2]) for e in ev if e[1]=='lights')); print('gl events',collections.Counter(e[1] for e in ev)); [print('WAITED',round(e[0]),e[2],'ms, built',e[3],e[4][:900]) for e in [q for q in ev if q[1]=='wait'][:3]]
    print('biggest uploads MB',[round(x/1e6,1) for x in sorted((x[2] for x in ft),reverse=True)[:12]])
    for e in ev:
        if e[1].startswith('SLOW'): print(round((e[0]-m0)/1000,1),e[1],e[2],'| shortly before:',[(round((x[0]-m0)/1000,1),x[1],str(x[2])[:40]) for x in ev if e[0]-6000<x[0]<e[0] and x[1].startswith('gl:')][-14:])
    N={x['id']:x for x in r['nodes']}; par={k:x['id'] for x in r['nodes'] for k in x.get('children',[])}; nm=lambda i:N[i]['callFrame']['functionName'] or '(anon:%d)'%(N[i]['callFrame']['lineNumber']+1)
    ts=[];tt=0
    for s,dl in zip(r['samples'],r['timeDeltas']): tt+=dl/1000; ts.append((tt,s,dl/1000))
    off=next(a for a,s,_ in ts if nm(s)=='markMe')-m0
    import bisect; T=[a for a,_,_ in ts]; base_=collections.Counter(); why=collections.Counter(); nl=0; med=f[int(n*.9)] if f[n//2]<2 else f[n//2]
    def look(a,e):
        tot=collections.Counter(); self_=collections.Counter()
        for _,s,dl in ts[bisect.bisect_left(T,a+off):bisect.bisect_right(T,a+e+off)]:
            self_[nm(s)]+=dl; seen=set(); k=s
            while k:
                z=nm(k)
                if z not in seen: seen.add(z); tot[z]+=dl
                k=par.get(k)
        return tot,self_
    big=sorted([x for x in ft if x[1]>2],key=lambda x:-x[1]); nb=len(big); typical=big[nb//2:]
    for x in typical[:400]:
        for k,v in look(x[0],x[1])[0].items(): base_[k]+=v/min(400,len(typical))
    print('real frames',nb,'typical',round(typical[0][1],1))
    for x in big[:26]:
        tot,s_=look(x[0],x[1]); ex=[(k,v-base_[k]) for k,v in tot.items() if v-base_[k]>3 and k not in('(root)','step','frame','frame2')]; ex.sort(key=lambda q:-q[1])
        print('at',round((x[0]-m0)/1000,1),'s',round(x[1]),'ms, up',round(x[2]/1e6,1),'MB | more than usual:',', '.join(f'{k} {v:.0f}' for k,v in ex[:14]),'| self',', '.join(f'{k} {v:.0f}' for k,v in s_.most_common(4)))
    for x in big[:max(1,nb//50)]:
        for k,v in look(x[0],x[1])[0].items(): why[k]+=v-base_[k]
    print('slowest 2% together, ms more than usual:',[(k,round(v)) for k,v in why.most_common(50)]); b.close()
