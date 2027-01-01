from playwright.sync_api import sync_playwright
import json,sys,time
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
R='http://127.0.0.1:8132/'; MI=1609.344; D={'at':'AppalachianTrail','pct':'PCT','cdt':'CDT','ft':'FloridaTrail'}
ok=lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()
LOOKS=dict(json.load(open('/home/claude/t/looks.json'))); BASE=json.load(open('/home/claude/t/bases.json'))
T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
def hike(i,**k): v=json.loads(BASE[i]); v['S'].update({'name':'Maple','mode':'challenge','cid':'cid-'+i,**k}); return json.dumps(v)
def page(b,w=412,h=760,touch=True,keep=None,where='at'):
    c=b.new_context(viewport={'width':w,'height':h},has_touch=touch,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(240000)
    seen=set(); g.on('pageerror',lambda e:str(e)[:80] in seen or seen.add(str(e)[:80]) or print('ERR',str(e)[:200],(e.stack or '')[:500],flush=True)); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep or {})
    g.goto(R+D[where]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); return c,g
def walk(g):
    g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(9000)
