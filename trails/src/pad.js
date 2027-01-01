/* A game controller (Steam Deck, owner 2027-01-01), on the trail and at home. Direction pad and left stick walk, the right stick looks around. A light push walks, a full push runs, and
   holding R2 or pressing the stick in sprints. A is the auto walk on the trail, B closes what is open. At home the game reads the left stick by itself.
   Walking goes through the same keys as a keyboard, so flying, perching and everything else answers too. Until a controller is there it only looks for one every two seconds. */
(()=>{
  const B=window.__btl, down=new Set(), key=(c,on)=>{ if(on===down.has(c)) return; on?down.add(c):down.delete(c); (document.activeElement&&/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)?window:document.body).dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{code:c,key:c==='Escape'?'Escape':c==='Space'?' ':/^(Arrow|Shift)/.test(c)?c.replace('ShiftLeft','Shift'):c.replace('Key','').toLowerCase(),bubbles:true,cancelable:true})); };
  const dz=v=>{ const m=Math.abs(v||0); return m<.16?0:Math.sign(v)*((m-.16)/.84)**1.5; }; let on=false,last=0;
  function read(now){ let g=null; try{ for(const q of navigator.getGamepads?.()||[]) if(q?.connected){ g=q; if(q.buttons.some(b=>b.pressed)||q.axes.some(a=>Math.abs(a)>.2)) break; } }catch(e){} if(!g){ on=false; for(const c of [...down]) key(c,false); return; } requestAnimationFrame(read);
    const dt=Math.min(.05,Math.max(0,(now-last)/1000)), p=i=>!!g.buttons[i]?.pressed, trail=!!B.trail, home=!!B.app.World.on; last=now; if(!trail&&!home||document.hidden){ for(const c of [...down]) key(c,false); return; }
    /* the direction pad is arrow keys; the left stick is the thumb stick itself on foot, and keys in the air */
    key('ArrowRight',p(15)); key('ArrowLeft',p(14)); key('ArrowDown',p(13)); key('ArrowUp',p(12)); const fast=p(10)||(g.buttons[7]?.value||0)>.4;
    if(trail){ let x=g.axes[0]||0,y=g.axes[1]||0; const far=Math.hypot(x,y), m=far<.16?0:Math.min(1,(far-.1)/.85); const foot=!!B.foot?.push(m?x/far*(fast?1:m):0,m?y/far*(fast?1:m):0,fast&&m>0); const air=!foot&&m>.3; key('KeyD',air&&x>.38); key('KeyA',air&&x<-.38); key('KeyS',air&&y>.38); key('KeyW',air&&y<-.38); }
    key('ShiftLeft',fast); key('Escape',p(1)); if(trail){ key('Space',p(0)); key('KeyG',p(2)); } /* X: yes to sunglasses */
    const lx=dz(g.axes[2]),ly=dz(g.axes[3]); if(lx||ly){ if(trail) B.foot?.look(lx*dt*2.6,ly*dt*1.7); else { const C=B.app.Cam; B.app.World.drag=performance.now(); C.t.th+=lx*dt*2.6; C.t.ph=Math.max(-.32,Math.min(1.1,C.t.ph+ly*dt*1.7)); } } }
  const start=()=>{ if(!on){ on=true; last=performance.now(); requestAnimationFrame(read); } }; /* not an event: what listens here stops listening when a trail starts (early.js) */ const look=()=>{ try{ if(!on&&!document.hidden&&[...(navigator.getGamepads?.()||[])].some(Boolean)) start(); }catch(e){} setTimeout(look,2000); }; look();
})();
