// The device took the graphics memory away (mostly tablets and phones). Nothing can be drawn after that: the game went on with a dead picture and hundreds of errors (AT-49).
// So it stops, keeps the hike, says so, and starts again on a tap. If it happened while somebody was looking, the next start draws one level lower (build.mjs reads trails-gfx-lost).
(()=>{ const B=window.__btl; if(!B||window.__pane) return; let seen=performance.now(), done=false; const look=()=>{ seen=performance.now(); };
  // since when the game has been on the screen. The start of a hike takes away what listens on window and document (early.js), so this asks again every second; the other one listens on <html>
  (function beat(){ document.addEventListener('visibilitychange',look); setTimeout(beat,1000); })();
  document.documentElement.addEventListener('webglcontextlost',e=>{ if(done||e.target?.id!=='view') return; done=true; const on=!!B.trail, looked=!document.hidden&&performance.now()-seen>3000;
    try{ B.trail?.save?.(); }catch(x){} if(looked&&B.on) try{ localStorage.setItem('trails-gfx-lost','1'); }catch(x){}
    window.requestAnimationFrame=()=>0;      // no more pictures: every one would only be another error
    const v=document.createElement('div'); v.id='gfxLost'; v.setAttribute('role','alertdialog'); v.style.cssText='position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:20px;background:#141416ee;color:#fff;font:400 16px/1.45 Figtree,system-ui,sans-serif;text-align:center';
    v.innerHTML='<div style="max-width:360px"><h2 style="margin:0 0 8px;font-size:22px">The picture was lost</h2><p style="margin:0 0 18px"></p><button style="min-height:48px;width:100%;border:0;border-radius:24px;background:#ff8a6c;color:#1c1c1f;font:600 17px Figtree,system-ui,sans-serif;cursor:pointer">Start again</button></div>';
    v.querySelector('p').textContent=(looked?'This device ran out of graphics memory.':'This device put the game away to save memory.')+(on?' Your hike is saved.':'')+(looked&&B.on?' The graphics may be a little lighter next time.':''); v.querySelector('button').onclick=()=>location.reload(); document.body.append(v);
  },true); })();
