"use strict";
/* ============================================================
   BONFIRE: a gathering place. A clearing in the jungle with one big fire, a ring of river stones and logs to sit on all round.
   Stage 1 (this file): the place and the fire, with your own hiker in it. Seats, fire activities, music and other players come later.
   Built with the camp's own workshop (Camp.mesh, rod, sheet, done), so wood, stone and embers are the camp's materials.
   THE LIGHT: the engine has one firelight (World.U.uFire). The bonfire borrows it while it is the nearest fire: no new light is added.
   Nothing here is saved. The page keeps books of its own (bf~, see build.py).
   ============================================================ */
const Bonfire={
  R:6.2, o:null, pad:null, seat:null, logs:[], parts:[], cols:[], fl:0, WATT:3.5, REACH:2.8, went:0,
    /* on the beach (owner, 2027-01-01: "I want the bonfire on the beach"): on the deep sand behind the loungers, the same spot for everybody */
  find(){ const W=World,B=Beach,z=B.Z0+14,x=B.edge(z)+23.5,R=this.R; let y=0; for(let q=0;q<9;q++) y+=(q?W.raw(x+Math.sin(q*.785)*R*.7,z+Math.cos(q*.785)*R*.7):W.raw(x,z))/9; return {x,z,y,R,beach:1}; },
  /* the ground is levelled under the ring and the earth is trodden bare */
  dirt(o=this.o,D=o.R+6){ const W=World; if(!W.ch) return; const s=16*W.LAT; for(const k of [...W.ch.keys()]){ const [i,j]=k.split(',').map(Number); if(Math.abs((i+.5)*s-o.x)<s/2+D&&Math.abs((j+.5)*s-o.z)<s/2+D) W.ch.delete(k); } for(const k of [...W.cells.keys()]){ const [i,j]=k.split(',').map(Number); if(Math.abs((i+.5)*W.CELL-o.x)<D+4&&Math.abs((j+.5)*W.CELL-o.z)<D+4) W.cells.delete(k); } W._a=null; W._si=null; W.laid=null; },
  raise(){ if(this.o) return true; const o=this.find(); if(!o){ console.warn('bonfire: no place found'); return false; } this.o=o; this.dirt(); this.build(); return true; },
  /* ---- the fire: river stones in a ring, split logs stood up against each other and burnt black, a bed of embers */
  pyre(){ const C=Camp,g=C.mesh(),W=World,R=W.rng(19,4,33), char=(...a)=>{ const u0=g.u.length; C.rod(g,...a); for(let q=u0;q<g.u.length;q+=2){ g.u[q]*=3; g.u[q+1]*=4.5; } };
    for(let i=0;i<24;i++){ const M=W.sp['rock'+(i%3)].far.B, a=i/24*6.2832+R()*.12, k=.24+R()*.13, r=1.52+R()*.12, t=R()*6, b=g.p.length/3, c=Math.cos(t),s=Math.sin(t), sh=.50+R()*.34; for(let j=0;j<M.p.length;j+=3){ const x=M.p[j],y=M.p[j+1],z=M.p[j+2]; g.p.push(Math.cos(a)*r+(x*c+z*s)*k,.04+y*k*1.1,Math.sin(a)*r+(z*c-x*s)*k); g.n.push(M.n[j]*c+M.n[j+2]*s,M.n[j+1],M.n[j+2]*c-M.n[j]*s); g.u.push(0,0); g.c.push(sh,sh*.97,sh*.93,5); } for(const q of M.i) g.i.push(b+q); }
    C.sheet(g,(a,c)=>[Math.cos(a*6.2832)*c*1.38,.02+.13*(1-c*c)+.03*Math.sin(a*40+c*20),Math.sin(a*6.2832)*c*1.38],44,10,4,()=>[1,0,0],null,5,2);
    for(let i=0;i<15;i++){ const a=i/15*6.2832+R()*.25, l=1.12+R()*.22, h=1.45+R()*.45, r=.060+R()*.038, tw=a+2.4+R()*.5; char([[Math.cos(a)*l,.05,Math.sin(a)*l],[Math.cos(a)*l*.5,h*.52,Math.sin(a)*l*.5],[Math.cos(tw)*.12,h,Math.sin(tw)*.12]],r,r*.74,4,t=>[clamp(t*1.7-.10,0,1),0,0],9,8); }
    for(let i=0;i<7;i++){ const a=i*.9+.4, l=.78+R()*.3, y=.10+(i%3)*.11; char([[Math.cos(a)*l,y,Math.sin(a)*l],[-Math.cos(a)*l,y+.03,-Math.sin(a)*l]],.085,.070,4,t=>[.45+.55*Math.sin(t*Math.PI),0,0],9,6); }
    const o=C.done(g), U=W.U, T=THREE, at=o.userData.at, uG=o.userData.uG, base={uAt:{value:at},uG};
    const quad=(n,w,h,mid)=>{ const q=new T.InstancedBufferGeometry(); q.setAttribute('position',new T.BufferAttribute(new Float32Array(mid?[-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]:[-w/2,0,0,w/2,0,0,w/2,h,0,-w/2,h,0]),3)); q.setIndex([0,1,2,0,2,3]); q.setAttribute('sd',new T.InstancedBufferAttribute(new Float32Array(Array.from({length:n},(_,i)=>(i+.5)/n)),1)); q.instanceCount=n; return q; };
    /* flames: the camp fire's own, grown to the size of a person and more, many tongues from all over the pile */
    const FW=2.4, FH=4.0, flame=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP,uCam; varying vec2 vQ; varying float vS; void main(){ float ring=.25+.75*fract(sd*5.3); vec3 b=uAt.xyz-uP+vec3(sin(sd*19.)*.62*ring,.12+.25*(1.-ring),cos(sd*23.)*.62*ring); vec3 t=uCam-b; vec2 r=normalize(vec2(t.z,-t.x)); float k=(.42+.62*fract(sd*7.7))*(1.15-.40*ring)*clamp(uG*1.4-.4,0.,1.)*(1.+.06*sin(uT*2.3+sd*40.)); vec3 p=b+vec3(r.x,0.,r.y)*position.x*k+vec3(0.,position.y*k,0.); p+=normalize(t)*.2; vQ=vec2(position.x/${FW.toFixed(2)},position.y/${FH.toFixed(2)}); vS=sd; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader:`varying vec2 vQ; varying float vS; uniform sampler2D tN; uniform float uT,uG; void main(){ vec2 p=vQ; float y=p.y, t=uT*(.85+.25*vS)+vS*37.; float n=texture2D(tN,vec2(p.x*.22+vS*5.,y*.24-t*.19)).r*.6+texture2D(tN,vec2(p.x*.5-vS*3.,y*.5-t*.36)).g*.4; float n2=texture2D(tN,vec2(p.x*1.3+vS,y*1.1-t*.66)).r; float n3=texture2D(tN,vec2(p.x*2.9-vS*2.,y*2.4-t*1.1)).g; p.x+=(n-.5)*.60*y+(n2-.5)*.20*y; float w=.36*pow(max(1.-y,0.),.62)*smoothstep(-.05,.12,y)+.012; float b=1.-smoothstep(w*.22,w,abs(p.x)); b*=smoothstep(1.02,.26,y+(n-.42)*1.30); b*=.62+.5*n2+.22*(n3-.5)*2.*y; b=clamp(b,0.,1.2); float h=clamp(b*1.35-y*.46,0.,1.); vec3 c=mix(vec3(.70,.05,.004),vec3(1.,.31,.035),smoothstep(.0,.42,h)); c=mix(c,vec3(1.,.62,.20),smoothstep(.5,1.,h)); c+=vec3(.05,.12,.5)*smoothstep(.10,.0,y)*b*.35; gl_FragColor=vec4(c*b*b*.36,1.); }`}); flame.uniforms={...U,...base};
    const spark=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP,uCam; varying vec2 vQ; varying float vA; void main(){ float r=fract(sd*41.3), f=fract(uT*(.13+.16*r)+sd*7.), a=sd*61.; vec3 p=uAt.xyz-uP+vec3(cos(a)*(.25+f*1.1)+sin(uT*1.7+a)*.45*f+f*f*1.1,.9+f*(4.2+5.5*r),sin(a)*(.25+f*1.1)+cos(uT*1.4+a)*.45*f+f*f*.4); vec4 v=viewMatrix*vec4(p,1.); float s=(.010+.014*r)*(1.-.5*f); v.xy+=position.xy*s/.5; vQ=position.xy; vA=smoothstep(1.,.30,f)*step(.25,fract(sd*17.+floor(uT*(.13+.16*r)+sd*7.)*.618))*clamp(uG*2.-1.,0.,1.); gl_Position=projectionMatrix*v; }`,fragmentShader:`varying vec2 vQ; varying float vA; void main(){ gl_FragColor=vec4(vec3(1.,.42,.08)*vA*6.*smoothstep(.5,.1,length(vQ)),1.); }`}); spark.uniforms={...U,...base};
    const smoke=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP; varying vec2 vQ; varying float vA,vS,vF; void main(){ float f=fract(uT*.055+sd), r=.75+f*3.4; vec3 p=uAt.xyz-uP+vec3(f*f*3.2+sin(uT*.4+sd*9.)*.35*f,2.6+f*11.,f*1.1+cos(uT*.33+sd*7.)*.35*f); vec4 v=viewMatrix*vec4(p,1.); float a=sd*20.+uT*.10, c=cos(a),s=sin(a); v.xy+=position.xy*r*2.; vQ=mat2(c,-s,s,c)*position.xy; vS=sd; vF=f; vA=smoothstep(0.,.14,f)*smoothstep(1.,.35,f)*clamp(uG*2.-1.,0.,1.); gl_Position=projectionMatrix*v; }`,fragmentShader:`varying vec2 vQ; varying float vA,vS,vF; uniform sampler2D tN; uniform vec3 uAmb,uSunC; uniform float uT; void main(){ float r=length(vQ)*2., n=texture2D(tN,vQ*.16+vS*3.+uT*.01).r*.6+texture2D(tN,vQ*.4-vS).g*.4; float a=smoothstep(1.,.15,r+(n-.5)*.9)*vA*.15; vec3 lit=vec3(.50,.17,.04)*smoothstep(.45,0.,vF)*.55; gl_FragColor=vec4(uAmb*.26+uSunC*.022+lit,a); }`}); smoke.uniforms={...U,...base};
    for(const [m,q,z] of [[smoke,quad(16,1,1,1),8],[flame,quad(15,FW,FH),9],[spark,quad(110,1,1,1),10]]){ const x=new T.Mesh(q,m); x.frustumCulled=false; x.userData.noAO=true; x.renderOrder=z; o.add(x); } return o; },
  /* the sand is burnt grey round the stones */
  floor(){ const C=Camp,g=C.mesh(),W=World,R=3.1, rim=a=>R*(1+.07*Math.sin(a*5+.7)+.05*Math.sin(a*11+2.)+.03*Math.sin(a*23)); C.sheet(g,(a,c)=>{ const t=a*6.2832,r=rim(t)*c; return [Math.cos(t)*r,.030-.028*c*c*c,Math.sin(t)*r]; },64,10,5,(a,c)=>{ const r=c*R, n=W.n(Math.cos(a*6.2832)*r*1.6+40,Math.sin(a*6.2832)*r*1.6+9,61), out=W.ss(1.5,R,r+n*.9), k=.80+.40*n; return [lerp(.26,.74,out)*k,lerp(.25,.67,out)*k,lerp(.23,.53,out)*k]; },null,1,1); const m=C.done(g); m.castShadow=false; m.renderOrder=-1; return m; },
  build(){ const W=World,o=this.o; for(const m of this.parts){ m.parent?.remove(m); m.traverse(q=>q.geometry?.dispose()); } this.parts=[]; this.cols=[]; this.logs=[];
    const put=(m,x,z,rot)=>{ m.userData.at.set(x,o.y,z,rot); m.userData.g=1; m.userData.uG.value=1; this.parts.push(m); W.group.add(m); };
    put(this.floor(),o.x,o.z,0); put(this.pyre(),o.x,o.z,0); this.cols.push([o.x,o.z,1.75,0]);
    /* logs all the way round, with a way in left open */
    const RB=o.R-1.9, n=Math.max(5,Math.floor(6.2832*RB/2.95)), gap=1, A0=-Math.PI/2; this.RB=RB; this.door=A0; /* the way in faces the sea */
    for(let i=gap;i<n;i++){ const a=A0+(i+.5-gap/2)/n*6.2832+(W.h(i,7,51)-.5)*.10, rr=RB+(W.h(i,3,52)-.5)*.5, x=o.x+Math.sin(a)*rr, z=o.z+Math.cos(a)*rr; const rot=a+(W.h(i,9,53)-.5)*.22, m=Camp.log(); put(m,x,z,rot); this.logs.push({m,x,z,rot}); for(const u of [-.8,-.4,0,.4,.8]) this.cols.push([x+Math.cos(a)*u,z-Math.sin(a)*u,.16,0]); }
    this.grp=W.group; this.addCols(); },
  addCols(){ if(!this.o) return; const C=Camp.cols; if(C.some(q=>q.bf)) return; for(const q of this.cols){ const c=q.slice(); c.bf=1; C.push(c); } },
  /* ---- every picture: the flicker, and the firelight when this is the nearest fire */
  step(dt){ const W=World,U=W.U,o=this.o; if(!o||!W.on) return; if(this.grp!==W.group) this.build(); this.addCols(); const t=W.t, dx=o.x-W.pos.x, dz=o.z-W.pos.z, d=Math.hypot(dx,dz);
    this.fl=.80+.09*Math.sin(t*7.3)+.06*Math.sin(t*12.9+1.3)+.05*Math.sin(t*19.1+.4)+.06*W.n(t*5,0,87);
    const own=Camp.parts.fire&&Camp.now?Math.hypot(Camp.now.x-W.pos.x,Camp.now.z-W.pos.z):1e9; this.mine=d<70&&d<own+6;
    if(U.uFireR) U.uFireR.value=this.mine?this.REACH:1; if(this.mine) U.uFire.value.set(dx+Math.sin(t*5)*.10,o.y-W.gy+1.25+Math.sin(t*3.1)*.12,dz+Math.cos(t*4.3)*.10,this.fl*this.WATT); },
  /* ---- sitting on the logs: three places on each, facing the fire. The camp's own way of sitting (its pose, the lowered view, "only the button
     gets you up again"), so everything that asks Camp.seat knows you are seated. The log settles under you as the camp's log does. */
  seats(){ const o=this.o,L=[]; for(const l of this.logs) for(const u of [-.72,0,.72]){ const x=l.x+Math.cos(l.rot)*u,z=l.z-Math.sin(l.rot)*u; L.push({l,x,z,face:Math.atan2(o.x-x,o.z-z)}); } return L; },
  near(){ const p=World.pos; let b=null,bd=1.9; for(const q of this.seats()){ const d=Math.hypot(q.x-p.x,q.z-p.z); if(d<bd&&!(Net.on&&Net.near(q.x,q.z,.55,1))){ bd=d; b=q; } } return b; },
  sit(){ if(this.seat||Camp.seat||Camp.bed) return; const q=this.near(); if(!q){ UI.toast('Walk up to a log first'); return; } this.seat=q; Camp.seat=true; Camp.act=-1; Move.stick.mag=0; S.seat=1; Camp.wait_=1;
    Poses.ready().then(()=>{ Camp.wait_=0; if(!this.seat) return; S.mhPose='callharvey3d_sittingnatural'; UI.changed(['mhPose'],false); }).catch(()=>{ Camp.wait_=0; this.seat=null; Camp.seat=false; UI.toast('That pose could not be loaded. Check your connection.'); }); },
  /* what the button offers here */
  spot(){ const W=World; if(!this.o||!this.logs.length||Fly.on||W.cine||W.busy||Mates.hug||Act.on||Deep.on) return null; if(this.seat) return {t:'Stand up',f:()=>Camp.stand()}; if(W.still()||Beach.swim) return null; return this.near()?{t:'Sit by the fire',f:()=>this.sit()}:null; },
  sitting(dt){ const W=World,o=this.o,q=this.seat,s=Poses.sits,e=1-Math.exp(-dt*5); for(const l of this.logs){ const a=l.m.userData.at, y=q&&q.l===l&&s?o.y+(s.h-.462):o.y; a.y+=(y-a.y)*e; } if(!q) return;
    if(!Camp.seat||!S.mhPose&&!Camp.wait_){ this.seat=null; Camp.seat=false; return; } const k=s||{x:0,z:-.2}, c=Math.cos(q.face),n=Math.sin(q.face), tx=q.x-(k.x*c+k.z*n), tz=q.z-(k.z*c-k.x*n), f=1-Math.exp(-dt*4.5); Move.to=q.face; W.pos.x+=(tx-W.pos.x)*f; W.pos.z+=(tz-W.pos.z)*f; },
  /* ---- going there */
  go(hour=22.6){ const W=World; if(!W.on||W.busy) return false; if(!this.raise()) return false; const o=this.o, a=this.door, r=this.RB+1.7; for(const f of [()=>Deep.quit(),()=>Beach.off(),()=>Lodge.off(),()=>Lounge.off(),()=>Camp.stand(),()=>Fly.on&&Fly.drop()]) try{ f(); }catch(e){}
    W.pos.x=o.x+Math.sin(a)*r; W.pos.z=o.z+Math.cos(a)*r; W.walk(0,0); W.gy=W.floor(W.pos.x,W.pos.z); W.go=null; Move.face=Move.to=a+Math.PI; Move.m=0; Object.assign(Cam.t,{th:a+.55,ph:.13,d:5.2}); Cam.th=Cam.t.th; Cam.ph=.13; Cam.d=5.2; W.near_=undefined; if(hour!==null) W.hour=hour; try{ W.layFar(1); }catch(e){} this.went=1; return true; }
};
/* ============================================================
   A LARGER BEACH AND A LARGER BAR (owner, 2027-01-01: "make the beach larger and make a larger tiki bar thing").
   The beach is the engine's own (Beach). Here its shape is given again with more room: the sand reaches further inland where the valley
   is wide (up to 31 m instead of 19; the hillside behind begins later), and 12 m further along the shore at both ends. Beyond that the trail
   comes too close to the water, so the ends keep their shape. The bar is the engine's own too, built 1.6 times as wide (Beach.HS, build.py).
   ============================================================ */
