from playwright.sync_api import sync_playwright
import sys
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    c=b.new_context(viewport={'width':412,'height':850},has_touch=True,is_mobile=True); g=c.new_page(); g.set_default_timeout(200000); seen=set()
    def log(m):
        t=m.text[:300]
        if m.type in('error','warning') and t not in seen and not any(k in t for k in('GL Driver','parallel','preload','Failed to load','Indexed','AudioContext','fullscreen')): seen.add(t); print('LOG',t,flush=True)
    g.on('console',log); g.on('pageerror',lambda e:print('ERR',str(e)[:400],(getattr(e,'stack','') or '')[:500],flush=True))
    g.add_init_script("try{ if(!localStorage.getItem('seeded')){localStorage.setItem('seeded','1');localStorage.setItem('at-net','0');Storage.prototype.setItem.call(localStorage,'btl.hi','1')} window.__notour=1 }catch(e){}")
    n=[0]
    def snap(t): g.screenshot(path=f'life-{t}.png'); print('shot',t,flush=True)
    txt=lambda s:g.evaluate("s=>document.querySelector(s)?.innerText",s)
    def tap(t,root='#sheet'): 
        r=g.evaluate("([t,r])=>{const b=[...document.querySelectorAll(r+' button')].filter(b=>b.offsetParent!==null||b.getClientRects().length).find(b=>b.innerText.trim().startsWith(t)); if(!b) return 'NONE '+[...document.querySelectorAll(r+' button')].map(b=>b.innerText.trim().slice(0,18)).join('|'); b.click(); return 'ok'}",[t,root]); print('tap',t,r,flush=True); g.wait_for_timeout(700)
    trail=lambda:(g.wait_for_function('window.__booted&&!document.querySelector("#trlLoad")',timeout=190000),g.wait_for_timeout(1500))
    home=lambda:(g.wait_for_function('window.__app&&__app.World.on&&!__app.World.busy',timeout=190000),g.wait_for_timeout(2500))
    P=lambda:print('state',g.evaluate("(()=>{const h=JSON.parse(localStorage.getItem('btl.hike')||'{}'),t=JSON.parse(localStorage.getItem('btl.town')||'null'),a=JSON.parse(localStorage.getItem('at-hike-v1-btl')||'null')?.S;return JSON.stringify({own:h.own,food:h.food,cap:h.cap,athome:h.athome,carry:h.carry,bring:h.bring,town:t&&t.money,hike:a&&{scr:a.scratch,mode:a.mode,cash:a.cash,food:a.food,cap:a.waterCap,s:a.s,hiked:a.hiked,gear:Object.keys(a.gear||{}).filter(k=>a.gear[k].on)}})})()"),flush=True)
    g.goto('http://127.0.0.1:8123/BornToLive/preview/index.html?q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(2500)
    g.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close())"); g.wait_for_timeout(600); snap('0studio')
    exec(open(sys.argv[1]).read()); b.close()
