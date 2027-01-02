from base import *
import sys,re,os
# hungry.py <trail> dev|live|old [pics]: AT-66, a player who cold soaks without a stove: "Some cold soak foods that can easily be found in a Dollar
# store or gas station: instant mashed potatoes with Spam, protein bars. If I run out of food and energy, does my hiker die? ... I will probably start
# begging other hikers for food on day 2." In the game, on a Real Hike:
#  1. the pack says what running out means (hospital, nobody dies), only while the bag is nearly empty;
#  2. at a sit-down by the trail a hiker without a stove eats the potatoes as they are (no soaking mark, full lift, a bowl in the hand), and a protein bar;
#  3. at a shelter with other hikers and a nearly empty bag they share a little when asked, once a day; not with food in the bag, not alone, not on a Peaceful Walk;
#  4. the store's own-choice aisle sells both, and buying puts them in the bag.
T,how=sys.argv[1],sys.argv[2]; PICS='pics' in sys.argv; F='/home/claude/dev/'+('old' if how=='old' else 'BornToLive')+'/miles/'; bad=[]
M={'at':101.26,'pct':1345.62,'cdt':900.2,'ft':300.0}[T]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
def rt(r):
    u=r.request.url.split('?')[0]
    if how!='live':
        if any(u.endswith('8132/'+x+'/') for x in D.values()): return r.fulfill(path=F+'index.html',content_type='text/html')
        m=re.search(r'/BornToLive/miles/([\w.-]+)$',u)
        if m and os.path.exists(F+m[1]): return r.fulfill(path=F+m[1])
    return ok(r)
