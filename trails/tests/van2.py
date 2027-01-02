from base import *
# van2.py [dev|live] [both|own|before|plan]: two players who hike together (pair.js) must see Miss Janet's van at the same crossing (the owner's wish, 2027-01-01).
# Two games in two browser windows, each with a hike and a weather seed of its own; the room between them is played by this test (route_web_socket), nothing leaves this machine.
# plan: only the lists. both: a crossing that is the pair's and neither hiker's own; one of them walks by day, the other at night. own: a crossing that is only the first hiker's own.
# before: for a build from before the change (v2027.01.01.2009 or older), the first hiker's own crossing: one stands at the van, the other walks past. dev = the build in /home/claude/dev, live = the one in the repo; the lists always come from the dev build (the hook __vans is new).
import os
DEV=(sys.argv[1:] or ['dev'])[0]=='dev'; PART=(sys.argv[2:] or ['both'])[0]; bad=[]; WA,WB=553158833,198765432; CODE='dddddddd'
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def files(dev):
    def f(r):
        u=r.request.url.split('?')[0]
        if dev and '8132/AppalachianTrail/' in r.request.url and u.endswith('/'): return r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html')
        if dev and '/BornToLive/miles/' in u:
            p='/home/claude/dev/BornToLive/miles/'+u.split('/BornToLive/miles/')[1]
            if os.path.isfile(p): return r.fulfill(path=p)
        return ok(r)
    return f
peers={}; seen=[]
def room(tag):
    def on(ws):
        me={'ws':ws,'id':'p'+tag,'name':tag,'look':{},'s':0,'d':1,'v':0,'st':0}; row=lambda q:[q['id'],q['name'],q['s'],q['d'],q['v'],q['st'],0]
        def tell(q,m):
            try: q['ws'].send(json.dumps(m))
            except Exception: pass
        def got(t):
            m=json.loads(t); others=[q for q in peers.values() if q is not me]
            if m['t']=='hi':
                me.update(name=m.get('name') or tag,look=m.get('look') or {},s=m.get('s',0),d=m.get('d',1)); peers[tag]=me; tell(me,{'t':'w','id':me['id']}); tell(me,{'t':'r','p':[row(q) for q in others]})
                for q in others: tell(q,{'t':'p','p':[row(me)]})
            elif m['t']=='p':
                me.update(s=m.get('s',0),d=m.get('d',1),v=m.get('v',0),st=m.get('st',0))
                for q in others: tell(q,{'t':'p','p':[row(me)]})
            elif m['t']=='look':
                me['look']=m.get('look') or {}; pal=me['look'].get('pal'); pal and seen.append((tag,pal[0]))
                for q in others: tell(q,{'t':'l','id':me['id'],'look':me['look']})
            elif m['t']=='need':
                q=next((q for q in peers.values() if q['id']==m.get('id')),None); q and tell(me,{'t':'l','id':q['id'],'look':q['look']})
        ws.on_message(got)
    return on
FIX="(()=>{const o=crypto.getRandomValues.bind(crypto);crypto.getRandomValues=a=>{o(a);if(a instanceof Uint8Array&&a.length===8)a.fill(3);return a}})()"      # the asking player's pair code is always dddddddd
SHEET="document.querySelector('#event').classList.contains('hidden')?'none':document.querySelector('#event').innerText.replace(/\\n+/g,' | ')"
def start(b,tag,s,hour,wseed,dev,net=True,look='Ridge runner'):
    peers.pop(tag,None); c=b.new_context(viewport={'width':560,'height':420},service_workers='block'); c.route('**/*',files(dev)); c.route_web_socket('**/*',room(tag) if net else (lambda ws: ws.close())); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})")
    if tag=='A': c.add_init_script(FIX)
    g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:(bad.append('error '+tag),print('ERR',tag,str(e)[:300],flush=True)))
    v=json.loads(hike('at',s=s,hiked=s,look=LOOKS[look],day=20,hour=hour,cash=60,food=6,wseed=wseed,name='Maple' if tag=='A' else 'Birch',cid='cid-'+tag)); v['cfg']['pace']=4; v['cfg']['weather']='clear'
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':json.dumps(v),'trails-hiker':json.dumps({'look':LOOKS[look],'name':v['S']['name'],'from':'at','t':5}),'at-net':'1' if net else '0'})
    g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); return c,g
def lists(b):
    c,g=start(b,'A',300*MI,10,WA,True,net=False); walk(g)
    L=g.evaluate("([a,b,code])=>({pair:__vans(code,{hour:12,wseed:1}).due,night:__vans(code,{hour:23,wseed:1}).due,a:__vans('',{hour:12,wseed:a}).due,b:__vans('',{hour:12,wseed:b}).due,an:__vans('',{hour:23,wseed:a}).due})",[WA,WB,CODE]); c.close(); return L