Object.assign(Beach,{ HS:1.6, L:26,
  D(z){ return clamp(World.trail(z)-this.edge(z)-8,46,60); },            /* where the hillside is the valley's own again */
  F(z){ return 19+(this.D(z)-46)*.85; },                                /* how far inland the sand lies level */
  bank(z){ const a=Math.abs(z-this.Z0); return a>80?0:World.ss(80,58,a); },
  k(x,z){ const a=Math.abs(z-this.Z0); if(a>9000) return 0; const e=this.edge(z)-x; if(e<=0) return 0; const l=82+.95*Math.max(0,e-24); return World.ss(l+38,l-22,a); },
  macro(x,z,y){ const W=World,E=this.edge(z); if(x<E){ const k=this.k(x,z); if(k<=0) return y; let b=Math.max(-140,this.bed(E-x,z)); if(!this.noI&&E-x>120) b=Math.max(b,this.sea(z)+this.isl(x,z)); return lerp(y,b,k); }
    const b=this.bank(z),u=x-E,D=this.D(z),F=this.F(z); if(b<=0||u>D) return y; const T=W.trail(z),g=Math.max(4,T-E),t=D/g,H=W.rl(z)+.12+(W.th(z)-W.rl(z)-.12)*(W.ss(0,.84,t)*.92+.08*W.ss(0,.25,t)), s=W.rl(z)+Math.min(u,19)*.062+Math.max(0,u-19)*.028, r=clamp((u-F)/(D-F),0,1); return lerp(y,lerp(s,H,lerp(r,W.ss(0,1,r),.6)),b); },
  sand(x,z){ const E=this.edge(z); if(x<E-90){ if(x<E-700) return 0; const h=this.isl(x,z); return h<-3?0:World.ss(2.5,1.7,h+(World.n(x*.13,z*.13,33)-.5)*1.2); } const a=Math.abs(z-this.Z0); if(a>132) return 0; const n=World.n(x*.11,z*.11,33)*7, d=this.F(z)-19; return x>=E?World.ss(78,62,a)*World.ss(26+d,17+d,x-E+n-3):this.k(x,z)*World.ss(90,60,E-x); },
  bare(x,z){ const u=x-this.edge(z); return u<0?this.k(x,z)>.08:u<this.D(z)-4&&this.bank(z)>.25; },
  /* the palms stand clear of the bar and of the fire */
  palms(){ return this._pl??=[[15.5,-33,1.0,2.9],[12,-27.5,.86,3.5],[27,-25,1.12,2.7],[29,-6,.95,3.3],[12.5,3,1.05,3.0],[31,1,.9,2.6],[13,28,1.1,3.4],[13.5,-40,1.15,2.6],[22,-32,1.2,3.6],[30,-15,.85,2.5],[32,-27,1.1,3.2],[33,9,1.2,2.8],[11,24.5,.82,3.3],[20,33,1.15,2.7],[27,38,.95,3.5],[11,36,.88,2.9],[33,25,1.0,3.1],[24,-41,1.0,3.0],[31,32,1.1,2.8]].map(([u,dz,k,r])=>{ const z=this.Z0+dz; return [this.edge(z)+u,z,k,r]; }); } });