LIB="""window.__t={nap:n=>new Promise(r=>setTimeout(r,n)),
 until:async(f,n=900)=>{for(let k=0;k<n;k++){ if(f()) return true; __game.stepOnly(0.1); if(k%20===0) await __t.nap(4); } return !!f()},
 lbs:()=>{const S=__game.env,F=__game.Food.FOODS; return Object.entries(S.pantry||{}).reduce((a,[k,n])=>a+(F[k]?.lb||0)*n,0)},
 sheet:()=>{const s=document.querySelector('#sheet'); return s.classList.contains('hidden')?null:s.innerText},
 beg:()=>{const b=document.querySelector('#arrive [data-act="beg"]'); return b?b.textContent:null},
 fits:async(q)=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))); const e=document.querySelector(q),r=e.getBoundingClientRect(); return {ok:e.scrollHeight<=e.clientHeight+1&&r.top>=0&&r.bottom<=innerHeight+1,tight:e.dataset.fit,zoom:e.style.zoom||'1',h:[e.scrollHeight,e.clientHeight]}},
 said:()=>document.querySelector('#arrive p.good')?.textContent||''}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.set_default_timeout(880000)
    errs=[]; g.on('pageerror',lambda e:(errs.append(str(e)[:200]),print('ERR',str(e)[:300],flush=True)))
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=12,hour=11,cash=300))
    g.add_init_script("window.__notour=1;localStorage.setItem('btl.hi','1')"); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),T+'-net':'0','trails-units':json.dumps({'dist':'mi','wt':'lb'})})
    g.goto(R+D[T]+'/?test&q=low'); g.wait_for_function('window.__btl&&__btl.ready'); g.wait_for_timeout(1000)
    g.evaluate(f"__btl.go('{T}','T','x')"); g.wait_for_function('window.__ready'); g.wait_for_timeout(800); g.evaluate("document.querySelector('#trlLoad')?.remove();__game.start()"); g.evaluate(LIB); g.evaluate("__btl.fit()")      # panels pack tighter until they fit: started by the real game when the trail has loaded, not by the test mode
    g.evaluate("async(m)=>{const G=__game; await G.at(m,{hour:11,weather:'clear'}); await G.landIn?.(); await G.at(m,{hour:11,weather:'clear'}); G.run(0.3,0.1)}",M); errs0=len(errs)
    shot=lambda n:PICS and (g.evaluate("__game.frame1(0.05)"),g.wait_for_timeout(400),g.screenshot(path=f'hg_{T}_{how}_{n}.png',timeout=300000))

    # 1. the pack
    PACK="""([mode,food])=>{const G=__game,S=G.env; S.mode=mode; S.food=food; S.pantry={}; document.querySelector('#packBtn').click(); const t=__t.sheet(); document.querySelector('#sheet [data-s=close]')?.click(); S.mode='challenge'; return t}"""
    t=g.evaluate(PACK,['challenge',0.3]); say('pack, nearly empty:',(re.search(r'[^\n]*hospital[^\n]*',t or '') or [''])[0][:260])
    need(f'{T}: with the bag nearly empty the pack says what running out means: hospital, and nobody dies',bool(t) and 'hospital' in t and 'Nobody dies' in t)
    need(f'{T}: and that hikers at a shelter will share',bool(t) and 'shelter' in (re.search(r'[^\n]*hospital[^\n]*',t or '') or [''])[0])
    if PICS: g.evaluate("()=>{const S=__game.env; S.food=0.3; S.pantry={}; document.querySelector('#packBtn').click()}"); shot('pack'); g.evaluate("document.querySelector('#sheet [data-s=close]')?.click()")
    t=g.evaluate(PACK,['challenge',5]); need(f'{T}: with food in the bag the pack says nothing of the kind',bool(t) and 'hospital' not in t)
    t=g.evaluate(PACK,['peaceful',0.3]); need(f'{T}: nor on a Peaceful Walk, where nobody gets hungry',bool(t) and 'hospital' not in t)

    # 2. a sit-down by the trail, without a stove
    v=g.evaluate("""async()=>{const G=__game,S=G.env,F=G.Food.FOODS; if(!F.potatoes||!F.pbar) return {none:true}; S.gear.stove.on=false; S.pantry={potatoes:1,mac:1,pbar:1}; S.food=__t.lbs(); S.energy=40; S.hunger=1.2; S.fuel=77; S.hour=18; G.run(0.3,0.1);
      document.querySelector('#lunchBtn').click(); const sat=await __t.until(()=>document.querySelector('[data-bath="br:potatoes"]')); if(!sat) return {sat,panel:document.querySelector('#bath,#event')?.innerText};
      const lab=k=>document.querySelector(`[data-bath="br:${k}"]`)?.textContent||'', labels={potatoes:lab('potatoes'),mac:lab('mac'),pbar:lab('pbar')}, e0=S.energy, h0=S.hour, txt=()=>document.querySelector('[data-bath="br:go"]').closest('div[id]').innerText;
      document.querySelector('[data-bath="br:potatoes"]').click(); await __t.nap(300); G.frame1(0.05); await __t.nap(200); G.frame1(0.05);
      const r={sat,labels,lift:S.energy-e0,mins:(S.hour-h0)*60,fuel:S.fuel,left:{...S.pantry},said:txt(),hold:G.player?.mug?.visible?G.player.mug.userData.what:null};
      document.querySelector('[data-bath="br:pbar"]').click(); await __t.nap(300); G.frame1(0.05); await __t.nap(200); G.frame1(0.05); r.bar={said:txt(),hold:G.player?.mug?.visible?G.player.mug.userData.what:null,left:{...S.pantry}}; return r}"""); say('sit-down',json.dumps(v,ensure_ascii=False)[:1100])
    need(f'{T}: the potatoes and the bar are on the list of a hiker who sat down to eat',bool(v.get('sat')))
    if v.get('sat'):
        need(f'{T}: the potatoes carry no mark for cold soaking, mac and cheese does',('🧊' not in v['labels']['potatoes'] and '🔥' not in v['labels']['potatoes'] and '🧊' in v['labels']['mac']))
        need(f'{T}: eaten: the words are about potatoes and Spam, with no excuse for the cold',('mashed potatoes' in v['said'] and 'Spam' in v['said'] and 'Cold-soaked' not in v['said']))
        need(f'{T}: the full lift of its 670 kcal (19.7 energy and the rest from sitting)',19.5<=v['lift']<=27); need(f'{T}: no fuel burned, gone from the bag, a quarter of an hour at most',(v['fuel'],v['left'].get('potatoes'),v['mins']<=16),(77,None,True))
        need(f'{T}: eaten out of a bowl',v['hold'],'bowl'); need(f'{T}: the protein bar is eaten out of the hand',(v['bar']['hold'],v['bar']['left'].get('pbar'),'protein' in v['bar']['said'].lower()),('wrap',None,True))
        shot('meal')
    g.evaluate("async()=>{document.querySelector('[data-bath=\"br:go\"]')?.click(); await __t.until(()=>__game.mode()==='hike'&&!__game.bath,400); __game.env.gear.stove.on=true}")

    # 3. at a shelter, among other hikers, with a nearly empty bag
    sh=g.evaluate("""async(m)=>{const G=__game,S=G.env,L=(G.D.META.shelters||[]).map(x=>x.m).filter(x=>x>m+1).sort((a,b)=>a-b); if(!L.length) return null; await G.at(L[0]-0.02,{hour:18.5,weather:'clear'});
      await __t.until(()=>G.shelter&&G.shelter.social,200); if(!G.shelter) return {m:L[0]}; S.food=3; S.pantry={}; G.arrive(); G.run(0.3,0.1); return {m:L[0],name:G.shelter.data.n,hikers:G.shelter.social?.count||0,mode:G.mode(),full:__t.beg()}}""",M); say('shelter',sh)
    if sh and sh.get('hikers'):
        need(f'{T}: {sh["name"]}, {sh["hikers"]} hikers there, 3 lb of food in the bag: nobody needs to ask',sh['full'],None)
        ASK="""([mode,food,count])=>{const G=__game,S=G.env,c0=G.shelter.social.count; S.mode=mode; S.food=food; S.pantry={}; if(count!==null) G.shelter.social.count=count; G.arrivePanel(); const r=__t.beg(); G.shelter.social.count=c0; S.mode='challenge'; G.arrivePanel(); return r}"""
        a=g.evaluate(ASK,['challenge',0.1,None]); say('button:',a); need(f'{T}: with the bag nearly empty the panel offers to ask the hikers there for food',bool(a) and 'Ask' in a)
        f=g.evaluate("async()=>{const S=__game.env; S.food=0.1; S.pantry={}; __game.arrivePanel(); const r=await __t.fits('#arrive'); S.food=3; __game.arrivePanel(); return r}"); need(f'{T}: the shelter panel with that button fits without scrolling (tightness {f["tight"]})',f['ok']); f['ok'] or say('   ',f)
        need(f'{T}: not when nobody else is at the shelter',g.evaluate(ASK,['challenge',0.1,0]),None); need(f'{T}: not on a Peaceful Walk',g.evaluate(ASK,['peaceful',0.1,None]),None)
        if a:
            if PICS: g.evaluate("()=>{const S=__game.env; S.food=0.1; S.pantry={}; __game.arrivePanel()}"); shot('ask')
            r=g.evaluate("""async()=>{const G=__game,S=G.env; S.food=0.1; S.pantry={}; S.hunger=2; G.arrivePanel(); const h0=(S.day-1)*24+S.hour, n0=(S.journal||S.log||[]).length; document.querySelector('#arrive [data-act="beg"]').click(); await __t.nap(300); G.run(0.2,0.1);
              return {food:S.food,pantry:{...S.pantry},named:__t.lbs(),mins:((S.day-1)*24+S.hour-h0)*60,mode:G.mode(),panel:!document.querySelector('#arrive').classList.contains('hidden'),again:__t.beg(),said:__t.said(),fits:await __t.fits('#arrive'),shown:document.querySelector('#arrive').innerText.match(/🥪\\s*([\\d.]+)/)?.[1]}}"""); say('asked',json.dumps(r,ensure_ascii=False)[:700])
            n=sum(r['pantry'].values())
            need(f'{T}: they share two to four things, 0.3 to 1.1 lb in all',2<=n<=4 and 0.3<=r['food']-0.1<=1.1); need(f'{T}: the bag knows what they are, and weighs what they weigh',abs(r['named']-(r['food']-0.1))<0.011)
            need(f'{T}: the panel says what they gave ("{r["said"][:90]}")',r['said'].startswith('🤲 They share') and sum(x in r['said'] for x in ('candy bar','protein bar','tortilla','trail mix','pastries','ramen','tuna','oatmeal'))==n)
            need(f'{T}: and still fits without scrolling',r['fits']['ok']); r['fits']['ok'] or say('   ',r['fits'])
            need(f'{T}: it took a quarter of an hour, and you are still at the shelter with its panel, which shows the new weight',(10<=r['mins']<=20,r['mode'],r['panel'],abs(float(r['shown'] or 0)-r['food'])<0.06),(True,'arrive',True,True))
            need(f'{T}: and there is no asking twice',r['again'],None); shot('given')
            need(f'{T}: with the bag empty again the same evening: still no asking twice',g.evaluate(ASK,['challenge',0.1,None]),None)
            g.evaluate("()=>{__game.env.day+=1}"); need(f'{T}: the next evening they may be asked again',bool(g.evaluate(ASK,['challenge',0.1,None])))
            g.evaluate("()=>{__game.env.day-=1}")
    elif sh: need(f'{T}: hikers at the shelter in the evening',sh.get('hikers',0)>0)

    # 4. the store
    s=g.evaluate("""async()=>{const G=__game,S=G.env,MI=1609.344,out={}; const TW=G.trail.points.filter(e=>e.kind==='town'&&e.s>S.s&&e.level>=1).sort((a,b)=>a.s-b.s), e=TW.find(x=>x.level>=2)||TW[0]; if(!e) return {none:true};
      await G.at(e.s/MI-0.01,{hour:13,weather:'clear'}); G.run(0.3,0.1); S.mode='challenge'; S.cash=300; S.food=1; S.pantry={}; G.trail.fire(e); await __t.nap(300); out.town=e.name;
      const B=()=>[...document.querySelectorAll('#event button')], vis=()=>!document.querySelector('#event').classList.contains('hidden')&&document.querySelector('#event').getBoundingClientRect().height>10, tap=async re=>{const b=B().find(x=>re.test(x.textContent)&&!x.disabled); if(!b) return false; b.click(); await __t.nap(350); G.run(0.2,0.1); return true};
      out.way=B().map(b=>b.textContent.slice(0,40)); for(const re of [/shuttle/i,/thumb|hitch/i,/walk/i]) if(await tap(re)) break;
      for(let k=0;k<12&&!(vis()&&B().some(b=>/🛒/.test(b.textContent)));k++){ await __t.until(()=>vis(),300); if(B().some(b=>/🛒/.test(b.textContent))) break; if(!(await tap(/./))) break; }
      out.hub=B().map(b=>b.textContent.slice(0,30)); if(!(await tap(/🛒/))) return out; out.grocery=B().map(b=>b.textContent.slice(0,30)); if(!(await tap(/Pick your own food/))) return out;
      const ev=document.querySelector('#event'); out.fits=await __t.fits('#event'); out.aisle=B().map(b=>b.textContent); out.cut=B().filter(b=>b.scrollWidth>b.clientWidth+1||b.scrollHeight>b.clientHeight+1).map(b=>b.textContent.slice(0,30)); out.scroll=[ev.scrollHeight,ev.clientHeight];
      const c0=S.cash,f0=S.food; await tap(/mashed potatoes/); out.bought={cash:c0-S.cash,lb:S.food-f0,pantry:{...S.pantry},says:ev.innerText.split('\\n').filter(x=>/in the bag/.test(x))[0]||''};
      const c1=S.cash,f1=S.food; await tap(/Protein bar/); out.bar={cash:c1-S.cash,lb:S.food-f1,pantry:{...S.pantry}}; return out}"""); say('store',json.dumps(s,ensure_ascii=False)[:1500])
    A=s.get('aisle') or []
    need(f'{T}: the aisle of {s.get("town")} sells instant mashed potatoes with Spam ($3, 0.4 lb) and protein bars ($2, 0.1 lb)',(any('mashed potatoes with Spam · $3, 0.4 lb' in x for x in A),any('Protein bar · $2, 0.1 lb' in x for x in A)),(True,True))
    if s.get('bought'):
        need(f'{T}: buying the potatoes: $3, 0.42 lb, one in the bag, and it says so',(s['bought']['cash'],round(s['bought']['lb'],2),s['bought']['pantry'].get('potatoes'),'in the bag' in s['bought']['says']),(3,0.42,1,True))
        need(f'{T}: buying a bar: $2, 0.13 lb, one in the bag',(s['bar']['cash'],round(s['bar']['lb'],2),s['bar']['pantry'].get('pbar')),(2,0.13,1)); need(f'{T}: no button of the aisle has its words cut off',s['cut'],[]); need(f'{T}: the aisle with two more foods fits its panel without scrolling (tightness {s["fits"]["tight"]}, zoom {s["fits"]["zoom"]})',s['fits']['ok']); s['fits']['ok'] or say('   ',s['fits'])
        shot('aisle')
    need(f'{T}: no error on the way',errs[errs0:],[])
    b.close()
print('hungry',T,how,'FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
