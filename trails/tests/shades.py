from base import *
# shades.py <trail> [dev|live] [ask|wear|menu|spot]: AT-36, sunglasses when the low sun is in your eyes. The offer, when it must stay away, both buttons, the glasses on the hiker, the view through them, and that no save changed.
# The hiker is turned to the sun or away from it, so it works at any mile. OPEN = open places, so that no ridge hides the sun.
T=sys.argv[1]; PART=(sys.argv[3:] or ['ask,wear,menu'])[0]; DEV=(sys.argv[2:] or ['dev'])[0]=='dev'; SPOT=PART=='spot'; OPEN={'at':123.81 if SPOT else 255.5,'pct':60.0,'cdt':40.0,'ft':300.0}[T]; bad=[]
def clear(h): v=json.loads(h); v['cfg']['weather']='clear'; return json.dumps(v)      # always the same sky
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); pg=D[T]+'/?'
    c=b.new_context(viewport={'width':640,'height':360},service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if DEV and '8132/'+pg in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000)
    g.on('pageerror',lambda e:(bad.append('error'),print('ERR',str(e)[:300],flush=True)))
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':clear(hike(T,s=OPEN*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=9,hour=19.85 if SPOT else 12,mode='peaceful')),T+'-net':'0'}); g.goto(R+pg+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    sh=lambda: g.evaluate("(()=>{const s=window.__btl.shades;return s?s.state():null})()"); up=lambda: g.evaluate("!!document.querySelector('#shadeAsk')")
    if sh() is None: need('the game has sunglasses',False); b.close(); sys.exit(1)
    def at(hour,turn=0,day=9): g.evaluate("([h,t,d])=>{const S=__btl.trail.S();S.hour=h;S.day=d}",[hour,turn,day]); g.wait_for_timeout(1500); g.evaluate("t=>__btl.shades.face(t)",turn)      # the sun first, then turn to it
    def wait(v,s=25):
        for i in range(s*2):
            if up()==v: return True
            g.wait_for_timeout(500)
        return False
    sun=g.evaluate("__btl.shades.sun()"); R0,S0=sun['rise'],sun['set']; own=g.evaluate("JSON.stringify(__btl.code)"); say('sun',sun)
    if SPOT:      # the player's own place and time (A.T. 123.81, 7:54 pm), in the woods, a hillside before the sun
        at(19.85); need('the place of AT-36: an offer',wait(True)); g.screenshot(path='sh_spot.png',timeout=200000)
    if 'ask' in PART:
        at(12.5); need('noon: no offer',wait(True,6),False)
        at(S0-0.7,3.14); need('low sun behind you: no offer',wait(True,6),False)
        g.evaluate("document.querySelector('#menuBtn').click()"); at(S0-0.7); need('the menu is open: no offer',wait(True,6),False); g.keyboard.press('Escape'); need('sunset in your eyes: an offer',wait(True)); g.wait_for_timeout(700); g.screenshot(path=f'sh_{T}_ask.png',timeout=200000)
        if up(): g.click('#shadeAsk .no')
        need('not now: it goes away',wait(False,5)); need('and is not worn',sh()['worn'],False); need('the same evening it does not ask again',wait(True,8),False)
    if 'wear' in PART:
        at(R0+0.8,0,10); need('next sunrise: an offer',wait(True)); 
        g.evaluate("(()=>{const o=document.querySelector('#shadeAsk'),p=__btl.app.Char.slots.pack;window.__pk=p?p.group.map(x=>x.visible):[]})()"); g.keyboard.press('g')      # the key for it
        need('yes: it goes away',wait(False,5))
        for i in range(40):
            if (sh() or {}).get('drawn'): break
            g.wait_for_timeout(500)
        s=sh(); need('no second pack',g.evaluate("(()=>{const p=__btl.app.Char.slots.pack;return JSON.stringify(p?p.group.map(x=>x.visible):[])===JSON.stringify(window.__pk)&&!(p&&p.group.some(x=>x.visible))})()")); need('worn',s['worn']); need('drawn on the hiker',s['drawn']); need('no tint seen from behind',round(s['tint'],2),0)
        g.evaluate("document.querySelector('#viewBtn').click()"); g.wait_for_timeout(6000); need('through your own eyes the glare is softer',sh()['tint']>0.6); 
        need('the character itself is unchanged',g.evaluate("JSON.stringify(__btl.code)"),own)
        at(12.5,0,10)
        for i in range(150):      # four seconds of the game are half a minute on a slow machine
            s=sh()
            if not s['worn'] and not s['drawn'] and s['tint']<0.05: break
            g.wait_for_timeout(500)
        need('higher sun: they come off',s['worn'],False); need('and are gone from the face',s['drawn'],False); need('and the view is clear',s['tint']<0.05)
        hk=json.loads(g.evaluate(f"(__btl.trail.save(),localStorage.getItem('{T}-hike-v1'))")); need('nothing new in the hike',[k for k in hk['S'] if 'shade' in k.lower() or 'glass' in k.lower()],[])
    if 'menu' in PART:
        g.evaluate("(()=>{const s=document.querySelector('#shadeSel');s.value='off';s.onchange()})()"); at(S0-0.7,0,11); need('switched off: no offer',wait(True,6),False)
        g.evaluate("(()=>{const s=document.querySelector('#shadeSel');s.value='auto';s.onchange()})()"); 
        for i in range(120):      # a second of the game can be half a minute here
            if sh()['worn'] or up(): break
            g.wait_for_timeout(500)
        need('by themselves: worn without asking',[sh()['worn'],up()],[True,False])
        need('the choice is kept',g.evaluate("localStorage.getItem('mfh-shades')"),'auto')
    print(T,'FAILED: '+', '.join(bad) if bad else 'all passed'); b.close(); sys.exit(1 if bad else 0)
