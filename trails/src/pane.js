// One of the owner's four views (AppalachianTrail/four/): the same game in a small frame, following one hiker unseen. Runs before everything else, and only inside that page.
// Nothing it does is kept: what is written goes into a list of its own, what would be sent to a server is not (only the line to the shared trail stays).
(()=>{ let F=null; const m=/[?&]pane=(\d)/.exec(location.search); try{ F=m&&parent!==window&&parent.__four; }catch(e){} if(!F) return; const n=+m[1], real=window.localStorage, over=new Map(Object.entries(F.seed(n))), P=Storage.prototype, G=P.getItem, W=P.setItem, R=P.removeItem;
  P.getItem=function(k){ k=String(k); return this===real&&over.has(k)?over.get(k):G.call(this,k); }; P.setItem=function(k,v){ if(this===real) over.set(String(k),String(v)); else W.call(this,k,v); }; P.removeItem=function(k){ if(this===real) over.set(String(k),null); else R.call(this,k); };
  const db=IDBFactory.prototype.open; IDBFactory.prototype.open=function(d,...a){ return db.call(this,'pane~'+d,...a); };
  const get=window.fetch; window.fetch=(u,o)=>/workers\.dev/.test(String(u?.url||u))||(o?.method&&!/^(get|head)$/i.test(o.method))?Promise.resolve(new Response('{}',{status:503})):get.call(window,u,o); navigator.sendBeacon=()=>true;
  Element.prototype.requestFullscreen=()=>Promise.resolve(); for(const k of ['AudioContext','webkitAudioContext']){ const A=window[k]; if(A) window[k]=class extends A{ constructor(...a){ super(...a); this.suspend?.().catch?.(()=>{}); } resume(){ return Promise.resolve(); } }; }
  Object.defineProperty(window,'devicePixelRatio',{get:()=>F.sharp});
  /* small views get small pictures: three.js shrinks whatever is larger than the graphics chip says it can take. */
  const gp=WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter=function(k){ return k===3379?F.tex:gp.call(this,k); };
  addEventListener('webglcontextlost',()=>setTimeout(()=>F.fell(n),0),true);      // out of graphics memory: the page around it goes on with fewer
  /* a few pictures a second are enough, and none at all while it is covered */
  const raf=window.requestAnimationFrame.bind(window); let Q=new Map(), id=0, last=0, on=false; const pane=window.__pane={ n, fps:60, hold:false, api:null, lost:0 };
  const beat=t=>{ if(Q.size===0){ on=false; return; } raf(beat); if(pane.hold||t-last<1000/pane.fps-3) return; last=t; const L=Q; Q=new Map(); for(const f of L.values()) try{ f(t); }catch(e){ console.error(e); } }; window.requestAnimationFrame=f=>{ Q.set(++id,f); if(!on){ on=true; raf(beat); } return id; }; window.cancelAnimationFrame=i=>{ Q.delete(i); };
  const st=document.createElement('style'); st.textContent='body *,#trlLoad{visibility:hidden!important}body canvas#view{visibility:visible!important;pointer-events:none}'; 
  /* straight to the hiker: no campfire first (lineup.js). Timers of the chained kind, because the start of a hike stops the others */
  const wait=(ok,f)=>{ let v=0; try{ v=ok(); }catch(e){} v?f():setTimeout(wait,300,ok,f); };
  wait(()=>window.__btl?.ready&&window.__btl.go&&window.__app?.UI.ready&&!document.getElementById('load'),()=>{ document.documentElement.append(st); const B=window.__btl, T=B.TRAILS.find(t=>t[0]===B.page); B.cover?.off?.(); B.go(T[0],T[1],'continue');
    wait(()=>pane.api&&window.__booted&&B.trail&&!document.getElementById('trlLoad'),()=>setTimeout(()=>{ document.documentElement.append(st); st.disabled=false; st.media='all'; pane.fps=F.fps; F.ready(n); },1500)); });
})();
