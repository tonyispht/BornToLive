/* Running flat out into a tree, or flying into one, at home (owner, 2027-01-01): a knock, down on the ground for two seconds, and up again. On the trail the same thing is in bonk.mjs.
   Only the hiker's own body: birds (homebird.js) still brush past. Slower than a run nothing happens, the trunk just stands in the way. */
(()=>{
  const B=window.__btl, {World,Fly,Act,Move,UI,Sfx}=B.app;
  const say=()=>UI.toast('💫 Ouch! That was a tree',1800), thud=v=>{ Sfx.play('thud',v); navigator.vibrate?.(70); };
  B.tree={
    /* the trunk in the way of a step (dx, dz), met more or less head on */
    hit(x,z,dx,dz,pad){ const l=Math.hypot(dx,dz); if(l<1e-4) return null; const ux=dx/l,uz=dz/l,C=World.CELL,m=Math.ceil((l+2)/C),i=Math.floor(x/C),j=Math.floor(z/C);
      for(let b=-m;b<=m;b++) for(let a=-m;a<=m;a++) for(const [tx,tz,r,tree] of World.cell(i+a,j+b).col){ if(!tree||r<.05) continue; const ex=tx-x,ez=tz-z,f=ex*ux+ez*uz,R=r+pad; if(f<=0||f>l+R+.06) continue; const s=Math.abs(ex*uz-ez*ux); if(s<R*.75) return [tx,tz,r]; } return null; },
    knock(F){ F.bonk=1; F.state='out'; F.t=0; F.go=F.bst=0; F.up=F.dn=0; F.roll=Math.random()<.5?-1:1; F.v.x*=-.16; F.v.z*=-.16; F.v.y=Math.min(0,F.v.y*.3); F.keys_(); thud(.9); say(); },
    lie(run){ const a=Move.face,W=World; if(run) say(); thud(run?.7:.9); Act.run([(dt,q)=>{ if(q.t===0) Act.set('ko','ko',0,14); if(run&&q.t<.25){ W.pos.x-=Math.sin(a)*dt*1.4; W.pos.z-=Math.cos(a)*dt*1.4; } return q.t>2; },Act.go('pr',.7,4)]); }
  };
})();
