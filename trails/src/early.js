// Runs before the game: remembers what the creator listens to, so it can be quiet while the player is on a trail. In the preview nothing is counted as a visit.
(()=>{ const L=[], T=[], add=EventTarget.prototype.addEventListener, si=window.setInterval; let on=true;
  EventTarget.prototype.addEventListener=function(t,f,o){ if(on&&(this===window||this===document||this===undefined||this?.id==='view')) L.push([this||window,t,f,o]); return add.call(this||window,t,f,o); };
  window.setInterval=function(...a){ const i=si.apply(window,a); if(on) T.push(i); return i; };
  window.__still=()=>{ on=false; for(const [e,t,f,o] of L) e.removeEventListener(t,f,o); for(const i of T) clearInterval(i); const c=document.getElementById('view'); for(const k of ['onpointerdown','onpointermove','onpointerup','onpointercancel','onwheel','onclick','oncontextmenu','ontouchstart']) c[k]=null; for(const k of ['onkeydown','onkeyup','onresize','onpointermove','onpointerup','onblur','onhashchange']) { window[k]=null; document[k]=null; } EventTarget.prototype.addEventListener=add; window.setInterval=si; };
})();

// The preview keeps its own books. What was saved in the live game can be read, but everything written here goes to a copy: a life lived on the preview never changes the life in the real game.
(()=>{ const P=Storage.prototype, G=P.getItem, W=P.setItem, R=P.removeItem, K=P.key, PV='pv~', NO='\u0000gone', own=k=>/^(btl|atelier)\./.test(k), L=window.localStorage;
  P.getItem=function(k){ k=String(k); if(this!==L||!own(k)) return G.call(this,k); const v=G.call(this,PV+k); return v===null?G.call(this,k):v===NO?null:v; };
  P.setItem=function(k,v){ k=String(k); return W.call(this,this===L&&own(k)?PV+k:k,v); };
  P.removeItem=function(k){ k=String(k); if(this!==L||!own(k)) return R.call(this,k); return G.call(this,k)===null?R.call(this,PV+k):W.call(this,PV+k,NO); };
  P.key=function(i){ const k=K.call(this,i); if(this!==L||k===null) return k; if(k.startsWith(PV)) return G.call(this,k)===NO?'~':k.slice(PV.length); return own(k)&&G.call(this,PV+k)!==null?'~':k; };
  const o=IDBFactory.prototype.open; IDBFactory.prototype.open=function(n,...a){ return o.call(this,/^btl\./.test(n)?PV+n:n,...a); };
})();
