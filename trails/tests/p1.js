async (m)=>{const G=__game,MI=1609.344; await G.at(m,{hour:13,weather:'clear'}); await G.landIn?.(); await G.at(m,{hour:13,weather:'clear'}); for(let i=0;i<20;i++) G.stepOnly(.05);
 const L=[...G.trail.roads.live.values()].filter(o=>o.sp), out=[];
 for(let s=(m-0.06)*MI; s<(m+0.12)*MI; s+=8){ const q=G.probe.path(s); let best=null; for(const o of L){ for(let i=0;i<o.sp.length-1;i++){const A=o.sp[i],B=o.sp[i+1],dx=B.x-A.x,dz=B.z-A.z,t=Math.max(0,Math.min(1,((q.x-A.x)*dx+(q.z-A.z)*dz)/(dx*dx+dz*dz||1))),d=Math.hypot(A.x+dx*t-q.x,A.z+dz*t-q.z); if(!best||d<best.d) best={d,y:A.y+(B.y-A.y)*t}; } }
  const p0=G.probe.path(s-3),p1=G.probe.path(s+3),l=Math.hypot(p1.x-p0.x,p1.z-p0.z)||1; out.push({mi:+(s/MI).toFixed(3), roadD:best&&+best.d.toFixed(1), pathY:+q.y.toFixed(1), roadY:best&&+best.y.toFixed(1), ground:+G.probe.ground?.(q.x,q.z)?.toFixed?.(1), shoulder:+G.trail.roads.shoulder(q,(p1.x-p0.x)/l,(p1.z-p0.z)/l).toFixed(1)}); }
 return out; }
