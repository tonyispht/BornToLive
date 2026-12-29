/* ============================================================
   TRAILS: the long trails, inside Born To Live. This part runs in the game's own page: it offers the trailhead, tidies the creator away,
   lends its renderer and the character to the trail engine, and brings the player home again.
   ============================================================ */
(()=>{
  const A=window.__app, {UI,Stage,S,Char,World,Pack,Poses}=A, T=LIB.THREE, q=s=>document.querySelector(s), mk=(t,c,h)=>{ const e=document.createElement(t); if(c) e.className=c; if(h!=null) e.innerHTML=h; return e; };
  const B=window.__btl={ app:A, base:window.__trailBase||'../', wear:null, env:null, envK:.5, on:'',
    get renderer(){ return Stage.r; },
    get name(){ return UI.borrowed(S.name)?'':S.name.trim().slice(0,24); },
    get code(){ return JSON.parse(JSON.stringify(S)); },
    home(){ dispatchEvent(new Event('pagehide')); location.replace(location.pathname+location.search); } };
  const TRAILS=[['at','Appalachian Trail','Georgia to Maine, 2,197.9 miles',1],['pct','Pacific Crest Trail','Mexico to Canada',0],['cdt','Continental Divide Trail','Along the spine of the Rockies',0],['ft','Florida Trail','Swamps, prairie and white sand',0]];
  function sheet(){ if(World.on||World.busy) return; UI.sheet('The long trails',b=>{ b.append(mk('p','','Walk a real trail as '+(B.name||'your character')+'. On foot only.')); for(const [id,n,d,on] of TRAILS){ const x=mk('button','trl'+(on?'':' off')); x.type='button'; x.disabled=!on; x.append(mk('b','',n),mk('span','',d),mk('em','',on?'Hike':'Later')); x.onclick=()=>{ q('#sheet').close(); go(id,n); }; b.append(x); } b.append(mk('p','fine','Preview. Hikes here are kept apart from your hikes in the trail games.')); }); }
  async function go(id,name){
    if(B.on) return; B.on=id; const v=mk('div','','<h2></h2><p>Packing up</p><i><u></u></i>'); v.id='trlLoad'; v.querySelector('h2').textContent=name; document.documentElement.append(v); const say=(t,p)=>{ v.querySelector('p').textContent=t; v.querySelector('u').style.width=p*100+'%'; }; B.say=say; B.done=()=>{ v.classList.add('out'); setTimeout(()=>v.remove(),900); };
    try{
      await new Promise(r=>setTimeout(r,450));
      if(Poses.now){ Poses.leave(); } say('Fetching the trail map',.15);
      const [html]=await Promise.all([fetch(B.dir+id+'.html?'+window.__trailV).then(r=>{ if(!r.ok) throw Error('The trail could not be downloaded'); return r.text(); }), new Promise((ok,no)=>{ const l=document.createElement('link'); l.rel='preload'; l.as='script'; l.href=B.dir+id+'.js?'+window.__trailV; l.onload=ok; l.onerror=()=>no(Error('The trail could not be downloaded')); document.head.append(l); })]);
      // light from an open sky for skin, hair and cloth
      say('Letting in the daylight',.4); try{ await Stage.setEnv('Forest',0,0,1); B.env=Stage.envRT.texture; }catch(e){ B.env=Stage.scene.environment; }
      say('Folding up the studio',.5); window.__pause=true; window.__still?.();
      // the studio's own pictures and shadows give their memory back
      for(const t of [Stage.ms,...Stage.bl,...Stage.acc]) t.setSize(4,4); Stage.gtao.setSize(4,4); for(const l of [Stage.key,Stage.rim]){ l.shadow.map?.dispose(); l.shadow.map=null; }
      const r=Stage.r, c=r.domElement; r.setRenderTarget(null); r.toneMapping=T.NoToneMapping; r.clear(); c.removeAttribute('style'); c.className='';
      const keep=new Set([c]); for(const e of [...document.body.children]) if(!keep.has(e)) e.remove(); for(const e of [...document.querySelectorAll('style')]) if(e.id!=='trlCss') e.disabled=true, e.media='not all';
      document.body.className=''; document.body.removeAttribute('style'); const doc=new DOMParser().parseFromString(html,'text/html'); for(const s of doc.querySelectorAll('style')) document.head.append(document.importNode(s,true)); for(const e of [...doc.body.childNodes]) if(e.id!=='view') document.body.append(document.importNode(e,true)); document.title=name+' · Born To Live';
      // the way home, on the first screen and in the menu
      const back=()=>{ const x=mk('button','btlHome','\u2190 Born To Live'); x.type='button'; x.onclick=()=>B.home(); return x; }; q('#title')?.prepend(back()); q('#menu .mTop')?.prepend(back());
      say('Reading the trail',.6); await new Promise((ok,no)=>{ const s=document.createElement('script'); s.src=B.dir+id+'.js?'+window.__trailV; s.onload=ok; s.onerror=()=>no(Error('The trail could not start')); document.body.append(s); });
    }catch(e){ console.error(e); say((e.message||'Something went wrong')+'. Going back',1); setTimeout(()=>B.home(),2600); }
  }
  B.go=go; B.dir=window.__trailDir||'preview/';
  const css=mk('style'); css.id='trlCss'; css.textContent=`#trlLoad{position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;background:linear-gradient(#16231b,#0c140f);color:#f6f3ee;font:15px/1.4 Figtree,system-ui,sans-serif;text-align:center;padding:24px;animation:trlIn .4s;transition:opacity .8s}#trlLoad.out{opacity:0;pointer-events:none}@keyframes trlIn{from{opacity:0}}#trlLoad h2{font:400 30px/1.15 Marcellus,Georgia,serif;margin:0}#trlLoad p{margin:0;color:#c9cfc6}#trlLoad i{display:block;width:min(300px,70vw);height:3px;border-radius:3px;background:#ffffff22;overflow:hidden}#trlLoad u{display:block;height:100%;width:6%;background:#ff7a5c;transition:width .4s}
  #goTrail{position:fixed;box-sizing:border-box;padding:0 16px 0 18px;border-radius:26px;background:#1f2b23;border:1.5px solid #ff9a80;color:#fff;display:flex;align-items:center;gap:7px;font-size:16px;font-weight:600;white-space:nowrap;z-index:2;box-shadow:0 6px 18px #0008}#goTrail[hidden]{display:none}#goTrail:active{background:#ff7a5c;color:#2a120b}#go{padding:0 14px 0 20px!important}
  .trl{display:grid;grid-template-columns:1fr auto;gap:0 12px;align-items:center;width:100%;min-height:62px;padding:10px 14px;margin:0 0 8px;border-radius:12px;background:var(--row,#2e2e32);text-align:left}.trl b{font-weight:700}.trl span{grid-row:2;color:var(--dim,#aeaaa8);font-size:13px}.trl em{grid-row:1/3;grid-column:2;font-style:normal;font-weight:700;color:var(--acc,#ff7a5c)}.trl.off em{color:var(--dim,#aeaaa8)}`;
  document.head.append(css);
  // the way in, beside the way into the jungle
  const wait=setInterval(()=>{ const g=q('#go'); if(!g||!UI.ready) return; clearInterval(wait); B.sheet=sheet; const b=mk('button','','<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.500 19 9 7l4 7 2.500-4 6 9ZM7 10.700l2 1.600 2-1.500"/></svg><span>Trails</span>'); b.id='goTrail'; b.type='button'; b.setAttribute('aria-label','Hike the long trails'); b.onclick=sheet; g.after(b);
    // two ways out, side by side and equally big: into the jungle, or onto a trail. Together they fit between the side panels on every phone
    b.innerHTML='<span>Trails</span>'+b.querySelector('svg').outerHTML; UI.goText=()=>{ const s=q('#go span'); if(s&&s.textContent!=='Live') s.textContent='Live'; }; UI.goText(); g.setAttribute('aria-label','Live your life in the jungle');
    const fit=()=>{ /* phones with large text: the side panel never hangs over the panel below or off the screen */ const s=q('#side'),v=q('#panel'); if(!s||!s.offsetHeight) return; const t=s.offsetTop,pr=v.getBoundingClientRect(),low=document.body.classList.contains('wide')||pr.top<t+60?innerHeight-6:pr.top-6,k=Math.max(.6,Math.min(1,(low-t)/s.offsetHeight)); s.style.transformOrigin='100% 0'; s.style.transform=k<.995?`scale(${k.toFixed(3)})`:''; };
    const put=()=>{ if(!b.isConnected) return; fit(); const c=getComputedStyle(g), on=c.display!=='none'&&c.visibility!=='hidden'&&!World.on; b.hidden=!on; if(!on) return; /* and the two buttons shrink before they would touch the panels beside them */ const L=q('#views')?.getBoundingClientRect(),R=q('#side')?.getBoundingClientRect(),y=g.getBoundingClientRect().top,l=L?.width&&L.bottom>y?L.right:0,r0=R?.width&&R.bottom>y?R.left:R?.left>innerWidth/2&&document.body.classList.contains('wide')?R.left:innerWidth; for(const e of [g,b]) e.style.fontSize=e.style.gap=''; for(let f=16;f>=12&&g.offsetWidth+b.offsetWidth+8>r0-l-4;f--) for(const e of [g,b]){ e.style.fontSize=f+'px'; e.style.gap='3px'; }
      const w=b.offsetWidth+8; g.style.marginLeft=-w/2+'px'; const r=g.getBoundingClientRect(); b.style.left=r.right+8+'px'; b.style.top=r.top+'px'; b.style.height=r.height+'px'; }; addEventListener('resize',put); setInterval(put,250); put(); B.ready=1; },200);
})();
