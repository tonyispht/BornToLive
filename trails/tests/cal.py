from playwright.sync_api import sync_playwright
import json,sys,time
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox'])
    for d,id in (('at','at'),('PCT','pct'),('CDT','cdt'),('FloridaTrail','ft')):
        c=b.new_context(viewport={'width':412,'height':760}); g=c.new_page(); g.set_default_timeout(200000); g.on('pageerror',lambda e:print('ERR',str(e)[:200]))
        g.route('**/*',lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort())
        g.add_init_script(f"localStorage.setItem('{id}-net','0')"); U=f'http://127.0.0.1:8131/{d}/index.html?q=low'
        g.goto(U); g.wait_for_function("window.__booted"); g.wait_for_timeout(1500); g.evaluate("document.querySelector('#goPeace').click()"); g.wait_for_timeout(1500)
        g.evaluate("[...document.querySelectorAll('button')].find(b=>/Start hiking/.test(b.textContent)&&b.offsetParent)?.click()"); g.wait_for_timeout(5000)
        base=g.evaluate(f"localStorage.getItem('{id}-hike-v1')"); print(d,'saved' if base else 'NO SAVE',flush=True)
        if not base: print(g.evaluate("document.body.innerText.slice(0,400)")); continue
        def case(n,**k):
            v=json.loads(base); v['S'].update({'name':'Tess','start':'2027-04-27','hour':15,'name':'Tester',**k}); [v['S'].pop(x,None) for x in k if k[x] is None]
            c.add_init_script; g.evaluate("window.onpagehide=null"); 
            q=c.new_page(); q.route('**/*',lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()); q.goto(f'http://127.0.0.1:8131/{d}/news.json'); q.evaluate("([k,v])=>localStorage.setItem(k,v)",[f'{id}-hike-v1',json.dumps(v)])
            q.on('pageerror',lambda e:print('ERR',str(e)[:200])); q.goto(U); q.wait_for_function("window.__booted"); q.wait_for_timeout(1500); print('     title page:',q.evaluate("(document.querySelector('#right').innerText.match(/Day [0-9]+ . [A-Za-z]+ [0-9]+/)||[])[0]")); q.wait_for_timeout(1500); q.evaluate("document.querySelector('#go').onclick()"); q.wait_for_function("getComputedStyle(document.querySelector('#title')).display==='none'",timeout=60000); q.wait_for_timeout(7000)
            q.evaluate('dispatchEvent(new Event("pagehide"))'); s=json.loads(q.evaluate(f"localStorage.getItem('{id}-hike-v1')"))['S']; print('  ',n,'->',[l for l in q.evaluate("document.querySelector('#right').innerText").split('\n') if 'Day' in l][0][:46],'saved plus',s.get('dayPlus'),'miles kept',round(s['hiked'])==round(k.get('hiked',s['hiked'])),flush=True); q.close()
        g.goto(f'http://127.0.0.1:8131/{d}/news.json')
        case('the report (stuck)',day=6,nights=0,dayPlus=-5,dayAt=6,dayMi=0,dayN=0,hiked=14000)
        case('old hike, not opened since',day=6,nights=0,dayPlus=None,hiked=14000)
        case('right already',day=6,nights=5,dayPlus=0,dayAt=6,dayMi=0,dayN=5,hiked=14000)
        case('runaway clock',day=300,nights=2,dayPlus=-292,dayAt=300,dayMi=0,dayN=2,hiked=14000)
        c.close()
    b.close()
