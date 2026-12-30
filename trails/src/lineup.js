/* ============================================================
   THE LINEUP: the game opens with everybody you have made standing in a row on the trail, the last one played in front and ready to
   go on where they left off. Up to four fit the screen, more scroll sideways. Replaces the small Characters sheet on the bookmark
   (that sheet is still behind the three dots). Owner's words, 2026-12-29.
   Pictures: every hiker is photographed once, full length and cut out, by the studio itself (stand). All at the same scale, so a tall
   friend is tall. Kept in btl.stand.<id> with a mark of how they looked; somebody who changed is photographed again.
   ============================================================ */
(()=>{
  const B=window.__btl, {UI,Stage,S,Char,World,Cam,Lives,Idle,Glide,Poses,Tour,Hints}=B.app, T=LIB.THREE, q=s=>document.querySelector(s), nap=n=>new Promise(r=>setTimeout(r,n)), mk=(t,c,x)=>{ const e=document.createElement(t); if(c) e.className=c; if(x!=null) e.textContent=x; return e; };
  const DR='btl.draft', draft=v=>{ try{ if(v===undefined) return !!localStorage.getItem(DR); v?localStorage.setItem(DR,'1'):localStorage.removeItem(DR); }catch(e){} return false; };
  const mark=s=>{ let h=5381; for(let i=0;i<s.length;i++) h=(h*33^s.charCodeAt(i))|0; return h.toString(36); };
  const kept=c=>{ try{ const v=JSON.parse(localStorage.getItem('btl.stand.'+c.id)||'null'); return v?.m===mark(c.s)?v:null; }catch(e){ return null; } };
  const settled=async(ms=30000)=>{ const t=performance.now(); do await nap(60); while((UI.busy||Object.keys(UI.flags).length)&&performance.now()-t<ms); };
  const TALL=2.14, H=640, W=520;

  /* full length, cut out: once in front of black and once in front of white, and what differs is see-through. That keeps every hair */
  async function stand(){
    Glide.stop(); if(Poses.now) Poses.leave(); await settled();
    const o=[Stage.w,Stage.h,Stage.full,Stage.ox,Stage.oy,Stage.scale], c=Stage.cam, asp=c.aspect, cam0={th:Cam.th,ph:Cam.ph,d:Cam.d,x:Cam.x,y:Cam.y,z:Cam.z}, s=Stage.scene, bg=s.background, vis=[Stage.cyc.visible,Stage.disc.visible], fog=s.fog.density, U=Stage.outU, u0=['vig','grain','sharp'].map(k=>U[k].value), bl=Stage.bloom.enabled, cv=Stage.r.domElement, sh=UI.shooting;
    const pic=mk('canvas'), X=pic.getContext('2d',{willReadFrequently:true}); pic.width=W; pic.height=H; const D=[];
    try{ UI.shooting=true; Idle.blink.v=0; Idle.write(Idle.act*S.idleAmt); Stage.ox=Stage.oy=0; Stage.size(W,H,1); c.aspect=W/H; Object.assign(Cam,{th:.30,ph:.015,x:0,y:TALL/2-.06,z:0,d:TALL/(2*Math.tan(S.fov*Math.PI/360))}); Cam.apply(); c.updateProjectionMatrix(); Stage.cyc.visible=Stage.disc.visible=false; s.fog.density=0; U.vig.value=U.grain.value=0; U.sharp.value=.15; Stage.bloom.enabled=false;
      for(const k of [0,1]){ s.background=new T.Color(k,k,k); Stage.touch(); Stage.still=0; for(let i=0;i<10;i++){ Stage.frame(); if(i%4===3) await nap(0); } Stage.frame(); X.drawImage(cv,0,0,W,H); D.push(X.getImageData(0,0,W,H)); }
    } finally { s.background=bg; [Stage.cyc.visible,Stage.disc.visible]=vis; s.fog.density=fog; ['vig','grain','sharp'].forEach((k,i)=>U[k].value=u0[i]); Stage.bloom.enabled=bl; Object.assign(Cam,cam0); [Stage.ox,Stage.oy]=[o[3],o[4]]; UI.shooting=false; Stage.size(o[0],o[1],o[2],o[5]); c.aspect=asp; Cam.apply(); c.updateProjectionMatrix(); Stage.touch(); UI.shooting=sh; }
    const a=D[0].data, b=D[1].data, z=[0,1,2].map(i=>Math.max(1,b[i]-a[i])); let L=W,R=0;
    for(let i=0;i<a.length;i+=4){ let t=0; for(let k=0;k<3;k++) t+=(b[i+k]-a[i+k])/z[k]; let v=1-t/3; v=v<.03?0:v>.97?1:v; if(v) for(let k=0;k<3;k++) a[i+k]=Math.min(255,a[i+k]/v); a[i+3]=v*255; if(v>.2){ const x=i/4%W; if(x<L) L=x; if(x>R) R=x; } }
    if(R<=L) return null; X.putImageData(D[0],0,0); const half=Math.min(W/2,Math.max(W/2-L,R-W/2)+6), out=mk('canvas'); out.width=Math.round(half*2); out.height=H; out.getContext('2d').drawImage(pic,Math.round(half-W/2),0); return {u:out.toDataURL('image/webp',.82),w:out.width/H};
  }

  /* ---------- one after the other, behind the lineup: whoever has no picture yet puts on their clothes and is photographed ---------- */
  let stop=0, work=null, shown=null, sel='', box=null;                                                                    // shown: who the studio is holding while pictures are taken
  const pers=UI.persist; UI.persist=function(){ if(work) return; return pers.apply(this,arguments); };
  const dressed=c=>{ const o=JSON.parse(c.s); o.mhPose=null; o.idle=1; o.name=c.n; UI.load(o); return settled(); };
  function photograph(){ if(work) return work; stop=0; const mine=JSON.stringify(S);
    return work=(async()=>{ const L=Lives.tidy(), me=Lives.me(L); let moved=0; if(draft()&&!me){ const p=await stand().catch(()=>null); if(p) put('draft',p); } for(const c of [...L].sort((a,b)=>(b===me)-(a===me))){ if(stop) break; if(kept(c)) continue; try{ if(c!==me||moved||c.s!==mine){ moved=1; await dressed(c); } if(stop) break; const p=await stand(); if(!p) continue; try{ localStorage.setItem('btl.stand.'+c.id,JSON.stringify({m:mark(c.s),...p})); }catch(e){ /* no room left: shown now, taken again next time */ } put(c.id,p); await nap(250); }catch(e){ console.warn('no picture of '+c.n,e); } }
      if(moved){ UI.load(JSON.parse(mine)); await settled(); } })().finally(()=>{ work=null; }); }
  const quiet=async()=>{ stop=1; if(work) await work; };

  /* ---------- the screen ---------- */
  const tale=c=>{ const h=B.hikeOf(c), l=Lives.line(c); return [h?`${h.name}, mile ${h.mi.toFixed(1)}`+(h.home?', waiting while you are home':''):'Ready for a first hike', (h?B.MODE[h.style]:'')+(/^(A life not|Out in)/.test(l)?'':(h?' \u00b7 ':'')+l)]; };
  const put=(id,p)=>{ const i=box?.querySelector(`[data-id="${id}"] img`); if(i){ i.src=p.u; i.className='st'; } };
  function choose(id,near){ sel=id; const L=UI.store(), c=L.find(c=>c.id===id), dr=id==='draft'; if(!box) return; for(const b of box.querySelectorAll('.lnH')) b.setAttribute('aria-pressed',b.dataset.id===id); const [a,b]=dr?['Not finished yet','']:tale(c), h=!dr&&B.hikeOf(c);
    q('#lnN').textContent=dr?'Your new hiker':c.n; q('#lnA').textContent=a; q('#lnB').textContent=b; q('#lnGo').textContent=dr?'Carry on creating':h?'Continue hiking':'Start hiking'; q('#lnHome').hidden=dr; q('#lnEdit').hidden=dr; if(near) box.querySelector(`[data-id="${id}"]`)?.scrollIntoView({inline:'center',block:'nearest',behavior:near===2?'auto':'smooth'}); }
  function fill(){ const L=Lives.tidy(), me=Lives.me(L), row=q('#lnRow'); row.textContent=''; const all=[...L].sort((a,b)=>(b===me)-(a===me)); if(draft()) all.unshift({id:'draft',n:'New'}); row.classList.toggle('many',all.length>4); row.style.setProperty('--n',Math.min(4,Math.max(2,all.length)));
    for(const c of all){ const b=mk('button','lnH'); b.type='button'; b.dataset.id=c.id; b.setAttribute('aria-label',c.n); const p=c.s&&kept(c), i=mk('img',p?'st':c.t?'old':'no'); i.alt=''; i.draggable=false; if(p) i.src=p.u; else if(c.t) i.src=c.t; b.append(i,mk('span','',c.n)); b.onclick=()=>choose(c.id,1); row.append(b); }
    choose(all.find(c=>c.id===sel)?sel:(draft()&&!me?'draft':(me||all[0]).id),2); }
  function hide(){ if(!box) return; const b=box; box=null; window.__pause=false; document.documentElement.classList.remove('lined'); Stage.dirty=true; b.classList.add('out'); setTimeout(()=>b.remove(),420); }
  /* the chosen one steps into the studio, exactly as they were saved */
  async function wake(){ const c=UI.store().find(c=>c.id===sel), say=q('#lnGo'), was=say.textContent; if(!c) return false; box.classList.add('busy'); say.textContent='One moment'; await quiet(); if(c.id!==Lives.who||S.name!==c.n){ await Lives.become(c); await settled(); } box.classList.remove('busy'); say.textContent=was; return Lives.who===c.id; }
  async function open(){ if(box||World.on||World.busy) return; const L=UI.store(); if(!L.length&&!draft()) return; sel=''; const e=box=mk('div'); e.id='lineup'; e.innerHTML='<header><b>Miles From Home</b><button type="button" id="lnMore" aria-label="Manage characters"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></header><div id="lnRow"></div><footer><h2 id="lnN"></h2><p id="lnA"></p><p id="lnB"></p><button type="button" id="lnGo"></button><nav><button type="button" id="lnHome">Home</button><button type="button" id="lnEdit">Edit</button><button type="button" id="lnNew">New hiker</button></nav></footer>'; e.style.setProperty('--pic',`url(${new URL(B.dir+'lineup.webp',document.baseURI)})`); document.body.append(e); document.documentElement.classList.add('lined'); window.__pause=true; fill();
    q('#lnGo').onclick=async()=>{ if(sel==='draft'){ await quiet(); hide(); return; } const c=UI.store().find(c=>c.id===sel), h=B.hikeOf(c); if(!await wake()) return; h?B.resume():B.sheet(); };
    q('#lnHome').onclick=async()=>{ if(await wake()){ hide(); B.live(); } }; q('#lnEdit').onclick=async()=>{ if(await wake()) hide(); };
    q('#lnNew').onclick=async()=>{ if(UI.store().length>=24){ UI.toast('24 hikers is the most. Delete one first'); return; } await quiet(); if(!draft()&&Lives.who){ Lives.note(); Lives.stash(); Lives.who=''; Lives.take(null); } draft(1); S.name=''; q('#name').value=''; q('#bDice').click(); UI.persist(); hide(); };
    q('#lnMore').onclick=async()=>{ await quiet(); if(!box) return; UI.saves(); const d=q('#sheet'); d.addEventListener('close',()=>{ if(!box||World.busy) return; if(!UI.store().length&&!draft()){ hide(); return; } sel=Lives.who; fill(); photograph(); },{once:true}); };
    photograph(); }

  /* ---------- nobody has to think of saving: whoever sets out is kept, and stands here next time ---------- */
  B.keep=async()=>{ draft(0); if(Lives.me()){ Lives.note(); return; } await Lives.add(false); };
  B.lineup=open; B.lineupOff=hide;
  { const t=Tour.auto; Tour.auto=function(){ if(!box) return t.apply(this,arguments); }; }
  const css=mk('style'); css.textContent=`#lineup{position:fixed;inset:0;z-index:40;display:flex;flex-direction:column;color:#fff;font-family:Figtree,system-ui,sans-serif;background:linear-gradient(180deg,#0b0f0a99 0,#0b0f0a00 24%,#0b0f0a00 52%,#0c0c0ef2 82%),var(--pic) 50% 62%/cover no-repeat #11160f;transition:opacity .4s;user-select:none;-webkit-user-select:none}#lineup.out{opacity:0;pointer-events:none}.lined #toast{z-index:60!important}
  #lineup header{display:flex;align-items:center;justify-content:space-between;padding:calc(10px + env(safe-area-inset-top)) max(16px,env(safe-area-inset-right)) 0 max(18px,env(safe-area-inset-left));font-size:19px;text-shadow:0 1px 8px #000a}#lnMore{width:46px;height:46px;border:0;border-radius:23px;background:#1c1c1fb0;color:#fff;display:grid;place-items:center}
  #lnRow{flex:1;min-height:0;display:flex;align-items:flex-end;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;padding:0 6vw;scroll-padding:0 6vw;overscroll-behavior-x:contain}#lnRow::-webkit-scrollbar{display:none}#lnRow::before,#lnRow::after{content:'';margin:auto}
  .lnH{position:relative;flex:0 0 min(230px,88vw/var(--n,4));height:100%;padding:0;border:0;background:none;color:#fff;overflow:visible}#lnRow.many .lnH{flex-basis:min(200px,23vw)}@media (orientation:portrait){#lnRow{--h:calc(88vw/var(--n,4)*5.3)}}
  .lnH img{position:absolute;left:50%;bottom:30px;transform:translateX(-50%);transform-origin:50% 100%;height:min(calc(100% - 34px),620px,var(--h,620px));width:auto;max-width:none;filter:brightness(.58) saturate(.8);transition:filter .25s,transform .25s;pointer-events:none}.lnH img.old{height:auto;width:84%;border-radius:16px;opacity:.9;bottom:40px}.lnH img.no{height:54%;width:86%;border-radius:80px 80px 20px 20px;border:2px dashed #fff8;bottom:40px}
  .lnH::before{content:'';position:absolute;left:50%;bottom:24px;width:88%;height:22px;transform:translateX(-50%);border-radius:50%;background:radial-gradient(closest-side,#000b,#0000)}.lnH span{position:absolute;left:-8%;right:-8%;bottom:2px;font-size:13.5px;line-height:20px;font-weight:600;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:.75;text-shadow:0 1px 5px #000}
  .lnH[aria-pressed=true]{z-index:2}.lnH[aria-pressed=true] img{filter:none}.lnH[aria-pressed=true] img.st{transform:translateX(-50%) scale(1.05)}.lnH[aria-pressed=true] span{opacity:1;color:#ffb6a2}
  #lineup footer{padding:6px max(18px,env(safe-area-inset-right)) calc(16px + env(safe-area-inset-bottom)) max(18px,env(safe-area-inset-left));text-align:center;max-width:560px;width:100%;margin:0 auto;box-sizing:border-box}#lineup h2{margin:0;font-size:28px;line-height:1.15;font-weight:700;overflow-wrap:anywhere}#lineup p{margin:3px 0 0;font-size:15px;line-height:1.3;color:#f3efec}#lnB{color:#c9c4c0!important;font-size:13.5px!important}#lineup p:empty{display:none}
  #lnGo{display:block;width:100%;min-height:54px;margin:12px 0 8px;border:0;border-radius:27px;background:linear-gradient(180deg,#ff8f73,#ff6f50);color:#2a120b;font-size:18px;font-weight:700}#lineup nav{display:flex;gap:8px}#lineup nav button{flex:1;min-height:46px;padding:0 6px;border-radius:23px;border:1px solid #ffffff2e;background:#1c1c1fc4;color:#fff;font-size:15px;font-weight:600}#lineup nav button[hidden]{display:none}#lineup.busy button{pointer-events:none}#lineup.busy #lnGo{opacity:.75}#lineup button:focus-visible{outline:2px solid #ffb6a2;outline-offset:2px}
  @media (orientation:landscape) and (max-height:620px){#lineup{display:grid;grid-template:auto 1fr/1fr min(330px,40vw);background:linear-gradient(90deg,#0b0f0a00 50%,#0c0c0ee6 78%),var(--pic) 50% 66%/cover no-repeat #11160f}#lineup header{grid-column:1/-1}#lnRow{grid-row:2;padding-bottom:6px}.lnH,#lnRow.many .lnH{flex-basis:min(170px,14vw)}#lineup footer{align-self:end;padding-top:0}#lineup h2{font-size:23px}#lnGo{min-height:48px;margin:9px 0 7px}}`; document.head.append(css);
  { const m=mk('meta'); void m; const w=setInterval(async()=>{ if(!B.ready) return; clearInterval(w); const g=q('#bSave'); g.setAttribute('aria-label','Your hikers'); g.onclick=()=>B.named(async()=>{ await B.keep(); open(); }); if(B.coming) return;
      /* somebody who already has a life or a hike but was never saved takes their place in the row */
      if(!Lives.me()&&!draft()&&!UI.borrowed(S.name)&&B.alive()) await B.keep(); open(); },150); }
})();
