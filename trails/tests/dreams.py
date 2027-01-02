from base import *
import sys,re,os
# dreams.py <trail> dev|live|old: the owner's wish (2027-01-02): "a passing hiker mentioning the YouTube channel HikingDayDreams because he just made
# a review video of the game". In the built game, with its own passerSays() (what main.js shows when a hiker passes):
#  - a hike that has not heard of it, with the dice set so that the moment comes: the passing hiker mentions the channel, and the hike remembers it;
#  - straight after, with the same dice, the next hiker says something else (it was just said);
#  - shown the way a passing hiker's words are shown, the whole line is on the screen of a small phone, a phone held sideways and a Steam Deck;
#  - a hiker whose own trail name is HikingDayDreams is greeted and thanked instead;
#  - with the ordinary dice, 400 passing hikers: it comes up soon, then never within 90 lines, and the others say what they always said.
# How soon, how rare and the wording of every line are tested in numbers by dreams.mjs.
T,how=sys.argv[1],sys.argv[2]; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; bad=[]; M={'at':101.26,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
# the dice: 0.02 every time = not Hypno (under 1 in 100 only), the channel if it was not just said (under 15 in 100), and the first of its lines
SAY="""(fresh)=>{const G=__game,S=G.env,r0=Math.random; if(fresh) S.said=[]; const n0=(S.said||[]).length; Math.random=()=>0.02; let l; try{ l=G.passerSays(false) } finally { Math.random=r0 } return {l,said:(S.said||[]).length-n0}}"""
SHOW="""async(l)=>{const G=__game,nap=n=>new Promise(r=>setTimeout(r,n)); G.toast(l,'a hiker passes',Math.min(7,3+l.length/28)); for(let i=0;i<3;i++){G.stepOnly(0.05); await nap(20)} await nap(1400);      /* the words fade in within a second */
 const e=document.querySelector('#toast'),r=e.getBoundingClientRect(),cs=getComputedStyle(e),R=document.createRange(); R.selectNodeContents(e); const q=R.getBoundingClientRect();
 return {text:e.innerText.replace(/\\s+/g,' ').trim(),box:[q.left,q.top,q.right,q.bottom].map(Math.round),view:[innerWidth,innerHeight],op:+cs.opacity,vis:cs.visibility,lines:Math.round(q.height/(parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.2))}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':360,'height':604},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)[:200]))
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=7,hour=11))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000); g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800)
    g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start();__btl.fit()")
    g.evaluate("async([m,h])=>{const G=__game; await G.at(m,{hour:h,weather:'clear'}); await G.landIn?.(); await G.at(m,{hour:h,weather:'clear'}); for(let i=0;i<12;i++) G.stepOnly(0.1)}",[M,11])
    name=g.evaluate("__game.env.name"); CH=lambda l:isinstance(l,str) and 'HikingDayDreams' in l
    v=g.evaluate(SAY,True); l1=v['l']; say(T,'to',name,'|',l1)
    need(f'{T}: when the moment comes, a passing hiker mentions HikingDayDreams on YouTube and the video about this game',bool(CH(l1) and 'YouTube' in l1 and re.search('video|reviewed',l1) and 'game' in l1))
    need(f'{T}: he talks about him, not to him (the hiker is called {name}), and the hike remembers the line',(bool(re.search(r'\b(He|his|Somebody called)\b',l1 or '')) and not re.search(r'\byour\b|aren’t you',l1 or ''),v['said']),(True,1))
    v=g.evaluate(SAY,False); say('    next:',v['l']); need(f'{T}: the next hiker, with the same dice, says something else: it was just said',(isinstance(v['l'],str) and len(v['l'])>3,CH(v['l'])),(True,False))
    L=[l1]
    for w,hh in ((360,604),(780,360),(1280,800)):
        g.set_viewport_size({'width':w,'height':hh}); g.wait_for_timeout(1000); worst='“Somebody called HikingDayDreams made a YouTube video about this game. Go have a look.”'; t=g.evaluate(SHOW,worst); fits=t['box'][0]>=0 and t['box'][1]>=0 and t['box'][2]<=t['view'][0] and t['box'][3]<=t['view'][1]
        need(f'{T} {w}x{hh}: the longest of them ({len(worst)} letters) is shown whole, as a passing hiker\'s words, on the screen',(worst in t['text'],'a hiker passes' in t['text'],t['op']>0.9,t['vis'],fits),(True,True,True,'visible',True)); say('    ',t)
    g.set_viewport_size({'width':360,'height':604}); g.wait_for_timeout(600)
    # the channel's own hiker
    g.evaluate("__game.env.name='HikingDayDreams'"); v2=g.evaluate(SAY,True); l2=v2['l']; say(T,'to HikingDayDreams |',l2)
    need(f'{T}: a hiker whose trail name is HikingDayDreams is greeted and thanked for the video',bool(CH(l2) and 'YouTube' in l2 and 'video' in l2 and re.search(r'\byou(r)?\b',l2) and not re.search(r'\b(He|his)\b',l2) and l2!=l1))
    t=g.evaluate(SHOW,l2); need(f'{T}: that greeting is on the screen of a small phone whole',(l2 in t['text'],t['box'][0]>=0 and t['box'][2]<=t['view'][0] and t['box'][3]<=t['view'][1]),(True,True))
    g.evaluate("n=>{__game.env.name=n}",name)
    # the ordinary dice, from a hike that has not heard of it
    many=g.evaluate("()=>{const G=__game,o=[]; G.env.said=[]; for(let i=0;i<400;i++) o.push(G.passerSays(i%3===0)); return o}"); at=[i for i,l in enumerate(many) if CH(l)]; other=set(l for l in many if not CH(l)); gaps=[b-a for a,b in zip(at,at[1:])]
    need(f'{T}: with the ordinary dice it comes up soon (hiker {at[0]+1 if at else None} of 400), then never within 90 lines ({len(at)} times, closest {min(gaps) if gaps else None} apart), and the others say what they always said ({len(other)} different lines)',bool(at) and at[0]<40 and 2<=len(at)<=5 and all(x>90 for x in gaps) and len(other)>60 and all(isinstance(l,str) and len(l)>3 for l in many))
    mine=[e for e in errs if 'getBoundingClientRect' not in e and "reading 'textContent'" not in e and "setting 'textContent'" not in e and "setting 'value'" not in e]
    need(f'{T}: no errors on the page',mine,[]); b.close()
print('dreams',T,how,'all ok' if not bad else 'FAILED: '+'; '.join(bad))
sys.exit(1 if bad else 0)
