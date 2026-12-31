/* ============================================================
   BRING: a hiker file from the trail games (hiker-backup-….txt, hiker-build.json, a HIKER1 code or a short code from another device) becomes a hiker at the fire, with the
   hikes, gear, journal and photos that are in it. Always somebody new: nobody who is there already is changed or replaced.
   A file made in this game also carries the character itself (born, from backup.js in build.mjs); older ones get the nearest look (B.fromTrail).
   ============================================================ */
(()=>{
  const B=window.__btl, {UI,Lives,Keep,Town,S,DEF,migrate}=B.app, L=localStorage;
  const short=t=>{ const c=t.toUpperCase().replace(/[^A-Z0-9]/g,''); return t.length<24&&c.length===8&&/^[2-9A-HJKMNP-TV-Z]{8}$/.test(c)?c:''; };
  /* called by Keep.read: is this one of ours? */
  B.trailFile=t=>{ if(/HIKER1/.test(t.slice(0,400))) return {trail:t}; if(t[0]==='{'){ let j=null; try{ j=JSON.parse(t); }catch(e){ return /"(trail-games|hiker-build)"/.test(t.slice(0,400))?{trail:t}:null; } return j?.app==='trail-games'||j?.kind==='hiker-build'?{trail:t}:null; } return short(t)?{trail:t,code:short(t)}:null; };
  const reader=()=>B.reader?Promise.resolve():new Promise((ok,no)=>{ const s=document.createElement('script'); s.src=B.dir+'files.js?'+window.__trailV; s.onload=ok; s.onerror=()=>{ s.remove(); no(Error('The game could not load what it needs. Check your connection and try again.')); }; document.head.append(s); });
  B.me=()=>{ const s=Keep.clean(B.code); return s?{n:B.name||S.name||'',s}:null; };
  B.fromFile=async c=>{ UI.toast('Reading the hiker file'); let b, raw=c.trail; try{ await reader(); if(c.code) raw=await B.reader.fetchParcel(c.code); b=B.reader.read(raw); }catch(e){ return UI.sheet('That did not work',x=>{ Town.say(x,e.message||'That file could not be read.'); done(x,'OK'); }); } offer(b); };
  const done=(b,t,f)=>{ const k=document.createElement('button'); k.type='button'; k.className='wide'; k.textContent=t; k.onclick=()=>{ document.querySelector('#sheet').close(); f?.(); }; b.append(k); return k; };
  /* until their picture has been taken */
  const FACE='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 320"><rect width="240" height="320" fill="#26262a"/><g fill="#4a4a50"><circle cx="120" cy="118" r="38"/><path d="M48 270c0-60 30-94 72-94s72 34 72 94z"/></g></svg>');
  const HK=t=>t[0]==='at'?['at','shots']:[t[0],t[0]+'p'];
  function offer(b){ const own=b.born&&Keep.clean(b.born.s), hikes=B.TRAILS.filter(t=>b.hikes[t[0]]), names=[b.born?.n,b.hiker?.name,...hikes.map(t=>b.hikes[t[0]].S.name)], name=(names.find(n=>typeof n==='string'&&n.trim())||'My hiker').replace(/[<>"]/g,'').trim().slice(0,24);
    const look=b.hiker?.look||hikes.map(t=>b.hikes[t[0]].S.look).find(Boolean);
    UI.sheet(name+' is in this file',x=>{ for(const t of hikes){ const h=b.hikes[t[0]], back=h.S.visit?.back; let s=h.S; try{ if(back) s={...s,...JSON.parse(back)}; }catch(e){} Town.say(x,`${t[1]}: mile ${(s.s/1609.344).toFixed(1)}, ${((s.hiked||0)/1609.344).toFixed(1)} miles walked.`); } if(!hikes.length) Town.say(x,'The hiker, without a hike.');
      Town.say(x,'They join your other hikers at the fire. Nobody who is there now is changed.'); const y=done(x,'Bring '+name+' in'); y.classList.add('pri'); y.onclick=()=>{ y.disabled=true; try{ const id=make(b,name,own||Keep.clean(B.fromTrail(look,name))||{},hikes); document.querySelector('#sheet').close(); setTimeout(()=>{ B.lineupShow(id); UI.toast(name+' is at the fire'); },150); }catch(e){ document.querySelector('#sheet').close(); UI.toast(e.message,6000); } }; done(x,'Not now'); }); }
  /* all of it or nothing */
  function make(b,name,look,hikes){ const A=UI.store(); if(A.length>=24) throw Error('24 characters is the most. Delete one first'); const id=Lives.id(), life={}, key='btl.life.'+id, far=hikes.slice().sort((p,q)=>(b.hikes[q[0]].S.hiked||0)-(b.hikes[p[0]].S.hiked||0))[0];
    let lost=0; for(const t of hikes){ const h=b.hikes[t[0]], [k,p]=HK(t); life[k]=JSON.stringify({S:{...h.S,name:h.S.name||name},cfg:h.cfg}); if(h.photos&&Object.keys(h.photos).length) life[p]=JSON.stringify(h.photos); }
    if(far){ const s=b.hikes[far[0]].S; life.hike=JSON.stringify({v:1,own:{},cap:.5,food:0,kits:0,last:far[0],hike:{style:s.scratch?'scratch':s.mode==='peaceful'?'peaceful':'real'}}); }
    const put=()=>L.setItem(key,JSON.stringify(life)), n0=A.length;
    try{ if(hikes.length) try{ put(); }catch(e){ for(const t of hikes) if(life[HK(t)[1]]){ delete life[HK(t)[1]]; lost=1; } put(); }
      A.unshift({id,n:name,s:JSON.stringify({...DEF,...migrate(look),name}),t:FACE}); UI.store(A); if(UI.store().length!==n0+1||!UI.store().some(c=>c.id===id)) throw 0;
    }catch(e){ L.removeItem(key); const Z=UI.store(); if(Z.some(c=>c.id===id)) UI.store(Z.filter(c=>c.id!==id)); throw Error('This device has no room for another hiker. Delete an old one or a few journal photos first'); }
    /* the leaderboard only listens to the browser a hiker came from. On a device that never walked this trail it goes on under the same name */
    for(const t of hikes){ const h=b.hikes[t[0]]; if(h.id&&!L.getItem(t[0]+'-hike-v1')){ L.setItem(t[0]+'-visitor',h.id); L.setItem(t[0]+'-board-hide',h.hide?'1':'0'); } }
    if(lost) setTimeout(()=>UI.toast('The journal photos did not fit on this device',5000),2500); return id; }
  /* a way in that can be seen: with the characters (three dots at the fire), and for somebody new on this device */
  const choose=()=>Keep.pick(t=>{ const c=Keep.read(t); if(!c) return UI.sheet('That is not a hiker file',x=>{ Town.say(x,'Choose the file you saved with Back up in the game. Its name starts with hiker-backup.'); done(x,'OK'); }); if(c.backup) return Keep.ask(c.backup); Keep.got(c); });
  { const s0=UI.saves; UI.saves=function(){ const r=s0.apply(this,arguments), g=document.querySelector('#sheetBody .slots')||document.querySelector('#sheet .slots'), k=document.createElement('button'); k.type='button'; k.className='wide'; k.textContent='Open a hiker file'; k.onclick=choose; g?.after(k); return r; }; }
  if(B.live_&&!B.cover?.on){ let n=0; const w=setInterval(()=>{ const f=document.querySelector('#sheet .namer'); if(!f&&n++<400) return; clearInterval(w); if(!f) return; const a=document.createElement('button'); a.type='button'; a.className='lnk'; a.textContent='I have a hiker file'; a.onclick=choose; f.parentElement.append(a); },250); }
  /* a file loaded from the menu on the trail: its looks go to whoever walks there now (backup.js left them here) */
  B.dressed=async()=>{ let w=null; try{ w=JSON.parse(L.getItem('mfh-wear')||'null'); }catch(e){} if(!w) return; L.removeItem('mfh-wear'); if(!Lives.who) return; const o=w.born?Keep.clean(w.born.s):Keep.clean(B.fromTrail(w.look,w.name)); if(!o) return; const n=S.name; UI.load(o); const t0=performance.now(); do await new Promise(r=>setTimeout(r,80)); while((UI.busy||Object.keys(UI.flags).length)&&performance.now()-t0<40000); S.name=n; UI.persist(); await Lives.update(); };
})();
