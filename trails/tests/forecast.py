from base import *
import sys,re,os,subprocess
# forecast.py <trail> dev|live|old [truth] [pics]: AT-65, "I'd love to be able to see the weather forecast and use that to make decisions."
# A Real Hike in the cold, at the player's own mile on the A.T. (101.26, 23 February). Tap the weather at the top right:
#  - the card says what tests/fcseed.mjs works out from the trail's own weather for the same hike, place, day and hour (every part of three days);
#  - with "truth": the clock is then moved through those three days and the game's own display must show what was promised;
#  - a look costs 1% of the phone once an hour; no phone or a dead one = only what the sky tells; a chosen weather (Peaceful Walk) = no forecast;
#  - the high ground ahead has a forecast of its own where the trail climbs 250 m or more within a day's walk;
#  - it fits without scrolling on four screens, in °F and °C, closes again, and opens from the menu and over a shelter's panel.
T,how=sys.argv[1],sys.argv[2]; TRUTH='truth' in sys.argv; PICS='pics' in sys.argv; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; bad=[]
SPOT={'at':(101.26,'2027-02-17',7,'snow'),'pct':(1345.62,'2027-04-20',71,'mix'),'cdt':(900.2,'2027-05-01',46,'mix'),'ft':(300.0,'2027-06-20',19,'storm')}[T]; M,START,DAY,WANT=SPOT; HOUR=9.5      # DAY = the hiker's clock (S.day); the calendar's day is asked of the game
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
READ="""()=>{const s=document.querySelector('#sheet'); if(!s||s.classList.contains('hidden')) return null; const t=s.querySelector('table.fc'), R=s.getBoundingClientRect();
 return {h2:s.querySelector('h2')?.textContent||'', text:s.innerText, head:t?[...t.querySelectorAll('tr:first-child th')].map(e=>e.textContent):null,
  rows:t?[...t.querySelectorAll('tr')].slice(1).map(r=>({label:r.querySelector('th').textContent,cells:[...r.querySelectorAll('td')].map(c=>c.querySelector('b')?[c.querySelector('b').textContent,c.querySelector('small').textContent]:null)})):null,
  spot:[...s.querySelectorAll('[data-fc]')].map(b=>[b.dataset.fc,b.classList.contains('on'),b.innerText.replace(/\\s+/g,' ')]), phone:s.querySelector('.fcPhone')?.textContent||'',
  fit:[s.scrollHeight,s.clientHeight,s.scrollWidth,s.clientWidth], box:[R.left,R.top,R.right,R.bottom].map(Math.round), view:[innerWidth,innerHeight],
  over:[...s.querySelectorAll('td,th,button,p,h2')].filter(e=>e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1).map(e=>e.textContent.slice(0,40)), close:!!s.querySelector('[data-close]')}}"""
HUD="""()=>{const e=document.querySelector('#right'),r=e.getBoundingClientRect(),m=e.innerText.match(/(\\S+) (-?\\d+)°[FC]/),h=document.elementFromPoint(r.left+r.width/2,r.top+r.height*0.62); return {box:[r.left,r.top,r.width,r.height],icon:m&&m[1],temp:m&&+m[2],hit:!!h&&e.contains(h),text:e.innerText}}"""
# the game's own weather, half an hour at a time, through every part the card named: [[a,b],...] hours from now
TRUE="""async(parts)=>{const G=__game,S=G.env,D0=S.day,H0=S.hour,nap=n=>new Promise(r=>setTimeout(r,n)),out=[];
 for(const [a,b] of parts){ let hi=-99,lo=999; const icons={}; for(let h=a+0.25;h<b;h+=0.5){ const x=H0+h; S.day=D0+Math.floor(x/24); S.hour=x%24; G.run(4,2); const m=document.querySelector('#right').innerText.match(/(\\S+) (-?\\d+)°F/); hi=Math.max(hi,+m[2]); lo=Math.min(lo,+m[2]); icons[m[1]]=(icons[m[1]]||0)+1; await nap(1); } out.push({hi,lo,icons}); }
 S.day=D0; S.hour=H0; G.run(4,2); return out}"""
