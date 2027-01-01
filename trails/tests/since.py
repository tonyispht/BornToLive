from base import *
# since.py: the "While you were away" card: a returning player, the same again, a new player, somebody from before the card; phone and landscape
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    def go(tag,keep,w=412,h=760,n=0):
        c=b.new_context(viewport={'width':w,'height':h},has_touch=True,service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/AppalachianTrail/?' in r.request.url else r.fulfill(path='/home/claude/AppalachianTrail/news.json',content_type='application/json') if 'AppalachianTrail/news.json' in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(200000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True))
        g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); T=lambda:g.evaluate("document.querySelector('#sinceBox')?.innerText.replace(/\\n+/g,' | ')")
        if keep:
            g.wait_for_function("[...document.querySelectorAll('dialog button')].some(e=>/Show me my hiker/.test(e.textContent))"); g.evaluate("[...document.querySelectorAll('dialog button')].find(e=>/Show me my hiker/.test(e.textContent)).click()")
        try: g.wait_for_selector('#sinceBox',timeout=8000 if tag=='new' else 90000)
        except Exception: pass
        g.wait_for_timeout(800); say(tag,T(),g.evaluate("[localStorage.getItem('mfh-seen'),(()=>{const e=document.querySelector('#sinceBox>div');return e&&[e.scrollHeight,e.clientHeight]})()]"))
        if n: g.screenshot(path=f'since{n}.png',timeout=100000)
        if T():
            for _ in range(8):
                if not T(): break
                g.evaluate("document.querySelector('#sinceBox .y').click()"); g.wait_for_timeout(300); m=g.evaluate("(()=>{const e=document.querySelector('#sinceBox>div');return e&&[e.scrollHeight,e.clientHeight]})()"); m and m[0]>m[1] and say('SCROLLS',m)
            say('after',T(),g.evaluate("localStorage.getItem('mfh-seen')")); g.reload(); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_selector('#lineup',timeout=90000); g.wait_for_timeout(6000); say('again',T())
        c.close()
    H={'at-hike-v1':hike('at',s=10*MI,hiked=10*MI)}; go('back',{**H,'mfh-seen':'v2027.01.01.0031'},n=1); go('wide',{**H,'mfh-seen':'v2027.01.01.0031'},800,360,2); go('new',{}); go('before the card',H,360,640,3); b.close()
