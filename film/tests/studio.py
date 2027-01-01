from common import *
import base64, subprocess, shutil, math
VT = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'vt.js')).read()
REPO = {'at': 'AppalachianTrail', 'pct': 'PCT', 'cdt': 'CDT', 'ft': 'FloridaTrail'}

class Studio:
    """The film studio page with the game in its frame, on a clock the rig moves: both pages step together."""
    def __init__(self, p, W=960, H=540, dpr=1, q='high', mile=30.6, hour=10.5, trail='at', owner=True, extra=None, cfg=None, keep=None, day=4, start='2027-05-05'):
        self.W, self.H, self.trail = W, H, trail
        self.b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS)
        self.c = self.b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=dpr, has_touch=True, service_workers='block')
        self.c.route('**/*', ok); self.c.add_init_script(VT)
        g = self.g = self.c.new_page(); g.set_default_timeout(900000)
        g.on('pageerror', lambda e: print('ERR', str(e)[:400], flush=True))
        g.on('console', lambda m: print('CON', m.text[:300], flush=True) if m.type == 'error' and 'Failed to load' not in m.text else None)
        v = hike(trail, s=mile * MI, hiked=mile * MI, day=day, hour=hour, start=start, **(extra or {})); v['cfg'].update({'quality': q, 'autoQ': False, 'weather': 'clear', **(cfg or {})})
        store = {trail + '-hike-v1': json.dumps(v), trail + '-net': '0', 'trails-fly-tour': '1', **({'adminKey': 'test'} if owner else {'trails-donor': DONOR}), **(keep or {})}
        g.goto(R + REPO[trail] + '/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}", store)
        g.goto(R + 'BornToLive/film/' + os.environ.get('QS', '')); g.wait_for_timeout(500); g.evaluate("t=>__studio.open(t)", trail); say('studio open')
        self.f = None
        for _ in range(600):
            self.f = next((x for x in g.frames if '/' + REPO[trail] + '/' in x.url), None)
            if self.f:
                try:
                    if self.f.evaluate("!!(window.__btl&&__btl.ready)"): break
                except Exception: pass
            g.wait_for_timeout(500)
        say('game up', self.f.url); f = self.f
        f.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(2500)
        f.evaluate("document.querySelector('#sheet')?.open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(400)
        f.evaluate("document.querySelector('#lnGo').click()")
        for k in range(400):
            try:
                if f.evaluate("!!(window.__btl&&window.__btl.trail&&window.__booted)"): break
                if k % 20 == 19: say('waiting', f.evaluate("[!!document.querySelector('#lineup'), [...document.scripts].filter(s=>/miles|blob:/.test(s.src||'')).map(s=>s.src.slice(0,60)), [...document.querySelectorAll('link[rel=preload]')].map(l=>l.href.slice(-40)), (document.querySelector('#loading,#load,.load')||{}).textContent, !!window.__filmHook]"))
            except Exception as e: say('waiting x', str(e)[:120])
            g.wait_for_timeout(1000)
        say('on the trail, handle:', f.evaluate("!!window.__film"), 'hook:', f.evaluate("!!window.__filmHook"))
        self.cdp = self.c.new_cdp_session(g); self.n = 0
        self.hold(); self.step(3)
    def hold(self): self.f.evaluate("__vt.hold()"); self.g.evaluate("__vt.hold()")
    def free(self): self.f.evaluate("__vt.free()"); self.g.evaluate("__vt.free()")
    def blind(self, on):
        self.f.evaluate("v=>{if(!window.OW){window.OW=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced','drawRangeElements']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}}window.OFF=v}", on)
    def step(self, n=1, ms=1000 / 30):
        for _ in range(n):
            self.f.evaluate("ms=>__vt.step(ms)", ms); self.g.evaluate("ms=>__vt.step(ms)", ms); self.n += 1
    def shot(self, path, q=90):
        r = self.cdp.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': q, 'optimizeForSpeed': True}); open(path, 'wb').write(base64.b64decode(r['data']))
    def still(self, path, blind_after=True):
        self.blind(False); self.step(4); self.shot(path); self.blind(blind_after)
    def info(self):
        return self.g.evaluate("""()=>{const c=document.querySelector('#cap');let n={};try{n=__studio.now()}catch(e){n={err:String(e)}};return {run:!!__studio.run,last:__studio.last,cap:c.classList.contains('on')?c.firstChild.textContent:'',now:n,veil:+getComputedStyle(document.querySelector('#veil')).opacity}}""")
    def close(self): self.b.close()
