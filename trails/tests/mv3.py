from playwright.sync_api import sync_playwright
import json,sys,time,copy
T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
ok=lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()
R='http://127.0.0.1:8132/'; MI=1609.344; D={'at':'AppalachianTrail','pct':'PCT','cdt':'CDT','ft':'FloridaTrail'}
LOOKS=dict(json.load(open('looks.json'))); ONLY=sys.argv[1:]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    try: BASE=json.load(open('bases.json'))
    except Exception:
        BASE={}
        for i,d in D.items():
            c=b.new_context(viewport={'width':412,'height':760}); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(200000); g.goto(R+d+'/classic/?q=low'); g.wait_for_function("window.__booted"); g.wait_for_timeout(1500); g.evaluate(f"localStorage.setItem('{i}-net','0')"); g.evaluate("document.querySelector('#goPeace').click()"); g.wait_for_timeout(1500)
            g.evaluate("[...document.querySelectorAll('button')].find(b=>/Start hiking/.test(b.textContent)&&b.offsetParent)?.click()"); g.wait_for_timeout(5000); BASE[i]=g.evaluate(f"localStorage.getItem('{i}-hike-v1')"); say('base',i,len(BASE[i] or '')); c.close()
        json.dump(BASE,open('bases.json','w'))
    def hike(i,**k): v=json.loads(BASE[i]); v['S'].update({'name':'Maple','mode':'challenge','cid':'cid-'+i,**k}); return json.dumps(v)
    def case(n,page,keep,enter=True,extra=None):
        if ONLY and n[0] not in ONLY: return
        say('=====',n); c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.on('console',lambda m:print('LOG',m.text[:200],flush=True) if m.type=='error' and 'load' not in m.text and 'fetch' not in m.text else None)
        g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
        g.goto(R+D[page]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); g.screenshot(path='mvc'+n[0]+'.png'); g.wait_for_function("document.querySelector('#lineup')") if keep else g.wait_for_timeout(5000); g.wait_for_timeout(3500)
        say('fire' if g.evaluate("!!document.querySelector('#lineup')") else 'creator','| sheet:',g.evaluate("document.querySelector('#sheet').open?document.querySelector('#sheet').innerText.replace(/\\n+/g,' | ').slice(0,190):'none'"))
        say('characters',g.evaluate("JSON.stringify(__app.UI.store().map(c=>[c.n,c.id===__app.Lives.who,__btl.hikeOf(c)&&[__btl.hikeOf(c).id,+__btl.hikeOf(c).mi.toFixed(1),__btl.hikeOf(c).style,__btl.hikeOf(c).more]]))"))
        say('untouched:',g.evaluate("o=>Object.keys(o).filter(k=>localStorage.getItem(k)!==o[k]).join()||'all'",{k:v for k,v in keep.items() if not k.startswith('btl.')}))
        if extra: extra(g)
        if enter:
            g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(9000)
            say('on',g.evaluate("__btl.on"),g.evaluate("JSON.stringify([document.querySelector('#mile')?.innerText.replace(/\\n+/g,' '),...(document.querySelector('#right')?.innerText.split('\\n').slice(0,3)||[]),document.querySelector('#visitBar')?.innerText])"))
            g.evaluate("__btl.trail.save()"); i=g.evaluate("__btl.on"); a=json.loads(g.evaluate(f"localStorage.getItem('{i}-hike-v1')"))['S']; o=json.loads(keep[i+'-hike-v1'])['S'] if i+'-hike-v1' in keep else {}
            say('same?',{k:(a.get(k)==o.get(k)) for k in ('name','mode','type','route','cid','day','start','cash','visit','sect','secA','secB') if k in o},'mi',round(a['s']/MI,2),round(o.get('s',0)/MI,2),'hiked',round(a['hiked']),round(o.get('hiked',0)),'old look',a.get('look0')==o.get('look'),'other hikes same',g.evaluate("o=>Object.keys(o).filter(k=>localStorage.getItem(k)!==o[k]).join()",{k:v for k,v in keep.items() if k.endswith('hike-v1') and not k.startswith(i)}) or 'yes')
        c.close()
    L=LOOKS['Ridge runner']; big=json.dumps({'pabcd%02d'%k:'data:image/webp;base64,'+'A'*200000 for k in range(17)})
    keep={'at-hike-v1':hike('at',s=125*MI,hiked=125*MI,look=L),'at-hike-photos':big,'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5})}
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("document.querySelector('#lineup')&&document.querySelector('#sheet').open"); g.wait_for_timeout(3000)
    same="o=>Object.keys(o).filter(k=>localStorage.getItem(k)!==o[k]).join()||'all'"; size="Math.round(Object.keys(localStorage).reduce((a,k)=>a+(localStorage.getItem(k)||'').length,0)/1e3)+' kB '+Object.keys(localStorage).filter(k=>/hike-|life/.test(k)).join()"
    say('moved in',g.evaluate(same,keep),g.evaluate(size))
    st="async()=>{const {UI,S,Lives,PRESETS}=__app,nap=n=>new Promise(r=>setTimeout(r,n));const set=async()=>{do await nap(80);while(UI.busy||Object.keys(UI.flags).length)};"
    g.evaluate("document.querySelector('#sheet').close()"); g.wait_for_function("!document.querySelector('#lnView').classList.contains('wait')"); g.wait_for_timeout(1500); g.evaluate("__btl.lineupOff()"); g.evaluate(st+"UI.preset(PRESETS[3]);await set();S.name='Second';const c=await Lives.add();return !!c}"); say('new hiker, Maple put away:',g.evaluate(size),'now',g.evaluate("__app.UI.store().map(c=>c.n+':'+(__btl.hikeOf(c)?.mi?.toFixed(1))).join()"))
    g.evaluate("k=>localStorage.setItem('at-hike-v1',k)",hike('at',s=5*MI,hiked=5*MI,name='Second'))
    g.evaluate(st+"await Lives.become(UI.store().find(c=>c.n==='Maple'));await set()}"); say('Maple again:',g.evaluate(same,keep),g.evaluate(size))
    # no room at all: the switch must be refused and nothing lost
    g.evaluate("()=>{let n=2e6;const L=Object.getPrototypeOf(localStorage).setItem;while(n>40){try{localStorage.setItem('fill'+n,'x'.repeat(n))}catch(e){n=n/2|0}finally{}  if(localStorage.getItem('fill'+n)!==null&&n>40)n=n/2|0}}")
    g.evaluate(st+"await Lives.become(UI.store().find(c=>c.n==='Second'));await set()}"); say('switch with a full device: now',g.evaluate("__app.S.name"),'| all of Maple still there:',g.evaluate("o=>['at-hike-v1','at-hike-photos'].every(k=>localStorage.getItem(k)===o[k])||JSON.parse(localStorage.getItem('btl.life.'+__app.UI.store().find(c=>c.n==='Maple').id)||'{}').shots===o['at-hike-photos']",keep),g.evaluate("document.querySelector('#toast')?.textContent"))
    g.evaluate("()=>{for(const k of Object.keys(localStorage))if(k.startsWith('fill'))localStorage.removeItem(k)}")
    g.evaluate(st+"await Lives.become(UI.store().find(c=>c.n==='Maple'));await set()}"); say('back to Maple',g.evaluate(same,keep))
    # the earlier version and back
    g.goto(R+'AppalachianTrail/classic/?q=low'); g.wait_for_function("window.__booted"); g.wait_for_timeout(2500); say('earlier version:',g.evaluate("document.querySelector('#title').innerText.replace(/\\n+/g,' | ').slice(0,300)")); g.screenshot(path='mvk.png')
    g.evaluate("document.querySelector('#go').onclick()"); g.wait_for_timeout(9000); say('hiking there',g.evaluate("document.querySelector('#mile')?.innerText.replace(/\\n+/g,' ')"))
    g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(2500); say('and back:',g.evaluate("JSON.stringify([__app.UI.store().map(c=>c.n+':'+__btl.hikeOf(c)?.mi?.toFixed(1)),document.querySelector('#sheet').open])")); c.close()
    # another device
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.goto(R+'PCT/?q=low'); g.wait_for_selector('#sheet .lnk'); g.wait_for_timeout(500); g.screenshot(path='mvn.png'); g.click('#sheet .lnk'); g.wait_for_function("window.__booted"); g.wait_for_timeout(2500); g.screenshot(path='mvo.png'); say('panel',g.url,g.evaluate("[...document.querySelectorAll('.modal,.panel,.box')].filter(e=>e.offsetParent).map(e=>e.innerText.slice(0,160)).join(' / ')"))
    g.evaluate("k=>localStorage.setItem('pct-hike-v1',k)",hike('pct',s=60*MI,hiked=60*MI,look=L)); g.reload(); g.wait_for_function("document.querySelector('#lineup')"); say('after loading a hiker:',g.url,g.evaluate("__app.UI.store().map(c=>c.n+':'+__btl.hikeOf(c)?.mi?.toFixed(1)).join()"))
    b.close()
