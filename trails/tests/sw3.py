from playwright.sync_api import sync_playwright
import json,subprocess,time,shutil,os
T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
F='/home/claude/fix/at/'; NEW={f:open(F+f,'rb').read() for f in ('index.html','sw.js','manifest.webmanifest')}
def put(old):
    for f in NEW: open(F+f,'wb').write(subprocess.check_output(['git','show','HEAD:'+f],cwd=F) if old else NEW[f])
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
U='http://127.0.0.1:8132/AppalachianTrail/?q=low'
try:
  with sync_playwright() as p:
    put(True); shutil.rmtree('/tmp/swp',ignore_errors=True); c=p.chromium.launch_persistent_context('/tmp/swp',executable_path='/usr/bin/google-chrome',args=ARGS+['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1'],viewport={'width':412,'height':760}); g=c.new_page(); g.set_default_timeout(110000); g.on('console',lambda m:print('LOG',m.type,m.text[:200],flush=True) if m.type=='error' else None); g.on('requestfailed',lambda r:print('FAILED',r.url[:120],flush=True) if '127' in r.url else None); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True))
    g.goto(U); g.wait_for_function("window.__booted"); g.wait_for_timeout(9000); say('old game',g.title(),g.evaluate("(async()=>JSON.stringify([!!navigator.serviceWorker.controller,(await navigator.serviceWorker.getRegistrations()).map(r=>r.scope),await caches.keys()]))()"))
    b=json.load(open('bases.json'))['at']; v=json.loads(b); v['S'].update({'name':'Maple','mode':'challenge','s':90000,'hiked':90000}); g.goto('http://127.0.0.1:8132/AppalachianTrail/news.json'); g.evaluate("k=>localStorage.setItem('at-hike-v1',k)",json.dumps(v))
    put(False); g.goto(U); g.wait_for_timeout(1500); say('after the switch, first visit:',g.title(),g.evaluate("!!window.__btl")); g.wait_for_function("document.querySelector('#lineup')"); g.evaluate("document.querySelector('#sheet').close()"); g.wait_for_timeout(9000)
    g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(15000); say('hiking',g.evaluate("document.querySelector('#mile').innerText.slice(0,12)"),g.evaluate("(async()=>JSON.stringify([(await navigator.serviceWorker.getRegistrations()).map(r=>[r.scope,!!r.active,!!r.waiting]),await caches.keys()]))()"))
    g.goto(U); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(12000); say('second visit fine',g.evaluate("(async()=>String(await caches.keys()))()"))
    c.set_offline(True); g.goto(U); g.wait_for_function("document.querySelector('#lineup')"); say('offline: at the fire',g.title()); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted",timeout=90000); g.wait_for_timeout(8000); say('offline: hiking',g.evaluate("document.querySelector('#mile').innerText.slice(0,12)")); c.close()
finally: put(False)
