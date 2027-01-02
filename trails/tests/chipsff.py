# chipsff.py <trail> [dev|live] [mile]: PCT-11 in Firefox, where the fault was seen: the dark plate behind the little status bars must lie behind every one of them.
# Needs xvfb, a stock Firefox and geckodriver in /home/claude/ff (download.mozilla.org, github.com/mozilla/geckodriver) and `pip install selenium`. Nothing outside 127.0.0.1 is reached (dead proxy).
# A Firefox window on a computer is never narrower than 500: the two phone sizes are measured at that width. dev = the build in /home/claude/dev (./mk.sh <trail>), live = the build in the repo. Pictures: ff_<trail>_<dev|live>_<screen>.png
import json,sys,time,os,threading,http.server
if not os.environ.get('DISPLAY'): os.execvp('xvfb-run',['xvfb-run','-a','-s','-screen 0 2000x1200x24 +extension GLX',sys.executable]+sys.argv)      # headless Firefox has no WebGL on this machine: a screen that is not there
from selenium import webdriver
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
MI=1609.344; D={'at':'AppalachianTrail','pct':'PCT','cdt':'CDT','ft':'FloridaTrail'}
T=sys.argv[1]; WHAT=(sys.argv[2:] or ['dev'])[0]; DEV=WHAT=='dev'; M=float((sys.argv[3:] or [{'at':300.2,'pct':1280.94,'cdt':900.2,'ft':300.0}[T]])[0]); bad=[]; PORT=8140+list(D).index(T)+(4 if DEV else 0)
LOOKS=dict(json.load(open('/home/claude/t/looks.json'))); BASE=json.load(open('/home/claude/t/bases.json')); T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
def hike(i,**k): v=json.loads(BASE[i]); v['S'].update({'name':'Maple','mode':'challenge','cid':'cid-'+i,**k}); return json.dumps(v)
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s,*a,**k): super().__init__(*a,directory='/home/claude/serve2',**k)
    def log_message(s,*a): pass
    def end_headers(s): s.send_header('Cache-Control','no-store'); super().end_headers()
    def translate_path(s,path):
        u=path.split('?')[0]
        if DEV and u=='/'+D[T]+'/': return '/home/claude/dev/BornToLive/miles/index.html'
        if DEV and u.startswith('/BornToLive/miles/'):
            f='/home/claude/dev/BornToLive/miles/'+u.split('/BornToLive/miles/')[1]
            if os.path.isfile(f): return f
        return super().translate_path(path)
threading.Thread(target=http.server.ThreadingHTTPServer(('127.0.0.1',PORT),H).serve_forever,daemon=True).start(); R=f'http://127.0.0.1:{PORT}/'
LOOK="""const m=document.querySelector('#chips .meters'); if(!m) return null; const R=e=>{const r=e.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(x=>Math.round(x*10)/10)}, a=R(m), L=[...m.querySelectorAll('.mt')].map(R);
 const out=L.filter(r=>r[0]<a[0]-.5||r[2]>a[2]+.5||r[1]<a[1]-.5||r[3]>a[3]+.5).length, c=document.querySelector('#chips'), b=R(c);
 return {n:L.length,out,plate:a,last:L[L.length-1],chips:b,offScreen:a[0]<0||a[2]>innerWidth||L.some(r=>r[0]<0||r[2]>innerWidth||r[3]>innerHeight),laundry:!!c.querySelector('.stat'),ver:document.querySelector('meta[name=game-version]')?.content,win:[innerWidth,innerHeight]}"""
o=Options(); o.binary_location='/home/claude/ff/firefox/firefox'; 
for k,v in {'network.proxy.type':1,'network.proxy.http':'127.0.0.1','network.proxy.http_port':9,'network.proxy.ssl':'127.0.0.1','network.proxy.ssl_port':9,'network.proxy.no_proxies_on':'127.0.0.1','network.proxy.allow_hijacking_localhost':False,'webgl.force-enabled':True,'gfx.x11-egl.force-disabled':True,'dom.serviceWorkers.enabled':False,'datareporting.policy.dataSubmissionEnabled':False,'app.update.enabled':False,'browser.safebrowsing.malware.enabled':False,'browser.safebrowsing.phishing.enabled':False,'network.captive-portal-service.enabled':False,'network.connectivity-service.enabled':False,'dom.min_background_timeout_value':4,'devtools.jsonview.enabled':False}.items(): o.set_preference(k,v)
g=webdriver.Firefox(options=o,service=Service('/home/claude/ff/geckodriver',log_output=os.devnull)); g.command_executor._client_config.timeout=600; g.set_script_timeout(240); g.set_page_load_timeout(240)
def size(w,h):
    g.set_window_size(w,h); iw,ih=g.execute_script('return [innerWidth,innerHeight]'); g.set_window_size(w+(w-iw),h+(h-ih)); time.sleep(.5)
def until(js,t=240):
    e=time.time()+t
    while time.time()<e:
        if g.execute_script('return !!('+js+')'): return True
        time.sleep(.5)
    raise SystemExit('waited in vain for '+js)
try:
    size(1920,902); g.get(R+'BornToLive/miles/version.txt'); g.execute_script("const o=arguments[0];for(const k in o)localStorage.setItem(k,o[k])",{T+'-hike-v1':hike(T,s=M*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=80,hour=9.19,soil=1),T+'-net':'0'})
    say('stored'); g.get(R+D[T]+'/?q=low'); say('loaded'); until("window.__btl&&__btl.ready"); time.sleep(1.5); say("ready"); until("document.querySelector('#lineup')"); say("lineup"); time.sleep(3); g.execute_script("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); time.sleep(.5); g.execute_script("document.querySelector('#lnGo').click()"); until("window.__btl.trail&&window.__booted"); time.sleep(9)
    for n,w,h in (('computer',1920,902),('laptop',1366,700),('deck',1280,800),('tablet',900,600),('phone',412,760),('small',360,640),('side',780,360)):
        size(w,h); time.sleep(5); v=g.execute_script(LOOK); say(n,v); g.save_screenshot(f'ff_{T}_{WHAT}_{n}.png')
        need(f'{T} {n}: the status bars are there',bool(v and v['n']>=7))
        if v: need(f'{T} {n}: bars outside the dark plate',v['out'],0); need(f'{T} {n}: bars off the screen',v['offScreen'],False)
finally: g.quit()
print('chipsff',T,WHAT,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
