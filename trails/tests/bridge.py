from base import *
# bridge.py <trail> <mile> <len>: walk over a footbridge both ways and measure: height of the ground under the walker against the deck, and how far off its middle
T,M,LEN=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]); js=open(f'/home/claude/dev/BornToLive/miles/{T}.js').read(); a='window.__booted = true;\n'; k=js.count('window.__booted = true;'); assert k; import re; PN=re.search(r'pathPos\(S\d*\.s, (P\d*)\)',js)[1]; GN='groundH2' if 'groundH2('+PN+'.x' in js else 'groundH'
js=js.replace('window.__booted = true;','window.__booted = true; window.__T = { groundH: '+GN+', get P(){ return '+PN+'; }, get S(){ return __btl.trail.S(); }, get bridges(){ return bridges; } };')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); out=[]
    for way in (1,-1):
        c=b.new_context(viewport={'width':412,'height':700},has_touch=True,service_workers='block'); c.route('**/*',lambda r:r.fulfill(body=js,content_type='text/javascript') if f'/{T}.js' in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True))
        h=json.loads(hike(T,s=M*MI-way*(LEN/2+3),hiked=M*MI,look=LOOKS['Ridge runner'],day=9,hour=11)); h['S']['route']='nobo' if way>0 else 'sobo'; g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),'at-net':'0'}); g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
        g.evaluate("document.querySelector('#walk').click()"); L=[]
        for i in range(60):
            g.wait_for_timeout(1000); q=g.evaluate("""m=>{const t=__T,o=[...t.bridges.live].find(([e])=>Math.abs(e.m-m)<.02)?.[1]; if(!o?.deck) return null; const d=o.deck,u=(t.S.s-d.s0)/(d.s1-d.s0); if(u<=0||u>=1) return [u]; const k=u*(d.P.length-1),i=k|0,a=d.P[i],b=d.P[i+1],f=k-i; const X=a.x+(b.x-a.x)*f,Y=a.y+(b.y-a.y)*f,Z=a.z+(b.z-a.z)*f; return [+u.toFixed(2),+(t.groundH(t.P.x,t.P.z)-Y).toFixed(2),+(t.P.y-Y).toFixed(2),+Math.hypot(t.P.x-X,t.P.z-Z).toFixed(2)]}""",M)
            if q and len(q)>1:
                L.append(q)
                if len(L)==5: g.screenshot(path=f'br{way}.png',timeout=120000)
            elif L: break
        say(T,M,'north' if way>0 else 'south','[along, ground-deck, feet-deck, off the middle]',L); c.close()
    b.close()
