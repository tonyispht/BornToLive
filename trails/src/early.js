// Runs before the game: remembers what the creator listens to, so it can be quiet while the player is on a trail. In the preview nothing is counted as a visit.
(()=>{ const L=[], T=[], add=EventTarget.prototype.addEventListener, si=window.setInterval; let on=true;
  EventTarget.prototype.addEventListener=function(t,f,o){ if(on&&(this===window||this===document||this===undefined||this?.id==='view')) L.push([this||window,t,f,o]); return add.call(this||window,t,f,o); };
  window.setInterval=function(...a){ const i=si.apply(window,a); if(on) T.push(i); return i; };
  window.__still=()=>{ on=false; for(const [e,t,f,o] of L) e.removeEventListener(t,f,o); for(const i of T) clearInterval(i); const c=document.getElementById('view'); for(const k of ['onpointerdown','onpointermove','onpointerup','onpointercancel','onwheel','onclick','oncontextmenu','ontouchstart']) c[k]=null; for(const k of ['onkeydown','onkeyup','onresize','onpointermove','onpointerup','onblur','onhashchange']) { window[k]=null; document[k]=null; } EventTarget.prototype.addEventListener=add; window.setInterval=si; };
})();