def together(b,m,hA,hB,dev,name):
    seen.clear(); s=m*MI-170; (ca,A),(cb,B)=start(b,'A',s,hA,WA,dev),start(b,'B',s,hB,WB,dev); walk(A); walk(B); say(name,'both on the trail at mile',round(s/MI,3))
    A.wait_for_selector('#waveBar button[data-h=pask]',state='attached'); A.evaluate("document.querySelector('#waveBar button[data-h=pask]').click()"); B.wait_for_selector('#waveBar button[data-h=pyes]',state='attached'); B.evaluate("document.querySelector('#waveBar button[data-h=pyes]').click()")
    for g in (A,B): g.wait_for_function("/With /.test(document.querySelector('#waveBar button[data-h=pend]')?.textContent||'')")
    A.wait_for_timeout(5000); say(name,'hiking together; codes the room saw',sorted(set(seen))); need(name+': both carry the same pair code',sorted(set(seen)),[('A',CODE),('B',CODE)])
    hook=A.evaluate("typeof __vans==='function'")
    if hook: D0=[g.evaluate("__vans()") for g in (A,B)]; say(name,'due near',[[x for x in d['due'] if abs(x-m)<30] for d in D0],'codes',[d['code'] for d in D0]); need(name+': both have the same list of van places',D0[0]['due'],D0[1]['due'])
    for g in (A,B): g.evaluate("document.querySelector('#walk').click()")
    got={'A':None,'B':None}; t0=time.time(); pos={}; since=0
    while time.time()-t0<900:
        A.wait_for_timeout(3000)
        for k,g in (('A',A),('B',B)):
            x=g.evaluate(SHEET); pos[k]=g.evaluate("__btl.trail.S().s")
            if got[k] is None and x!='none':
                if 'Janet' in x: got[k]=True; say(name,k,'stands at the van:',x[:110]); g.screenshot(path=f'van2_{"dev" if dev else "live"}_{name}_{k}.png',timeout=200000)
                else: say(name,k,'something else on the way:',x[:160]); g.evaluate("(()=>{const L=[...document.querySelectorAll('#event button')];(L.find(b=>/hike on|walk on|keep|leave|no/i.test(b.textContent))||L.at(-1))?.click()})()"); g.wait_for_timeout(800)
            if got[k] is None and pos[k]>m*MI+25: got[k]=False; say(name,k,'walked past the crossing, no van'); g.screenshot(path=f'van2_{"dev" if dev else "live"}_{name}_{k}.png',timeout=200000)
            if got[k] is None and x=='none' and g.evaluate("/Walk/.test(document.querySelector('#walk').textContent)"): g.evaluate("document.querySelector('#walk').click()")      # standing after a question on the way: walk on
        if True in got.values(): since=since or time.time()
        for k,g in (('A',A),('B',B)):
            if got[k] is None and since and time.time()-since>75: got[k]=False; say(name,k,'has no van here: stands at',round(pos[k]-m*MI),'m from the crossing with no panel, a minute after the other one reached it'); g.screenshot(path=f'van2_{"dev" if dev else "live"}_{name}_{k}.png',timeout=200000)
        if all(v is not None for v in got.values()): break
        if int(time.time()-t0)%60<3: say(name,'metres to go',{k:round(m*MI-v) for k,v in pos.items()})
    if all(got.values()):      # both say goodbye and walk on: are they still a pair?
        for g in (A,B): g.evaluate("[...document.querySelectorAll('#event button')].find(b=>/Hike on/.test(b.textContent))?.click()")
        A.wait_for_timeout(9000)
    if hook: say(name,'drawn',[[x for x in g.evaluate("__vans().drawn")] for g in (A,B)])
    still=[bool(g.evaluate("/With /.test(document.querySelector('#waveBar button[data-h=pend]')?.textContent||'')")) for g in (A,B)]; say(name,'still together',still); ca.close(); cb.close(); return got
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=lists(b); P,a,bb=set(L['pair']),set(L['a']),set(L['b'])
    say('van places: pair',len(P),'first hiker alone',len(a),'second alone',len(bb),'shared by chance',len(a&bb)); need('a pair has van places',len(P)>20); need('a pair has the same places at night',L['night'],L['pair']); need('alone she sleeps at night',L['an'],[])
    need('the two hikers have different places alone',a!=bb)
    mp=next(m for m in sorted(P-a-bb) if m>20); ma=next(m for m in sorted(a-bb-P) if m>20); say('crossing of the pair only: mile',mp,'· of the first hiker only: mile',ma)
    if PART=='both':
        r=together(b,mp,10,23,DEV,'pair'); need('pair crossing: the first hiker (day) is at the van',r['A'],True); need('pair crossing: the second hiker (night) is at the van',r['B'],True)
    if PART=='before':      # a build from before the change: the first hiker's own crossing
        r=together(b,ma,10,10.1,DEV,'before'); say('before the change',r); need('both see the van at the same crossing',r['A']==r['B'] and r['A'] is True,True)
    if PART=='own':
        r=together(b,ma,10,10.1,DEV,'own'); say('own',r); need('the first hiker\'s own crossing: both see the same',r['A'],r['B'])
    b.close()
print('van2','FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
