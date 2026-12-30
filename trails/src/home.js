/* ============================================================
   HOME: a hiker who can go home, and a home that can go hiking. What the character owns for the trail, the two shops that sell it,
   the packing before a hike, and the way between the trail and the life underground. Runs in the game's own page.
   P (btl.hike, one for each character): own {thing:[kinds]}, cap litres of bottles, food lb, kits moleskin, hike {id,name,style,mi}, athome,
   bring money on its way home, carry what was packed and is not on the trail yet.
   ============================================================ */
(()=>{
  const B=window.__btl, A=B.app, {UI,World,Town,Lives,Guest,Hints,Biz}=A, TG=window.__trailGear, q=s=>document.querySelector(s), mk=(t,c,h)=>{ const e=document.createElement(t); if(c) e.className=c; if(h!=null) e.innerHTML=h; return e; };
  const KEY='btl.hike', HK='at-hike-v1-btl', IT=Object.fromEntries(TG.items.map(i=>[i.id,i])), usd=n=>'$'+Math.round(n).toLocaleString('en-US');
  const load=()=>{ let p=null; try{ p=JSON.parse(localStorage.getItem(KEY)||'null'); }catch(e){} p||={v:1}; p.own||={}; p.cap||=.5; p.food||=0; p.kits||=0; return p; }, save=p=>{ try{ localStorage.setItem(KEY,JSON.stringify(p)); }catch(e){} };
  const kind=(id,v)=>IT[id].variants.find(x=>x[0]===v)||IT[id].variants[0], lb=oz=>oz>=16?(oz/16).toFixed(1)+' lb':oz+' oz';
  /* a thing bought for the trail also works at home, and the other way round */
  const SAME={poles:['poles','alu'],lamp:['lamp','lamp'],stove:['stove','gas'],pad:['pad','foam'],filter:['filter','squeeze'],pack:['backpack','frame']};
  function both(p,T){ if(!T) return; for(const k in SAME){ const [id,v]=SAME[k]; if(T.gear[k]&&!p.own[id]?.length) p.own[id]=[v]; else if(p.own[id]?.length&&!T.gear[k]) T.gear[k]=1; } }
  const get=()=>{ const p=load(); both(p,Town.load()); return p; };
  const saved=()=>{ try{ return JSON.parse(localStorage.getItem(HK)||'null'); }catch(e){ return null; } };
  const MODE={peaceful:'Peaceful Walk',real:'Real Hike',scratch:'From Scratch'}, styleOf=S=>S.scratch?'scratch':S.mode==='peaceful'?'peaceful':'real';
  /* the hike that is under way, if there is one */
  const told=v=>!v?.S||!(v.S.hiked>1||v.S.scratch)?null:{id:'at',name:'Appalachian Trail',style:styleOf(v.S),mi:(v.S.s||0)/1609.344}, hike=()=>told(saved());
  /* the same for anybody who was saved, playing now or not */
  B.hikeOf=c=>{ const o=Lives.of(c); let h=null; try{ h=told(JSON.parse(o.at||'null')); if(h) h.home=!!JSON.parse(o.hike||'null')?.athome; }catch(e){} return h; };

  /* ---------- from the trail to the front door ---------- */
  /* S is the hike as it stands. Starting from scratch there is one wallet and one set of gear; on other hikes the hike keeps its own */
  function homeward(S){ const p=load(), st=styleOf(S); p.hike={style:st}; p.athome=1; if(st==='scratch'){ for(const it of TG.items){ const g=S.gear?.[it.id]; if(!g?.on) continue; const o=p.own[it.id]||=[]; for(const v of [g.v,...(g.more||[]).map(m=>m.v)]) if(!o.includes(v)) o.push(v); } p.bring=(p.bring||0)+Math.round(S.cash||0); S.cash=0; p.food+=S.food||0; S.food=0; p.kits+=S.kits||0; S.kits=0; p.cap=Math.max(p.cap,S.waterCap||0); } save(p); }
  const fresh=way=>{ try{ sessionStorage.setItem('btl.way',JSON.stringify(way)); }catch(e){} B.home(); };
  B.sendHome=()=>{ const t=B.trail, S=t?.S(); if(!S) return; if(S.visit||S.fest){ t.toast('Finish up here first','then your hiker can go home',4); return; } const st=styleOf(S), box=mk('div','','<div><h2>Go home for a while?</h2><p></p><button class="y">Go home</button><button>Stay on the trail</button></div>'); box.id='btlAsk';
    box.querySelector('p').textContent=`The hike waits at mile ${(S.s/1609.344).toFixed(1)}. `+(st==='scratch'?`Your gear, your food and ${usd(S.cash||0)} come home with you.`:st==='real'?'The money on this hike stays with the hike. At home you earn your own.':'Come back whenever you like.'); const [y,n]=box.querySelectorAll('button'); n.onclick=()=>box.remove(); y.onclick=()=>{ y.disabled=true; homeward(S); t.save(); fresh({to:'home'}); }; document.body.append(box); };
  /* into the life: straight to the front door, or to the camp of somebody without a home */
  function bringHome(){ const v=saved(); if(v?.S&&(v.S.hiked>1||v.S.scratch)&&!load().athome){ homeward(v.S); try{ localStorage.setItem(HK,JSON.stringify(v)); }catch(e){} } }
  async function live(){ if(World.on||World.busy) return; bringHome(); B.lineupOff?.(); const T=Town.load(); if(T?.home) T.low=1; await World.enter(); arrive(); }
  B.live=()=>B.named(async()=>{ await B.keep?.(); live(); });
  function arrive(){ const p=load(), T=Town.T; if(!T) return; if(p.bring){ const n=p.bring; p.bring=0; save(p); Town.add(n,'left from the trail'); } if(p.greet){ p.greet=0; save(p); setTimeout(()=>World.on&&!q('dialog[open]')&&Town.hello(),900); } }

  /* ---------- the shops ---------- */
  const has=(p,id)=>!!p.own[id]?.length, NEED=['backpack','shelter','bag','pad','filter','stove','rain','warm','lamp','poles'];
  function buy(p,id,v){ const x=kind(id,v), T=Town.T; if(p.own[id]?.includes(v)) return true; if(!Town.pay(x[3])) return false; (p.own[id]||=[]).push(v); both(p,T); save(p); Town.save(); return true; }
  const pic=v=>{ if(!TG.pics.includes(v)) return null; const i=mk('img','gpic'); i.src=B.base+'assets/gear/'+v+'.webp'; i.alt=''; i.loading='lazy'; return i; };
  const kitOf=k=>TG.kits[k].map(([id,v])=>[id,v]), left=(p,k)=>kitOf(k).filter(([id])=>!has(p,id)), cost=L=>L.reduce((s,[id,v])=>s+kind(id,v)[3],0);
  function outfitter(){ const T=Town.load(); if(!T) return; const p=get(); UI.sheet('Long Trail Outfitters',b=>{ const n=NEED.filter(k=>has(p,k)).length; Town.say(b,`You own ${n} of the ${NEED.length} things most hikers carry.`);
      Town.head(b,'Everything at once'); for(const [k,t] of [['budget','Shoestring kit'],['standard','Typical kit']]){ const L=left(p,k); Town.btn(b,t,L.length?`The ${L.length} things you do not have yet`:'You have all of this',L.length?usd(cost(L)):'\u2713',()=>{ if(!L.length) return; if(!Town.pay(cost(L))) return; for(const [id,v] of L) (p.own[id]||=[]).push(v); both(p,T); save(p); Town.save(); UI.toast(t+': '+L.length+' things, all yours'); outfitter(); }); }
      let g=''; for(const it of TG.items){ if(it.group!==g) Town.head(b,g=it.group); const own=p.own[it.id]||[], $=it.variants.map(v=>v[3]), lo=Math.min(...$), hi=Math.max(...$); Town.btn(b,it.name,own.length?'You own: '+own.map(v=>kind(it.id,v)[1]).join(', '):(s=>s.length<72?s:'')((it.effect||'').split('. ')[0].replace(/\.$/,'')),own.length?'\u2713':lo===hi?usd(lo):`${usd(lo)} to ${usd(hi)}`,()=>shelf(it.id)); }
      Town.head(b,'Water'); Town.btn(b,'Bottles',`You can carry ${p.cap} liter${p.cap===1?'':'s'}`,'',()=>bottles()); }); }
  function shelf(id){ const T=Town.T,p=get(),it=IT[id]; UI.sheet(it.name,b=>{ if(it.effect) Town.say(b,it.effect); for(const [v,n,oz,$] of it.variants){ const own=p.own[id]?.includes(v); Town.btn(b,n,lb(oz)+(TG.notes[v]?'. '+TG.notes[v]:''),own?'\u2713':$?usd($):'Free',()=>{ if(own) return; if(buy(p,id,v)){ UI.toast(n+' is yours'); shelf(id); } },{pic:pic(v)}); } const k=mk('button','wide','Back to the shop'); k.type='button'; k.onclick=outfitter; b.append(k); }); }
  function bottles(){ const p=get(); UI.sheet('Bottles',b=>{ Town.say(b,'A liter of water weighs 2.2 pounds. Between springs you may want two or three.'); for(const c of TG.caps.filter(c=>c>=1)){ const own=p.cap>=c,$=Math.ceil((c-p.cap)*TG.bottle); Town.btn(b,`${c} liter${c===1?'':'s'}`,own?'You can carry this much':'',own?'\u2713':usd($),()=>{ if(own||!Town.pay($)) return; p.cap=c; save(p); UI.toast(`You can carry ${c} liter${c===1?'':'s'} now`); bottles(); }); } const k=mk('button','wide','Back to the shop'); k.type='button'; k.onclick=outfitter; b.append(k); }); }
  const DAY=9;
  function resupply(){ const T=Town.load(); if(!T) return; const p=get(); UI.sheet('The Resupply',b=>{ Town.say(b,`Food for the trail. A hiker eats about 2 pounds a day. You have ${p.food.toFixed(1)} pounds packed at home.`); for(const d of [1,3,5]) Town.btn(b,d===1?'One day of food':d+' days of food',`${d*2} pounds: noodles, tortillas, peanut butter, bars`,usd(d*DAY),()=>{ if(!Town.pay(d*DAY)) return; p.food=Math.min(60,p.food+d*2); save(p); UI.toast(`${d*2} pounds of food, ready for the trail`); resupply(); }); Town.btn(b,'Moleskin and tape',`For three hot spots. You have ${p.kits}`,'$8',()=>{ if(!Town.pay(8)) return; p.kits+=3; save(p); resupply(); }); }); }
  { const u=Town.use, w=Town.word; Town.use=function(s){ return s.k==='outfit'?outfitter():s.k==='resupply'?resupply():u.call(this,s); }; Town.word=function(s){ return s.k==='outfit'?'Shop for trail gear':s.k==='resupply'?'Buy trail food':w.call(this,s); }; }
  Guest.DOOR.outfit=['Shop for trail gear','Packs, tents, poles, filters, everything',outfitter]; Guest.DOOR.resupply=['Buy trail food','By the day, ready to pack',resupply];

  /* ---------- packing ---------- */
  const MISS={backpack:'No backpack: only pocket-size things, one bottle and 5 pounds of food can come.',shelter:'No shelter: you sleep in the open, or in a trail shelter.',bag:'No sleeping bag: cold nights will wear you out.',filter:'No water treatment: creek water can make you sick.',rain:'No rain gear.',lamp:'No headlamp: slow going after dark.'};
  B.pack=(id,name,style,cont)=>{ const T=Town.load()||(()=>{ const t=Town.begin(); const p=load(); p.greet=1; save(p); return t; })(), p=get(), sel={}; for(const it of TG.items) if(has(p,it.id)) sel[it.id]=p.own[it.id].at(-1); let cash=T.money;
    const draw=()=>{ const no=!sel.backpack, ok=i=>!no||i==='backpack'||TG.pocket.includes(i), on=i=>sel[i]&&ok(i); const food=Math.min(p.food,no&&style==='scratch'?5:30), cap=no&&style==='scratch'?Math.min(1,p.cap):p.cap; UI.sheet(cont?'Back to the trail':'Pack for the trail',b=>{
      const oz=Object.keys(sel).filter(on).reduce((s,i)=>s+kind(i,sel[i])[2],0), w=mk('div','tmy',`<b>${(oz/16+food+(style==='scratch'?cap*2.2:0)).toFixed(1)} lb</b><small>${style==='scratch'?'with food and water':'to add to your pack'}</small>`); b.append(w);
      if(style!=='scratch') Town.say(b,'Your hike still has everything it had. This is what you bring from home.');
      if(style==='scratch') for(const k in MISS) if(!on(k)) Town.say(b,MISS[k],'fine'); if(style==='scratch'&&food<.1) Town.say(b,'No food. The next town may be days away.','fine');
      let g=''; for(const it of TG.items){ const own=p.own[it.id]; if(!own?.length) continue; if(it.group!==g) Town.head(b,g=it.group); for(const v of own){ const x=kind(it.id,v), y=sel[it.id]===v; const r=Town.btn(b,x[1],ok(it.id)?lb(x[2]):'Needs a backpack',y&&ok(it.id)?'\u2713':'Leave',()=>{ sel[it.id]=y?null:v; const s=b.closest('dialog')?.scrollTop||b.scrollTop; draw(); (q('#sheet')||b).scrollTop=s; b.scrollTop=s; },{off:!ok(it.id)}); r.setAttribute('aria-pressed',!!y); } }
      if(!Object.keys(p.own).length) Town.say(b,'You own no trail gear yet. Long Trail Outfitters, on the shopping floor, has all of it.');
      Town.head(b,'Food and money'); Town.say(b,`${food.toFixed(1)} pounds of food`+(p.food>food?`, the rest stays home. `:'. ')+(style==='scratch'?`${cap} liter${cap===1?'':'s'} of water.`:'')); const f=mk('label','gcash','<span></span><input type="range" min="0" step="1">'), i=f.querySelector('input'), t=f.querySelector('span'), say=()=>{ t.textContent=`Take ${usd(cash)} of your ${usd(T.money)}`; }; i.max=T.money; i.value=cash; i.oninput=()=>{ cash=+i.value; say(); }; say(); b.append(f); if(style!=='scratch'&&T.money) Town.say(b,'Money you take on this hike stays with the hike.','fine');
      const go=mk('button','wide pri',cont?'Back to the trail':'Hit the trail'); go.type='button'; go.onclick=()=>{ go.disabled=true; const items={}; for(const k in sel) if(on(k)) items[k]=sel[k]; p.carry={items,cash:Math.min(cash,T.money),food,kits:p.kits,cap,style,cont:!!cont}; T.money-=p.carry.cash; p.food-=food; p.kits=0; save(p); Town.save(); q('#sheet').close(); out(id,name,cont?'continue':'scratch'); }; b.append(go);
      if(style==='scratch'&&!cont&&!World.on){ const h=mk('button','wide','Go home and work first'); h.type='button'; h.onclick=()=>{ q('#sheet').close(); live(); }; b.append(h); } }); }; draw(); };
  /* packed, but the hike was never begun: everything goes back where it came from */
  B.unpack=()=>{ const p=load(), c=p.carry; if(!c) return; const T=Town.load(); if(T){ T.money+=c.cash||0; Town.save(); } p.food+=c.food||0; p.kits+=c.kits||0; delete p.carry; save(p); };
  B.carried=()=>load().carry||null; B.onTrail=()=>{ const p=load(); delete p.carry; p.athome=0; save(p); };
  /* the trail and the life never stand in a phone's memory together: from inside the life the page starts afresh */
  function out(id,name,start){ if(!World.on){ B.go(id,name,start); return; } try{ World.keep(); Town.save(); Lives.note(); }catch(e){} fresh({to:'trail',id,name,start}); }
  B.resume=()=>{ const h=hike(), p=load(); if(!h) return B.sheet(); if(h.style!=='peaceful'&&(p.athome||World.on)) return B.pack(h.id,h.name,h.style,1); if(World.on) return out(h.id,h.name,'continue'); B.go(h.id,h.name,'continue'); };
  B.toHome=(id,v)=>{ const p=load(),o=p.own[id]||=[]; if(!o.includes(v)) o.push(v); save(p); };
  Object.assign(B,{hike,MODE,out,bringHome,hikeState:load,alive:()=>{ try{ return !!(hike()||localStorage.getItem('btl.town')||localStorage.getItem('btl.jungle')); }catch(e){ return false; } }});

  /* the first evening at home: the trail is the dream, and nobody is in a hurry (owner's words, 2026-12-29) */
  Town.hello=function(){ const T=this.T, h=hike(), {Life,Jobs,S}=A; UI.sheet(h?'Home for a while':'The trail can wait',b=>{ const say=t=>Town.say(b,t);
    say(h?`Your boots are by the door, and there is still some trail in the laces. Your hike waits at mile ${h.mi.toFixed(1)}, exactly as you left it.`:'Somewhere in Georgia a path climbs into the trees, and it does not stop until Maine. One morning you will stand where it begins, with all you need on your back.');
    say((T.home?`Until then, this is home: room ${this.unit(T.home.f,T.home.i).no} in The Burrow, small and cheap and yours. `:'')+`You have $${T.money}`+(T.home?`, and the rent of $${this.rate()} is due in ${this.span(this.left())}.`:'.'));
    const mine=Life.list(S.lf_job).filter(j=>Jobs[j]); say(mine.length?`You are trained as ${Life.an(this.job(mine[0])[1])}, and there is work for you at ${Biz[Jobs[mine[0]].b][0]}, floor ${this.lv(Biz[Jobs[mine[0]].b][1])}. Every shift brings a warm sleeping bag, a dry tent or a good pair of poles a little closer. Long Trail Outfitters, floor ${this.lv('market')}, has them all.`:`You have no profession yet, but My life lists work you can start today. Every shift brings a warm sleeping bag, a dry tent or a good pair of poles a little closer. Long Trail Outfitters, floor ${this.lv('market')}, has them all.`);
    say('Or let the mountains wait. They are good at it. Make a home, make friends, fall in love, swim in the sea. Stay a week or a lifetime. And if you would rather leave tonight with empty pockets, the trail will take you as you are.');
    const g=mk('button','wide pri','Begin'); g.type='button'; g.onclick=()=>Town.shut(); b.append(g); }); };

  /* ---------- on the screen, at home ---------- */
  const bt=mk('button','','<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 19 9 7l4 7 2.500-4 6 9ZM7 10.700l2 1.600 2-1.500"/></svg><span>Trail</span>'); bt.id='toTrail'; bt.type='button'; bt.setAttribute('aria-label','Go to the trail'); bt.onclick=()=>{ if(!World.busy&&!World.cine) trailhead(); };
  function trailhead(){ const h=hike(); if(h) B.resume(); else B.sheet(); }
  document.body.append(bt); setInterval(()=>{ const on=World.on&&!World.busy&&!World.cine&&!A.Work.on; if(bt.hidden===on) bt.hidden=!on; if(on) seat(); },300); bt.hidden=true; addEventListener('resize',()=>bt.hidden||seat());
  /* in the top row, between the way back and the settings: the corners below belong to the camp, the lounge menu, flying and whatever can be used. Without room for the word only the mountain is shown */
  function seat(){ const R=k=>{ const e=q(k), b=e?.getBoundingClientRect(); return b?.width&&getComputedStyle(e).visibility!=='hidden'?b:null; }, a=['#aBack','#aStart'].map(R).filter(Boolean), z=['#aSun','#aSnd','#aSet','#aFull','#gNet'].map(R).filter(b=>b&&a[0]&&Math.abs(b.top-a[0].top)<30); if(!a.length) return; const l=Math.max(...a.map(b=>b.right))+8, r=Math.min(innerWidth-8,...z.map(b=>b.left))-8, small=r-l<92; bt.classList.toggle('sm',small); const w=small?44:bt.offsetWidth, low=r-l<40; bt.style.left=(low?a[0].left:innerWidth>innerHeight?l:l+Math.max(0,(r-l-w)/2))+'px'; bt.style.top=a[0].top+(low?104:0)+'px'; bt.style.height=a[0].height+'px'; }
  { const r=Hints.rows; Hints.rows=function(b){ if(Town.T){ const h=hike(),p=get(),n=NEED.filter(k=>has(p,k)).length; Town.head(b,'The trail'); Town.btn(b,h?'Back to the trail':'Start a hike',h?`${h.name}, mile ${h.mi.toFixed(1)}. ${MODE[h.style]}`:'The Appalachian Trail is ready when you are','Go',()=>{ trailhead(); }); Town.btn(b,'Long Trail Outfitters',`Floor ${Town.lv('market')}. You own ${n} of the ${NEED.length} things most hikers carry`,'Go',()=>Hints.biz('outfit')); Town.btn(b,'The Resupply',`Floor ${Town.lv('market')}. You have ${p.food.toFixed(1)} pounds of trail food`,'Go',()=>Hints.biz('resupply')); } return r.call(this,b); }; }
  const css=mk('style'); css.textContent=`#tHud em{white-space:nowrap}#toTrail.sm{width:44px;padding:0;justify-content:center}#toTrail.sm span{display:none}#toTrail{position:fixed;box-sizing:border-box;height:44px;padding:0 16px 0 12px;border-radius:26px;white-space:nowrap;background:linear-gradient(180deg,#ff8f73,#ff6f50);color:#2a120b;font:600 15px Figtree,system-ui,sans-serif;display:flex;align-items:center;gap:6px;z-index:1;border:0}#toTrail[hidden],.film #toTrail,.still #toTrail,.atpc #toTrail,.fly #toTrail{display:none}.gpic{width:76px;height:48px;object-fit:cover;border-radius:8px;flex:none;margin-right:10px}.gcash{display:block;padding:8px 0 12px}.gcash span{display:block;margin-bottom:6px}.gcash input{width:100%;height:34px;accent-color:var(--acc,#ff7a5c)}`; document.head.append(css);

  /* ---------- the pet view: close to whoever sits beside you. Without a pet it leads to choosing one ---------- */
  { const {Cam,Pet,Beasts}=A, t0=Cam.target_, g0=Cam.go; Cam.target_=function(v){ if(v!=='pet') return t0.call(this,v); const p=Pet.cfg(), D=p?Pet.look(p):{}, small=D.small||D.cat, k=p?.sz||1; return [small?.5:.66,(small?.19:.45)*k,.34,(small?.56:1.18)*k]; };
    Cam.go=function(v,s){ if(v==='pet'&&!World.on){ if(!Pet.cfg()){ UI.show('pet'); UI.toast('Choose a pet first, then come closer',3200); return; } this.t.th=.12; this.t.ph=.10; } return g0.call(this,v,s); }; }

  /* ---------- coming in ---------- */
  let way=null; try{ way=JSON.parse(sessionStorage.getItem('btl.way')||'null'); sessionStorage.removeItem('btl.way'); }catch(e){}
  B.coming=way; if(way?.to!=='trail') B.unpack(); if(!way) return;
  const v=mk('div','','<h2></h2><p>One moment</p><i><u></u></i>'); v.id='trlLoad'; v.style.animation='none'; v.querySelector('h2').textContent=way.to==='home'?'Going home':'Back to the trail'; document.documentElement.append(v);
  const t=setInterval(()=>{ if(!UI.ready||!B.ready) return; clearInterval(t); v.remove(); if(way.to==='trail') B.go(way.id,way.name,way.start); else live(); },150);
})();