def seedFor(lat,ele,want,high=0):
    o=subprocess.run(['node','/home/claude/t/fcseed.mjs',T,str(lat),str(ele),START,str(DAY),str(HOUR),want],capture_output=True,text=True,env={**os.environ,'HIGH':str(high),'CAL':str(CAL)}); return json.loads(o.stdout)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000)
    errs=[]; g.on('pageerror',lambda e:(errs.append(str(e)[:200]),print('ERR',str(e)[:300],flush=True)))
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=DAY,hour=HOUR,start=START,batt=80,mpd=16))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("window.__days=1;document.querySelector('#trlLoad')?.remove();__game.start();__btl.fit()")      # __days: the calendar follows the clock as in a real game (days.js); the test mode leaves that out
    AT="async([m,h])=>{const G=__game; await G.at(m,{hour:h,weather:'auto'}); await G.landIn?.(); await G.at(m,{hour:h,weather:'auto'}); G.run(4,2); const S=G.env,D=G.D; return {lat:D.latAt(S.s),ele:D.eleAt(S.s),day:S.day,cal:G.trail.day(),hour:S.hour,mode:S.mode,total:D.TOTAL_M}}"
    here=g.evaluate(AT,[M,HOUR]); CAL=here['cal']; w=seedFor(here['lat'],here['ele'],WANT); say(T,'spot',here,'seed',w.get('seed'),w.get('now'),w.get('outlook'))
    g.evaluate("s=>{__game.env.wseed=s}",w['seed']); g.evaluate(AT,[M,HOUR]); errs0=len(errs)
    tap=lambda q,fy=.5:(lambda r:g.touchscreen.tap(r[0]+r[2]/2,r[1]+r[3]*fy))(g.evaluate("q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.left,r.top,r.width,r.height]}",q))
    card=lambda:g.evaluate(READ)
    def opened(q='#right',fy=.62): tap(q,fy); g.wait_for_timeout(500); return card()
    def shut(): g.evaluate("document.querySelector('#sheet [data-close]')?.click()"); g.wait_for_timeout(300)

    # 1. it opens from the weather at the top right, and says what the weather will do
    hud=g.evaluate(HUD); say('hud',hud['text'].replace('\n',' | '))
    need(f'{T}: the display shows the weather of this hike now ({w["now"]["word"]}, {round(w["now"]["temp"])}°F)',abs((hud['temp'] or -99)-w['now']['temp'])<=1.5)
    need(f'{T}: a finger on the weather at the top right reaches it',hud['hit'])
    v=opened(); say('card',json.dumps(v,ensure_ascii=False)[:900] if v else v)
    need(f'{T}: a tap on the weather opens the forecast',bool(v) and v['h2'].endswith('Forecast'))
    if v and v['rows']:
        need(f'{T}: morning, afternoon and night',v['head'][1:],['Morning','Afternoon','Night'])
        need(f'{T}: today, tomorrow and the day after by its date',[r['label'] for r in v['rows']],['Today','Tomorrow',w['dates'][2]])
        want=[[(f"{p['icon']} {round(p['t'])}°F",p['word']) if p else None for p in r['parts']] for r in w['rows']]; got=[[tuple(x) if x else None for x in r['cells']] for r in v['rows']]
        need(f'{T}: every part says what the weather of this hike will do there',got,want)
        need(f'{T}: a line says what is coming next ("{w["outlook"]}")',w['outlook'].lower() in v['text'].lower())
        need(f'{T}: it fits the phone without scrolling',v['fit'][0]<=v['fit'][1]+1 and v['fit'][2]<=v['fit'][3]+1 and v['box'][0]>=0 and v['box'][1]>=0 and v['box'][2]<=v['view'][0] and v['box'][3]<=v['view'][1])
        need(f'{T}: no text is cut off',v['over'],[])
        if PICS: g.evaluate("__game.frame1(0.05)"); g.wait_for_timeout(400); g.screenshot(path=f'fc_{T}_{how}_phone.png',timeout=300000)
    # 2. the phone: 1% a look, once an hour
    batt=lambda:g.evaluate("__game.env.batt")
    need(f'{T}: the look cost about 1% of the phone (2% at most, in the cold)',0.9<=80-batt()<=2.1); b1=batt(); need(f'{T}: the card says what the phone has left',bool(v) and '📱' in v['phone'] and str(round(b1))+'%' in v['phone'])
    shut(); need(f'{T}: Close closes it',card(),None); opened(); need(f'{T}: a second look within the hour costs nothing',abs(batt()-b1)<0.05); shut()
    # 3. the promise comes true: the game's own display, through all three days
    if TRUTH and v and v['rows']:
        # the card's own words and numbers (not what was expected of it), each with the hours it stands for
        P=[(p,i==2,c) for r,rc in zip(w['rows'],v['rows']) for i,(p,c) in enumerate(zip(r['parts'],rc['cells'])) if p and c]; real=g.evaluate(TRUE,[[p['a'],p['b']] for p,_,_ in P]); off=0; DRYI=['☀️','🌙','⛅','☁️','🌫️']
        for (p,night,c),q in zip(P,real):
            shown=int(re.search(r'(-?\d+)°',c[0])[1]); was=q['lo'] if night else q['hi']; wet=sum(n for i,n in q['icons'].items() if i not in DRYI)/sum(q['icons'].values())
            okT=abs(shown-was)<=2.5; okW=(wet<=0.15) if c[1] in ('Clear','Some clouds','Cloudy') else (wet>0); off+=0 if okT and okW else 1
            print(f"   {p['a']:5.1f}-{p['b']:5.1f} h  card {c[0]} {c[1]} ({'low' if night else 'high'})   game {q['lo']} to {q['hi']}°F, {dict(q['icons'])}  {'ok' if okT and okW else 'OFF'}",flush=True)
        need(f'{T}: what the card promised is what the game then shows, in all {len(P)} parts of the three days',(off,len(P)>=7),(0,True))
    # 4. no phone, a dead phone
    g.evaluate("()=>{const S=__game.env; S.batt=0}"); v=opened(); say('dead',v and v['text'].replace('\n',' | ')[:300])
    need(f'{T}: a dead phone shows no three days, only what the sky tells',bool(v) and v['rows'] is None and 'sky' in v['h2'].lower() and w['outlook'].lower() in v['text'].lower() and 'dead' in v['text']); shut()
    g.evaluate("()=>{const S=__game.env; S.batt=80; S.gear.phone.on=false}"); v=opened(); say('none',v and v['text'].replace('\n',' | ')[:300])
    need(f'{T}: without a phone the same, and it says a phone would show more',bool(v) and v['rows'] is None and 'sky' in v['h2'].lower() and 'phone' in v['text'].lower() and 'dead' not in v['text']); need(f'{T}: nothing is taken from a phone that is not there',batt(),80); shut()
    g.evaluate("()=>{__game.env.gear.phone.on=true}")
    # 5. Peaceful Walk: a chosen weather has no forecast; "Changing" has one, and the phone is not touched
    g.evaluate("()=>{const G=__game; G.env.mode='peaceful'; G.cfg.weather='rain'; G.run(4,2)}"); v=opened(); say('chosen',v and v['text'].replace('\n',' | ')[:300])
    need(f'{T}: weather chosen in the menu: no table, and it says where to change that',bool(v) and v['rows'] is None and 'Changing' in v['text']); shut()
    g.evaluate("()=>{const G=__game; G.cfg.weather='auto'; G.run(4,2)}"); b2=batt(); v=opened(); need(f'{T}: Peaceful Walk with changing weather has the forecast',bool(v) and bool(v['rows'])); need(f'{T}: and it costs the phone nothing there',batt(),b2); need(f'{T}: so the card has no line about the phone there',bool(v) and v['phone'],''); shut()
    g.evaluate("()=>{const G=__game; G.env.mode='challenge'; G.run(4,2)}")
    # 6. the menu's weather line opens it too (it is shown on a Real Hike; the test mode hides it)
    g.evaluate("()=>{document.querySelector('#menuBtn').click(); const e=document.querySelector('#wxSay'); e.classList.remove('hidden'); e.click()}"); g.wait_for_timeout(500); v=card()
    need(f'{T}: the weather line of the menu opens it too, and the menu steps aside',bool(v) and bool(v['rows']) and g.evaluate("document.querySelector('#menu').classList.contains('hidden')")); shut()
    # 6b. during the tour (its first card leaves the whole view live) a tap on the weather opens nothing over it; a finger resting on the weather names it
    g.evaluate("()=>{__game.tour.start()}"); g.wait_for_timeout(600); tap('#right',.62); g.wait_for_timeout(400); need(f'{T}: while the tour runs a tap on the weather opens nothing',(g.evaluate("__game.tour.step")>=0,card()),(True,None)); g.evaluate("()=>{__game.tour.end()}"); g.wait_for_timeout(300)
    need(f'{T}: the weather at the top says what a tap on it gives',g.evaluate("document.querySelector('#right').title"),'Weather forecast')
    # 7. four screens, miles and kilometres
    for unit in ('mi','km'):
        g.evaluate("u=>{const s=document.querySelector('select[data-units=dist]'); s.value=u; s.dispatchEvent(new Event('change',{bubbles:true}))}",unit); g.wait_for_timeout(300)
        for n,W,H in (('small phone',360,604),('phone',412,760),('sideways',780,360),('deck',1280,800)):
            g.set_viewport_size({'width':W,'height':H}); g.wait_for_timeout(700); g.evaluate("__game.run(0.2,0.1)"); v=opened()
            fits=bool(v) and bool(v['rows']) and v['fit'][0]<=v['fit'][1]+1 and v['fit'][2]<=v['fit'][3]+1 and v['box'][0]>=0 and v['box'][1]>=0 and v['box'][2]<=W and v['box'][3]<=H
            need(f'{T}: {n} ({W}x{H}, {unit}): opens from the weather, fits without scrolling, nothing cut off',fits and v['over']==[]); fits and v['over']==[] or say('   ',v and (v['fit'],v['box'],v['over']))
            if unit=='km' and v and v['rows']: need(f'{T}: {n}: temperatures in °C for a player on kilometres',all('°C' in x[0] for r in v['rows'] for x in r['cells'] if x))
            if PICS: g.evaluate("__game.frame1(0.05)"); g.wait_for_timeout(400); g.screenshot(path=f'fc_{T}_{how}_{W}_{unit}.png',timeout=300000)
            shut()
    g.evaluate("u=>{const s=document.querySelector('select[data-units=dist]'); s.value='mi'; s.dispatchEvent(new Event('change',{bubbles:true}))}"); g.set_viewport_size({'width':412,'height':760}); g.wait_for_timeout(700)
    # 8. the high ground ahead: where the trail climbs 250 m or more within a day's walk the card has a second forecast, for up there
    FIND="""async([m0,mpd])=>{const G=__game,D=G.D,MI=1609.344,top=(s)=>{let t=null; for(let d=100;d<=mpd*MI;d+=100){ if(s+d>D.TOTAL_M) break; const e=D.eleAt(s+d); if(!t||e>t.ele) t={s:s+d,ele:e}; } return t&&t.ele-D.eleAt(s)>=250?t:null};
      let up=null,flat=null; for(let m=m0;m<m0+400&&m*MI<D.TOTAL_M-30*MI&&!(up&&flat);m+=1.5){ const t=top(m*MI); if(t&&t.ele-D.eleAt(m*MI)>=400&&!up) up={m,top:t}; if(!t&&!flat) flat={m}; } return {up,flat}}"""
    f=g.evaluate(FIND,[M,16]); say('high ground',f)
    if f['flat']:
        g.evaluate(AT,[f['flat']['m'],HOUR]); v=opened(); need(f'{T}: mile {f["flat"]["m"]:.1f}, no big climb within a day: one forecast, no choice of place',bool(v) and bool(v['rows']) and v['spot']==[]); shut()
    if f['up']:
        s2=g.evaluate(AT,[f['up']['m'],HOUR]); CAL=s2['cal']; w2=seedFor(s2['lat'],s2['ele'],'seed=%d'%w['seed'],f['up']['top']['ele']); v=opened(); say('here',v and v['spot'])
        ft=lambda m:f"{round(m*3.28084):,} ft"
        need(f'{T}: mile {f["up"]["m"]:.1f}, {round(f["up"]["top"]["ele"]-s2["ele"])} m of climb ahead: the card offers here and the high point',bool(v) and [x[0] for x in v['spot']]==['here','high'] and v['spot'][0][1] and not v['spot'][1][1])
        if v and len(v['spot'])==2:
            need(f'{T}: each with its height ({ft(s2["ele"])} and {ft(f["up"]["top"]["ele"])})',ft(s2['ele']) in v['spot'][0][2] and ft(f['up']['top']['ele']) in v['spot'][1][2])
            cells=lambda x:[[tuple(q) if q else None for q in r['cells']] for r in x['rows']]; exp=lambda rows:[[(f"{p['icon']} {round(p['t'])}°F",p['word']) if p else None for p in r['parts']] for r in rows]
            need(f'{T}: first the forecast for where you stand',cells(v),exp(w2['rows'])); bh=batt()
            g.evaluate("document.querySelector('#sheet [data-fc=high]').click()"); g.wait_for_timeout(400); v2=card(); say('high',v2 and v2['spot'])
            need(f'{T}: a tap on the high point shows the weather up there (colder by {(f["up"]["top"]["ele"]-s2["ele"])*0.0113:.0f}°F)',bool(v2) and cells(v2)==exp(w2['high']) and v2['spot'][1][1] and not v2['spot'][0][1])
            need(f'{T}: up there it is colder in every part',bool(v2) and all(int(re.search(r'(-?\d+)°',a[0])[1])<int(re.search(r'(-?\d+)°',b3[0])[1]) for ra,rb in zip(cells(v2),cells(v)) for a,b3 in zip(ra,rb) if a and b3))
            need(f'{T}: and it still fits',bool(v2) and v2['fit'][0]<=v2['fit'][1]+1 and v2['over']==[]); need(f'{T}: switching the place costs the phone nothing more',abs(batt()-bh)<0.05)
            if PICS: g.evaluate("__game.frame1(0.05)"); g.wait_for_timeout(400); g.screenshot(path=f'fc_{T}_{how}_high.png',timeout=300000)
            g.evaluate("document.querySelector('#sheet [data-fc=here]').click()"); g.wait_for_timeout(400); need(f'{T}: and back',cells(card()),cells(v))
        shut()
    # 9. at a shelter: the forecast opens over the shelter's panel, and the panel is still there afterwards
    sh=g.evaluate("""async(m)=>{const G=__game,L=(G.D.META.shelters||[]).map(x=>x.m).filter(x=>x>m+1).sort((a,b)=>a-b); if(!L.length) return null; await G.at(L[0]-0.02,{hour:17,weather:'auto'});
      for(let i=0;i<60&&!G.shelter;i++) G.stepOnly(0.1); if(!G.shelter) return {m:L[0],panel:false}; G.arrive(); G.run(0.3,0.1); return {m:L[0],mode:G.mode(),panel:!document.querySelector('#arrive').classList.contains('hidden')}}""",M); say('shelter',sh)
    if sh and sh['panel']:
        hud=g.evaluate(HUD); v=opened() if hud['hit'] else None
        need(f'{T}: at a shelter (mile {sh["m"]:.1f}) the weather can be tapped beside the shelter panel',hud['hit'] and bool(v) and bool(v['rows'])); shut()
        need(f'{T}: and the shelter panel is still there when it closes',g.evaluate("!document.querySelector('#arrive').classList.contains('hidden')&&__game.mode()==='arrive'"))
    need(f'{T}: no error on the way',errs[errs0:],[])
    b.close()
print('forecast',T,how,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