/* ---- hooks: the engine is not edited, only wrapped (and a few lines in build.py) */
{ const raw=World.raw; World.raw=function(x,z){ let y=raw.call(this,x,z); const o=Bonfire.o; if(o){ const q=Math.hypot(x-o.x,z-o.z), pr=o.R+.6; if(q<pr+3) y=lerp(y,o.y,this.ss(pr+3,pr,q)); } const h=Bonfire.pad; if(h){ const q=Math.hypot(x-h.x,z-h.z); if(q<h.R+3.5) y=lerp(y,h.y,this.ss(h.R+3.5,h.R,q)); } return y; };
  /* level sand under the wide bar, so its floor neither floats nor sinks */
  const place=Beach.place; Beach.place=function(){ const had=this.hut; place.call(this); if(!had&&this.hut&&this.HS>1){ const h=this.hut; Bonfire.pad={x:h.x,z:h.z,y:h.y,R:3.6*this.HS+.8}; Bonfire.dirt(h,Bonfire.pad.R+6); } };
  /* while you sit at the bonfire the camp's own seat (which wants the camp's own log) is left out of its step */
  const step=Camp.step; Camp.step=function(dt){ const b=Bonfire.seat&&this.seat; if(b) this.seat=false; try{ step.call(this,dt); } finally { if(b) this.seat=true; } Bonfire.step(dt); Bonfire.sitting(dt); };
  const stand=Camp.stand; Camp.stand=function(){ const r=stand.call(this); Bonfire.seat=null; return r; };
  const tspot=Trek.spot; Trek.spot=function(){ return Bonfire.spot()||tspot.call(this); };
  /* firelight on the hiker: the camp's own rule, with the distances of a fire this size */
  const glow=Camp.glow; Camp.glow=function(){ const u=World.U.uFire.value,k=Bonfire.mine&&World.U.uFireR?Bonfire.REACH:1; if(k===1) return glow.call(this); const x=u.x,y=u.y,z=u.z; u.x/=k; u.y/=k; u.z/=k; try{ return glow.call(this); } finally { u.x=x; u.y=y; u.z=z; } };
  const fit=Camp.fit; Camp.fit=function(q){ const r=fit.call(this,q); Bonfire.addCols(); return r; };
  const strike=Camp.strike; Camp.strike=function(k){ const r=strike.call(this,k); Bonfire.addCols(); return r; };
  /* plants: nothing grows inside the ring, and only low things right around it. Trees are never touched: the place is chosen clear of them. */
  self.__bfBare=(kind,x,z,s)=>{ const o=Bonfire.o; if(!o||/tree|coco|roof|arch/.test(kind)) return false; const d=Math.hypot(x-o.x,z-o.z); return d<o.R+.5+(s.small?0:.9); };
  /* on this test page the hiker is taken to the fire as soon as the jungle stands */
  /* (a new player is first taken down to the rented room: once that has happened, up again and to the fire) */
  let n=0; const iv=setInterval(()=>{ if(!World.on||World.busy||World.cine) return; if(!Bonfire.went||Deep.on&&n<2){ if(Bonfire.go()) n++; } else if(++n>40) clearInterval(iv); },400);
  self.Bonfire=Bonfire; }
