
"use strict";
/* ============================================================
   ENGINE: asset pack, morphs, rig, subdivision, garment fitting
   ============================================================ */
const {THREE,GTAOPass,FullScreenQuad}=LIB;
const $=s=>document.querySelector(s), clamp=(x,a,b)=>x<a?a:x>b?b:x, lerp=(a,b,t)=>a+(b-a)*t;
const tick=()=>new Promise(r=>setTimeout(r,0));

/* ---------- asset pack ----------
   Assets sit in small files under data/, and each is fetched the first time a character needs it.
   The offline copy carries the same files as text inside the page and decodes only the parts it uses. */
const Pack={H:null, files:new Map(), got:0, want:0, onProgress:null,
  async open(){
    this.H=JSON.parse(document.getElementById('index').textContent); const el=document.getElementById('pack');
    if(el){ this.text=el.textContent.trim(); el.remove(); let o=0; this.at=this.H.files.map(f=>{ const a=o; o+=f[1]/4*5; return a; }); // base-85: 5 characters hold 4 bytes
      const AL='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?_~()[]{}@%$#,', D=this.D=new Uint8Array(128); for(let i=0;i<85;i++) D[AL.charCodeAt(i)]=i; }
  },
  decode(f,off,len){ const {text:s,D}=this, a=off>>2, n=Math.ceil((off+len)/4)-a, out=new Uint8Array(n*4); let p=this.at[f]+a*5, o=0;
    for(let i=0;i<n;i++,p+=5,o+=4){ const v=(((D[s.charCodeAt(p)]*85+D[s.charCodeAt(p+1)])*85+D[s.charCodeAt(p+2)])*85+D[s.charCodeAt(p+3)])*85+D[s.charCodeAt(p+4)]; out[o]=v/16777216; out[o+1]=v>>>16; out[o+2]=v>>>8; out[o+3]=v; }
    return out.subarray(off-a*4,off-a*4+len); },
  /* file names carry a fingerprint of their contents, so a copy kept by the browser is never out of date */
  file(f){ let j=this.files.get(f); if(j) return j;
    const [name,size]=this.H.files[f]; this.want+=size; let mine=0; const tell=n=>{ this.got+=n-mine; mine=n; this.onProgress?.(this.got/this.want); };
    j=(async()=>{ const url='data/'+name; let box=null; try{ box=await caches.open('born-to-live'); const hit=await box.match(url); if(hit){ const b=new Uint8Array(await hit.arrayBuffer()); if(b.length===size){ tell(size); return b; } } }catch(e){ box=null; }
      let err; for(let t=0;t<3;t++){ if(t) await new Promise(r=>setTimeout(r,500*t*t)); try{ const r=await (!t&&window.__early?.[name]||fetch(url)); if(!r.ok) throw Error(r.status); const out=new Uint8Array(size); let n=0; const rd=r.body.getReader(); for(;;){ const {done,value}=await rd.read(); if(done) break; out.set(value,n); n+=value.length; tell(n); } if(n!==size) throw Error('cut short');
          if(box) box.put(url,new Response(out.slice())).catch(()=>{}); return out; }catch(e){ err=e; tell(0); } }
      throw Error('Part of the studio could not be downloaded. Check your connection and try again.',{cause:err}); })();
    this.files.set(f,j); j.catch(()=>this.files.delete(f)); return j; },
  need(refs){ if(!this.text) for(const r of refs) if(r) this.file(r[0]).catch(()=>{}); },
  /* let go of the raw download once its contents are in use; the browser still keeps its own copy */
  drop(refs){ for(const r of refs) if(r) this.files.delete(r[0]); },
  async tidy(){ if(this.text) return; try{ const box=await caches.open('born-to-live'), ok=new Set(this.H.files.map(f=>f[0])); for(const k of await box.keys()) if(!ok.has(k.url.split('/').pop())) box.delete(k); }catch(e){} },
  /* once the studio is open, quietly fetch the rest one file at a time so every outfit is instant and works offline */
  async warm(){ const c=navigator.connection; if(this.text||c?.saveData||c?.type==='cellular') return; let box; try{ box=await caches.open('born-to-live'); }catch(e){ return; }
    for(let f=0;f<this.H.files.length;f++){ if(this.files.has(f)) continue; try{ if(await box.match('data/'+this.H.files[f][0])) continue; await this.file(f); this.files.delete(f); }catch(e){ return; } await new Promise(r=>setTimeout(r,120)); } },
  async inflate(u8){ return new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); },
  async raw([f,o,n]){ return this.text?this.decode(f,o,n):(await this.file(f)).subarray(o,o+n); },
  async data(r){ return this.inflate(await this.raw(r)); },
  async image(r){ return createImageBitmap(new Blob([await this.raw(r)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'}); },
  async texture(r,srgb,mip=true){
    const t=new THREE.Texture(await this.image(r)); t.flipY=false; t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace;
    t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=mip; t.minFilter=mip?THREE.LinearMipmapLinearFilter:THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t;
  }
};
/* byte-plane reader: 16-bit values stored as low bytes then high bytes */
function reader(b){ let p=0; return {
  u16(n){ const a=new Uint16Array(n); for(let i=0;i<n;i++) a[i]=b[p+i]|b[p+n+i]<<8; p+=2*n; return a; },
  i16(n){ return new Int16Array(this.u16(n).buffer); },
  d16(n){ const a=this.u16(n); for(let i=1;i<n;i++) a[i]+=a[i-1]; return a; } }; }

/* ---------- Catmull-Clark subdivision mesh with UV seams ---------- */
class SubMesh{
  constructor(nv,qv,qt,uv,level){ // qv,qt: 4 indices per face; a triangle repeats its last index
    this.nv=nv; this.level=level; const nf=this.nf=qv.length/4, nt=uv.length/2; this.qv=qv; this.qt=qt; this.uv0=uv;
    let Pq=[],Tq=[],uvs=uv; this.np=nv;
    if(!level){ Pq=qv; Tq=qt; this.qf=null; }
    else{
      const em=new Map(), tm=new Map(), E0=[],E1=[],F0=[],F1=[],ec=[],te=[];
      const edge=(a,b,f)=>{ const k=a<b?a*nv+b:b*nv+a; let e=em.get(k); if(e===undefined){ e=E0.length; em.set(k,e); E0.push(a);E1.push(b);F0.push(f);F1.push(-1);ec.push(1);} else { ec[e]++; F1[e]=f; } return e; };
      const tedge=(a,b)=>{ const k=a<b?a*nt+b:b*nt+a; let e=tm.get(k); if(e===undefined){ e=te.length/2; tm.set(k,e); te.push(a,b);} return e; };
      const kn=f=>qv[f*4+2]===qv[f*4+3]?3:4, fe=new Int32Array(nf*4), ft=new Int32Array(nf*4), K=new Uint8Array(nf);
      for(let f=0;f<nf;f++){ const k=K[f]=kn(f); for(let i=0;i<k;i++){ const j=(i+1)%k; fe[f*4+i]=edge(qv[f*4+i],qv[f*4+j],f); ft[f*4+i]=tedge(qt[f*4+i],qt[f*4+j]); } }
      const ne=E0.length; this.ne=ne; this.E0=Int32Array.from(E0);this.E1=Int32Array.from(E1);this.F0=Int32Array.from(F0);this.F1=Int32Array.from(F1);this.K=K;
      this.bd=Uint8Array.from(ec,c=>c===2?0:1);
      this.vf=new Uint8Array(nv);this.vb=new Uint8Array(nv);this.ve=new Uint8Array(nv);
      for(let f=0;f<nf;f++) for(let i=0;i<K[f];i++) this.vf[qv[f*4+i]]++;
      for(let e=0;e<ne;e++){ this.ve[E0[e]]++;this.ve[E1[e]]++; if(this.bd[e]){this.vb[E0[e]]++;this.vb[E1[e]]++;} }
      this.np=nv+ne+nf; const nte=te.length/2; uvs=new Float32Array((nt+nte+nf)*2); uvs.set(uv);
      for(let e=0;e<nte;e++) for(let c=0;c<2;c++) uvs[(nt+e)*2+c]=(uv[te[e*2]*2+c]+uv[te[e*2+1]*2+c])/2;
      const qf=[];
      for(let f=0;f<nf;f++){ const k=K[f]; for(let c=0;c<2;c++){ let s=0; for(let i=0;i<k;i++) s+=uv[qt[f*4+i]*2+c]; uvs[(nt+nte+f)*2+c]=s/k; }
        for(let i=0;i<k;i++){ const h=(i+k-1)%k; Pq.push(qv[f*4+i],nv+fe[f*4+i],nv+ne+f,nv+fe[f*4+h]); Tq.push(qt[f*4+i],nt+ft[f*4+i],nt+nte+f,nt+ft[f*4+h]); qf.push(f); } }
      this.qf=qf;
    }
    this.Pq=Uint32Array.from(Pq); const n=this.Pq.length, NT=uvs.length/2, rm=new Map(), rp=[], rt=[], ri=new Uint32Array(n);
    for(let i=0;i<n;i++){ const k=Pq[i]*NT+Tq[i]; let r=rm.get(k); if(r===undefined){ r=rp.length; rm.set(k,r); rp.push(Pq[i]); rt.push(Tq[i]); } ri[i]=r; }
    this.rp=Uint32Array.from(rp); this.ri=ri; this.P=new Float32Array(this.np*3); this.N=new Float32Array(this.np*3);
    const g=this.geo=new THREE.BufferGeometry(), nr=rp.length, U=new Float32Array(nr*2);
    for(let i=0;i<nr;i++){ U[i*2]=uvs[rt[i]*2]; U[i*2+1]=1-uvs[rt[i]*2+1]; }
    g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(nr*3),3)); g.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(nr*3),3)); g.setAttribute('uv',new THREE.BufferAttribute(U,2));
    g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1,0),4); this.setIndex(null);
  }
  setIndex(hidden){ // hidden: Uint8Array per base face
    const {ri,qf}=this, nq=ri.length/4, ix=[];
    for(let q=0;q<nq;q++){ if(hidden&&hidden[qf?qf[q]:q]) continue; const a=ri[q*4],b=ri[q*4+1],c=ri[q*4+2],d=ri[q*4+3]; ix.push(a,b,c); if(c!==d) ix.push(a,c,d); }
    this.geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(ix),1));
  }
  /* positions (or any per-vertex triple) through the subdivision rules */
  eval(V,P){
    const {nv,np}=this;
    if(!this.level){ P.set(V.length===P.length?V:V.subarray(0,P.length)); }
    else{
      const {nf,ne,E0,E1,F0,F1,K,qv,bd,vf,vb,ve}=this, fo=(nv+ne)*3, eo=nv*3;
      P.fill(0);
      for(let f=0;f<nf;f++){ const k=K[f],o=fo+f*3; let x=0,y=0,z=0; for(let i=0;i<k;i++){ const v=qv[f*4+i]*3; x+=V[v];y+=V[v+1];z+=V[v+2]; } x/=k;y/=k;z/=k; P[o]=x;P[o+1]=y;P[o+2]=z;
        for(let i=0;i<k;i++){ const v=qv[f*4+i]; if(!vb[v]){ const w=1/(vf[v]*vf[v]),p=v*3; P[p]+=x*w;P[p+1]+=y*w;P[p+2]+=z*w; } } }
      for(let e=0;e<ne;e++){ const a=E0[e]*3,b=E1[e]*3,o=eo+e*3,f0=fo+F0[e]*3,f1=fo+F1[e]*3,A=E0[e],B=E1[e],bb=bd[e];
        for(let c=0;c<3;c++){ const m=(V[a+c]+V[b+c])/2; P[o+c]=bb?m:m*.5+(P[f0+c]+P[f1+c])*.25;
          if(!vb[A]) P[a+c]+=m*2/(ve[A]*ve[A]); else if(bb&&vb[A]===2) P[a+c]+=m*.25;
          if(!vb[B]) P[b+c]+=m*2/(ve[B]*ve[B]); else if(bb&&vb[B]===2) P[b+c]+=m*.25; } }
      for(let v=0;v<nv;v++){ const n=ve[v], w=vb[v]?(vb[v]===2?.5:1):n?(n-3)/n:1, p=v*3; P[p]+=V[p]*w;P[p+1]+=V[p+1]*w;P[p+2]+=V[p+2]*w; }
    }
  }
  update(V){
    const {P,N}=this; this.eval(V,P); N.fill(0); const q=this.Pq, n=q.length;
    for(let i=0;i<n;i+=4){ const a=q[i]*3,b=q[i+1]*3,c=q[i+2]*3,d=q[i+3]*3, ux=P[c]-P[a],uy=P[c+1]-P[a+1],uz=P[c+2]-P[a+2], vx=(c===d?P[b]-P[a]:P[b]-P[d])*-1,vy=(c===d?P[b+1]-P[a+1]:P[b+1]-P[d+1])*-1,vz=(c===d?P[b+2]-P[a+2]:P[b+2]-P[d+2])*-1;
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx; N[a]+=x;N[a+1]+=y;N[a+2]+=z;N[b]+=x;N[b+1]+=y;N[b+2]+=z;N[c]+=x;N[c+1]+=y;N[c+2]+=z; if(c!==d){N[d]+=x;N[d+1]+=y;N[d+2]+=z;} }
    const gp=this.geo.attributes.position, gn=this.geo.attributes.normal, pa=gp.array, na=gn.array, rp=this.rp;
    for(let i=0,n=rp.length;i<n;i++){ const p=rp[i]*3,o=i*3,l=1/(Math.sqrt(N[p]*N[p]+N[p+1]*N[p+1]+N[p+2]*N[p+2])||1); pa[o]=P[p];pa[o+1]=P[p+1];pa[o+2]=P[p+2];na[o]=N[p]*l;na[o+1]=N[p+1]*l;na[o+2]=N[p+2]*l; }
    gp.needsUpdate=gn.needsUpdate=true;
  }
}

/* ---------- human base: morph targets + rig ---------- */
const Human={
  async init(H){
    const b=H.base, NV=this.NV=b.nv, r=reader(await Pack.data(b.v)), xyz=[r.i16(NV),r.i16(NV),r.i16(NV)];
    this.V0=new Float32Array(NV*3); for(let i=0;i<NV;i++) for(let c=0;c<3;c++) this.V0[i*3+c]=xyzRaw(xyz,c,i);
    function xyzRaw(a,c,i){return a[c][i]/1000;}
    const t=reader(await Pack.data(b.vt)), U=t.u16(b.nvt),W=t.u16(b.nvt); this.uv=new Float32Array(b.nvt*2); for(let i=0;i<b.nvt;i++){this.uv[i*2]=U[i]/65535;this.uv[i*2+1]=W[i]/65535;}
    const quad=async(ref,n)=>{const q=reader(await Pack.data(ref));return [q.d16(n*4),q.d16(n*4)];};
    this.body=await quad(b.q,b.nq); this.tongue=await quad(b.tq,b.ntq);
    this.mir=reader(await Pack.data(b.mir)).d16(NV);
    this.R=new Float32Array(NV*3); this.VM=new Float32Array(NV*12); this.P=new Float32Array(NV*3);
    const s=await Pack.data(H.skin); this.si=s.subarray(0,NV*4); this.sw=s.subarray(NV*4);
    this.bones=H.bones; this.bi={}; H.bones.forEach((x,i)=>this.bi[x[0]]=i); this.BM=H.bones.map(()=>new Float32Array(12)); this.J=H.bones.map(()=>[0,0,0]); this.JT=H.bones.map(()=>[0,0,0]);
    const T=H.targets, n=T.reduce((a,x)=>a+x[1],0), tr=reader(await Pack.data(H.tbin)), I=tr.u16(n),X=tr.i16(n),Y=tr.i16(n),Z=tr.i16(n);
    this.T={}; let o=0; for(const [name,c,side,sym] of T){ let a=0,x=0,y=0,z=0; for(let i=o;i<o+c;i++){ I[i]=a+=I[i]; X[i]=x+=X[i]; Y[i]=y+=Y[i]; Z[i]=z+=Z[i]; } this.T[name]={o,c,side,sym}; o+=c; }
    Object.assign(this,{I,X,Y,Z});
  },
  apply(name,w,right){ const t=this.T[name]; if(!t){console.warn('no target',name);return;} if(Math.abs(w)<1e-4) return;
    const {I,X,Y,Z,R,mir}=this, k=w*.001;
    for(let i=t.o,e=t.o+t.c;i<e;i++){ const v=I[i], x=X[i]*k,y=Y[i]*k,z=Z[i]*k;
      if(!right){ const p=v*3; R[p]+=x;R[p+1]+=y;R[p+2]+=z; }
      if(right||t.sym){ const m=mir[v]; if(right||m!==v){ const p=m*3; R[p]-=x;R[p+1]+=y;R[p+2]+=z; } } } },
  /* macro blend: gender, age, muscle, weight, height, proportions, ancestry */
  macro(m){
    const G={female:1-m.gender,male:m.gender}, A={young:1-m.age,old:m.age}, tri=(v,a,b,c)=>v<.5?{[a]:1-2*v,[b]:2*v}:{[b]:2-2*v,[c]:2*v-1};
    const Mu=tri(m.muscle,'min','average','max'), We=tri(m.weight,'min','average','max'), et=m.african+m.asian+m.caucasian||1;
    for(const g in G) for(const a in A){ const ga=G[g]*A[a]; if(ga<.001) continue;
      this.apply(`M/african-${g}-${a}`,ga*m.african/et); this.apply(`M/asian-${g}-${a}`,ga*m.asian/et); this.apply(`M/caucasian-${g}-${a}`,ga*(m.african+m.asian+m.caucasian?m.caucasian/et:1));
      for(const mu in Mu) for(const w in We) this.apply(`M/u-${g}-${a}-${mu}muscle-${w}weight`,ga*Mu[mu]*We[w]); }
    for(const g in G){ const h=(m.height-.5)*2; this.apply(`M/h-${g}-${h<0?'min':'max'}height`,G[g]*Math.abs(h)); const p=(m.prop-.5)*2; this.apply(`M/p-${g}-${p<0?'uncommon':'ideal'}`,G[g]*Math.abs(p)); }
    const c=(m.cup-.5)*2, f=(m.firm-.5)*2; this.apply(`M/c-${c<0?'min':'max'}cup`,G.female*Math.abs(c)); this.apply(`M/c-${f<0?'min':'max'}firm`,G.female*Math.abs(f));
  },
  joints(){ const {R}=this; this.bones.forEach((b,i)=>{ for(const [src,dst] of [[b[2],this.J],[b[3],this.JT]]){ let x=0,y=0,z=0; for(const v of src){x+=R[v*3];y+=R[v*3+1];z+=R[v*3+2];} const n=src.length; dst[i][0]=x/n;dst[i][1]=y/n;dst[i][2]=z/n; } }); },
  /* rot: {bone:[[axis xyz, angle],...]} in rest-space axes about the bone's head */
  pose(rot){
    const {BM,J}=this;
    this.bones.forEach((b,i)=>{ const M=BM[i], p=b[1]; if(p<0) M.set([1,0,0,0, 0,1,0,0, 0,0,1,0]); else M.set(BM[p]);
      const rs=rot[b[0]]; if(rs) for(const [ax,an] of rs){ if(!an) continue; const [x,y,z]=ax,c=Math.cos(an),s=Math.sin(an),t=1-c, r=[t*x*x+c,t*x*y-s*z,t*x*z+s*y, t*x*y+s*z,t*y*y+c,t*y*z-s*x, t*x*z-s*y,t*y*z+s*x,t*z*z+c], h=J[i];
        const tx=h[0]-(r[0]*h[0]+r[1]*h[1]+r[2]*h[2]),ty=h[1]-(r[3]*h[0]+r[4]*h[1]+r[5]*h[2]),tz=h[2]-(r[6]*h[0]+r[7]*h[1]+r[8]*h[2]);
        for(let k=0;k<3;k++){ const a=M[k*4],b2=M[k*4+1],c2=M[k*4+2]; M[k*4]=a*r[0]+b2*r[3]+c2*r[6]; M[k*4+1]=a*r[1]+b2*r[4]+c2*r[7]; M[k*4+2]=a*r[2]+b2*r[5]+c2*r[8]; M[k*4+3]+=a*tx+b2*ty+c2*tz; } } });
    const {VM,si,sw,NV,R,P}=this; VM.fill(0);
    for(let j=0;j<4;j++){ const oi=j*NV; for(let v=0;v<NV;v++){ const w=sw[oi+v]; if(!w) continue; const M=BM[si[oi+v]],o=v*12,k=w/255; for(let c=0;c<12;c++) VM[o+c]+=M[c]*k; } }
    for(let v=0;v<NV;v++){ const o=v*12,p=v*3,x=R[p],y=R[p+1],z=R[p+2]; P[p]=VM[o]*x+VM[o+1]*y+VM[o+2]*z+VM[o+3]; P[p+1]=VM[o+4]*x+VM[o+5]*y+VM[o+6]*z+VM[o+7]; P[p+2]=VM[o+8]*x+VM[o+9]*y+VM[o+10]*z+VM[o+11]; }
  }
};

/* ---------- garments, hair, brows: bound to the base by barycentric references ---------- */
class Garment{
  static async load(e){ if(e.cut) return Tailor.make(e); if(e.prop) return Prop.make(e); if(e.bag) return Bag.make(e); if(e.sash) return Sash.make(e); if(e.shell) return Mask.make(e);
    Pack.need([e.geo,e.map,e.nrm,e.orm]); const g=new Garment(); g.e=e; const n=e.nv, r=reader(await Pack.data(e.geo));
    const ref=[r.d16(n),r.d16(n),r.d16(n)], w0=r.i16(n),w1=r.i16(n),ws=r.i16(n), of=[r.i16(n),r.i16(n),r.i16(n)], u=r.d16(e.nt),v=r.d16(e.nt), qv=r.d16(e.nf*4),qt=r.d16(e.nf*4);
    g.n=n; g.ref=new Uint16Array(n*3); g.w=new Float32Array(n*3); g.of=new Float32Array(n*3); const kw=e.wm/32767,ko=e.om/32767;
    for(let i=0;i<n;i++){ for(let c=0;c<3;c++){ g.ref[i*3+c]=ref[c][i]; g.of[i*3+c]=of[c][i]*ko; } g.w[i*3]=w0[i]*kw; g.w[i*3+1]=w1[i]*kw; g.w[i*3+2]=1+ws[i]*kw-g.w[i*3]-g.w[i*3+1]; }
    const uv=new Float32Array(e.nt*2), s=new Int16Array(1); for(let i=0;i<e.nt;i++){ s[0]=u[i]; uv[i*2]=s[0]/8192; s[0]=v[i]; uv[i*2+1]=s[0]/8192; }
    g.V=new Float32Array(n*3); g.mesh=new SubMesh(n,qv,qt,uv,e.sub||e.c==='hair'&&e.nf<6500&&e.l!=='Afro'?1:0);
    [g.map,g.nrm,g.orm]=await Promise.all([e.map&&Pack.texture(e.map,true),e.nrm&&Pack.texture(e.nrm,false),e.orm&&Pack.texture(e.orm,false)]); Pack.drop([e.geo,e.map,e.nrm,e.orm]);
    return g;
  }
  /* Run fn with this garment fitted to the neutral, unposed body. */
  neutral(fn){ const H=Human,R=H.R,VM=H.VM; if(!H.VI){ H.VI=new Float32Array(H.NV*12); for(let v=0;v<H.NV;v++) H.VI[v*12]=H.VI[v*12+5]=H.VI[v*12+10]=1; } const keep=this.V.slice(); H.R=H.V0; H.VM=H.VI; this.fit(); const r=fn(); H.R=R; H.VM=VM; this.V.set(keep); this.mesh.update(keep); return r; }
  /* Tie each skin (or underwear) point to the spot of fabric that lies over it on the neutral body.
     tuck() then keeps the point beneath that spot whatever the body shape or pose, so skin never shows through. */
  bind(V,N,n,C=1){ return this.neutral(()=>{
    const M=this.mesh,P=M.P,q=M.Pq,np=M.np, G=new Map(), key=(x,y,z)=>(Math.floor(x/C)+64)*65536+(Math.floor(y/C)+64)*256+Math.floor(z/C)+64, tris=[],vt=Array.from({length:np},()=>[]);
    for(let i=0;i<q.length;i+=4){ const a=q[i],b=q[i+1],c=q[i+2],d=q[i+3]; for(const t of c===d?[[a,b,c]]:[[a,b,c],[a,c,d]]){ const id=tris.length; tris.push(t); for(const v of t) vt[v].push(id); } }
    for(let i=0;i<np;i++){ if(!vt[i].length) continue; const k=key(P[i*3],P[i*3+1],P[i*3+2]); let l=G.get(k); if(!l) G.set(k,l=[]); l.push(i); }
    const I=[],T=[],W=[],sub=(a,b)=>[P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    for(let v=0;v<n;v++){ const x=V[v*3],y=V[v*3+1],z=V[v*3+2], near=[]; for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(let c=-1;c<2;c++){ const l=G.get(key(x+a*C,y+b*C,z+c*C)); if(l) for(const i of l){ const d=(P[i*3]-x)**2+(P[i*3+1]-y)**2+(P[i*3+2]-z)**2; if(d<C*C&&(near.length<5||d<near[near.length-1][0])){ let j=near.length; while(j>0&&near[j-1][0]>d) j--; near.splice(j,0,[d,i]); if(near.length>5) near.pop(); } } }
      if(!near.length) continue; let best=null; const seen=new Set();
      for(const [,i] of near) for(const t of vt[i]){ if(seen.has(t)) continue; seen.add(t); const [a,b,c]=tris[t], ab=sub(b,a),ac=sub(c,a),ap=[x-P[a*3],y-P[a*3+1],z-P[a*3+2]], nx=ab[1]*ac[2]-ab[2]*ac[1],ny=ab[2]*ac[0]-ab[0]*ac[2],nz=ab[0]*ac[1]-ab[1]*ac[0],nl=Math.sqrt(nx*nx+ny*ny+nz*nz); if(nl<1e-9) continue;
        const d00=dot(ab,ab),d01=dot(ab,ac),d11=dot(ac,ac),d20=dot(ap,ab),d21=dot(ap,ac),den=d00*d11-d01*d01||1e-9; let u=(d11*d20-d01*d21)/den,w=(d00*d21-d01*d20)/den,o=1-u-w; if(u<0||w<0||o<0){ u=Math.max(0,u);w=Math.max(0,w);o=Math.max(0,o); const k=1/(u+w+o); u*=k;w*=k;o*=k; }
        const px=P[a*3]*o+P[b*3]*u+P[c*3]*w-x,py=P[a*3+1]*o+P[b*3+1]*u+P[c*3+1]*w-y,pz=P[a*3+2]*o+P[b*3+2]*u+P[c*3+2]*w-z, f=(nx*N[v*3]+ny*N[v*3+1]+nz*N[v*3+2])/(nl*(Math.sqrt(N[v*3]**2+N[v*3+1]**2+N[v*3+2]**2)||1)); if(Math.abs(f)<.25) continue;
        const D=Math.sqrt(px*px+py*py+pz*pz), side=Math.sqrt(Math.max(0,D*D-((px*nx+py*ny+pz*nz)/nl)**2)); if(!best||D<best.D) best={D,side,t,u,w,s:Math.sign(f)}; }
      if(!best||best.side>.3) continue; const [a,b,c]=tris[best.t]; I.push(v); T.push(a,b,c); W.push(best.u,best.w,best.s,best.side); }
    return {I:Uint16Array.from(I),T:Uint32Array.from(T),W:Float32Array.from(W)}; }); }
  /* The reverse tie: each fabric point remembers the skin beneath it and how far off it sat, so clothes stretch over a growing body. */
  bindToBody(){ const H=Human,B=H.body[0]; if(!H.shell){ const m={np:H.NV,P:H.V0,Pq:B}, s=H.shell=Object.create(Garment.prototype); s.mesh=m; s.neutral=f=>f(); }
    this.neutral(()=>{ const V=this.V.slice(),N=this.mesh.N.slice(0,this.n*3), b=H.shell.bind(V,N,this.n), n=b.I.length,g=new Float32Array(n), P=H.V0; for(let i=0;i<n;i++){ const d=Garment.gap(V,P,b,i)[0]; g[i]=b.W[i*4+3]>.12?-9:clamp(d,.03,.13); } b.g=g; this.fb=b; }); }
  static gap(X,P,{I,T,W},i){ const a=T[i*3]*3,b=T[i*3+1]*3,c=T[i*3+2]*3,u=W[i*4],w=W[i*4+1],o=1-u-w,v=I[i]*3, ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2]; let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx; const l=W[i*4+2]/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1); nx*=l;ny*=l;nz*=l;
    return [(X[v]-P[a]*o-P[b]*u-P[c]*w)*nx+(X[v+1]-P[a+1]*o-P[b+1]*u-P[c+1]*w)*ny+(X[v+2]-P[a+2]*o-P[b+2]*u-P[c+2]*w)*nz,nx,ny,nz]; }
  /* the points of a skirt that hang free of the legs */
  skirtOf(){ if(this._sk!==undefined) return this._sk; const {n,ref}=this, named=/^(Shift dress|Full-skirt dress|Halter gown|Kimono|Monk robe|Blouse and skirt)$/.test(this.e.l); let s=null; if(!this.e.metal&&this.e.l!=='Cyborg suit') this.neutral(()=>{ const V=this.V; s=new Uint8Array(n); let low=0,hit=0; for(let i=0;i<n;i++) if(V[i*3+1]<1.2){ low++; for(let j=0;j<3;j++){ const r=ref[i*3+j]; if(r>=18002&&r<18722){ hit++; break; } } } if(!named&&hit<=low*.3){ s=null; return; } for(let i=0;i<n;i++) if(V[i*3+1]<1.7&&Math.abs(V[i*3])<2.6+(1.7-V[i*3+1])*.35) s[i]=1; }); return this._sk=s; }
  /* even out a set of points along the weave, seams kept shut */
  even(on,k){ if(!this.nb){ const q=this.mesh.qv,m=this.neutral(()=>{ const V=this.V,at=new Map(),id=new Int32Array(this.n); for(let i=0;i<this.n;i++){ const c=[0,1,2].map(j=>Math.round(V[i*3+j]*300)).join(); if(!at.has(c)) at.set(c,i); id[i]=at.get(c); } return id; }), nb=Array.from({length:this.n},()=>new Set()); for(let f=0;f<q.length;f+=4) for(let j=0;j<4;j++){ const a=m[q[f+j]],b=m[q[f+(j+1)%4]]; if(a!==b){ nb[a].add(b); nb[b].add(a); } } this.nb=nb.map(x=>[...x]); this.same=m; }
    const V=this.V,nb=this.nb,m=this.same,O=new Float32Array(V.length); for(let t=0;t<k;t++){ O.set(V); for(let i=0;i<this.n;i++){ if(m[i]!==i||!on[i]||nb[i].length<4) continue; for(let c=0;c<3;c++){ let a=0; for(const j of nb[i]) a+=O[j*3+c]; V[i*3+c]=O[i*3+c]*.5+a/nb[i].length*.5; } } } for(let i=0;i<this.n;i++) if(on[i]&&m[i]!==i) for(let c=0;c<3;c++) V[i*3+c]=V[m[i]*3+c]; }
  stretch(P){ const b=this.fb,V=this.V,on=Poses.now&&this.held; if(!b) return; for(let i=0,n=b.I.length;i<n;i++){ const g=b.g[i]; if(g<-1||on&&on[b.I[i]]) continue; const [d,x,y,z]=Garment.gap(V,P,b,i); if(d<g){ const k=g-d,v=b.I[i]*3; V[v]+=x*k;V[v+1]+=y*k;V[v+2]+=z*k; } } this.mesh.update(V); }
  tuck(X,B,gap=.045){
    const P=this.mesh.P,{I,T,W}=B; for(let i=0,n=I.length;i<n;i++){ const a=T[i*3]*3,b=T[i*3+1]*3,c=T[i*3+2]*3,u=W[i*4],w=W[i*4+1],s=W[i*4+2],side=W[i*4+3],o=1-u-w,v=I[i]*3;
      const ux=P[b]-P[a],uy=P[b+1]-P[a+1],uz=P[b+2]-P[a+2],vx=P[c]-P[a],vy=P[c+1]-P[a+1],vz=P[c+2]-P[a+2]; let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx; const l=s/(Math.sqrt(nx*nx+ny*ny+nz*nz)||1); nx*=l;ny*=l;nz*=l;
      const d=(X[v]-P[a]*o-P[b]*u-P[c]*w)*nx+(X[v+1]-P[a+1]*o-P[b+1]*u-P[c+1]*w)*ny+(X[v+2]-P[a+2]*o-P[b+2]*u-P[c+2]*w)*nz+gap-side*1.6; // beyond an edge the limit eases off
      if(d>0&&(side<.02||d<.5)){ X[v]-=nx*d;X[v+1]-=ny*d;X[v+2]-=nz*d; } } }
  fit(loose=0,xf=null){ const X=Poses.now&&Human.VM!==Human.VI&&this.e.c&&/^(outfit|bottom)$/.test(this.e.c)?this.X??=new Float32Array(this.n*3):null;
    const {R,VM}=Human, {n,ref,w,of,V,e}=this, S=[0,1,2].map(c=>Math.abs(R[e.sc[c][0]*3+c]-R[e.sc[c][1]*3+c])/e.sc[c][2]*(1+loose));
    for(let i=0;i<n;i++){ const o=i*3, a=ref[o],b=ref[o+1],c=ref[o+2], wa=w[o],wb=w[o+1],wc=w[o+2];
      let x=R[a*3]*wa+R[b*3]*wb+R[c*3]*wc+of[o]*S[0], y=R[a*3+1]*wa+R[b*3+1]*wb+R[c*3+1]*wc+of[o+1]*S[1], z=R[a*3+2]*wa+R[b*3+2]*wb+R[c*3+2]*wc+of[o+2]*S[2];
      if(xf){ [x,y,z]=xf(x,y,z); }
      if(X){ X[o]=x;X[o+1]=y;X[o+2]=z; }
      let ka=clamp(wa,0,1),kb=clamp(wb,0,1),kc=clamp(wc,0,1); const s=1/(ka+kb+kc||1); ka*=s;kb*=s;kc*=s; const A=a*12,B=b*12,C=c*12;
      for(let r=0;r<3;r++){ const q=r*4; V[o+r]=(VM[A+q]*ka+VM[B+q]*kb+VM[C+q]*kc)*x+(VM[A+q+1]*ka+VM[B+q+1]*kb+VM[C+q+1]*kc)*y+(VM[A+q+2]*ka+VM[B+q+2]*kb+VM[C+q+2]*kc)*z+VM[A+q+3]*ka+VM[B+q+3]*kb+VM[C+q+3]*kc; }
    }
    this.mesh.update(V);
  }
}

/* ============================================================
   MATERIALS: skin compositor, subsurface skin, eyes, hair, cloth
   ============================================================ */
const GLSL_NOISE=`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec2 h22(vec2 p){ float n=h21(p); return vec2(n,h21(p+n+17.17)); }
// whole-number hash: every graphics chip gives the same value on both sides of a cell, so no lines appear between cells
float ih(ivec3 c){ uvec3 u=uvec3(c); uint n=u.x*1597334677u^u.y*3812015801u^u.z*2798796415u; n^=n>>15; n*=2246822519u; n^=n>>13; n*=3266489917u; n^=n>>16; return float(n>>8)*(1./16777216.); }
float vn(vec2 p){ vec2 c=floor(p),f=p-c; ivec3 i=ivec3(ivec2(c),0); f=f*f*(3.-2.*f); return mix(mix(ih(i),ih(i+ivec3(1,0,0)),f.x),mix(ih(i+ivec3(0,1,0)),ih(i+ivec3(1,1,0)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+7.1; a*=.5; } return s; }
vec3 voro(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.,id=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=h22(i+g); float d=length(g+o*.8+.1-f); if(d<a){b=a;a=d;id=h21(i+g+3.3);} else if(d<b) b=d; } return vec3(a,b,id); }
`;
/* The compositor paints every skin layer into one albedo+roughness map and one normal+mask map.
   It only runs when a skin setting changes, so layering is free while rendering. */
const Skin={
  size:2048,
  /* the photo sources each skin needs; the others arrive when a slider first calls for them */
  have:{f0:1}, lacking(){ const a=clamp((looks()-30)/50,0,1),g=S.gender,h=this.have, L=[]; if(g>0&&a<1&&!h.m0) L.push('m0'); if(a>0&&g<1&&!h.fo) L.push('fo'); if(a>0&&g>0&&!h.mo) L.push('mo'); if(S.tatType>0&&S.tatOp>0){ if(S.tatType<4&&!h.mTat) L.push('mTat'); if(S.tatType===4&&!h.mTat2) L.push('mTat2'); } if(S.scar>0&&!h.scar) L.push('scar'); return L; },
  async ready(){ await Promise.all(this.lacking().map(async k=>{ const t=await Pack.texture(Pack.H.tex[k],false); if(k==='scar') t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping; this.U['t_'+k].value=t; this.have[k]=1; this.sigA=this.sigB=null; Pack.drop([Pack.H.tex[k]]); })); },
  async init(H){
    const T=H.tex, tx=(k,m=true)=>Pack.texture(T[k],false,m), U=this.U={};
    const names=['f0','m0','fo','mo','mFace','mHair','mTat','mTat2','nrm','scar','mIsl'], none=new THREE.DataTexture(new Uint8Array([128,128,128,255]),1,1), clear=new THREE.DataTexture(new Uint8Array(4),1,1), ts=await Promise.all(names.map(k=>/^(m0|fo|mo)$/.test(k)?none:/^(mTat|mTat2|scar)$/.test(k)?clear:tx(k))); none.needsUpdate=clear.needsUpdate=true;
    names.forEach((k,i)=>{ if(k==='mFace') ts[i].wrapS=ts[i].wrapT=THREE.ClampToEdgeWrapping; U['t_'+k]={value:ts[i]}; });
    for(const k of ['f0','m0','fo','mo']) U['u_'+k]={value:new THREE.Vector3(...H.mean[k])};
    const f=['gender','age','contrast','redness','warmth','freckles','freckleSize','moles','eyeDark','tan','pores','wrinkles','muscle','vitiligo','veins','scales','scar','stubble','stubbleCover','scalp','lipOp','lipGloss','shadowOp','linerOp','blushOp','paintOp','tatOp','tatGlow','rough','paintType','tatType','paintMetal','dirt','creases'];
    for(const k of f) U[k]={value:0}; U.uLB={value:0}; U.uOff={value:new THREE.Vector3(0,0,1)};
    for(const k of ['tone','stubbleC','scalpC','lipC','shadowC','linerC','blushC','paintC','tatC','freckleC']) U[k]={value:new THREE.Color()};
    const opt={type:THREE.UnsignedByteType,format:THREE.RGBAFormat,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter,magFilter:THREE.LinearFilter,depthBuffer:false,anisotropy:8,wrapS:THREE.RepeatWrapping,wrapT:THREE.RepeatWrapping};
    this.A=new THREE.WebGLRenderTarget(this.size,this.size,opt); this.B=new THREE.WebGLRenderTarget(this.size,this.size,opt);
    // the face fills only a quarter of the body map's width, so it also gets a map of its own with sixteen times the texels
    const of={...opt,wrapS:THREE.ClampToEdgeWrapping,wrapT:THREE.ClampToEdgeWrapping}; this.FA=new THREE.WebGLRenderTarget(this.size,this.size,of); this.FB=new THREE.WebGLRenderTarget(this.size,this.size,of);
    const decl=Object.entries(U).map(([k,u])=>'uniform '+(k.startsWith('t_')?'sampler2D ':u.value.isVector3||u.value.isColor?'vec3 ':'float ')+k+';').join('\n');
    const common=`precision highp float; varying vec2 vUv;\n${decl}\n${GLSL_NOISE}
    vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
    float gate(float x,float a){ return smoothstep(a-.02,a+.02,x); }
    vec4 face(){ vec2 p=(vUv-vec2(.75,.37598))/.25; if(p.x<0.||p.y<0.||p.x>1.||p.y>1.) return vec4(0); return vec4(texture2D(t_mFace,p).rgb,1.); }
    vec2 smth(vec2 uv){ if(uLB<.5) return uv; vec2 p=uv*2048.+.5,i=floor(p),f=fract(p); f=mix(f,f*f*f*(f*(f*6.-15.)+10.),.75); return (i+f-.5)/2048.; } // rounder magnification than plain bilinear
    vec3 base(vec2 uv,float lod){ if(lod<.5) uv=smth(uv); else lod+=uLB; vec3 y=mix(lin(texture2D(t_f0,uv,lod).rgb)/u_f0,lin(texture2D(t_m0,uv,lod).rgb)/u_m0,gender), o=mix(lin(texture2D(t_fo,uv,lod).rgb)/u_fo,lin(texture2D(t_mo,uv,lod).rgb)/u_mo,gender); return mix(y,o,age); }
    vec2 fc(){ return vec2((vUv.y-.517)/.075,(vUv.x-.859)/.075); } // face space: x across, y down
    float isHead(){ return step(.5,texture2D(t_mIsl,vUv,-4.).r); }
    float hairDots(vec2 uv,float f,float len){ vec2 p=uv*f; p.y*=len; p+=vn(uv*90.)*1.5; vec3 v=voro(p); return smoothstep(.42,.12,v.x)*(.55+.45*v.z); }
    float beardMask(){ float m=texture2D(t_mHair,vUv).g*isHead(); vec2 p=fc(); m*=1.-texture2D(t_mFace,(vUv-vec2(.75,.37598))/.25).r*face().a; m*=smoothstep(1.05-stubbleCover,1.45-stubbleCover*1.15,length(vec2(0.,p.y-.1))+.35*(1.-smoothstep(.3,1.3,abs(p.x)))+.15); return clamp(m,0.,1.); }
    float tattoo(){ float t=0.; vec4 k=texture2D(t_mTat,vUv); vec2 p;
      if(tatType<.5) return 0.; else if(tatType<1.5) t=smoothstep(.1,.42,k.r); else if(tatType<2.5) t=k.g*(1.-step(.995,vUv.x)); else if(tatType<3.5) t=k.b; else if(tatType<4.5) t=texture2D(t_mTat2,vUv).r;
      else { p=vUv*46.; vec2 i=floor(p),f=fract(p); if(h21(i)>.5) f.x=1.-f.x; float d=min(abs(length(f)-.5),abs(length(f-1.)-.5)); t=smoothstep(.07,.03,d)*step(.35,vn(vUv*9.+3.)); vec3 v=voro(p*.5); t=max(t,smoothstep(.12,.06,v.x)*step(.7,v.z)); }
      return t; }
    // forehead furrows and crow's feet
    float crease(vec2 uv){ vec2 p=vec2((uv.y-.517)/.075,(uv.x-.859)/.075); float s=0.,x=abs(p.x); for(int i=0;i<3;i++){ float k=float(i), y=-.8-.155*k+.055*cos(p.x*2.1+k*1.7)+.07*(vn(vec2(p.x*2.3+k*9.,k))-.5)-.05*x; float a=smoothstep(1.02-.1*k,.55-.08*k,x)*mix(.35,1.,smoothstep(.25,.6,vn(vec2(p.x*2.6+k*5.,3.+k)))); s+=1.35*a*exp(-pow((p.y-y)/.02,2.)); }
      vec2 q=vec2(x-1.0,p.y+.42); for(int i=0;i<3;i++){ float k=float(i)-1.; float y=k*(.07+q.x*.42)+.02*sin(q.x*9.+k); s+=.75*exp(-pow((q.y-y)/.018,2.))*smoothstep(.0,.08,q.x)*smoothstep(.42,.12,q.x); } return s; }
    float paint(){ vec2 p=fc(); float n=(fbm(vUv*vec2(160.,60.))-.5)*.28, h=isHead(), e=.05;
      if(paintType<.5) return 0.; float x=abs(p.x);
      if(paintType<1.5) return h*smoothstep(.27,.2,abs(p.y+.44)+n*.5)*smoothstep(1.5,1.2,x+n);
      if(paintType<2.5){ float a=smoothstep(.075,.045,abs(p.y-.02-x*.12)+n*.2), b=smoothstep(.075,.045,abs(p.y-.24-x*.12)+n*.2); return h*max(a,b)*smoothstep(.34,.4,x+n*.3)*smoothstep(1.25,1.1,x+n*.4); }
      if(paintType<3.5) return h*smoothstep(e,-e,p.x+n*.15)*smoothstep(-2.2,-1.6,p.y+n)*smoothstep(1.75,1.5,p.y);
      if(paintType<4.5) return h*smoothstep(.1,.07,x+n*.12)*smoothstep(-2.,-1.5,p.y+n)*smoothstep(1.6,1.4,p.y);
      if(paintType<5.5) return h*smoothstep(.085*(1.25-p.y*.7),.05*(1.25-p.y*.7),abs(x-.5)+n*.1)*smoothstep(-.4,-.3,p.y)*smoothstep(1.25,.7,p.y+n);
      if(paintType<6.5){ float s=smoothstep(.34,.28,length(vec2((x-.52)*.9,p.y+.42))+n*.2); s=max(s,smoothstep(.12,.08,length(vec2(x*1.4,p.y-.12)))); float m=smoothstep(.055,.03,abs(fract(p.x*5.+.5)-.5)*.2)*smoothstep(.2,.14,abs(p.y-.68)); m=max(m,smoothstep(.035,.02,abs(p.y-.68))*smoothstep(1.,.8,x)); return h*max(s,m); }
      return h*smoothstep(-2.4,-1.8,p.y+n)*smoothstep(2.,1.6,p.y)*smoothstep(1.75,1.4,x+n*.4); }
    float scaleH(out float id){ vec2 p=vUv*vec2(92.,92.); vec3 v=voro(p); id=v.z; return smoothstep(0.,.32,v.y-v.x); }
    `;
    const fa=common+`void main(){
      vec3 b=base(vUv,0.), bl=base(vUv,5.); vec4 F=face(); vec3 H=texture2D(t_mHair,vUv).rgb; vec2 p=fc(); float hd=isHead();
      float inMouth=texture2D(t_mIsl,vUv,-4.).g;
      vec3 lf=base(vUv,8.); b*=pow(max(lf,.05),vec3(-.85)); vec2 ep=(vUv-vec2(.75,.37598))/.25; vec3 em=texture2D(t_mFace,clamp(ep,0.,1.),5.2+uLB).rgb*F.a; float el=clamp((em.g+em.b)*4.5,0.,1.); b=mix(b,vec3(dot(b,vec3(.4,.45,.15))),el*.8); vec3 d=pow(max(b,.02),vec3(contrast)); vec3 c=tone*d;
      float lum=dot(tone,vec3(.3,.59,.11));
      c*=mix(vec3(1.),vec3(1.1,1.,.8),max(warmth,0.))*mix(vec3(1.),vec3(1.02,.95,1.16),max(-warmth,0.));
      c*=mix(vec3(1.),vec3(.78,.62,.5),tan*(.75+.25*fbm(vUv*9.)));
      // flush: cheeks, nose tip, ears, knuckles, knees follow blood supply in the photo source
      float fl=clamp((bl.r/(bl.g+.001)-1.02)*2.2,0.,1.)*mix(.55,1.,hd)+H.r*.8*hd+smoothstep(.3,.05,length(p-vec2(0.,.1)))*.7*hd;
      c=mix(c,c*vec3(1.12,.72,.68),clamp(fl*redness*(1.-el),0.,1.)*(.8+.4*fbm(vUv*70.)));
      c*=1.+(fbm(vUv*55.)-.47)*.13*vec3(.8,1.1,1.2)*contrast; c*=1.+(fbm(vUv*230.)-.47)*.2*vec3(.75,1.,1.05)*contrast;               // blotchy melanin variation
      c=mix(c,c*vec3(.66,.5,.56),eyeDark*smoothstep(.42,.12,length(vec2((abs(p.x)-.5)*.85,(p.y+.33)*1.35)))*hd);
      if(vitiligo>.001){ float v=smoothstep(.62-vitiligo*.3,.64-vitiligo*.3,fbm(vUv*8.+3.)+.25*(fbm(vUv*40.)-.5)); c=mix(c,vec3(.83,.62,.53)*d,v); }
      if(freckles>.001){ vec3 v=voro(vUv*mix(420.,190.,freckleSize)); vec3 v2=voro(vUv*mix(260.,130.,freckleSize)+9.);
        float r=max(smoothstep(.34*v.z,.12*v.z,v.x),smoothstep(.3*v2.z,.1*v2.z,v2.x)*.8), m=hd*smoothstep(1.7,.25,length(p*vec2(.85,1.)-vec2(0.,-.1)))+.55*(1.-hd)*smoothstep(.32,.02,vUv.y)*step(vUv.x,.77); r*=smoothstep(.25,.6,fbm(vUv*30.)+freckles*.4); c=mix(c,c*freckleC,clamp(r*m*freckles*1.3,0.,.85)); }
      if(moles>.001){ vec3 v=voro(vUv*38.+5.7); float r=smoothstep(.055,.035,v.x)*step(1.-moles*.45,v.z); c=mix(c,c*vec3(.3,.2,.17),r*.9); }
      if(veins>.001){ float n=abs(fbm(vUv*13.+vec2(fbm(vUv*7.)*2.))-.48); c=mix(c,c*vec3(.55,.68,.95),smoothstep(.022,.004,n)*veins*(1.-hd*.6)); }
      if(scales>.001){ float id,s=scaleH(id); c*=mix(1.,mix(.42,1.08+id*.25,s),scales); }
      if(uLB>.5){ // detail only the face map can hold: fine mottling, tiny capillaries, darker pore mouths over nose and cheeks
        c*=1.+(fbm(vUv*760.)-.47)*.2*vec3(.7,1.,1.05)*contrast; c*=1.+(vn(vUv*2600.)-.5)*.09*contrast;
        float cz=smoothstep(1.15,.2,length(p*vec2(.8,1.)-vec2(0.,.12)))*(1.-smoothstep(.05,.3,F.r+F.g+F.b)); vec3 pv=voro(vUv*1050.); c*=1.-.2*cz*smoothstep(.3,.06,pv.x)*step(.35,pv.z)*clamp(pores,0.,1.);
        float cap=abs(fbm(vUv*vec2(210.,250.)+fbm(vUv*90.)*3.)-.47); c=mix(c,c*vec3(1.06,.78,.76),smoothstep(.02,.0,cap)*cz*.35*clamp(redness*1.6,0.,1.)); }
      float rough=.66+(fbm(vUv*140.)-.5)*.12; if(uLB>.5) rough+=(fbm(vUv*620.)-.47)*.16; rough-=.07*hd*smoothstep(.55,.0,abs(p.x))*smoothstep(1.2,-.3,p.y); rough=mix(rough,rough+.08,age);
      // shaved hair
      float bm=beardMask(); float sd=hairDots(vUv,760.,.62); c=mix(c,mix(c,stubbleC,.36),bm*stubble*.95); c=mix(c,stubbleC*.7,sd*bm*clamp(stubble*1.25,0.,1.)*.85);
      float sc=H.b*hd; c=mix(c,mix(c,scalpC,.45+.55*max(0.,scalp-1.)),sc*min(scalp,1.)); c=mix(c,scalpC*.7,hairDots(vUv+.37,820.,.6)*sc*min(scalp,1.05)*.9); if(creases>.001) c*=1.-min(.55,crease(vUv)*.3*creases)*hd;
      // lips and makeup
      float lp=F.r; c=mix(c,c*vec3(1.05,.78,.78),lp*.25); rough=mix(rough,.36,lp*.7);
      float dl=clamp(dot(b,vec3(.4)),.5,1.25);
      c=mix(c,blushC*(.75+.35*dl),clamp(H.r*hd*blushOp*.72,0.,1.));
      float sh=F.g; c=mix(c,shadowC*(.6+.4*dl),clamp(sh*shadowOp,0.,1.)); c=mix(c,linerC,clamp(smoothstep(.25,.8,F.b)*linerOp,0.,1.));
      c=mix(c,lipC*(.55+.5*dl)*(.9+.2*fbm(vUv*vec2(200.,900.))),clamp(lp*lipOp,0.,1.)); rough=mix(rough,mix(.5,.13,lipGloss),lp);
      if(scar>.001){ vec2 q=(vUv-vec2(.75,.37598))/.25; vec3 s=(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.)?texture2D(t_scar,q).rgb*2.-1.:vec3(0,0,1); float a=smoothstep(.18,.55,length(s.xy))*smoothstep(.17,.08,distance(q,vec2(.42,.25))); c=mix(c,c*vec3(1.12,.72,.7),a*scar); rough=mix(rough,.34,a*scar*.6); }
      float t=tattoo(); c=mix(c,mix(tatC*.9+c*.1,c*tatC,.35),t*tatOp*.92*(.85+.15*vn(vUv*900.)));
      float pt=paint()*paintOp; c=mix(c,paintC*(.82+.18*dl),pt*(.93+.07*vn(vUv*700.))); rough=mix(rough,mix(.62,.24,paintMetal),pt);
      if(dirt>.001){ float n=smoothstep(.42,.75,fbm(vUv*14.)*.75+fbm(vUv*70.)*.35); c=mix(c,vec3(.09,.06,.04),n*dirt*.8); rough=mix(rough,.85,n*dirt); }
      if(inMouth>.5){ c=vec3(.36,.08,.07)*d/max(dot(d,vec3(.33)),.3)*.9; rough=.28; }
      gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),clamp(rough+rough_adj(),.08,1.)); }`.replace('void main','float rough_adj(){ return rough; }\nvoid main');
    const fb=common+`
    float Lm(vec2 u,float l){ vec3 c=base(u,l); return dot(c,vec3(.45,.4,.15)); }
    float hgt(vec2 u){ float a=Lm(u,0.),b=Lm(u,3.6); return clamp(a-b,-.25,.12); }
    void main(){ vec2 px=vec2(1./2048.,0.); vec4 F=face(); float hd=isHead();
      vec3 n=texture2D(t_nrm,vUv).rgb*2.-1.; n.y=-n.y; // texture space here has v pointing down
      float mu=mix(muscle,1.,hd); vec2 g=n.xy*mu;
      float hx=hgt(vUv+px.xy)-hgt(vUv-px.xy), hy=hgt(vUv+px.yx)-hgt(vUv-px.yx); g-=vec2(hx,hy)*(wrinkles*2.4)*mix(1.,1.5,age);
      if(creases>.001&&hd>.5) g+=vec2(crease(vUv+px.xy)-crease(vUv-px.xy),crease(vUv+px.yx)-crease(vUv-px.yx))*.62*creases;
      if(scales>.001){ float i; vec2 o=vUv; float e=.0009; vec2 s0=o; float a0=scaleH(i); vec3 va=voro((o+vec2(e,0.))*92.),vb=voro((o+vec2(0.,e))*92.); g-=vec2(smoothstep(0.,.32,va.y-va.x)-a0,smoothstep(0.,.32,vb.y-vb.x)-a0)*3.2*scales; }
      if(scar>.001){ vec2 q=(vUv-vec2(.75,.37598))/.25; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec3 s=texture2D(t_scar,q).rgb*2.-1.; g+=vec2(s.x,-s.y)*scar*1.5*smoothstep(.2,.08,distance(q,vec2(.42,.25))); } }
      float bm=beardMask()*stubble; if(bm>.01){ float a=hairDots(vUv,760.,.62); g-=vec2(hairDots(vUv+px.xy,760.,.62)-a,hairDots(vUv+px.yx,760.,.62)-a)*bm*.8; }
      if(uLB>.5){ // lip creases run up and down the lips; pores and the finest lines sit in the skin around them
        float lp=smoothstep(.15,.7,F.r); vec2 e=vec2(1./8192.,0.); float w=1.-smoothstep(.05,.3,F.r+F.g+F.b);
        #define LH(q) (fbm(vec2(q.x*230.+vn(q*60.)*3.,q.y*1500.))*.75+vn(vec2(q.x*420.,q.y*2900.))*.25)
        g+=vec2(LH((vUv+e.xy))-LH((vUv-e.xy)),LH((vUv+e.yx))-LH((vUv-e.yx)))*lp*1.05;
        #define SH(q) (fbm(q*820.)*.6+fbm(q.yx*vec2(1500.,640.))*.4)
        g+=vec2(SH((vUv+e.xy))-SH((vUv-e.xy)),SH((vUv+e.yx))-SH((vUv-e.yx)))*w*hd*.3*(.6+.6*age+.5*wrinkles); }
      float t=tattoo()*tatOp*tatGlow, m=paint()*paintOp*paintMetal;
      gl_FragColor=vec4(clamp(g,-1.,1.)*.5+.5,t,m); }`;
    const mk=f=>new THREE.ShaderMaterial({uniforms:U,vertexShader:'varying vec2 vUv; uniform vec3 uOff; void main(){ vUv=uOff.xy+uv*uOff.z; gl_Position=vec4(position.xy,0.,1.); }',fragmentShader:f,depthTest:false,depthWrite:false});
    this.qa=new FullScreenQuad(mk(fa)); this.qb=new FullScreenQuad(mk(fb));
  },
  /* Only what changed is repainted: relief waits for a setting that shapes it, and while a slider moves in a
     close-up the body map waits for release. */
  relief:['gender','age','muscle','wrinkles','creases','scales','scar','stubble','stubbleCover','tatType','tatOp','tatGlow','paintType','paintOp','paintMetal'],
  render(r,quick){ const o=r.getRenderTarget(), U=this.U, v=k=>{ const x=U[k].value; return x.isColor?x.getHex()+','+x.r.toFixed(4):x; }, keys=this.keys=this.keys||Object.keys(U).filter(k=>!/^(t_|u_|uLB|uOff)/.test(k)), a=keys.map(v).join(), b=this.relief.map(v).join();
    const face=on=>{ U.uLB.value=on?2:0; U.uOff.value.set(on?.75:0,on?.37598:0,on?.25:1); }, go=(t,q)=>{ r.setRenderTarget(t); q.render(r); };
    const near=quick&&Cam.span<.5&&Cam.view!=='hand'&&Cam.view!=='feet'; this.dA=this.dA||a!==this.sigA; this.dB=this.dB||b!==this.sigB;
    if(a!==this.sigA||b!==this.sigB){ face(1); if(a!==this.sigA) go(this.FA,this.qa); if(b!==this.sigB) go(this.FB,this.qb); this.sigA=a; this.sigB=b; }
    if(!near){ face(0); if(this.dA) go(this.A,this.qa); if(this.dB) go(this.B,this.qb); this.dA=this.dB=false; }
    r.setRenderTarget(o); }
};

/* tiling micro-structure: pores for skin, weave for cloth (RG normal, B height) */
function microTexture(kind,S=512){
  const h=new Float32Array(S*S), rnd=(s=>()=>(s=Math.imul(s^s>>>15,2246822519)+0x9E3779B9|0,((s^s>>>13)>>>0)/4294967296))(kind.length*7919);
  if(kind==='pores'){ for(let i=0;i<2600;i++){ const cx=rnd()*S,cy=rnd()*S,r=2.2+rnd()*3.4,d=.4+rnd()*.6; for(let y=-7;y<=7;y++)for(let x=-7;x<=7;x++){ const q=Math.hypot(x,y)/r; if(q<1.6) h[((cy+y|0)+S)%S*S+((cx+x|0)+S)%S]-=d*Math.exp(-q*q*2.2); } }
    for(let i=0;i<1500;i++){ let x=rnd()*S,y=rnd()*S; const a=(rnd()<.5?.9:-.75)+(rnd()-.5)*.5; for(let k=0;k<22;k++){ h[((y|0)+S)%S*S+((x|0)+S)%S]-=.3; x+=Math.cos(a);y+=Math.sin(a); } } }
  else { const W=Array.from({length:S/4},()=>rnd()*.34-.17), sl=(k,q)=>{ const a=W[(k*7+(q>>4)*3)%W.length],b=W[(k*7+((q>>4)+1)%(S>>4)*3)%W.length]; return lerp(a,b,(q&15)/16); }; for(let y=0;y<S;y++)for(let x=0;x<S;x++){ const p=x/8,q=y/8,o=((p|0)+(q|0))&1, u=p%1-.5,v=q%1-.5; h[y*S+x]=o?Math.sqrt(Math.max(0,.25-u*u))+.18*Math.cos(v*Math.PI):Math.sqrt(Math.max(0,.25-v*v))+.18*Math.cos(u*Math.PI); h[y*S+x]+=rnd()*.09+(o?sl(p|0,y):sl((q|0)+S/8,x)); } }
  const d=new Uint8Array(S*S*4), H=(x,y)=>h[((y+S)%S)*S+(x+S)%S], k=kind==='pores'?.55:1.1;
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){ const gx=(H(x+1,y)-H(x-1,y))*k,gy=(H(x,y+1)-H(x,y-1))*k,o=(y*S+x)*4; d[o]=clamp(128-gx*127,0,255); d[o+1]=clamp(128-gy*127,0,255); d[o+2]=clamp(200+H(x,y)*70,0,255); d[o+3]=255; }
  const t=new THREE.DataTexture(d,S,S); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t;
}
const rep=(s,a,b)=>{ if(!s.includes(a)) console.error('shader hook missing:',a); return s.replace(a,b); };
const TBN=`vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition); vec2 s0=dFdx(vUv),s1=dFdy(vUv); vec3 q1p=cross(q1,normal),q0p=cross(normal,q0); vec3 Tn=q1p*s0.x+q0p*s1.x, Bn=q1p*s0.y+q0p*s1.y; float dt=max(dot(Tn,Tn),dot(Bn,Bn)); float iv=dt==0.?0.:inversesqrt(dt);`;
/* diffuse wrap per colour channel = cheap pre-integrated subsurface scattering, with a red-shifted shadow edge */
function sssChunks(fs){
  fs=rep(fs,'#include <lights_physical_pars_fragment>',THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );',`
    vec3 sN=normalize(mix(geometryNormal,gSmoothN,.6)); float nS=dot(sN,directLight.direction), nD=dot(geometryNormal,directLight.direction);
    vec3 w=vec3(.42,.16,.07)*uSSS; vec3 nl=vec3(mix(nD,nS,.8*min(uSSS,1.)),mix(nD,nS,.4*min(uSSS,1.)),mix(nD,nS,.15*min(uSSS,1.)));
    vec3 df=clamp((nl+w)/(1.+w),0.,1.); df=df*df*(1.+w*.35)/(df+.12)*1.05;
    float back=pow(clamp(dot(geometryViewDir,-normalize(directLight.direction+geometryNormal*.35)),0.,1.),4.)*uThin;
    if(uSSS>.01){ vec3 hv=normalize(directLight.direction+geometryViewDir); float oh=max(dot(geometryNormal,hv),0.), of=.04+.96*pow(1.-max(dot(geometryViewDir,hv),0.),5.); float a2=max(material.roughness*.5,.16); a2*=a2; a2*=a2; float dn=oh*oh*(a2-1.)+1.; reflectedLight.directSpecular+=irradiance*of*a2/(dn*dn)*.02; }
    reflectedLight.directDiffuse += (df+back*vec3(1.,.22,.1))*directLight.color*BRDF_Lambert(material.diffuseColor);`));
  fs=rep(fs,'#include <lights_fragment_begin>',THREE.ShaderChunk.lights_fragment_begin.replace(/directLight\.color \*= \( directLight\.visible && receiveShadow \) \? (getShadow\([^;]*\)) : 1\.0;/g,'if(directLight.visible&&receiveShadow){ float shd=$1; directLight.color*=mix(vec3(shd),vec3(pow(shd,.55),shd,shd*shd*.5+shd*.5),min(uSSS,1.)); }'));
  return fs.replace('void main() {','uniform float uSSS,uThin; vec3 gSmoothN;\nvoid main() {').replace('uniform float uSSS,uThin; vec3 gSmoothN;\n','').replace('#include <common>','#include <common>\nuniform float uSSS,uThin; vec3 gSmoothN;');
}
const Mats={
  pores:null,weave:null,
  /* strands across, length down: single hairs, small locks, larger locks */
  strands(){ if(this._st) return this._st; const W=1024,H=64,d=new Uint8Array(W*H*4); const lay=(c,n,m,sm)=>{ const g=Float32Array.from({length:n*m},Math.random), at=(x,y)=>g[(y%m)*n+x%n]; for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const u=x/W*n,v=y/H*m,i=u|0,j=v|0; let a=u-i,b=v-j; if(sm){a=a*a*(3-2*a);} b=b*b*(3-2*b); d[(y*W+x)*4+c]=255*lerp(lerp(at(i,j),at(i+1,j),a),lerp(at(i,j+1),at(i+1,j+1),a),b); } }; lay(0,512,6,0); lay(1,200,4,1); lay(2,64,3,1); lay(3,24,8,1);
    const t=this._st=new THREE.DataTexture(d,W,H); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; t.magFilter=THREE.LinearFilter; t.anisotropy=8; t.needsUpdate=true; return t; },
  skin(){
    const m=new THREE.MeshPhysicalMaterial({roughness:1,metalness:0,ior:1.4,specularIntensity:.55,sheen:.25,sheenRoughness:.72,sheenColor:0xffd9c4,clearcoat:.001,clearcoatRoughness:.25}); m.defines.USE_UV='';
    const u=m.userData.u={tA:{value:Skin.A.texture},tB:{value:Skin.B.texture},tFA:{value:Skin.FA.texture},tFB:{value:Skin.FB.texture},tP:{value:this.pores},uPores:{value:.5},uSSS:{value:1},uThin:{value:.25},uGlow:{value:0},uGlowC:{value:new THREE.Color()},uWet:{value:0}};
    m.onBeforeCompile=s=>{ Object.assign(s.uniforms,u); let f=s.fragmentShader;
      f=f.replace('#include <common>','#include <common>\nuniform sampler2D tA,tB,tFA,tFB,tP; uniform float uPores,uGlow,uWet; uniform vec3 uGlowC; vec4 sB;');
      f=rep(f,'#include <map_fragment>','vec4 sA=texture2D(tA,vUv); sB=texture2D(tB,vUv); { vec2 fu=(vUv-vec2(.75,.37598))/.25, fe=smoothstep(vec2(.5),vec2(.455),abs(fu-.5)); float fk=fe.x*fe.y; sA=mix(sA,texture2D(tFA,fu),fk); sB=mix(sB,texture2D(tFB,fu),fk); } vec3 po=texture2D(tP,vUv*10.5).rgb, po2=texture2D(tP,vUv*25.+.3).rgb; diffuseColor.rgb=sA.rgb*sA.rgb*mix(1.,.36+.42*po.b+.4*po2.b,uPores);');
      f=rep(f,'#include <roughnessmap_fragment>','float roughnessFactor=clamp(sA.a*mix(1.,.45,uWet)+(1.-po.b)*.25*uPores,.06,1.);');
      f=rep(f,'#include <metalnessmap_fragment>','float metalnessFactor=sB.a;');
      f=rep(f,'#include <normal_fragment_maps>',TBN+`gSmoothN=normal; vec2 nn=sB.rg*2.-1.; nn+=((po.rg-.5)*2.1+(po2.rg-.5)*2.3)*uPores; normal=normalize(normal*sqrt(max(.05,1.-dot(nn,nn)*.8))+(Tn*nn.x+Bn*nn.y)*iv*faceDirection);`);
      f=rep(f,'#include <emissivemap_fragment>','totalEmissiveRadiance+=uGlowC*sB.b*uGlow*6.;');
      // pores break the highlight into tiny glints; dry skin reflects far less of the room than plastic does
      f=rep(f,'#include <aomap_fragment>',`#include <aomap_fragment>
        float cav=smoothstep(.5,.84,po.b)*smoothstep(.52,.86,po2.b), dry=1.-uWet; cav=mix(1.,cav,min(uPores*1.3,1.)*(1.-sB.a));
        reflectedLight.directSpecular*=mix(1.,mix(.42,1.05,cav),dry); reflectedLight.indirectSpecular*=mix(1.,mix(.2,.78,cav),dry*(1.-sB.a));`);
      s.fragmentShader=sssChunks(f); };
    return m;
  },
  mouth(){ const m=new THREE.MeshPhysicalMaterial({color:0x8a3a38,roughness:.3,clearcoat:.6,clearcoatRoughness:.2}); return m; },
  eye(){
    const m=new THREE.MeshPhysicalMaterial({roughness:.35,ior:1.4,clearcoat:1,clearcoatRoughness:.02,specularIntensity:.4,envMapIntensity:.6});
    const u=m.userData.u={uGaze:{value:new THREE.Vector3(0,0,1)},uIn:{value:new THREE.Color()},uOut:{value:new THREE.Color()},uScl:{value:new THREE.Color()},uIris:{value:.5},uPupil:{value:.35},uShape:{value:0},uVein:{value:.2},uGlow:{value:0},uLimb:{value:.6},uSeed:{value:0},uSSS:{value:.5},uThin:{value:0},uFib:{value:1},uRow:{value:-1},tIr:Irises.tex};
    m.onBeforeCompile=s=>{ Object.assign(s.uniforms,u);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vD; varying vec3 vVo; uniform vec3 uGaze; uniform float uIris;').replace('#include <beginnormal_vertex>',`vec3 dir=normalize(position); float cg=acos(clamp(dot(dir,uGaze),-1.,1.)); float bk=smoothstep(uIris*1.18,uIris*.35,cg); vec3 tg=dir-uGaze*dot(dir,uGaze); vec3 objectNormal=normalize(dir+tg*.55*smoothstep(uIris*1.15,uIris*.8,cg));`).replace('#include <begin_vertex>',`vec3 transformed=position*(1.+.055*bk); vD=dir; vVo=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-transformed;`);
      let f=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vD,vVo; uniform vec3 uGaze,uIn,uOut,uScl; uniform float uIris,uPupil,uShape,uVein,uGlow,uLimb,uSeed,uFib,uRow; uniform sampler2D tIr; float irisM; vec3 irisC; ${GLSL_NOISE}`);
      f=rep(f,'#include <map_fragment>',`
        vec3 d=normalize(vD),g=normalize(uGaze),rt=normalize(cross(vec3(0,1,0),g)),up=cross(g,rt); float ci=acos(clamp(dot(d,g),-1.,1.))/uIris;
        vec3 v=normalize(vVo); vec2 p=vec2(dot(d,rt),dot(d,up))/sin(uIris); float vz=max(dot(v,g),.35); vec2 vp=vec2(dot(v,rt),dot(v,up))/vz;
        p-=vp*.2*(1.-smoothstep(.55,1.05,ci));                       // refraction through the cornea
        float r=length(p),an=atan(p.y,p.x);
        vec2 q=p; if(uShape>.5&&uShape<1.5) q=vec2(p.x*(3.1-uPupil*2.),p.y*.72); else if(uShape>1.5&&uShape<2.5) q=vec2(p.x*.62,p.y*(2.9-uPupil*1.6)); else if(uShape>2.5){ q=p*(1.+.34*cos(an*5.+1.57)); }
        float pr=length(q)-uPupil*(uShape<.5?1.:.95);
        float f1=vn(vec2(an*17.+uSeed+vn(vec2(an*5.,r*4.))*1.6,r*2.6)),f2=vn(vec2(an*46.+uSeed,r*5.5+2.)),f3=fbm(vec2(an*8.,r*7.)+uSeed);
        float t=smoothstep(uPupil*.9,1.02,r); vec3 ic=mix(uIn,uOut,smoothstep(.12,.62,t+(f1-.5)*.35));
        float col=smoothstep(.5,.0,abs(r-uPupil-.17)*5.); ic*=mix(1.,.42+.95*f1*(.55+.75*f2)+.35*f3,uFib); ic+=uIn*col*.22*f2;
        if(uRow>-.5){ float w=clamp((r-uPupil*.93)/(1.-uPupil*.93),0.,1.); ic=textureLod(tIr,vec2(an*.15915494,(uRow+(w*62.+1.)/64.)/13.),0.).rgb; ic=mix(vec3(dot(ic,vec3(.3,.59,.11))),ic,mix(.75,1.15,min(uFib,1.4)/1.4))*1.25; }
        ic*=1.-uLimb*(uRow>-.5?.6:.88)*smoothstep(.72,1.02,r+(f3-.5)*.08); ic*=.78+.75*smoothstep(.55,-.85,p.y)*(1.-smoothstep(.8,1.,r));
        ic=mix(vec3(.004),ic,smoothstep(-.015,.055,pr)); ic*=mix(1.,.72,smoothstep(.1,.02,abs(pr-.03)));
        vec3 sc=uScl; float ed=smoothstep(.55,1.45,ci*uIris*1.0); vec2 sp=vec2(d.x*sign(d.x+1e-5),d.y);
        float vei=smoothstep(.055,.0,abs(vn(vec2(an*9.+uSeed,ci*2.)+vn(d.xy*14.+uSeed)*1.3)-.5))*(.35+.65*vn(d.xy*24.)); sc=mix(sc,sc*vec3(.98,.42,.36),vei*ed*uVein); sc=mix(sc,sc*vec3(1.,.72,.66),ed*(.28+uVein*.35)); 
        irisM=1.-smoothstep(.94,1.07,ci+(f3-.5)*.05); irisC=ic; vec3 cc=mix(sc,ic,irisM);
        float occ=smoothstep(.72,.2,abs(d.y+.03))*(.55+.45*smoothstep(.95,.45,abs(d.x))); occ=mix(1.,occ,.75); occ*=mix(1.,.62,smoothstep(.12,.5,d.y));
        float cn=smoothstep(.3,.78,abs(d.x)); occ*=mix(1.,.55,cn*(1.-irisM)); cc=mix(cc,cc*vec3(1.,.8,.74),(cn*.7+smoothstep(.1,.45,abs(d.y))*.35)*(1.-irisM)); diffuseColor.rgb=cc*occ*mix(.5,1.,irisM);`);
      f=rep(f,'#include <roughnessmap_fragment>','float roughnessFactor=mix(.42,.6,irisM);');
      f=rep(f,'#include <normal_fragment_maps>','gSmoothN=normal;');
      f=rep(f,'#include <emissivemap_fragment>','totalEmissiveRadiance+=irisC*irisM*uGlow*7.;');
      s.fragmentShader=sssChunks(f); };
    return m;
  },
  hair(map,opts={}){
    const mk=soft=>{ const m=new THREE.MeshPhysicalMaterial({map,side:THREE.DoubleSide,roughness:.42,metalness:0,specularIntensity:.5,transparent:soft,depthWrite:!soft,alphaTest:map?(soft?.03:.5):0}); if(soft){ m.depthFunc=THREE.LessDepth; m.polygonOffset=true; m.polygonOffsetUnits=1; } else m.alphaToCoverage=!!map; /* hair already drawn solid is skipped by the depth test before it is shaded */ m.defines.USE_UV=''; return m; };
    const u={uCurl:{value:opts.curly||0},uSide:{value:opts.side?1:0},tSt:{value:this.strands()},uFade:{value:0},uRoot:{value:new THREE.Color()},uTip:{value:new THREE.Color()},uStreak:{value:new THREE.Color()},uStreakA:{value:0},uGrey:{value:0},uY:{value:new THREE.Vector2(1.7,1.4)},uShine:{value:.5},uBlend:{value:.5}};
    const patch=(m,soft)=>{ m.userData.u=u; if(soft) m.userData.key='soft'; m.onBeforeCompile=s=>{ Object.assign(s.uniforms,u);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vOp;').replace('#include <begin_vertex>','#include <begin_vertex>\nvOp=position;');
      let f=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec3 vOp; uniform vec3 uRoot,uTip,uStreak; uniform sampler2D tSt; uniform float uSide,uCurl,uStreakA,uGrey,uShine,uBlend,uFade; uniform vec2 uY; float hl,hs; vec3 hT; ${GLSL_NOISE}`);
      f=rep(f,'#include <map_fragment>',`${map?'vec4 tx=texture2D(map,vMapUv); hl=dot(tx.rgb,vec3(.333)); hl=pow(hl,.4545); diffuseColor.a*=tx.a;':'hl=.62;'} ${soft?'if(uFade<=0.&&(diffuseColor.a>.94||diffuseColor.a<.03)) discard; // the solid pass has already drawn these':''}

        float gy=clamp((uY.x-vOp.y)/max(uY.x-uY.y,.01),0.,1.); if(uFade>0.) diffuseColor.a*=smoothstep(.42,.6,gy/uFade+(vn(vec2(vOp.z*230.+vOp.x*60.,vOp.y*26.))*.6+vn(vec2(vOp.z*420.,vOp.y*70.))*.4-.5)*1.05); float hue=smoothstep(uBlend-.28,uBlend+.28,gy); vec3 hc=mix(uRoot,uTip,hue);
        if(uStreakA>.001){ float st=vn(vec2(${map?'vUv.x*60.':'vOp.x*900.'},${map?'vUv.y*1.5':'vOp.y*40.'})); hc=mix(hc,uStreak,smoothstep(1.-uStreakA*.75,1.05-uStreakA*.45,st)); }
        if(uGrey>.001){ float gs=vn(vec2(${map?'vUv.x*140.':'vOp.x*1700.'},2.+vOp.y*9.)); hc=mix(hc,vec3(.62,.61,.6)*(.7+.4*gs),clamp(uGrey+(gs-.5)*1.1*uGrey*(1.-uGrey)*2.,0.,1.)); }
        diffuseColor.rgb=hc*(.22+1.45*hl*hl+.25*hl); hs=.5;
        ${map?`{ vec2 hv=mix(vUv,vUv.yx,uSide), su=hv*vec2(3.1,1.7); su.x+=(texture2D(tSt,hv*vec2(2.3,.8)).a-.5)*.012; /* across, then along, the strands */ vec4 sm=texture2D(tSt,su); hs=dot(sm.rgb,vec3(.42,.34,.24)); hs=mix(clamp(.5+(hs-.5)*1.35,0.,1.),.5,uCurl); diffuseColor.rgb*=.42+1.16*hs; }`:''}`);
      // direction of the strands on screen, so light slides along them the way it does on real hair
      f=rep(f,'#include <normal_fragment_maps>',`#include <normal_fragment_maps>\n${map?TBN+`vec3 hA=mix(Bn,Tn,uSide)*iv,hB=mix(Tn,Bn,uSide)*iv; hT=normalize(hA+hB*(hs-.5)*.22+1e-5); normal=normalize(normal+hB*(hs-.5)*.75);`:'hT=normalize(cross(normal,vec3(1.,0.,0.))+1e-5);'}`);
      f=rep(f,'#include <lights_physical_pars_fragment>',THREE.ShaderChunk.lights_physical_pars_fragment.replace('reflectedLight.directSpecular += irradiance * BRDF_GGX_Multiscatter( directLight.direction, geometryViewDir, geometryNormal, material );','HAIRSPEC').replace(/reflectedLight\.directSpecular \+= irradiance \* BRDF_GGX[^;]*;/,'HAIRSPEC').replace('HAIRSPEC',`
        { vec3 hv=normalize(directLight.direction+geometryViewDir); float sf=(hs-.5)*.34; vec3 t1=normalize(hT+geometryNormal*(sf-.09)), t2=normalize(hT+geometryNormal*(sf+.13)); float c1=dot(t1,hv),c2=dot(t2,hv), s1=sqrt(max(0.,1.-c1*c1)),s2=sqrt(max(0.,1.-c2*c2));
          float wr=smoothstep(-.25,.45,dot(geometryNormal,directLight.direction)), rim=pow(1.-abs(dot(geometryNormal,geometryViewDir)),3.); vec3 tint=sqrt(max(material.diffuseColor,0.));
          reflectedLight.directSpecular+=directLight.color*wr*(1.-.75*uCurl)*(vec3(.05)*pow(s1,mix(50.,170.,uShine))*(.25+1.5*hs)+tint*material.diffuseColor*pow(s2,mix(10.,34.,uShine))*(.3+1.1*hs)*.55)*(.35+1.1*uShine);
          reflectedLight.directDiffuse+=directLight.color*material.diffuseColor*(.1*wr+.22*rim*pow(max(dot(-geometryViewDir,directLight.direction),0.),2.)); }`));
      f=rep(f,'#include <roughnessmap_fragment>','float roughnessFactor=clamp(mix(.88,.4,uShine)+(1.-hl)*.15,.3,1.);');
      f=rep(f,'#include <aomap_fragment>','#include <aomap_fragment>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular*(.25+1.1*hl*hl),diffuseColor.rgb*1.3+.07+.09*uShine); reflectedLight.indirectSpecular=min(reflectedLight.indirectSpecular*(.1+.55*hl*hl),diffuseColor.rgb*.35+.018); // light tints to the hair and can never flare');
      s.fragmentShader=f; }; return m; };
    return map?[patch(mk(false)),patch(mk(true),true)]:[patch(mk(false))];
  },
  /* how many decimetres of cloth one unit of its texture map covers, so threads are the same size on every garment */
  threads(geo){ const p=geo.attributes.aRE,u=geo.attributes.uv,ix=geo.index; if(!p||!ix) return 8; let A=0,B=0; for(let i=0;i<ix.count;i+=21){ const k=i-i%3,a=ix.getX(k),b=ix.getX(k+1),c=ix.getX(k+2), x1=p.getX(b)-p.getX(a),y1=p.getY(b)-p.getY(a),z1=p.getZ(b)-p.getZ(a),x2=p.getX(c)-p.getX(a),y2=p.getY(c)-p.getY(a),z2=p.getZ(c)-p.getZ(a); A+=Math.sqrt((y1*z2-z1*y2)**2+(z1*x2-x1*z2)**2+(x1*y2-y1*x2)**2); B+=Math.abs((u.getX(b)-u.getX(a))*(u.getY(c)-u.getY(a))-(u.getY(b)-u.getY(a))*(u.getX(c)-u.getX(a))); } return B>1e-9?clamp(Math.sqrt(A/B),1,80):8; },
  /* cut-out normals for hair, used only by ambient occlusion */
  cutNormal(map){ const m=new THREE.MeshNormalMaterial({side:THREE.DoubleSide}); m.onBeforeCompile=s=>{ s.uniforms.tH={value:map}; s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vHu;').replace('#include <begin_vertex>','#include <begin_vertex>\nvHu=uv;'); s.fragmentShader=s.fragmentShader.replace('void main() {','uniform sampler2D tH; varying vec2 vHu;\nvoid main() { if(texture2D(tH,vHu).a<.5) discard;'); }; m.userData.key='hairN'; return m; },
  cloth(g){
    const e=g.e, K=e.shell?Mask.KINDS[e.l]:null, soft=!e.bag&&!e.metal&&!e.mr&&!e.glass, drapes=!e.cut&&soft&&/^(top|bottom|outfit)$/.test(e.c)&&!/Bodice|Activewear/.test(e.l)?(g.nrm?['.3','.3']:/T-shirt|Polo|dress|gown/i.test(e.l)?['.8','.7']:['.5','.7']):null, yarn=soft&&(/^(top|bottom|outfit|utop|ubot|hat)$/.test(e.c)||e.shell&&!e.vc), sh=!!e.cut||!!e.bag, m=new THREE.MeshPhysicalMaterial({map:g.map||null,side:THREE.DoubleSide,roughness:.8,metalness:0,alphaTest:e.a?.4:0,sheen:.35,sheenRoughness:.5,sheenColor:0xffffff});
    if(e.glass){ m.transparent=true; m.alphaTest=0; m.roughness=.12; m.sheen=0; m.clearcoat=.6; m.side=THREE.DoubleSide; m.depthWrite=true; }
    if(g.nrm){ m.normalMap=g.nrm; m.normalScale.set(1,-1); } if(e.a&&!e.glass) m.alphaToCoverage=true;
    if(g.orm){ m.roughnessMap=m.metalnessMap=g.orm; m.roughness=1; m.metalness=1; }
    if(e.metal){ m.metalness=.75; m.roughness=.42; m.sheen=0; }
    m.defines.USE_UV=''; const col=new THREE.Color(e.col||'#ffffff'); if(e.col){ m.color.copy(col); e.avg=[col.r,col.g,col.b]; } if(e.gloss) m.roughness=.8-e.gloss*1.3; if(e.bag||e.vc) m.vertexColors=true; if(e.prop) m.envMapIntensity=1;
    if(!e.glass&&!e.metal&&e.c!=='shoes'&&!g.orm){ const l=dotLum(e.avg||[.5,.5,.5]); m.specularIntensity=.45; m.sheenColor.setScalar(clamp(.12+l*2.4,.12,1)); }
    const a=e.avg||[.5,.5,.5], C=(x,d)=>({value:new THREE.Color(x||d||'#000')}), u=m.userData.u={uYk:{value:yarn?this.threads(g.mesh.geo):1},uTint:{value:new THREE.Color()},uAmt:{value:0},uAvg:{value:Math.max(.004,dotLum(a))},uWeave:{value:.35},uW:{value:this.weave},uWs:{value:sh?150:e.c==='shoes'||e.c==='hat'?26:58},uLens:{value:1},uRadd:{value:0},
      uPat:{value:e.pat||0},uOwn:{value:e.pat||0},uC2:C(e.c2),uPs:{value:1},uTr:{value:new THREE.Vector4(e.tw||0,e.tc?1:0,e.topTrim?1:0,e.rib?1:0)},uTc:C(e.tc),uSd:{value:e.side||0},uSc:C(e.sdc),uFold:{value:e.fold||0},uDn:{value:e.denim?1:0},uRg:C(e.rag),uRa:{value:e.rag?1:0},uGx:{value:e.gfx?Art.get(e.gfx):null},uBt:{value:new THREE.Vector3(...(e.btn||[9,9]),e.bs||.38)}};
    if(yarn) u.uWs.value=u.uYk.value*3.2; // the same thread size on every garment, whatever its texture map
    m.onBeforeCompile=s=>{ Object.assign(s.uniforms,u);
      s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aRE; varying vec4 vR;'+(e.gfx||e.zip?'attribute vec2 aG; varying vec2 vG;':'')).replace('#include <begin_vertex>','#include <begin_vertex>\nvR=aRE;'+(e.gfx||e.zip?'vG=aG;':''));
      let f=s.fragmentShader.replace('#include <common>',`#include <common>\nvarying vec4 vR; uniform vec3 uTint,uC2,uTc,uSc,uRg,uBt; uniform vec4 uTr; uniform float uYk,uAmt,uAvg,uWeave,uWs,uLens,uRadd,uPat,uOwn,uPs,uSd,uFold,uDn,uRa; uniform sampler2D uW; ${e.gfx?'uniform sampler2D uGx;':''} ${e.gfx||e.zip?'varying vec2 vG;':''} ${GLSL_NOISE} ${FABRIC} ${K?Mask.GLSL.common:''}`);
      f=rep(f,'#include <map_fragment>',`#include <map_fragment>\nvec3 wv=texture2D(uW,vUv*uWs).rgb; ${e.bag?'diffuseColor.rgb*=vColor;':''}
        float lum=dot(diffuseColor.rgb,vec3(.3,.59,.11)), bmp=0.; vec2 qr=fabUV(vR.xyz);
        ${e.bag?'if(abs(vR.w-1.)<.25) diffuseColor.rgb=mix(diffuseColor.rgb,uTint*clamp(lum/uAvg,.3,1.8),uAmt); else if(abs(vR.w-2.)<.25) diffuseColor.rgb=mix(diffuseColor.rgb,uC2,uPs); vec3 base=diffuseColor.rgb;':e.cut||e.shell&&!e.vc?'vec3 base=mix(diffuseColor.rgb,uTint,uAmt); diffuseColor.rgb=base; qr.x*='+(e.shell?'2.38':'1.')+';':'float shade=clamp(lum/max(uAvg,.02),0.,2.2); diffuseColor.rgb=mix(diffuseColor.rgb,uTint*shade,uPat>.5?1.:uAmt); vec3 base=diffuseColor.rgb;'}
        ${e.bag?'':`if(uPat>1.5) diffuseColor.rgb=print(base,uC2${sh||e.shell&&!e.vc?'':'*shade'},qr*uPs,uPat,bmp);`}
        ${e.cut?`dress(diffuseColor.rgb,base,vR,qr,bmp);`:''}
        ${drapes?`{ float dk; bmp+=drape(vR,dk)*${drapes[0]}; diffuseColor.rgb*=mix(1.,.9+.13*dk,${drapes[1]}); }`:''}
        ${yarn?`diffuseColor.rgb*=1.+(wv.b-.62)*.3; diffuseColor.rgb*=.96+.08*vn(vUv*uYk*5.);`:''} // threads vary a little in thickness and shade
        ${K&&K.art?`float ma=vR.x/.42, my=vR.y, roughnessGold=0.; ${Mask.GLSL[K.art]}`:''}
        ${e.gfx?`{ vec2 g=vG; if(vR.z>.55&&g.x>0.&&g.x<1.&&g.y>0.&&g.y<1.){ vec4 t=texture2D(uGx,g); diffuseColor.rgb=mix(diffuseColor.rgb,t.rgb*.92,t.a*.96); bmp+=t.a*.0004; } }`:''}
        ${e.zip?`zips(diffuseColor.rgb,vR,vG.x,bmp);`:''}
        ${e.fray?`if(vR.y<.2) fray(diffuseColor.rgb,vR,bmp);`:''}
        ${e.rips?`for(int i=0;i<4;i++){ if(i>0&&(vR.x>0.)==(i==2)) continue; vec2 c=i==0?vec2(1.34,-3.3):i==1?vec2(1.15,-1.9):i==2?vec2(1.45,-2.35):vec2(1.5,-4.7); float R0=i==0?.46:.28; vec2 p=(vec2(abs(vR.x),vR.y)-c)*vec2(1.,1.65); float w=length(p)+.16*(vn(vR.xy*vec2(8.,20.))-.5); if(vR.z>.3&&w<R0+.1){ float k=smoothstep(R0,R0-.07,w), t=fract(vR.y*13.+.35*vn(vR.xy*vec2(5.,9.))), th=smoothstep(.2,.5,t)*smoothstep(1.,.8,t); diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*1.5+.1,smoothstep(R0+.1,R0,w)*.6); diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.035,.045,.065),vec3(.78,.8,.8),th),k); bmp+=th*k*.0016-k*.001; } } // torn knees and thighs, crossed by loose white threads`:''}
        diffuseColor.rgb*=mix(1.,.62+.48*wv.b,uWeave);`+(e.glass?'float lensA=diffuseColor.a; diffuseColor.a=lensA>.93?1.:clamp(lensA*uLens,.08,.97);':''));
      f=rep(f,'#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+uRadd,.05,1.);'+(K&&/ball|gas/.test(K.art)?'roughnessFactor=mix(roughnessFactor,.12,roughnessGold);':''));
      f=rep(f,'#include <normal_fragment_maps>',`#include <normal_fragment_maps>\n{ ${TBN} vec2 nn=(wv.rg-.5)*uWeave*1.5; float ll=fwidth(vUv.x)*uWs*8.; nn*=clamp(1.4-ll,0.,1.); normal=normalize(normal+(Tn*nn.x+Bn*nn.y)*iv*faceDirection); ${e.glass||e.metal?'':`vec3 gx=dFdx(-vViewPosition),gy=dFdy(-vViewPosition); vec3 r1=cross(gy,normal),r2=cross(normal,gx); float dt2=dot(gx,r1); vec3 gg=sign(dt2)*(dFdx(bmp)*r1+dFdy(bmp)*r2); float gl=length(gg)/max(abs(dt2),1e-12); gg*=min(1.,1.1/max(gl,1e-6)); vec3 bn=max(abs(dt2),1e-12)*normal-gg; float bl=length(bn); if(bl>1e-14) normal=bn/bl;`} }`);
      if(e.bag) f=f.replace('#include <color_fragment>',''); s.fragmentShader=f; };
    m.userData.key='c'+(drapes||'')+(yarn?'y':''); if(K) m.userData.key+='mask'+(K.art||'')+(e.vc?'v':''); if(sh) m.userData.key=e.bag?'bag'+(e.metal?'m':''):'cut'+(e.gfx?'g':'')+(e.fray?'f':'')+(e.rips?'r':'')+(e.zip?'z':''); else if(e.glass) m.userData.key='glass'; else if(e.metal) m.userData.key='metal';
    if(e.prop){ m.userData.u.uPs.value=0; return Prop.swayMat(m,Prop.KINDS[e.l].sway); }
    return m;
  }
};
/* prints and tailoring details, drawn in rest-pose space so they stay put on the cloth. Lengths in dm. */
const FABRIC=`
// soft drape: long folds that follow the limbs
float vn3(vec3 p){ vec3 c=floor(p),f=p-c; ivec3 i=ivec3(c); f=f*f*(3.-2.*f); return mix(mix(mix(ih(i),ih(i+ivec3(1,0,0)),f.x),mix(ih(i+ivec3(0,1,0)),ih(i+ivec3(1,1,0)),f.x),f.y),mix(mix(ih(i+ivec3(0,0,1)),ih(i+ivec3(1,0,1)),f.x),mix(ih(i+ivec3(0,1,1)),ih(i+ivec3(1,1,1)),f.x),f.y),f.z); }
float drape(vec4 r,out float k){ float limb=smoothstep(1.2,-.6,r.y); vec3 p=r.xyz+20.; float a=vn3(p*.8), amt=mix(.35,1.,smoothstep(.2,.75,a)); vec3 b=p*vec3(.8,1.,.8)+vec3(a*1.6,a*1.1,0.); float f=vn3(b*2.1), w=vn3(b)*.62+f*.28; k=1.-abs(2.*fract(w*2.1)-1.); k=k*k*(3.-2.*k); if(limb>0.) amt*=mix(1.,.3+.8*exp(-pow((r.y+3.7)/.7,2.))+.9*smoothstep(-5.6,-6.9,r.y)+.6*exp(-pow((r.y+.5)/.5,2.)),limb); return (k*.0042+f*.0024)*amt; }
vec2 fabUV(vec3 r){ vec3 n=abs(normalize(cross(dFdx(r),dFdy(r))+1e-9)); float ax=abs(r.x); if(r.y>2.2&&ax>1.35+max(0.,4.4-r.y)*.9){ vec2 p=vec2(ax-1.68,r.y-5.25); return vec2(n.z>.6?dot(p,vec2(.772,.636)):r.z,-dot(p,vec2(.636,-.772))+5.); } return vec2(n.z>.62?r.x:r.z+3.,r.y); }
float bar(float x,float w){ float f=fwidth(x),d=abs(fract(x)-.5); return smoothstep(w*.5+f,w*.5-f,d); }
vec3 print(vec3 b,vec3 c,vec2 q,float t,inout float h){
  if(t<2.5) return mix(b,c,bar(q.y*2.1,.42));
  if(t<3.5){ vec2 p=q*2.3; p.x+=.5*mod(floor(p.y),2.); p=fract(p)-.5; float d=length(p),f=fwidth(d); return mix(b,c,smoothstep(.2+f,.2-f,d)); }
  if(t<4.5){ float x=bar(q.x*2.,.5),y=bar(q.y*2.,.5); return mix(b,c,(x+y)*.5); }
  if(t<5.5){ vec3 o=b; for(int k=0;k<2;k++){ vec2 p=q*(k==0?.95:1.7)+float(k)*7.3; vec2 i=floor(p); vec2 g=fract(p)-.5-(h22(i)-.5)*.34; float a=atan(g.y,g.x)+h21(i)*6.28,l=length(g); float pt=.24+.1*cos(a*5.); float f=fwidth(l)*1.5; vec3 pc=mix(c,mix(c.zxy,vec3(.9,.82,.68),.45),step(.55,h21(i+3.1))); pc*=.75+.9*l; float lf=.34*pow(abs(cos(a*1.5+1.)),6.); o=mix(o,mix(vec3(.05,.13,.06),b,.25),smoothstep(lf+f,lf-f,l)*step(.1,l)); o=mix(o,pc,smoothstep(pt+f,pt-f,l)); o=mix(o,vec3(.75,.5,.08),smoothstep(.07+f,.07-f,l)); } return o; }
  if(t<6.5){ vec2 p=q*.95; p+=vec2(vn(p*2.1),vn(p*2.1+9.))*.7; float a=vn(p*1.3),d=vn(p*1.5+31.),e=vn(p*1.8+57.); vec3 o=b; o=mix(o,mix(b,c,.55),smoothstep(.5,.52,a)); o=mix(o,c,smoothstep(.58,.6,d)); return mix(o,b*1.6+.02,smoothstep(.68,.7,e)); }
  if(t<7.5){ vec3 v=voro(q*3.2+vn(q*4.)*.35); float r=v.x+.16*vn(q*17.); float ring=smoothstep(.44,.4,r)*smoothstep(.2,.25,r)*step(.36,vn(q*7.+3.)); vec3 o=mix(b,b*.62,smoothstep(.27,.2,r)); return mix(o,c,ring); }
  if(t<8.5){ vec2 p=q-vec2(.1,3.); float l=length(p),a=atan(p.y,p.x); float s=sin(a*3.+l*3.4+fbm(q*2.)*3.); float k=smoothstep(-.5,.6,s+.6*(fbm(q*5.)-.5)); vec3 o=mix(b,c,k); return mix(o,vec3(.88,.85,.8),smoothstep(.35,.0,abs(s+.1))*.55); }
  if(t<9.5){ vec2 p=q*2.6; vec2 i=floor(p),g=fract(p)-.5; float a=atan(g.y,g.x),l=length(g); float fl=smoothstep(.03,-.0,abs(l-(.25+.09*cos(a*6.)))-.025)+smoothstep(.09,.06,l); vec2 n=fract(q*17.)-.5; float net=smoothstep(.16,.3,length(n)); float w=max(clamp(fl,0.,1.),net*.35); h+=w*.0009; return mix(b*.62,mix(b,c,.8),w); }
  float x=bar(q.x*1.25,.42),y=bar(q.y*1.25,.42),x2=bar(q.x*1.25+.5,.06),y2=bar(q.y*1.25+.5,.06); vec3 o=mix(b,c,(x+y)*.44); return mix(o,vec3(.75,.68,.5),(x2+y2)*.4);
}
// riding jacket: a chunky front zip, two chest pockets, a forearm pocket and stitched panels
void zipper(inout vec3 d,inout float h,float x,float y,float a,float b,float w){
  float in1=step(a,y)*step(y,b), g=fwidth(x)+1e-4, ax=abs(x); float tape=smoothstep(w+g,w-g,ax)*in1; d=mix(d,vec3(.012,.012,.014),tape); float side=step(0.,x), t=fract(y*15.+side*.5); float tooth=smoothstep(w*.62+g,w*.62-g,ax)*step(.22,t)*in1; d=mix(d,vec3(.05,.05,.055),tooth); h+=tooth*.0016-tape*.0004;
  float st=smoothstep(.011+g,.0,abs(ax-w-.045))*in1*step(.3,fract(y*13.)); d*=1.-.42*st; h-=smoothstep(.02,.0,abs(ax-w-.045))*in1*.0008; vec2 p=vec2(x,y-(b-.13)); float pl=max(abs(p.x)-.042,abs(p.y)-.12), gp=fwidth(pl)+1e-4; float k=smoothstep(gp,-gp,pl)*step(b-.4,y); d=mix(d,vec3(.02)+.1*smoothstep(-.02,-.03,pl)*step(.05,p.y),k); h+=k*.0035; }
void zips(inout vec3 d,vec4 r,float cx0,inout float h){
  float ax=abs(r.x); bool arm=r.y>2.2&&ax>1.35+max(0.,4.4-r.y)*.9; vec3 base=d;
  if(!arm&&r.z>.3){ if(ax<.4) zipper(d,h,cx0,r.y,-.2,6.3,.062); float cx=.5+.12*(r.y-4.3); if(r.y>3.4&&ax>.2&&ax<.9) zipper(d,h,r.x-sign(r.x)*cx,r.y,3.75,4.95,.045); float p=ax-.86-.1*sin((r.y-1.)*.8), g=fwidth(p)+1e-4; d*=1.-.35*smoothstep(.011+g,.0,abs(p))*step(.3,fract(r.y*13.))-.12*smoothstep(.02+g,.0,abs(p+.03)); h-=smoothstep(.025,.0,abs(p+.03))*.0011; float hp=abs(r.y-1.35-.55*(ax-1.)); if(ax>.98&&ax<1.6) zipper(d,h,r.y-1.35-.9*(ax-1.),ax,1.0,1.55,.04); }
  if(!arm){ float yk=r.z<.3?r.y-4.75:9.; float g=fwidth(yk)+1e-4; d*=1.-.3*smoothstep(.012+g,.0,abs(yk))*step(.3,fract(r.x*13.)); h-=smoothstep(.025,.0,abs(yk+.03))*.001; float co=smoothstep(-.02,.02,r.y-5.72); h+=co*.001; d*=1.-.25*smoothstep(.02,.0,abs(r.y-5.72-.0)); }
  if(arm){ float s=dot(vec2(ax-1.68,r.y-5.25),vec2(.636,-.772)), ac=dot(vec2(ax-1.68,r.y-5.25),vec2(.772,.636)); if(r.z>.3&&r.x>0.) zipper(d,h,ac-.05-.12*(s-1.),s,.75,1.75,.045); float sm=s-2.15,g=fwidth(sm)+1e-4; d*=1.-.28*smoothstep(.012+g,.0,abs(sm))*step(.3,fract(ac*13.)); h-=smoothstep(.025,.0,abs(sm+.03))*.001; }
}
// a cut edge: loose pale threads of uneven length, and a worn-through patch on one thigh
void fray(inout vec3 d,vec4 r,inout float h){
  float a=(abs(r.x)>.9||r.z>.25?atan(r.z-.2,abs(r.x)-1.05):atan(r.z-.2,abs(r.x)-1.05))*34.+sin(r.y*24.+r.x*9.)*.22, id=floor(a), u=fract(a)-.5, rn=h21(vec2(id,step(0.,r.x)*7.+3.)), len=.1+.2*rn, e=r.w; vec3 th=mix(vec3(.62,.68,.74),vec3(.9,.9,.87),rn);
  if(e<len){ if(abs(u+.22*(rn-.5))>.3-.1*(1.-e/len)) discard; d=mix(th,d,smoothstep(len*.55,len,e)*.8); h+=(.25-u*u)*.002; }
  d=mix(d,d*1.35+.05,smoothstep(.55,.2,e)*.6);
  vec2 p=vec2(r.x-1.28,(r.y+.52)*1.9); float w=length(p*vec2(1.,1.))+.1*(vn(vec2(r.x*9.,r.y*22.))-.5); if(r.z>.35&&w<.3){ float s=fract(r.y*17.+.25*vn(vec2(r.x*7.,r.y*17.))), k=smoothstep(.3,.24,w); if(s<.38&&k>.5&&h21(vec2(floor(r.y*17.),2.))>.3) discard; d=mix(d,vec3(.86,.86,.83)*(.75+.35*s),k); h+=s*.0012*k; }
}
void dress(inout vec3 d,vec3 b,vec4 r,vec2 q,inout float h){
  float e=r.w, ax=abs(r.x), f=fwidth(e)+1e-4;
  if(uFold>0.){ float k; h+=drape(r,k)*uFold; d*=mix(1.,.88+.17*k,min(uFold,1.)*.5); }
  if(uDn>.5){ float n=vn(q*vec2(95.,9.))*.5+vn(q*vec2(9.,95.))*.5; float fade=smoothstep(1.,.0,abs(r.y+1.7)/1.6)*smoothstep(.75,.1,abs(ax-1.35))*step(.35,r.z)+smoothstep(.7,.0,abs(r.y+3.6))*.5*step(.5,r.z); d=mix(d,d*1.9+.035,clamp(fade*.6+(n-.5)*.7,0.,1.)); }
  if(uTr.w>.5){ float a=q.x*11., rb=.5+.5*cos(a*6.2832); float lod=clamp(1.3-fwidth(a)*2.,0.,1.); h+=rb*.0008*lod; d*=mix(1.,.8+.25*rb,lod); }
  if(uRa>.5){ float t=ax-1.02-max(0.,5.3-r.y)*.32; float k=smoothstep(-.012,.012,t)*step(4.3,r.y); if(r.y>2.2&&ax>1.35+max(0.,4.4-r.y)*.9) k=1.; d=mix(d,uRg,k); }
  if(uSd>0.){ float zl=r.y>-.5?.25+.1*smoothstep(.6,3.,r.y)*2.:mix(0.,.25,clamp((r.y+7.5)/3.5,0.,1.)); float s=abs(r.z-zl), g=fwidth(r.z)+1e-4; bool arm=r.y>2.2&&ax>1.35+max(0.,4.4-r.y)*.9; float on=(!arm&&r.y<4.5&&ax>(r.y>0.?.8:r.y>-3.?1.55:1.7))?1.:0.; if(r.y<-3.) on=step(1.7,ax); float k=smoothstep(uSd*.5+g,uSd*.5-g,s)*on; d=mix(d,uSc,k); h-=smoothstep(.03,.0,abs(s-uSd*.5))*on*.0006; }
  bool wb=r.y>.2&&r.y<2.2; float tw=uTr.z>.5&&!wb?min(uTr.x,.09):uTr.x;
  if(tw>0.){ float k=smoothstep(tw+f,tw-f,e); if(uTr.y>.5) d=mix(d,uTc,k); else if(uPat>1.5) d=mix(d,b,k); h+=k*.0007; h-=smoothstep(.022,.0,abs(e-tw))*.0011; d*=1.-.22*smoothstep(.018+f,.0,abs(e-tw)); if(uDn>.5){ float st=smoothstep(.014+f,.0,abs(e-tw+.03))*step(.35,fract((q.x+q.y)*9.)); d=mix(d,vec3(.52,.27,.07),st*.8); } }
  if(uDn>.5&&r.y<1.){ float zl=r.y>-.5?.25:mix(0.,.25,clamp((r.y+7.5)/3.5,0.,1.)); float s=r.z-zl, g=fwidth(r.z)+1e-4; float on=step(r.y>-3.?1.5:1.75,ax); h-=smoothstep(.03,.0,abs(s))*on*.001; float st=smoothstep(.013+g,.0,abs(s-.05))*step(.35,fract(r.y*9.)); float pk=length(vec2(ax-1.55,(r.y-1.05)*1.05)); float gp=fwidth(pk)+1e-4; float pf=(smoothstep(.016+gp,.0,abs(pk-.62)))*step(.25,r.z)*step(.45,ax); h-=smoothstep(.03,.0,abs(pk-.6))*step(.25,r.z)*step(.45,ax)*.0012; d=mix(d,vec3(.52,.27,.07),clamp(st*on+pf*step(.35,fract(atan(r.y-1.05,ax-1.55)*7.)),0.,1.)*.8); if(r.z<0.&&r.y<.75){ vec2 p=vec2(ax-.82,r.y-.1); float bx=max(abs(p.x)-.42,max(p.y-.45,-p.y-.42+abs(p.x)*.3)); float gb=fwidth(bx)+1e-4; d=mix(d,vec3(.52,.27,.07),smoothstep(.014+gb,.0,abs(bx+.03))*step(.35,fract((p.x+p.y)*9.))*.8); h+=smoothstep(.01,-.01,bx)*.0012; } }
  if(uDn>.5&&r.z>.5&&r.y>-.3&&r.y<1.3){ // fly, waist button and belt loops
    float g=fwidth(r.x)+1e-4, fy=.16*sqrt(clamp((r.y-.02)/.35,0.,1.)); float on=step(.02,r.y)*step(e<uTr.x?9.:0.,0.); vec3 tc=vec3(.52,.27,.07); float dash=step(.35,fract(r.y*9.)); d=mix(d,tc,(smoothstep(.013+g,.0,abs(r.x-fy))+smoothstep(.013+g,.0,abs(r.x-fy+.035)))*on*dash*.8); h-=smoothstep(.02,.0,abs(r.x))*on*.0012;
    float yb=.93, l=length(vec2(r.x-.05,r.y-yb+.02)), gl=fwidth(l)+1e-4, k=smoothstep(.075+gl,.075-gl,l); d=mix(d,vec3(.42,.34,.24)*(1.+.5*smoothstep(.05,.0,l)-.5*smoothstep(.012,.0,abs(l-.052))),k); h+=k*smoothstep(.075,.05,l)*.003; }
  if(uDn>.5&&r.y>.6&&e<uTr.x*1.5&&r.y<1.3){ float q1=abs(abs(r.x)-(r.z>.3?.72:.55)), g=fwidth(r.x)+1e-4, k=smoothstep(.045+g,.045-g,q1); h+=k*.002; d*=1.-.35*smoothstep(.014+g,.0,abs(q1-.045)); }
  if(r.y>uBt.x&&r.y<uBt.y&&r.z>.5&&ax<.4){ float g=fwidth(r.x)+1e-4; float in1=smoothstep(.13+g,.13-g,ax); h+=in1*.0009; d*=1.-.3*smoothstep(.014+g,.0,abs(ax-.13)); vec2 p=vec2(r.x,(fract((uBt.y-.22-r.y)/uBt.z+.5)-.5)*uBt.z); float l=length(p),gl=fwidth(l)+1e-4; float k=smoothstep(.055+gl,.055-gl,l); d=mix(d,mix(b*.35+.12,vec3(.75,.7,.62),step(.25,dot(b,vec3(.33)))),k); d*=1.-.6*k*smoothstep(.014+gl,.0,abs(abs(p.x)-.014)+abs(abs(p.y)-.014)-.004); h+=k*smoothstep(.055,.03,l)*.0015; }
}
`;
function dotLum(a){ return a[0]*.3+a[1]*.59+a[2]*.11; }

/* ============================================================
   STAGE: lights, environment, cyclorama, camera, post pipeline
   ============================================================ */
/* Area-light shadows: look for whatever blocks the light, then blur by how far away it is, so a lash or
   nostril casts a crisp line while the shadow on the floor melts away. The disc of samples turns every frame and
   the picture settles over a few frames. The frame's turn travels in the light's intensity value. */
{ const C=THREE.ShaderChunk, a=C.shadowmap_pars_fragment, i=a.indexOf('float getShadow( sampler2D shadowMap'), k=a.indexOf('return mix( 1.0, shadow, shadowIntensity );',i), j=a.indexOf('}',k)+1;
  if(i<0||k<0) console.error('shader hook missing: getShadow');
  // surfaces turned away from a light get nothing from it, so their shadow lookups are skipped
  const q='getSpotLightInfo( spotLight, geometryPosition, directLight );', B=C.lights_fragment_begin; if(!B.includes(q)) console.error('shader hook missing: spot lights'); C.lights_fragment_begin=B.replace(q,q+' directLight.visible=directLight.visible&&dot(geometryNormal,directLight.direction)>-.46;');
  C.shadowmap_pars_fragment=a.slice(0,i)+`
  float zLin(float d){ return 9./(9.-d*8.); }
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 c=shadowCoord.xyz/shadowCoord.w; if(c.x<0.||c.x>1.||c.y<0.||c.y>1.||c.z>1.) return 1.;
    float z=zLin(c.z), tx=1./shadowMapSize.x, an=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+shadowIntensity*.61803399);
    vec2 r=vec2(cos(an),sin(an)); const mat2 G=mat2(-.7373688,.6754903,-.6754903,-.7373688);
    float R=max(shadowRadius*.034,tx*2.), zb=0.,nb=0., mz=shadowBias; vec2 q=r;
    for(int i=0;i<6;i++){ q=G*q; float d=zLin(unpackRGBAToDepth(texture2D(shadowMap,c.xy+q*R*sqrt((float(i)+.5)/6.)))); if(d<z-mz-.0015){ zb+=d; nb+=1.; } }
    if(nb<.5) return 1.; zb/=nb; float w=clamp(shadowRadius*(z-zb)/(zb*z),tx*1.3,.06), bias=mz+min(.02,(z-zb)*.12); float sh=0.; q=r.yx;
    for(int i=0;i<12;i++){ q=G*q; sh+=step(z-bias,zLin(unpackRGBAToDepth(texture2D(shadowMap,c.xy+q*w*sqrt((float(i)+.5)/12.))))); }
    return sh/12.; }`+a.slice(j); }
const Stage={
  dirty:true, still:0, maxStill:28, q:1, listeners:[], focus:{at:new THREE.Vector3(0,1,0),r:2,k:0}, blur:.2, turn:0,
  /* the part of the scene the camera can see, as a ball around its target */
  aim(){ const c=this.cam, h=Math.tan(c.fov*Math.PI/360)*Cam.d, r=Math.hypot(h,h*c.aspect)*1.12+.1, F=this.focus; F.at.set(Cam.x,Cam.y,Cam.z); F.r=r; F.k=1-THREE.MathUtils.smoothstep(r,.75,1.15); },
  init(canvas){
    const r=this.r=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance',preserveDrawingBuffer:false});
    r.toneMapping=THREE.ACESFilmicToneMapping; r.outputColorSpace=THREE.SRGBColorSpace; r.shadowMap.enabled=true; r.shadowMap.type=THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate=false;
    const s=this.scene=new THREE.Scene(); s.fog=new THREE.FogExp2(0x777777,.05);
    this.cam=new THREE.PerspectiveCamera(24,1,.08,60); this.pmrem=new THREE.PMREMGenerator(r);
    const sp=(c,sz)=>{ const l=new THREE.SpotLight(c,60,0,.42,.6,2); l.castShadow=true; l.shadow.mapSize.set(sz,sz); l.shadow.normalBias=.012; l.shadow.bias=.002; l.shadow.camera.near=1; l.shadow.camera.far=9; s.add(l,l.target);
      // In a close-up the shadow map narrows to what is on screen, so all of its detail lands on the face
      const sh=l.shadow, at=new THREE.Vector3(); sh.updateMatrices=()=>{ const c=sh.camera, F=this.focus, k=World.on?0:F.k; if(World.on&&l===this.key){ const q=2.6+.8*Lodge.inn; at.set(-Math.sin(Cam.th)*q,.9,-Math.cos(Cam.th)*q); } else at.set(0,.92,0).lerp(F.at,k); c.position.setFromMatrixPosition(l.matrixWorld); c.lookAt(at); const D=c.position.distanceTo(at), half=World.on&&l===this.key?.215+.045*Lodge.inn:lerp(l.angle,Math.min(l.angle,Math.atan(F.r/D)),k); c.fov=half*2*180/Math.PI; c.aspect=1; c.updateProjectionMatrix(); c.updateMatrixWorld();
        const M=new THREE.Matrix4().multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse); sh._frustum.setFromProjectionMatrix(M); sh.matrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(M); const n=half/l.angle; sh.normalBias=.0025+.0075*n; sh.bias=.0009+.0014*n; sh.radius=this.blur/(2*Math.tan(half)); if(World.on&&l===this.key){ sh.normalBias=.012; sh.bias=.0006; sh.radius=.2; } };
      return l; };
    this.key=sp(0xfff1e2,2048); this.rim=sp(0xdfe9ff,1024); this.rim2=new THREE.DirectionalLight(0xffffff,.4); s.add(this.rim2); this.fill=new THREE.HemisphereLight(0xffffff,0x9a8f88,.12); s.add(this.fill);
    // seamless photo-studio sweep
    const pts=[]; pts.push(new THREE.Vector2(.0001,0)); pts.push(new THREE.Vector2(2.6,0)); pts.push(new THREE.Vector2(3.195,0)); for(let i=0;i<=16;i++){ const a=i/16*Math.PI/2; pts.push(new THREE.Vector2(3.2+2.2*Math.sin(a),2.2-2.2*Math.cos(a))); } pts.push(new THREE.Vector2(5.4,7));
    this.cyc=new THREE.Mesh(new THREE.LatheGeometry(pts,72),new THREE.MeshPhysicalMaterial({color:0x8d8580,roughness:.78,side:THREE.BackSide,envMapIntensity:.7})); this.cyc.receiveShadow=true; this.cyc.renderOrder=1; const near=new THREE.Mesh(new THREE.RingGeometry(3.12,16,72,1).rotateX(-Math.PI/2),this.cyc.material.clone()); near.material.side=THREE.FrontSide; near.material.color=this.cyc.material.color; near.receiveShadow=true; near.renderOrder=2; near.userData.noAO=true; Floor.patch(this.cyc.material,false); Object.assign(this.cyc.material,{polygonOffset:true,polygonOffsetFactor:1,polygonOffsetUnits:4}); Floor.patch(near.material,true); this.cyc.userData.nm=new THREE.MeshNormalMaterial({side:THREE.BackSide}); this.cyc.add(near); /* the floor carries on toward the camera */ /* drawn after the character, so nothing behind it is shaded */ s.add(this.cyc);
    this.disc=new THREE.Mesh(new THREE.CircleGeometry(3.2,64).rotateX(-Math.PI/2),new THREE.ShadowMaterial({opacity:.5})); this.disc.receiveShadow=true; this.disc.visible=false; s.add(this.disc);
    this.char=new THREE.Group(); s.add(this.char);
    // One multisampled scene buffer. Shading, bloom and film finish then meet in a single full-screen step.
    this.ms=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:4}); r.debug.checkShaderErrors=!!window.__check;
    const g=this.gtao=new GTAOPass(s,this.cam,4,4); g.updateGtaoMaterial({radius:.09,distanceExponent:1.4,thickness:.6,scale:1.15,samples:12,distanceFallOff:1,screenSpaceRadius:false}); g.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:4,radiusExponent:1,rings:2,samples:8});
    const ss=g.setSize.bind(g); this.aoScale=.5; g.setSize=(w,h)=>ss(Math.max(2,w*this.aoScale|0),Math.max(2,h*this.aoScale|0));
    const ov=g._overrideVisibility.bind(g); g._overrideVisibility=()=>{ ov(); s.traverseVisible(o=>{ if(o.userData.noAO) g._visibilityCache.push(o); }); g._visibilityCache.forEach(o=>o.visible=false); }; g.normalMaterial.side=THREE.DoubleSide; g.output=GTAOPass.OUTPUT.Off;
    // hair takes part in ambient occlusion through its own cut-out version of the surface pass
    g._renderOverride=(r,mat,rt,cc)=>{ const sw=[], bg=s.background; s.traverseVisible(o=>{ if(o.isMesh){ sw.push(o,o.material); o.material=o.userData.nm||mat; } }); s.background=null; const cl=r.getClearColor(new THREE.Color()).clone(), ca=r.getClearAlpha(); r.setRenderTarget(rt); r.setClearColor(cc,1); r.clear(); r.render(s,this.cam); r.setClearColor(cl,ca); s.background=bg; for(let i=0;i<sw.length;i+=2) sw[i].material=sw[i+1]; };
    const V='varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', ft={type:THREE.HalfFloatType,depthBuffer:false,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
    this.acc=[new THREE.WebGLRenderTarget(4,4,ft),new THREE.WebGLRenderTarget(4,4,ft)];
    this.mixQ=new FullScreenQuad(new THREE.ShaderMaterial({uniforms:{a:{value:null},b:{value:null},ao:{value:null},bl:{value:null},k:{value:1},aoI:{value:1},blI:{value:.1},mn:{value:0},mv:{value:Array.from({length:8},()=>new THREE.Vector4())},mm:{value:new Float32Array(8)},px:{value:new THREE.Vector2()},toneMappingExposure:{value:1}},vertexShader:V,fragmentShader:`varying vec2 vUv; uniform sampler2D a,b,ao,bl; uniform float k,aoI,blI,mn; uniform vec4 mv[8]; uniform float mm[8]; uniform vec2 px;
      #define saturate(x) clamp(x,0.,1.)
      #include <tonemapping_pars_fragment>
      vec3 dev(vec3 n){ n=ACESFilmicToneMapping(n); return mix(n*12.92,1.055*pow(max(n,1e-5),vec3(.41666))-.055,step(.0031308,n)); }
      void main(){ vec3 n=max(texture2D(b,vUv).rgb,0.), gl=vec3(0.); if(aoI>.01){ float o=mix(1.,texture2D(ao,vUv).r,aoI); vec3 al=clamp(n*1.4,.02,.75); n*=clamp(max(vec3(o),((o*(2.0404*al-.3324)+(-4.7951*al+.6417))*o+(2.7552*al+.6903))*o),0.,1.); } // light bouncing inside a crease keeps the colour of the skin or cloth
      if(blI>.001) n+=gl=texture2D(bl,vUv).rgb*blI; n=dev(n); vec3 o=texture2D(a,vUv).rgb; if(!(dot(n,n)<1e5)) n=min(o,vec3(1.)); float q=k;
      /* where other people are, what is remembered from the last frames may only be what this frame has right there, so nobody drags a trail */
      if(k<.8&&mn>.5){ float w=0.,u=0.; for(int i=0;i<8;i++){ if(float(i)>=mn) break; float e=1.-smoothstep(.75,1.,length((vUv-mv[i].xy)*mv[i].zw)); w=max(w,e); u=max(u,e*mm[i]); } if(w>0.){ vec3 lo=n,hi=n; for(int i=0;i<8;i++){ float g=float(i)*.785398; vec3 e=dev(max(texture2D(b,vUv+vec2(cos(g),sin(g))*px*1.25).rgb,0.)+gl); lo=min(lo,e); hi=max(hi,e); } o=mix(o,clamp(o,lo,hi),w); q=mix(mix(k,max(k,.45),w),.86,u); } }
      gl_FragColor=vec4(k>.999?n:mix(o,n,q),1.); }`,toneMapped:false,depthTest:false,depthWrite:false}));
    this.outU={t:{value:null},px:{value:new THREE.Vector2()},vig:{value:.35},grain:{value:.03},sharp:{value:.35},sat:{value:1.04},con:{value:1.02},tm:{value:0},film:{value:0},mb:{value:new THREE.Vector4()},mc:{value:new THREE.Vector4(.5,.5,.2,.2)},rb:{value:new THREE.Vector2()}};
    this.outQ=new FullScreenQuad(new THREE.ShaderMaterial({uniforms:this.outU,vertexShader:V,depthTest:false,depthWrite:false,fragmentShader:`varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float vig,grain,sharp,sat,con,tm,film; uniform vec4 mb,mc; uniform vec2 rb;
      float h(vec2 p){ p=fract(p*vec2(443.897,441.423)); p+=dot(p,p.yx+19.19); return fract((p.x+p.y)*p.x); }
      void main(){ vec3 c=texture2D(t,vUv).rgb; float sh=sharp; if(mb.w>.002||dot(rb,rb)>1e-7){ /* the world streams away from where you are heading; the one flying stays sharp */ vec2 p=vUv-.5, d=(p*mb.z-mb.xy)*mb.w+rb; float m=smoothstep(.80,1.70,length((vUv-mc.xy)/mc.zw)); d*=m; float j=h(gl_FragCoord.xy*.37), w=1.; vec3 a=c; for(int i=1;i<10;i++){ vec2 q=vUv-d*((float(i)-1.+j)/9.-.25); float k=max(step(.88,length((q-mc.xy)/mc.zw)),1.-m); a+=texture2D(t,clamp(q,vec2(.001),vec2(.999))).rgb*k; w+=k; } c=a/w; sh*=1.-m*clamp(length(d)*60.,0.,1.); } vec3 b=(texture2D(t,vUv+vec2(px.x,0.)).rgb+texture2D(t,vUv-vec2(px.x,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y)).rgb+texture2D(t,vUv-vec2(0.,px.y)).rgb)*.25; c+=(c-b)*sh;
      float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,sat); c=(c-.5)*con+.5; if(film>.5){ /* cool, deep shade and warm light, as film would hold it */ float y=clamp(l,0.,1.); c+=mix(vec3(-.008,.004,.010),vec3(.012,.004,-.012),smoothstep(.12,.72,y)); c=mix(c,c*c*(3.-2.*c),.16); } vec2 q=vUv-.5; c*=1.-vig*smoothstep(.28,.95,length(q*vec2(.95,1.))*1.35); c+=(h(gl_FragCoord.xy*.37)-.5)*grain; gl_FragColor=vec4(c,1.); }`}));
    // bloom: shrink in steps, then widen back out, which spreads light smoothly at a fraction of the cost of wide blurs
    this.bl=Array.from({length:6},()=>new THREE.WebGLRenderTarget(4,4,ft)); this.bloom={enabled:true,strength:.14};
    const F=(u,f,add)=>new FullScreenQuad(new THREE.ShaderMaterial({uniforms:u,vertexShader:V,fragmentShader:'varying vec2 vUv; uniform sampler2D t; uniform vec2 px; uniform float hi; '+f,depthTest:false,depthWrite:false,blending:add?THREE.CustomBlending:THREE.NoBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor})), nu=()=>({t:{value:null},px:{value:new THREE.Vector2()},hi:{value:0}});
    this.dnQ=F(nu(),`vec3 g(vec2 o){ vec3 c=min(max(texture2D(t,vUv+o*px).rgb,0.),vec3(24.)); if(hi>.5){ float l=dot(c,vec3(.2126,.7152,.0722)); c*=smoothstep(.9,.96,l)/(1.+l*.12); } return c; }
      void main(){ vec3 c=g(vec2(0.))*.125+(g(vec2(-1.,-1.))+g(vec2(1.,-1.))+g(vec2(-1.,1.))+g(vec2(1.,1.)))*.125+(g(vec2(-2.,0.))+g(vec2(2.,0.))+g(vec2(0.,-2.))+g(vec2(0.,2.)))*.0625+(g(vec2(-2.,-2.))+g(vec2(2.,-2.))+g(vec2(-2.,2.))+g(vec2(2.,2.)))*.03125; gl_FragColor=vec4(c,1.); }`);
    this.upQ=F(nu(),`void main(){ vec4 d=px.xyxy*vec4(-1.,-1.,1.,1.); vec3 c=texture2D(t,vUv).rgb*4.+(texture2D(t,vUv+vec2(d.x,0.)).rgb+texture2D(t,vUv+vec2(d.z,0.)).rgb+texture2D(t,vUv+vec2(0.,d.y)).rgb+texture2D(t,vUv+vec2(0.,d.w)).rgb)*2.+texture2D(t,vUv+d.xy).rgb+texture2D(t,vUv+d.zy).rgb+texture2D(t,vUv+d.xw).rgb+texture2D(t,vUv+d.zw).rgb; gl_FragColor=vec4(c/16.,1.); }`,true);
    canvas.addEventListener('webglcontextlost',e=>{ e.preventDefault(); document.body.classList.add('lost'); });
  },
  /* The visible canvas is only resized when the screen really changes, because resizing wipes it.
     Lowering the working resolution to stay smooth only touches the hidden buffers, which are then scaled up. */
  size(w,h,full,live=1){ const dpr=full*live; if(this._c!==w+'|'+h+'|'+full){ this._c=w+'|'+h+'|'+full; this.r.setPixelRatio(full); this.r.setSize(w,h,false); } this.w=w;this.h=h;this.full=full;this.scale=live;this.dpr=dpr; const W=Math.round(w*dpr),Hh=Math.round(h*dpr); this.ms.setSize(W,Hh); this.gtao.setSize(W,Hh); this.bl.forEach((t,i)=>t.setSize(Math.max(2,W>>i+1),Math.max(2,Hh>>i+1))); this.acc.forEach(t=>t.setSize(W,Hh)); this.outU.px.value.set(1/W,1/Hh); this.touch(); },
  glow(){ const r=this.r,B=this.bl,D=this.dnQ.material.uniforms,U=this.upQ.material.uniforms; let src=this.ms; B.forEach((b,i)=>{ D.t.value=src.texture; D.px.value.set(1/src.width,1/src.height); D.hi.value=i?0:1; r.setRenderTarget(b); this.dnQ.render(r); src=b; });
    const ac=r.autoClear; r.autoClear=false; for(let i=B.length-1;i>0;i--){ U.t.value=B[i].texture; U.px.value.set(1/B[i].width,1/B[i].height); r.setRenderTarget(B[i-1]); this.upQ.render(r); } r.autoClear=ac; },
  /* build shaders in the background; the graphics driver can then work on several at once */
  async ready(list){ if(!UI.ready) return; const r=this.r; try{ const t=r.getRenderTarget(); r.setRenderTarget(this.ms); const j=list.map(o=>r.compileAsync(o,this.cam,this.scene)); r.setRenderTarget(t); await Promise.race([Promise.all(j),new Promise(q=>setTimeout(q,2500))]); }catch(e){} },
  /* the studio grows as the camera backs away, so its walls never end inside the picture */
  wide(d){ const w=Math.max(1,d/8*Math.max(1,this.cam.aspect*.8)); this.cyc.scale.setScalar(w); Floor.U.uFw.value=w; this.scene.fog.density=S.backdrop===0?S.fog/w:0; return w; },
  touch(shadow){ this.still=0; if(shadow!==false) this.shadowDirty=true; this.dirty=true; },
  /* one frame; n>0 refines the still image with sub-pixel and area-light jitter */
  frame(live){
    const {r,cam,acc}=this, n=live?0:this.still, W=this.w,H=this.h, hal=(i,b)=>{ let f=1,x=0; while(i>0){ f/=b; x+=f*(i%b); i=i/b|0; } return x; };
    this.aim(); this.turn=live===2?0:(this.turn+1)%64; this.blur=(live?.8:.18)*(this.soft??.25)+.012; this.key.shadow.intensity=this.rim.shadow.intensity=1+this.turn; if(live===2) this.lj=0;
    const j=live===2?0:live?this.lj=(this.lj||0)%8+1:n, go=live?World.on?World.mo:Move.m*lerp(.75,1,Move.r):0, jx=j?(hal(j,2)-.5)*(1-go*.8):0, jy=j?(hal(j,3)-.5)*(1-go*.8):0; if(live) this.shadowDirty=true; cam.setViewOffset(W,H,(this.ox||0)+jx/this.dpr,(this.oy||0)+jy/this.dpr,W,H);
    if(n||this.shadowDirty){ const a=n*2.39996, q=n?Math.sqrt(hal(n,5))*(this.soft??.25):0; this.placeLights(Math.cos(a)*q,Math.sin(a)*q); const rs=this.rim.shadow; rs.autoUpdate=!(World.on&&live===1); if(!rs.autoUpdate&&(this.rk=(this.rk||0)+1)%3===0) rs.needsUpdate=true; r.shadowMap.needsUpdate=true; this.shadowDirty=false; }
    r.setRenderTarget(this.ms); r.clear(); r.render(this.scene,cam); const m=this.mixQ.material.uniforms;
    if(this.gtao.enabled){ this.gtao.render(r,null,this.ms); m.ao.value=this.gtao.pdRenderTarget.texture; } if(this.bloom.enabled) this.glow(); m.bl.value=this.bl[0].texture; m.aoI.value=this.gtao.enabled?this.gtao.blendIntensity*(1-THREE.MathUtils.smoothstep(Cam.d,10,15)):0; m.blI.value=this.bloom.enabled?this.bloom.strength*.42:0; m.toneMappingExposure.value=r.toneMappingExposure; m.px.value.set(1/this.ms.width,1/this.ms.height); if(!World.on) m.mn.value=0; m.a.value=acc[0].texture; m.b.value=this.ms.texture; m.k.value=live?(live===2||this.cut?1:lerp(World.on?.3:.45,World.on?.86:.94,go)):1/(n+1);
    r.setRenderTarget(acc[1]); this.mixQ.render(r); r.setRenderTarget(null); this.outU.t.value=acc[1].texture; this.outQ.render(r); acc.reverse(); this.cut=0; if(!live) this.still++;
  },
  /* where the other people are in the picture */
  figs:[],
  movers(){ const M=this.mixQ.material.uniforms,c=this.cam,v=this._mv??=new THREE.Vector3(), t=1/Math.tan(c.fov*Math.PI/360); let n=0; this.figs=this.figs.filter(m=>!m.parent&&m.userData.in?0:1); c.updateMatrixWorld(); const L=[]; for(const m of this.figs){ if(m.parent) m.userData.in=1; if(!m.parent||!m.visible||!m.parent.visible) continue; const u=m.material.uniforms,D=u.uPal?.value?.image.data,A=u.uRm?.value; if(!D||!A) continue; const o=u.uRow.value*804, x=D[o+1]*.9+D[o+3],y=D[o+5]*.9+D[o+7],z=D[o+9]*.9+D[o+11],C=u.uRc.value,s=u.uRs.value; v.set(x*C+z*s+A.x,y+A.y,-x*s+z*C+A.z).applyMatrix4(c.matrixWorldInverse); const q=m.userData.pl??=new Float32Array(42); let d=Math.abs(A.x-q[39]+(World.pos.x-q[41]))+Math.abs(A.z-q[40]+(World.pos.z-(m.userData.pz??0))); m.userData.pz=World.pos.z; q[39]=A.x; q[40]=A.z; q[41]=World.pos.x; for(let i=0;i<13;i++) for(let c=0;c<3;c++){ const e=D[o+i*60+c*4+3]; d+=Math.abs(e-q[i*3+c])*.4; q[i*3+c]=e; } const g=clamp((d-.004)*28,0,1); m.userData.mo=Math.max(g,(m.userData.mo||0)*.75); if(v.z<-.2&&v.z>-45) L.push([-v.z,v.x,v.y,m.userData.mo]); }
    L.sort((a,b)=>a[0]-b[0]); for(const [d,x,y,mo] of L){ if(n>7) break; const h=t/d*.5, r=1.45; M.mm.value[n]=mo; M.mv.value[n++].set(.5+x*h/c.aspect,.5+y*h,c.aspect/(h*r),1/(h*r)); } M.mn.value=n; },
  L:{rot:.7,elev:.75,key:1,rim:1,fill:1,soft:1},
  placeLights(jx=0,jy=0){ const {key,rim,rim2,L}=this; if(World.on){ const u=World.sun,a=Cam.th+2.5; key.position.copy(u).multiplyScalar(40); key.position.y+=.92; key.target.position.set(0,.92,0); key.target.updateMatrixWorld(); if(Camp.warm) rim.position.set(...Camp.dir); else rim.position.set(Math.sin(a)*3.4,3.1,Math.cos(a)*3.4); rim.target.position.set(0,Camp.seat?.65:.92,0); rim.target.updateMatrixWorld(); rim2.position.set(Math.sin(Cam.th-.7)*3,2.4,Math.cos(Cam.th-.7)*3); return; } const y=this.focusY||1.1, a=L.rot,e=L.elev, d=4.2; const f=[Math.sin(a)*Math.cos(e)*d,Math.sin(e)*d+1.05,Math.cos(a)*Math.cos(e)*d];
    key.position.set(f[0]+Math.cos(a)*jx,f[1]+jy,f[2]-Math.sin(a)*jx); key.target.position.set(0,.92,0); key.target.updateMatrixWorld();
    const b=a+Math.PI*.95; rim.position.set(Math.sin(b)*3.4+jx,2.9+jy,Math.cos(b)*3.4); rim.target.position.set(0,1,0); rim.target.updateMatrixWorld(); rim2.position.set(Math.sin(a-2.1)*3,1.6,Math.cos(a-2.1)*3); },
  envSrc:{},
  async source(name){
    let t=this.envSrc[name];
    if(!t){ const b=await Pack.data(Pack.H.env[name]), W=256,H=128,n=W*H, f=new Float32Array(n*4); for(let y=0;y<H;y++)for(let x=0;x<W;x++){ const i=y*W+x,o=((H-1-y)*W+x)*4,k=Math.pow(2,b[n*3+i]-128)/255; f[o]=b[i]*k;f[o+1]=b[n+i]*k;f[o+2]=b[2*n+i]*k;f[o+3]=1; }
      t=new THREE.DataTexture(f,W,H,THREE.RGBAFormat,THREE.FloatType); t.mapping=THREE.EquirectangularReflectionMapping; t.magFilter=t.minFilter=THREE.LinearFilter; t.colorSpace=THREE.LinearSRGBColorSpace; t.needsUpdate=true; this.envSrc[name]=t; Pack.drop([Pack.H.env[name]]); }
    return t; },
  async setEnv(name,rot,soft,inten){ const t=await this.source(name);
    // image-based light = HDRI + crisp soft-boxes that follow the key light, prefiltered together
    if(!this.eS){ const s=this.eS=new THREE.Scene(); this.eDome=new THREE.Mesh(new THREE.SphereGeometry(20,48,32),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{t:{value:null},k:{value:1},ro:{value:0}},vertexShader:'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',fragmentShader:'varying vec3 d; uniform sampler2D t; uniform float k,ro; void main(){ vec3 n=normalize(d); vec2 u=vec2(fract(atan(n.z,n.x)*.15915494+.5+ro),asin(clamp(n.y,-1.,1.))*.31830989+.5); gl_FragColor=vec4(texture2D(t,u).rgb*k,1.); }'})); s.add(this.eDome);
      const box=(w,h)=>{ const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({side:THREE.DoubleSide})); s.add(m); return m; }; this.b1=box(3.2,4.4);this.b2=box(1.2,5);this.b3=box(3.4,1.1); }
    const u=this.eDome.material.uniforms; u.t.value=t; u.k.value=1; u.ro.value=rot/(Math.PI*2);
    const a=this.L.rot, put=(m,an,y,d,k)=>{ m.position.set(Math.sin(an)*d,y,Math.cos(an)*d); m.lookAt(0,0,0); m.material.color.setScalar(k*soft); m.visible=soft>.01; }; put(this.b1,a,3.1,5.4,4.2); put(this.b2,a-2.0,1,6,2.6); put(this.b3,a+2.6,4.6,5,3.4);
    const old=this.envRT; this.envRT=this.pmrem.fromScene(this.eS,0,.1,100,{size:256}); this.scene.environment=this.envRT.texture; this.scene.environmentIntensity=inten; this.bgTex=t; old&&old.dispose(); this.touch();
  }
};

/* ============================================================
   SHIRT ART: drawn here at load, so it costs no download size
   ============================================================ */
const Art={ cache:{},
  get(k){ return this.cache[k]??=(()=>{ const t=new THREE.CanvasTexture(this[k]()); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; t.generateMipmaps=true; t.minFilter=THREE.LinearMipmapLinearFilter; return t; })(); },
  bike(){ const S=1024,c=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'), INK='#120c10';
    // striped desert sun
    x.save(); x.beginPath(); x.arc(512,430,372,0,7); x.clip(); const g=x.createLinearGradient(0,58,0,802); g.addColorStop(0,'#f7c948'); g.addColorStop(.42,'#f28a30'); g.addColorStop(.75,'#d8434e'); g.addColorStop(1,'#7c2a5c'); x.fillStyle=g; x.fillRect(0,0,S,S);
    x.globalCompositeOperation='destination-out'; for(let i=0;i<7;i++) x.fillRect(0,330+i*46,S,4+i*2.6); x.globalCompositeOperation='source-over';
    // mesas, ridges and pines
    const ridge=(col,pts)=>{ x.fillStyle=col; x.beginPath(); x.moveTo(0,S); pts.forEach(p=>x.lineTo(...p)); x.lineTo(S,S); x.fill(); }; ridge('#a83a52',[[100,560],[190,470],[250,500],[330,400],[390,455],[450,430],[560,520],[650,450],[720,380],[790,440],[850,420],[930,540]]); ridge('#5a2148',[[100,610],[200,560],[300,585],[420,530],[520,590],[640,545],[760,580],[930,530]]);
    x.fillStyle=INK; x.beginPath(); x.moveTo(100,700); x.quadraticCurveTo(300,660,470,694); x.quadraticCurveTo(700,735,930,640); x.lineTo(930,S); x.lineTo(100,S); x.fill(); for(const [a,b,h] of [[182,692,120],[226,686,84],[838,690,132],[794,706,88],[872,680,86]]) for(let i=0;i<4;i++){ const w=h*(.13+.085*i), y=b-h+i*h*.2; x.beginPath(); x.moveTo(a,y); x.lineTo(a+w,y+h*.34); x.lineTo(a-w,y+h*.34); x.fill(); }
    x.restore();
    // the bike, front wheel lifting over a crest
    x.save(); x.translate(512,520); x.rotate(-.2); x.lineCap=x.lineJoin='round'; const halo=(w,f)=>{ x.save(); x.strokeStyle='#f9dfae'; x.lineWidth=w; f(true); x.restore(); };
    const P=(d,fill=INK)=>{ const p=new Path2D(d); return h=>{ if(h) x.stroke(p); else { x.fillStyle=fill; x.fill(p); } }; }, L=(d,w,col=INK)=>{ const p=new Path2D(d); return h=>{ if(h){ const o=x.lineWidth; x.lineWidth=w+o; x.stroke(p); x.lineWidth=o; } else { x.strokeStyle=col; x.lineWidth=w; x.stroke(p); } }; };
    const wheel=(cx,cy,r)=>h=>{ if(h){ x.beginPath(); x.arc(cx,cy,r+6,0,7); x.stroke(); return; } x.fillStyle=INK; for(let i=0;i<30;i++){ x.save(); x.translate(cx,cy); x.rotate(i/30*Math.PI*2); x.fillRect(-6,-r-7,12,14); x.restore(); } x.strokeStyle=INK; x.lineWidth=20; x.beginPath(); x.arc(cx,cy,r-9,0,7); x.stroke(); x.lineWidth=2.6; x.strokeStyle=INK; for(let i=0;i<16;i++){ const a=i/16*Math.PI*2; x.beginPath(); x.moveTo(cx+Math.cos(a+.35)*13,cy+Math.sin(a+.35)*13); x.lineTo(cx+Math.cos(a)*(r-16),cy+Math.sin(a)*(r-16)); x.stroke(); } x.fillStyle=INK; x.beginPath(); x.arc(cx,cy,17,0,7); x.fill(); x.fillStyle='#f28a30'; x.beginPath(); x.arc(cx,cy,5,0,7); x.fill(); };
    const parts=[wheel(-205,92,92),wheel(222,86,100),
      L('M-205 92 L-62 58',19),L('M-150 66 L-88 -28',11), // swingarm, shock
      L('M222 86 L142 -98',15),L('M236 80 L156 -104',9), // fork
      P('M136 -92 C182 -98 246 -72 300 -22 C250 -48 196 -56 150 -58 Z'), // front fender
      P('M112 -150 L158 -152 L176 -92 L132 -84 Z'), // number plate
      L('M126 -148 L96 -186 L62 -190',11),L('M126 -148 L112 -178',8), // bars
      P('M-300 -88 C-250 -112 -196 -108 -150 -98 L-60 -96 C-20 -96 20 -126 62 -138 C92 -142 116 -128 124 -104 L108 -48 C84 -18 40 -14 6 -22 L-66 -34 C-110 -42 -132 -66 -168 -76 C-214 -84 -258 -80 -300 -88 Z'), // tail, seat and tank
      P('M20 -96 L112 -92 L92 6 L48 34 Z'), // shroud
      L('M112 -82 L74 74',12),L('M74 74 L-60 82',12),L('M-58 -40 L-62 60',12), // frame
      P('M-52 2 L10 -18 L62 4 L72 66 L46 88 L-50 88 L-70 52 Z'),P('M-12 -26 L38 -30 L46 14 L-6 16 Z'), // engine
      L('M44 2 C96 18 92 62 40 58 C-20 52 -84 26 -126 -10',12),L('M-120 -14 L-206 -46',24), // exhaust
      L('M-22 92 L-52 108',9)];
    for(const p of parts) halo(9,p); for(const p of parts) p(false);
    x.strokeStyle='#f28a30'; x.lineWidth=5; x.stroke(new Path2D('M-140 -84 L-58 -82 C-18 -82 26 -108 66 -122')); x.stroke(new Path2D('M40 -72 L88 -70 L78 -30')); x.lineWidth=3; for(let i=0;i<5;i++) x.stroke(new Path2D(`M${-6+i*2} ${-20+i*8} L${36+i*1.5} ${-23+i*8}`)); x.strokeStyle='#d8434e'; x.lineWidth=5; x.beginPath(); x.arc(4,52,22,0,7); x.stroke(); x.fillStyle='#f9dfae'; x.font='700 34px Arial Black,Arial,sans-serif'; x.textAlign='center'; x.fillText('24',144,-104); x.restore();
    // thrown dirt
    x.fillStyle='#f28a30'; let s=7; const r=()=>(s=(s*16807)%2147483647)/2147483647; for(let i=0;i<46;i++){ const t=r(); x.globalAlpha=.9-t*.5; x.beginPath(); x.arc(268-t*190,668-r()*150*t-r()*16,2+r()*6*(1-t*.5),0,7); x.fill(); } x.globalAlpha=1;
    // lettering
    x.textAlign='center'; x.fillStyle='#f7c948'; x.font='900 104px "Arial Black",Impact,Arial,sans-serif'; const w=x.measureText('BORN TO LIVE').width; x.save(); x.translate(512,912); x.scale(Math.min(1.1,860/w),1); x.fillText('BORN TO LIVE',0,0); x.restore(); x.fillStyle='#d8434e'; x.fillRect(82,938,860,10); x.fillStyle='#f28a30'; x.fillRect(172,958,680,6);
    // a softly worn screen print
    x.globalCompositeOperation='destination-out'; for(let i=0;i<1500;i++){ x.globalAlpha=.25+r()*.5; x.fillRect(r()*S,r()*S,1+r()*3,1+r()*3); } x.globalAlpha=1; x.globalCompositeOperation='source-over'; return c; }
};
/* paisley bandana square, redrawn whenever its colour changes; the corner at 0,0 is a hanging tip */
Art.paisley=function(col){ const S=512,c=this._p??=document.createElement('canvas'); c.width=c.height=S; const x=c.getContext('2d'), W='#fbf4f4', K='rgba(20,8,14,.8)'; x.fillStyle=col; x.fillRect(0,0,S,S);
  const drop=(a,b,r,t,f)=>{ x.save(); x.translate(a,b); x.rotate(t); if(f) x.scale(-1,1); x.scale(r/40,r/40); const p=new Path2D('M0 40 C-34 40 -40 4 -22 -14 C-8 -28 6 -26 10 -46 C24 -26 36 -6 32 14 C28 32 16 40 0 40 Z'); x.fillStyle=W; x.fill(p); x.save(); x.translate(0,8); x.scale(.66,.62); x.fillStyle=col; x.fill(p); x.translate(0,8); x.scale(.55,.5); x.fillStyle=W; x.fill(p); x.restore(); x.fillStyle=W; for(let i=0;i<13;i++){ const q=i/13*6.283; x.beginPath(); x.arc(Math.cos(q)*47,Math.sin(q)*45+4,3.2,0,7); x.fill(); } x.restore(); };
  const flower=(a,b,r)=>{ x.fillStyle=W; for(let i=0;i<8;i++){ x.beginPath(); x.ellipse(a+Math.cos(i*.785)*r*.62,b+Math.sin(i*.785)*r*.62,r*.34,r*.17,i*.785,0,7); x.fill(); } x.fillStyle=K; x.beginPath(); x.arc(a,b,r*.2,0,7); x.fill(); };
  for(const f of [0,1]){ x.save(); if(f) x.transform(0,1,1,0,0,0); x.fillStyle=W; x.fillRect(0,14,S,5); x.fillRect(0,78,S,4); for(let i=0;i<12;i++){ const a=26+i*44; x.fillStyle=W; x.beginPath(); x.ellipse(a,48,13,22,0,0,7); x.fill(); x.fillStyle=col; x.beginPath(); x.ellipse(a,48,7.5,15,0,0,7); x.fill(); x.fillStyle=W; x.beginPath(); x.arc(a,48,3.6,0,7); x.fill(); x.beginPath(); x.arc(a+22,30,3.4,0,7); x.fill(); x.beginPath(); x.arc(a+22,66,3.4,0,7); x.fill(); } x.restore(); }
  drop(150,150,46,.75); drop(292,140,36,2.2,1); drop(140,292,36,-.6,1); drop(300,300,50,.75); drop(430,150,36,.4); drop(150,430,36,1.1); drop(440,300,34,2.6,1); drop(300,440,34,-1,1); drop(430,430,46,.75); for(const [a,b] of [[220,220],[370,220],[220,370],[372,372],[215,115],[115,215],[360,110],[110,360],[490,230],[230,490]]) flower(a,b,19); x.fillStyle=W; for(let i=0;i<90;i++){ const a=96+(i*97)%410,b=96+(i*61)%410; x.beginPath(); x.arc(a,b,1.8,0,7); x.fill(); }
  const t=this._pt??=(()=>{ const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=8; return t; })(); t.needsUpdate=true; return t; };
/* a chest print is projected straight onto the shirt as worn, so it never warps with the body underneath */
Art.place=function(g){ const V=g.V,n0=g.n0; if(!g.pin){ const near=y=>{ let b=0,d=9; for(let i=0;i<n0;i++){ const x=g.rest[i*3],q=Math.abs(x)*2+Math.abs(g.rest[i*3+1]-y); if(g.rest[i*3+2]>.5&&q<d){ d=q;b=i; } } return b; }; g.pin=[near(5.02),near(2.95)]; g.mesh.geo.setAttribute('aG',new THREE.BufferAttribute(new Float32Array(g.mesh.rp.length*2),2)); }
  const [a,b]=g.pin.map(i=>i*3), ux=V[a]-V[b],uy=V[a+1]-V[b+1],l=Math.hypot(ux,uy)||1, s=l*1.04, cx=(V[a]+V[b])/2,cy=(V[a+1]+V[b+1])/2, A=g.mesh.geo.attributes.aG; g.mesh.rp.forEach((v,i)=>{ const x=V[v*3]-cx,y=V[v*3+1]-cy; if(g.e.zip){ A.array[i*2]=(x*uy-y*ux)/l; return; } A.array[i*2]=(x*uy-y*ux)/l/s+.5; A.array[i*2+1]=(x*ux+y*uy)/l/s+.5; }); A.needsUpdate=true; };

/* ============================================================
   TAILOR: clothes cut straight from the body surface.
   A pattern is a signed distance on the neutral body (dm, positive inside).
   The surface is split finely, cut along the zero line, lifted off the skin,
   then pulled taut so cloth spans hollows instead of sinking into them.
   ============================================================ */
const sstep=(a,b,x)=>{ x=clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); };
const smin=(k,...a)=>a.reduce((p,q)=>{ const h=clamp(.5+.5*(q-p)/k,0,1); return lerp(q,p,h)-k*h*(1-h); }), smax=(k,...a)=>-smin(k,...a.map(x=>-x));
const PL=(...k)=>x=>{ if(x<=k[0][0]) return k[0][1]; for(let i=1;i<k.length;i++) if(x<=k[i][0]){ const [a,b]=k[i-1],[c,d]=k[i], u=(x-a)/(c-a), t=u*u*(3-2*u); return b+(d-b)*(t*.55+u*.45); } return k[k.length-1][1]; };
const Tailor={
  init(){ // smooth coordinates for every body point: side distance, height, front or back, distance along the arm
    const H=Human,V=H.V0,n=13380,Q=H.body[0]; this.kind=new Uint8Array(n); const ta=this.ta=new Float32Array(n), fr=this.fr=new Float32Array(n);
    const zc=this.zc=PL([-7.5,.0],[-4,.25],[-.5,.2],[.6,.25],[1.6,.47],[2.6,.65],[3.6,.58],[4.6,.38],[5.6,.2],[6.4,.45]), xl=PL([4.4,1.33],[5,1.27],[5.8,1.4]);
    for(let v=0;v<n;v++){ const b=H.bones[H.si[v]][0], ax=Math.abs(V[v*3]),y=V[v*3+1],z=V[v*3+2]; this.kind[v]=/^(head|jaw)/.test(b)?5:/^(neck03|finger|wrist)/.test(b)?2:/^foot/.test(b)?3:/^(upperarm|lowerarm)/.test(b)?1:0; fr[v]=sstep(-.3,.3,z-zc(y));
      if(/^(upperarm|lowerarm|wrist|finger)/.test(b)){ let t=(ax-1.68)*.636-(y-5.25)*.772; if(t>2.28) t=2.28+Math.max(0,((ax-3.13)*1.18-(y-3.49)*1.04+(z-.13)*1.63)/2.265); ta[v]=lerp(ax-xl(y),t,sstep(.2,1.2,t)); } else ta[v]=ax-xl(y)-(y<4.4?(4.4-y)*1.5:0); }
    const A=this.adj=Array.from({length:n},()=>new Set()); for(let f=0;f<Q.length;f+=4) for(let i=0;i<4;i++){ const a=Q[f+i],b=Q[f+(i+1)%4]; if(a!==b){ A[a].add(b);A[b].add(a); } }
    for(const F of [ta,ta,ta,fr]){ const o=F.slice(); for(let v=0;v<n;v++){ let s=0; for(const w of A[v]) s+=o[w]; F[v]=o[v]*.4+s/A[v].size*.6; } }
    const m=new SubMesh(H.NV,H.body[0],H.body[1],H.uv,0); m.update(V); this.N=m.N; { const el=this.el=new Float32Array(n); for(let v=0;v<n;v++){ let e=0; for(const w of A[v]) e+=Math.hypot(V[v*3]-V[w*3],V[v*3+1]-V[w*3+1],V[v*3+2]-V[w*3+2]); el[v]=e/A[v].size; } let y=0,k=0; for(let v=0;v<n;v++) if(Math.abs(V[v*3])<.2&&V[v*3+1]>.9&&V[v*3+1]<2.3&&fr[v]>.6){ const w=Math.max(0,.09-el[v])**2; y+=V[v*3+1]*w; k+=w; } this.zones=[[.8,3.79,.21],[-.8,3.79,.21],[0,k?y/k:1.6,.17]]; }
    for(let i=0;i<n;i++){ const l=Math.hypot(m.N[i*3],m.N[i*3+1],m.N[i*3+2])||1; for(let c=0;c<3;c++) m.N[i*3+c]/=l; } },
  make(e){
    if(!this.N) this.init(); const H=Human,V=H.V0,Q=H.body[0],T=H.body[1],D=e.cut,s=D.s||2,g=new Garment(), id=new Map(),R=[],W=[],O=[],Sd=[],tris=[],tuv=[],uid=new Map(),uv=[], F={};
    const val=(k,w)=>{ let x=0,y=0,z=0,ta=0,fr=0; for(let i=0;i<3;i++){ const v=k[i],q=w[i]; if(!q) continue; x+=V[v*3]*q;y+=V[v*3+1]*q;z+=V[v*3+2]*q; ta+=this.ta[v]*q; fr+=this.fr[v]*q; } F.x=x;F.ax=Math.abs(x);F.y=y;F.z=z;F.ta=ta;F.fr=fr; return F; };
    const vert=(k,w,sd)=>{ const a=[0,1,2].filter(i=>w[i]>1e-6).sort((p,q)=>k[p]-k[q]), key=a.map(i=>k[i]+':'+Math.round(w[i]*4096)).join(); let r=id.get(key); if(r===undefined){ r=R.length/3; id.set(key,r); R.push(...k); W.push(...w); const f=val(k,w), o=D.off?D.off(f):.05; let nx=0,ny=0,nz=0; for(let i=0;i<3;i++) for(let c=0;c<1;c++){ nx+=this.N[k[i]*3]*w[i];ny+=this.N[k[i]*3+1]*w[i];nz+=this.N[k[i]*3+2]*w[i]; } const l=o/(Math.hypot(nx,ny,nz)||1); O.push(nx*l,ny*l,nz*l); Sd.push(Math.max(0,sd)); } return r; };
    const tc=(u,v)=>{ const k=Math.round(u*2e4)*40000+Math.round(v*2e4); let r=uid.get(k); if(r===undefined){ r=uv.length/2; uid.set(k,r); uv.push(u,v); } return r; };
    const mix3=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
    for(let f=0;f<Q.length;f+=4) for(const c of Q[f+2]===Q[f+3]?[[0,1,2]]:[[0,1,2],[0,2,3]]){ const k=c.map(i=>Q[f+i]); if(k.some(v=>this.kind[v]>=(D.feet?4:2)&&!(D.neck&&(this.kind[v]!==5||V[v*3+2]<.95&&V[v*3+1]<6.6)&&V[v*3+1]>5.3&&Math.abs(V[v*3])<1)&&!(D.cuff&&V[v*3+1]<4))) continue; const ut=c.map(i=>[H.uv[T[f+i]*2],H.uv[T[f+i]*2+1]]);
      const G=[]; let any=0; for(let i=0;i<=s;i++){ G[i]=[]; for(let j=0;j<=s-i;j++){ const w=[(s-i-j)/s,i/s,j/s], d=D.f(val(k,w)); if(d>0) any=1; G[i][j]={w,d}; } } if(!any) continue;
      const cell=(...p)=>{ const poly=[]; for(let i=0;i<3;i++){ const a=p[i],b=p[(i+1)%3]; if(a.d>0) poly.push([a.w,a.d]); if((a.d>0)!==(b.d>0)){ let lo=a,hi=b; let t=clamp(a.d/(a.d-b.d),.06,.94); poly.push([mix3(a.w,b.w,t),0]); } } if(poly.length<3) return; const vi=poly.map(([w,d])=>vert(k,w,d)), ti=poly.map(([w])=>tc(ut[0][0]*w[0]+ut[1][0]*w[1]+ut[2][0]*w[2],ut[0][1]*w[0]+ut[1][1]*w[1]+ut[2][1]*w[2])); if(vi.length===3){ vi.push(vi[2]); ti.push(ti[2]); } tris.push(...vi); tuv.push(...ti); };
      for(let i=0;i<s;i++) for(let j=0;j<s-i;j++){ cell(G[i][j],G[i+1][j],G[i][j+1]); if(i+j<s-1) cell(G[i+1][j],G[i+1][j+1],G[i][j+1]); } }
    // turned-under hems give every edge some thickness
    const n0=R.length/3, ec=new Map(); for(let f=0;f<tris.length;f+=4){ const k=tris[f+2]===tris[f+3]?3:4; for(let i=0;i<k;i++){ const a=tris[f+i],b=tris[f+(i+1)%k],q=a<b?a*1e6+b:b*1e6+a; const o=ec.get(q); if(o) o[0]++; else ec.set(q,[1,a,b,tuv[f+i],tuv[f+(i+1)%k]]); } }
    const lip=new Map(), par=[], lp=a=>{ let r=lip.get(a); if(r===undefined){ r=n0+par.length; par.push(a); lip.set(a,r); for(let c=0;c<3;c++){ R.push(R[a*3+c]); W.push(W[a*3+c]); O.push(-O[a*3+c]*.2); } Sd.push(0); } return r; };
    const nb=Array.from({length:n0},()=>new Set()); for(const [c,a,b,ua,ub] of ec.values()){ nb[a].add(b); nb[b].add(a); if(c===1&&Sd[a]===0&&Sd[b]===0){ tris.push(b,a,lp(a),lp(b)); tuv.push(ub,ua,ua,ub); } }
    const st=this.st=new Int32Array(n0+1), li=[]; for(let i=0;i<n0;i++){ st[i]=li.length; for(const w of nb[i]) li.push(w); } st[n0]=li.length;
    const n=R.length/3; Object.assign(e,{nv:n,sc:[[5399,11998,1.4],[791,881,2.4],[962,5320,2.0]]}); Object.assign(g,{e,n,n0,rest:Float32Array.from({length:n0*3},(_,i)=>{ const v=i/3|0,c=i%3; return V[R[v*3]*3+c]*W[v*3]+V[R[v*3+1]*3+c]*W[v*3+1]+V[R[v*3+2]*3+c]*W[v*3+2]; }),st,li:Int32Array.from(li,x=>x*3),every:Int32Array.from({length:n0},(_,i)=>i),par:Int32Array.from(par),ref:Uint16Array.from(R),w:Float32Array.from(W),of:Float32Array.from(O),sd:Float32Array.from(Sd),V:new Float32Array(n*3),cut:D});
    g.flat=[]; g.front=new Set(); g.ten=new Float32Array(n0); for(let i=0;i<n0;i++){ const f=val([R[i*3],R[i*3+1],R[i*3+2]],[W[i*3],W[i*3+1],W[i*3+2]]); let t=D.ten??1; t*=1-.85*Math.exp(-Math.pow((f.ta-.05)/.45,2))*(f.y>3.6?1:0); if(f.y<-.35) t*=1-.9*Math.exp(-Math.pow(f.ax/.3,2))*sstep(-.35,-.7,f.y)*(1-f.fr*.9); if(f.ax<.6&&f.y>-.82&&f.y<.5&&f.fr>.45&&D.pull>40){ t=1; g.front.add(i); } g.ten[i]=t; if(f.fr>.55&&g.sd[i]>0) this.zones.forEach((z,q)=>{ const r=Math.hypot(f.x-z[0],f.y-z[1])/z[2]; if(r<1) g.flat.push([i,f.x,f.y,q,r]); }); }
    // moulded zones are rebuilt from the ring of cloth around them
    { const inn=new Set(g.flat.map(x=>x[0])), Z=g.zones=[[],[],[]]; for(const [i,,,q] of g.flat) for(const w of nb[i]) if(!inn.has(w)&&!Z[q].some(r=>r[0]===w)){ const f=val([R[w*3],R[w*3+1],R[w*3+2]],[W[w*3],W[w*3+1],W[w*3+2]]); Z[q].push([w,f.x,f.y]); } g.flat=g.flat.filter(x=>Z[x[3]].length>5).map(([i,x,y,q,r])=>{ const k=Z[q].map(([w,X,Y])=>[w,1/((X-x)**2+(Y-y)**2+1e-4)**1.5]), t=k.reduce((a,b)=>a+b[1],0); k.forEach(e=>e[1]/=t); return {i,z:q,q:k,b:1-r*r}; }); }
    // the body has finely detailed spots; cloth over them needs extra relaxing to lie smooth
    { const grow=(S,k)=>{ for(let i=0;i<k;i++) for(const v of [...S]) for(const w of nb[v]) if(g.sd[w]>0) S.add(w); return [...S]; }; g.halo=grow(new Set(g.flat.map(x=>x.i)),2); const D=new Set(); for(let i=0;i<n0;i++) if(g.sd[i]>0){ let e=0; for(let c=0;c<3;c++) e+=this.el[R[i*3+c]]*W[i*3+c]; const y=V[R[i*3]*3+1]; if(e<.13&&y<4.6||g.front.has(i)) D.add(i); } g.den=grow(D,3); }
    g.edge=[]; for(const [c,a,b] of ec.values()) if(c===1&&g.sd[a]===0&&g.sd[b]===0&&a<n0&&b<n0) g.edge.push(a,b);
    g.mesh=new SubMesh(n,Uint32Array.from(tris),Uint32Array.from(tuv),Float32Array.from(uv),0); g.soft=Tailor.soft; g.rimEase=Tailor.rimEase; g.fit=Tailor.fit; g.stretch=Tailor.stretch; return g; },
  fit(loose=0){ Garment.prototype.fit.call(this,loose*5); const {V,n0,st,li,ten,mesh,cut}=this, N=mesh.N, T=cut.pull??24, tmp=this.tmp=this.tmp||new Float32Array(n0*3);
    // hems follow a clean line, whatever triangles they cross
    if(!this.en){ const c=this.en=new Map(), E=this.edge; for(let i=0;i<E.length;i+=2) for(const [a,b] of [[E[i],E[i+1]],[E[i+1],E[i]]]){ if(!c.has(a)) c.set(a,[]); c.get(a).push(b); } this.ed=[...c].filter(x=>x[1].length===2).map(([a,[b,d]])=>[a*3,b*3,d*3]); }
    for(let it=0;it<(cut.es??10);it++){ const o=this.ed.map(([a,b,d])=>[(V[b]+V[d])/2-V[a],(V[b+1]+V[d+1])/2-V[a+1],(V[b+2]+V[d+2])/2-V[a+2]]); this.ed.forEach(([a],i)=>{ V[a]+=o[i][0]*.5;V[a+1]+=o[i][1]*.5;V[a+2]+=o[i][2]*.5; }); }
    const S0=cut.sm??(cut.s>3?8:cut.s>2?5:3), sd=this.sd; for(let it=0;it<S0;it++){ for(let i=0;i<n0;i++){ if(!(sd[i]>0)) continue; let x=0,y=0,z=0; const a=st[i],b=st[i+1],k=1/(b-a); for(let q=a;q<b;q++){ const w=li[q]; x+=V[w];y+=V[w+1];z+=V[w+2]; } const p=i*3; tmp[p]=(x*k-V[p])*.6;tmp[p+1]=(y*k-V[p+1])*.6;tmp[p+2]=(z*k-V[p+2])*.6; } for(let i=0;i<n0*3;i++) V[i]+=tmp[i]; }
    // outward-only pull, updated in place so tension spreads fast
    const D=this.den, pull=(list,m,w)=>{ for(let it=0;it<m;it++) for(let h=0;h<list.length;h++){ const i=list[h],p=i*3,nx=N[p],ny=N[p+1],nz=N[p+2]; let x=0,y=0,z=0; const a=st[i],b=st[i+1],k=1/(b-a); for(let q=a;q<b;q++){ const t=li[q]; x+=V[t];y+=V[t+1];z+=V[t+2]; } const d=(x*k-V[p])*nx+(y*k-V[p+1])*ny+(z*k-V[p+2])*nz; if(d>0){ const f=d*w*ten[i]; V[p]+=nx*f;V[p+1]+=ny*f;V[p+2]+=nz*f; } } };
    const unit=()=>{ mesh.update(V); for(let i=0;i<n0*3;i+=3){ const l=1/(Math.hypot(N[i],N[i+1],N[i+2])||1); N[i]*=l;N[i+1]*=l;N[i+2]*=l; } };
    const e=Tailor.quick?.12:.22; unit(); pull(this.every,Math.ceil(T*e),1.35); if(!Tailor.quick) unit(); pull(this.every,Math.ceil(T*e),1.35); pull(D,Tailor.quick?14:34,1.4);
    this.soft(); mesh.update(V);
    Tailor.lips(this); mesh.update(V); },
  /* moulded cups: the fabric over the tip of the bust is rebuilt from the ring around it */
  soft(){ if(!this.flat.length) return; const V=this.V,N=this.mesh.N,{st,li,halo}=this;
    const dome=this.zones.map(z=>{ if(z.length<6) return null; let c=[0,0,0],a=[0,0,0]; for(const [w] of z){ const l=Math.hypot(N[w*3],N[w*3+1],N[w*3+2])||1; for(let k=0;k<3;k++){ c[k]+=V[w*3+k]/z.length; a[k]+=N[w*3+k]/l; } } const l=Math.hypot(...a)||1; a=a.map(x=>x/l); let r=0,cs=0; for(const [w] of z){ const q=Math.hypot(N[w*3],N[w*3+1],N[w*3+2])||1; r+=Math.hypot(V[w*3]-c[0],V[w*3+1]-c[1],V[w*3+2]-c[2])/z.length; cs+=(N[w*3]*a[0]+N[w*3+1]*a[1]+N[w*3+2]*a[2])/q/z.length; } cs=clamp(cs,.2,1); return a.map(x=>x*r*Math.sqrt(1-cs*cs)/(1+cs)); });
    for(const {i,z,q,b} of this.flat){ let x=0,y=0,w0=0; for(const [w,k] of q){ x+=V[w*3]*k;y+=V[w*3+1]*k;w0+=V[w*3+2]*k; } const h=dome[z],p=i*3; V[p]=x+h[0]*b;V[p+1]=y+h[1]*b;V[p+2]=w0+h[2]*b; }
    for(let it=0;it<5;it++) for(const i of halo){ let x=0,y=0,z=0; const a=st[i],b=st[i+1],k=1/(b-a); for(let q=a;q<b;q++){ const w=li[q]; x+=V[w];y+=V[w+1];z+=V[w+2]; } const p=i*3; V[p]=x*k;V[p+1]=y*k;V[p+2]=z*k; } },
  /* after cloth is pushed clear of the skin, ease the rim so hems and collars stay one clean curve */
  rimEase(k=7){ const {V,st,li,sd,n0}=this; if(!this.ed) return; if(!this.rim){ const a=[]; for(let i=0;i<n0;i++) if(sd[i]>0&&sd[i]<.2) a.push(i); this.rim=Int32Array.from(a); } const E=this.ed; for(let it=0;it<k;it++){ let px=0; const o=new Float32Array(E.length*3); for(let i=0;i<E.length;i++){ const [a,b,d]=E[i]; for(let c=0;c<3;c++) o[i*3+c]=((V[b+c]+V[d+c])/2-V[a+c])*.55; } for(let i=0;i<E.length;i++){ const a=E[i][0]; V[a]+=o[i*3];V[a+1]+=o[i*3+1];V[a+2]+=o[i*3+2]; } if(it>=k-5) for(const i of this.rim){ let x=0,y=0,z=0; const a=st[i],b=st[i+1],w=1/(b-a); for(let q=a;q<b;q++){ const t=li[q]; x+=V[t];y+=V[t+1];z+=V[t+2]; } const p=i*3; V[p]+=(x*w-V[p])*.7;V[p+1]+=(y*w-V[p+1])*.7;V[p+2]+=(z*w-V[p+2])*.7; } } },
  stretch(P){ if(this.fb&&!this.fb.cutdone){ const no=new Set(this.flat.map(x=>x.i)), b=this.fb; for(let i=0;i<b.I.length;i++) if(b.I[i]>=this.n0||no.has(b.I[i])) b.g[i]=-9; b.cutdone=1; } Garment.prototype.stretch.call(this,P); this.rimEase(); this.soft(); this.mesh.update(this.V); Tailor.lips(this); this.mesh.update(this.V); },
  /* a top worn over trousers is lifted clear of them */
  over(u,o){ const k='o'+o.id; if(!u[k]) u[k]=u.neutral(()=>{ const V=u.V.slice(),N=u.mesh.N.slice(0,u.n*3); return o.bind(V,N,u.n); }); const b=u[k],P=o.mesh.P,V=u.V; for(let i=0;i<b.I.length;i++){ if(b.W[i*4+3]>.1) continue; const [d,x,y,z]=Garment.gap(V,P,b,i); if(d<.05){ const e=Math.min(.6,.05-d),v=b.I[i]*3; V[v]+=x*e;V[v+1]+=y*e;V[v+2]+=z*e; } } u.mesh.update(V); Tailor.lips(u); u.mesh.update(V); },
  lips(g){ const {V,n0,par,st,li,sd}=g,N=g.mesh.N; for(let i=0;i<par.length;i++){ const v=par[i],a=v*3,b=(n0+i)*3; let x=0,y=0,z=0; for(let q=st[v];q<st[v+1];q++){ const w=li[q]; if(sd[w/3]>0){ x+=N[w];y+=N[w+1];z+=N[w+2]; } } if(!x&&!y&&!z){ x=N[a];y=N[a+1];z=N[a+2]; } const l=.05/(Math.hypot(x,y,z)||1); V[b]=V[a]-x*l;V[b+1]=V[a+1]-y*l;V[b+2]=V[a+2]-z*l; } }
};

/* ---------- pattern pieces ---------- */
const CUT=(()=>{
  // necklines: height of the opening at the centre front and back, and how fast it climbs toward the shoulder
  const neck=(yf,kf,pf,yb,kb,pb=2)=>f=>{ const a=yf+kf*Math.pow(f.ax,pf), b=yb+kb*Math.pow(f.ax,pb), g=Math.max(1,(kf*pf*Math.pow(Math.max(f.ax,.1),pf-1))*f.fr); const w=sstep(-.45,.75,f.z); return (lerp(b,a,w)-f.y)/Math.min(g,2.4); };
  const crew=neck(5.3,1.05,2,5.72,.25), wide=neck(4.95,1.1,2,5.5,.5), scoop=neck(4.45,1.75,2,5.3,.75), vee=neck(4.35,1.75,1,5.68,.3), deepV=neck(3.35,2.7,1,4.9,1.0), boat=neck(5.3,.3,2,5.55,.12), mock=f=>6.12+.16*(f.z<.4?.4-f.z:0)-f.y-.28*Math.max(0,f.z-.3);
  const sleeve=t=>f=>t-f.ta, hem=y=>f=>f.y-y, waist=(y,dip=0)=>f=>y-dip*f.fr*(1-Math.min(1,f.ax/1.5))-f.y;
  const all=(k,...p)=>f=>smin(k,...p.map(q=>q(f)));
  // leg openings: crotch height, side height, curve in front and behind
  const leg=(yc,yh,pf,pb,ybk=yh)=>f=>{ const a=clamp((f.ax-.16)/1.5,0,1.4), F=yc+(yh-yc)*Math.pow(a,pf), B=yc+.02+(ybk-yc)*Math.pow(a,pb), y=lerp(B,F,f.fr); const gs=f.ax<.17?.5:9; return smax(.05,(f.y-y)/1.5, f.y>-1.05&&f.ax<.2?Math.min(.17-f.ax,f.y+.85):-9); };
  const strap=(xf,xb,w,yf,yb)=>f=>smin(.03,w-Math.abs(f.ax-lerp(xb(f.y),xf(f.y),f.fr)),lerp(f.y-yb,f.y-yf,f.fr));
  // bra: a band under the bust, shaped cups, wings round the back, straps
  const bra=(top,o={})=>{ const bb=o.band??2.98, wt=o.wing??.42, wf=PL(...top); return f=>{ const back=PL([.0,bb+wt*(o.bk??1)],[.7,bb+wt],[1.5,bb+wt+.1])(f.ax), up=lerp(back,wf(f.ax),sstep(.35,.75,f.fr)); const body=smin(.06,(up-f.y)*.8,f.y-bb+.02*f.ax,.3-f.ta-(f.y<4.4?(4.4-f.y)*0:0)); if(!o.sx) return body; return smax(.05,body,strap(o.sx,o.sxb||o.sx,o.sw||.065,wf(.95)-.25,bb+.1)(f)); }; };
  const S0=PL([3.6,.92],[4.6,1.0],[5.8,.92]), Sb=PL([3.2,.62],[4.6,.82],[5.8,.92]);
  const tight=()=>.045, tee=(a=.1,b=.2)=>f=>f.ta>0?lerp(.09,.17,sstep(0,1.2,f.ta)):lerp(b,a,sstep(1.5,4.4,f.y)), pant=(...k)=>{ const p=PL(...k); return f=>p(f.y); };
  const tank=neck(4.7,1.5,2,5.1,.85);
  const B=(top,o,x)=>({f:bra(top,o),s:4,off:()=>.05,pull:70,...x}), K=(f,x)=>({f,s:3,off:()=>.045,pull:40,...x}), Tt=(f,x)=>({f,s:2,off:tee(),pull:34,...x}), P2=(f,x)=>({f,s:2,pull:14,ten:.8,...x});
  const L=[], add=(c,l,cut,o)=>L.push({c,l,cut,...o});
  /* bras */
  add('utop','Everyday bra',B([[0,3.42],[.3,3.55],[.85,4.42],[1.05,4.44],[1.5,3.62]],{sx:S0,sxb:Sb}),{col:'#d9b3a1',tw:.055});
  add('utop','Plunge bra',B([[0,3.16],[.14,3.2],[.5,3.85],[.95,4.5],[1.12,4.4],[1.55,3.5]],{sx:S0,sxb:Sb,sw:.055}),{col:'#6b1f2c',tw:.05,tc:'#2b0c12',pat:9,c2:'#8f3040'});
  add('utop','Bralette',B([[0,3.55],[.35,3.95],[.9,4.5],[1.1,4.42],[1.5,3.55]],{sx:S0,sxb:Sb,sw:.05,band:2.8,wing:.5}),{col:'#2a2a33',tw:.07,tc:'#17171d',pat:9,c2:'#4a4a58'});
  add('utop','Strapless bra',B([[0,3.75],[.4,4.05],[.85,4.3],[1.3,4.05],[1.6,3.7]],{band:2.9,wing:.62}),{col:'#efe6da',tw:.06});
  add('utop','Racerback bra',{f:all(.06,tank,f=>-.02-f.ta-(1-f.fr)*sstep(3.3,4.3,f.y)*.55,hem(2.85)),s:3,off:()=>.05,pull:70},{col:'#2f5d62',tw:.09,tc:'#17343a'});
  /* briefs and shorts worn as underwear */
  const wz=1.0;
  add('ubot','Hipster',K(all(.04,waist(.95,.12),leg(-.72,.35,1.25,1.7,.1))),{col:'#2b2b36',tw:.06});
  add('ubot','High-cut briefs',K(all(.04,waist(1.25,.15),leg(-.72,.98,.85,1.25,.55))),{col:'#b5768a',tw:.05,pat:9,c2:'#d3a0b0'});
  add('ubot','High-waist briefs',K(all(.04,waist(2.0),leg(-.72,.25,1.2,1.8,.0))),{col:'#e9dfd0',tw:.08});
  add('ubot','Boy shorts',K(all(.04,waist(.9),f=>f.y+.95+.35*(1-f.fr)*0)),{col:'#5a3a6b',tw:.07,tc:'#2d1b38'});
  add('ubot','Boxer briefs',K(all(.04,waist(1.15),hem(-1.75)),{s:2}),{col:'#33404f',tw:.22,tc:'#12161c',topTrim:1});
  add('ubot','Boxers',K(all(.04,waist(1.15),hem(-1.55)),{s:2,off:pant([-1.6,.34],[-.4,.2],[1,.06])}),{col:'#d8d4cc',c2:'#33527a',pat:4,tw:.16,topTrim:1,fold:.7});
  /* swimwear */
  const oneLeg=leg(-.72,.75,1.0,1.55,.35), sw={gloss:.25,sw:1};
  add('utop','One-piece swimsuit',K(all(.05,scoop,f=>-.2-f.ta,oneLeg),{pull:60}),{full:1,col:'#1f3f66',tw:.045,...sw});
  add('utop','Racing swimsuit',K(all(.05,neck(4.85,1.4,2,4.9,.9,2),f=>-.12-f.ta-(1-f.fr)*sstep(2.6,4.2,f.y)*.62,leg(-.72,.9,.9,1.4,.45)),{pull:60}),{full:1,col:'#16181d',tw:.05,tc:'#c8352c',side:.24,sdc:'#c8352c',...sw});
  add('utop','Plunge swimsuit',K(all(.05,neck(3.0,2.75,1,2.6,2.6,1),f=>-.22-f.ta,leg(-.72,1.25,.8,1.3,.6)),{pull:60}),{full:1,col:'#7a1f3a',tw:.045,...sw});
  add('utop','Retro swimsuit',K(all(.05,f=>lerp(3.9,4.15+.28*Math.cos(Math.min(f.ax,1.3)*4.8+Math.PI)*.6,f.fr)-f.y,f=>.08-f.ta,f=>f.y+.78),{pull:60}),{full:1,col:'#b3262e',c2:'#f3ece2',pat:3,tw:.05,...sw});
  add('utop','Rash guard',Tt(all(.05,mock,sleeve(4.35),hem(.55)),{off:tight,neck:1,cuff:1}),{col:'#23495e',tw:.05,side:.3,sdc:'#e2ddd2',...sw});
  add('utop','Wetsuit',Tt(all(.05,mock,sleeve(4.4),hem(-7.0)),{off:()=>.06,neck:1,cuff:1}),{full:1,col:'#15171b',tw:.06,side:.42,sdc:'#2f6f8a',...sw});
  add('utop','Shorty wetsuit',Tt(all(.05,mock,sleeve(1.7),hem(-2.0)),{off:()=>.06,neck:1}),{full:1,col:'#191b20',tw:.06,side:.42,sdc:'#c9622e',...sw});
  add('ubot','Swim briefs',K(all(.04,waist(.85,.1),leg(-.72,.4,1.15,1.7,.1))),{col:'#1f5a8a',tw:.05,tc:'#e9e6df',...sw});
  add('ubot','Jammers',K(all(.04,waist(1.05),hem(-3.0)),{s:2}),{col:'#14161b',tw:.05,side:.3,sdc:'#2f8fb0',...sw});
  add('ubot','Board shorts',K(all(.04,waist(1.05),hem(-2.9)),{s:2,off:pant([-3,.5],[-1,.3],[.3,.14],[1,.06])}),{col:'#e08a3c',c2:'#1f6f7a',pat:5,tw:.12,topTrim:1,fold:.8,sw:1});
  /* tops */
  add('top','Dirt bike tee',Tt(all(.05,crew,sleeve(1.2),hem(.72)),{off:tee(.075,.12),pull:50}),{col:'#141417',tw:.1,gfx:'bike',fold:.55});
  add('top','Riding jacket',Tt(all(.05,f=>6.02-f.y-.35*Math.max(0,f.z-.15)-1.3*Math.max(0,f.z-.7),sleeve(4.42),hem(.12)),{off:f=>f.y>5.55&&f.ta<-.2?.17:tee(.2,.26)(f),neck:1,cuff:1,pull:44}),{col:'#a3a7a2',tw:.07,tc:'#17181b',zip:1,fold:.9});
  add('top','Long-sleeve tee',Tt(all(.05,crew,sleeve(4.3),hem(.2)),{cuff:1}),{col:'#4a5a4a',tw:.1,fold:.7});
  add('top','V-neck tee',Tt(all(.05,vee,sleeve(1.35),hem(.15)),{off:tee(.1,.22)}),{col:'#efece5',tw:.09,fold:.8});
  add('top','Striped tee',Tt(all(.05,boat,sleeve(3.0),hem(.3))),{col:'#f1ece1',c2:'#1f2f4d',pat:2,tw:.08,fold:.6});
  add('top','Raglan tee',Tt(all(.05,crew,sleeve(3.1),hem(.15))),{col:'#ece8df',rag:'#23508a',tw:.1,tc:'#23508a',fold:.7});
  add('top','Henley',Tt(all(.05,crew,sleeve(4.3),hem(.1)),{cuff:1}),{col:'#7a4a35',tw:.12,btn:[4.35,5.3],fold:.8});
  add('top','Crop top',Tt(all(.05,scoop,sleeve(.85),hem(2.35)),{off:tight,s:3,pull:60}),{col:'#c65a6e',tw:.07});
  add('top','Muscle tank',Tt(all(.05,wide,f=>.02-f.ta,hem(.2)),{off:tee(.08,.2)}),{col:'#3b3f46',tw:.09,fold:.7});
  add('top','Ribbed tank',Tt(all(.05,scoop,f=>-.12-f.ta,hem(.35)),{off:tight,pull:60}),{col:'#e6dfd3',rib:1,tw:.08});
  add('top','Turtleneck',Tt(all(.05,mock,sleeve(4.35),hem(.25)),{off:()=>.075,neck:1,cuff:1}),{col:'#2a2527',rib:1,tw:.1});
  add('top','Off-shoulder top',Tt(all(.05,f=>4.78-f.y+(f.ta>0?Math.min(.55,f.ta*.35):0),sleeve(3.2),hem(1.2)),{off:()=>.07,pull:60}),{col:'#a23b3b',tw:.12,fold:.4});
  add('top','Tube top',Tt(f=>smin(.05,lerp(4.1,4.3,f.fr)-f.y,.1-f.ta,f.y-2.1),{off:()=>.055,s:3,pull:70}),{col:'#d9a63a',rib:1,tw:.09});
  add('top','Compression top',Tt(all(.05,mock,sleeve(4.35),hem(.2)),{off:tight,neck:1,cuff:1}),{col:'#1c1f25',tw:.05,side:.35,sdc:'#5e6672',gloss:.15});
  add('top','Flannel shirt',Tt(all(.05,crew,sleeve(4.3),hem(-.1)),{off:tee(.13,.25),cuff:1}),{col:'#8a2a2a',c2:'#1d1b1f',pat:10,tw:.13,btn:[-.1,5.3],bs:.62,fold:1});
  add('top','Sweatshirt',Tt(all(.05,crew,sleeve(4.3),hem(.3)),{off:tee(.18,.3),cuff:1}),{col:'#8f8c88',tw:.24,fold:1.1});
  /* trousers */
  add('bottom','Leggings',P2(all(.04,waist(1.7),hem(-7.05)),{off:tight,pull:20}),{col:'#1f2126',tw:.12,topTrim:1});
  add('bottom','Capri leggings',P2(all(.04,waist(1.6),hem(-5.2)),{off:tight,pull:20}),{col:'#4a2f52',tw:.12,topTrim:1,side:.3,sdc:'#7a5686'});
  add('bottom','Bike shorts',P2(all(.04,waist(1.6),hem(-2.6)),{off:tight,pull:20}),{col:'#24262c',tw:.12,topTrim:1});
  add('bottom','Skinny jeans',P2(all(.04,waist(1.05),hem(-6.9)),{off:pant([-7,.12],[-4,.08],[1,.06])}),{col:'#33496b',tw:.16,topTrim:1,denim:1,fold:.5});
  add('bottom','Straight jeans',P2(all(.04,waist(1.05),hem(-7.2)),{off:pant([-7.3,.42],[-5.2,.26],[-3.6,.22],[-1,.13],[1,.06]),pull:44}),{col:'#24324a',tw:.16,topTrim:1,denim:1,fold:.9});
  add('bottom','Chinos',P2(all(.04,waist(1.1),hem(-7.1)),{off:pant([-7.2,.34],[-5.2,.22],[-3.6,.2],[-1,.14],[1,.06]),pull:44}),{col:'#a88a5f',tw:.15,topTrim:1,fold:.9});
  add('bottom','Joggers',P2(all(.04,waist(1.2),hem(-6.7)),{off:pant([-6.75,.07],[-6.4,.3],[-5,.32],[-3,.28],[-.8,.2],[.9,.12],[1.2,.06]),pull:40}),{col:'#6c6f75',tw:.24,fold:1.1});
  add('bottom','Track pants',P2(all(.04,waist(1.2),hem(-7.1)),{off:pant([-7.2,.3],[-5,.28],[-3,.25],[-.8,.17],[1,.08]),pull:44}),{col:'#1b2433',tw:.2,topTrim:1,side:.17,sdc:'#e8e4da',fold:1});
  add('bottom','Camo trousers',P2(all(.04,waist(1.1),hem(-7.1)),{off:pant([-7.2,.36],[-5,.32],[-3,.28],[-.8,.17],[1,.07]),pull:44}),{col:'#6b6a48',c2:'#33382a',pat:6,tw:.16,topTrim:1,fold:1.1});
  add('bottom','Gym shorts',P2(all(.04,waist(1.15),hem(-2.3)),{off:pant([-2.4,.48],[-.8,.26],[.6,.12],[1.1,.06])}),{col:'#2c4c7a',tw:.18,topTrim:1,side:.15,sdc:'#e8e4da',fold:.9});
  add('bottom','Chino shorts',P2(all(.04,waist(1.05),hem(-2.75)),{off:pant([-2.8,.36],[-.8,.2],[.6,.1],[1.1,.06])}),{col:'#8a8f78',tw:.16,topTrim:1,fold:.7});
  add('bottom','Cutoff shorts',P2(all(.04,waist(1.0),f=>f.y+.98-.2*sstep(.5,1.7,f.ax)),{off:pant([-1,.17],[-.2,.11],[1,.06]),s:3,pull:30}),{col:'#7f9fbd',tw:.14,denim:1,topTrim:1,fray:1,fold:.45});
  add('bottom','Hot shorts',P2(all(.04,waist(1.0),f=>f.y+.95),{off:()=>.07,s:3}),{col:'#3a4f6e',tw:.12,denim:1,topTrim:1});
  /* more shirts */
  add('top','Hawaiian shirt',Tt(all(.05,vee,sleeve(1.45),hem(-.05)),{off:tee(.15,.3)}),{col:'#1f6f7a',c2:'#f0a13a',pat:5,tw:.09,btn:[-.05,4.55],bs:.66,fold:1});
  add('top','Leather jacket',Tt(all(.05,f=>5.98-f.y-.35*Math.max(0,f.z-.15)-1.3*Math.max(0,f.z-.7),sleeve(4.4),hem(.35)),{off:f=>f.y>5.55&&f.ta<-.2?.17:tee(.17,.22)(f),neck:1,cuff:1,pull:46}),{col:'#1b1817',tw:.06,tc:'#0d0c0c',zip:1,fold:1.2,gloss:.3});
  add('top','Tie-dye tee',Tt(all(.05,crew,sleeve(1.35),hem(.1)),{off:tee(.11,.22)}),{col:'#d9476a',c2:'#2f7fc4',pat:8,tw:.09,fold:.8});
  add('top','Baseball jersey',Tt(all(.05,vee,sleeve(1.75),hem(-.1)),{off:tee(.15,.28)}),{col:'#efece4',tw:.1,tc:'#a3202b',btn:[-.1,4.55],bs:.7,side:.2,sdc:'#a3202b',fold:.9});
  add('top','Hockey jersey',Tt(all(.05,vee,sleeve(4.0),hem(-.55)),{off:tee(.24,.4),cuff:1}),{col:'#12355b',rag:'#e9e5dc',tw:.34,tc:'#c8352c',fold:1.1});
  add('top','Gingham shirt',Tt(all(.05,crew,sleeve(4.25),hem(-.05)),{off:tee(.12,.24),cuff:1}),{col:'#f1ede4',c2:'#3a6ea5',pat:4,tw:.13,btn:[-.05,5.3],bs:.62,fold:.9});
  /* more trousers */
  add('bottom','Bell-bottoms',P2(all(.04,waist(1.25),hem(-7.15)),{off:pant([-7.3,.85],[-6.2,.6],[-4.9,.24],[-3.6,.1],[-1,.07],[1,.05]),pull:46}),{col:'#3b5f8f',tw:.16,topTrim:1,denim:1,fold:.7});
  add('bottom','Ripped jeans',P2(all(.04,waist(1.05),hem(-6.75)),{off:pant([-6.8,.24],[-5,.2],[-3.6,.18],[-1,.12],[1,.06]),pull:40,s:3}),{col:'#6d8fb3',tw:.16,topTrim:1,denim:1,fray:1,rips:1,fold:.9});
  add('bottom','Leather trousers',P2(all(.04,waist(1.15),hem(-6.95)),{off:pant([-7,.13],[-4,.1],[-1,.07],[1,.05]),pull:34}),{col:'#191615',tw:.14,topTrim:1,fold:.8,gloss:.34});
  add('bottom','Pajama trousers',P2(all(.04,waist(1.3),hem(-7.1)),{off:pant([-7.2,.5],[-5,.42],[-3,.36],[-.8,.22],[1.1,.09]),pull:42}),{col:'#8f2430',c2:'#1c2b45',pat:10,tw:.14,topTrim:1,fold:1.1});
  add('bottom','Motocross trousers',P2(all(.04,waist(1.2),hem(-6.75)),{off:pant([-6.8,.16],[-5,.28],[-3.4,.34],[-1,.2],[1,.08]),pull:42}),{col:'#17191d',tw:.18,tc:'#c8352c',topTrim:1,side:.34,sdc:'#e85d1f',fold:1});
  add('bottom','Leopard leggings',P2(all(.04,waist(1.7),hem(-7.05)),{off:tight,pull:20}),{col:'#b88a52',c2:'#1d1410',pat:7,tw:.12,topTrim:1});
  /* suits: one piece from collar to ankle */
  const legs=pant([-7.2,.3],[-5,.28],[-3,.25],[-.8,.17],[.6,.14]), body=(a,b,k=1)=>f=>f.y<.6&&f.ta<=0?legs(f)*k:tee(a,b)(f), suit=(f,x)=>({f,s:2,neck:1,cuff:1,pull:40,...x}), full=all(.05,mock,sleeve(4.35),hem(-7.0));
  add('outfit','Racing suit',suit(full,{off:body(.1,.16,.7),pull:46}),{col:'#b3202a',tw:.11,tc:'#101114',side:.34,sdc:'#f0ece2',zip:1,fold:.7,gloss:.12});
  add('outfit','Mechanic coveralls',suit(all(.05,vee,sleeve(4.25),hem(-7.0)),{off:body(.16,.26,1.15)}),{col:'#2c4460',tw:.13,btn:[.2,4.5],bs:.72,fold:1.2});
  add('outfit','Flight suit',suit(full,{off:body(.15,.24,1.05)}),{col:'#59603f',tw:.12,tc:'#3d4229',zip:1,fold:1.2});
  add('outfit','Tracksuit',suit(full,{off:body(.17,.28,1.05)}),{col:'#17305c',tw:.16,tc:'#eae6dc',side:.2,sdc:'#eae6dc',zip:1,fold:1,gloss:.1});
  add('outfit','Hero suit',suit(full,{off:()=>.05,pull:20}),{col:'#12403f',tw:.14,tc:'#e6dfcf',rag:'#d9772b',side:.24,sdc:'#d9772b',gloss:.26});
  add('outfit','Camo hunting suit',suit(all(.05,crew,sleeve(4.3),hem(-7.05)),{off:body(.18,.3,1.2)}),{col:'#77724c',c2:'#34382a',pat:6,tw:.14,btn:[.2,5.2],bs:.8,fold:1.3});
  return L;
})();

/* ---------- swimwear: matched pieces picked together ---------- */
const SWIM=[
  ['Brazilian bikini','Brazilian bikini top','Brazilian bikini bottom'],['Bandeau bikini','Bandeau bikini top','Bandeau bikini bottom'],['Frill bikini','Frill bikini top','Frill bikini bottom'],['Polka two-piece','Polka swim top','Polka swim bottom'],
  ['One-piece','One-piece swimsuit'],['Racing suit','Racing swimsuit'],['Plunge suit','Plunge swimsuit'],['Retro suit','Retro swimsuit'],
  ['Swim briefs',null,'Swim briefs'],['Jammers',null,'Jammers'],['Board shorts',null,'Board shorts'],['Rash guard set','Rash guard','Board shorts',1],['Wetsuit','Wetsuit'],['Shorty wetsuit','Shorty wetsuit']
].map(([l,top,bot,always])=>({c:'swim',l,top,bot,pair:!!bot,always}));

/* ============================================================
   BACKPACKS: modelled from soft boxes, webbing and hardware.
   The pack rides rigidly on the upper back; the straps are traced over the
   wearer's own shoulders, chest and ribs, on top of whatever is worn.
   Local space: x right, y up from the shoulders, z out from the back (dm).
   ============================================================ */
const Bag={
  /* ---- modelling helpers; every vertex carries colour and which dye reaches it (1 main, 2 accent, 0 none) ---- */
  build(){ return {v:[],c:[],d:[],q:[],uv:[]}; },
  grid(M,nu,nv,fn,col,dye,uk=.05){ const o=M.v.length/3, C=new THREE.Color(col); for(let i=0;i<=nu;i++) for(let j=0;j<=nv;j++){ const [x,y,z,a,b]=fn(i/nu,j/nv); M.v.push(x,y,z); M.c.push(C.r,C.g,C.b); M.d.push(dye); M.uv.push((a??0)*uk,(b??0)*uk); } for(let i=0;i<nu;i++) for(let j=0;j<nv;j++){ const a=o+i*(nv+1)+j; M.q.push(a,a+nv+1,a+nv+2,a+1); } },
  /* cloth volume: a rounded box that bulges like something packed */
  box(M,o){ const {x=0,y=0,z=0,w,h,d,r=.25,b=0,col,dye=1,top=1,sag=0,n=10,wr=0,rx=0,rz=0,flat=1,topd=1}=o, W=w/2,H=h/2,D=d/2, cr=Math.cos(rx),sr=Math.sin(rx),cz=Math.cos(rz),sz=Math.sin(rz);
    const F=[[0,1,2,1],[0,1,2,-1],[2,1,0,1],[2,1,0,-1],[0,2,1,1],[0,2,1,-1]], L=[W,H,D];
    for(const [a,b2,c,s] of F) Bag.grid(M,n,n,(u,v)=>{ // even spacing on the flats, finer round the corners
        const e=t=>{ const k=t*2-1; return Math.sign(k)*(1-Math.pow(1-Math.abs(k),1.35)); }; const p=[0,0,0]; p[a]=e(s>0?u:1-u)*L[a]*(c===1?-1:1)*(c===0?-1:1); p[b2]=e(v)*L[b2]; p[c]=s*L[c]; const R=Math.min(r,W,H,D), q=p.map((t,i)=>clamp(t,-L[i]+R,L[i]-R)), dl=p.map((t,i)=>t-q[i]), l=Math.hypot(...dl)||1; let [X,Y,Z]=q.map((t,i)=>t+dl[i]/l*R);
        const nx=X/W,ny=Y/H,nz=Z/D, g=(1-nx*nx)*(1-ny*ny); if(Z>0||!flat) Z+=b*g*Math.sign(Z||1); X+=b*.45*(1-ny*ny)*(1-nz*nz)*Math.sign(X); const t=(ny+1)/2; X*=lerp(1,top,t); if(Z>-D+.02) Z=-D+(Z+D)*lerp(1,topd,t); Y-=sag*(1-nx*nx)*Math.max(0,ny);
        if(wr){ const f=Math.sin(X*5.1+Y*2.3+Math.sin(Y*3.7)*1.3)*Math.sin(Y*4.3-X*1.7)*wr*(Z>-D+.05?1:0); X+=nx*f;Z+=f; Y+=ny*f*.4; }
        let y1=Y*cr-Z*sr,z1=Y*sr+Z*cr,x1=X*cz-y1*sz; y1=X*sz+y1*cz; return [x+x1,y+y1,z+z1,p[a],p[b2]]; },col,dye); },
  /* webbing, zips and cord along a path of points */
  tape(M,pts,w,t,col,dye=0,nrm=null,seg=6){ const P=pts.map(p=>new THREE.Vector3(...p)), C=P.length>2?new THREE.CatmullRomCurve3(P):new THREE.LineCurve3(...P), N=P.length>2?(P.length-1)*seg:2, up=nrm?new THREE.Vector3(...nrm):null, S=8; let acc=0,pr=null; const rows=[]; for(let i=0;i<=N;i++){ const p=C.getPoint(i/N),T=C.getTangent(i/N), n=up?up.clone():new THREE.Vector3(p.x,0,p.z+.5).normalize(); const sx=new THREE.Vector3().crossVectors(T,n).normalize(); n.crossVectors(sx,T).normalize(); if(pr) acc+=p.distanceTo(pr); pr=p; rows.push([p,sx,n,acc]); }
    Bag.grid(M,N,S,(u,v)=>{ const [p,s,n,a]=rows[Math.round(u*N)], an=v*Math.PI*2, c=Math.cos(an),q=Math.sin(an), cx=Math.sign(c)*Math.pow(Math.abs(c),.5)*w/2, cy=Math.sign(q)*Math.pow(Math.abs(q),.5)*t/2; return [p.x+s.x*cx+n.x*cy,p.y+s.y*cx+n.y*cy,p.z+s.z*cx+n.z*cy,cx,a]; },col,dye); },
  roll(M,o){ const {x=0,y=0,z=0,r,w,col,dye=2}=o; Bag.grid(M,16,28,(u,v)=>{ const a=v*Math.PI*2, k=u*2-1, e=Math.min(1,(1-Math.abs(k))*w/2/(r*.18)+.0), R=r*Math.sqrt(1-(1-Math.min(1,e))**2)*(1+.012*Math.sin(a*2)); return [x+k*w/2,y+Math.cos(a)*R,z+Math.sin(a)*R,k*w/2,a*r]; },col,dye); for(const s of [-1,1]) for(let i=0;i<4;i++){ const q=r*(.2+.2*i); Bag.tape(M,Array.from({length:13},(_,j)=>[x+s*(w/2-.005),y+Math.cos(j/12*6.283)*q,z+Math.sin(j/12*6.283)*q]),.03,.02,'#1c1c1e',0,[s,0,0],1); } },
  buckle(M,x,y,z,w=.32,h=.24,col='#17181a'){ Bag.box(M,{x,y,z,w,h,d:.09,r:.035,col,dye:0,n:4}); Bag.box(M,{x,y:y-h*.05,z:z+.04,w:w*.62,h:h*.45,d:.05,r:.02,col:'#26282b',dye:0,n:3}); },
  zip(M,pts,n){ Bag.tape(M,pts,.11,.03,'#141516',0,n,5); Bag.tape(M,pts.map(p=>[p[0]+n[0]*.015,p[1]+n[1]*.015,p[2]+n[2]*.015]),.035,.035,'#6d7075',0,n,5); const e=pts[pts.length-1]; Bag.box(M,{x:e[0]+n[0]*.04,y:e[1]-.09,z:e[2]+n[2]*.04,w:.05,h:.2,d:.03,r:.015,col:'#b8bbc0',dye:0,n:2}); },
  haul(M,y,z,col){ Bag.tape(M,[[-.42,y-.05,z],[-.3,y+.2,z+.04],[0,y+.28,z+.05],[.3,y+.2,z+.04],[.42,y-.05,z]],.2,.05,col,0,[0,0,1],5); },
  KINDS:{
    'Daypack':{w:2.7,h:4.1,strap:.62,sc:'#23262b',make(M){ const c='#2f4a63',a='#1b2530'; Bag.box(M,{y:-2.05,z:.72,w:2.7,h:4.1,d:1.35,r:.5,b:.16,top:.86,topd:.8,col:c,wr:.02,n:16}); Bag.box(M,{y:-3.72,z:.74,w:2.76,h:.72,d:1.42,r:.34,b:.1,col:a,dye:2}); Bag.box(M,{y:-2.95,z:1.6,w:2.2,h:1.75,d:.62,r:.28,b:.12,top:.95,col:c,wr:.015,n:14}); Bag.box(M,{y:-1.35,z:1.42,w:1.75,h:.62,d:.32,r:.14,b:.05,col:a,dye:2});
      Bag.zip(M,[[-1.02,-2.6,1.9],[-.98,-2.14,1.9],[-.6,-2.04,1.93],[0,-2.02,1.96],[.6,-2.04,1.93],[.98,-2.14,1.9],[1.02,-2.6,1.9]],[0,.3,.95]); Bag.zip(M,[[-1.24,-2.2,.95],[-1.16,-.75,.82],[-.95,-.2,.72],[0,-.0,.68],[.95,-.2,.72],[1.16,-.75,.82],[1.24,-2.2,.95]],[0,.5,.6]); Bag.haul(M,-.02,.18,a); for(const s of [-1,1]) Bag.box(M,{x:s*1.32,y:-3.05,z:.72,w:.34,h:1.35,d:.95,r:.14,b:.06,top:1.05,col:a,dye:2}); Bag.box(M,{y:-1.33,z:1.6,w:.5,h:.2,d:.04,r:.015,col:'#8a5b3a',dye:0,n:3}); }},
    'Trail pack':{w:2.8,h:5.3,strap:.68,sc:'#1d2a24',belt:1,chest:1,make(M){ const c='#3d5a43',a='#c9742f',k='#20241f'; Bag.box(M,{y:-2.45,z:.95,w:2.8,h:5.0,d:1.75,r:.55,b:.14,top:.94,col:c,wr:.025,n:18}); Bag.box(M,{y:.3,z:.98,w:2.85,h:.85,d:1.95,r:.36,b:.12,col:c,rx:.1,wr:.015,n:14}); Bag.box(M,{y:-4.3,z:1.0,w:2.86,h:1.15,d:1.84,r:.5,b:.08,col:k,dye:0}); Bag.box(M,{y:-2.75,z:1.92,w:1.95,h:2.9,d:.34,r:.15,b:.18,top:.92,col:k,dye:0,wr:.03,n:14}); Bag.tape(M,[[0,-1.35,2.24],[0,-2.6,2.36],[0,-4.1,2.2]],.16,.03,a,2,[0,0,1]);
      Bag.zip(M,[[-1.3,.22,1.75],[-1.0,.2,2.0],[0,.2,2.1],[1.0,.2,2.0],[1.3,.22,1.75]],[0,.1,1]); for(const s of [-1,1]){ Bag.box(M,{x:s*1.42,y:-3.7,z:1.0,w:.42,h:1.7,d:1.2,r:.17,b:.1,col:k,dye:0,top:1.04}); Bag.box(M,{x:s*1.5,y:-3.0,z:1.0,w:.5,h:1.9,d:.52,r:.24,col:s>0?'#5f7f95':'#a7adb0',dye:0}); Bag.box(M,{x:s*1.5,y:-1.95,z:1.0,w:.3,h:.26,d:.3,r:.08,col:'#1b1c1e',dye:0,n:5}); Bag.tape(M,[[s*.72,.05,1.96],[s*.76,-.5,1.93],[s*.78,-1.15,1.98]],.15,.04,k,0,[0,0,1]); Bag.buckle(M,s*.77,-.62,1.98); for(const y of [-1.35,-2.45]) Bag.tape(M,[[s*1.38,y,.3],[s*1.48,y-.04,1.0],[s*1.3,y-.1,1.68],[s*.96,y-.14,1.98]],.12,.035,k,0); }
      Bag.roll(M,{y:-5.45,z:.95,r:.52,w:3.3,col:a}); for(const s of [-1,1]) Bag.tape(M,Array.from({length:11},(_,j)=>[s*.85,-5.45+Math.cos(j/10*6.283+2.6)*.55,.95+Math.sin(j/10*6.283+2.6)*.55]),.15,.04,k,0,null,2); Bag.haul(M,.45,.12,k); Bag.tape(M,[[1.1,-1.2,1.86],[1.12,-2.2,1.95],[1.1,-2.6,1.9]],.07,.05,a,2,[0,0,1]); }},
    'Ultralight roll-top':{w:2.6,h:4.7,strap:.6,sc:'#33373b',chest:1,make(M){ const c='#8c979c',k='#26292c',a='#d2a02c'; Bag.box(M,{y:-2.35,z:.85,w:2.6,h:4.4,d:1.6,r:.6,b:.12,top:.9,topd:.75,col:c,wr:.045,n:20}); Bag.box(M,{y:.02,z:.62,w:1.95,h:.42,d:.5,r:.2,col:c,wr:.02,rx:.1}); Bag.tape(M,[[-1.0,0,.62],[-1.22,-.5,.68],[-1.3,-1.4,.75]],.12,.035,k,0); Bag.tape(M,[[1.0,0,.62],[1.22,-.5,.68],[1.3,-1.4,.75]],.12,.035,k,0); Bag.buckle(M,0,.02,.9,.36,.22); Bag.box(M,{y:-3.0,z:1.72,w:2.0,h:2.5,d:.3,r:.13,b:.2,top:.94,col:k,dye:0,wr:.04,n:16}); Bag.tape(M,[[-.98,-1.78,1.72],[0,-1.72,1.95],[.98,-1.78,1.72]],.1,.05,a,2,[0,0,1]);
      for(const s of [-1,1]){ Bag.box(M,{x:s*1.3,y:-3.55,z:.85,w:.4,h:1.35,d:1.15,r:.16,b:.1,col:k,dye:0}); Bag.tape(M,[[s*1.0,-1.55,1.6],[s*-.0,-1.0,1.62],[s*-1.0,-.55,1.42]],.05,.05,a,2,[0,0,1]); } Bag.haul(M,.02,.2,k); Bag.box(M,{x:-1.36,y:-2.85,z:.85,w:.44,h:1.9,d:.44,r:.21,col:'#cfd6d8',dye:0}); }},
    'Canvas rucksack':{w:2.75,h:3.7,strap:.5,sc:'#6b4127',make(M){ const c='#6f6a4a',l='#6b4127',b='#b08a4a'; Bag.box(M,{y:-1.95,z:.76,w:2.7,h:3.6,d:1.45,r:.42,b:.16,top:.92,col:c,wr:.035,n:18}); Bag.box(M,{y:-.42,z:.9,w:2.78,h:1.05,d:1.72,r:.34,b:.1,col:c,wr:.02,rx:.13,n:14}); Bag.box(M,{y:-1.2,z:1.72,w:2.3,h:1.5,d:.1,r:.045,b:.08,top:1.08,col:c,wr:.012,rx:-.05,n:12}); Bag.box(M,{y:-2.85,z:1.62,w:1.55,h:1.35,d:.5,r:.2,b:.12,col:c,wr:.02}); for(const s of [-1,1]){ Bag.box(M,{x:s*1.42,y:-2.75,z:.78,w:.52,h:1.45,d:1.0,r:.2,b:.08,col:c,wr:.02}); Bag.box(M,{x:s*1.5,y:-2.1,z:.78,w:.5,h:.5,d:1.05,r:.1,col:l,dye:2}); Bag.tape(M,[[s*.62,-.1,1.86],[s*.62,-1.0,1.89],[s*.62,-1.95,1.84],[s*.62,-2.4,1.98]],.24,.05,l,2,[0,0,1]); Bag.box(M,{x:s*.62,y:-1.95,z:1.93,w:.36,h:.3,d:.05,r:.02,col:b,dye:0,n:4}); Bag.box(M,{x:s*.62,y:-1.95,z:1.955,w:.22,h:.16,d:.05,r:.02,col:l,dye:2,n:3}); } Bag.box(M,{y:-3.62,z:.76,w:2.74,h:.42,d:1.5,r:.2,col:l,dye:2}); Bag.haul(M,.06,.15,l); Bag.roll(M,{y:.42,z:.95,r:.4,w:2.6,col:'#8a7d64',dye:0}); for(const s of [-1,1]) Bag.tape(M,Array.from({length:11},(_,j)=>[s*.75,.42+Math.cos(j/10*6.283+3)*.43,.95+Math.sin(j/10*6.283+3)*.43]),.16,.045,l,2,null,2); }},
    'Leather mini':{w:2.0,h:2.5,strap:.36,sc:'#4a2a1a',make(M){ const c='#7a4526',k='#4a2a1a',b='#c7a257'; Bag.box(M,{y:-1.35,z:.5,w:2.05,h:2.45,d:.92,r:.36,b:.1,top:.9,col:c,n:14}); Bag.box(M,{y:-.55,z:.62,w:2.08,h:.95,d:1.12,r:.3,b:.05,top:.9,col:c,rx:.08}); Bag.box(M,{y:-1.05,z:1.13,w:1.6,h:1.15,d:.08,r:.038,b:.07,top:1.15,col:c}); Bag.box(M,{y:-1.95,z:1.0,w:1.35,h:.85,d:.3,r:.13,b:.06,col:c}); Bag.tape(M,[[0,-.9,1.24],[0,-1.45,1.24],[0,-1.75,1.26]],.24,.045,k,2,[0,0,1]); Bag.box(M,{y:-1.62,z:1.29,w:.3,h:.26,d:.05,r:.02,col:b,dye:0,n:4}); Bag.haul(M,-.1,.12,k); for(const s of [-1,1]) Bag.box(M,{x:s*.88,y:-.2,z:.2,w:.14,h:.14,d:.08,r:.06,col:b,dye:0,n:5}); Bag.tape(M,[[-.8,-1.62,1.17],[-.4,-1.66,1.2],[.4,-1.66,1.2],[.8,-1.62,1.17]],.025,.02,b,0,[0,0,1]); }},
    'Tactical pack':{w:2.8,h:4.5,strap:.72,sc:'#4d4836',chest:1,belt:1,make(M){ const c='#7d7355',k='#57503a'; Bag.box(M,{y:-2.2,z:.85,w:2.8,h:4.4,d:1.6,r:.34,b:.1,top:.96,col:c,wr:.012,n:16}); Bag.box(M,{y:-3.2,z:1.9,w:2.35,h:1.7,d:.62,r:.2,b:.08,col:c,n:12}); Bag.box(M,{y:-1.35,z:1.82,w:2.2,h:1.45,d:.46,r:.18,b:.06,col:c,n:12}); const web=(y,z,w)=>{ Bag.tape(M,[[-w/2,y,z],[0,y,z+.03],[w/2,y,z]],.2,.03,k,2,[0,0,1]); for(let i=0;i<=5;i++) Bag.box(M,{x:-w/2+w*i/5,y,z:z+.03,w:.05,h:.2,d:.035,r:.012,col:'#3b3627',dye:0,n:2}); }; for(const y of [-2.75,-3.1,-3.45,-3.8]) web(y,2.27,2.1); for(const y of [-1.2,-1.55,-1.9]) web(y,2.1,1.95); Bag.box(M,{y:-.88,z:2.08,w:1.0,h:.42,d:.05,r:.02,col:'#2c2a22',dye:0,n:4});
      for(const s of [-1,1]){ for(const y of [-1.2,-2.3,-3.4]) Bag.tape(M,[[s*1.4,y,.25],[s*1.47,y,.85],[s*1.4,y,1.55]],.2,.035,k,2); Bag.tape(M,[[s*1.05,-.1,1.35],[s*1.2,-.75,1.85],[s*1.22,-1.5,1.75]],.18,.04,k,2,[0,0,1]); Bag.buckle(M,s*1.2,-.75,1.9,.34,.28); } Bag.zip(M,[[-1.36,-2.6,.95],[-1.32,-.6,.95],[-1.05,-.05,.92],[0,.05,.92],[1.05,-.05,.92],[1.32,-.6,.95],[1.36,-2.6,.95]],[0,.4,.5]); Bag.haul(M,.02,.15,'#3b3627'); }},
    'Drawstring bag':{w:2.6,h:3.6,strap:.09,cord:1,sc:'#e6e0d4',make(M){ const c='#b23a48'; Bag.box(M,{y:-1.95,z:.5,w:2.65,h:3.5,d:.9,r:.42,b:.2,top:.74,topd:.7,col:c,wr:.07,n:22}); Bag.box(M,{y:-.1,z:.36,w:1.55,h:.4,d:.52,r:.18,col:c,wr:.05,top:1.25}); for(const s of [-1,1]) Bag.box(M,{x:s*1.12,y:-3.52,z:.35,w:.26,h:.26,d:.12,r:.05,col:'#2a2a2c',dye:0,n:4}); Bag.tape(M,[[-.8,-.24,.45],[0,-.28,.66],[.8,-.24,.45]],.08,.08,'#e6e0d4',2,[0,0,1]); Bag.box(M,{y:-2.1,z:1.16,w:1.05,h:1.05,d:.03,r:.014,b:.02,col:'#efe9df',dye:2,n:6}); }}
  },
  /* ---- surface tracing on the neutral body ---- */
  hit(o,d){ const H=Human,V=H.V0,Q=H.body[0]; let best=null; for(let f=0;f<Q.length;f+=4){ if(Tailor.kind[Q[f]]!==0) continue; for(const t of [[0,1,2],[0,2,3]]){ const a=Q[f+t[0]],b=Q[f+t[1]],c=Q[f+t[2]]; const e1=[0,1,2].map(i=>V[b*3+i]-V[a*3+i]),e2=[0,1,2].map(i=>V[c*3+i]-V[a*3+i]), p=[d[1]*e2[2]-d[2]*e2[1],d[2]*e2[0]-d[0]*e2[2],d[0]*e2[1]-d[1]*e2[0]], det=e1[0]*p[0]+e1[1]*p[1]+e1[2]*p[2]; if(Math.abs(det)<1e-9) continue; const s=[0,1,2].map(i=>o[i]-V[a*3+i]), u=(s[0]*p[0]+s[1]*p[1]+s[2]*p[2])/det; if(u<0||u>1) continue; const q=[s[1]*e1[2]-s[2]*e1[1],s[2]*e1[0]-s[0]*e1[2],s[0]*e1[1]-s[1]*e1[0]], w=(d[0]*q[0]+d[1]*q[1]+d[2]*q[2])/det; if(w<0||u+w>1) continue; const l=(e2[0]*q[0]+e2[1]*q[1]+e2[2]*q[2])/det; if(l>0&&(!best||l<best.l)) best={l,r:[a,b,c],w:[1-u-w,u,w]}; } } return best; },
  make(e){
    if(!Tailor.N) Tailor.init(); const K=this.KINDS[e.l], M=this.build(); K.make(M); const g=new Garment(), nb=M.v.length/3; e.bag=1; g.local=Float32Array.from(M.v);
    const H=Human,V=H.V0; let bv=0,bd=9; for(let v=0;v<13380;v++) if(!Tailor.kind[v]&&V[v*3+2]<0){ const d=Math.abs(V[v*3])+Math.abs(V[v*3+1]-4.1); if(d<bd){bd=d;bv=v;} } g.bv=bv; const R=[],W=[]; for(let i=0;i<nb;i++){ R.push(bv,bv,bv); W.push(1,0,0); }
    // strap routes: a ray for each station; stations without a ray are fixed to the pack
    const SEC=10, cu=K.cord?.55:1, lowY=-K.h*(K.cord?.97:.74); g.runs=[]; const run=(st,w,t,col,dye,closed)=>{ const at=st.map(s=>{ if(s.p) return {p:s.p}; const h=this.hit(s.o,s.d); return h?{r:h.r,w:h.w}:null; }).filter(Boolean), n=(at.length-1)*4+1, C=new THREE.Color(col), o=M.v.length/3; g.runs.push({at,n,w,t,o});
      for(let i=0;i<n;i++){ const q=at[Math.min(at.length-1,Math.round(i/4))]; for(let j=0;j<=SEC;j++){ M.v.push(0,0,0); M.c.push(C.r,C.g,C.b); M.d.push(dye); M.uv.push(j*.006*w,i*.012); if(q.r){ R.push(...q.r); W.push(...q.w); } else { R.push(bv,bv,bv); W.push(1,0,0); } } } for(let i=0;i<n-1;i++) for(let j=0;j<SEC;j++){ const a=o+i*(SEC+1)+j; M.q.push(a,a+1,a+SEC+2,a+SEC+1); } };
    for(const s of [1,-1]){ const top=(x,z)=>({o:[s*x,9,z],d:[0,-1,0]}), fr=(x,y)=>({o:[s*x,y,6],d:[0,0,-1]}), sd=(y,z)=>({o:[s*5,y,z],d:[-s,0,0]});
      const main=[{p:[s*.7,-.55,.08]},{o:[s*.8,5.2,-6],d:[0,0,1]},top(.88,-.12),top(.95,.16),top(1.0,.44),fr(1.03,5.1),fr(1.02,4.7),fr(1.08,4.3),fr(1.15,3.9),fr(1.22,3.5),sd(3.15,1.0),sd(2.95,.6),sd(2.8,.2),{p:[s*(K.w/2-.12),lowY,.1]}]; if(K.cord) run(main,K.strap,.09,K.sc,2); else { run(main.slice(0,11),K.strap,.15,K.sc,1.5); run(main.slice(9),.2,.04,'#1a1b1d',0); } }
    if(K.chest){ const L=[-1.02,-.7,-.35,0,.35,.7,1.02].map(x=>({o:[x,4.72,6],d:[0,0,-1]})); run(L,.15,.04,'#1a1b1d',0); g.ch=g.runs.length-1; }
    if(K.belt){ const st=[]; for(let i=0;i<=14;i++){ const a=(-2.42+4.84*i/14); st.push(i===0||i===14?{p:[Math.sign(a)*1.25,-4.15,.12]}:{o:[Math.sin(a)*6,1.25-.1*Math.cos(a),.4+Math.cos(a)*6],d:[-Math.sin(a),0,-Math.cos(a)]}); } run(st,.42,.1,K.sc,1.5); g.belt=g.runs.length-1; }
    // chest and hip buckles follow their webbing
    g.clips=[]; for(const i of [g.ch,g.belt]) if(i!==undefined){ const o=M.v.length/3, B=this.build(); this.buckle(B,0,0,0,i===g.belt?.55:.3,i===g.belt?.42:.22); const c=g.runs[i].at[g.runs[i].at.length>>1]; for(let k=0;k<B.v.length/3;k++){ M.v.push(0,0,0); M.c.push(B.c[k*3],B.c[k*3+1],B.c[k*3+2]); M.d.push(0); M.uv.push(0,0); R.push(...c.r); W.push(...c.w); } for(const q of B.q) M.q.push(q+o); g.clips.push({run:i,o,l:B.v}); }
    const n=M.v.length/3; Object.assign(e,{nv:n,avg:null}); Object.assign(g,{e,n,K,ref:Uint16Array.from(R),w:Float32Array.from(W),of:new Float32Array(n*3),V:new Float32Array(n*3)}); g.mesh=new SubMesh(n,Uint32Array.from(M.q),Uint32Array.from(M.q),Float32Array.from(M.uv),0);
    const rp=g.mesh.rp, C=new Float32Array(rp.length*3), D=new Float32Array(rp.length*4), T=new THREE.Color(); rp.forEach((v,i)=>{ C.set(M.c.slice(v*3,v*3+3),i*3); D.set([g.local[v*3]||0,g.local[v*3+1]||0,g.local[v*3+2]||0,M.d[v]],i*4); }); g.mesh.geo.setAttribute('color',new THREE.BufferAttribute(C,3)); g.mesh.geo.setAttribute('aRE',new THREE.BufferAttribute(D,4));
    let a=[0,0,0],c=0; M.d.forEach((d,i)=>{ if(d===1){ c++; for(let k=0;k<3;k++) a[k]+=M.c[i*3+k]; } }); e.avg=a.map(x=>x/(c||1)); g.fit=()=>{}; g.neutral=f=>f(); g.stretch=()=>{}; return g; },
  /* seat the pack on the posed, dressed body */
  seat(g,worn){ const H=Human,P=H.P,V0=H.V0,K=g.K,V=g.V, dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]], nrm=a=>{ const l=Math.hypot(...a)||1; return a.map(x=>x/l); }, crs=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
    if(!this.lv){ const near=(x,y)=>{ let b=0,d=9; for(let v=0;v<13380;v++) if(!Tailor.kind[v]&&V0[v*3+2]<Tailor.zc(V0[v*3+1])){ const q=Math.hypot(V0[v*3]-x,V0[v*3+1]-y); if(q<d){d=q;b=v;} } return b; }; this.lv=[near(0,5.35),near(0,1.4),near(1.1,4.5),near(-1.1,4.5)]; this.back=[]; for(let v=0;v<13380;v++) if(Tailor.kind[v]===0&&V0[v*3+1]>-.9&&V0[v*3+1]<5.5&&V0[v*3+2]<Tailor.zc(V0[v*3+1])) this.back.push(v); }
    const at=v=>[P[v*3],P[v*3+1],P[v*3+2]], A=at(this.lv[0]),B=at(this.lv[1]), r=nrm(sub(at(this.lv[2]),at(this.lv[3]))); let up=nrm(sub(A,B)); let out=nrm(crs(up,r)); if(out[2]>0) out=out.map(x=>-x); const side=crs(up,out), k=clamp(Math.hypot(...sub(A,B))/3.97,.82,1.22);
    // rest the panel on the shoulder blades and the lower back, clothes included
    let zu=-9,zl=-9; const yl=-K.h*k, pr=(x,y,z)=>{ x-=A[0];y-=A[1];z-=A[2]; const a=x*side[0]+y*side[1]+z*side[2]; if(a>.95*k||a<-.95*k) return; const h=x*up[0]+y*up[1]+z*up[2],o=x*out[0]+y*out[1]+z*out[2]; if(h<.05&&h>-1.6) zu=Math.max(zu,o); if(h<yl*.55&&h>yl) zl=Math.max(zl,o); }; for(const v of this.back) pr(P[v*3],P[v*3+1],P[v*3+2]); for(const w of worn) for(let i=0;i<w.n;i++) if(w.V[i*3+2]<A[2]+.9) pr(w.V[i*3],w.V[i*3+1],w.V[i*3+2]); if(zl<-8) zl=zu;
    const tl=clamp(Math.atan2(zl-zu,Math.abs(yl)*.6),-.1,.22), ct=Math.cos(tl),st=Math.sin(tl), U=up.map((x,i)=>x*ct-out[i]*st), O=out.map((x,i)=>x*ct+up[i]*st), z0=Math.max(zu,zl-Math.tan(tl)*Math.abs(yl)*.78)-.02, org=A.map((x,i)=>x+out[i]*z0+up[i]*.05);
    const put=(x,y,z)=>[0,1,2].map(i=>org[i]+(side[i]*x+U[i]*y+O[i]*z)*k), L=g.local; for(let c=0;c<3;c++){ const o=org[c],a=side[c]*k,b=U[c]*k,e=O[c]*k; for(let i=0;i<L.length;i+=3) V[i+c]=o+a*L[i]+b*L[i+1]+e*L[i+2]; } g.frame={org,side,U,O,k,A};
    const SEC=10, G=new Map(), ky=(x,y,z)=>(Math.floor(x/.72)+50)*10000+(Math.floor(y/.72)+50)*100+Math.floor(z/.72)+50; for(const w of worn){ const X=w.V; for(let v=0;v<w.n*3;v+=3){ if(X[v+1]<-.6) continue; const q=ky(X[v],X[v+1],X[v+2]); let l=G.get(q); if(!l) G.set(q,l=[]); l.push(X[v],X[v+1],X[v+2]); } }
    for(const R of g.runs){ const m=R.at.length, c=[],nn=[]; for(const a of R.at){ if(a.p){ c.push(put(...a.p)); nn.push(null); } else { const [p,q,s]=a.r.map(at); c.push([0,1,2].map(i=>p[i]*a.w[0]+q[i]*a.w[1]+s[i]*a.w[2])); nn.push(nrm(crs(sub(q,p),sub(s,p)))); } }
      for(let i=0;i<m;i++) if(!nn[i]){ const j=i<m/2?nn.findIndex(x=>x):nn.length-1-[...nn].reverse().findIndex(x=>x); nn[i]=nrm(nn[j].map((x,t)=>x*.6+O[t]*(i<m/2?.4:.4))); }
      for(let i=0;i<m;i++) if(R.at[i].r){ let h=.02; const n=nn[i],q=c[i]; for(let a=-1;a<2;a++) for(let b=-1;b<2;b++) for(let e=-1;e<2;e++){ const X=G.get(ky(q[0]+a*.72,q[1]+b*.72,q[2]+e*.72)); if(X) for(let v=0;v<X.length;v+=3){ const dx=X[v]-q[0],dy=X[v+1]-q[1],dz=X[v+2]-q[2],l=dx*dx+dy*dy+dz*dz; if(l>.5) continue; const o=dx*n[0]+dy*n[1]+dz*n[2]; if(l-o*o<.03&&o<.45) h=Math.max(h,o); } } c[i]=q.map((x,t)=>x+n[t]*(h+R.t*.5+.015)); }
      for(let it=0;it<6;it++) for(let i=1;i<m-1;i++){ const d=[0,1,2].map(t=>(c[i-1][t]+c[i+1][t])/2-c[i][t]), o=dot(d,nn[i]); const f=Math.max(0,o)*(i<6?.25:.8); c[i]=c[i].map((x,t)=>x+nn[i][t]*f+(d[t]-nn[i][t]*o)*.25); }
      const sp=(A2,i,u)=>{ const g2=j=>A2[clamp(j,0,m-1)],a=g2(i-1),b=g2(i),e=g2(i+1),f=g2(i+2); return [0,1,2].map(t=>.5*(2*b[t]+(e[t]-a[t])*u+(2*a[t]-5*b[t]+4*e[t]-f[t])*u*u+(3*b[t]-a[t]-3*e[t]+f[t])*u*u*u)); }, pts=[]; for(let i=0;i<R.n;i++) pts.push([sp(c,i>>2,(i&3)/4),nrm(sp(nn,i>>2,(i&3)/4))]); R.pts=pts;
      for(let i=0;i<R.n;i++){ const T=nrm(sub(pts[Math.min(R.n-1,i+1)][0],pts[Math.max(0,i-1)][0])); let n=pts[i][1]; n=nrm(n.map((x,t)=>x-T[t]*dot(n,T))); const s=crs(T,n), end=1; for(let j=0;j<=SEC;j++){ const an=j/SEC*Math.PI*2,cc=Math.cos(an),q=Math.sin(an), x=Math.sign(cc)*Math.pow(Math.abs(cc),R.t>.08&&R.w>.15?.45:.8)*R.w/2, y=Math.sign(q)*Math.pow(Math.abs(q),.7)*R.t/2, o=(R.o+i*(SEC+1)+j)*3; for(let t=0;t<3;t++) V[o+t]=pts[i][0][t]+s[t]*x+n[t]*y; } } }
    for(const cl of g.clips){ const R=g.runs[cl.run], p=R.pts[R.n>>1], T=nrm(sub(R.pts[(R.n>>1)+1][0],R.pts[(R.n>>1)-1][0])), n=p[1], s=crs(n,T); for(let i=0;i<cl.l.length;i+=3) for(let t=0;t<3;t++) V[cl.o*3+i+t]=p[0][t]+T[t]*cl.l[i]+s[t]*cl.l[i+1]+n[t]*(cl.l[i+2]+R.t*.4); }
    g.mesh.update(V); },
  /* long hair is held between the back and the pack; whatever is wider than the pack hangs free */
  drape(hair,g){ const {org,side,U,O,k}=g.frame,V=hair.V,K=g.K,topY=(g.top??=(()=>{ let m=-9; const L=g.local; for(let i=0;i<L.length;i+=3) m=Math.max(m,L[i+1]); return m; })()); let ch=false; for(let i=0;i<hair.n;i++){ const p=i*3,d=[V[p]-org[0],V[p+1]-org[1],V[p+2]-org[2]], y=(d[0]*U[0]+d[1]*U[1]+d[2]*U[2])/k; if(y>topY+.6) continue; const z=(d[0]*O[0]+d[1]*O[1]+d[2]*O[2])/k; if(z<-.12) continue; const x=Math.abs(d[0]*side[0]+d[1]*side[1]+d[2]*side[2])/k, e=1-sstep(K.w*.5+.1,K.w*.5+.7,x), t=sstep(topY+.6,topY-.1,y), f=(-.12+(z+.12)*.05-z)*e*t*k; for(let c=0;c<3;c++) V[p+c]+=O[c]*f; ch=true; } if(ch) hair.mesh.update(V); }
};
const BAGS=Object.keys(Bag.KINDS).map(l=>({c:'pack',l,bag:1}));

/* ============================================================
   HIP BANDANA: knotted at the front belt loop. The tails are hung over whatever
   is worn beneath them and swing with the same physics as skirts.
   ============================================================ */
const Sash={
  make(e){ if(!Tailor.N) Tailor.init(); const h=Bag.hit([-.78,.66,6],[0,0,-1]), g=new Garment(), L=[],U=[],Q=[],D=[], NU=20,NV=26;
    const wd=PL([0,.0],[.12,.13],[.38,.42],[.62,.5],[.84,.3],[1,.09]);
    for(const [len,an,ph,am,fr,o0] of [[2.35,-.1,.4,.085,2.6,.0],[1.85,.3,1.9,.1,2.2,.09]]){ const o=L.length/3; for(let j=0;j<=NV;j++) for(let i=0;i<=NU;i++){ const v=j/NV,q=1-v,s=i/NU*2-1, w=wd(q), a=s*w+.05*Math.sin(v*5+ph)*v, fold=am*Math.sin(s*Math.PI*fr*.5*2+ph+v*1.4)*sstep(0,.35,v)*(.4+.6*sstep(0,.4,q)), y=-v*len+.05*s*s*q; const c=Math.cos(an),n=Math.sin(an); L.push(a*c-y*n,a*n+y*c,o0+fold+.1*q*q); const r=q*len*.36; U.push(r*(1+s),r*(1-s)); D.push(v<.04?0:.1+v*.55); } for(let j=0;j<NV;j++) for(let i=0;i<NU;i++){ const a=o+j*(NU+1)+i; Q.push(a,a+NU+1,a+NU+2,a+1); } }
    g.tail=L.length/3; g.nu=NU; g.nv=NV; const M=Bag.build(); Bag.box(M,{x:0,y:.03,z:.13,w:.34,h:.27,d:.24,r:.11,b:.03,col:'#fff',flat:0,rz:.25,n:8}); Bag.box(M,{x:.0,y:.02,z:.2,w:.15,h:.33,d:.16,r:.07,b:.02,col:'#fff',flat:0,rz:-.3,n:7}); Bag.box(M,{x:-.02,y:.16,z:.05,w:.2,h:.22,d:.16,r:.07,col:'#fff',flat:0,rz:.1,n:6}); const o=L.length/3; for(let i=0;i<M.v.length/3;i++){ L.push(M.v[i*3],M.v[i*3+1],M.v[i*3+2]); U.push(.45+M.uv[i*2]*14,.45+M.uv[i*2+1]*14); D.push(0); } for(const q of M.q) Q.push(q+o);
    const n=L.length/3; Object.assign(e,{nv:n}); Object.assign(g,{e,n,hit:h,local:L,depth:D,ref:new Uint16Array(n*3),w:new Float32Array(n*3),of:new Float32Array(n*3),V:new Float32Array(n*3)}); for(let i=0;i<n;i++) for(let c=0;c<3;c++){ g.ref[i*3+c]=h.r[c]; g.w[i*3+c]=h.w[c]; }
    g.mesh=new SubMesh(n,Uint32Array.from(Q),Uint32Array.from(Q),Float32Array.from(U),0); g.fit=()=>{}; g.neutral=f=>f(); g.stretch=()=>{}; return g; },
  seat(g,worn){ const P=Human.P,V=g.V,L=g.local,{r,w}=g.hit,A=[0,1,2].map(c=>P[r[0]*3+c]*w[0]+P[r[1]*3+c]*w[1]+P[r[2]*3+c]*w[2]);
    // outward direction, kept level so the cloth hangs plumb
    const e=(i,j,c)=>P[r[i]*3+c]-P[r[j]*3+c]; let nx=e(1,0,1)*e(2,0,2)-e(1,0,2)*e(2,0,1), nz=e(1,0,0)*e(2,0,1)-e(1,0,1)*e(2,0,0); let l=Math.hypot(nx,nz)||1; nx/=l;nz/=l; nx=nx*.75; l=Math.hypot(nx,nz); nx/=l;nz/=l; const tx=nz,tz=-nx, C=.16,G=new Map(), add=(x,y,z)=>{ x-=A[0];y-=A[1];z-=A[2]; const o=x*nx+z*nz,a=x*tx+z*tz; if(a<-1.4||a>1.4||y>.6||y<-3||o<-1.6) return; const k=(Math.floor(a/C)+40)*200+Math.floor(y/C)+100; if(!(G.get(k)>=o)) G.set(k,o); };
    for(const q of worn) for(let i=0;i<q.n*3;i+=3) add(q.V[i],q.V[i+1],q.V[i+2]); const part=Char.part; for(let v=0;v<13380;v++) if(!part||!part[v]) add(P[v*3],P[v*3+1],P[v*3+2]);
    const top=(a,y)=>{ let m=-9; const i=Math.floor(a/C)+40,j=Math.floor(y/C)+100; for(let p=-1;p<2;p++) for(let q=-1;q<2;q++){ const o=G.get((i+p)*200+j+q); if(o>m) m=o; } return m; };
    const kn=Math.max(top(0,0),0)+.02, nu=g.nu+1,nv=g.nv+1, H=new Float32Array(g.tail); for(let i=0;i<g.tail;i++) H[i]=Math.max(-.6,top(L[i*3],L[i*3+1]));
    for(let t=0;t<2;t++){ const b=t*nu*nv; for(let j=1;j<nv;j++) for(let i=0;i<nu;i++){ const k=b+j*nu+i; H[k]=Math.max(H[k],H[k-nu]-.035); } for(let s=0;s<5;s++){ const o=H.slice(b,b+nu*nv); for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const a=o[j*nu+Math.max(0,i-1)]+o[j*nu+Math.min(nu-1,i+1)]+o[Math.max(0,j-1)*nu+i]+o[Math.min(nv-1,j+1)*nu+i]; H[b+j*nu+i]=Math.max(o[j*nu+i]*.4+a*.15,o[j*nu+i]-.02); } } }
    for(let i=0;i<g.n;i++){ const a=L[i*3],y=L[i*3+1], v=i<g.tail?Math.min(1,Math.max(0,(g.depth[i]-.1)/.55)*5):0, o=i<g.tail?lerp(kn,H[i],v)+.13+L[i*3+2]:kn+L[i*3+2]; V[i*3]=A[0]+tx*a+nx*o; V[i*3+1]=A[1]+y; V[i*3+2]=A[2]+tz*a+nz*o; }
    g.mesh.update(V); }
};
const SASH={c:'sash',l:'Bandana',sash:1};

/* ============================================================
   EXTRAS: hats, helmets, ears, wings and tails modelled in place.
   Pieces for the head are built round an average skull and stretched to the
   wearer's own; wings and tails ride on a point of the back and move on their own.
   Local space: dm, x to the character's left, y up, z forward.
   ============================================================ */
const Prop={
  SK:[.7104,.824,.9412],
  /* how far this scalp bulges beyond the measured skull, so nothing pokes through a hat */
  bulge(E,X=Human.R){ let m=1; for(const v of Char.hv||[]){ const y=X[v*3+1]-E[1]; if(y<0) continue; const x=X[v*3]-E[0],z=X[v*3+2]-E[2], q=x*x/E[3]+y*y/E[4]+z*z/E[5]; if(q>m) m=q; } return Math.sqrt(m); },
  /* a ring round the head: a = 0 at the front; below the middle of the skull the sides run straight down */
  at(a,y,k=1.07,add=0){ const [X,Y,Z]=Prop.SK, r=y>0?Math.sqrt(Math.max(0,1-(y/(Y*k))**2)):1; return [Math.sin(a)*(X*k*r+add),y,Math.cos(a)*(Z*k*r+add)]; },
  /* edge height round the head: front to back */
  rim:(f,b)=>a=>lerp(b,f,.5+.5*Math.cos(a)),
  dome(M,o){ const {k=1.07,rim,col,dye=1,nu=64,nv=18,bump=null,top=null,A=Math.PI}=o, Y=Prop.SK[1]*k; Bag.grid(M,nu,nv,(u,v)=>{ const a=(u*2-1)*A, y0=rim(a), t=y0<0?v:v, e=Math.asin(clamp(y0/Y,-1,1)), y=y0<0?(v<.3?lerp(y0,0,v/.3):Y*Math.sin((v-.3)/.7*Math.PI/2)):Y*Math.sin(lerp(e,Math.PI/2,v)); let p=Prop.at(a,Math.min(y,Y*.99999),k); if(bump){ const b=bump(a,v,p); p=[p[0]+b[0],p[1]+b[1],p[2]+b[2]]; } return [...p,a*1.1*14,v*14]; },col,dye); },
  /* a thin band round the head */
  band(M,o){ const {k,rim,h,t=.05,col,dye=2,nu=72,rib=0}=o; Bag.grid(M,nu,12,(u,v)=>{ const a=(u*2-1)*Math.PI, w=v*Math.PI*2, c=Math.cos(w),q=Math.sin(w), y=rim(a)+h/2+Math.sign(q)*Math.pow(Math.abs(q),.4)*h/2, p=Prop.at(a,y,k,Math.sign(c)*Math.pow(Math.abs(c),.5)*t/2+(c>0&&rib?Math.cos(a*rib)*.014:0)); return [...p,a*14,v*3]; },col,dye); },
  leaf(M,o){ /* one feather, tuft or petal: from, to, width, curl */ const {p,q,n,w,col,dye=1,curl=.1,nu=4,nv=6,tip=1.6,rise=.02}=o, d=q.map((x,i)=>x-p[i]), L=Math.hypot(...d)||1, D=d.map(x=>x/L); let s=[D[1]*n[2]-D[2]*n[1],D[2]*n[0]-D[0]*n[2],D[0]*n[1]-D[1]*n[0]]; const sl=Math.hypot(...s)||1; s=s.map(x=>x/sl);
    Bag.grid(M,nu,nv,(u,v)=>{ const c=u*2-1, W=w*Math.pow(Math.sin(Math.PI*Math.pow(lerp(.06,1,v),tip)*.96+.06),.7)*.5, h=curl*L*v*v+rise*(1-c*c)*Math.sin(v*Math.PI); return [0,1,2].map(i=>p[i]+d[i]*v+s[i]*c*W+n[i]*h).concat([c*w*3,v*L*3]); },col,dye); },
  ball(M,x,y,z,r,col,dye=0,n=8){ Bag.grid(M,n*2,n,(u,v)=>{ const a=u*Math.PI*2,b=v*Math.PI; return [x+r*Math.sin(b)*Math.cos(a),y+r*Math.cos(b),z+r*Math.sin(b)*Math.sin(a),a,b]; },col,dye); },
  /* a round tube along a curve; radius from f(0..1) */
  tube(M,pts,f,col,dye=1,o={}){ const C=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p))), N=o.n||40,S=o.s||14, F=C.computeFrenetFrames(N,false), len=C.getLength(); Bag.grid(M,N,S,(u,v)=>{ const i=Math.round(u*N), p=C.getPointAt(u), a=v*Math.PI*2, r=f(u,a), n=F.normals[i],b=F.binormals[i], c=Math.cos(a)*r,q=Math.sin(a)*r*(o.flat||1); return [p.x+n.x*c+b.x*q,p.y+n.y*c+b.y*q,p.z+n.z*c+b.z*q,a*.6,u*len*3]; },col,dye); return {C,F,N}; },
  KINDS:{
    /* ---------- hats ---------- */
    'Beanie':{c:'hat',on:'skull',make(M,P){ const c='#3f5a66'; P.dome(M,{k:1.06,rim:P.rim(0,-.5),col:c,nu:216,nv:22,bump:(a,v)=>{ const r=.018*Math.cos(a*36)*(1-v*.7), s=.07*v*v; return [Math.sin(a)*r,s,Math.cos(a)*r-s*.5]; }}); P.band(M,{k:1.14,rim:P.rim(-.1,-.6),h:.42,t:.09,col:c,dye:1,nu:216,rib:36}); }},
    'Baseball cap':{c:'hat',on:'skull',make(M,P){ const c='#23406b',b='#c8352c'; const R=P.rim(.12,-.2); P.dome(M,{k:1.07,rim:R,col:c,nu:72,nv:20,bump:(a,v)=>{ const s=Math.abs(((a/Math.PI*3)%1+1)%1-.5), r=-.016*Math.exp(-Math.pow((.5-s)/.03,2)), f=.05*Math.max(0,Math.cos(a))*Math.sin(v*2.6); return [Math.sin(a)*r,.0,Math.cos(a)*r+f]; }}); P.band(M,{k:1.065,rim:a=>R(a)-.01,h:.13,t:.03,col:c,dye:1}); P.ball(M,0,.89,0,.055,b,2,6);
      for(const s of [1,-1]) Bag.grid(M,34,14,(u,v)=>{ const a=(u*2-1)*1.05, e=P.at(a,R(a)+.03,1.07), l=.92*Math.pow(Math.max(0,Math.cos(a*1.49)),.8)*v, x=e[0]*(1+.12*v*Math.abs(Math.sin(a))); return [x,e[1]-.02-.13*v*v-.3*x*x*(.35+.65*v)+.13*(1-v)*.3+s*.014,e[2]+l,x*8,v*8]; },b,2); for(let i=1;i<5;i++) Bag.tape(M,Array.from({length:13},(_,j)=>{ const a=(j/6-1)*.99, v=i/5, e=P.at(a,R(a)+.03,1.07), x=e[0]*(1+.12*v*Math.abs(Math.sin(a))); return [x,e[1]-.02-.13*v*v-.3*x*x*(.35+.65*v)+.039*(1-v)+.017,e[2]+.92*Math.pow(Math.max(0,Math.cos(a*1.49)),.8)*v]; }),.012,.008,b,2,[0,1,0],2); }},
    'Cowboy hat':{c:'hat',on:'skull',make(M,P){ const c='#7a5232',k='#2e1c11', R=P.rim(.2,-.02), H=1.22; Bag.grid(M,72,24,(u,v)=>{ const a=(u*2-1)*Math.PI, y0=R(a), e=P.at(a,.02,1.09), t=Math.min(1,v/.62), z=v>.62?(v-.62)/.38:0, sh=lerp(1,.8,t)*(1-Math.pow(z,1.6)), x=e[0]*sh*(1-.16*t*Math.max(0,Math.cos(a))), zz=e[2]*sh*lerp(1,1.04,t); let y=lerp(y0,H-.05,Math.pow(t,.9))+(z?.09*Math.sin(Math.min(1,z*1.7)*Math.PI/2):0); y-=.3*Math.exp(-Math.pow(x/.2,2))*sstep(.55,1,v)*lerp(1,.8,Math.abs(zz)); const pinch=.13*Math.exp(-Math.pow((a-Math.sign(a)*.62)/.3,2))*sstep(.3,.75,v)*(1-z); return [x*(1-pinch),y-.05*Math.max(0,-Math.cos(a))*t,zz*(1-pinch),a*12,v*14]; },c,1);
      for(const s of [1,-1]) Bag.grid(M,96,16,(u,v)=>{ const a=(u*2-1)*Math.PI, e=P.at(a,R(a),1.08), l=.92*v, sx=Math.sin(a),cz=Math.cos(a), up=.62*Math.pow(Math.abs(sx),2.2)*Math.pow(v,2.1), dn=.17*Math.pow(Math.abs(cz),2)*v*v; return [e[0]+sx*l*(1-.24*Math.abs(sx)*v),e[1]+up-dn+s*.018,e[2]+cz*l*1.1,a*12,v*10]; },c,1); Bag.tape(M,Array.from({length:49},(_,i)=>{ const a=i/48*Math.PI*2-Math.PI,e=P.at(a,R(a),1.08),sx=Math.sin(a),cz=Math.cos(a); return [e[0]+sx*.92*(1-.24*Math.abs(sx)),e[1]+.62*Math.pow(Math.abs(sx),2.2)-.17*cz*cz,e[2]+cz*1.012]; }),.05,.05,k,2,[0,1,0],2);
      P.band(M,{k:1.1,rim:a=>R(a)+.03,h:.17,t:.05,col:k,dye:2}); Bag.box(M,{x:.79,y:.2,z:.02,w:.06,h:.17,d:.2,r:.025,col:'#c7a257',dye:0,n:5}); }},
    'Bucket hat':{c:'hat',on:'skull',make(M,P){ const c='#8d9a5c',R=P.rim(.28,.02); Bag.grid(M,72,20,(u,v)=>{ const a=(u*2-1)*Math.PI,e=P.at(a,.0,1.1), t=Math.min(1,v/.72), z=v>.72?(v-.72)/.28:0, s=lerp(1,.84,t)*(1-z); return [e[0]*s,lerp(R(a),.9,t)+.05*Math.sin(z*Math.PI/2)-.02*Math.sin(a*7)*z,e[2]*s,a*12,v*12]; },c,1); for(const s of [1,-1]) Bag.grid(M,80,12,(u,v)=>{ const a=(u*2-1)*Math.PI,e=P.at(a,.0,1.1),r=1+.5*v; return [e[0]*r,R(a)-.36*v+.02*Math.sin(a*5+1)*v+s*.014-.0,e[2]*(1+.4*v),a*12,v*8]; },c,1); for(let i=1;i<6;i++) Bag.tape(M,Array.from({length:49},(_,j)=>{ const a=j/48*Math.PI*2-Math.PI,e=P.at(a,.0,1.1),v=i/6; return [e[0]*(1+.5*v),R(a)-.36*v+.02*Math.sin(a*5+1)*v+.017,e[2]*(1+.4*v)]; }),.014,.008,'#5f6a3c',2,[0,1,0],1); P.band(M,{k:1.105,rim:a=>R(a)+.01,h:.06,t:.03,col:'#5f6a3c',dye:2}); }},
    'Crown':{c:'hat',on:'skull',metal:1,make(M,P){ const c='#d9a93a',R=P.rim(.44,.3),N=8; for(const s of [1,-1]) Bag.grid(M,N*16,10,(u,v)=>{ const a=(u*2-1)*Math.PI, w=Math.abs(((u*N)%1)-.5)*2, h=.26+.5*Math.pow(1-w,1.15), e=P.at(a,.1,1.17,.05*v+.11*v*v+s*.022); return [e[0],R(a)+h*v,e[2],a*12,v*6]; },c,1); P.band(M,{k:1.24,rim:a=>R(a)-.02,h:.13,t:.09,col:'#e6bd55',dye:1}); for(let i=0;i<N;i++){ const a=(i+.5)/N*Math.PI*2-Math.PI,e=P.at(a,.1,1.17,.16); P.ball(M,e[0],R(a)+.8,e[2],.06,'#f1d27a',1,6); const f=P.at(a,.1,1.17,.09); P.ball(M,f[0],R(a)+.045,f[2],.055,i%2?'#a51d2c':'#1f4fa3',2,6); } for(let i=0;i<N;i++){ const a=i/N*Math.PI*2-Math.PI,f=P.at(a,.1,1.17,.09); P.ball(M,f[0],R(a)+.045,f[2],.035,'#f3ead8',0,5); } }},
    'Motocross helmet':{c:'hat',on:'skull',gloss:.42,make(M,P){ const c='#e8e6e1',r='#c8352c',k='#17181b', K=1.36; // shell with a face opening
      for(const [K,c] of [[1.36,'#e8e6e1'],[1.3,'#1a1b1e']]) Bag.grid(M,80,34,(u,v)=>{ const A=lerp(.86,Math.PI,1), y=v<.5?lerp(-1.5,.12,v/.5):.0; let a,yy; if(v<.5){ a=lerp(.92,Math.PI*2-.92,u); yy=y; } else { const w=(v-.5)/.5, g=sstep(0,.22,w); a=lerp(lerp(.92,Math.PI*2-.92,u),u*Math.PI*2,g); yy=Prop.SK[1]*K*Math.sin(Math.asin(.12/(Prop.SK[1]*K))+(Math.PI/2-Math.asin(.12/(Prop.SK[1]*K)))*w); } const e=P.at(a,Math.min(yy,Prop.SK[1]*K*.9999),K), n=yy<-.7?1-.13*Math.pow((-.7-yy)/.8,2):1; return [e[0]*n,yy,e[2]*n-.08*(yy<0?1:0)*Math.max(0,-Math.cos(a)),a*8,v*9]; },c,c==='#1a1b1e'?0:1);
      // chin bar
      Bag.grid(M,48,16,(u,v)=>{ const a=(u*2-1)*1.04, w=v*Math.PI*2, R=1.18+.52*Math.pow(Math.max(0,Math.cos(a*1.1)),1.5), th=.16,h=.36-.06*Math.cos(a*2), q=Math.sign(Math.cos(w))*Math.pow(Math.abs(Math.cos(w)),.6)*th/2, y=Math.sign(Math.sin(w))*Math.pow(Math.abs(Math.sin(w)),.6)*h; return [Math.sin(a)*(1.02+q),-1.08+y-.08*Math.cos(a),Math.cos(a)*(R+q)+.02,a*8,w]; },c,1);
      for(const s of [-1,1]){ for(let i=0;i<4;i++) Bag.box(M,{x:s*.34,y:-1.32+i*.12,z:1.63-.0*i,w:.3,h:.05,d:.05,r:.02,col:k,dye:0,n:3,rz:s*.12}); for(const [y,h,cc,d] of [[-.45,.34,r,2],[-.02,.16,k,0]]) Bag.grid(M,24,6,(u,v)=>{ const a=s*lerp(.98,2.5,u), e=P.at(a,Math.max(-1.4,y+h*(v-.5)*(1-u*.75)+u*.35),K+.03); return [...e,u*6,v*2]; },cc,d); }
      Bag.box(M,{x:0,y:-1.12,z:1.76,w:.5,h:.34,d:.08,r:.035,col:k,dye:0,n:6});
      // goggles: frame, foam and mirrored lens
      Bag.grid(M,30,12,(u,v)=>{ const a=(u*2-1)*.86,w=v*2-1, h=.33*(1-.35*Math.pow(Math.max(0,1-Math.abs(a)/.16),2)*(w<0?1:0)), e=[Math.sin(a)*.86,0,Math.cos(a)*1.12]; return [e[0],-.3+h*w,e[2]+.03*(1-w*w),a*6,v*4]; },'#1a2740',0); Bag.tape(M,Array.from({length:41},(_,i)=>{ const q=i/40*Math.PI*2,c1=Math.cos(q),s1=Math.sin(q), a=Math.sign(c1)*Math.pow(Math.abs(c1),.5)*.88, h=.35*(1-.35*Math.pow(Math.max(0,1-Math.abs(a)/.16),2)*(s1<0?1:0)); return [Math.sin(a)*.87,-.3+Math.sign(s1)*Math.pow(Math.abs(s1),.6)*h,Math.cos(a)*1.13]; }),.13,.13,k,0,[0,0,1],1);
      for(const s of [-1,1]) Bag.tape(M,[.95,1.3,1.8,2.4,3.1].map(a=>P.at(s*a,-.3+(a-.9)*.12,K+.02)),.3,.03,r,2,null,6);
      // peak
      for(const s of [1,-1]) Bag.grid(M,28,14,(u,v)=>{ const a=(u*2-1)*.8,e=P.at(a,.62,K), l=.98*v*(1-.14*Math.abs(u*2-1)); return [e[0]*(1+.02*v),.62+.18*v-.16*v*v-.22*Math.pow(Math.abs(a),2)+s*.022+.05*Math.exp(-Math.pow(a/.25,2)),e[2]*.92+l,a*6,v*6]; },r,2); }},
    /* ---------- animal ears ---------- */
    'Cat ears':{c:'aear',on:'skull',make(M,P){ P.ears(M,{x:.4,h:.62,w:.46,col:'#2a2423',in:'#c98f8a',tilt:.26,tuft:10}); }},
    'Fox ears':{c:'aear',on:'skull',make(M,P){ P.ears(M,{x:.42,h:.86,w:.54,col:'#b4582a',in:'#efe2cf',tip:'#241a17',tilt:.3,tuft:22}); }},
    'Bunny ears':{c:'aear',on:'skull',make(M,P){ P.ears(M,{x:.24,h:1.75,w:.4,col:'#e9e3da',in:'#dfa3a3',tilt:.13,long:1,tuft:8}); }},
    /* ---------- wings ---------- */
    'Feathered wings':{c:'wings',on:'back',sway:'wings',make(M,P){ const c='#c9c3b7'; for(const s of [1,-1]) P.on(M,s,()=>{ const arm=t=>{ const p=[[0,0,0],[.9,1.0,-.75],[2.1,2.15,-1.15],[3.1,2.75,-1.25],[3.9,2.5,-1.2]], C=P._c??=new THREE.CatmullRomCurve3(p.map(q=>new THREE.Vector3(...q))), q=C.getPointAt(clamp(t,0,1)); return [q.x*s,q.y,q.z]; }; Prop.tube(M,Array.from({length:9},(_,i)=>arm(i/8)),u=>.2*(1-u*.62)+.02,c,1,{n:30,s:10});
        const fe=(n,t0,t1,a0,a1,l0,l1,w,z,cl,d)=>{ for(let i=0;i<n;i++){ const u=i/(n-1),t=lerp(t0,t1,u),p=arm(t),an=lerp(a0,a1,Math.pow(u,1.15)),L=lerp(l0,l1,Math.sin(u*Math.PI*.5))*(1+.04*Math.sin(i*2.7)), q=[p[0]+s*Math.sin(an)*L,p[1]-Math.cos(an)*L,p[2]-.1-z*2-.12*L*.3]; const h=.93+.07*Math.sin(i*5.1); const C=new THREE.Color(cl).multiplyScalar(h); Prop.leaf(M,{p:[p[0],p[1]+.05,p[2]-z],q:[q[0],q[1],q[2]],n:[0,0,-1],w:w*(1+.1*Math.sin(i*1.9)),col:'#'+C.getHexString(),dye:d,curl:.045,nu:4,nv:9,tip:1.25,rise:.05}); } };
        fe(13,.5,1,.1,1.42,3.0,3.7,.56,.0,c,1); fe(12,.08,.58,-.2,.12,2.0,2.9,.56,.02,c,1); fe(18,.1,.98,-.1,1.15,1.2,1.75,.44,.07,'#d3cdc1',1); fe(22,.06,1,-.1,1.05,.62,.95,.34,.12,'#dbd5ca',1); fe(24,.04,1,.0,1.1,.3,.5,.26,.17,'#e2ddd2',1); }); }},
    'Bat wings':{c:'wings',on:'back',sway:'wings',make(M,P){ const c='#3a2230',b='#1d1218'; for(const s of [1,-1]) P.on(M,s,()=>{ const J=[[0,0,0],[1.1,1.55,-.9],[2.5,2.55,-1.25]], F=[[4.9,1.7,-1.35],[4.35,-.5,-1.25],[3.1,-1.75,-1.05],[1.6,-1.9,-.75],[.25,-1.0,-.25]], m=p=>[p[0]*s,p[1],p[2]]; const bone=(p,q,r,k)=>Prop.tube(M,[p,[(p[0]+q[0])/2+(k||0)*.2,(p[1]+q[1])/2+(k||0)*.22,(p[2]+q[2])/2-.06],q].map(m),u=>r*(1-u*.75)+.012,b,2,{n:16,s:8}); bone(J[0],J[1],.15,-.3); bone(J[1],J[2],.12,.4); for(const f of F.slice(0,3)) bone(J[2],f,.075,.8); bone(J[1],F[3],.07,.5); Prop.tube(M,[J[2],[2.62,2.85,-1.2],[2.55,3.05,-1.05]].map(m),u=>.07*(1-u)+.005,b,2,{n:8,s:7});
        const span=(o1,a,o2,b2)=>Bag.grid(M,14,18,(u,v)=>{ const p=[0,1,2].map(i=>lerp(lerp(o1[i],a[i],v)+(i<2?.16:0)*Math.sin(v*Math.PI)*.8,lerp(o2[i],b2[i],v)+(i<2?.16:0)*Math.sin(v*Math.PI)*.8,u)), sc=Math.sin(u*Math.PI)*v*v, mx=[(o1[0]+o2[0])/2,(o1[1]+o2[1])/2]; p[0]=lerp(p[0],mx[0],sc*.17); p[1]=lerp(p[1],mx[1],sc*.2); p[2]-=.22*Math.sin(u*Math.PI)*Math.sin(v*Math.PI*.9)+.02*Math.sin(v*22+u*3)*sc; return [p[0]*s,p[1],p[2],u*9,v*14]; },c,1); span(J[2],F[0],J[2],F[1]); span(J[2],F[1],J[2],F[2]); span(J[2],F[2],J[1],F[3]); span(J[1],F[3],J[0],F[4]); }); }},
    'Butterfly wings':{c:'wings',on:'back',sway:'wings',gloss:.2,make(M,P){ for(const s of [1,-1]) P.on(M,s,()=>{ const lobe=(cx,cy,rx,ry,rot,A,B)=>{ const o=M.v.length/3, N=44,K=26, col=[]; Bag.grid(M,N,K,(u,v)=>{ const a=u*Math.PI*2, r=v*(1+.13*Math.cos(a*2-1)+.05*Math.cos(a*3)+(v>.9?.018*Math.cos(a*17):0)), x=Math.cos(a)*rx*r,y=Math.sin(a)*ry*r, X=cx+x*Math.cos(rot)-y*Math.sin(rot), Y=cy+x*Math.sin(rot)+y*Math.cos(rot); const d=Math.hypot(X,Y-.1), an=Math.atan2(Y-.1,X), vein=Math.exp(-Math.pow(Math.sin(an*8.5+d*.22)/.16,2)), ed=sstep(.76,.86,v); const c1=new THREE.Color(A).lerp(new THREE.Color(B),clamp(d/3.6,0,1)), k=new THREE.Color('#15100f'); c1.lerp(k,Math.max(ed,vein*.85)); if(v>.86&&v<.96&&Math.cos(a*22)>.45) c1.set('#f2ead9'); col.push(c1); return [X*s,Y,-.3-d*.24-.05*Math.sin(d*2),X*5,Y*5]; },'#ffffff',1); col.forEach((c,i)=>{ M.c[(o+i)*3]=c.r;M.c[(o+i)*3+1]=c.g;M.c[(o+i)*3+2]=c.b; }); }; lobe(1.95,1.75,2.05,1.45,.62,'#f0a02c','#c8431a'); lobe(1.35,-1.05,1.45,1.25,-.5,'#f4b848','#d9641f'); }); }},
    /* ---------- tails ---------- */
    'Cat tail':{c:'tail',on:'tail',sway:'tail',make(M,P){ P.furTail(M,[[0,0,.1],[0,-.2,-.5],[.1,-.9,-1.3],[.3,-1.7,-2.1],[.55,-1.6,-3.0],[.7,-.6,-3.45],[.65,.6,-3.35],[.9,1.35,-3.1]],u=>.2*(1-u*.28)*(u>.95?Math.sqrt((1-u)/.05+.02):1),'#2a2423','#2a2423',420,.2); }},
    'Fox tail':{c:'tail',on:'tail',sway:'tail',make(M,P){ P.furTail(M,[[0,0,.1],[0,-.2,-.5],[.05,-1.0,-1.15],[.2,-2.2,-1.75],[.4,-3.4,-2.15],[.6,-4.5,-2.3],[.75,-5.2,-2.2]],u=>.14+.52*Math.pow(Math.sin(Math.PI*Math.pow(u,.85)*.93),1.1),'#b4582a','#efe4d2',1500,.5,.7); }},
    'Devil tail':{c:'tail',on:'tail',sway:'tail',gloss:.2,make(M,P){ const c='#7d1c22',p=[[0,0,.1],[0,-.25,-.6],[.15,-1.3,-1.5],[.5,-2.2,-2.3],[1.1,-2.1,-3.0],[1.6,-1.2,-3.2],[1.85,-.2,-3.0]]; Prop.tube(M,p,u=>.19*(1-u*.6),c,1,{n:60,s:12}); for(const s of [1,-1]) Bag.grid(M,18,16,(u,v)=>{ const x=(u*2-1), y=v, w=.42*(v<.35?Math.pow(v/.35,.6):Math.pow(1-(v-.35)/.65,.85))+.05*(1-v), b=v<.3?-.16*Math.abs(x)*(1-v/.3):0; return [1.85+x*w*1.15,-.3+y*1.35+b,-3.0+.15*y+x*w*.75+s*.09*(1-x*x)*Math.sin(Math.min(1,v+.1)*Math.PI),x*4,v*6]; },c,1); }}
  },
  ears(M,o){ const {x,h,w,col,in:inn,tip,tilt,long,tuft}=o; for(const s of [1,-1]){ const Y=Prop.SK[1], y0=Y*Math.sqrt(1-(x/Prop.SK[0])**2)*.93, C=new THREE.Color(col),T=new THREE.Color(tip||col); const shape=(u,v,k,bk)=>{ const a=(u*2-1)*(long?1.15:1.25), W=w*.5*(long?Math.pow(Math.sin(Math.PI*Math.min(1,v*.86+.14)),.55)*(.55+.45*Math.sin(v*2.4)):Math.pow(1-v,.72)*(1+.18*v))*k; let px=Math.sin(a)*W, pz=-Math.cos(a)*W*.62+W*.25+bk, py=v*h; if(long) pz-=.22*v*v; const c=Math.cos(tilt),q=Math.sin(tilt); return [s*(x+px*c+py*q),y0+py*c-px*q-.05,.12+pz-.04]; };
      for(const [k,bk,cl,d] of [[1,0,C,1],[.86,.028,new THREE.Color(inn),2]]){ const i0=M.v.length/3; Bag.grid(M,18,18,(u,v)=>[...shape(u,d===2?.05+v*.88:v,k,bk),u*5,v*8],'#fff',d); if(d===1) for(let i=0;i<19*19;i++){ const v=(i%19)/18, q=C.clone().lerp(T,tip?sstep(.62,.82,v):0); M.c[(i0+i)*3]=q.r;M.c[(i0+i)*3+1]=q.g;M.c[(i0+i)*3+2]=q.b; } else for(let i=0;i<19*19;i++){ M.c[(i0+i)*3]=cl.r;M.c[(i0+i)*3+1]=cl.g;M.c[(i0+i)*3+2]=cl.b; } }
      const rn=(k=>()=>(k=(k*16807)%2147483647)/2147483647)(77); for(let i=0;i<tuft;i++){ const u=.12+.76*rn(),v=.02+.2*rn(),p=shape(u,v,.9,.03),q=shape(.5+(u-.5)*.6,v+.22+.2*rn(),.7,.12); Prop.leaf(M,{p,q,n:[0,0,1],w:.05,col:inn,dye:2,curl:.12,nu:2,nv:4}); }
      for(let i=0;i<70;i++){ const u=rn(),p=shape(u,.0,1.05,-.01),q=[p[0]+s*(.05-rn()*.1),p[1]-.1-.06*rn(),p[2]+(p[2]>.1?.05:-.05)]; Prop.leaf(M,{p:[p[0],p[1]+.09,p[2]],q,n:[0,.2,p[2]>.1?1:-1],w:.07,col,dye:1,curl:0,nu:2,nv:3}); } } },
  furTail(M,pts,f,col,tip,n,len,tt=2){ const {C,F,N}=Prop.tube(M,pts,(u,a)=>f(u)*.86,col,1,{n:64,s:16}), rn=(k=>()=>(k=(k*16807)%2147483647)/2147483647)(4242), A=new THREE.Color(col),B=new THREE.Color(tip); for(let i=0;i<n;i++){ const u=.03+.95*Math.pow((i+rn())/n,.92),j=Math.min(N,Math.round(u*N)),p=C.getPointAt(u),t=C.getTangentAt(u),a=rn()*6.283,no=F.normals[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[j],Math.sin(a)), r=f(u)*.8, L=len*(.7+.6*rn())*(u>.93?.8:1), s=p.clone().addScaledVector(no,r), e=s.clone().addScaledVector(t,L*.92).addScaledVector(no,L*.2); const c=A.clone().lerp(B,sstep(tt,tt+.12,u+rn()*.08)).multiplyScalar(.82+.32*rn()); Prop.leaf(M,{p:s.toArray(),q:e.toArray(),n:no.toArray(),w:.05+len*.16,col:'#'+c.getHexString(),dye:1,curl:.05,nu:2,nv:3,tip:1}); } },
  /* the piece being modelled hangs from the left or right shoulder blade */
  on(M,s,f){ this._c=null; const o=M.v.length/3; f(); M.parts.push([o,M.v.length/3,s]); },
  make(e){
    if(!Tailor.N) Tailor.init(); const K=this.KINDS[e.l], M=Bag.build(), H=Human,V=H.V0; M.parts=[]; K.make(M,this); const n=M.v.length/3, g=new Garment(); e.bag=1; const near=(x,y,back)=>{ let b=0,d=99; for(let v=0;v<13380;v++){ if(Tailor.kind[v]||(V[v*3+2]<Tailor.zc(V[v*3+1]))!==back) continue; const q=Math.hypot(V[v*3]-x,V[v*3+1]-y); if(q<d){d=q;b=v;} } return b; };
    const hb=H.bi.head; let hv=0,hd=99; for(let v=0;v<13380;v++) if(H.si[v]===hb&&H.sw[v]>250){ const d=Math.hypot(V[v*3],V[v*3+1]-8.58); if(d<hd){hd=d;hv=v;} }
    const ref=new Uint16Array(n*3), w=new Float32Array(n*3), base=new Uint16Array(n); if(K.on==='skull') base.fill(hv); else if(K.on==='tail') base.fill(near(0,.55,true)); else for(const [a,b,s] of M.parts) base.fill(near(s*.42,4.25,true),a,b); for(let i=0;i<n;i++){ ref.fill(base[i],i*3,i*3+3); w[i*3]=1; }
    Object.assign(e,{nv:n,avg:null}); Object.assign(g,{e,n,K,base,local:Float32Array.from(M.v),ref,w,of:new Float32Array(n*3),V:new Float32Array(n*3)}); g.mesh=new SubMesh(n,Uint32Array.from(M.q),Uint32Array.from(M.q),Float32Array.from(M.uv),0);
    const rp=g.mesh.rp,C=new Float32Array(rp.length*3),D=new Float32Array(rp.length*4); rp.forEach((v,i)=>{ C.set(M.c.slice(v*3,v*3+3),i*3); D.set([M.v[v*3],M.v[v*3+1],M.v[v*3+2],M.d[v]],i*4); }); g.mesh.geo.setAttribute('color',new THREE.BufferAttribute(C,3)); g.mesh.geo.setAttribute('aRE',new THREE.BufferAttribute(D,4));
    if(K.sway){ const S=new Float32Array(rp.length*4); rp.forEach((v,i)=>{ const x=M.v[v*3],y=M.v[v*3+1],z=M.v[v*3+2]; if(K.sway==='tail'){ const t=clamp(Math.hypot(x,y,z)/4.6,0,1.25); S.set([t*t*1.15,0,0,t],i*4); } else { const t=Math.abs(x)/4; S.set([-Math.sign(x)*t*t*.5,0,t*1.5,t*.35],i*4); } }); g.mesh.geo.setAttribute('aSw',new THREE.BufferAttribute(S,4)); }
    let a=[0,0,0],c=0; M.d.forEach((d,i)=>{ if(d===1){ c++; for(let k=0;k<3;k++) a[k]+=M.c[i*3+k]; } }); e.avg=a.map(x=>x/(c||1)); g.fit=Prop.fit; g.neutral=f=>f(); g.stretch=()=>{}; return g; },
  fit(){ const {R,VM}=Human, {n,local:L,base,V,K}=this; let c=null,s=null; if(K.on==='skull'){ const E=Char.skull(), q=Math.max(1,Prop.bulge(E)/1.035); c=[E[0],E[1],E[2]]; s=[Math.sqrt(E[3])/Prop.SK[0]*q,Math.sqrt(E[4])/Prop.SK[1]*q,Math.sqrt(E[5])/Prop.SK[2]*q]; }
    for(let i=0;i<n;i++){ const o=i*3,b=base[i]*3,q=base[i]*12, x=c?c[0]+L[o]*s[0]:R[b]+L[o], y=c?c[1]+L[o+1]*s[1]:R[b+1]+L[o+1], z=c?c[2]+L[o+2]*s[2]:R[b+2]+L[o+2]; for(let r=0;r<3;r++) V[o+r]=VM[q+r*4]*x+VM[q+r*4+1]*y+VM[q+r*4+2]*z+VM[q+r*4+3]; } this.mesh.update(V); },
  /* wings and tails keep moving: x = clock, y = how far, z = a lean that trails behind turns */
  sw:{wings:{value:new THREE.Vector4()},tail:{value:new THREE.Vector4()}},
  tickSway(t,dt){ const m=Move.m,r=Move.r,W=this.sw.wings.value,T=this.sw.tail.value; W.x+=dt*lerp(1.1,lerp(2.6,6.5,r),m); W.y=lerp(.13,lerp(.2,.42,r),m)*S.idleAmt; T.x+=dt*lerp(1.35,lerp(4.4,7.4,r),m); T.y=lerp(.42,lerp(.4,.3,r),m)*S.idleAmt; T.z+=(clamp(Move.tv*.22,-.9,.9)-T.z)*(1-Math.exp(-dt*5)); },
  swayMat(m,k){ if(!k) return m; const inner=m.onBeforeCompile, u=this.sw[k]; m.onBeforeCompile=(s,r)=>{ inner.call(m,s,r); s.uniforms.uSw=u; s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec4 aSw; uniform vec4 uSw;').replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed+=aSw.xyz*(sin(uSw.x-aSw.w*2.3)*uSw.y+uSw.z);'); }; m.userData.key=(m.userData.key||'')+'sway'; return m; }
};
const PROPS=Object.entries(Prop.KINDS).map(([l,k])=>({c:k.c,l,prop:1,gloss:k.gloss,metal:k.metal}));

/* ============================================================
   MASKS: a sheet wrapped over this character's own face. The face is measured all
   round, smoothed the way cloth spans hollows, and the sheet laid on top, so no
   nose or jaw pokes through. Eye holes follow the eyes.
   Sheet space: a = angle round the head (0 at the nose), y = height on the average face.
   ============================================================ */
const Mask={
  EA:.413, // angle of an average eye
  KINDS:{
    'Face mask':{col:'#8fb7cf',lower:1,A:1.12,y0:a=>6.2+.12*a*a,y1:a=>7.12-.13*a*a,nu:56,nv:26,r:(a,y,v)=>.03+.018*Math.cos(v*Math.PI*8)*sstep(1.1,.8,Math.abs(a))*sstep(0,.15,v)*sstep(1,.85,v),loops:1},
    'Bandana mask':{col:'#a8232c',c2:'#f3ece0',pat:3,lower:1,A:Math.PI,y0:a=>lerp(6.15,4.9,Math.pow(Math.max(0,Math.cos(a*.78)),2.4)),y1:a=>7.2-.32*sstep(.5,2.4,Math.abs(a)),nu:120,nv:34,hang:1,r:(a,y,v)=>.05+.035*Math.sin(a*9+y*2)*(1-v)*(1-v)+.03*Math.sin(a*4.2-y*3.1)*(1-v)},
    'Balaclava':{col:'#1f2226',lower:1,full:1,rib:1,A:Math.PI,y0:()=>5.75,y1:()=>8.62,nu:120,nv:64,r:()=>.055,art:'balaclava'},
    'Luchador mask':{col:'#1f4fa3',c2:'#e8b63a',lower:1,full:1,gloss:.25,A:Math.PI,y0:()=>5.95,y1:()=>8.62,nu:120,nv:64,r:()=>.05,art:'lucha'},
    'Masquerade mask':{col:'#17141c',c2:'#c9a24a',gloss:.3,A:1.02,y0:a=>7.18+.13*sstep(.18,0,Math.abs(a))+.2*sstep(.55,1,Math.abs(a)),y1:a=>7.88+.2*sstep(.25,.95,Math.abs(a))+.07*Math.cos(Math.abs(a)*9)-.05*sstep(.12,0,Math.abs(a)),nu:90,nv:44,r:(a,y)=>.05+.035*Math.exp(-Math.pow((y-7.76)/.08,2)),art:'ball'},
    'Fox mask':{col:'#ffffff',vc:'#c4622d',gloss:.18,lower:1,A:1.1,y0:a=>6.12+.42*a*a,y1:a=>8.04-.34*a*a,nu:80,nv:60,r:(a,y)=>.07+.62*Math.exp(-Math.pow(a/.3,2)-Math.pow((y-6.9)/.33,2))+.06*Math.exp(-Math.pow((Math.abs(a)-.42)/.2,2)-Math.pow((y-7.8)/.12,2)),art:'fox',pieces(M){ for(const s of [1,-1]){ const o=M.v.length/3; Prop.ears(M,{x:.42,h:.7,w:.5,col:'#c4622d',in:'#f3e8d6',tip:'#1d1614',tilt:.24,tuft:8}); break; } Bag.box(M,{x:0,y:-.77,z:1.79,w:.2,h:.14,d:.16,r:.06,col:'#17110f',dye:0,flat:0,n:7}); }},
    'Gas mask':{col:'#ffffff',vc:'#2a2d2b',lower:1,A:1.2,y0:a=>6.1+.3*a*a,y1:a=>8.05-.2*a*a,nu:70,nv:52,r:(a,y)=>.09+.2*Math.exp(-Math.pow(a/.34,2)-Math.pow((y-6.75)/.32,2)),art:'gas',pieces(M){ const can=(cx,cy,cz,dx,dz)=>{ Bag.grid(M,32,12,(u,v)=>{ const a=u*Math.PI*2, t=v, R=t<.12?.24*Math.sqrt(t/.12):t>.9?.24*Math.sqrt(Math.max(0,(1-t)/.1)):.24+.012*Math.sign(Math.sin(t*30)), L=(t-.5)*.4, l=Math.hypot(dx,dz), ux=dx/l,uz=dz/l; return [cx+ux*L+Math.cos(a)*R*uz,cy+Math.sin(a)*R,cz+uz*L-Math.cos(a)*R*ux,a*3,v*3]; },'#4d5a4a',2); }; can(.52,-1.12,1.0,.62,.62); can(-.52,-1.12,1.0,-.62,.62); Bag.grid(M,28,8,(u,v)=>{ const a=u*Math.PI*2,R=.17*Math.sqrt(1-Math.pow(v,3)); return [Math.cos(a)*R,-1.05+Math.sin(a)*R,1.27+v*.12,a,v]; },'#6b6f73',0); for(const [y,b] of [[7.9-7.757,.35],[7.35-7.757,-.1]]) Bag.tape(M,Array.from({length:17},(_,i)=>{ const a=1.15+(Math.PI*2-2.3)*i/16; return Prop.at(a,lerp(y,y+b,sstep(0,1,.5-.5*Math.cos((a-1.15)/(Math.PI*2-2.3)*Math.PI*2))),1.1); }),.13,.03,'#17181a',0,null,3); }}
  },
  make(e){
    const K=this.KINDS[e.l], g=new Garment(), H=Human,V=H.V0; e.shell=1; const A=[],Y=[],X=[],Q=[],T=[],C=[], col=new THREE.Color(K.vc||'#ffffff'), nu=K.nu,nv=K.nv, grid=(NU,NV,fn)=>{ const o=A.length; for(let j=0;j<=NV;j++) for(let i=0;i<=NU;i++){ const [a,y,r]=fn(i/NU,j/NV); A.push(a);Y.push(y);X.push(r);T.push(a*1.0,y);C.push(col.r,col.g,col.b); } for(let j=0;j<NV;j++) for(let i=0;i<NU;i++){ const p=o+j*(NU+1)+i; Q.push(p,p+1,p+NU+2,p+NU+1); } return o; };
    grid(nu,nv,(u,v)=>{ const a=(u*2-1)*K.A, a0=K.y0(a),a1=K.y1(a), t=K.full?1-Math.pow(1-v,1.5):v, y=lerp(a0,a1,t); return [a,y,K.r(a,y,v)]; }); g.nu=nu; g.nv=nv;
    // the edge turns in toward the face so the sheet has thickness
    if(!K.full){ const o0=0,row=(f)=>grid(K.A>3?nu:nu,1,f); const e0=row((u,v)=>{ const a=(u*2-1)*K.A,y=K.y0(a); return [a,y+v*.0,v?K.r(a,y,0)-.05:K.r(a,y,0)]; }), e1=row((u,v)=>{ const a=(u*2-1)*K.A,y=K.y1(a); return [a,y,v?K.r(a,y,1)-.05:K.r(a,y,1)]; }); }
    if(K.loops) for(const s of [1,-1]) for(const [y,q] of [[6.98,7.32],[6.32,6.72]]) grid(12,1,(u,v)=>[s*lerp(1.1,1.72,u),lerp(y,q,Math.pow(u,1.3))+v*.035,.03]);
    g.sheet=A.length; const M=Bag.build(); if(K.pieces) K.pieces(M); const np=M.v.length/3, n=g.sheet+np; for(const q of M.q) Q.push(q+g.sheet); for(let i=0;i<np;i++){ T.push(M.uv[i*2],M.uv[i*2+1]); C.push(M.c[i*3],M.c[i*3+1],M.c[i*3+2]); } g.piece=Float32Array.from(M.v);
    const hb=H.bi.head; let hv=0,hd=99; for(let v=0;v<13380;v++) if(H.si[v]===hb&&H.sw[v]>250){ const d=Math.hypot(V[v*3],V[v*3+1]-8.58); if(d<hd){hd=d;hv=v;} } const ref=new Uint16Array(n*3).fill(hv), w=new Float32Array(n*3); for(let i=0;i<n;i++) w[i*3]=1;
    Object.assign(e,{nv:n}); Object.assign(g,{e,n,K,A,Y,X,ref,w,of:new Float32Array(n*3),V:new Float32Array(n*3)}); g.mesh=new SubMesh(n,Uint32Array.from(Q),Uint32Array.from(Q),Float32Array.from(T),0);
    const rp=g.mesh.rp,D=new Float32Array(rp.length*4),Cc=new Float32Array(rp.length*3); rp.forEach((v,i)=>{ D.set(v<g.sheet?[A[v]*.42,Y[v],1,9]:[0,0,5,9],i*4); Cc.set(C.slice(v*3,v*3+3),i*3); }); g.mesh.geo.setAttribute('aRE',new THREE.BufferAttribute(D,4)); if(K.vc) g.mesh.geo.setAttribute('color',new THREE.BufferAttribute(Cc,3)); g.fit=()=>{}; g.neutral=f=>f(); g.stretch=()=>{}; this.marks(); return g; },
  /* landmarks and the points of the head and neck, found once on the average body */
  marks(){ if(this.L) return; const H=Human,V=H.V0, best=f=>{ let b=0,s=-1e9; for(let v=0;v<13380;v++){ const q=f(V[v*3],V[v*3+1],V[v*3+2]); if(q>s){s=q;b=v;} } return b; }; this.L={chin:best((x,y,z)=>-Math.abs(x)*9-Math.abs(y-6.25)*4-Math.abs(z-1.46)*4),nose:best((x,y,z)=>Math.abs(x)<.06&&y>6.8&&y<7.2?z:-9),top:best((x,y)=>y)}; this.P=[]; for(let v=0;v<13380;v++) if(V[v*3+1]>4.7&&Math.abs(V[v*3])<1.05&&!/^(clavicle|shoulder|upperarm)/.test(H.bones[H.si[v]][0])) this.P.push(v); this.N=['chin','nose','top'].map(k=>V[this.L[k]*3+1]); },
  seat(g){ const H=Human,R=H.R,K=g.K,E=Char.skull(),L=this.L, ey=(Char.eyeC[0][1]+Char.eyeC[1][1])/2, cz=E[2], NA=72,NY=76, yb=[this.N[0],this.N[1],7.507,this.N[2]], yc=[R[L.chin*3+1],R[L.nose*3+1],ey,R[L.top*3+1]];
    const map=(y,A,B)=>{ if(y<=A[0]) return B[0]+y-A[0]; for(let i=1;i<4;i++) if(y<=A[i]) return B[i-1]+(B[i]-B[i-1])*(y-A[i-1])/(A[i]-A[i-1]||1); return B[3]+y-A[3]; };
    const ea=Math.atan2((Char.eyeC[0][0]-Char.eyeC[1][0])/2,Char.eyeC[0][2]-cz)/this.EA, lo=4.6,hi=8.8, raw=new Float32Array(NA*NY).fill(-1), at=(i,j)=>((i%NA)+NA)%NA+j*NA;
    for(const v of this.P){ const x=R[v*3],y=map(R[v*3+1],yc,yb),z=R[v*3+2]-cz, a=Math.atan2(x,z), i=Math.floor((a/Math.PI+1)*NA/2),j=Math.floor((y-lo)/(hi-lo)*(NY-1)), r=Math.hypot(x,z); for(let p=0;p<2;p++) for(let u=0;u<2;u++){ if(j+u<0||j+u>=NY) continue; const q=at(i+p,j+u); if(r>raw[q]) raw[q]=r; } }
    // fill gaps, then let the sheet span hollows but never dip under a measured point
    let F=raw.slice(); for(let it=0;it<14;it++){ const o=F.slice(); for(let j=0;j<NY;j++) for(let i=0;i<NA;i++) if(o[at(i,j)]<0){ let s=0,c=0; for(const [p,q] of [[1,0],[-1,0],[0,1],[0,-1]]) if(j+q>=0&&j+q<NY){ const r=o[at(i+p,j+q)]; if(r>=0){ s+=r;c++; } } if(c) F[at(i,j)]=s/c; } }
    for(let it=0;it<9;it++){ const o=F.slice(); for(let j=0;j<NY;j++) for(let i=0;i<NA;i++){ const s=(o[at(i-1,j)]+o[at(i+1,j)]+o[at(i,Math.max(0,j-1))]+o[at(i,Math.min(NY-1,j+1))])/4; F[at(i,j)]=Math.max(raw[at(i,j)]-.004*(it>6?1:0),lerp(o[at(i,j)],s,.7)); } }
    for(let it=0;it<3;it++){ const o=F.slice(); for(let j=1;j<NY-1;j++) for(let i=0;i<NA;i++) F[at(i,j)]=o[at(i,j)]*.4+(o[at(i-1,j)]+o[at(i+1,j)]+o[at(i,j-1)]+o[at(i,j+1)])*.15; }
    const bq=Prop.bulge(E), ax=Math.sqrt(E[3]),ay=Math.sqrt(E[4]),az=Math.sqrt(E[5]), rad=(a,y)=>{ const u=(a/Math.PI+1)*NA/2,v=clamp((y-lo)/(hi-lo)*(NY-1),0,NY-1.001),i=Math.floor(u),j=Math.floor(v),p=u-i,q=v-j, f=lerp(lerp(F[at(i,j)],F[at(i+1,j)],p),lerp(F[at(i,j+1)],F[at(i+1,j+1)],p),q); const Yr=map(y,yb,yc), d=(Yr-E[1])/ay; if(d<.3) return f; const el=Math.sqrt(Math.max(0,1-d*d))/Math.hypot(Math.sin(a)/ax,Math.cos(a)/az); return lerp(f,Math.max(el*lerp(1,bq,.7),d<.93?f:0),sstep(.3,.55,d)); };
    const hm=H.BM[H.bi.head],V=g.V, put=(i,x,y,z)=>{ for(let r=0;r<3;r++) V[i*3+r]=hm[r*4]*x+hm[r*4+1]*y+hm[r*4+2]*z+hm[r*4+3]; }, rr=new Float32Array(g.sheet); const W=g.nu+1;
    for(let i=0;i<g.sheet;i++) rr[i]=Math.max(0,rad(g.A[i],g.Y[i])); if(K.hang) for(let j=g.nv-1;j>=0;j--) for(let i=0;i<W;i++){ const q=j*W+i; if(g.Y[q]<6.45) rr[q]=Math.max(rr[q],rr[q+W]-.012-.03*Math.min(1,Math.abs(g.A[q]))); }
    if(K.hang) for(let i=g.sheet-4*W;i<g.sheet;i++) if(i<g.sheet-2*W) rr[i]=rr[(i-(g.sheet-4*W))%W]; 
    for(let i=0;i<g.sheet;i++){ const a=g.A[i]*lerp(ea,1,sstep(.35,1.5,Math.abs(g.A[i]))), y=g.Y[i], r=rr[i]+(y>8.5?g.X[i]*Math.min(1,rr[i]*4):g.X[i]); put(i,Math.sin(a)*r,map(y,yb,yc)+(y>8.4?g.X[i]*sstep(8.4,8.62,y):0),cz+Math.cos(a)*r); }
    const s=[ax/Prop.SK[0],ay/Prop.SK[1],az/Prop.SK[2]], dy=ey-7.507-(E[1]-7.757)*0, P=g.piece, nz=R[L.nose*3+2]-H.V0[L.nose*3+2]; for(let i=0;i<P.length/3;i++){ const y=P[i*3+1], face=P[i*3+2]>.6&&y<0; put(g.sheet+i,P[i*3]*(face?ea*lerp(1,s[2],.5):s[0]),face?map(7.757+y,yb,yc):E[1]+y*s[1],cz+P[i*3+2]*s[2]+(face?Math.max(0,nz-(s[2]-1)):0)); }
    g.mesh.update(V); },
  /* what is cut away or painted, in sheet space (a, y) */
  GLSL:{
    common:`float el2(vec2 p,vec2 r){ return (length(p/r)-1.)*min(r.x,r.y); }`,
    balaclava:`{ vec2 q=vec2(abs(ma)-.36,my-7.5); float d=length(max(abs(vec2(ma,my-7.5))-vec2(.6,.07),0.))-.14; if(d<0.) discard; diffuseColor.rgb*=1.-.35*smoothstep(.05,.0,d); bmp+=.0012*smoothstep(.07,.03,d); float rb=.5+.5*cos(ma*150.); bmp+=rb*.0005; diffuseColor.rgb*=.85+.2*rb; }`,
    lucha:`{ vec2 p=vec2(abs(ma),my); vec2 e=p-vec2(.43,7.5); e.y-=.16*(p.x-.43); float d=el2(e,vec2(.27,.15)), m=el2(vec2(ma,my-6.72),vec2(.34,.17)), n=el2(vec2(ma,my-6.99),vec2(.17,.09)); if(min(d,min(m,n))<0.) discard; float fl=el2(e+vec2(-.1,-.03),vec2(.5,.27)+.13*vec2(1.,1.4)*pow(max(0.,cos(atan(e.y,e.x)*3.-.6)),3.)); float mo=el2(vec2(ma,my-6.74),vec2(.5,.3)); float k=max(smoothstep(.012,-.012,fl),smoothstep(.012,-.012,mo)); float cr=smoothstep(.012,-.012,abs(ma)-.07-.16*smoothstep(7.75,8.3,my))*step(7.72,my); k=max(k,cr); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,k); float r=min(d,min(m,n)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.84,.8),smoothstep(.05,.04,r)); bmp+=.0012*smoothstep(.055,.035,r)+.0006*k; float se=abs(abs(ma)-3.05); diffuseColor.rgb*=1.-.6*smoothstep(.03,.0,se); }`,
    ball:`{ vec2 p=vec2(abs(ma),my); vec2 e=p-vec2(.42,7.5); e.y-=.22*(p.x-.42); float d=el2(e,vec2(.265,.135)); float top=7.86+.2*smoothstep(.25,.95,p.x)+.07*cos(p.x*9.)-.05*smoothstep(.12,.0,p.x), bot=7.2-.0*p.x+.13*smoothstep(.18,.0,p.x)+.2*smoothstep(.55,1.,p.x); float o=max(my-top,bot-my); o=max(o,p.x-1.); if(d<0.||o>0.) discard; float t=max(smoothstep(.05,.035,d),smoothstep(-.05,-.035,o)); vec2 s=p*vec2(5.,6.); float sw=abs(sin(s.x*2.2+sin(s.y*2.4)*1.3)+.6*cos(s.y*3.1+s.x)); t=max(t,smoothstep(.14,.06,sw)*.9*smoothstep(-.06,-.1,o)); diffuseColor.rgb=mix(diffuseColor.rgb,uC2,t); bmp+=t*.0013; roughnessGold=t; }`,
    fox:`if(vR.z<2.){ vec2 p=vec2(abs(ma),my); vec2 e=p-vec2(.43,7.5); e.y-=.3*(p.x-.43); float d=el2(e,vec2(.23,.115)); if(d<0.) discard; vec3 w=vec3(.86,.81,.72),k=vec3(.03,.022,.02); float ck=smoothstep(.02,-.02,my-(7.05-.35*p.x+.28*smoothstep(.75,.2,p.x)*0.+.1*sin(p.x*7.)))+0.; float br=smoothstep(.03,-.03,el2(p-vec2(.4,7.86),vec2(.16,.06))); vec3 o=vec3(1.); diffuseColor.rgb*=.86+.22*vn(vec2(ma*46.,my*9.)); vec3 c=diffuseColor.rgb*vColor; c=mix(c,w,max(clamp(ck,0.,1.),br)); c=mix(c,k,smoothstep(.055,.035,d)); float fr=smoothstep(.03,.0,el2(vec2(ma,my-8.),vec2(.05,.13))); c=mix(c,vec3(.5,.06,.05),fr); diffuseColor.rgb=c/max(vColor,vec3(.01)); bmp+=.001*smoothstep(.06,.03,d); }`,
    gas:`if(vR.z<2.){ vec2 p=vec2(abs(ma)-.42,my-7.5); float d=length(p*vec2(.72,1.))-.24; float gl=smoothstep(.006,-.006,d), rg=smoothstep(.0,.008,d)*smoothstep(.062,.05,d); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.1,.16,.17)/max(vColor,vec3(.01)),gl); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.43,.45)/max(vColor,vec3(.01)),rg); bmp+=.006*rg*sin(clamp(d/.06,0.,1.)*3.14); float se=min(abs(my-6.28-.3*ma*ma),abs(my-7.95+.2*ma*ma)); bmp+=.002*smoothstep(.05,.0,abs(se-.05)); roughnessGold=gl; diffuseColor.rgb*=.9+.2*vn(vec2(ma,my)*40.); }`
  }
};
const MASKS=Object.entries(Mask.KINDS).map(([l,k])=>({c:'mask',l,shell:1,col:k.col,c2:k.c2,pat:k.pat,gloss:k.gloss,vc:!!k.vc,art:k.art}));
const LOWER=new Set(Object.entries(Mask.KINDS).filter(([,k])=>k.lower).map(([l])=>l));

/* ============================================================
   CHARACTER STATE + SCHEMA (every control in the UI comes from here)
   ============================================================ */
const PAIRS=[['decr','incr'],['down','up'],['in','out'],['backward','forward'],['concave','convex'],['compress','uncompress'],['pointed','triangle'],['square','round']];
const m=(key,label,o={})=>({k:key,label,type:'morph',...o}), s=(k,label,min,max,def,o={})=>({k,label,type:'range',min,max,def,...o}),
  c=(k,label,def,sw,o={})=>({k,label,type:'color',def,sw,...o}), a=(k,cat,def=null)=>({k,cat,type:'asset',def}), ch=(k,label,opts,def)=>({k,label,type:'choice',opts,def});
const SKINS=['#f3d3bd','#ecc1a3','#e0ac88','#d29a74','#c08560','#a86f4b','#8d5a3b','#74472f','#5b3726','#432a20','#2f1f1a','#9fb08a','#6f8c5a','#8fb4c9','#8d86b5','#c9c2c0','#b5544a'];
const HAIRS=['#0d0b0b','#1d1410','#34221a','#53351f','#7a4e2a','#a0713f','#c89d5e','#e3c98f','#efe4cb','#8c2f17','#b8501f','#8a8784','#e8e6e3','#23407c','#1f7a72','#6d2f86','#c23a72','#3d6b2e'];
const PAINTS=['#a51d26','#c2473d','#d98a86','#e6b0a2','#7c2b4f','#5a2f7a','#2c4a8f','#2f8a86','#3d7a3a','#d9a63a','#efe7da','#171314','#6b4632'];
const CLOTHC=['#f2efe9','#b9b4ac','#6f6b69','#262325','#8b2b2b','#b8623a','#c9a24a','#5d6b3a','#2e5a4a','#2e5478','#25305a','#5a3a6b','#b5768a','#5b4030'];
const PRINTS=['Own','Plain','Stripes','Dots','Gingham','Floral','Camo','Leopard','Tie-dye','Lace','Tartan'];
/* the age a face and body are drawn at: their own, unless looks are set apart from it */
const looks=(o=S)=>o.ageSep?o.ageLook:o.age;
/* Personality: fourteen scales from -1 to 1, 0 in the middle. They are saved with the character and travel in
   character codes. A game reads them with Mind.read(), e.g. if(Mind.read().brave>.4) ... */
const Mind={
  T:[['outgoing','Shy','Outgoing'],['warm','Cold','Warm'],['trusting','Wary','Trusting'],['honest','Sly','Honest'],['funny','Serious','Funny'],
    ['brave','Timid','Brave'],['driven','Laid-back','Driven'],['orderly','Messy','Orderly'],['curious','Set in ways','Curious'],['patient','Impulsive','Patient'],
    ['calm','Hot-headed','Calm'],['hopeful','Gloomy','Hopeful'],['romantic','Practical','Romantic'],['loyal','Drifter','Loyal']],
  key:t=>'mind_'+t,
  read(o=S){ return Object.fromEntries(this.T.map(([t])=>[t,o['mind_'+t]||0])); },
  words(o=S){ const L=this.T.map(([t,a,b])=>[o['mind_'+t]||0,a,b]).filter(x=>Math.abs(x[0])>=.2).sort((p,q)=>Math.abs(q[0])-Math.abs(p[0])).slice(0,4).map(([v,a,b])=>(Math.abs(v)>.75?'very ':Math.abs(v)<.4?'a little ':'')+(v<0?a:b).toLowerCase()); if(!L.length) return 'Balanced, with no strong leanings yet.'; const t=L.length>1?L.slice(0,-1).join(', ')+' and '+L[L.length-1]:L[0]; return t[0].toUpperCase()+t.slice(1)+'.'; },
  roll(){ for(const [t] of this.T) S['mind_'+t]=Math.round(clamp((Math.random()+Math.random()-1)*1.25,-1,1)*100)/100; },
  paint(){ const e=$('#mind'); if(e) e.textContent=this.words(); }
};
const traits=(a,b)=>Mind.T.slice(a,b).map(([t,lo,hi])=>({k:'mind_'+t,label:lo,hi,type:'range',min:-1,max:1,def:0,trait:1}));
const TABS=[
 {id:'char',label:'Build',view:'full',icon:'M12 3a3 3 0 1 1 0 6 3 3 0 0 1 0-6ZM6 21v-7c0-2 2-3.500 6-3.500S18 12 18 14v7',groups:[
  {t:'Starting looks',open:1,items:[{type:'presets'}]},
  {t:'Body type',open:1,items:[s('gender','Fem / masc',0,1,.0),s('age','Age',20,85,26,{unit:1}),ch('ageSep','Looks',['Their age','Set apart'],0),s('ageLook','Looks like',20,85,26,{unit:1,when:'ageSep'}),s('ht','Height',54,96,66,{unit:1,fmt:x=>Math.floor(x/12)+'′'+Math.round(x%12)+'″'}),s('muscle','Muscle',0,1,.55),s('weight','Body size',0,2.2,.45),ch('wtSep','Weight',['From size','Set apart'],0),s('wtOwn','Weight',70,500,150,{unit:1,fmt:x=>x+' lb',when:'wtSep'}),s('prop','Proportions',0,1,.75)]},
  {t:'Ancestry blend',items:[s('african','African',0,1,.33),s('asian','Asian',0,1,.33),s('caucasian','European',0,1,.34)]}]},
 {id:'body',label:'Body',view:'full',icon:'M8 3c0 2 1 3 4 3s4-1 4-3M5 5l3-2h8l3 2-1.500 5L16 9.500V21H8V9.500L6.500 10 5 5Z',groups:[
  {t:'Shoulders and torso',open:1,view:'torso',items:[m('measure-shoulder-dist','Shoulder width'),m('torso-vshape','V-taper'),m('torso-scale-horiz','Torso width'),m('torso-scale-depth','Torso depth'),m('torso-scale-vert','Torso length'),m('torso-muscle-pectoral','Pectorals'),m('torso-muscle-dorsi','Back muscles'),m('measure-napetowaist-dist','Upper back'),m('measure-frontchest-dist','Chest span')]},
  {t:'Chest',view:'torso',items:[s('cup','Bust size',0,1.5,.45),s('firm','Lift',0,1,.6),m('breast-trans','Height'),m('breast-dist','Spacing'),m('measure-bust-circ','Chest girth'),m('measure-underbust-circ','Ribcage girth')]},
  {t:'Waist and stomach',view:'torso',items:[m('measure-waist-circ','Waist'),m('stomach-tone','Stomach tone'),m('stomach-pregnant','Belly'),m('hip-waist','Waist position'),m('measure-waisttohip-dist','Waist to hip'),m('stomach-navel:down:up','Navel height'),m('stomach-navel:in:out','Navel depth')]},
  {t:'Hips and seat',view:'hips',items:[m('measure-hips-circ','Hip girth'),m('hip-scale-horiz','Hip width'),m('hip-scale-depth','Hip depth'),m('hip-scale-vert','Hip height'),m('buttocks-volume','Buttocks size',{max:2.5}),m('pelvis-tone','Pelvis tone')]},
  {t:'Upper arms',view:'torso',side:1,items:[m('l-upperarm-muscle','Biceps'),m('l-upperarm-shoulder-muscle','Deltoids'),m('l-upperarm-fat','Softness'),m('l-upperarm-scale-horiz','Width'),m('l-upperarm-scale-depth','Depth'),m('l-upperarm-scale-vert','Length')]},
  {t:'Forearms and wrists',view:'arm',side:1,items:[m('l-lowerarm-muscle','Forearm muscle'),m('l-lowerarm-fat','Softness'),m('l-lowerarm-scale-horiz','Width'),m('l-lowerarm-scale-depth','Depth'),m('l-lowerarm-scale-vert','Length'),m('measure-wrist-circ','Wrists')]},
  {t:'Hands and fingers',view:'hand',side:1,items:[m('l-hand-scale','Hand size'),m('l-hand-fingers-length','Finger length'),m('l-hand-fingers-diameter','Finger thickness'),m('l-hand-fingers-distance','Finger spread'),m('+jujube_knobby_knuckles','Knuckles')]},
  {t:'Thighs',view:'legs',side:1,items:[m('l-upperleg-muscle','Thigh muscle'),m('l-upperleg-fat','Softness'),m('l-upperleg-scale-horiz','Width'),m('l-upperleg-scale-depth','Depth'),m('upperlegs-height','Length'),m('measure-knee-circ','Knees')]},
  {t:'Calves and ankles',view:'legs',side:1,items:[m('l-lowerleg-muscle','Calf muscle'),m('l-lowerleg-fat','Softness'),m('l-lowerleg-scale-horiz','Width'),m('l-lowerleg-scale-depth','Depth'),m('lowerlegs-height','Length'),m('measure-ankle-circ','Ankles'),m('l-leg-valgus','Leg angle')]},
  {t:'Feet',view:'feet',side:1,items:[m('l-foot-scale','Foot size'),m('l-foot-trans:in:out','Foot spread'),m('l-foot-trans:backward:forward','Foot reach')]}]},
 {id:'face',label:'Face',view:'face',icon:'M12 3c4.500 0 7 3 7 7.500S16 21 12 21s-7-6-7-10.500S7.500 3 12 3ZM9 10v.5M15 10v.5M9.500 15.500c1.500 1.200 3.500 1.200 5 0',groups:[
  {t:'Expressions',open:1,items:[{type:'faces',k:'expr',def:null},s('exprAmt','Strength',0,1.3,1)]},
  {t:'Head shape',open:1,items:[m('head-scale-horiz','Head width'),m('head-scale-vert','Head height'),m('head-scale-depth','Head depth'),m('head-fat','Fullness'),m('head-angle','Face angle'),m('head-back-scale-depth','Back of skull'),m('head-age','Facial age')]},
  {t:'Face outline',items:[m('head-oval','Oval'),m('head-round','Round'),m('head-square','Square'),m('head-rectangular','Rectangular'),m('head-triangular','Triangular'),m('head-invertedtriangular','Heart'),m('head-diamond','Diamond')]},
  {t:'Forehead and brow bone',items:[m('forehead-scale-vert','Forehead height'),m('forehead-trans','Forehead slope'),m('forehead-nubian','Forehead curve'),m('forehead-temple','Temples'),m('eyebrows-trans:backward:forward','Brow bone')]},
  {t:'Cheeks',side:1,items:[m('l-cheek-bones','Cheekbones'),m('l-cheek-volume','Cheek volume'),m('l-cheek-inner','Inner cheek'),m('l-cheek-trans','Cheek height'),m('+elvs_sunken_cheeks_1','Hollow cheeks'),m('+elvs_high_chubby_cheekbones_1','Apple cheeks')]},
  {t:'Jaw and chin',items:[m('chin-bones','Jaw width'),m('chin-width','Chin width'),m('chin-height','Chin height'),m('chin-prominent','Chin projection'),m('chin-prognathism','Underbite'),m('chin-jaw-drop','Jaw drop'),m('chin-cleft','Cleft chin'),m('+elvs_jowls_1','Jowls')]},
  {t:'Neck',view:'bust',items:[m('measure-neck-circ','Neck girth'),m('measure-neck-height','Neck length',{skip:1}),m('neck-scale-vert','Neck length'),m('neck-scale-horiz','Neck width'),m('neck-scale-depth','Neck depth'),m('neck-back-scale-depth','Nape'),m('neck-double','Under-chin'),m('neck-trans:backward:forward','Neck posture'),m('x-neck-platysma','Neck tension')].filter(x=>!x.skip)},
  {t:'Fine expression',items:[m('x-mouth-corner-puller','Smile'),m('x-mouth-part-later','Part lips'),m('x-mouth-open','Open mouth'),m('x-mouth-depression','Frown'),m('x-mouth-pursing','Purse lips'),m('x-mouth-compression','Press lips'),m('x-mouth-protusion','Pout'),m('x-nose-compression','Nose scrunch'),m('x-eyebrows-left-up','Raise brows',{side:1}),m('x-eyebrows-left-inner-up','Worry brows',{side:1}),m('x-eyebrows-left-down','Furrow brows',{side:1}),m('x-eye-left-closure','Close eyes',{side:1,max:.9}),m('x-eye-left-opened-up','Widen eyes',{side:1})]}]},
 {id:'eyes',label:'Eyes',view:'eyes',icon:'M2.500 12S6 6 12 6s9.500 6 9.500 6-3.500 6-9.500 6-9.500-6-9.500-6ZM12 9.200a2.800 2.800 0 1 1 0 5.600 2.800 2.800 0 0 1 0-5.600Z',groups:[
  {t:'Eye shape',open:1,side:1,items:[m('l-eye-scale','Eye size'),m('l-eye-trans:in:out','Spacing'),m('l-eye-trans:down:up','Height'),m('l-eye-height2','Openness'),m('l-eye-height1','Inner openness'),m('l-eye-height3','Outer openness'),m('l-eye-corner1','Inner corner'),m('l-eye-corner2','Outer corner'),m('l-eye-push1','Inner depth'),m('l-eye-push2','Outer depth')]},
  {t:'Eyelids and bags',side:1,items:[m('l-eye-eyefold:down:up','Lid crease'),m('l-eye-eyefold:concave:convex','Lid fullness'),m('l-eye-eyefold-angle','Hooded angle'),m('l-eye-epicanthus','Epicanthic fold'),m('l-eye-bag:decr:incr','Eye bags'),m('l-eye-bag-height','Bag height')]},
  {t:'Iris photos',open:1,items:[{type:'irises',k:'irisPhoto',def:null}]},
  {t:'Iris and pupil',open:1,items:[c('irisIn','Inner iris','#8a5a2a',['#3a1f10','#6b3f1c','#a06a2c','#8a8a3a','#4f7a45','#3f7f8a','#4a7fb5','#8fb3cf','#9a9da0','#d9a520','#c0392b','#8e5bb5','#f2f2f2']),c('irisOut','Outer iris','#3f2412',['#1c0f08','#3f2412','#5f4a20','#33502f','#1f4f5c','#1f3f73','#5d7f9f','#5b6066','#8a5a10','#7a1414','#4d2673','#cfd6dc']),c('sclera','Eye white','#e9e2dc',['#efeae6','#e9e2dc','#e8d9b8','#c9b8b0','#6b1a1a','#101010']),s('irisSize','Iris size',.3,.85,.47),s('pupil','Pupil size',.12,.8,.34),ch('pupilShape','Pupil',['Round','Cat','Goat','Star'],0),s('limbal','Limbal ring',0,1,.6),s('fibre','Iris detail',0,1.4,1),s('eyeVein','Redness',0,1,.18),s('eyeGlow','Glow',0,1,0),ch('hetero','Heterochromia',['Off','On'],0),c('iris2In','Other inner iris','#6aa0cf',['#a06a2c','#4f7a45','#4a7fb5','#d9a520','#c0392b','#8e5bb5'],{when:'hetero'}),c('iris2Out','Other outer iris','#1f3f73',['#3f2412','#33502f','#1f3f73','#8a5a10','#7a1414','#4d2673'],{when:'hetero'}),s('gazeX','Look left / right',-.5,.5,0),s('gazeY','Look down / up',-.35,.35,0)]},
  {t:'Eyebrows',open:1,items:[a('brow','brow','Natural'),m('eyebrows-trans:down:up','Brow height'),m('eyebrows-angle','Brow angle'),ch('browTint','Brow color',['Match hair','Custom'],0),c('browC','Custom color','#34221a',HAIRS,{when:'browTint'})]},
  {t:'Eyelashes',items:[a('lash','lash','Natural'),c('lashC','Lash color','#0d0b0b',HAIRS)]}]},
 {id:'nose',label:'Nose',view:'face',icon:'M13 3c-.5 4-1.500 7-4 10.500-1 1.500 0 3.500 2 3.500M11 17c1.500 1.500 3.500 1.500 5-.5',groups:[
  {t:'Size and position',open:1,items:[m('nose-scale-vert','Length'),m('nose-scale-horiz','Width'),m('nose-scale-depth','Projection'),m('nose-volume','Volume'),m('nose-trans:down:up','Height on face'),m('nose-trans:in:out','Shift sideways')]},
  {t:'Bridge',open:1,items:[m('nose-hump','Bridge hump'),m('nose-curve','Bridge curve'),m('nose-greek','Straight profile'),m('nose-width1','Upper bridge'),m('nose-width2','Mid bridge'),m('nose-width3','Lower bridge'),m('nose-compression','Compression')]},
  {t:'Tip and nostrils',open:1,items:[m('nose-point','Tip angle'),m('nose-point-width','Tip width'),m('+elvs_bulbous_nose_1','Bulbous tip'),m('nose-base','Base height'),m('nose-septumangle','Septum'),m('nose-nostrils-width','Nostril width'),m('nose-nostrils-angle','Nostril angle'),m('nose-flaring','Flare'),m('+jujube_nostril_deepen','Nostril depth'),m('+mindfront_nose_alar_crease','Nostril crease')]}]},
 {id:'mouth',label:'Mouth',view:'mouth',icon:'M3 12c3-4 6-5 7.500-4 .8.600 2.200.600 3 0C15 7 18 8 21 12c-3 4-6 5.500-9 5.500S6 16 3 12ZM3 12c4 1 14 1 18 0',groups:[
  {t:'Size and position',open:1,items:[m('mouth-scale-horiz','Width'),m('mouth-scale-vert','Height'),m('mouth-scale-depth','Projection'),m('mouth-trans:down:up','Height on face'),m('mouth-angles','Corners'),m('mouth-trans:in:out','Shift sideways')]},
  {t:'Upper lip',open:1,items:[m('mouth-upperlip-volume','Fullness'),m('mouth-upperlip-height','Height'),m('mouth-upperlip-width','Width'),m('mouth-upperlip-middle','Center'),m('mouth-upperlip-ext','Edges'),m('mouth-cupidsbow','Cupid’s bow'),m('mouth-cupidsbow-width','Bow width'),m('mouth-philtrum-volume','Philtrum')]},
  {t:'Lower lip',open:1,items:[m('mouth-lowerlip-volume','Fullness'),m('mouth-lowerlip-height','Height'),m('mouth-lowerlip-width','Width'),m('mouth-lowerlip-middle','Center'),m('mouth-lowerlip-ext','Edges')]},
  {t:'Around the mouth',items:[m('mouth-dimples','Dimples'),m('mouth-laugh-lines','Laugh lines'),s('teethTone','Teeth whiteness',0,1,.7)]}]},
 {id:'ears',label:'Ears',view:'side',icon:'M7 10c0-4 2-7 5.500-7S18 6 18 9c0 4-3.500 5-3.500 8.500 0 2-1.200 3.500-3 3.500S9 19.500 9 18M10 10c0-2 1-3.500 2.500-3.500S15 7.500 15 9s-2 2-2 4',groups:[
  {t:'Ears',open:1,side:1,items:[m('l-ear-scale','Size'),m('l-ear-scale-vert','Height'),m('l-ear-scale-depth','Width'),m('l-ear-shape-pointed','Elf point',{max:1.6}),m('l-ear-shape-triangle','Triangular'),m('l-ear-shape:square:round','Square / round'),m('l-ear-lobe','Lobes'),m('l-ear-wing','Stick out'),m('l-ear-flap','Flap'),m('l-ear-rot','Tilt'),m('l-ear-trans:down:up','Height on head'),m('l-ear-trans:backward:forward','Position')]}]},
 {id:'hair',label:'Hair',view:'bust',icon:'M5 21c-1.500-4-1-7-1-10a8 8 0 0 1 16 0c0 3 .5 6-1 10-2-1-3-3-3-6 0-2 0-3-.5-4.500C13 10.500 10 9 9 7.500 8 9.500 8 12 8 15c0 3-1 5-3 6Z',groups:[
  {t:'Hairstyle',open:1,items:[a('hair','hair','Straight long')]},
  {t:'Hair color',open:1,items:[c('hairRoot','Roots','#34221a',HAIRS),c('hairTip','Tips','#53351f',HAIRS),s('hairBlend','Tip position',0,1,.55),c('hairStreak','Streaks','#c89d5e',HAIRS),s('streakA','Streak amount',0,1,0),s('grey','Grey',0,1,0),s('hairShine','Shine',0,1,.5)]},
  {t:'Hair shape',items:[s('hairVol','Volume',-.5,1,0),s('hairLen','Length',-.6,1,0),s('hairW','Width',-1,1,0),s('hairD','Depth',-1,1,0),s('hairUp','Hairline',-1,1,0)]},
  {t:'Shaved hair',items:[s('scalp','Scalp density',0,1.6,.35),s('stubble','Stubble',0,1,0,{view:'face'}),s('stubbleCover','Stubble coverage',0,1,.7,{view:'face'})]},
  {t:'Beard and moustache',view:'face',items:[a('beard','beard'),a('stache','stache'),ch('beardTint','Beard color',['Match hair','Custom'],0),c('beardC','Custom color','#53351f',HAIRS,{when:'beardTint'}),s('beardLen','Beard length',-.5,1,0)]},
  {t:'Horns',items:[a('horns','horns'),c('hornC','Horn color','#6b5a48',['#d8cbb5','#a08a6c','#6b5a48','#2a2422','#5a1f1f','#c9a24a']),s('hornS','Horn size',-.5,1,0)]}]},
 {id:'skin',label:'Skin',view:'bust',icon:'M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11ZM9 14a3 3 0 0 0 3 3',groups:[
  {t:'Tone',open:1,items:[c('tone','Skin tone','#d6a27e',SKINS),s('warmth','Cool / warm',-1,1,0),s('redness','Flush',0,1,.4),s('tan','Tan',0,1,0),s('contrast','Depth',.4,2.4,1.25)]},
  {t:'Surface',open:1,items:[s('pores','Pores',0,1.5,.6),s('wrinkles','Wrinkles',0,2,.5),s('creases','Expression lines',0,1.5,0,{view:'face'}),s('muscleDef','Muscle definition',0,2,.45,{view:'torso'}),s('oil','Oil and sweat',0,1,.08),s('skinRough','Softness',-.25,.25,0),s('sss','Translucency',0,1.6,1),s('fuzz','Peach fuzz',0,1,.3)]},
  {t:'Marks',view:'face',items:[s('freckles','Freckles',0,1,0),s('freckleSize','Freckle size',0,1,.3),s('moles','Moles',0,1,.1),s('eyeDark','Under-eye shadow',0,1,.15),s('scar','Eye scar',0,1,0),s('vitiligo','Vitiligo',0,1,0),s('veins','Veins',0,1,0),s('dirt','Dirt',0,1,0)]},
  {t:'Tattoos and patterns',view:'bust',items:[ch('tatType','Design',['None','Norse knots','Tiger','Leopard','Vines','Circuit'],0),c('tatC','Ink','#1c2a30',PAINTS.concat('#1c2a30','#3fd0c0')),s('tatOp','Strength',0,1,.8),s('tatGlow','Glow',0,1,0),s('scales','Scales',0,1,0)]}]},
 {id:'makeup',label:'Makeup',view:'face',icon:'M9 21v-9h6v9H9ZM10 12V7l4-3v8',groups:[
  {t:'Lips',open:1,view:'mouth',items:[c('lipC','Lip color','#a5383f',PAINTS),s('lipOp','Strength',0,1,.15),s('lipGloss','Gloss',0,1,.35)]},
  {t:'Eyes',open:1,view:'eyes',items:[c('shadowC','Eyeshadow','#7c4a3a',PAINTS),s('shadowOp','Shadow strength',0,1,0),c('linerC','Eyeliner','#171314',PAINTS),s('linerOp','Liner strength',0,1,.3)]},
  {t:'Cheeks',items:[c('blushC','Blush','#d9766a',PAINTS),s('blushOp','Blush strength',0,1,.1)]},
  {t:'Face paint',items:[ch('paintType','Design',['None','Eye band','War stripes','Half face','Center line','Tear streaks','Skull','Full face'],0),c('paintC','Paint','#a51d26',PAINTS),s('paintOp','Strength',0,1,.9),s('paintMetal','Metallic',0,1,0)]},
  {t:'Nails',view:'hand',items:[a('nails','nails'),c('nailC','Polish','#a51d26',PAINTS.concat(['#e8c4b4'])),s('nailShine','Shine',0,1,.8)]}]},
 {id:'outfit',label:'Outfit',view:'full',icon:'M8 4 3 7l2 4 2-1v10h10V10l2 1 2-4-5-3c-.5 2-2 3-4 3S8.500 6 8 4Z',groups:[
  {t:'Outfits',open:1,items:[a('outfit','outfit')],tint:'outfit'},{t:'Tops',items:[a('top','top','Tank top')],tint:'top',view:'torso'},{t:'Bottoms',items:[a('bottom','bottom','Cargo pants')],tint:'bottom',view:'legs'},{t:'Hip bandana',items:[ch('band','Wear it',['With cutoffs','Always','Never'],0),c('bandC','Color','#e3267f',['#e3267f','#c1272d','#1f3f8a','#17171a','#efe9df','#e0a52a','#2f7d4f','#6d3a91'])],view:'hips'},
  {t:'Swimwear',items:[a('swim','swim')],tint:'swim'},{t:'Bras',items:[{...a('bra','utop','Sports top'),req:1},ch('uTop','Wear one',['Auto','Always'],0)],tint:'bra',view:'torso'},{t:'Panties and briefs',items:[{...a('brief','ubot','Briefs'),req:1}],tint:'brief',view:'hips'},{t:'Backpacks',items:[a('pack','pack')],tint:'pack',view:'back'},{t:'Shoes',items:[a('shoes','shoes','Sneakers')],tint:'shoes',view:'feet'},
  {t:'Hats and hoods',items:[a('hat','hat')],tint:'hat',view:'face'},{t:'Masks',items:[a('mask','mask')],tint:'mask',view:'face'},{t:'Glasses',items:[a('glasses','glasses')],tint:'glasses',view:'face',lens:1}]},
 {id:'parts',label:'Parts',view:'full',icon:'M12 21c-1-4-3-6-7-7 1-4 0-7-2-10 5 0 8 3 9 7 1-4 4-7 9-7-2 3-3 6-2 10-4 1-6 3-7 7Z',groups:[
  {t:'Wings',open:1,items:[a('wings','wings')],tint:'wings',view:'back'},{t:'Tails',items:[a('tail','tail')],tint:'tail',view:'back'},{t:'Animal ears',items:[a('aear','aear')],tint:'aear',view:'face'}]},
 {id:'mind',label:'Mind',view:null,icon:'M12 20s-8-4.500-8-10.500C4 6.500 6 5 8 5c1.800 0 3.200 1 4 2.500C12.800 6 14.200 5 16 5c2 0 4 1.500 4 4.500C20 15.500 12 20 12 20Z',groups:[
  {t:'Personality',open:1,items:[{type:'mind'}]},{t:'With people',open:1,items:traits(0,5)},{t:'Drive',open:1,items:traits(5,10)},{t:'Heart',open:1,items:traits(10,14)}]},
 {id:'life',label:'Life',view:null,icon:'M4 8h16v11H4V8ZM9 8V5h6v3M4 13h16M12 12v2',groups:[
  {t:'Character stats',open:1,items:[{type:'life',part:'stats'}]},{t:'Job',open:1,items:[{type:'life',part:'job',k:'lf_job',def:'',trait:1}]},{t:'Education',items:[{type:'life',part:'edu',k:'lf_edu',def:'hs',trait:1},{type:'lifek',k:'lf_deg',def:'',trait:1},{type:'lifek',k:'lf_cert',def:'',trait:1}]},{t:'Skills',items:[{type:'life',part:'skills',k:'lf_sk',def:'',trait:1}]},{t:'Hobbies',items:[{type:'life',part:'hobbies',k:'lf_hb',def:'',trait:1}]}]},
 {id:'gear',label:'Gear',view:null,icon:'M7 8V6a5 5 0 0 1 10 0v2M5 8h14v13H5V8ZM8 13h8v4H8v-4Z',groups:[
  {t:'Ways to sleep',open:1,items:[{type:'kit',k:'gr_kit',def:'tent',trait:1}]},{t:'Colors',open:1,items:[c('gr_col','Shelter','#808f66',['#808f66','#4d6b3a','#3f6f8f','#b0543a','#c79a3a','#7a4f86','#a8a08c','#5b5f66','#2b2d31'],{trait:1}),c('gr_bag','Sleeping bag','#336b8c',['#336b8c','#8c3a2e','#4d6b3a','#c7862e','#5a3f73','#3a3f47','#b5a58c'],{trait:1})]}]},
 {id:'pose',label:'Pose',view:'full',icon:'M12 2.500a2 2 0 1 1 0 4 2 2 0 0 1 0-4ZM5 12l5-3.500h3L18 6M11.500 9v5L8 21M12 14l4 7',groups:[
  {t:'Pose library',open:1,items:[{type:'library',k:'mhPose',def:null},ch('seat','Seat',['Off','On'],1)]},
  {t:'Stance',open:1,items:[{type:'poses'},s('armDown','Arms down',-1,1,.82),s('armFwd','Arms forward',-1,1,-.08),s('elbow','Elbow bend',-.35,1,-.24),s('twistArm','Palm turn',-1,1,.3),s('fingers','Finger curl',0,1,.16),s('stance','Leg spread',-.5,1,-.28)]},
  {t:'Animation',open:1,items:[ch('idle','Movement',['Still','Idle','Walk','Run'],1),s('pace','Pace',.6,1.5,1),s('stride','Stride length',.5,1.25,1),s('bounce','Body physics',0,1.6,.8),s('hairPhys','Hair physics',0,1.6,1),s('clothPhys','Clothing physics',0,1.6,1),s('idleAmt','Liveliness',.3,1.8,1),ch('faceTouch','Touch face',['Off','On'],1)]},
  {t:'Head and spine',open:1,items:[s('headTurn','Head turn',-1,1,0),s('headTilt','Head tilt',-1,1,0),s('headNod','Head nod',-1,1,0),s('spineBend','Lean',-1,1,0),s('spineTwist','Torso twist',-1,1,0)]}]},
 {id:'studio',label:'Studio',view:null,icon:'M12 4v2M12 18v2M4 12h2M18 12h2M6.500 6.500l1.300 1.300M16.200 16.200l1.300 1.300M17.500 6.500l-1.300 1.300M7.800 16.200l-1.300 1.300M12 8.500a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7Z',groups:[
  {t:'Lighting',open:1,items:[ch('env','Environment',['Studio','Warm studio','Neon','Sunset','Daylight','Forest','City','Night'],0),s('lightRot','Light direction',-3.14,3.14,.75),s('lightElev','Light height',.05,1.35,.62),s('keyI','Key light',0,2.5,1),s('rimI','Rim light',0,3,1),s('envI','Ambient',0,2,.5),s('softBox','Softboxes',0,2,.8),s('softness','Shadow softness',0,1,.3),c('keyC','Key color','#fff0e0',['#ffffff','#fff0e0','#ffd2a0','#ffb0a0','#b8d4ff','#c9a8ff']),c('rimC','Rim color','#dfe9ff',['#ffffff','#dfe9ff','#ffc890','#ff6f6f','#5fc0ff','#a56bff','#4fe0b0'])]},
  {t:'Backdrop',open:1,items:[ch('backdrop','Backdrop',['Paper sweep','Environment'],0),ch('floor','Floor',['Paper','Wood','Marble','Checker','Concrete','Carpet','Grass','Sand','Water','Metal'],0),c('bg','Paper color','#8b817b',['#e8e2da','#b9aea5','#8b817b','#4d4645','#1d1a1c','#6f2f2f','#3e5560','#54613f','#7a5a78']),s('fog','Haze',0,.2,.025),s('bgBlur','Backdrop blur',0,1,.35)]},
  {t:'Camera and finish',items:[s('fov','Lens',12,50,24),s('expo','Exposure',.4,2,1),s('bloom','Bloom',0,1,.14),s('ao','Ambient occlusion',0,1.5,1),s('vig','Vignette',0,1,.35),s('grain','Film grain',0,.12,.025),s('sharp','Sharpness',0,1,.35),s('sat','Saturation',0,1.6,1.03),ch('quality','Quality',['Fast','Balanced','Ultra'],2)]}]}
];
for(const t of TABS) for(const g of t.groups) if(g.tint){ const n=g.tint; if(/^(outfit|top|bottom|swim|bra|brief|mask)$/.test(n)) g.items.push(ch(n+'Pat','Print',PRINTS,0),c(n+'C2','Print color','#25305a',CLOTHC,{when:n+'Pat'}),s(n+'Ps','Print size',.4,2.2,1,{when:n+'Pat'})); g.items.push(c(n+'Tint','Dye','#b9b4ac',CLOTHC),s(n+'Amt','Dye strength',0,1,0),s(n+'Rough','Matte / shiny',-.6,.4,0,{flip:1})); if(/^(pack|wings|tail|aear|hat)$/.test(n)) g.items.push(c(n+'C2','Accent color','#8b2b2b',CLOTHC),s(n+'Ps','Accent strength',0,1,0)); if(g.lens) g.items.push(s('lens','Lens tint',0,1.5,.6)); else if(/^(outfit|top|bottom|shoes|hat)$/.test(n)) g.items.push(s(n+'Loose','Fit',0,1.2,0)); }

const S={}, DEF={done:''}, META={};
for(const t of TABS) for(const g of t.groups) for(const it of g.items){ if(!it.k) continue; it.side=(it.side||g.side)&&/^(l-|x-.*left)/.test(it.k)?1:0; it.view=it.view||g.view; DEF[it.k]=it.type==='morph'?0:it.def; META[it.k]=it; if(it.side) DEF[it.k+'#r']=0; }
Object.assign(S,DEF);
const EXTRA={wild:0};
/* bring older saves and codes up to date: relative height -> inches, first relaxed pose -> the new one */
function migrate(o){ o={...o}; if(!('ht' in o)) o.ht=Math.round(lerp(65,70,o.gender||0)+((o.height??.5)-.5)*20); delete o.height; if('underTint' in o){ if(o.underTint!=='#262325'||o.underAmt!==1) for(const n of ['bra','brief']) for(const q of ['Tint','Amt','Rough']) o[n+q]=o['under'+q]??DEF[n+q]; for(const q of ['Tint','Amt','Rough']) delete o['under'+q]; } for(const old of [{armDown:.78,armFwd:.05,elbow:.1,twistArm:.15,fingers:.3,stance:-.3},{armDown:.82,armFwd:-.08,elbow:-.24,twistArm:.3,fingers:.36,stance:-.28}]) if(Object.keys(old).every(k=>o[k]===old[k])) for(const k in old) o[k]=DEF[k]; return o; }
const resolve=(()=>{ const memo={}; return key=>memo[key]||(memo[key]=(()=>{ const [b,x,y]=key.split(':'), T=Human.T; if(x) return [b+'-'+x,b+'-'+y]; if(T[b]) return [null,b]; for(const [n,p] of PAIRS) if(T[b+'-'+n]&&T[b+'-'+p]) return [b+'-'+n,b+'-'+p]; console.warn('unresolved morph',key); return [null,null]; })()); })();

/* ============================================================
   FLOORS: drawn in the shader, in real sizes, so they stay sharp at any distance and slide by underfoot
   ============================================================ */
const Floor={
  U:{uFl:{value:0},uFo:{value:new THREE.Vector2()},uFw:{value:1},uFt:{value:0}},
  patch(m,ring){ m.onBeforeCompile=s=>{ Object.assign(s.uniforms,this.U); s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vFl;').replace('#include <project_vertex>','#include <project_vertex>\nvFl=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 vFl; uniform int uFl; uniform vec2 uFo; uniform float uFw,uFt; ${GLSL_NOISE}
      vec3 flC; float flR,flK; vec2 flN;
      float fh(vec2 p,int k){ // height, for the relief
        if(k==1){ float x=p.x/.13, i=floor(x); return smoothstep(0.,.03,min(fract(x),1.-fract(x)))*.6+vn(vec2(p.x*90.,p.y*4.+i*7.))*.12; }
        if(k==3){ vec2 g=abs(fract(p/.45)-.5); return 1.-smoothstep(.488,.497,max(g.x,g.y)); }
        if(k==4) return vn(p*38.)*.25+vn(p*9.)*.3;
        if(k==5) return vn(p*170.)*1.+vn(p*70.)*.5;
        if(k==6) return vn(vec2(p.x*85.+vn(p*9.)*6.,p.y*22.))*1.6+vn(p*46.)*1.1+vn(p*7.)*1.2;
        if(k==7) return vn(p*140.)*.5+(.5+.5*sin(p.y*34.+vn(p*2.6)*9.))*1.5*vn(p*1.3+4.);
        if(k==8){ float t=uFt; return (vn(p*2.6+vec2(t*.33,t*.21))+vn(p*vec2(3.7,4.3)-vec2(t*.27,t*.38)+5.)+.45*vn(p*9.+vec2(-t*.6,t*.5)))*3.4; }
        if(k==9){ vec2 q=p/.085; float o=mod(floor(q.x)+floor(q.y),2.); vec2 g=fract(q)-.5; if(o>.5) g=vec2(g.y,g.x); g=mat2(.707,-.707,.707,.707)*g; return smoothstep(.12,.03,abs(g.x))*smoothstep(.42,.3,abs(g.y))*1.6; }
        return 0.; }
      void flAt(vec2 p,int k){ float w=max(length(dFdx(p)),length(dFdy(p))), fine=1.-smoothstep(.004,.03,w), mid=1.-smoothstep(.03,.2,w); flR=.7;
        if(k==1){ float i=floor(p.x/.13), y=p.y+h21(vec2(i,3.))*1.7, j=floor(y/1.7); float id=h21(vec2(i,j+9.)); flC=mix(vec3(.30,.155,.075),vec3(.50,.30,.16),mix(.5,id,mid)); float gr=vn(vec2(p.x*75.+id*40.,p.y*3.2+id*9.)); flC*=1.-.32*(gr-.5)*fine; flC*=1.-.18*(vn(vec2(p.x*16.+id*9.,p.y*1.1))-.5)*mid; float e=min(abs(fract(p.x/.13-.5)-.5)*.13,abs(fract(y/1.7-.5)-.5)*1.7); flC*=mix(1.,smoothstep(-.001,.0035+w,e)*.7+.3,mid); flR=.42+.2*gr*fine; }
        else if(k==2){ vec2 q=p*1.1; q+=1.1*vec2(fbm(q*1.4),fbm(q*1.4+7.)); float v=abs(fbm(q*1.5+2.)-.47), v2=abs(fbm(q*3.4+11.)-.47); flC=mix(vec3(.80,.79,.77),vec3(.70,.70,.71),fbm(q*.9)); flC=mix(flC,vec3(.33,.34,.37),(1.-smoothstep(0.,.045+w,v))*.62); flC=mix(flC,vec3(.45,.43,.42),(1.-smoothstep(0.,.03+w,v2))*.3*mid); vec2 g=abs(fract(p/1.2)-.5)*1.2; flC*=1.-.35*smoothstep(.6-.004-w,.6-.001,max(g.x,g.y))*mid; flR=.16; }
        else if(k==3){ vec2 i=floor(p/.45); float o=mod(i.x+i.y,2.); flC=mix(vec3(.72,.70,.66),vec3(.045,.045,.05),o); flC=mix(mix(vec3(.72,.70,.66),vec3(.045),.5),flC,1.-smoothstep(.12,.5,w)); flC*=.9+.2*fbm(p*6.+i*5.)*mid; vec2 g=abs(fract(p/.45)-.5); flC=mix(flC,vec3(.2),smoothstep(.489-w,.496,max(g.x,g.y))*mid); flR=.2; }
        else if(k==4){ float n=fbm(p*1.6), m=fbm(p*7.+3.); flC=vec3(.40,.39,.375)*(.78+.32*n+.22*(m-.4)*mid); flC*=1.-.09*smoothstep(.6,.95,vn(p*30.))*fine; flR=.82; }
        else if(k==5){ flC=vec3(.30,.085,.075)*(.78+.5*mix(.5,vn(p*170.),fine)+.16*(fbm(p*2.5)-.5)); flR=1.; }
        else if(k==6){ float n=fbm(p*1.3), b=mix(.5,vn(vec2(p.x*85.+vn(p*9.)*6.,p.y*22.)),fine); flC=mix(vec3(.075,.135,.028),vec3(.20,.27,.065),n*.75+.3*vn(p*11.)*mid); flC=mix(flC,vec3(.30,.27,.11),smoothstep(.55,.85,fbm(p*3.1+20.))*.55); flC*=.45+1.1*b; flR=1.; }
        else if(k==7){ flC=vec3(.60,.47,.31)*(.86+.2*fbm(p*2.)+.16*(mix(.5,vn(p*190.),fine)-.5)); flR=.95; }
        else if(k==8){ flC=mix(vec3(.012,.060,.072),vec3(.03,.13,.14),fbm(p*.7)); flR=.07; }
        else { flC=vec3(.34,.35,.37)*(.85+.25*fbm(p*3.)); flC*=.94+.12*mix(.5,vn(vec2(p.x*9.,p.y*260.)),fine); flR=.36; }
        float e=max(.0012,w*.8), a=k==8?mix(.25,1.,mid):fine; flN=k==2?vec2(0.):vec2(fh(p+vec2(e,0.),k)-fh(p-vec2(e,0.),k),fh(p+vec2(0.,e),k)-fh(p-vec2(0.,e),k))/(2.*e)*(k==8?.018:.0016)*a; }`)
      .replace('#include <color_fragment>','#include <color_fragment>\n'+(ring?'':' { float r=length(vFl.xz); if(r>3.19*uFw&&dot(vFl.xz,normalize(cameraPosition.xz+1e-4))>.55*r) discard; } // toward the camera the flat floor takes over\n')+' flK=0.; flN=vec2(0.); flR=.78; if(uFl>0){ flK=${ring?"1.":"1.-smoothstep(3.22,4.1,length(vFl.xz)/uFw)"}; if(flK>0.){ flAt(vFl.xz+uFo,uFl); diffuseColor.rgb=mix(diffuseColor.rgb,flC,flK); } }'.replace('${ring?"1.":"1.-smoothstep(3.22,4.1,length(vFl.xz)/uFw)"}',ring?'1.':'1.-smoothstep(3.22,4.1,length(vFl.xz)/uFw)'))
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n if(uFl>0) roughnessFactor=mix(roughnessFactor,flR,flK);')
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n if(uFl>0&&flK>0.) normal=normalize(normal+mat3(viewMatrix)*vec3(-flN.x,0.,-flN.y)*flK);'); }; m.customProgramCacheKey=()=>'floor'+(ring?1:0); m.needsUpdate=true; }
};

/* ============================================================
   EXPRESSIONS: MakeHuman's own set, baked from its face rig into shapes that sit on any face
   ============================================================ */
const Faces={
  T:null,by:{},list:[], NAMES:{anger01:'Angry',attention01:'Attentive',boring01:'Bored',cry01:'Crying',determination01:'Determined 1',determination02:'Determined 2',disgust01:'Disgusted',doubt01:'Doubtful',effort01:'Effort 1',effort02:'Effort 2',effort03:'Effort 3',fear01:'Afraid 1',fear02:'Afraid 2',fear03:'Afraid 3',fear04:'Afraid 4',laugh01:'Laughing 1',laugh02:'Laughing 2',sad01:'Sad 1',sad02:'Sad 2',sceptical01:'Sceptical',sleep01:'Asleep',smile01:'Smirk',smile02:'Smile 1',smile03:'Smile 2',smile04:'Smile 3',smile05:'Smile 4',stunned01:'Stunned',surprise01:'Surprised 1',surprise02:'Surprised 2',threaten01:'Menacing 1',threaten02:'Menacing 2',vocalize01:'Speaking'},
  open(){ let o=0; this.list=Pack.H.faces.list.map(([k,n,shut],i)=>{ const f={k,n,shut,i,o,l:this.NAMES[k]||k}; o+=n; this.by[k]=f; return f; }); this.n=o; },
  ready(){ return this.job??=(async()=>{ const b=await Pack.data(Pack.H.faces.bin), n=this.n; const I=new Uint16Array(b.buffer.slice(b.byteOffset,b.byteOffset+n*2)), D=new Int16Array(b.buffer.slice(b.byteOffset+n*2,b.byteOffset+n*8)); for(const f of this.list){ let a=0; for(let i=f.o;i<f.o+f.n;i++) I[i]=a+=I[i]; } this.T={I,D}; })().catch(e=>{ this.job=null; throw e; }); },
  get now(){ return S.expr&&this.T?this.by[S.expr]||null:null; },
  get shut(){ const f=this.now; return f?f.shut*S.exprAmt:0; },
  apply(R){ const f=this.now; if(!f||!S.exprAmt) return; const {I,D}=this.T,n=this.n,k=S.exprAmt/4000; for(let i=f.o,e=f.o+f.n;i<e;i++){ const p=I[i]*3; R[p]+=D[i]*k; R[p+1]+=D[n+i]*k; R[p+2]+=D[2*n+i]*k; } }
};

/* ============================================================
   IRISES: painted eye photos by the community, unrolled so pupil, size, rim and glow still work on them
   ============================================================ */
const Irises={
  tex:{value:null}, by:{}, list:[],
  open(){ this.list=Pack.H.irises.list.map((l,i)=>this.by[l]={k:l,l,i}); },
  ready(){ return this.job??=Pack.texture(Pack.H.irises.tex,true,false).then(t=>{ t.wrapS=THREE.RepeatWrapping; t.wrapT=THREE.ClampToEdgeWrapping; t.needsUpdate=true; this.tex.value=t; Char.materials(); Stage.touch(false); }).catch(e=>{ this.job=null; throw e; }); },
  row(k){ const p=this.by[k]; if(!p) return -1; if(!this.tex.value){ this.ready().catch(()=>{}); return -1; } return p.i; }
};

/* ============================================================
   POSE LIBRARY: poses by the MakeHuman community, one rotation per bone about
   the body's own axes. The table loads the first time a pose is used.
   ============================================================ */
const Poses={
  list:[], T:null, by:{},
  open(){ this.list=Pack.H.poses.list; this.list.forEach((p,i)=>{ p.i=i; this.by[p.k]=p; }); },
  get now(){ return S.mhPose&&this.T?this.by[S.mhPose]||null:null; },
  ready(){ return this.job??=(async()=>{ const b=await Pack.data(Pack.H.poses.bin); this.T=new Int16Array(b.buffer,b.byteOffset,b.byteLength/2); })().catch(e=>{ this.job=null; throw e; }); },
  /* bone k of pose p as [axis, angle] */
  bone(p,k){ const n=this.list.length,m=Human.bones.length,q=p.i*m+k,T=this.T,f=Math.PI/32767, x=T[q]*f,y=T[n*m+q]*f,z=T[2*n*m+q]*f,a=Math.hypot(x,y,z); return a<1e-4?null:[[x/a,y/a,z/a],a]; },
  /* a plain block to sit on, as high as this body needs in this pose */
  seat(){ const p=this.now; if(!this.bench){ const mat=new THREE.MeshPhysicalMaterial({roughness:.6}), box=(w,h,d)=>{ const g=new THREE.BoxGeometry(w,h,d); Idle.still(g); const m=new THREE.Mesh(g,mat); m.castShadow=m.receiveShadow=true; return m; }; this.bench=new THREE.Group(); this.bench.add(box(.62,.05,.4),box(.045,1,.38),box(.045,1,.38)); this.bench.mat=mat; this.bench.visible=false; Stage.scene.add(this.bench); }
    const g=this.bench; g.visible=false; g.scale.y=1; this.sits=null; if(!p||!p.seat||!S.seat) return; const H=Human,P=H.P,k=Char.k; this.rear??=(()=>{ const o=[]; for(let v=0;v<13380;v++) if(/^(pelvis|root|spine05|upperleg01)/.test(H.bones[H.si[v]][0])) o.push(v); return o; })();
    let y=1e9,x=0,z=0,n=0; for(const v of this.rear) y=Math.min(y,P[v*3+1]); for(const v of this.rear) if(P[v*3+1]<y+.6){ x+=P[v*3]; z+=P[v*3+2]; n++; } const h=y*k+Stage.char.position.y+.014; if(h<.16) return;
    const [top,l,r]=g.children; top.position.y=h-.025; for(const [m,q] of [[l,-1],[r,1]]){ m.scale.y=h-.05; m.position.set(q*.27,(h-.05)/2,0); } this.sits={x:x/n*k,z:z/n*k,h}; g.userData={...this.sits}; g.mat.color.set(S.bg).lerp(new THREE.Color('#5a4636'),.45); g.visible=true; },
  /* long skirts and robes: one smooth sheet from the hips, shared between both legs, then lifted clear of them */
  sheet(g){ if(!this.now||!g.X) return; const H=Human,B=H.BM,J=H.J,JT=H.JT,b=H.bi, sk=g.skirtOf(), X=g.X,V=g.V, ss=THREE.MathUtils.smoothstep; if(!sk) return;
    const W=['L','R'].map(q=>({t:B[b['upperleg02.'+q]],s:B[b['lowerleg01.'+q]]})), hy=J[b['upperleg01.L']][1], ky=J[b['lowerleg01.L']][1], T=new Float32Array(12), P=B[b.root]; const top=hy+.75, low=hy-.55;
    const on=new Uint8Array(g.n); g.held=on;
    for(let i=0;i<g.n;i++){ if(!sk[i]) continue; const o=i*3,x=X[o],y=X[o+1],z=X[o+2], w=ss(-y,-top,-low); if(w<=0) continue; on[i]=1; const l=ss(x,-.95,.95), k=ss(-y,-ky-1.1,-ky+1.1); for(let c=0;c<12;c++) T[c]=P[c]*(1-w)+w*(l*(W[0].t[c]*(1-k)+W[0].s[c]*k)+(1-l)*(W[1].t[c]*(1-k)+W[1].s[c]*k)); const e=ss(-y,-hy-1.15,-hy-.35); for(let r=0;r<3;r++){ const q=r*4, n=T[q]*x+T[q+1]*y+T[q+2]*z+T[q+3]; V[o+r]=V[o+r]*(1-e)+n*e; } }
    // keep it outside both legs
    const at=(n,t)=>(t?JT:J)[b[n]], mv=(n,p)=>{ const M=B[b[n]]; return [0,1,2].map(r=>M[r*4]*p[0]+M[r*4+1]*p[1]+M[r*4+2]*p[2]+M[r*4+3]); }, caps=[]; for(const q of ['L','R']){ const h=mv('upperleg01.'+q,at('upperleg01.'+q)),k=mv('lowerleg01.'+q,at('lowerleg01.'+q)),a=mv('foot.'+q,at('foot.'+q)); caps.push([h,k,this.girth('upperleg01.'+q),this.girth('lowerleg01.'+q)*1.08],[k,a,this.girth('lowerleg01.'+q)*1.08,this.girth('lowerleg02.'+q)*.95]); }
    const clear=()=>{ for(let i=0;i<g.n;i++){ if(!on[i]) continue; const o=i*3; for(let t=0;t<3;t++) for(const [a,c,ra,rc] of caps){ const d=[c[0]-a[0],c[1]-a[1],c[2]-a[2]], p=[V[o]-a[0],V[o+1]-a[1],V[o+2]-a[2]], u=clamp((d[0]*p[0]+d[1]*p[1]+d[2]*p[2])/(d[0]*d[0]+d[1]*d[1]+d[2]*d[2]),0,1), r=lerp(ra,rc,u)+.06, e=[p[0]-d[0]*u,p[1]-d[1]*u,p[2]-d[2]*u], m=Math.hypot(...e)||1e-3; if(m<r){ const f=(r-m)/m; for(let q=0;q<3;q++) V[o+q]+=e[q]*f; } } } }; clear(); g.even(on,5); clear(); g.even(on,1); clear(); g.mesh.update(V); },
  /* how thick a limb is, from the body itself */
  girth(n){ const H=Human,k=H.bi[n],R=H.R,a=H.J[k],c=H.JT[k],d=[0,1,2].map(i=>c[i]-a[i]),L=d[0]*d[0]+d[1]*d[1]+d[2]*d[2], o=[]; for(let v=0;v<13380;v++) if(H.si[v]===k){ const p=[0,1,2].map(i=>R[v*3+i]-a[i]),u=(p[0]*d[0]+p[1]*d[1]+p[2]*d[2])/L; if(u>.1&&u<.9) o.push(Math.hypot(...p.map((x,i)=>x-d[i]*u))); } o.sort((x,y)=>x-y); return o[o.length*.96|0]||.5; },
  leave(){ if(S.mhPose){ S.mhPose=null; return true; } return false; }
};

/* ============================================================
   CHARACTER: turns state into geometry and materials
   ============================================================ */
const COVERS={'Knight helm':1,'Hood':1,'Cyborg suit':1,'Motocross helmet':1,'Balaclava':1,'Luchador mask':1};
const Char={
  slots:{}, cache:{}, meshes:{}, names:['teeth','ubot','utop','outfit','top','bottom','shoes','sash','pack','wings','tail','nails','glasses','mask','horns','aear','lash','brow','beard','stache','hair','hat'],
  async init(){
    const H=Human; Mats.pores=microTexture('pores'); Mats.weave=microTexture('weave',256);
    this.body=new SubMesh(H.NV,H.body[0],H.body[1],H.uv,1); this.skinM=Mats.skin(); this.bodyMesh=new THREE.Mesh(this.body.geo,this.skinM);
    this.tong=new SubMesh(H.NV,H.tongue[0],H.tongue[1],H.uv,0); this.tongMesh=new THREE.Mesh(this.tong.geo,Mats.mouth());
    const eg=new THREE.SphereGeometry(1,64,48); this.eyes=[0,1].map(()=>new THREE.Mesh(eg,Mats.eye()));
    for(const o of [this.bodyMesh,this.tongMesh,...this.eyes]){ o.castShadow=o.receiveShadow=true; o.frustumCulled=false; Stage.char.add(o); }
    this.eyes.forEach(e=>e.castShadow=false); Stage.char.scale.setScalar(.1);
    Idle.init(); Idle.attach(this.body,null); Idle.attach(this.tong,null); Idle.still(eg); Idle.still(Stage.cyc.geometry); Stage.cyc.children.forEach(o=>Idle.still(o.geometry)); Idle.still(Stage.disc.geometry);
    for(const o of [this.bodyMesh,this.tongMesh]){ Idle.patch(o.material); o.customDepthMaterial=Idle.depth(); } Idle.patch(Stage.gtao.normalMaterial);
    },
  catalog(){ this.byName={}; Pack.H.assets.push(SASH,...CUT,...BAGS,...PROPS,...MASKS,...SWIM); Pack.H.assets.forEach(e=>this.byName[e.c+'|'+e.l]=e); },
  /* start fetching everything the current character wears */
  prefetch(){ const w=this.wants(); for(const c in w){ const e=w[c]&&this.byName[c+'|'+w[c]]; if(e&&!this.cache[c+'|'+w[c]]) Pack.need([e.geo,e.map,e.nrm,e.orm]); } Pack.need([...Skin.lacking().map(k=>Pack.H.tex[k]),Pack.H.env[META.env.opts[S.env]]]); },
  wants(S=Lodge.suit()){ const w={teeth:'Teeth',brow:S.brow,lash:S.lash,beard:LOWER.has(S.mask)?null:S.beard,stache:LOWER.has(S.mask)?null:S.stache,mask:COVERS[S.hat]?null:S.mask,aear:COVERS[S.hat]?null:S.aear,wings:S.wings,tail:S.tail,outfit:S.outfit,top:S.outfit?null:S.top,bottom:S.outfit?null:S.bottom,shoes:S.shoes,hat:S.hat,glasses:S.glasses,horns:S.horns,nails:S.nails,hair:COVERS[S.hat]||COVERS[S.outfit]||COVERS[S.mask]?null:S.hair};
    const legs=w.bottom||(w.outfit&&w.outfit!=='Shift dress'&&w.outfit!=='Full-skirt dress'&&w.outfit!=='Blouse and skirt'); const sw=SWIM.find(x=>x.l===S.swim), fem=S.uTop||S.gender<.62, full=sw&&sw.top&&this.byName['utop|'+sw.top].full;
    w.ubot=legs||full?null:sw?sw.bot||'Swim briefs':S.brief||'Briefs'; w.utop=w.outfit?null:full?sw.top:w.top?null:sw?(sw.top||(fem?'Rash guard':null)):fem?S.bra||'Sports top':null; if(sw&&sw.pair&&!fem&&!full) w.utop=sw.always?sw.top:null; w.pack=S.pack; w.sash=S.band===1||(!S.band&&w.bottom==='Cutoff shorts')?'Bandana':null; return w; },
  async syncSlots(){
    const w=this.wants(), jobs=[]; 
    for(const c of this.names){ const id=w[c]?c+'|'+w[c]:null, e=id&&this.byName[id]; if(!e) continue;
      if(!this.cache[id]) jobs.push((async()=>{ const g=await Garment.load(e); g.id=id; if(/^(top|bottom|outfit|shoes|utop|ubot)$/.test(c)) this.bindBody(g); if(!e.hair&&!e.strand&&!e.bag&&!e.prop&&!e.shell&&!e.sash&&c!=='teeth'&&c!=='nails') this.restPos(g); Idle.attach(g.mesh,g); g.mats=this.makeMats(g).map(x=>Idle.patch(x)); g.group=g.mats.map((mt,i)=>{ const o=new THREE.Mesh(g.mesh.geo,mt); o.frustumCulled=false; o.receiveShadow=true; const soft=i===1; o.castShadow=!soft&&!(e.glass)&&c!=='lash'; o.renderOrder=soft?5+(c==='hair'?1:0):e.glass?9:0; o.userData.noAO=!!(e.hair&&soft||e.strand||e.glass); if(e.prop&&Prop.KINDS[e.l].sway) o.userData.nm=g.nm=g.nm||Idle.patch(Prop.swayMat(new THREE.MeshNormalMaterial({side:THREE.DoubleSide}),Prop.KINDS[e.l].sway)); if(e.hair&&!soft&&g.map) o.userData.nm=g.nm=g.nm||Idle.patch(Mats.cutNormal(g.map)); o.visible=false; if(!soft) o.customDepthMaterial=Idle.depth(e.a&&g.map?g.map:null,e.prop&&Prop.KINDS[e.l].sway); Stage.char.add(o); return o; }); this.cache[id]=g; await Stage.ready(g.group); })()); }
    await Promise.all(jobs);
    for(const c of this.names){ const g=w[c]&&this.cache[c+'|'+w[c]]; const o=this.slots[c]; if(o&&o!==g) o.group.forEach(x=>x.visible=false); this.slots[c]=g||null; if(g) g.group.forEach(x=>x.visible=true); }
    const del=new Uint8Array(Human.NV); for(const c of this.names){ const g=this.slots[c]; if(g&&g.e.del&&(!g.bB||c==='shoes')) for(const [p,q] of g.e.del) for(let i=p;i<=q&&i<del.length;i++) del[i]=1; }
    for(const c of this.names){ const g=this.slots[c]; if(g&&g.cov&&g.e.l!=='Sci-fi armor') for(let i=0;i<13380;i++) if(g.cov[i]) del[i]=1; }
    const q=Human.body[0], nf=q.length/4, hid=new Uint8Array(nf); for(let f=0;f<nf;f++) hid[f]=del[q[f*4]]&&del[q[f*4+1]]&&del[q[f*4+2]]&&del[q[f*4+3]]; this.body.setIndex(hid);
  },
  /* rest position and distance to the hem travel with every garment point, so prints and stitching stay put */
  restPos(g){ const rp=g.mesh.rp,A=new Float32Array(rp.length*4); g.neutral(()=>{ const P=g.mesh.P; rp.forEach((v,i)=>{ for(let c=0;c<3;c++) A[i*4+c]=P[v*3+c]; A[i*4+3]=g.cut?g.sd[v]:9; }); }); g.mesh.geo.setAttribute('aRE',new THREE.BufferAttribute(A,4)); },
  bindBody(g){ const H=Human; if(!this.N0){ const m=this.body; m.update(H.V0); this.N0=m.N.slice(0,13380*3); } const B0=g.bind(H.V0,this.N0,13380,g.e.l==='Cyborg suit'?1.7:1);
    // the neck, head and inside of the mouth are never covered by collars
    const nk=['neck01','neck02','neck03','head','jaw'].map(n=>H.bi[n]), ok=[]; B0.I.forEach((v,i)=>{ if(!nk.includes(H.si[v])&&!/^finger/.test(H.bones[H.si[v]][0])) ok.push(i); }); const cut=(A,k)=>{ const o=new A.constructor(ok.length*k); ok.forEach((i,j)=>{ for(let c=0;c<k;c++) o[j*k+c]=A[i*k+c]; }); return o; }; g.bB={I:cut(B0.I,1),T:cut(B0.T,3),W:cut(B0.W,4)}; if(g.e.c!=='shoes') g.bindToBody();
    // skin well inside a garment (never near an opening) is not drawn at all
    const Q=H.body[0],B=g.bB; let t=new Uint8Array(H.NV); for(let i=0;i<B.I.length;i++) if(B.W[i*4+3]<.03) t[B.I[i]]=1;
    const ring=(grow)=>{ const o=t.slice(); for(let f=0;f<Q.length;f+=4){ const n=t[Q[f]]+t[Q[f+1]]+t[Q[f+2]]+t[Q[f+3]]; if(grow?n>0:n<4) for(let i=0;i<4;i++) o[Q[f+i]]=grow?1:0; } t=o; }; // patches of skin fully enclosed by covered skin count as covered too
    const up=new Int32Array(H.NV).map((_,i)=>i), find=a=>{ while(up[a]!==a) a=up[a]=up[up[a]]; return a; }, size={}; for(let f=0;f<Q.length;f+=4) for(let i=0;i<4;i++){ const a=Q[f+i],b=Q[f+(i+1)%4]; if(!t[a]&&!t[b]) up[find(a)]=find(b); } for(let v=0;v<13380;v++) if(!t[v]){ const r=find(v); size[r]=(size[r]||0)+1; } for(let v=0;v<13380;v++) if(!t[v]&&size[find(v)]<260&&!nk.includes(H.si[v])) t[v]=1;
    ring(1);ring(0);ring(0);ring(g.e.c==='outfit'?1:0);if(g.e.c==='outfit') ring(0); if(g.e.l==='Cyborg suit') for(let v=0;v<13380;v++) if(!/^(neck|head|jaw|wrist|finger)/.test(H.bones[H.si[v]][0])) t[v]=1; g.cov=t; },
  /* fabric presses softly into the skin around it: spread each push to neighbouring free skin so edges never leave a flap */
  settle(raw,P){ const n=13380; if(!this.adj){ const Q=Human.body[0],A=Array.from({length:n},()=>new Set()); for(let f=0;f<Q.length;f+=4) for(let i=0;i<4;i++){ const a=Q[f+i],b=Q[f+(i+1)%4]; if(a!==b){ A[a].add(b); A[b].add(a); } } this.adj=A.map(x=>[...x]); this.D=new Float32Array(n*3); this.pin=new Uint8Array(n); }
    const {adj,D,pin}=this; let act=[]; for(let v=0;v<n;v++){ let m=0; for(let c=0;c<3;c++){ const d=P[v*3+c]-raw[v*3+c]; D[v*3+c]=d; m+=Math.abs(d); } pin[v]=m>.004?1:0; if(pin[v]) act.push(v); }
    const pushed=pin.slice(), seen=this.seen=this.seen||new Uint8Array(n), mark=this.mark=this.mark||new Int32Array(n).fill(-1), buf=this.buf=this.buf||new Float32Array(n*3); seen.fill(0); mark.fill(-1); for(const v of act) seen[v]=1;
    for(let it=0;it<5;it++){ const near=[]; for(let i=0,m=act.length;i<m;i++){ const a=adj[act[i]]; for(let j=0;j<a.length;j++){ const w=a[j]; if(!pushed[w]&&mark[w]!==it){ mark[w]=it; near.push(w); } } }
      for(const v of near){ let x=0,y=0,z=0; const a=adj[v]; for(let j=0;j<a.length;j++){ const w=a[j]*3; x+=D[w];y+=D[w+1];z+=D[w+2]; } const k=.92/a.length; buf[v*3]=x*k;buf[v*3+1]=y*k;buf[v*3+2]=z*k; }
      for(const v of near){ D[v*3]=buf[v*3];D[v*3+1]=buf[v*3+1];D[v*3+2]=buf[v*3+2]; if(!seen[v]){ seen[v]=1; act.push(v); } } }
    for(const v of act) if(!pushed[v]) for(let c=0;c<3;c++) P[v*3+c]=raw[v*3+c]+D[v*3+c]; },
  /* briefs stay beneath whatever is worn over them */
  tuckUnder(){ const L=this.slots, V0=Human.V0; if(this.floor0===undefined){ let y=1e9; for(let i=1;i<13380*3;i+=3) y=Math.min(y,V0[i]); this.floor0=y; }
    // u goes under o; keep() can limit it to part of u
    const go=(u,o,gap,keep)=>{ const k='u'+o.id; if(!u[k]) u[k]=u.neutral(()=>{ const V=u.V.slice(),N=u.mesh.N.slice(0,u.n*3), b=o.bind(V,N,u.n); if(!keep) return b; const r={I:[],T:[],W:[]}; for(let i=0;i<b.I.length;i++) if(keep(V[b.I[i]*3+1]-this.floor0)){ r.I.push(b.I[i]); for(let c=0;c<3;c++) r.T.push(b.T[i*3+c]); for(let c=0;c<4;c++) r.W.push(b.W[i*4+c]); } return r; }); o.tuck(u.V,u[k],gap); u.mesh.update(u.V); };
    if(L.bottom&&L.top&&L.top.cut) Tailor.over(L.top,L.bottom); for(const u of [L.ubot,L.utop]) if(u) for(const o of [L.outfit,L.bottom,L.top]) if(o) go(u,o,.02);
    // socks go under trousers, trousers go into boots
    const f=L.shoes; if(f) for(const o of [L.outfit,L.bottom]) if(o&&!o.hasSkirt){ if(/boots/i.test(f.e.l)) { if(!this.intoBoots(o,f)) go(o,f,.06,y=>y<6); } else go(f,o,.02,y=>y>1.15); } },
  /* gather trouser legs around the shin below the top of a boot */
  intoBoots(o,f){ const H=Human, cow=/Cowgirl/.test(f.e.l), at=n=>{ const i=H.bi[n],M=H.BM[i],j=H.J[i]; return [0,1,2].map(r=>M[r*4]*j[0]+M[r*4+1]*j[1]+M[r*4+2]*j[2]+M[r*4+3]); }; let tall=0;
    if(!Poses.now) for(const [k,s] of [[1,'L'],[-1,'R']]) tall+=this.gather(o.V,o.n,f.V,f.n,k,at('foot.'+s)[1],cow);
    // in a library pose each shin is laid back upright first, and only cloth that belongs to the lower leg takes part
    else { const low=g=>g.lowV??=g.neutral(()=>g.V.slice()), O=low(o), F=low(f); let top=-1e9; for(let i=0;i<f.n;i++) top=Math.max(top,F[i*3+1]);
      for(const [k,s] of [[1,'L'],[-1,'R']]){ const M=H.BM[H.bi['lowerleg02.'+s]], pick=(R,n,h)=>{ const a=[]; for(let i=0;i<n;i++) if(R[i*3]*k>0&&R[i*3+1]<h) a.push(i); return a; }, lay=(V,I)=>{ const L=new Float32Array(I.length*3); I.forEach((v,i)=>{ const x=V[v*3]-M[3],y=V[v*3+1]-M[7],z=V[v*3+2]-M[11]; for(let c=0;c<3;c++) L[i*3+c]=M[c]*x+M[c+4]*y+M[c+8]*z; }); return L; };
        const I=pick(O,o.n,top+.5), J=pick(F,f.n,1e9), A=lay(o.V,I), B=lay(f.V,J); tall+=this.gather(A,I.length,B,J.length,k,H.J[H.bi['foot.'+s]][1],cow); I.forEach((v,i)=>{ for(let c=0;c<3;c++) o.V[v*3+c]=M[c*4]*A[i*3]+M[c*4+1]*A[i*3+1]+M[c*4+2]*A[i*3+2]+M[c*4+3]; }); } }
    o.mesh.update(o.V); return tall; },
  gather(V,n,F,m,k,ay,cow){ const ss=THREE.MathUtils.smoothstep; { let top=-1e9; for(let i=0;i<m;i++) if(F[i*3]*k>0) top=Math.max(top,F[i*3+1]); if(top<ay+.4) return 0; const lo=ay+.35, nb=Math.max(1,Math.ceil((top-lo)/.3)), B=Array.from({length:nb},()=>[9,-9,9,-9]); for(let i=0;i<m;i++) if(F[i*3]*k>0&&F[i*3+1]>=lo-.15){ const b=B[clamp(Math.floor((F[i*3+1]-lo)/.3),0,nb-1)]; b[0]=Math.min(b[0],F[i*3]);b[1]=Math.max(b[1],F[i*3]);b[2]=Math.min(b[2],F[i*3+2]);b[3]=Math.max(b[3],F[i*3+2]); } const C=B.map(b=>b[1]>b[0]?[(b[0]+b[1])/2,(b[2]+b[3])/2,Math.min(b[1]-b[0],b[3]-b[2])*.36]:null); for(let q=0;q<nb;q++) if(!C[q]) C[q]=C[q-1]||C.find(x=>x); for(let q=1;q<nb;q++) if(C[q][2]<C[q-1][2]) C[q]=C[q-1];
      for(let i=0;i<n;i++){ const x=V[i*3],y=V[i*3+1]; if(x*k<=0||y>top) continue; const w=ss(top-y,.0,.3); if(!w) continue; const u=clamp((y-lo)/.3-.5,0,nb-1), a=Math.floor(u), b=Math.min(nb-1,a+1), ax=C[a][0]+(C[b][0]-C[a][0])*(u-a), az=C[a][1]+(C[b][1]-C[a][1])*(u-a), dx=x-ax,dz=V[i*3+2]-az,r=Math.hypot(dx,dz)||1, R=y<lo?.2:(C[a][2]+(C[b][2]-C[a][2])*(u-a))*(cow?1.22-.32*ss(top-y,.45,.85):1)*lerp(.4,1,ss(y-lo,.1,1.3)), q=1+(Math.min(1,R/r)-1)*w; V[i*3]=ax+dx*q; V[i*3+2]=az+dz*q; } }
    return 1; },
  makeMats(g){ const e=g.e; if(e.hair) return Mats.hair(g.map,{curly:e.curl??(/Afro|Curly/.test(e.l)?1:({Cropped:.7,Tousled:.7,Ponytail:.7,'Full beard':.7,Goatee:.6,Crew:.4,'Side sweep':.3,Scruffy:.3,'Side part':.25,Braid:.3})[e.l]||0),side:!!e.side||e.l==='Braid'}); if(e.strand) return Mats.hair(null); if(e.c==='teeth'){ const t=new THREE.MeshPhysicalMaterial({map:g.map,roughness:.22,clearcoat:.8,clearcoatRoughness:.1,side:THREE.DoubleSide,alphaTest:.3}); return [t]; }
    if(e.c==='nails') return [new THREE.MeshPhysicalMaterial({roughness:.3,clearcoat:1,side:THREE.DoubleSide})]; if(e.sash) return [new THREE.MeshPhysicalMaterial({map:Art.paisley(this.bandCol=S.bandC),roughness:.88,sheen:.25,sheenRoughness:.6,specularIntensity:.4,side:THREE.DoubleSide})]; return [Mats.cloth(g)]; },

  /* Make the barefoot standing height exactly what the slider says: anatomical height sculpt first, small uniform scale for the rest. */
  /* what this body would weigh: its real volume at flesh density */
  weigh(){ const H=Human,R=H.R,Q=H.body[0]; let v=0; for(let f=0;f<Q.length;f+=4) for(let t=1;t<3;t++){ const a=Q[f]*3,b=Q[f+t]*3,c=Q[f+t+1]*3; if(b===c) continue; v+=R[a]*(R[b+1]*R[c+2]-R[b+2]*R[c+1])-R[a+1]*(R[b]*R[c+2]-R[b+2]*R[c])+R[a+2]*(R[b]*R[c+1]-R[b+1]*R[c]); } this.lbs=Math.round(Math.abs(v)/6*2.20462); const e=document.querySelector('.v[data-lbs]'); if(e) e.textContent=this.lbs+' lb'; },
  fitHeight(){ const H=Human,R=H.R,want=S.ht*.254, tall=()=>{ let a=1e9,b=-1e9; for(let i=1;i<13380*3;i+=3){ const y=R[i]; if(y<a)a=y; if(y>b)b=y; } return b-a; }, h0=tall(), d=want>h0?'max':'min', put=w=>{ H.apply(`M/h-female-${d}height`,(1-S.gender)*w); H.apply(`M/h-male-${d}height`,S.gender*w); };
    put(1); const gain=tall()-h0, w=clamp((want-h0)/(gain||1),0,1.2); put(w-1); this.k=.1*want/tall(); Stage.char.scale.setScalar(this.k); },
  /* headOnly: while a face slider is being dragged, clothes below the neck wait until release */
  geometry(headOnly,pass=0){
    const H=Human, R=H.R, mk=[S.gender,looks(),S.muscle,S.weight,S.prop,S.african,S.asian,S.caucasian,S.cup,S.firm].join();
    if(this.mk===mk) R.set(this.mR); else { R.set(H.V0); H.macro({gender:S.gender,age:(looks()-20)/65,muscle:S.muscle,weight:S.weight,height:.5,prop:S.prop,african:S.african,asian:S.asian,caucasian:S.caucasian,cup:S.cup,firm:S.firm}); this.mk=mk; (this.mR=this.mR||new Float32Array(R.length)).set(R); }
    const kx=EXTRA.wild?2:1;
    for(const k in META){ const it=META[k]; if(it.type!=='morph') continue; for(const r of it.side?[0,1]:[0]){ const v=S[r?k+'#r':k]*kx; if(!v) continue; const [n,p]=resolve(k), t=v<0?n:p; if(t) H.apply(t,Math.abs(v),!!r); } }
    Faces.apply(R);
    this.fitHeight(); this.weigh();
    H.joints(); H.pose(this.poseRot());
    this.tong.update(H.P);
    for(const c of this.names){ const g=this.slots[c]; if(!g||(headOnly&&/^(outfit|top|bottom|shoes|utop|ubot|nails)$/.test(c))) continue; const lk=S[c+'Loose']||0; g.fit(lk*.6,this.xf(c)); g.held=null; if(Poses.now&&(c==='outfit'||c==='bottom')) Poses.sheet(g); }
    const raw=(this.raw=this.raw||new Float32Array(H.P.length)); raw.set(H.P);
    if(!headOnly) for(const c of ['utop','ubot','top','bottom','outfit']){ const g=this.slots[c]; if(g) g.stretch(H.P); }
    if(!headOnly) this.tuckUnder(); for(const c of ['ubot','utop','bottom','top','outfit','shoes']){ const g=this.slots[c]; if(g&&g.bB) g.tuck(H.P,g.bB); }
    this.settle(raw,H.P);
    this.body.update(H.P); if(!headOnly){ const sh=this.slots.sash; for(const tp of [this.slots.top,this.slots.outfit]) if(tp&&(tp.e.gfx||tp.e.zip)) Art.place(tp); if(sh) Sash.seat(sh,['ubot','bottom','top','outfit'].map(c=>this.slots[c]).filter(x=>x)); } const pk=this.slots.pack; if(pk){ if(!headOnly) Bag.seat(pk,['utop','bottom','top','outfit'].map(c=>this.slots[c]).filter(x=>x)); if(this.slots.hair&&pk.frame) Bag.drape(this.slots.hair,pk); }
    // ground the character on the lowest visible point
    let my=1e9; const P=H.P; for(let i=0;i<13380;i++) if(P[i*3+1]<my) my=P[i*3+1]; const sh=this.slots.shoes; if(sh){ const V=sh.V; for(let i=1;i<V.length;i+=3) if(V[i]<my) my=V[i]; } const of=this.slots.outfit; if(of){ const V=of.V; for(let i=1;i<V.length;i+=3) if(V[i]<my) my=V[i]; }
    let top=-1e9; for(let i=0;i<13380;i++) if(P[i*3+1]>top) top=P[i*3+1];
    const lib=Poses.now, up=lib&&lib.air?.32:0; Stage.char.position.y=-my*this.k+up; this.off=-my*this.k+up; this.H=(top-my)*this.k+up;
    // a pose can reach far to the side, so the camera needs to know how wide it is and where its middle lies
    this.wide=0; this.mid=[0,0]; this.turnY=0; if(lib){ let a=9e9,b=-9e9,c=9e9,d=-9e9; for(let i=0;i<13380;i++){ const x=P[i*3],z=P[i*3+2]; if(x<a)a=x; if(x>b)b=x; if(z<c)c=z; if(z>d)d=z; } this.mid=[(a+b)/2*this.k,(c+d)/2*this.k]; this.wide=Math.hypot(b-a,d-c)*this.k; const M=H.BM[H.bi.spine02], u=M[5]; this.upright=clamp((u-.5)/.35,0,1); } else this.upright=1; Poses.seat();
    const hb=H.bi.head, hm=H.BM[hb];
    this.eyes.forEach((e,i)=>{ const L=Pack.H.base[i?'eyer':'eyel']; let x=0,y=0,z=0; for(const v of L){x+=R[v*3];y+=R[v*3+1];z+=R[v*3+2];} const n=L.length; x/=n;y/=n;z/=n; let r=0; for(const v of L) r+=Math.hypot(R[v*3]-x,R[v*3+1]-y,R[v*3+2]-z); r/=n; 
      const M=new THREE.Matrix4().set(hm[0],hm[1],hm[2],hm[3],hm[4],hm[5],hm[6],hm[7],hm[8],hm[9],hm[10],hm[11],0,0,0,1); e.matrixAutoUpdate=false; e.matrix.copy(M).multiply(new THREE.Matrix4().makeTranslation(x,y,z)).scale(new THREE.Vector3(r,r,r)); this.eyeC=this.eyeC||[]; this.eyeC[i]=[x,y,z,r]; });
    if(this.slots.mask) Mask.seat(this.slots.mask);
    const u=this.slots.hair&&this.slots.hair.mats[0].userData.u; if(u){ let a=-1e9,b=1e9; const V=this.slots.hair.V; for(let i=1;i<V.length;i+=3){ if(V[i]>a)a=V[i]; if(V[i]<b)b=V[i]; } u.uY.value.set(a,b); }
    const bd=this.slots.beard; if(bd){ const u=bd.mats[0].userData.u; let a=-1e9,b=1e9; const V=bd.V; for(let i=1;i<V.length;i+=3){ if(V[i]>a)a=V[i]; if(V[i]<b)b=V[i]; } u.uY.value.set(a,b); u.uFade.value=bd.e.l==='Full beard'?.4:0; }
    if(!headOnly&&pass<4&&this.clearHands()) return this.geometry(false,pass+1);
    Idle.rig(); Idle.write(Idle.act*S.idleAmt);
    Stage.touch();
  },
  /* Let hanging hands rest just outside the hips and whatever is worn there. Returns true when the arms had to move. */
  armOut:{L:0,R:0},
  clearHands(){ const H=Human,P=H.P; if(S.armDown<.35||Poses.now){ const z=this.armOut.L||this.armOut.R; this.armOut={L:0,R:0}; return !!z; }
    if(!this.part){ const kind=H.bones.map(b=>/^(wrist|finger)/.test(b[0])?2:/^(upperarm|lowerarm|shoulder|clavicle)/.test(b[0])?1:0); this.part=new Uint8Array(H.NV); for(let v=0;v<H.NV;v++) this.part[v]=kind[H.si[v]]; }
    // compare the inner surface of each arm with the outer surface of the torso, legs and clothes, cell by cell in side view
    const B=.22, out={}; let moved=false; for(const [s,k] of [['L',1],['R',-1]]){ const inn=new Map(), i0=H.bi['upperarm01.'+s], M=H.BM[i0], j=H.J[i0], Sy=M[4]*j[0]+M[5]*j[1]+M[6]*j[2]+M[7], key=(y,z)=>(Math.floor(y/B)+200)*400+Math.floor(z/B)+200;
      for(let v=0;v<13380;v++) if(this.part[v]&&P[v*3]*k>0){ const y=P[v*3+1]; if(this.part[v]===1&&y>Sy-1.9) continue; const x=P[v*3]*k,q=key(y,P[v*3+2]); if(!(inn.get(q)<x)) inn.set(q,x); }
      let need=-9; const probe=(x,y,z,m)=>{ if(y>Sy-1.7||x*k<0) return; const q=key(y,z); let i=9; for(let a=-1;a<2;a++) for(let b=-1;b<2;b++){ const e=inn.get(q+a*400+b); if(e<i) i=e; } if(i<9) need=Math.max(need,(x*k+m-i)/(Sy-y)); };
      for(let v=0;v<13380;v++) if(!this.part[v]) probe(P[v*3],P[v*3+1],P[v*3+2],.13); for(const c of ['bottom','outfit','top']){ const g=this.slots[c]; if(g) for(let i=0;i<g.n;i++) if(!this.part[g.ref[i*3]]) probe(g.V[i*3],g.V[i*3+1],g.V[i*3+2],.09); }
      const n=clamp(this.armOut[s]+(need>-9?need*1.03:-.1),0,1.15); if(Math.abs(n-this.armOut[s])>.012) moved=true; out[s]=n; }
    if(moved) this.armOut=out; return moved; },
  /* hair, beard and horn shaping happens in head space before posing */
  xf(c){
    const J=Human.J,b=Human.bi, h=J[b.head], t=Human.JT[b.head], cy=(h[1]+t[1])/2, cx=h[0], ey=this.eyeY||cy, cz=h[2]+.25;
    if(c==='hair'){ const v=1+S.hairVol*.22,w=v*(1+S.hairW*.14),d=v*(1+S.hairD*.14),up=S.hairUp*.12,l=1+S.hairLen, hat=!!S.hat&&S.hat!=='Crown', y0=cy-.35; if(v===1&&w===1&&d===1&&!up&&l===1&&!hat) return null;
      const E=hat?this.skull():null; // under a hat, hair is pressed onto the skull
      return (x,y,z)=>{ let yy=y; if(yy<y0) yy=y0+(yy-y0)*l; else yy=y0+(yy-y0)*(1+(v-1)*.8); x=cx+(x-cx)*w; z=cz+(z-cz)*d; yy+=up;
        if(E&&yy>E[1]-.25){ const dx=x-E[0],dy=yy-E[1],dz=z-E[2],q=Math.sqrt(dx*dx/E[3]+Math.max(0,dy)**2/E[4]+dz*dz/E[5]), m=S.hat==='Santa hat'?.93:1; if(q>m){ const t=clamp((yy-E[1]+.25)/.4,0,1), k=lerp(1,m/q,t); x=E[0]+dx*k; z=E[2]+dz*k; if(dy>0) yy=E[1]+dy*k; } } return [x,yy,z]; }; }
    if(c==='beard'&&S.beardLen){ const y0=cy-.55,l=1+S.beardLen; return (x,y,z)=>[x,y<y0?y0+(y-y0)*l:y,z]; }
    if(c==='teeth'){ const d=.13*clamp(S['x-mouth-open']/.4,0,1); return (x,y,z)=>[x,y-d,z-.03]; }
    if(c==='horns'&&S.hornS){ const k=1+S.hornS; return (x,y,z)=>{ const sx=Math.sign(x-cx)*.62+cx, sy=cy+.7, sz=cz+.1; return [sx+(x-sx)*k,sy+(y-sy)*k,sz+(z-sz)*k]; }; }
    return null;
  },
  skull(){ const H=Human,R=H.R,hb=H.bi.head; if(!this.hv){ this.hv=[]; for(let v=0;v<13380;v++) if(H.si[v]===hb&&H.sw[v]>200) this.hv.push(v); }
    const cy=(this.eyeC?this.eyeC[0][1]:7.3)+.25; let ax=0,ay=0,f=-9,b=9; for(const v of this.hv){ const x=R[v*3],y=R[v*3+1],z=R[v*3+2]; if(y>cy+ay) ay=y-cy; if(y>cy&&y<cy+.35){ ax=Math.max(ax,Math.abs(x)); f=Math.max(f,z); b=Math.min(b,z); } } const az=(f-b)/2; return [0,cy,(f+b)/2,ax*ax,ay*ay,az*az]; },
  poseRot(){
    const lib=Poses.now; if(lib){ const o={}; Human.bones.forEach((b,k)=>{ const r=Poses.bone(lib,k); if(r) o[b[0]]=[r]; }); const h=.42, add=(n,...r)=>{ o[n]=[...(o[n]||[]),...r]; }; for(const [n,w] of [['neck01',.2],['neck02',.25],['neck03',.2],['head',.35]]) add(n,[[0,1,0],S.headTurn*h*2.4*w],[[0,0,1],-S.headTilt*h*1.3*w],[[1,0,0],-S.headNod*h*1.3*w]); for(const n of ['spine04','spine03','spine02','spine01']) add(n,[[1,0,0],S.spineBend*.1],[[0,1,0],S.spineTwist*.14]); return o; }
    const H=Human,J=H.J,b=H.bi,o={}, norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);}, sub=(a,b)=>a.map((x,i)=>x-b[i]), cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
    const fat=Math.max(0,S.weight-.55)*.35+Math.max(0,S.muscle-.7)*.35;
    for(const [s,k] of [['L',1],['R',-1]]){
      const ad=S.armDown, dn=ad>0?ad*(.86-fat)-this.armOut[s]:ad*.85, fw=S.armFwd*.7;
      o['clavicle.'+s]=[[[0,0,1],-k*dn*.1]]; o['upperarm01.'+s]=[[[1,0,0],-fw],[[0,0,1],-k*dn*.92]];
      const d=norm(sub(J[b['wrist.'+s]],J[b['lowerarm01.'+s]])), hx=norm(cross(d,[0,0,1])); o['lowerarm01.'+s]=[[hx,S.elbow*1.9]]; o['lowerarm02.'+s]=[[d,k*S.twistArm*.6]]; o['wrist.'+s]=[[d,k*S.twistArm*.6]];
      const fd=norm(sub(J[b['finger3-2.'+s]],J[b['finger3-1.'+s]])), ac=norm(sub(J[b['finger5-1.'+s]],J[b['finger2-1.'+s]])); let pn=norm(cross(fd,ac)); if(dot(pn,[-k,-1,0])<0) pn=pn.map(x=>-x); const ax=norm(cross(fd,pn));
      for(let f=2;f<=5;f++) for(let g=1;g<=3;g++) o[`finger${f}-${g}.${s}`]=[[ax,S.fingers*(g===1?.75:g===2?1.25:.9)*(.75+f*.09)]];
      const td=norm(sub(J[b['finger1-3.'+s]],J[b['finger1-2.'+s]])), tx=norm(cross(td,norm(sub(J[b['finger4-1.'+s]],J[b['finger1-2.'+s]])))); o['finger1-2.'+s]=[[tx,S.fingers*.45]]; o['finger1-3.'+s]=[[tx,S.fingers*.6]];
      o['upperleg01.'+s]=[[[0,0,1],k*S.stance*.32]]; o['foot.'+s]=[[[0,0,1],-k*S.stance*.32]];
    }
    const h=.42; for(const [n,w] of [['neck01',.2],['neck02',.25],['neck03',.2],['head',.35]]) o[n]=[[[0,1,0],S.headTurn*h*2.4*w],[[0,0,1],-S.headTilt*h*1.3*w],[[1,0,0],-S.headNod*h*1.3*w]];
    for(const n of ['spine04','spine03','spine02','spine01']) o[n]=[[[1,0,0],S.spineBend*.1],[[0,1,0],S.spineTwist*.14]];
    return o;
  },
  skin(){
    const U=Skin.U, sc=(k,v)=>U[k].value=v, cl=(k,v)=>U[k].value.set(v); sc('gender',S.gender); sc('age',clamp((looks()-30)/50,0,1)); for(const k of ['pores','contrast','redness','warmth','tan','freckles','freckleSize','moles','eyeDark','vitiligo','veins','scales','scar','dirt','creases','wrinkles','stubble','stubbleCover','scalp','lipOp','lipGloss','shadowOp','linerOp','blushOp','paintOp','paintMetal','paintType','tatType','tatOp']) sc(k,S[k]);
    sc('muscle',S.muscleDef); sc('rough',S.skinRough); sc('tatGlow',S.tatGlow>0?1:0); cl('tone',S.tone); cl('freckleC','#a8714c'); cl('scalpC',S.hairRoot); cl('stubbleC',S.beardTint?S.beardC:S.hairRoot); for(const k of ['lipC','shadowC','linerC','blushC','paintC','tatC']) cl(k,S[k]);
    if(COVERS[S.hat]) sc('scalp',0);
    Skin.render(Stage.r,Tailor.quick); Stage.touch(false);
  },
  materials(){
    const k=this.skinM,u=k.userData.u; u.uPores.value=S.pores; u.uSSS.value=S.sss; u.uGlow.value=S.tatGlow; u.uGlowC.value.set(S.tatC); const wet=clamp((S.oil-.08)/.92,0,1); u.uWet.value=wet; k.sheen=S.fuzz*.3; k.clearcoat=wet*.35; k.sheenColor.set(S.tone).lerp(new THREE.Color(1,1,1),.35);
    this.eyes.forEach((e,i)=>{ const u=e.material.userData.u, h=i&&S.hetero; u.uIn.value.set(h?S.iris2In:S.irisIn); u.uOut.value.set(h?S.iris2Out:S.irisOut); u.uRow.value=h?-1:Irises.row(S.irisPhoto); u.uScl.value.set(S.sclera); u.uIris.value=S.irisSize; u.uPupil.value=S.pupil; u.uShape.value=S.pupilShape; u.uVein.value=S.eyeVein; u.uGlow.value=S.eyeGlow; u.uLimb.value=S.limbal; u.uFib.value=S.fibre; u.uSeed.value=i*7.3; u.uGaze.value.set(S.gazeX+(i?.015:-.015),S.gazeY,1).normalize(); });
    const hc=(g,root,tip,o={})=>{ if(!g) return; const u=g.mats[0].userData.u; u.uRoot.value.set(root); u.uTip.value.set(tip); u.uStreak.value.set(S.hairStreak); u.uStreakA.value=o.streak||0; u.uGrey.value=o.grey??S.grey; u.uBlend.value=S.hairBlend; u.uShine.value=o.shine??S.hairShine; };
    const L=this.slots; hc(L.hair,S.hairRoot,S.hairTip,{streak:S.streakA}); const bc=S.browTint?S.browC:S.hairRoot; hc(L.brow,bc,bc,{shine:.3,grey:S.grey*.8}); hc(L.lash,S.lashC,S.lashC,{grey:0,shine:.4}); const fc=S.beardTint?S.beardC:S.hairRoot; hc(L.beard,fc,fc,{shine:.35}); hc(L.stache,fc,fc,{shine:.35});
    if(L.sash&&this.bandCol!==S.bandC) Art.paisley(this.bandCol=S.bandC);
    if(L.teeth){ const o=S['x-mouth-open']+S['x-mouth-part-later']+S['x-mouth-corner-puller']+S['x-mouth-depression']+S['mouth-lowerlip-middle']+S['chin-jaw-drop']+(S.expr?S.exprAmt:0); L.teeth.group[0].visible=o>.04; }
    if(L.teeth) L.teeth.mats[0].color.setRGB(lerp(.75,1,S.teethTone),lerp(.62,.97,S.teethTone),lerp(.38,.92,S.teethTone));
    if(L.nails){ const n=L.nails.mats[0]; n.color.set(S.nailC); n.roughness=lerp(.7,.2,S.nailShine); n.clearcoat=S.nailShine; }
    if(L.horns){ const u=L.horns.mats[0].userData.u; u.uTint.value.set(S.hornC); u.uAmt.value=.85; u.uWeave.value=0; u.uRadd.value=-.35; }
    for(const [c,n] of [['outfit','outfit'],['top','top'],['bottom','bottom'],['shoes','shoes'],['hat','hat'],['glasses','glasses'],['utop',L.utop&&L.utop.e.sw?'swim':'bra'],['ubot',L.ubot&&(L.ubot.e.sw||S.swim)?'swim':'brief'],['pack','pack'],['mask','mask'],['aear','aear'],['wings','wings'],['tail','tail']]){ const g=L[c]; if(!g) continue; const u=g.mats[0].userData.u; u.uTint.value.set(S[n+'Tint']); u.uAmt.value=S[n+'Amt']; if(c==='shoes'&&g.e.g&&S.shoesAmt<.05){ u.uTint.value.set('#4a3226'); u.uAmt.value=.95; } if(g.e.g&&/^u/.test(c)&&S[n+'Amt']<.05){ u.uTint.value.set('#262325'); u.uAmt.value=1; } if((n+'Ps') in S&&!((n+'Pat') in S)){ u.uC2.value.set(S[n+'C2']); u.uPs.value=S[n+'Ps']; } else if((n+'Pat') in S){ const p=S[n+'Pat']; u.uPat.value=p||u.uOwn.value; u.uC2.value.set(p?S[n+'C2']:g.e.c2||'#000000'); u.uPs.value=p?S[n+'Ps']:1; } u.uRadd.value=S[n+'Rough']; u.uWeave.value=(g.e.metal||g.e.mr||g.e.glass||g.e.prop&&g.e.gloss||g.e.vc)?0:g.e.prop?.2:c==='shoes'?.12:.4; if(g.e.glass) u.uLens.value=S.lens; }
    Stage.touch(false);
  },
  async stage(envToo){
    const st=Stage,r=st.r; r.toneMappingExposure=S.expo; st.L.rot=S.lightRot; st.L.elev=S.lightElev; st.key.intensity=20*S.keyI; st.key.color.set(S.keyC); st.rim.intensity=44*S.rimI; st.rim.color.set(S.rimC); st.rim2.intensity=.55*S.rimI; st.rim2.color.set(S.rimC); st.soft=S.softness; st.bloom.strength=S.bloom; st.bloom.enabled=S.bloom>.005; st.gtao.blendIntensity=S.ao; st.gtao.enabled=S.ao>.01;
    const o=st.outU; o.vig.value=S.vig; o.grain.value=S.grain; o.sharp.value=S.sharp; o.sat.value=S.sat;
    const paper=S.backdrop===0; st.cyc.visible=paper; st.disc.visible=!paper; st.cyc.material.color.set(S.bg); Floor.U.uFl.value=S.floor||0; st.scene.fog.color.set(S.bg); st.wide(Cam.d); 
    const names=META.env.opts; if(envToo||!st.envRT) await st.setEnv(names[S.env],S.lightRot,S.softBox,S.envI); st.scene.environmentIntensity=S.envI; st.scene.background=paper?new THREE.Color(S.bg):st.bgTex; st.scene.backgroundBlurriness=S.bgBlur; st.scene.backgroundIntensity=.9; st.scene.backgroundRotation.y=-S.lightRot;
    if(st.cam.fov!==S.fov){ st.cam.fov=S.fov; Cam.refit(); } st.touch();
  }
};

/* ---------- camera ---------- */
const Cam={
  th:.42,ph:.02,d:5,x:0,y:1,z:0, t:{th:.42,ph:.02,d:5,x:0,y:1,z:0}, span:1.9, view:'full',
  lm(){ const H=Human,b=H.bi,P=H.BM, at=(n,tail)=>{ const j=(tail?H.JT:H.J)[b[n]],M=P[b[n]]; return [0,1,2].map(r=>(M[r*4]*j[0]+M[r*4+1]*j[1]+M[r*4+2]*j[2]+M[r*4+3])*Char.k+(r===1?Char.off:0)); }; const e=Char.eyeC?.[0], hm=P[b.head]; const ex=Poses.now?(Char.eyeC[0][0]+Char.eyeC[1][0])/2:0, eye=e?[0,1,2].map(r=>(hm[r*4]*ex+hm[r*4+1]*e[1]+hm[r*4+2]*e[2]+hm[r*4+3])*Char.k+(r===1?Char.off:0)):[0,1.6,0]; return {at,eye}; },
  target(v){ // where a view looks, and how much height it shows
    const {at,eye}=this.lm(), h=Char.H||1.7;
    if(Poses.now){ const c=Char.mid; if(v==='full'||v==='back') return [c[0],h*.5,c[1],Math.max(h*1.1,.9)]; const p=v==='torso'?[at('spine02'),.86]:v==='hips'?[at('pelvis.L'),.72]:v==='legs'?[at('lowerleg01.L'),1.05]:v==='feet'?[at('foot.L'),.5]:v==='hand'?[at('finger3-1.L'),.3]:v==='arm'?[at('lowerarm01.L'),.62]:v==='bust'?[[eye[0],eye[1]-.06,eye[2]],.56]:v==='eyes'?[eye,.135]:v==='mouth'?[eye,.2]:[eye,.31]; return [...p[0],p[1]]; }
    if(v==='full'||v==='back') return [0,h*.5,0,h*1.1]; if(v==='torso') return [0,at('spine02')[1]-.02,0,.86]; if(v==='hips') return [0,at('pelvis.L')[1]-.05,0,.72]; if(v==='legs') return [0,h*.26,0,h*.62]; if(v==='feet') return [0,.09,.02,.42];
    if(v==='hand'){ const w=at('finger3-1.L'); return [w[0],w[1],w[2],.30]; } if(v==='arm'){ const w=at('lowerarm01.L'); return [w[0]*.92,w[1]-.06,w[2],.62]; }
    if(v==='bust') return [0,eye[1]-.1,eye[2]-.07,.56]; if(v==='eyes') return [0,eye[1]-.002,eye[2],.135]; if(v==='mouth') return [0,eye[1]-.062,eye[2],.15]; return [0,eye[1]-.024,eye[2]-.03,.31]; },
  go(v,snap){ if(World.on) return; Move.home(); if(v==='back'){ this.t.th=2.55; v='full'; } const T=this.last=this.target(v); this.view=v; Object.assign(this.t,{x:T[0],y:T[1],z:T[2]}); this.span=T[3]; if(v==='side') this.t.th=1.25; else if(v==='hand') this.t.th=1.1; else if(['eyes','mouth'].includes(v)&&Math.abs(this.t.th)>.5) this.t.th=.25; if(Poses.now&&['bust','face','eyes','mouth'].includes(v)){ const M=Human.BM[Human.bi.head]; if(Math.hypot(M[2],M[10])>.35) this.t.th=Math.atan2(M[2],M[10])+.25; } this.refit(); if(snap) Object.assign(this,this.t); this.move(); },
  follow(){ if(World.on||!this.last) return; const T=this.target(this.view), d=[0,1,2].map(i=>T[i]-this.last[i]), k=T[3]/this.last[3]; if(Math.hypot(...d)<.004&&Math.abs(k-1)<.01) return; this.last=T; this.t.x+=d[0];this.t.y+=d[1];this.t.z+=d[2]; this.t.d*=k; this.span=T[3]; this.move(); },
  refit(){ if(World.on){ Stage.cam.fov=World.FOV(); Stage.cam.updateProjectionMatrix(); return; } const fr=UI.free(), k=2*Math.tan(S.fov*Math.PI/360); this.t.d=Math.max(this.span*UI.H/fr.h, Math.max(this.span*(this.view==='full'?.52:this.span>.5?.8:.92),this.view==='full'?(Char.wide||0)*1.12:0)*UI.H/fr.w)/k; },
  move(){ this.active=true; Stage.dirty=true; },
  step(dt){ if(!this.active) return false; const k=1-Math.exp(-dt*11); let e=0; for(const q of ['th','ph','d','x','y','z']){ const v=this.t[q]-this[q]; e+=Math.abs(v)/(q==='d'?this.d:1); this[q]+=v*k; } if(e<.0004){ Object.assign(this,this.t); this.active=false; } this.apply(); Stage.touch(false); return true; },
  apply(){ if(World.on) return World.sight(); const c=Stage.cam, q=Math.cos(this.ph); c.position.set(this.x+Math.sin(this.th)*q*this.d,Math.max(.03,this.y+Math.sin(this.ph)*this.d),this.z+Math.cos(this.th)*q*this.d); c.lookAt(this.x,this.y,this.z); c.near=Math.max(.02,this.d*.08); const w=Stage.wide(this.d); c.far=this.d+14*w; c.updateMatrixWorld(); }
};

/* ============================================================
   IDLE: breathing, blinking, looking around, small sway.
   A compact bone palette (down to each finger) deforms every mesh in the vertex shader, so the
   heavy body sculpting on the CPU only runs when a slider changes.
   ============================================================ */
const Idle={
  t:0, U:null, look:{x:0,y:0,vx:0,vy:0,tx:0,ty:0,next:2.5}, eye:{x:0,y:0,tx:0,ty:0,next:1}, blink:{v:0,t:-1,next:1.8,again:false}, hold:0, act:0,
  /* palette: 0 chest, 1 neck, 2 head, then per side: upper arm, forearm, lower forearm, hand, five finger bases, five finger ends */
  N:40, off:{L:3,R:17}, hand:{L:{},R:{}}, touch:{g:0,phase:'wait',t:0,next:9,side:'R',spot:'chin',out:.62,bow:1},
  init(){
    this.M=Array.from({length:this.N},()=>new THREE.Matrix4());
    this.rows=new Float32Array(this.N*12); this.U={...Glide.pre(),uIB:{value:this.rows},uBr:{value:new THREE.Vector4(0,5,1,0)},uBlink:{value:0},uPosed:{value:0},uHR:{value:new THREE.Matrix3()}};
    const H=Human,NV=H.NV,NT=this.NT=Math.ceil(this.N/3),W=this.W=Array.from({length:NT},()=>new Float32Array(NV*3));
    const mix=H.bones.map(b=>{ const n=b[0],s=n.endsWith('.L')?'L':'R',o=this.off[s]; let m; if(/^(spine01|spine02|clavicle|shoulder)/.test(n)) return [[0,1]]; if(/^spine03/.test(n)) return [[0,.55],[31,.45]]; if(/^spine04/.test(n)) return [[0,.18],[31,.82]]; if(/^neck01/.test(n)) return [[0,.5],[1,.5]]; if(/^neck/.test(n)) return [[1,1]]; if(/^(head|jaw)/.test(n)) return [[2,1]]; if(/^upperarm/.test(n)) return [[o,1]]; if(/^lowerarm01/.test(n)) return [[o+1,1]]; if(/^lowerarm02/.test(n)) return [[o+2,1]]; if(m=/^finger(\d)-(\d)/.exec(n)){ const f=+m[1]-1,j=+m[2]; return f===0?[[j===1?o+3:j===2?o+4:o+9,1]]:[[j===1?o+4+f:o+9+f,1]]; } if(/^wrist/.test(n)) return [[o+3,1]]; if(/^upperleg/.test(n)) return [[Move.TH[s],1]]; if(/^lowerleg/.test(n)) return [[Move.SH[s],1]]; if(/^foot/.test(n)) return [[Move.FT[s],1]]; return [[31,1]]; });
    for(let v=0;v<NV;v++) for(let j=0;j<4;j++){ const w=H.sw[j*NV+v]/255; if(w) for(const [k,f] of mix[H.si[j*NV+v]]) W[k/3|0][v*3+k%3]+=w*f; }
    // the front of each foot bends at the ball
    for(const s of ['L','R']){ const b=H.bones[H.bi['foot.'+s]][3]; let bz=0; for(const v of b) bz+=H.V0[v*3+2]/b.length; const f=Move.FT[s],t=Move.TO[s]; for(let v=0;v<NV;v++){ const w=W[f/3|0][v*3+f%3], k=THREE.MathUtils.smoothstep(H.V0[v*3+2],bz-.14,bz+.2); W[t/3|0][v*3+t%3]+=w*k; W[f/3|0][v*3+f%3]=w*(1-k); } }
    Move.init();
    // soften the elbow so a deep bend stays round
    const Q=H.body[0],adj=Array.from({length:13380},()=>new Set()); for(let f=0;f<Q.length;f+=4) for(let i=0;i<4;i++){ const a=Q[f+i],b=Q[f+(i+1)%4]; if(a!==b){ adj[a].add(b); adj[b].add(a); } }
    for(const o of [3,17]) for(let it=0;it<5;it++) for(const k of [o,o+1]){ const A=W[k/3|0],c=k%3,n=A.slice(); for(let v=0;v<13380;v++) if(W[o/3|0][v*3+o%3]+W[(o+1)/3|0][v*3+(o+1)%3]>.93){ let t=0; for(const w of adj[v]) t+=A[w*3+c]; n[v*3+c]=A[v*3+c]*.4+t/adj[v].size*.6; } W[k/3|0]=n; }
    const R=H.R, B=H.R=new Float32Array(NV*3); H.apply('x-eye-left-closure',1); H.apply('x-eye-left-closure',1,true); H.R=R; this.B=B;
  },
  /* give a mesh its bone weights and eyelid travel; g is a garment, or null for the body */
  attach(sm,g){
    const n=sm.nv, src=[...this.W,this.B,...Move.J], out=src.map((A,ai)=>{ if(!g) return A.slice(0,n*3); const o=new Float32Array(n*3); for(let i=0;i<n;i++){ let s=0; const k=[0,1,2].map(j=>{ const w=ai===this.NT?g.w[i*3+j]:clamp(g.w[i*3+j],0,1); s+=w; return w; }); for(let j=0;j<3;j++){ const r=g.ref[i*3+j]*3,w=k[j]/(s||1); for(let c=0;c<3;c++) o[i*3+c]+=A[r+c]*w; } } return o; });
    if(g&&(g.e.prop||g.e.shell)) for(const k of [this.NT,this.NT+1,this.NT+2]) out[k].fill(0);
    if(g&&g.e.c==='hair') g.neutral(()=>{ const y0=Human.V0[Human.bones[Human.bi.neck01][2][0]*3+1]; for(let i=0;i<n;i++){ const y=g.V[i*3+1], k=1-THREE.MathUtils.smoothstep(y,y0-1.3,y0+.75), h=out[0][i*3+2], q=out[0][i*3+1]; out[0][i*3]+=(h+q)*k; out[0][i*3+2]=h*(1-k); out[0][i*3+1]=q*(1-k); } }); // long hair rests on the back while the head turns
    const dg=Move.dangle(g,n,out.slice(0,this.NT)); if(g&&/^(hair|brow|lash|beard|stache|hat|glasses|horns|aear|mask|teeth|shoes|nails)$/.test(g.e.c)) out[this.NT+1].fill(0),out[this.NT+2].fill(0); out.push(dg);
    const nr=sm.rp.length, NT=this.NT, L=out.map((A,i)=>{ if(!A.some(x=>x)) return null; const P=new Float32Array(sm.np*3); sm.eval(A,P); return P; }), bi=new Uint8Array(nr*4), bw=new Uint8Array(nr*4), bl=new Float32Array(nr*3), aj=new Uint8Array(nr*4), as=new Uint8Array(nr*4), q=x=>clamp(Math.round(x*255),0,255), ks=[]; for(let k=0;k<this.N;k++) if(L[k/3|0]) ks.push(k);
    const wt=new Float32Array(4),ix=new Uint8Array(4); for(let i=0;i<nr;i++){ const p=sm.rp[i]*3; wt.fill(0); ix.fill(0); for(const k of ks){ const w=L[k/3|0][p+k%3]; if(w<.004) continue; let j=3; if(w<=wt[3]) continue; while(j>0&&wt[j-1]<w){ wt[j]=wt[j-1]; ix[j]=ix[j-1]; j--; } wt[j]=w; ix[j]=k; } { const t=wt[0]+wt[1]+wt[2]+wt[3]||1; let rest=255; for(let j=3;j>=0;j--){ bi[i*4+j]=ix[j]; const w=j?q(wt[j]/t):rest; bw[i*4+j]=clamp(w,0,255); rest-=w; } } if(L[NT+1]){ aj[i*4]=q(L[NT+1][p]);aj[i*4+1]=q(L[NT+1][p+1]);aj[i*4+2]=q(L[NT+1][p+2]); } if(L[NT+2]) aj[i*4+3]=q(L[NT+2][p]); if(L[NT+3]) for(let j=0;j<3;j++) as[i*4+j]=q(L[NT+3][p+j]); if(L[NT]){ bl[i*3]=L[NT][p];bl[i*3+1]=L[NT][p+1];bl[i*3+2]=L[NT][p+2]; } }
    sm.geo.setAttribute('aBI',new THREE.BufferAttribute(bi,4,false)); sm.geo.setAttribute('aBW',new THREE.BufferAttribute(bw,4,true)); sm.geo.setAttribute('aBl',new THREE.BufferAttribute(bl,3)); sm.geo.setAttribute('aJ',new THREE.BufferAttribute(aj,4,true)); sm.geo.setAttribute('aS',new THREE.BufferAttribute(as,4,true));
  },
  still(geo){ const n=geo.attributes.position.count; geo.setAttribute('aBI',new THREE.BufferAttribute(new Uint8Array(n*4),4,false)); geo.setAttribute('aBW',new THREE.BufferAttribute(new Uint8Array(n*4),4,true)); geo.setAttribute('aBl',new THREE.BufferAttribute(new Float32Array(n*3),3)); for(const k of ['aJ','aS']) geo.setAttribute(k,new THREE.BufferAttribute(new Uint8Array(n*4),4,true)); },
  patch(m){
    const inner=m.onBeforeCompile, id=inner.toString(), U=this.U;
    m.onBeforeCompile=(s,r)=>{ inner.call(m,s,r); Object.assign(s.uniforms,U);
      s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
        attribute vec4 aBI,aBW,aJ,aS; attribute vec3 aBl; uniform vec4 uIB[120]; uniform vec4 uBr,uAx; uniform float uBlink,uPosed; uniform mat3 uHR; uniform vec3 uJ[4],uHr[4],uSk[4],uCl; uniform vec3 uKn,uHango; uniform vec4 uHang; uniform vec4 uLg[6]; attribute vec4 aFP; attribute vec3 aFN; uniform highp sampler2D uTP; uniform float uTs;
        mat4 bm(int i){ vec4 a=uIB[i*3],b=uIB[i*3+1],c=uIB[i*3+2]; return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.); }
        mat4 idleM(){ return mat4(1.)*(1.-dot(aBW,vec4(1.)))+bm(int(aBI.x))*aBW.x+bm(int(aBI.y))*aBW.y+bm(int(aBI.z))*aBW.z+bm(int(aBI.w))*aBW.w; }
        // the shape a movement started from, carried by the same skeleton
        mat4 tm(int i){ vec4 a=texelFetch(uTP,ivec2(i*3,0),0),b=texelFetch(uTP,ivec2(i*3+1,0),0),c=texelFetch(uTP,ivec2(i*3+2,0),0); return mat4(a.x,b.x,c.x,0.,a.y,b.y,c.y,0.,a.z,b.z,c.z,0.,a.w,b.w,c.w,1.); }
        mat4 fromM(){ return mat4(1.)*(1.-dot(aBW,vec4(1.)))+tm(int(aBI.x))*aBW.x+tm(int(aBI.y))*aBW.y+tm(int(aBI.z))*aBW.z+tm(int(aBI.w))*aBW.w; }
        vec3 legged(vec3 p,vec3 q,mat4 a,mat4 b,mat4 c,mat4 d,float n){ float l=mod(n,16.)/15.,k=mod(floor(n/16.),16.)/15.,h=floor(n/256.)/15.; vec4 v=vec4(p,1.); return mix(q,mix(mix((b*v).xyz,(d*v).xyz,k),mix((a*v).xyz,(c*v).xyz,k),l),h); }
        vec3 lag(vec3 o[4],float d){ float x=d*3.; return x<1.?mix(vec3(0.),o[1],x):x<2.?mix(o[1],o[2],x-1.):mix(o[2],o[3],x-2.); }
        // drop the part of a push that would drive hair or cloth into the body
        vec3 keepOut(vec3 o,vec2 d,float k){ float l=length(d); if(l<1e-3) return o; d/=l; o.xz-=d*min(dot(o.xz,d),0.)*k; return o; }
        // skirts drift with the thighs, then slide outward until they clear both legs
        float legOut(vec3 p,vec2 c,vec4 h,vec4 k,vec4 a){ vec4 A=h,B=k; if(p.y<k.y){ A=k; B=a; } float u=clamp((A.y-p.y)/max(A.y-B.y,.05),0.,1.); vec4 q=mix(A,B,u); vec2 e=q.xz-p.xz; float al=dot(e,c), lt=abs(e.x*c.y-e.y*c.x), r=q.w; return max(0.,al+sqrt(max(r*r-lt*lt,0.)))*smoothstep(2.6,.85,lt/r); }
        vec3 skirt(vec3 p,vec3 q,float d){ vec2 c=normalize(vec2(p.x,p.z-uAx.w)+1e-4); float s=smoothstep(uKn.x+.7,uKn.x-.7,p.y); vec3 l=mix((bm(32)*vec4(p,1.)).xyz,(bm(34)*vec4(p,1.)).xyz,s)-q, r=mix((bm(33)*vec4(p,1.)).xyz,(bm(35)*vec4(p,1.)).xyz,s)-q; float sl=smoothstep(-1.1,.7,p.x), sr=smoothstep(1.1,-.7,p.x); vec3 m=(l*sl+r*sr)/(sl+sr+1e-3)*.42; m.y=clamp(m.y,-.1,1.)*.6; float k=smoothstep(0.,.16,d);
          vec3 o=q+m*k+keepOut(lag(uSk,d),c,.9); c=normalize(vec2(c.x*mix(1.,.22,smoothstep(.15,.75,abs(c.y))),c.y)); float tl=legOut(o,c,uLg[0],uLg[1],uLg[2]), tr=legOut(o,c,uLg[3],uLg[4],uLg[5]); o.xz+=c*max(tl,tr)*smoothstep(.06,.42,d); return o; }
        vec3 slim(vec3 p,vec3 q){ float w=dot(aBW,vec4(greaterThan(aBI,vec4(31.5)))*vec4(lessThan(aBI,vec4(35.5))))*max(smoothstep(uKn.y+.05,uKn.y+.75,p.y),smoothstep(uKn.y+.1,uKn.y+.7,q.y))*uKn.z; if(w<=0.) return q; vec4 A=p.x>0.?uLg[0]:uLg[3], K=p.x>0.?uLg[1]:uLg[4], F=p.x>0.?uLg[2]:uLg[5]; if(p.y<uKn.x){ A=K; K=F; } vec3 ax=K.xyz-A.xyz; vec3 on=A.xyz+ax*clamp(dot(q-A.xyz,ax)/dot(ax,ax),0.,1.); return mix(q,on,w*.72); }`)
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nobjectNormal=normalize(mat3(idleM())*objectNormal); if(uTs<1.&&aFP.w>1.5) objectNormal=normalize(mix(mat3(fromM())*aFN,objectNormal,uTs)+1e-5);')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed+=uHR*aBl*uBlink+uJ[0]*aJ.x+uJ[1]*aJ.y+uJ[2]*aJ.z+uJ[3]*aJ.w; { float g=(transformed.y-uBr.y)/uBr.z; g=exp(-g*g)*dot(aBW,vec4(lessThan(aBI,vec4(.5))))*uBr.x; float f=transformed.z-uBr.w; transformed.z+=g*(.6+.5*clamp(f,-1.,1.))*step(-9.,f); transformed.x+=g*.32*clamp(transformed.x*.8,-1.,1.); }
        vec3 rp=transformed; transformed=(idleM()*vec4(transformed,1.)).xyz;
        if(aS.z>.004&&uHang.w>1.5){ /* in the air a skirt wraps both legs and goes where they go */ vec4 r4=vec4(rp,1.); float l=smoothstep(-1.,1.,rp.x), kn=smoothstep(uKn.x+.9,uKn.x-.9,rp.y); vec3 lg=mix(mix((bm(33)*r4).xyz,(bm(32)*r4).xyz,l),mix((bm(35)*r4).xyz,(bm(34)*r4).xyz,l),kn); transformed=mix(transformed,lg,smoothstep(.02,.30,aS.z))+uHang.xyz*aS.z*.35; } else if(aS.z>.004&&uHang.w>.5){ float hv=clamp((aS.z-.1)/.55,0.,1.); transformed+=uHang.xyz*hv+uHango*sin(hv*1.57); } else if(aS.z>.004) transformed=uPosed>0.?transformed:skirt(rp,transformed,aS.z); else if(aS.x<.004) transformed=slim(rp,transformed);
        if(aS.x>.004&&uHang.w>.5) transformed+=lag(uHr,aS.x); else if(aS.x>.004) transformed+=keepOut(lag(uHr,aS.x),rp.xz-uAx.xy,.85);
        if(aS.y>.004){ vec3 o=uCl*aS.y, nn=normalize(mat3(idleM())*normal); transformed+=o-nn*min(dot(o,nn),0.); }
        if(uTs<1.&&aFP.w>1.5){ vec3 fr=(fromM()*vec4(aFP.xyz,1.)).xyz; float n=aFP.w-3.; if(n>=0.){ fr=legged(aFP.xyz,fr,tm(32),tm(33),tm(34),tm(35),n); transformed=mix(legged(rp,transformed,bm(32),bm(33),bm(34),bm(35),n),transformed,uTs*uTs); } transformed=mix(fr,transformed,uTs); }`); };
    m.customProgramCacheKey=()=>id+'|idle'+(m.userData.key||''); m.needsUpdate=true; return m;
  },
  depth(map,sway){ const m=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,side:THREE.DoubleSide}); if(map){ m.map=map; m.alphaTest=.45; } return this.patch(sway?Prop.swayMat(m,sway):m); },
  /* pivots follow the sculpted, posed skeleton */
  rig(){ const H=Human,at=n=>{ const i=H.bi[n],M=H.BM[i],j=H.J[i]; return [0,1,2].map(r=>M[r*4]*j[0]+M[r*4+1]*j[1]+M[r*4+2]*j[2]+M[r*4+3]); };
    this.P={chest:at('spine03'),neck:at('neck01'),head:at('head'),sp:at('spine02'),sh:at('spine01')};
    const J=H.J,bi=H.bi,V=THREE.Vector3, v3=a=>new V(a[0],a[1],a[2]), nrm=(a,b)=>v3(a).sub(v3(b)).normalize(), turn=(v,n)=>{ const M=H.BM[bi[n]]; return new V(M[0]*v.x+M[1]*v.y+M[2]*v.z,M[4]*v.x+M[5]*v.y+M[6]*v.z,M[8]*v.x+M[9]*v.y+M[10]*v.z).normalize(); };
    const tail=n=>{ const i=bi[n],M=H.BM[i],j=H.JT[i]; return new V(...[0,1,2].map(r=>M[r*4]*j[0]+M[r*4+1]*j[1]+M[r*4+2]*j[2]+M[r*4+3])); };
    for(const [s,k] of [['L',1],['R',-1]]){ const h=this.hand[s], j=n=>J[bi[n+'.'+s]]; h.k=k; h.S=v3(at('upperarm01.'+s)); h.E=v3(at('lowerarm01.'+s)); h.F=v3(at('lowerarm02.'+s)); h.W=v3(at('wrist.'+s));
      const fd=nrm(j('finger3-2'),j('finger3-1')), ac=nrm(j('finger5-1'),j('finger2-1')); const pn=fd.clone().cross(ac).normalize(); if(-k*pn.x-pn.y<0) pn.negate(); h.ax=turn(fd.clone().cross(pn).normalize(),'wrist.'+s); h.pn=turn(pn,'wrist.'+s);
      const td=nrm(j('finger1-3'),j('finger1-2')); h.tx=turn(td.cross(nrm(j('finger4-1'),j('finger1-2'))).normalize(),'wrist.'+s);
      h.a=[1,2,3,4,5].map(f=>v3(at(`finger${f}-${f===1?2:1}.${s}`))); h.b=[1,2,3,4,5].map(f=>v3(at(`finger${f}-${f===1?3:2}.${s}`))); h.tip=tail('finger2-3.'+s).add(tail('finger3-3.'+s)).multiplyScalar(.5);
      h.fd=h.tip.clone().sub(h.W).normalize(); h.pn.addScaledVector(h.fd,-h.pn.dot(h.fd)).normalize(); }
    Move.rig(at,tail);
    // places a hand may visit, taken from this character's own sculpted face
    if(!this.spots){ const V0=H.V0, ey=Char.eyeC[0], jt=H.JT0||null, find=(x,y)=>{ let b=-1,bd=1e9; for(let v=0;v<13380;v++){ const d=(V0[v*3]-x)**2+(V0[v*3+1]-y)**2, z=V0[v*3+2]; if(d<.012&&-z+d*9<bd){ bd=-z+d*9; b=v; } } return b; }; let y0=0; const side=k=>{ let b=0,bd=1e9; for(let v=0;v<13380;v++){ if(H.si[v]!==H.bi.head) continue; const d=(V0[v*3+1]-y0-.42)**2+(V0[v*3+2]-(this.ez-.95))**2; if(V0[v*3]*k>.3&&d<bd){ bd=d; b=v; } } return b; }; this.ez=0; for(const q of Pack.H.base.eyel) this.ez+=V0[q*3+2]/Pack.H.base.eyel.length; for(const q of Pack.H.base.eyel) y0+=V0[q*3+1]; y0/=Pack.H.base.eyel.length; this.spots={chin:{L:find(.12,y0-1.05),R:find(-.12,y0-1.05)},cheek:{L:find(.52,y0-.5),R:find(-.52,y0-.5)},temple:{L:side(1),R:side(-1)}}; }
    this.face={}; for(const n in this.spots) this.face[n]=Object.fromEntries(['L','R'].map(s=>{ const v=this.spots[n][s]*3; return [s,new V(H.P[v],H.P[v+1],H.P[v+2])]; }));
    let cz=-9; for(let v=0;v<13380;v++){ const y=H.P[v*3+1]; if(y<this.P.sh[1]&&y>this.P.sp[1]-1.2&&Math.abs(H.P[v*3])<1.3&&H.P[v*3+2]>cz) cz=H.P[v*3+2]; } this.chestZ=cz;
    const m=H.BM[H.bi.head]; this.U.uHR.value.set(m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]); this.U.uBr.value.y=lerp(this.P.sp[1],this.P.sh[1],.45); this.U.uBr.value.z=1.15; this.U.uBr.value.w=this.P.sp[2];
    this.base=Char.eyes.map(e=>e.matrix.clone()); },
  bone(k,parent,p,rx,ry,rz,ty=0){ const M=this.M[k], T=this._t=this._t||new THREE.Matrix4(), R=this._r=this._r||new THREE.Matrix4(), E=this._e=this._e||new THREE.Euler(); R.makeRotationFromEuler(E.set(rx,ry,rz,'YXZ')); M.makeTranslation(p[0],p[1]+ty,p[2]).multiply(R).multiply(T.makeTranslation(-p[0],-p[1],-p[2])); if(parent!=null) M.premultiply(this.M[parent]); },
  /* matrix that turns by q and carries point a to point b */
  place(k,q,a,b){ const M=this.M[k].makeRotationFromQuaternion(q), v=a.clone().applyQuaternion(q); M.setPosition(b.x-v.x,b.y-v.y,b.z-v.z); return M; },
  /* two-bone reach: idle drift when w=0, fingertips on the face when w=1 */
  arm(s,A,w){
    const h=this.hand[s],o=this.off[s],V=THREE.Vector3,Q=THREE.Quaternion,t=this.t,ph=s==='L'?0:2.1,k=h.k,br=this.br, C=this.M[0];
    const S1=h.S.clone().applyMatrix4(C), n1=Math.sin(t*.53+ph),n2=Math.sin(t*.37+ph*1.7),n3=Math.sin(t*.81+ph*.6);
    const drift=new V((k*.05*(1-n1)+k*.05*br)*A,.01*n2*A,(.09*n2+.05*n3+(s==='R'?.12:.02))*A); let T=h.W.clone().applyMatrix4(C).add(drift);
    const la=h.E.distanceTo(h.S), lb=h.W.distanceTo(h.E), qh0=new Q().setFromAxisAngle(h.ax,(.05*n3+.03*n1+this.flex[s])*A).multiply(new Q().setFromAxisAngle(h.fd,(.05*n2)*A)); let qh=qh0;
    const e0=h.E.clone().sub(h.S), d0=h.W.clone().sub(h.S).normalize(), pole=e0.clone().addScaledVector(d0,-e0.dot(d0)); if(pole.length()<.05) pole.set(0,0,-1); pole.normalize();
    if(w>0){ const G=this.touch, hm=this.M[2], tip=this.face[G.spot][s].clone(), out={chin:[k*.15,-.45,1],cheek:[k*.75,-.1,.8],temple:[k*1,.12,.12]}[G.spot], N=new V(...out).normalize();
      // the fingertips rub or stroke a little while they rest there
      const r=G.t*(G.spot==='temple'?2.2:3.1); tip.addScaledVector(N,.13+.02*Math.sin(r)).add(new V(k*.07*Math.sin(r),.09*Math.cos(r*.8)-(G.spot==='temple'?.12*G.t:0),0)); tip.applyMatrix4(hm);
      const fd=new V(...{chin:[-k*.5,.82,-.28],cheek:[-k*.5,.86,-.1],temple:[-k*.22,.72,-.66]}[G.spot]).normalize(), pn=N.clone().negate(); pn.addScaledVector(fd,-pn.dot(fd)).normalize();
      const f0=new THREE.Matrix4().makeBasis(h.fd,h.pn,h.fd.clone().cross(h.pn)), f1=new THREE.Matrix4().makeBasis(fd,pn,fd.clone().cross(pn)), q1=new Q().setFromRotationMatrix(f1.multiply(f0.transpose()));
      const T1=tip.clone().sub(h.tip.clone().sub(h.W).applyQuaternion(q1)); const e=w*w*w*(w*(w*6-15)+10), ho=THREE.MathUtils.smoothstep(w,.15,.95);
      T.lerp(T1,e); const bow=Math.sin(Math.PI*Math.min(1,w)); T.z+=bow*Math.max(1.1,this.chestZ-S1.z+.55)*.9*G.bow; T.x+=k*bow*.55; qh=qh0.clone().slerp(q1,ho); pole.lerp(new V(k*G.out,-.7,G.out>1?.1:-.35).normalize(),THREE.MathUtils.smoothstep(w,.05,.8)).normalize(); }
    if(Move.m>0){ if(qh===qh0) qh=qh0.clone(); Move.arm(h,s,T,pole,qh,S1,this.qb); }
    const D=T.clone().sub(S1); let d=D.length(); const mx=(la+lb)*.9995; if(d>mx){ T.copy(S1).addScaledVector(D,mx/d); d=mx; } D.normalize(); const x=clamp((la*la-lb*lb+d*d)/(2*d),-la,la), y=Math.sqrt(Math.max(0,la*la-x*x)); pole.addScaledVector(D,-pole.dot(D)).normalize(); const E1=S1.clone().addScaledVector(D,x).addScaledVector(pole,y);
    const from=(a,b)=>new Q().setFromUnitVectors(a.clone().normalize(),b.clone().normalize()); const qu=from(e0,E1.clone().sub(S1)), fa=h.W.clone().sub(h.E), qf=from(fa.clone().applyQuaternion(qu),T.clone().sub(E1)).multiply(qu);
    // the forearm shares the hand's twist along its length, as the two forearm bones do
    const ax=T.clone().sub(E1).normalize(), rel=qh.clone().multiply(qf.clone().invert()), p=rel.x*ax.x+rel.y*ax.y+rel.z*ax.z; let tw=2*Math.atan2(p,rel.w); if(tw>Math.PI) tw-=2*Math.PI; if(tw<-Math.PI) tw+=2*Math.PI; const q1=new Q().setFromAxisAngle(ax,tw*.28).multiply(qf), q2=new Q().setFromAxisAngle(ax,tw*.7).multiply(qf);
    this.place(o,qu,h.S,S1); const m1=this.place(o+1,q1,h.E,E1); this.place(o+2,q2,h.W,T); const mh=this.place(o+3,qh,h.W,T);
    const c=this.curl[s], pose=w>0?[.12,-.05,.02,.32,.5]:[0,0,0,0,0], ww=THREE.MathUtils.smoothstep(w,.2,.9);
    for(let f=0;f<5;f++){ const axs=f?h.ax:h.tx, a=(c[f].v+(.022*Math.sin(t*(.6+f*.13)+f*1.9+ph)+.014*Math.sin(t*1.37+f+ph)))*A+pose[f]*ww+Move.m*(f?lerp(.1,1.12,Move.r):lerp(.05,.5,Move.r)), qa=new Q().setFromAxisAngle(axs,a), qb=new Q().setFromAxisAngle(axs,a*.8); const A0=this.place(o+4+f,qa,h.a[f],h.a[f]).premultiply(mh); this.place(o+9+f,qb,h.b[f],h.b[f]).premultiply(A0); }
    return {S:S1,E:E1,W:T,tip:h.tip.clone().sub(h.W).applyQuaternion(qh).add(T)};
  },
  /* find an elbow height and swing that keep the arm outside the chest, belly and clothes; false when there is none */
  plan(side,spot){
    const P=Human.P,part=Char.part,B=.24,Z=new Map(),key=(x,y)=>(Math.floor(x/B)+200)*400+Math.floor(y/B)+200, add=(x,y,z)=>{ const k=key(x,y); if(!(Z.get(k)>z)) Z.set(k,z); }; if(!part) return false; const top=this.P.sh[1]+.35;
    for(let v=0;v<13380;v++) if(!part[v]&&P[v*3+1]<top) add(P[v*3],P[v*3+1],P[v*3+2]); for(const c of ['bottom','outfit','top','utop']){ const g=Char.slots[c]; if(g) for(let i=0;i<g.n;i++) if(!part[g.ref[i*3]]&&g.V[i*3+1]<top) add(g.V[i*3],g.V[i*3+1],g.V[i*3+2]); }
    const G=this.touch,keep={...G}, p=new THREE.Vector3(); let best=null; G.side=side; G.spot=spot;
    for(const out of [.62,1.1,1.8,2.8]) for(const bow of [1,1.5,2.1]){ G.out=out; G.bow=bow; let deep=0; for(const w of [.12,.25,.4,.55,.7,.85,1]){ const J=this.arm(side,1,w); for(const [a,b,r] of [[J.E,J.W,.42],[J.W,J.tip,.24]]) for(let i=0;i<=5;i++){ p.lerpVectors(a,b,i/5); if(p.y>top) continue; const z=Z.get(key(p.x,p.y)); if(z!==undefined) deep=Math.max(deep,z-(p.z-r)); } } if(!best||deep<best.deep-.02) best={deep,out,bow}; if(deep<.06) break; }
    Object.assign(G,keep); if(best.deep>.2) return false; G.out=best.out; G.bow=best.bow; return true;
  },
  flex:{L:0,R:0}, curl:{L:Array.from({length:5},()=>({v:0,s:0,to:0})),R:Array.from({length:5},()=>({v:0,s:0,to:0}))}, wr:{L:{s:0,to:0},R:{s:0,to:0}}, fid:{L:1.5,R:3.2},
  /* small involuntary finger and wrist adjustments, then the occasional hand to the face */
  hands(dt,amp){
    const rn=Math.random; for(const s of ['L','R']){ if((this.fid[s]-=dt)<=0){ this.fid[s]=1.4+rn()*4.6; const c=this.curl[s], kind=rn(); if(kind<.45){ const f=1+(rn()*4|0),a=(rn()-.35)*.34; c[f].to=a; if(c[f+1]) c[f+1].to=a*.55; if(f>1) c[f-1].to=a*.35; } else if(kind<.7){ const a=(rn()-.4)*.26; c.forEach((x,f)=>x.to=a*(f?.75+f*.1:.4)); } else if(kind<.85) c[0].to=(rn()-.5)*.36; else c.forEach(x=>x.to=0); if(rn()<.45) this.wr[s].to=(rn()-.5)*.16; }
      const go=(o,v,k,d)=>{ const a=(o.to-v)*k-o.s*d; o.s+=a*dt; return v+o.s*dt; }; this.curl[s].forEach((x,f)=>{ x.v=go(x,x.v,30-f*2,9.5); }); this.flex[s]=go(this.wr[s],this.flex[s],9,5.4); }
    const G=this.touch, can=S.faceTouch&&!this.hold&&Cam.span>.45&&S.armDown>.3&&Move.m<.05&&S.idle===1&&!COVERS[S.hat]&&!COVERS[S.outfit]&&!S.mask&&!S.mhPose&&amp>.5;
    if(G.phase==='wait'){ if(can&&!Glide.on&&(G.next-=dt)<=0){ const r=rn(); G.side=rn()<.6?'R':'L'; const spots=r<.45?['chin','cheek']:r<.75||S.hat||S.glasses?['cheek','chin']:['temple','cheek'], ok=spots.find(x=>this.plan(G.side,x)); if(!ok){ G.next=25; return; } G.spot=ok; G.phase='up'; G.t=0; G.stay=1.1+rn()*1.9; this.look.tx=(G.side==='L'?1:-1)*.05; this.look.ty=.04; this.look.next=G.stay+2.6; } }
    else if(!can&&G.phase!=='down') G.phase='down';
    if(G.phase==='up'){ G.g=Math.min(1,G.g+dt/1.25); if(G.g>=1) G.phase='hold'; } else if(G.phase==='hold'){ G.t+=dt; if(G.t>G.stay) G.phase='down'; } else if(G.phase==='down'){ G.g=Math.max(0,G.g-dt/(can?1.35:.7)); if(!G.g){ G.phase='wait'; G.next=16+rn()*24; } }
  },
  step(dt){
    const p=Move.p=Move.push(); if(p&&S.idle!==1) S.idle=1; if((p||S.idle>1)&&Poses.leave()){ UI.changed(['mhPose'],!World.on); UI.posed(); } if(p&&!Move.was&&Cam.span<.8) Cam.go('full'); Move.was=!!p; // letting go always comes to a stop
    const on=S.idle?1:0; this.act+=(on-this.act)*(1-Math.exp(-dt*4)); const A=this.act*S.idleAmt; if(!on&&this.act<.004){ if(Glide.on){ this.write(0,dt); return true; } if(this.act){ this.act=0; Move.m=0; Move.speed=0; this.touch.g=0; this.touch.phase='wait'; this.write(0); return true; } return false; }
    this.t+=dt; const t=this.t,L=this.look,E=this.eye,B=this.blink, rn=Math.random; this.hold=Math.max(0,this.hold-dt); Move.step(dt);
    // glances: calmer in close-ups, and facing forward while a slider is being used
    const wide=clamp((Cam.span-.12)/.55,0,1), amp=this.hold?0:lerp(.12,1,wide)*lerp(1,lerp(.7,.3,Move.r),Move.m);
    if((L.next-=dt)<=0){ const c=rn()<.42; L.tx=c?(rn()-.5)*.08:(rn()<.5?-1:1)*(.16+rn()*.34); L.ty=c?0:(rn()-.45)*.16; L.next=c?1.8+rn()*3.2:1.3+rn()*2.4; E.next=0; if(!c&&rn()<.45) this.startBlink(); }
    const spr=(p,v,to)=>{ const k=11,d=6.4,a=(L[to]*amp-L[p])*k-L[v]*d; L[v]+=a*dt; L[p]+=L[v]*dt; }; spr('x','vx','tx'); spr('y','vy','ty');
    // eyes jump first, then settle back as the head arrives
    if((E.next-=dt)<=0){ E.mx=(rn()-.5)*.07; E.my=(rn()-.5)*.04; E.next=.5+rn()*1.9; } E.tx=clamp((L.tx*amp-L.x)*1.05+(E.mx||0),-.42,.42); E.ty=clamp(-(L.ty*amp-L.y)*1.05+(E.my||0),-.22,.22); const ek=1-Math.exp(-dt*26); E.x+=(E.tx-E.x)*ek; E.y+=(E.ty-E.y)*ek;
    if((B.next-=dt)<=0) this.startBlink(); if(B.t>=0){ B.t+=dt; const c=B.t; B.v=c<.075?c/.075:c<.115?1:c<.27?1-(c-.115)/.155:0; B.v=B.v*B.v*(3-2*B.v); if(c>=.27){ B.t=-1; if(B.again){ B.again=false; B.next=.09; } } }
    Prop.tickSway(t,dt); this.hands(dt,A);
    this.write(A,dt);
    return true;
  },
  startBlink(){ const B=this.blink; if(B.t>=0) return; B.t=0; B.next=2.2+Math.random()*3.8; B.again=Math.random()<.13; },
  write(A0,dt=0){
    const A=A0*(1-.75*Move.m), t=this.t,L=this.look,P=this.P,U=this.U; if(!P) return; const ph=(t/4.3)%1, br=ph<.42?.5-.5*Math.cos(Math.PI*ph/.42):.5+.5*Math.cos(Math.PI*Math.min(1,(ph-.42)/.5)); this.br=br*A; // in, longer out, brief rest
    const s1=Math.sin(t*.47),s2=Math.sin(t*.31+1.3),s3=Math.sin(t*.73+.6), lx=L.x*A, ly=L.y*A;
    U.uPosed.value=Poses.now?1:0; U.uBr.value.x=br*.062*A*(Char.upright??1);
    const G=this.touch, gw=G.g*G.g*(3-2*G.g)*A>0?G.g*G.g*(3-2*G.g):0, gk=(G.side==='L'?1:-1)*gw;
    const g=Move.legs(), m=g?g.m:0, r=g?g.r:0, w=g?g.w:0, y2=g?-g.yaw*lerp(2.1,2.4,r):0, bob=g?Math.sin(2*w+.6):0, le=g?g.lean:0; this.qb=(this.qb||new THREE.Quaternion());
    this.bone(0,31,P.chest,(-.011*br+.004*s3)*A+le*.65+.012*bob*m*(1+r),lx*.1+.006*s2*A+y2,(.007*s1)*A-(g?g.roll:0)*1.35,.026*br*A);
    this.bone(1,0,P.neck,(.006*br)*A+ly*.4-le*.4,lx*.34-y2*.3-(g?g.yaw:0)*.4,(-.006*s1)*A-lx*.05+(g?g.roll:0)*.15); this.bone(2,1,P.head,(.004*br-.004*s3)*A+ly*.6+.05*gw-le*.45-.014*bob*m*(1+r),lx*.56+.008*s2*A-y2*.6-(g?g.yaw:0)*.5,(-.008*s2)*A-lx*.09-gk*.05+(g?g.roll:0)*.2);
    this.qb.setFromRotationMatrix(this.M[0]);
    this.arm('L',A,G.side==='L'&&A?G.g:0); this.arm('R',A,G.side==='R'&&A?G.g:0); const own=Glide.on?this.M.map(x=>x.clone()):null; if(own) Glide.apply(dt); if(Lodge.me) Lodge.wear(this.M); if(Fly.w>0) Fly.wear(this.M,dt); if(Camp.bed) Camp.wear(this.M,dt); if(Mates.hug) Mates.wear(this.M,dt); Move.physics(dt); if(Lodge.me) Lodge.hang(dt); if(Fly.w>0) Fly.hang(); this.M.forEach((X,i)=>{ const e=X.elements,o=i*12,q=this.rows; q[o]=e[0];q[o+1]=e[4];q[o+2]=e[8];q[o+3]=e[12];q[o+4]=e[1];q[o+5]=e[5];q[o+6]=e[9];q[o+7]=e[13];q[o+8]=e[2];q[o+9]=e[6];q[o+10]=e[10];q[o+11]=e[14]; }); if(Net.on) Net.sample(this.M);
    const open=1-Math.max(S['x-eye-left-closure'],S['x-eye-left-closure#r'],Faces.shut); U.uBlink.value=Math.max(this.blink.v,Fly.state==='out'?Math.min(1,Fly.t*2.5):Fly.state==='wake'?1-Math.min(1,Fly.t*2):Camp.lids)*Math.max(0,open)*(this.act>.3?1:0)*Glide.U.uTs.value;
    Char.eyes.forEach((e,i)=>{ if(this.base) e.matrix.multiplyMatrices(this.M[2],this.base[i]); e.material.userData.u.uGaze.value.set(S.gazeX+(i?.015:-.015)+this.eye.x*A,S.gazeY+this.eye.y*A,1).normalize(); });
    const gr=Stage.char; gr.rotation.set(.0022*s2*A,Move.face,.0042*s1*A); // ankle sway about the ground
    const bn=Poses.bench; if(bn&&bn.visible){ const {x,z}=bn.userData,c=Math.cos(Move.face),s=Math.sin(Move.face); bn.position.set(x*c+z*s,0,z*c-x*s); bn.rotation.y=Move.face; }
    if(own){ own.forEach((x,i)=>this.M[i].copy(x)); if(Glide.done) Glide.stop(); }
  }
};

/* ============================================================
   GLIDE: natural movement from one pose to the next. The skeleton travels joint by joint
   (head and hips lead, hands follow), the body rides at the height that keeps it on the floor,
   and feet that change place step there. Both the old and the new shape of every mesh follow
   that skeleton in the vertex shader and melt into each other, so start and end are exact.
   ============================================================ */
const Glide={
  on:false,t:0,dur:1, U:null,
  /* the skeleton bone each shader bone follows */
  map(){ if(this.ix) return this.ix; const b=Human.bi,o=new Array(Idle.N).fill(b.root); o[0]=b.spine02;o[1]=b.neck02;o[2]=b.head; for(const s of ['L','R']){ const k=Idle.off[s]; o[k]=b['upperarm01.'+s];o[k+1]=b['lowerarm01.'+s];o[k+2]=b['lowerarm02.'+s];o[k+3]=b['wrist.'+s]; for(let f=0;f<5;f++){ o[k+4+f]=b[`finger${f+1}-${f?1:2}.${s}`]; o[k+9+f]=b[`finger${f+1}-${f?2:3}.${s}`]; } o[Move.TH[s]]=b['upperleg02.'+s];o[Move.SH[s]]=b['lowerleg01.'+s];o[Move.FT[s]]=o[Move.TO[s]]=b['foot.'+s]; }
    // when each joint sets off, as a share of the whole movement
    this.wait0=Human.bones.map(([n])=>/^(head|neck|jaw)/.test(n)?0:/^(root|pelvis|spine0[45]|upperleg|lowerleg|foot)/.test(n)?.02:/^spine/.test(n)?.05:/^(clavicle|shoulder|upperarm)/.test(n)?.08:/^lowerarm/.test(n)?.14:.2);
    // a light sample of the body, to feel for the floor
    const pt=[],H=Human; for(let v=0;v<13380;v+=19) pt.push([v,H.si[v]]); this.pts=pt; return this.ix=o; },
  pre(){ const d=this.data=new Float32Array(480), t=new THREE.DataTexture(d,120,1,THREE.RGBAFormat,THREE.FloatType); t.needsUpdate=true; return this.U={uTP:{value:t},uTs:{value:1}}; },
  ease:x=>{ x=clamp(x,0,1); x=1-Math.pow(1-x,1.18); return lerp(x*x*(3-2*x),x*x*x*(x*(x*6-15)+10),.35); },
  worn(){ return Char.names.map(c=>Char.slots[c]?Char.slots[c].id||c:'').join('|'); },
  /* remember how everything stands right now */
  begin(){ if(!Idle.P||UI.shooting) return null; this.map(); const H=Human, a={y:Stage.char.position.y,k:Char.k,J:H.J.map(j=>[...j]),worn:this.worn(),geo:new Map(),bench:this.benchNow()}, mid=this.on;
    a.B=(mid?this.cur:H.BM).map(m=>Float32Array.from(m)); a.F=mid?null:Idle.M.map(m=>m.clone());
    Stage.char.traverse(o=>{ const g=o.geometry; if(!o.isMesh||!g||!g.attributes.aBI||a.geo.has(g)||!g.attributes.normal) return; for(let p=o;p&&p!==Stage.char;p=p.parent) if(!p.visible) return; a.geo.set(g,mid?this.bake(g):[g.attributes.position.array.slice(),g.attributes.normal.array.slice()]); });
    return a; },
  /* the shape on screen in the middle of a movement */
  bake(g){ const A=g.attributes,P=A.position.array,N=A.normal.array,n=A.position.count,F=A.aFP?.array,G=A.aFN?.array,I=A.aBI.array,W=A.aBW.array,s=this.U.uTs.value,R=Idle.rows,D=this.data,op=new Float32Array(n*3),on=new Float32Array(n*3),M=new Float32Array(12);
    const mix=(T,i)=>{ let r=1; M.fill(0); for(let j=0;j<4;j++){ const w=W[i*4+j]/255; if(!w) continue; r-=w; const o=I[i*4+j]*12; for(let c=0;c<12;c++) M[c]+=T[o+c]*w; } M[0]+=r;M[5]+=r;M[10]+=r; }, put=(V,U,i,w,st)=>{ const x=V[i*st],y=V[i*st+1],z=V[i*st+2],a=U[i*3],b=U[i*3+1],c=U[i*3+2]; for(let q=0;q<3;q++){ op[i*3+q]+=w*(M[q*4]*x+M[q*4+1]*y+M[q*4+2]*z+M[q*4+3]); on[i*3+q]+=w*(M[q*4]*a+M[q*4+1]*b+M[q*4+2]*c); } };
    for(let i=0;i<n;i++){ mix(R,i); put(P,N,i,F?s:1,3); if(F){ mix(D,i); put(F,G,i,1-s,4); } } return [op,on]; },
  /* skirts swing with the legs on the way: how much each point belongs to the hips, the left leg and the shins */
  legs(g,n){ const G=[Char.slots.outfit,Char.slots.bottom].find(x=>x&&x.mesh.geo===g); if(!G||!G.X&&!G.skirtOf) return null; if(G.lw!==undefined) return G.lw; const sk=G.skirtOf(); if(!sk) return G.lw=null; const H=Human,ss=THREE.MathUtils.smoothstep,hy=H.J[H.bi['upperleg01.L']][1],ky=H.J[H.bi['lowerleg01.L']][1],o=new Float32Array(n);
    const on=new Float32Array(G.n*3); for(let i=0;i<G.n;i++) on[i*3]=sk[i]; const S1=new Float32Array(G.mesh.np*3); G.mesh.eval(on,S1); G.neutral(()=>{ const P=G.mesh.P; G.mesh.rp.forEach((v,i)=>{ const x=P[v*3],y=P[v*3+1]; if(S1[v*3]<.5) return; const h=Math.round(15*ss(-y,-hy-.75,-hy+.55)), l=Math.round(15*ss(x,-.95,.95)), k=Math.round(15*ss(-y,-ky-1.1,-ky+1.1)); o[i]=1+l+16*k+256*h; }); }); return G.lw=o; },
  /* the new shape is in place: set off from the remembered one */
  go(a){ const H=Human; this.stop(); if(!a||a.worn!==this.worn()||Math.abs(a.k/Char.k-1)>.002||a.J.some((j,i)=>H.bones[i][0]!=='jaw'&&Math.abs(j[0]-H.J[i][0])+Math.abs(j[1]-H.J[i][1])+Math.abs(j[2]-H.J[i][2])>.02)) return false;
    for(const [g,[p,n]] of a.geo){ const N=g.attributes.position.count; if(p.length!==N*3) return false; }
    for(const [g,[p,n]] of a.geo){ const N=p.length/3,o=new Float32Array(N*4),l=this.legs(g,N); for(let i=0;i<N;i++){ o[i*4]=p[i*3];o[i*4+1]=p[i*3+1];o[i*4+2]=p[i*3+2];o[i*4+3]=2+(l?l[i]:0); } g.setAttribute('aFP',new THREE.BufferAttribute(o,4)); g.setAttribute('aFN',new THREE.BufferAttribute(n,3)); }
    const Q=THREE.Quaternion, m4=new THREE.Matrix4(), q=(M)=>new Q().setFromRotationMatrix(m4.set(M[0],M[1],M[2],0,M[4],M[5],M[6],0,M[8],M[9],M[10],0,0,0,0,1)), loc=B=>B.map((M,i)=>{ const p=H.bones[i][1]; return p<0?q(M):q(B[p]).invert().multiply(q(M)); }), off=B=>{ const M=B[0],j=H.J[0]; return [0,1,2].map(r=>M[r*4]*j[0]+M[r*4+1]*j[1]+M[r*4+2]*j[2]+M[r*4+3]-j[r]); };
    const dy=(a.y-Stage.char.position.y)/Char.k; for(const M of a.B) M[7]+=dy; this.A=a.B; this.F=a.F; this.B=H.BM.map(m=>Float32Array.from(m)); this.qa=loc(a.B); this.qb=loc(this.B); this.ta=off(a.B); this.tb=off(this.B); this.g=a; a.dy=dy;
    let far=0,w=0; H.bones.forEach(([n],i)=>{ if(/finger|jaw/.test(n)) return; if(this.qa[i].dot(this.qb[i])<0) this.qb[i].set(-this.qb[i].x,-this.qb[i].y,-this.qb[i].z,-this.qb[i].w); far=Math.max(far,this.qa[i].angleTo(this.qb[i])); }); const span=Math.hypot(...[0,1,2].map(i=>this.ta[i]-this.tb[i]))+Math.abs(dy); const still=far<.01&&span<.02; if(still&&!a.face){ this.clear(); return false; }
    this.floor=-Stage.char.position.y/Char.k; this.cur=H.bones.map(()=>new Float32Array(12)); this.fa=this.low(this.A); this.fb=this.low(this.B);
    this.feet=['L','R'].map((s,i)=>{ const f=H.bi['foot.'+s], at=B=>this.at(B[f],H.J[f]), sole=B=>{ let y=1e9; for(const [v,b] of this.pts) if(b===f){ const M=B[b],R=H.R; y=Math.min(y,M[4]*R[v*3]+M[5]*R[v*3+1]+M[6]*R[v*3+2]+M[7]); } return y-this.floor; }, a0=at(this.A), b0=at(this.B); return {s,f,a:a0,b:b0,ra:q(this.A[f]),rb:q(this.B[f]),down:sole(this.A)<.75&&sole(this.B)<.75,d:Math.hypot(a0[0]-b0[0],a0[2]-b0[2])}; }); const [l,r]=this.feet, first=l.d>=r.d?l:r; for(const f of this.feet){ f.t0=f===first?0:.26; f.t1=f===first?.5:.8; if(l.d<.3||r.d<.3){ f.t0=.05;f.t1=.8; } }
    // the whole body turns about one axis; into a handstand that is forward, and out of it the way it came
    { const r=this.qb[0].clone().multiply(this.qa[0].clone().invert()); if(r.w<0) r.set(-r.x,-r.y,-r.z,-r.w); const n=Math.hypot(r.x,r.y,r.z); this.turnBy=2*Math.atan2(n,r.w); this.turnAx=n>1e-5?new THREE.Vector3(r.x/n,r.y/n,r.z/n):new THREE.Vector3(1,0,0); const ua=this.A[H.bi.spine02][5],ub=this.B[H.bi.spine02][5], back=ub<-.2&&ua>-.2?this.turnAx.x<-.3:ua<-.2&&ub>-.2?this.turnAx.x>.3:false; if(back&&this.turnBy>2.2) this.turnBy-=2*Math.PI; }
    // going upside down (or back) the arms reach for the floor first and the legs follow
    const flip=this.qa[0].angleTo(this.qb[0])>1.5, inv=flip&&this.B[H.bi.spine02][5]<-.2; this.wait=this.wait0.map((w,i)=>!inv?w:/^(clavicle|shoulder|upperarm|lowerarm|wrist)/.test(H.bones[i][0])?0:/^(upperleg|lowerleg|foot)/.test(H.bones[i][0])?.16:w); this.len=this.wait.map((w,i)=>inv&&/^(clavicle|shoulder|upperarm|lowerarm|wrist)/.test(H.bones[i][0])?.5:1-Math.max(w,.12));
    this.dur=still?.42:clamp(.6+far*.36+span*.045,.7,flip?2:1.6); this.t=0; this.on=true; this.U.uTs.value=0; this.bench(0); return true; },
  at:(M,p)=>[0,1,2].map(r=>M[r*4]*p[0]+M[r*4+1]*p[1]+M[r*4+2]*p[2]+M[r*4+3]),
  low(B){ let y=1e9; const R=Human.R; for(const [v,b] of this.pts){ const M=B[b], h=M[4]*R[v*3]+M[5]*R[v*3+1]+M[6]*R[v*3+2]+M[7]; if(h<y) y=h; } return y; },
  /* the skeleton at time t */
  solve(t){ const H=Human,C=this.cur,V=THREE.Vector3,Q=THREE.Quaternion, q=this._q??=new Q(), m=this._m??=new THREE.Matrix4(), e=m.elements, S=this.ease(t);
    H.bones.forEach(([n,p],i)=>{ const w=this.wait[i], M=C[i], j=H.J[i]; const g=this.ease((t-w)/this.len[i]); if(p<0) q.setFromAxisAngle(this.turnAx,this.turnBy*g).multiply(this.qa[i]); else q.slerpQuaternions(this.qa[i],this.qb[i],g); m.makeRotationFromQuaternion(q); const r=[e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]]; let h; if(p<0){ h=[0,1,2].map(c=>j[c]+lerp(this.ta[c],this.tb[c],S)); for(let k=0;k<3;k++) for(let c=0;c<3;c++) M[k*4+c]=r[k*3+c]; } else { const P=C[p]; h=this.at(P,j); for(let k=0;k<3;k++) for(let c=0;c<3;c++) M[k*4+c]=P[k*4]*r[c]+P[k*4+1]*r[3+c]+P[k*4+2]*r[6+c]; } for(let k=0;k<3;k++) M[k*4+3]=h[k]-(M[k*4]*j[0]+M[k*4+1]*j[1]+M[k*4+2]*j[2]); });
    const up=lerp(this.fa,this.fb,S)-this.low(C); for(const M of C) M[7]+=up;
    // feet that stay on the floor are placed, and lift when they travel
    for(const f of this.feet){ if(!f.down) continue; const s=f.s,b=H.bi,u=this.ease((t-f.t0)/(f.t1-f.t0)), hip=new V(...this.at(C[b['upperleg01.'+s]],H.J[b['upperleg01.'+s]])), kn=new V(...this.at(C[b['lowerleg01.'+s]],H.J[b['lowerleg01.'+s]])), an=new V(...this.at(C[f.f],H.J[f.f])), T=new V(...[0,1,2].map(c=>lerp(f.a[c],f.b[c],u))); T.y+=Math.sin(Math.PI*u)*Math.min(.95,f.d*.3);
      const la=hip.distanceTo(kn),lb=kn.distanceTo(an),D=T.clone().sub(hip); let d=D.length(); const mx=(la+lb)*.998; if(d>mx){ T.copy(hip).addScaledVector(D,mx/d); d=mx; } D.normalize(); const pole=kn.clone().sub(hip); pole.addScaledVector(D,-pole.dot(D)); if(pole.length()<.08) pole.add(new V(0,0,.3)).addScaledVector(D,-D.z*.3); pole.normalize(); const x=clamp((la*la-lb*lb+d*d)/(2*d),-la,la), K=hip.clone().addScaledVector(D,x).addScaledVector(pole,Math.sqrt(Math.max(0,la*la-x*x)));
      const leg=this['l'+s]??={u:['upperleg01','upperleg02','lowerleg01','lowerleg02','foot'].map(n=>b[n+'.'+s])}, turn=(bones,qr,o,to)=>{ m.makeRotationFromQuaternion(qr); const r=[e[0],e[4],e[8],e[1],e[5],e[9],e[2],e[6],e[10]]; for(const i of bones){ const M=C[i],X=M.slice(); X[3]-=o.x;X[7]-=o.y;X[11]-=o.z; for(let k=0;k<3;k++) for(let c=0;c<4;c++) M[k*4+c]=r[k*3]*X[c]+r[k*3+1]*X[4+c]+r[k*3+2]*X[8+c]; M[3]+=to.x;M[7]+=to.y;M[11]+=to.z; } };
      turn(leg.u,q.setFromUnitVectors(kn.clone().sub(hip).normalize(),K.clone().sub(hip).normalize()),hip,hip); an.set(...this.at(C[f.f],H.J[f.f])); turn(leg.u.slice(2),q.setFromUnitVectors(an.clone().sub(K).normalize(),T.clone().sub(K).normalize()),K,K); an.set(...this.at(C[f.f],H.J[f.f]));
      const M=C[f.f], cur=new Q().setFromRotationMatrix(m.set(M[0],M[1],M[2],0,M[4],M[5],M[6],0,M[8],M[9],M[10],0,0,0,0,1)), want=f.ra.clone().slerp(f.rb,u); turn([f.f],want.multiply(cur.invert()),an,an); } },
  /* hand the movement to the shader; the live idle motion fades in as the pose arrives */
  apply(dt){ this.t=Math.min(1,this.t+Math.min(dt,.045)/this.dur); const t=this.t; this.solve(t); const S=THREE.MathUtils.smoothstep(t,.08,.94), M=Idle.M,ix=this.ix,H=Human, X=this._x??=new THREE.Matrix4(),Y=this._y??=new THREE.Matrix4(),D=this.data, inv=(o,B)=>o.set(B[0],B[4],B[8],-(B[0]*B[3]+B[4]*B[7]+B[8]*B[11]),B[1],B[5],B[9],-(B[1]*B[3]+B[5]*B[7]+B[9]*B[11]),B[2],B[6],B[10],-(B[2]*B[3]+B[6]*B[7]+B[10]*B[11]),0,0,0,1), set=(o,C)=>o.set(C[0],C[1],C[2],C[3],C[4],C[5],C[6],C[7],C[8],C[9],C[10],C[11],0,0,0,1), soft=(o,k)=>{ const e=o.elements; for(let i=0;i<16;i++) e[i]=e[i]*k+(i%5?0:1-k); return o; };
    for(let k=0;k<Idle.N;k++){ const b=ix[k], C=set(X,this.cur[b]).clone(); M[k].copy(C.clone().multiply(inv(Y,this.B[b])).multiply(soft(M[k].clone(),S))); inv(Y,this.A[b]); C.multiply(Y); C.multiply(Y.makeTranslation(0,this.g.dy,0)); if(this.F) C.multiply(soft(Y.copy(this.F[k]),1-S)); const e=C.elements,o=k*12; for(let r=0;r<3;r++) for(let c=0;c<4;c++) D[o+r*4+c]=e[c*4+r]; }
    this.U.uTP.value.needsUpdate=true; this.U.uTs.value=S; this.bench(t); if(t>=1) this.done=true; },
  clear(){ Stage.char.traverse(o=>{ const g=o.geometry; if(g&&g.attributes.aFP){ g.deleteAttribute('aFP'); g.deleteAttribute('aFN'); } }); },
  stop(){ if(this.U) this.U.uTs.value=1; this.done=false; if(!this.on) return; this.on=false; this.clear(); this.g=null; this.bench(1); },
  /* the bench rises a step behind the character and slides under them, and leaves the same way */
  benchNow(){ const b=Poses.bench; return b&&b.visible?{...b.userData,s:b.scale.y}:null; },
  bench(t){ const b=Poses.bench; if(!b) return; const a=this.g?.bench, n=Poses.sits, e=this.ease(t/.3); if(n){ const k=a?this.ease(t):1; b.visible=true; b.userData={x:a?lerp(a.x,n.x,k):n.x,z:a?lerp(a.z,n.z,k):n.z-.62*(1-this.ease((t-.22)/.5)),h:n.h}; b.scale.y=Math.max(.001,lerp(a?a.h*a.s/n.h:0,1,a?k:e)); } else if(a&&t<1){ b.visible=true; b.userData={x:a.x,z:a.z-.62*this.ease((t-.12)/.55),h:a.h}; b.scale.y=Math.max(.001,a.s*(1-this.ease((t-.5)/.45))); } else b.visible=false; }
};

/* ============================================================
   MOVE: walk and run cycles with secondary motion.
   Joint curves follow typical gait-lab data (degrees over one stride,
   0 = heel strike). Feet are solved onto the floor every frame, and
   springs driven by the moving skeleton shake hair, cloth and soft tissue.
   ============================================================ */
const curve=keys=>{ const n=keys.length; return t=>{ t-=Math.floor(t); let i=n-1; for(let k=0;k<n;k++) if(keys[k][0]<=t) i=k; else break; if(t<keys[0][0]) i=n-1; const g=j=>{ const q=((j%n)+n)%n; return [keys[q][0]+Math.floor(j/n),keys[q][1]]; }, a=g(i-1),b=g(i),c=g(i+1),d=g(i+2); if(t<b[0]) t+=1; const u=(t-b[0])/(c[0]-b[0]), m1=(c[1]-a[1])/(c[0]-a[0])*(c[0]-b[0]), m2=(d[1]-b[1])/(d[0]-b[0])*(c[0]-b[0]), u2=u*u,u3=u2*u; return (2*u3-3*u2+1)*b[1]+(u3-2*u2+u)*m1+(-2*u3+3*u2)*c[1]+(u3-u2)*m2; }; };
const GAIT={
  walk:{hip:curve([[0,26],[.12,22],[.3,4],[.5,-11],[.62,-3],[.78,24],[.9,30]]),knee:curve([[0,4],[.13,17],[.3,8],[.42,5],[.52,14],[.62,38],[.73,60],[.86,30],[.95,4]]),ankle:curve([[0,1],[.07,-6],[.2,3],[.42,10],[.52,2],[.62,-17],[.75,-3],[.88,2]]),toe:curve([[0,4],[.1,0],[.4,2],[.52,20],[.6,26],[.7,4],[.9,6]]),arm:19,armBias:-4,elbow:14,elbowSwing:12,yaw:4.5,roll:3.4,sway:.22,lean:2.5,rate:.92,hop:0,stance:.6},
  run:{hip:curve([[0,27],[.1,22],[.19,12],[.3,-5],[.38,-14],[.48,-6],[.62,24],[.76,42],[.88,38]]),knee:curve([[0,15],[.1,33],[.19,40],[.29,28],[.38,20],[.5,58],[.63,92],[.76,82],[.9,30]]),ankle:curve([[0,3],[.1,14],[.19,21],[.28,10],[.38,-20],[.5,-14],[.7,0],[.9,4]]),toe:curve([[0,4],[.15,0],[.3,14],[.38,22],[.5,2],[.9,4]]),arm:33,armBias:-9,elbow:97,elbowSwing:11,yaw:6,roll:2.4,sway:.07,lean:8,rate:1.33,hop:.29,stance:.36}
};
const Move={
  m:0,r:0,ph:0,speed:0,on:false, face:0,to:0,tv:0,pk:1, stick:{x:0,y:0,mag:0}, pad:{x:0,y:0,mag:0}, keys:{x:0,y:0,mag:0},PEL:31,TH:{L:32,R:33},SH:{L:34,R:35},FT:{L:36,R:37},TO:{L:38,R:39},
  init(){
    const H=Human,NV=H.NV; const field=(name,z)=>{ const R=H.R,A=H.R=new Float32Array(NV*3); H.apply(name,1); H.R=R; const m=new Float32Array(NV); let mx=0; for(let v=0;v<NV;v++){ m[v]=Math.hypot(A[v*3],A[v*3+1],A[v*3+2])*(z>0?H.V0[v*3+2]>-.1:H.V0[v*3+2]<.35?1:0); if(v<13380) mx=Math.max(mx,m[v]); } for(let v=0;v<NV;v++) m[v]=THREE.MathUtils.smoothstep(m[v]/mx,.08,.92); return m; };
    const br=field('M/c-maxcup',1), bu=field('buttocks-volume-incr',-1); this.J=[new Float32Array(NV*3),new Float32Array(NV*3)];
    for(let v=0;v<NV;v++){ const s=THREE.MathUtils.smoothstep(H.V0[v*3],-.12,.12); this.J[0][v*3]=br[v]*s; this.J[0][v*3+1]=br[v]*(1-s); this.J[0][v*3+2]=bu[v]*s; this.J[1][v*3]=bu[v]*(1-s); }
    this.soft=[0,1,2,3].map(()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),o:new THREE.Vector3(),init:false})); this.chain=n=>Array.from({length:n},()=>({p:new THREE.Vector3(),v:new THREE.Vector3(),r:new THREE.Vector3(),o:new THREE.Vector3(),init:false})); this.hair=this.chain(3); this.skirt=this.chain(3); this.loose=this.chain(1);
    const vs=n=>Array.from({length:n},()=>new THREE.Vector3()); Object.assign(Idle.U,{uJ:{value:vs(4)},uHr:{value:vs(4)},uHang:{value:new THREE.Vector4()},uHango:{value:new THREE.Vector3()},uSk:{value:vs(4)},uCl:{value:new THREE.Vector3()},uAx:{value:new THREE.Vector4()},uKn:{value:new THREE.Vector3()},uLg:{value:Array.from({length:6},()=>new THREE.Vector4())}});
    // faint floor markings that slide by, so the ground reads as moving
this.tm=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{s:{value:new THREE.Vector2()},a:{value:0},c:{value:new THREE.Color()}},vertexShader:'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',fragmentShader:`varying vec2 p; uniform vec2 s; uniform float a; uniform vec3 c; ${GLSL_NOISE} void main(){ vec2 q=p+s; float f=smoothstep(2.35,.6,length(p)); vec2 g=abs(fract(q/.9+.5)-.5)*.9, w=fwidth(q)*1.2+.004, l=1.-smoothstep(vec2(0.),w,g-.002); float cross=max(l.x*smoothstep(.13,.1,g.y),l.y*smoothstep(.13,.1,g.x)), line=max(l.x,l.y); float n=smoothstep(.62,.8,vn(q*26.))*.35+smoothstep(.7,.85,vn(q*7.+9.))*.18; gl_FragColor=vec4(c,(cross*.6+line*.16+n)*f*a); }`});
    this.track=new THREE.Mesh(new THREE.PlaneGeometry(4.8,4.8).rotateX(-Math.PI/2),this.tm); this.track.position.y=.002; this.track.userData.noAO=true; this.track.renderOrder=1; Stage.scene.add(this.track);
  },
  /* which parts of a mesh dangle: x = hair depth, y = loose cloth, z = skirt depth */
  dangle(g,n,W){
    const D=new Float32Array(n*3); if(!g) return D; if(g.e.sash){ for(const A of W) A.fill(0); for(let i=0;i<n;i++){ D[i*3+2]=g.depth[i]; W[this.PEL/3|0][i*3+this.PEL%3]=1; } return D; } const c=g.e.c, H=Human; if(!/^(hair|outfit|top|bottom)$/.test(c)||g.e.metal||g.e.l==='Cyborg suit') return D;
    g.neutral(()=>{ const V=g.V, ss=THREE.MathUtils.smoothstep; if(c==='hair'){ let lo=1e9; for(let i=0;i<n;i++) lo=Math.min(lo,V[i*3+1]); const top=6.95,len=Math.max(top-lo,3.4); for(let i=0;i<n;i++){ const y=V[i*3+1], out=Math.hypot(V[i*3],V[i*3+2]-.35)-1.05; D[i*3]=clamp(Math.max((top-y)/len,ss(out,.1,1.1)*.13*(y>6?1:0)),0,1); } g.e.len=top-lo; return; }
      let lo=1e9; const sk=new Uint8Array(n); for(let i=0;i<n;i++) for(let j=0;j<3;j++){ const r=g.ref[i*3+j]; if(r>=18002&&r<18722&&V[i*3+1]<1.7) sk[i]=1; } let low=0,hit=0; for(let i=0;i<n;i++) if(V[i*3+1]<1.2){ low++; hit+=sk[i]; } if(hit>low*.3||/^(Shift dress|Full-skirt dress|Halter gown|Kimono|Monk robe)$/.test(g.e.l)) for(let i=0;i<n;i++) if(V[i*3+1]<1.2) sk[i]=1; else if(!sk[i]&&V[i*3+1]<1.7) for(let j=0;j<n;j++) if(sk[j]&&Math.abs(V[j*3]-V[i*3])+Math.abs(V[j*3+1]-V[i*3+1])+Math.abs(V[j*3+2]-V[i*3+2])<.03){ sk[i]=1; break; } for(let i=0;i<n;i++) if(sk[i]) lo=Math.min(lo,V[i*3+1]); const L=Math.max(1.5,1.35-lo);
      const gap=new Float32Array(n).fill(.45); if(g.fb) g.fb.I.forEach((v,i)=>{ gap[v]=Math.abs(Garment.gap(V,H.V0,g.fb,i)[0]); }); for(let i=0;i<n;i++){ if(sk[i]) D[i*3+2]=clamp((1.35-V[i*3+1])/L,0,1); else D[i*3+1]=ss(gap[i],.1,.65)*.8; }
      if(sk.some(x=>x)){ g.hasSkirt=true; g.sk=sk.slice(); for(let i=0;i<n;i++){ const k=ss(D[i*3+2],0,.12); if(k>0){ for(const A of W) for(let q=0;q<3;q++) A[i*3+q]*=1-k; W[this.PEL/3|0][i*3+this.PEL%3]+=k; } } } });
    return D;
  },
  rig(at,tail){ const H=Human,V=THREE.Vector3,P=H.P,Q=this.Q={}, v=a=>new V(...a); let my=1e9; for(let i=0;i<13380;i++) my=Math.min(my,P[i*3+1]); my=Math.min(my,-Stage.char.position.y/Char.k); this.gy=my;
    for(const s of ['L','R']){ const k=s==='L'?1:-1, h=v(at('upperleg01.'+s)),kn=v(at('lowerleg01.'+s)),a=v(at('foot.'+s)),b=tail('foot.'+s); let tz=-9,hz=9; for(let i=0;i<13380;i++) if(P[i*3+1]<a.y&&P[i*3]*k>0){ tz=Math.max(tz,P[i*3+2]); hz=Math.min(hz,P[i*3+2]); } Q[s]={k,h,kn,a,b:new V(b.x,Math.min(b.y,my+.35),b.z),sole:[new V(a.x,my,hz+.1),new V(b.x,my,b.z)],tip:new V(b.x,my,tz-.08)}; }
    // leg thickness measured from this body, for cloth collision
    for(const s of ['L','R']){ const q=Q[s],k=q.k,lv=[q.h.clone().add(new V(0,-1,0)).y,q.kn.y,q.a.y+.5]; q.rad=lv.map(y=>{ let mx=0; const u=y>q.kn.y?(q.h.y-y)/(q.h.y-q.kn.y):(q.kn.y-y)/(q.kn.y-q.a.y), A=y>q.kn.y?q.h:q.kn,Bq=y>q.kn.y?q.kn:q.a, ax=lerp(A.x,Bq.x,u),az=lerp(A.z,Bq.z,u), ds=[]; for(let i=0;i<13380;i++) if(Math.abs(P[i*3+1]-y)<.3&&P[i*3]*k>.05&&!(Char.part&&Char.part[i])) ds.push(Math.hypot(P[i*3]-ax,P[i*3+2]-az)); ds.sort((a,b)=>a-b); let R=(ds[ds.length*.85|0]||.6)+.13; const sh=Char.slots.shoes; if(sh&&y<q.kn.y+1){ const z=[]; for(let i=0;i<sh.n;i++) if(Math.abs(sh.V[i*3+1]-y)<.6&&sh.V[i*3]*k>.05) z.push(Math.hypot(sh.V[i*3]-ax,sh.V[i*3+2]-az)); if(z.length>8){ z.sort((a,b)=>a-b); R=Math.min(Math.max(R,z[z.length*.9|0]+.2),R+.35); } } const bt=Char.slots.sash&&Char.slots.bottom; if(bt&&y>q.kn.y-1){ const yy=Math.max(y-.9,q.kn.y),u2=(q.h.y-yy)/(q.h.y-q.kn.y),bx=lerp(q.h.x,q.kn.x,u2),bz=lerp(q.h.z,q.kn.z,u2),z=[]; for(let i=0;i<bt.n;i++) if(Math.abs(bt.V[i*3+1]-yy)<.5&&bt.V[i*3]*k>.05) z.push(Math.hypot(bt.V[i*3]-bx,bt.V[i*3+2]-bz)); if(z.length>8){ z.sort((a,b)=>a-b); R=clamp(z[z.length*.92|0]+.12,R,R+.3); } } return R; }); }
    Q.pc=Q.L.h.clone().add(Q.R.h).multiplyScalar(.5).add(new V(0,.55,0)); Q.leg=Q.L.h.y-Q.L.a.y;
    const J=this.J, cen=(A,c,lo,hi)=>{ const o=new V(); let w=0; for(let i=0;i<13380;i++){ const q=A[i*3+c]; if(q>.25){ o.x+=P[i*3]*q;o.y+=P[i*3+1]*q;o.z+=P[i*3+2]*q;w+=q; } } return o.multiplyScalar(1/(w||1)); }; Q.c=[cen(J[0],0),cen(J[0],1),cen(J[0],2),cen(J[1],0)];
    const hg=Char.slots.hair, L=Math.max(3.4,hg?hg.e.len||0:0)*(1+S.hairLen), ht=v(at('head')); Q.hair=[1,2,3].map(i=>new V(ht.x,ht.y+.35-L*i/3,ht.z-1)); const o=Char.slots.outfit||Char.slots.top; Q.skirt=[1,2,3].map(i=>new V(Q.pc.x,Q.pc.y-1.7*i,Q.pc.z)); Q.chest=v(at('spine02'));
    Idle.U.uAx.value.set(ht.x,ht.z+.1,Q.pc.x,Q.pc.z); 
    // height of the skirt hem at its highest side: above it the legs are hidden and may slim down while moving
    let hem=99; for(const c of ['outfit','bottom']){ const g=Char.slots[c]; if(!g||!g.sk) continue; const low=new Float32Array(12).fill(99); for(let i=0;i<g.n;i++) if(g.sk[i]){ const a=Math.floor((Math.atan2(g.V[i*3],g.V[i*3+2]-Q.pc.z)/Math.PI+1)*5.999); low[a]=Math.min(low[a],g.V[i*3+1]); } hem=Math.max(...low.filter(x=>x<99)); }
    Idle.U.uKn.value.set(Q.L.kn.y,hem,0); },
  /* curves for this instant; f is a leg's own phase */
  g(k,f){ return lerp(GAIT.walk[k](f),GAIT.run[k](f),this.r); }, c(k){ return lerp(GAIT.walk[k],GAIT.run[k],this.r); },
  /* whichever is being pushed: the touch stick, a gamepad's left stick, or W A S D */
  push(){ if(World.cine||World.still()||Mates.hug?.on&&Mates.hug.t<1.1) return null; const g=this.pad; g.mag=0; try{ for(const q of navigator.getGamepads?.()||[]) if(q){ const x=q.axes[0]||0,y=q.axes[1]||0,m=Math.hypot(x,y); if(m>.16){ g.x=x/m; g.y=y/m; g.mag=Math.min(1,(m-.1)/.85); } } }catch(e){} return Lodge.me?Lodge.lead():Fly.on?null:[this.stick,g,this.keys].find(p=>p.mag>.1)||(Net.fw!==null?Net.heel():Mates.hug?.net?Net.closer():null); },
  /* turn to face the camera's front again, for the editing views */
  home(){ this.to=0; },
  step(dt){
    const p=this.p, near=a=>Math.atan2(Math.sin(a),Math.cos(a)); if(p){ const c=Cam.th; this.to=Math.atan2(p.x*Math.cos(c)+p.y*Math.sin(c),-p.x*Math.sin(c)+p.y*Math.cos(c)); }
    const turn=near(this.to-this.face)*(1-Math.exp(-dt*(p?9:5))), mx=dt*(p?11:6), dA=clamp(turn,-mx,mx); this.face=near(this.face+dA); this.tv+=((dt?dA/dt:0)-this.tv)*(1-Math.exp(-dt*12));
    this.pk+=((p?lerp(.7,1.12,clamp((p.mag-.1)/.5,0,1)):1)-this.pk)*(1-Math.exp(-dt*5)); // a lighter push is a slower stroll
    const want=p||S.idle>=2?1:0; this.m+=(want-this.m)*(1-Math.exp(-dt*(want?3.4:4.2))); if(Math.abs(want-this.m)<.002) this.m=want; const rt=p?THREE.MathUtils.smoothstep(p.mag,.6,.95):S.idle===3?1:S.idle===2?0:this.r; this.r+=(rt-this.r)*(1-Math.exp(-dt*(p?4.6:2.6)));
    this.rate=this.c('rate')*S.pace*this.pk*Math.sqrt(66/S.ht)*lerp(.65,1,this.m); if(this.m>.001) this.ph=(this.ph+dt*this.rate)%1; this.dt=dt; },
  /* pelvis and legs; returns what the upper body should do */
  legs(){
    const m=this.m,r=this.r,Q=this.Q,B=Idle; B.U.uKn.value.z=m; const D=Math.PI/180,ph=this.ph,w=2*Math.PI*ph; if(!m||!Q){ if(Q) ['L','R'].forEach((s,i)=>[Q[s].h,Q[s].kn,Q[s].a].forEach((v,j)=>B.U.uLg.value[i*3+j].set(v.x,v.y,v.z,Q[s].rad[j]))); B.M[31].identity(); for(const o of [this.TH,this.SH,this.FT,this.TO]) for(const s of ['L','R']) B.M[o[s]].identity(); this.speed=0; return null; }
    const tight=/^(Shift dress|Halter gown|Blouse and skirt|Kimono|Monk robe)$/.test(S.outfit)?lerp(.74,.62,r):1, str=m*tight*S.stride;
    const yaw=-this.c('yaw')*D*Math.cos(w)*str, roll=this.c('roll')*D*Math.sin(w)*m*lerp(1,1.5,(1-S.gender)*(1-r)); const lean=this.c('lean')*D*m;
    B.bone(31,null,[Q.pc.x,Q.pc.y,Q.pc.z],lean*.35,yaw,roll); B.M[31].elements[12]+=this.c('sway')*Math.sin(w)*m;
    const pt=this._p=this._p||new THREE.Vector3(), J={L:{},R:{}}, e=m*r;
    // build one leg from its joint angles and find its lowest point
    const build=s=>{ const q=Q[s],o=J[s]; B.bone(this.TH[s],31,q.h.toArray(),-o.hip,-yaw*.8,-o.ad-roll); B.bone(this.SH[s],this.TH[s],q.kn.toArray(),o.kn,0,0); B.bone(this.FT[s],this.SH[s],q.a.toArray(),-o.an+(o.hip-o.kn)*lerp(.06,0,r),0,o.ad*.6); B.bone(this.TO[s],this.FT[s],q.b.toArray(),-o.toe,0,0);
      o.y=1e9; for(const [v,M] of [[q.sole[0],this.FT],[q.sole[1],this.FT],[q.tip,this.TO]]){ pt.copy(v).applyMatrix4(B.M[M[s]]); if(pt.y<o.y){ o.y=pt.y; o.z=pt.z; o.v=v; o.M=M[s]; } } return o.y; };
    const pose=(s,f)=>{ const q=Q[s],o=J[s],tx=Math.max(.38+S.weight*.35,Math.abs(q.a.x)*.42); o.f=f-Math.floor(f); o.hip=this.g('hip',f)*str*D+lean*.35; o.kn=this.g('knee',f)*str*D; o.an=this.g('ankle',f)*m*D; o.toe=this.g('toe',f)*m*D; o.ad=Math.atan2(Math.abs(q.a.x)-tx,Q.leg)*m*q.k; return build(s); };
    // running: the body rides one smooth arc, lowest at mid-stance and highest in mid-flight
    const st=this.c('stance'), mid=st/2+.022; let ride=0; if(e>0){ ride=(this.gy-pose('L',mid)+this.gy-pose('R',mid))/2+this.c('hop')*(1-Math.cos(4*Math.PI*(ph-mid)))*Math.min(1,S.stride)*lerp(.75,1,tight)-.42*(1-Math.min(1,S.stride*tight)); }
    const lo=Math.min(pose('L',ph),pose('R',ph+.5)), up=lerp(this.gy-lo,ride,e);
    // the knees and hips then give or reach so that the planted foot stays exactly on the floor
    if(e>0) for(const s of ['L','R']){ const q=Q[s],o=J[s], la=q.h.distanceTo(q.kn), lb=q.kn.distanceTo(q.a), sm=THREE.MathUtils.smootherstep, fc=o.f>.6?o.f-1:o.f, w=sm(fc,-.1,.045)*(1-sm(fc,st+.01,st+.12)), L=la+lb, c0=o.y+up-this.gy, want=(1-w)*Math.max(c0,0);
      for(let it=0;it<3;it++){ const dy=(want-(o.y+up-this.gy))*(it?1:e); if(Math.abs(dy)<.002||it&&e<1) break; const h=o.hip,k=o.kn, y=-la*Math.cos(h)-lb*Math.cos(h-k)+dy, z=la*Math.sin(h)+lb*Math.sin(h-k), d0=Math.hypot(y,z), d=Math.max(la*.4,d0<L*.955?d0:L*(.955+.036*(1-Math.exp(-(d0/L-.955)/.036)))), k1=Math.PI-Math.acos(clamp((la*la+lb*lb-d*d)/(2*la*lb),-1,1)), h1=Math.atan2(z,-y)+Math.asin(clamp(lb*Math.sin(k1)/d,-1,1)); o.an+=(k1-k)-(h1-h); o.hip=h1; o.kn=k1; build(s); } }
    const side=J.L.y<J.R.y?'L':'R', low={s:side,z:J[side].z,v:J[side].v,M:J[side].M};
    const cap=(n)=>{ const U=B.U.uLg.value; ['L','R'].forEach((s,i)=>{ const q=Q[s]; [[q.h,31],[q.kn,this.TH[s]],[q.a,this.SH[s]]].forEach(([v,M],j)=>{ pt.copy(v).applyMatrix4(B.M[M]); if(j===1) pt.z+=.22; U[i*3+j].set(pt.x,pt.y,pt.z,q.rad[j]); }); }); };
    for(let i=31;i<40;i++) B.M[i].elements[13]+=up; cap();
    if(this.last&&this.last.s===low.s&&this.last.v===low.v&&this.dt>0){ const v=(this.last.z-low.z)/this.dt; if(v>0&&v<90) this.speed+=(v-this.speed)*(1-Math.exp(-this.dt*3)); } this.last=low;
    return {m,r,w,lean,yaw,roll};
  },
  arm(h,s,T0,pole,qh,S1,base){ // swing the arm from the shoulder and blend it over the idle arm
    const V=THREE.Vector3,Q4=THREE.Quaternion,D=Math.PI/180,m=this.m,r=this.r,k=h.k,f=2*Math.PI*(this.ph+(s==='L'?.5:0)), sw=(this.c('arm')*Math.cos(f)*S.stride*lerp(1,.9,S.gender)-this.c('armBias')*-1)*D, el=(this.c('elbow')+this.c('elbowSwing')*Math.cos(f-.35))*D;
    const u0=h.E.clone().sub(h.S), dir=S.armDown>.35?u0.clone().normalize():new V(k*.24,-.97,0).normalize(); /* standing, broad people hold their arms well out so the hands clear the hips; running, the elbows are bent and tuck in, so only the chest needs room */ { const top=.10+.15*clamp(S.muscle-.4,0,.6)+.10*clamp(S.weight-.5,0,1.7), x=dir.x*k; if(x>top){ dir.x=k*lerp(x,top,r); dir.normalize(); } }
    /* a runner's hands come a little toward the middle in front and pass beside the ribs behind */ const cross=lerp(.03,.02+.20*(.5+.5*Math.cos(f)),r)*(1-Math.min(.8,S.cup*(1-S.gender)*.6)), inw=-k*(Math.max(0,dir.x*k)+cross)/.92;
    const a=new Q4().setFromUnitVectors(u0.clone().normalize(),dir), X=new V(1,0,0), qa=new Q4().setFromAxisAngle(X,-sw).multiply(a), ax=new V(-1,inw,0).normalize();
    const f0=h.W.clone().sub(h.E), str=new Q4().setFromUnitVectors(f0.clone().applyQuaternion(a).normalize(),dir), qb=new Q4().setFromAxisAngle(X,-sw).multiply(new Q4().setFromAxisAngle(ax,el)).multiply(str).multiply(a).premultiply(base); qa.premultiply(base);
    const E=S1.clone().add(u0.clone().applyQuaternion(qa)), W=E.clone().add(f0.clone().applyQuaternion(qb)), e=m*m*(3-2*m), d=W.clone().sub(S1).normalize(), p=E.clone().sub(S1); p.addScaledVector(d,-p.dot(d)); if(p.length()>.03) pole.lerp(p.normalize(),e).normalize(); T0.lerp(W,e); qh.slerp(qb,e); if(r>0){ /* running: a straight wrist, the thumb side up */ const fd=W.clone().sub(E).normalize(), pn=new V(-k,-.22,-.12); pn.addScaledVector(fd,-pn.dot(fd)).normalize(); const h0=h.pn.clone().addScaledVector(h.fd,-h.pn.dot(h.fd)).normalize(), M=(a,b)=>new THREE.Matrix4().makeBasis(a,b,a.clone().cross(b)); qh.slerp(new Q4().setFromRotationMatrix(M(fd,pn).multiply(M(h.fd.clone().normalize(),h0).transpose())),e*r*.9); } },
  /* springs: soft tissue, hair, skirt, loose cloth */
  physics(dt){
    const Q=this.Q,B=Idle,V=THREE.Vector3; if(!Q) return; const wz=-this.speed*this.m-Fly.wind, n=Math.max(1,Math.ceil(dt*240)), h=dt/n, t=B.t, fem=1-S.gender, sz=clamp(S.cup/1.5,0,1)*fem+.12*S.weight, bz=clamp(.3+Math.max(0,S['buttocks-volume'])*.26+(S.weight-.5)*.5,.08,1.1), dress=Char.slots.top||Char.slots.outfit||Char.slots.utop;
    const inv=this._q=this._q||new THREE.Quaternion(), tmp=this._v=this._v||new V(), a=this._a=this._a||new V();
    this.soft.forEach((s,i)=>{ const M=B.M[i<2?0:31], sizeK=i<2?sz:bz, f=i<2?lerp(5.4,2.7,sz):lerp(6.5,4,Math.min(1,bz)), k=(2*Math.PI*f)**2, c=2*(i<2?(dress?.24:.15):.2)*2*Math.PI*f, lim=(i<2?.05+.42*sizeK:.03+.2*sizeK)*Math.min(1.3,S.bounce+.001); a.copy(Q.c[i]).applyMatrix4(M); if(!s.init||s.p.distanceTo(a)>2.5||!dt){ s.p.copy(a); s.v.set(0,0,0); s.init=true; }
      for(let q=0;q<n;q++){ tmp.subVectors(a,s.p); s.v.x+=(tmp.x*k*1.5-s.v.x*c*1.2)*h; s.v.y+=(tmp.y*k-s.v.y*c)*h; s.v.z+=(tmp.z*k*1.4-s.v.z*c*1.2)*h; s.p.addScaledVector(s.v,h); } tmp.subVectors(s.p,a).multiplyScalar(S.bounce); const l=tmp.length(); if(l>lim) tmp.multiplyScalar(lim*(1+Math.tanh(l/lim-1)*.35)/l); inv.setFromRotationMatrix(M).invert(); B.U.uJ.value[i].copy(tmp).applyQuaternion(inv); });
    const run=(ch,U,rest,f0,f1,drag,lift,amt)=>{ ch.forEach((s,i)=>{ rest(i,s.r); if(!s.init||s.p.distanceTo(s.r)>6||!dt){ s.p.copy(s.r); s.v.set(0,0,0); s.init=true; } });
      for(let q=0;q<n;q++) ch.forEach((s,i)=>{ const f=lerp(f0,f1,i/Math.max(1,ch.length-1)),k=(2*Math.PI*f)**2,c=2*.2*2*Math.PI*f, pr=i?ch[i-1]:null; const gust=1+.25*Math.sin(t*3.1+i*.9)+.12*Math.sin(t*7.3+i*1.7); tmp.subVectors(s.r,s.p); a.copy(tmp).multiplyScalar(k); if(pr) a.addScaledVector(tmp,k*.5).addScaledVector(pr.p,k*.5).addScaledVector(pr.r,-k*.5); a.addScaledVector(s.v,-c); a.z+=wz*drag*gust; a.x+=wz*drag*.13*Math.sin(t*2.2+i)+this.tv*7*drag; /* and swings wide in a turn */ s.v.addScaledVector(a,h); s.p.addScaledVector(s.v,h); });
      ch.forEach((s,i)=>{ const o=U[ch.length===1?0:i+1]; o.subVectors(s.p,s.r); const len=1.1*(i+1)+.2, l=Math.hypot(o.x,o.z); if(l>len){ o.x*=len/l;o.z*=len/l; } o.y=clamp(o.y*.4,-.25,.3)+Math.min(len*.7,(o.x*o.x+o.z*o.z)/(2.6*len))*lift; o.multiplyScalar(amt); }); };
    const chest=B.M[0],head=B.M[2],pel=B.M[31], h1=new V();
    run(this.hair,B.U.uHr.value,(i,o)=>{ const w=[.55,.12,0][i]; o.copy(Q.hair[i]).applyMatrix4(chest); h1.copy(Q.hair[i]).applyMatrix4(head); o.lerp(h1,w); },2.7,1.15,1.15,1,S.hairPhys);
    run(this.skirt,B.U.uSk.value,(i,o)=>o.copy(Q.skirt[i]).applyMatrix4(pel),3.2,1.7,1.5,.7,S.clothPhys);
    this._cl=this._cl||[new V()]; run(this.loose,this._cl,(i,o)=>o.copy(Q.chest).applyMatrix4(chest),4.2,4.2,.9,0,S.clothPhys*.9); B.U.uCl.value.copy(this._cl[0]).clampLength(0,.32);
    const go=this.speed*this.m*Char.k*dt, sc=this.tm.uniforms.s.value; sc.x=(sc.x+Math.sin(this.face)*go)%2000; sc.y=(sc.y+Math.cos(this.face)*go)%2000; this.tm.uniforms.a.value=S.floor?0:this.m*.34; Floor.U.uFo.value.copy(sc); Floor.U.uFt.value=t; const bg=this.tm.uniforms.c.value.set(S.bg); bg.r+bg.g+bg.b>.5?bg.multiplyScalar(.12):bg.multiplyScalar(4).addScalar(.12); this.track.visible=this.m>.01&&!World.on;
  }
};

/* ============================================================
   INTERFACE
   ============================================================ */
const el=(t,cls,html)=>{ const e=document.createElement(t); if(cls) e.className=cls; if(html!=null) e.innerHTML=html; return e; };
const svg=(d,s=22)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const I={dice:'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1ZM8.500 8.500h.01M15.500 8.500h.01M12 12h.01M8.500 15.500h.01M15.500 15.500h.01',undo:'M9 7 4.500 11.500 9 16M5 11.500h9a5 5 0 0 1 0 10h-2',redo:'m15 7 4.500 4.500L15 16M19 11.500h-9a5 5 0 0 0 0 10h2',save:'M6 3h12v18l-6-4.500L6 21V3Z',cam:'M4 8h3.500L9 5.500h6L16.500 8H20v11H4V8ZM12 10a3.200 3.200 0 1 1 0 6.400 3.200 3.200 0 0 1 0-6.400Z',down:'m6 9 6 6 6-6',reset:'M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 5',full:'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',sym:'M12 3v18M9 7 4 17h5V7ZM15 7l5 10h-5V7Z',x:'m6 6 12 12M18 6 6 18'};
const UI={
  live:1, W:0,H:0,tab:'char',side:'both',open:{},hist:[],hp:-1,geoT:0,flags:{},
  free(){ const p=$('#panel').getBoundingClientRect(), wide=this.W>this.H; return wide?{w:Math.max(200,this.W-p.width),h:this.H-50}:{w:this.W,h:Math.max(120,this.H-p.height-58)}; },
  layout(){
    this.W=innerWidth; this.H=innerHeight; document.body.classList.toggle('wide',this.W>this.H); const p=$('#panel').getBoundingClientRect(), wide=this.W>this.H;
    const q=World.on?Math.min(devicePixelRatio||1,[1,1.4,1.8][S.quality]):[1,Math.min(devicePixelRatio||1,1.75),Math.min(devicePixelRatio||1,2.6)][S.quality], sc=S.quality===0?.85:1; Stage.maxStill=[10,28,64][S.quality]; Stage.aoScale=S.quality===2?.75:.5;
    if(this._w!==this.W||this._h!==this.H||this._q!==q*sc||this._l!==this.live){ this._w=this.W;this._h=this.H;this._q=q*sc;this._l=this.live; Stage.size(this.W,this.H,q*sc,this.live); Stage.cam.aspect=this.W/this.H; }
    Stage.ox=wide?p.width/2:0; Stage.oy=wide||World.on?0:(p.height-58)/2; if(!this.fitted||this.fitted!==this.W+'|'+this.H+'|'+(p.height|0)){ this.fitted=this.W+'|'+this.H+'|'+(p.height|0); Cam.refit(); Cam.move(); }
  },
  build(){
    $('#tabs').append(...TABS.map(t=>{ const b=el('button','tab',svg(t.icon)+`<span>${t.label}</span><i class="tp"><u></u></i>`); b.dataset.t=t.id; b.setAttribute('role','tab'); b.onclick=()=>{ if(this.tab===t.id&&!document.body.classList.contains('min')) return; document.body.classList.remove('min'); this.show(t.id); this.layoutSoon(); }; return b; }));
    const views=[['full','Full'],['bust','Bust'],['face','Face'],['hand','Hand'],['feet','Feet'],['back','Back']]; $('#views').append(...views.map(([v,l])=>{ const b=el('button','',l); b.onclick=()=>{ if(v==='back'){ Cam.t.th=Math.abs(Cam.t.th-Math.PI)<.6?.35:Math.PI; Cam.move(); } else { if(Math.abs(Cam.t.th)>1.6) Cam.t.th=.35; Cam.go(v); } }; return b; })); $('#bBio').onclick=()=>this.bio();
    this.stick();
    const btn=(id,ic,l,f)=>{ const b=$(id); b.innerHTML=svg(I[ic],20); b.setAttribute('aria-label',l); b.title=l; b.onclick=f; };
    btn('#bDice','dice','Randomize everything. Press and hold for more choices.',()=>{ if(this.held) return; randomize('all'); this.tip(); });
    { const b=$('#bDice'); let t=0,x=0,y=0; const off=()=>{ clearTimeout(t); t=0; }; b.addEventListener('pointerdown',e=>{ this.held=false; off(); x=e.clientX;y=e.clientY; t=setTimeout(()=>{ this.held=true; this.menuDice(); const up=()=>setTimeout(()=>this.held=false,90); addEventListener('pointerup',up,{once:true,capture:true}); addEventListener('pointercancel',up,{once:true,capture:true}); },480); }); b.addEventListener('pointermove',e=>{ if(Math.hypot(e.clientX-x,e.clientY-y)>12) off(); }); for(const k of ['pointerup','pointercancel','pointerleave']) b.addEventListener(k,off); b.addEventListener('contextmenu',e=>e.preventDefault()); } btn('#bUndo','undo','Undo',()=>this.step(-1)); btn('#bRedo','redo','Redo',()=>this.step(1)); btn('#bSave','save','Characters',()=>this.saves()); btn('#bCam','cam','Take photo',()=>this.photo()); btn('#bFull','full','Fullscreen',()=>{ document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen?.().catch(()=>{}); });
    { $('#go').innerHTML='<span>Begin adventure</span>'+svg('M5 12h13M13 6.500 18.500 12 13 17.500',20); $('#go').onclick=()=>this.setOut(); { const f='M9 4a3.500 3.500 0 1 1 0 7 3.500 3.500 0 0 1 0-7ZM2.500 20c0-4 3-6.500 6.500-6.500s6.500 2.500 6.500 6.500M16 4.500a3 3 0 0 1 0 6M18 14c2 .8 3.500 3 3.500 6'; $('#gNet').innerHTML=svg(f,20)+'<span>Play together</span>'; $('#gNet').onclick=()=>Net.menu(); $('#aNet').innerHTML=svg(f,22)+'<b></b>'; $('#aNet').onclick=()=>{ if(!World.cine&&!World.busy) Net.menu(); }; } $('#aBack').innerHTML=svg('M15 5 8 12l7 7')+'<span>Character</span>'; $('#aBack').onclick=()=>World.leave(); $('#aStart').innerHTML=svg('M4.500 12a7.500 7.500 0 1 0 2.400-5.500M4.500 4.500v4h4')+'<span>Start over</span>'; $('#aStart').onclick=()=>World.restart(); $('#aFull').innerHTML=svg(I.full); $('#aFull').onclick=()=>$('#bFull').click(); $('#aFull').hidden=$('#bFull').hidden;
      $('#aCamp').innerHTML=svg('M12 4 3 19h18L12 4ZM12 11l-4 8M12 11l4 8',26); $('#aCamp').onclick=()=>Camp.menu(); $('#aFly').onclick=()=>Fly.toggle(); Fly.label(); for(const [id,k,d] of [['#aUp','up','M12 19V6M6 11l6-6 6 6'],['#aDn','dn','M12 5v13M6 13l6 6 6-6']]){ const b=$(id); b.innerHTML=svg(d,26); const set=v=>e=>{ e.preventDefault(); Fly[k]=v; b.classList.toggle('on',!!v); if(v) try{ b.setPointerCapture(e.pointerId); }catch(_){} }; b.addEventListener('pointerdown',set(1)); for(const n of ['pointerup','pointercancel','lostpointercapture']) b.addEventListener(n,set(0)); b.addEventListener('contextmenu',e=>e.preventDefault()); } addEventListener('keydown',e=>{ if(!World.on||World.cine||e.repeat||/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; if(e.code==='KeyF') Fly.toggle(); if(e.code==='Space'){ e.preventDefault(); if(Fly.on) Fly.up=1; else Fly.toggle(); } if(/^(KeyC|ControlLeft)$/.test(e.code)) Fly.dn=1; }); addEventListener('keyup',e=>{ if(e.code==='Space') Fly.up=0; if(/^(KeyC|ControlLeft)$/.test(e.code)) Fly.dn=0; }); $('#aAct').onclick=()=>Lodge.bt?Lodge.toggle():Camp.toggle(); $('#aSync').onclick=()=>Net.sync(); $('#aHug').innerHTML=svg('M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.200 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10Z',24); $('#aHug').onclick=()=>Net.ask(); $('#aFol').onclick=()=>Net.unfollow(1);
      { const c=$('#aSun'); let was=''; World.dial=(h,moon)=>{ const k=moon?'m':'s'; if(k!==was){ was=k; c.innerHTML=svg(moon?'M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10Z':'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M18.700 5.300l-1.400 1.400M6.700 17.300l-1.400 1.400'); } }; const P=$('#sunP'),R=$('#sunR'),L=$('#sunL'); let hide=0; const say=h=>{ const m=Math.round(h*12)*5%1440, H=m/60|0, t=(H%12||12)+':'+String(m%60).padStart(2,'0')+(H<12?' AM':' PM'); L.textContent=t; R.setAttribute('aria-valuetext',t); }, stay=()=>{ clearTimeout(hide); hide=setTimeout(()=>this.sunHeld?stay():shut(),7000); }, shut=()=>{ P.hidden=true; c.setAttribute('aria-expanded',false); clearTimeout(hide); }, sun=()=>{ if(R.disabled) return; const h=Math.min(23.95,+R.value); World.rush=0; World.hour=h; say(h); stay(); if(Net.on) Net.ht=9; /* everyone who joined follows the host's clock */ };
        const guest=()=>Net.on&&!Net.host; World.clock=()=>{ if(P.hidden) return; if(R.disabled!==guest()){ R.disabled=guest(); $('#sunW').hidden=!guest(); if(guest()) this.sunHeld=0; } if(this.sunHeld) return; const h=World.hour%24; if(Math.abs(R.value-h)>.04){ R.value=h; say(h); } }; R.oninput=sun; R.onpointerdown=()=>this.sunHeld=1; const up=()=>{ if(!this.sunHeld) return; this.sunHeld=0; sun(); R.blur(); }; R.onpointerup=R.onpointercancel=up; R.onchange=up; c.onclick=()=>{ if(!P.hidden) return shut(); if(World.cine) return; P.hidden=false; c.setAttribute('aria-expanded',true); R.value=World.hour%24; say(World.hour%24); World.clock(); stay(); }; World.shut=shut; }
      const b=$('#aSnd'), show=()=>{ b.innerHTML=svg(World.quiet?'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM16 9.500l5 5M21 9.500l-5 5':'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500H4ZM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11'); b.setAttribute('aria-pressed',!World.quiet); }; try{ World.quiet=localStorage.getItem('btl.quiet')==='1'; }catch(e){} show(); b.onclick=()=>{ World.quiet=!World.quiet; try{ localStorage.setItem('btl.quiet',World.quiet?1:0); }catch(e){} World.sound(1); show(); };
      document.addEventListener('visibilitychange',()=>{ if(World.on&&World.snd) document.hidden?World.snd.x.suspend():World.sound(1); }); }
    $('#grip').innerHTML=svg(I.down,20); $('#grip').onclick=()=>{ document.body.classList.toggle('min'); $('#grip').setAttribute('aria-expanded',!document.body.classList.contains('min')); this.layoutSoon(); };
    const nm=$('#name'); nm.value=S.name||''; nm.oninput=()=>{ S.name=nm.value; this.persist(); }; nm.onkeydown=e=>{ if(e.key==='Enter') nm.blur(); };
    this.gestures(); addEventListener('resize',()=>this.layout()); $('#panel').addEventListener('transitionend',e=>{ if(e.target.id==='panel') this.layout(); });
    this.show(this.tab);
  },
  layoutSoon(){ this.layout(); setTimeout(()=>this.layout(),260); },
  /* the bio: the character turns once on display above a card that tells all about them */
  bio(on=!this.inBio){ if(World.on||!!this.inBio===on) return; this.inBio=on; document.body.classList.toggle('bio',on); document.body.classList.remove('min'); clearInterval(this.spin); if(on){ $('#body').scrollTop=0; Life.bio($('#body')); const x=$('#bioX'); x.innerHTML=svg(I.x,20); x.onclick=()=>this.bio(false); Cam.go('full'); let n=null; const th=Cam.t.th=.35, t0=performance.now(); this.spin=setInterval(()=>{ const t=(performance.now()-t0)/11000; if(t>=1||!this.inBio||n!==null&&Math.abs(Cam.t.th-n)>1e-6){ clearInterval(this.spin); if(t>=1&&this.inBio){ Cam.t.th=th; Cam.th-=Math.PI*2; Cam.move(); } return; } n=Cam.t.th=th+Math.PI*2*(t*t*(3-2*t)); Cam.move(); },33); for(const t of [120,320,700]) setTimeout(()=>{ if(this.inBio){ this.layout(); Cam.refit(); Cam.move(); } },t); } else { Cam.t.th=.35; Cam.th=Math.atan2(Math.sin(Cam.th),Math.cos(Cam.th)); this.show(this.tab); } this.layoutSoon(); },
  show(id){
    if(this.inBio){ this.tab=id; Life.bio($('#body')); return; }
    this.tab=id; const t=TABS.find(x=>x.id===id), body=$('#body'); document.querySelectorAll('.tab').forEach(b=>{ const on=b.dataset.t===id; b.setAttribute('aria-selected',on); if(on) $('#tabs').scrollTo({left:b.offsetLeft-$('#tabs').offsetLeft-$('#tabs').clientWidth/2+b.offsetWidth/2,behavior:'smooth'}); });
    body.innerHTML=''; body.scrollTop=0;
    { const p=el('div','prog','<b></b><small></small><i role="progressbar" aria-label="Sections done" aria-valuemin="0" aria-valuemax="100"><u></u></i>'); p.id='prog'; const q=el('button','','Mark the rest as fine'); q.type='button'; q.onclick=()=>this.tick(t,this.parts_(t).filter(g=>!this.isDone(t,g)),true); p.append(q); body.append(p); }
    t.groups.forEach((g,gi)=>{ const key=id+gi, open=this.open[key]??!!g.open, sec=el('section','grp'+(open?' open':'')); const h=el('button','gh',`<span>${g.t}</span><i class="n"></i>${svg(I.down,18)}`); h.setAttribute('aria-expanded',open); sec._g=g;
      const rs=el('button','rs',svg(I.reset,16)); rs.setAttribute('aria-label','Reset '+g.t); rs.title='Reset '+g.t; rs.onclick=()=>{ g.items.forEach(it=>{ if(it.k){ S[it.k]=DEF[it.k]; if(it.side) S[it.k+'#r']=0; } }); this.changed(g.items.map(i=>i.k),true); this.show(this.tab); };
      const hd=el('div','ghd'); hd.append(h,rs); if(this.parts_(t).includes(g)){ const o=el('button','okb',svg('M5 12.500l4.500 4.500L19 7.500',15)); o.type='button'; o.title='Fine as it is'; o.onclick=()=>{ if(this.touched(g)){ this.toast('Done: something here has been chosen'); return; } this.tick(t,[g],!this.isDone(t,g)); }; sec._ok=()=>{ const d=this.isDone(t,g); o.setAttribute('aria-pressed',d); o.setAttribute('aria-label',g.t+(d?': done':': mark as done')); }; hd.append(o); } const bx=el('div','gb'); sec.append(hd,bx);
      const fill=()=>{ if(bx.childElementCount) return; if(g.items.some(i=>i.side)) bx.append(this.sideRow()); g.items.forEach(it=>bx.append(this.control(it,g))); };
      if(open) fill();
      h.onclick=()=>{ const o=sec.classList.toggle('open'); this.open[key]=o; h.setAttribute('aria-expanded',o); if(o){ fill(); if(g.view||t.view) Cam.go(g.view||t.view); requestAnimationFrame(()=>sec.scrollIntoView({block:'nearest',behavior:'smooth'})); } };
      body.append(sec); });
    this.counts(); const v=t.view; if(v&&this.ready) Cam.go(v);
  },
  /* ---- how far along a character is. A section is done once anything in it has been chosen, or when its circle is ticked to say it is fine as it is */
  gid:(t,g)=>(t.id+'-'+g.t).toLowerCase().replace(/[^a-z]+/g,'-'),
  parts_:t=>t.id==='studio'?[]:t.groups.filter(g=>g.items.some(i=>i.k)),
  touched:g=>g.items.some(i=>i.k&&(S[i.k]!==DEF[i.k]||(i.side&&S[i.k+'#r']))),
  isDone(t,g){ return this.touched(g)||(' '+(S.done||'')+' ').includes(' '+this.gid(t,g)+' '); },
  tally(t){ const L=this.parts_(t); return [L.filter(g=>this.isDone(t,g)).length,L.length]; },
  whole(){ let a=0,b=0; for(const t of TABS){ const [x,y]=this.tally(t); a+=x; b+=y; } return Math.floor(a/b*100+1e-6); },
  tick(t,L,on){ const D=new Set((S.done||'').split(' ').filter(Boolean)); for(const g of L) on?D.add(this.gid(t,g)):D.delete(this.gid(t,g)); S.done=[...D].join(' '); this.counts(); this.push(); this.persist(); },
  progress(){ for(const t of TABS){ const [a,b]=this.tally(t), e=document.querySelector(`.tab[data-t="${t.id}"]`); if(!e) continue; const u=e.querySelector('.tp'); if(!b){ u.style.visibility='hidden'; continue; } u.firstChild.style.width=a/b*100+'%'; u.classList.toggle('full',a===b); e.setAttribute('aria-label',`${t.label}, ${a} of ${b} sections done`); }
    const t=TABS.find(x=>x.id===this.tab),p=$('#prog'); if(p&&t){ const [a,b]=this.tally(t); p.hidden=!b; p.classList.toggle('full',a===b); p.querySelector('b').textContent=a===b?t.label+' is complete':`${t.label}: ${a} of ${b} done`; p.querySelector('u').style.width=a/(b||1)*100+'%'; p.querySelector('i').setAttribute('aria-valuenow',Math.round(a/(b||1)*100)); p.querySelector('small').textContent='Whole character '+this.whole()+'%'; p.querySelector('button').hidden=a===b; } },

  counts(){ document.querySelectorAll('#motion button').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.i===S.idle)); document.querySelectorAll('.grp').forEach(s=>{ const n=s._g.items.filter(i=>i.k&&(S[i.k]!==DEF[i.k]||(i.side&&S[i.k+'#r']))).length; s.querySelector('.n').textContent=n||''; s.querySelector('.rs').hidden=!n; s._ok?.(); }); this.progress(); },
  sideRow(){ const d=el('div','seg side'); d.setAttribute('role','group'); [['both','Both sides'],['left','Left'],['right','Right']].forEach(([v,l])=>{ const b=el('button','',l); b.setAttribute('aria-pressed',this.side===v); b.onclick=()=>{ this.side=v; const y=$('#body').scrollTop; this.keepView=true; this.show(this.tab); $('#body').scrollTop=y; }; d.append(b); }); return d; },
  control(it,g){
    if(it.when&&!S[it.when]) { const d=el('div','row off'); d.hidden=true; return d; }
    if(it.type==='presets'){ const d=el('div','chips'); PRESETS.forEach(p=>{ const b=el('button','chip',p.n); b.onclick=()=>this.preset(p); d.append(b); }); return d; }
    if(it.type==='kit') return Gear.view(); if(it.type==='life') return Life.view(it.part); if(it.type==='lifek') return document.createComment('');
    if(it.type==='mind'){ const d=el('div'), t=el('p','mind',Mind.words()), w=el('div','chips'); t.id='mind'; for(const [n,f] of [['Surprise me',()=>Mind.roll()],['Back to balanced',()=>{ for(const [q] of Mind.T) S['mind_'+q]=0; }]]){ const b=el('button','chip',n); b.onclick=()=>{ f(); this.changed(Mind.T.map(x=>'mind_'+x[0]),true); const y=$('#body').scrollTop; this.show(this.tab); $('#body').scrollTop=y; }; w.append(b); } d.append(t,w); return d; }
    if(it.type==='library'||it.type==='faces'||it.type==='irises'){ const lib=it.type==='library', B=lib?Poses:it.type==='faces'?Faces:Irises, src=(lib?Pack.H.poses:it.type==='faces'?Pack.H.faces:Pack.H.irises).thumbs, key=it.k, d=el('div'), cats=lib?['Standing','Sitting','Sport','Dance','Dramatic','Fighting','Reference']:null, seg=el('div','seg'), row=el('div','cards'), J=this.sprites??={}; if(src&&!J[key]) (J[key+'Job']??=Pack.raw(src).then(b=>{ J[key]=URL.createObjectURL(new Blob([b],{type:'image/webp'})); }).catch(()=>{ J[key+'Job']=null; })).then(()=>fill()); B.ready().catch(()=>{});
      const mk=(l,p)=>{ const b=el('button','card'), th=el('i','th'); if(!p) th.innerHTML=svg(I.x,24); else if(J[key]){ th.style.backgroundImage=`url(${J[key]})`; th.style.backgroundPosition=`${-(p.i%12)*64}px ${-(p.i/12|0)*64}px`; th.style.backgroundSize='768px auto'; th.style.filter='none'; } b.append(th,el('span','',l)); b._lib=key; b._pose=p?p.k:null; b.setAttribute('aria-pressed',(S[key]||null)===b._pose); b.onclick=()=>{ S[key]=b._pose; if(lib&&p&&S.idle>1) S.idle=1; this.posed(); this.changed([key],true); }; return b; };
      const fill=()=>{ const c=this.poseCat; seg.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.textContent===c)); row.innerHTML=''; row.append(mk(B===Irises?'Painted':'None',null),...B.list.filter(p=>!lib||p.c===c).map(p=>mk(p.l,p))); requestAnimationFrame(()=>{ const s=row.querySelector('[aria-pressed=true]'); row.scrollLeft=s?s.offsetLeft-row.clientWidth/2+34:0; }); };
      if(lib){ this.poseCat=Poses.by[S.mhPose]?.c||this.poseCat||'Standing'; seg.append(...cats.map(c=>{ const b=el('button','',c); b.onclick=()=>{ this.poseCat=c; fill(); }; return b; })); seg.style.margin='2px 0 8px'; d.append(seg); } fill(); d.append(row); return d; }
    if(it.type==='poses'){ const d=el('div','chips'); Object.entries(POSES).forEach(([n,p])=>{ const b=el('button','chip',n); b.onclick=()=>{ Object.assign(S,p,{mhPose:null}); this.changed([...Object.keys(p),'mhPose'],true); this.show(this.tab); }; d.append(b); }); return d; }
    if(it.type==='morph'||it.type==='range'){
      const mo=it.type==='morph', single=mo&&!resolve(it.k)[0], w=it.flip?-1:1, min=mo?(single?0:-1):it.flip?-it.max:it.min, max=mo?(it.max||1):it.flip?-it.min:it.max, key=it.side&&this.side==='right'?it.k+'#r':it.k, d=el('label','row'+(min<0?' bi':'')+(it.trait?' tr':'')), z=(0-min)/(max-min)*100;
      const l=el('span','l',it.label), r=el('input'), v=el('output','v'); r.type='range'; r.min=min; r.max=max; r.step=it.unit||(max-min)/200; r.value=w*S[key]; r.setAttribute('aria-label',it.trait?it.label+' to '+it.hi:it.label); d.style.setProperty('--z',Math.max(0,z)+'%');
      const paint=()=>{ const x=+r.value, p=(x-min)/(max-min)*100; d.style.setProperty('--p',p+'%'); d.style.setProperty('--a',Math.min(p,Math.max(0,z))+'%'); d.style.setProperty('--b',Math.max(p,min<0?z:0)+'%'); v.textContent=it.k==='weight'&&!S.wtSep?(v.dataset.lbs=1,(Char.lbs||0)+' lb'):it.fmt?it.fmt(x):it.unit?x:Math.round(x*100); if(it.fmt) r.setAttribute('aria-valuetext',it.fmt(x)); d.classList.toggle('on',Math.abs(x-w*DEF[key])>1e-4); if(it.trait){ v.textContent=it.hi; d.classList.toggle('lo',x<-1e-4); d.classList.toggle('hi',x>1e-4); const q=Math.round(Math.abs(x)*100); r.setAttribute('aria-valuetext',q?q+'% '+(x<0?it.label:it.hi):'Balanced'); } };
      const set=(x,end)=>{ S[key]=w*x||0; if(it.side&&this.side==='both') S[it.k+'#r']=x; paint(); this.changed([it.k],end); };
      r.oninput=()=>{ let x=+r.value; if(min<0&&Math.abs(x)<(max-min)*.018) x=0; set(x,false); }; r.onchange=()=>set(+r.value&&Math.abs(+r.value)<(max-min)*.018&&min<0?0:+r.value,true);
      l.onclick=e=>{ e.preventDefault(); const n=Date.now(); if(n-(this.lt||0)<350){ r.value=w*DEF[key]; set(w*DEF[key],true); } this.lt=n; }; this.dragSlider(d,r,()=>{ if(it.view&&it.view!==Cam.view) Cam.go(it.view); });
      paint(); d.append(l,r,v); return d; }
    if(it.type==='choice'){ const d=el('div','row ch'); d.append(el('span','l',it.label)); const sg=el('div','seg'); it.opts.forEach((o,i)=>{ const b=el('button','',o); b.setAttribute('aria-pressed',S[it.k]===i); b.onclick=()=>{ if(it.k==='ageSep'&&i&&!S.ageSep) S.ageLook=S.age; if(it.k==='wtSep'&&i&&!S.wtSep) S.wtOwn=clamp(Char.lbs||150,70,500); S[it.k]=i; sg.querySelectorAll('button').forEach((x,j)=>x.setAttribute('aria-pressed',i===j)); this.changed([it.k],true); if(g.items.some(x=>x.when===it.k)){ const y=$('#body').scrollTop; this.keepView=1; this.refill(g); $('#body').scrollTop=y; } }; sg.append(b); }); d.append(sg); return d; }
    if(it.type==='color'){ const d=el('div','row ch'); d.append(el('span','l',it.label)); const w=el('div','sw'); const inp=el('input'); inp.type='color'; inp.value=S[it.k]; inp.setAttribute('aria-label',it.label+' custom color'); const pick=el('span','pick'); pick.append(inp);
      const mark=()=>{ w.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.c===S[it.k])); pick.style.setProperty('--c',S[it.k]); }; inp.oninput=()=>{ S[it.k]=inp.value; mark(); this.autoDye(it); this.changed([it.k],false); }; inp.onchange=()=>this.changed([it.k],true); w.append(pick);
      [...new Set(it.sw)].forEach(x=>{ const b=el('button'); b.style.background=x; b.dataset.c=x; b.setAttribute('aria-label',it.label+' '+x); b.onclick=()=>{ S[it.k]=x; inp.value=x; mark(); this.autoDye(it); this.changed([it.k],true); }; w.append(b); }); mark(); d.append(w); return d; }
    if(it.type==='asset'){ const d=el('div','cards'); const list=Pack.H.assets.filter(e=>e.c===it.cat&&!e.sw); const mk=(l,e)=>{ const b=el('button','card'); const th=el('i','th'); if(e){ const n=Pack.H.thumbs[e.c+'|'+e.l]; th.style.backgroundImage=`url(${UI.sprite})`; th.style.backgroundPosition=`${-(n%12)*64}px ${-(n/12|0)*64}px`; } else th.innerHTML=svg(I.x,24); b.append(th,el('span','',l)); b._k=it.k; b._v=e?e.l:null; b.setAttribute('aria-pressed',S[it.k]===b._v); b.onclick=()=>{ S[it.k]=b._v; if(e){ if(it.k==='top'||it.k==='bottom') S.outfit=null; if(it.k==='swim') S.outfit=S.top=S.bottom=null; if(it.k==='bra'){ S.outfit=S.top=S.swim=null; if(S.gender>=.62) S.uTop=1; } if(it.k==='brief') S.outfit=S.bottom=S.swim=null; if(it.k==='wings') S.pack=null; if(it.k==='pack') S.wings=null; if(it.k==='mask'&&COVERS[S.hat]||it.k==='aear'&&COVERS[S.hat]) S.hat=null; } else if(it.k==='top'&&S.gender>=.62){ S.outfit=null; S.uTop=0; if(S.swim) S.swim=null; } document.querySelectorAll('.card').forEach(x=>{ if(x._k) x.setAttribute('aria-pressed',S[x._k]===x._v); }); this.changed([it.k],true); }; return b; };
      d.append(mk(it.k==='top'&&S.gender>=.62?'Shirtless':'None',null),...list.map(e=>mk(e.l,e))); requestAnimationFrame(()=>{ const s=d.querySelector('[aria-pressed=true]'); if(s) d.scrollLeft=s.offsetLeft-d.clientWidth/2+34; }); return d; }
    return el('div');
  },
  /* Touch never moves a slider unless the finger clearly travels sideways: taps and vertical swipes only scroll.
     The value moves relative to where the finger started, so the knob never jumps to the touch point. */
  dragSlider(row,r,onStart){
    let g=null; const fire=t=>r.dispatchEvent(new Event(t)), span=()=>r.max-r.min, wid=()=>Math.max(40,r.getBoundingClientRect().width-22);
    row.addEventListener('pointerdown',e=>{ if(g||e.button>0) return; const b=r.getBoundingClientRect(); if(e.clientX<b.left-6||e.clientX>b.right+6) return;
      g={id:e.pointerId,x:e.clientX,y:e.clientY,v:+r.value,v0:r.value,on:false};
      if(e.pointerType==='mouse'){ g.on=true; row.setPointerCapture(e.pointerId); onStart(); r.value=+r.min+(e.clientX-b.left-11)/wid()*span(); g.v=+r.value; fire('input'); } });
    row.addEventListener('pointermove',e=>{ if(!g||e.pointerId!==g.id) return; const dx=e.clientX-g.x, dy=e.clientY-g.y;
      if(!g.on){ if(Math.abs(dy)>7&&Math.abs(dy)>=Math.abs(dx)*.7){ g=null; return; } if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy)*1.6) return; g.on=true; g.x=e.clientX; row.setPointerCapture(e.pointerId); row.classList.add('drag'); onStart(); return; }
      r.value=g.v+dx/wid()*span(); fire('input'); });
    const end=e=>{ if(!g||e.pointerId!==g.id) return; const was=g; g=null; row.classList.remove('drag'); if(!was.on) return; if(e.type==='pointercancel'){ r.value=was.v0; fire('input'); } fire('change'); };
    row.addEventListener('pointerup',end); row.addEventListener('pointercancel',end);
  },
  autoDye(it){ const n=it.k.replace(/Tint$/,'Amt'); if(n!==it.k&&n in DEF&&S[n]<.05){ S[n]=.9; const r=[...document.querySelectorAll('.row input[type=range]')].find(x=>x.getAttribute('aria-label')==='Dye strength'&&x.closest('.gb')?.contains(document.activeElement)); if(r){ r.value=.9; r.closest('.row').style.setProperty('--p','90%'); r.closest('.row').style.setProperty('--b','90%'); r.closest('.row').querySelector('.v').textContent=90; } } },
  refill(g){ document.querySelectorAll('.grp').forEach(s=>{ if(s._g===g){ const b=s.querySelector('.gb'); b.innerHTML=''; if(g.items.some(i=>i.side)) b.append(this.sideRow()); g.items.forEach(it=>b.append(this.control(it,g))); } }); },
  /* work out the cheapest update for what changed */
  changed(keys,end){
    Idle.hold=1.6; Tailor.quick=!end; const f=this.flags; for(const k of keys){ if(!k) continue; const it=META[k]; if(!it) continue; const tab=TABS.find(t=>t.groups.some(g=>g.items.includes(it))).id;
      if(it.trait){ if(k.startsWith('lf_')){ if(k!=='lf_job') Life.settle(); setTimeout(()=>Life.paint(),0); } else Mind.paint(); continue; } if((k==='irisIn'||k==='irisOut')&&S.irisPhoto){ S.irisPhoto=null; this.posed(); } if(k==='mhPose') f.pose=1; else if(k==='expr') f.face=f.mat=1; else if(/^(armDown|armFwd|elbow|twistArm|fingers|stance)$/.test(k)&&S.mhPose){ S.mhPose=null; f.pose=1; this.posed(); } if(/^x-|mouth-lowerlip-middle|chin-jaw/.test(k)) f.mat=1; if(it.type==='asset'||k==='uTop'||k==='band'){ f.slots=f.geo=f.mat=f.skin=1; } else if(k!=='expr'&&k!=='exprAmt'&&(it.type==='morph'||tab==='pose'||['ht','muscle','weight','prop','african','asian','caucasian','cup','firm','hairVol','hairLen','hairW','hairD','hairUp','beardLen','hornS'].includes(k)||/Loose$/.test(k))) { f.geo=(!end&&/^(face|eyes|nose|mouth|ears|hair)$/.test(tab)&&f.geo!==1&&!/neck/.test(k))?2:1; } else if(k==='expr'||k==='exprAmt') f.geo=f.geo===1?1:2; else if(k==='gender') f.slots=f.geo=f.skin=f.mat=1; else if(/^age(Sep|Look)?$/.test(k)){ if(k==='age'&&S.ageSep) continue; f.geo=f.skin=1; } else if(/^wt(Sep|Own)$/.test(k)) continue;
      else if(k==='quality') f.lay=1; else if(tab==='studio'){ f.stage=1; if(['env','lightRot','softBox'].includes(k)) f.env=1; } else { f.mat=1; if(tab==='skin'||tab==='makeup'||tab==='hair') f.skin=1; } }
    if(end){ this.push(); this.persist(); } this.counts(); this.kick();
  },
  async kick(){ if(this.busy||!this.ready) return; const f=this.flags; if(!Object.keys(f).length) return; this.busy=true; this.flags={};
    const slow=setTimeout(()=>this.toast('Fetching clothes and hair'),700);
    try{ if(f.slots){ Char.prefetch(); await Char.syncSlots(); } if(f.geo){ if(S.mhPose&&!Poses.T) await Poses.ready(); if(S.expr&&!Faces.T) await Faces.ready(); const from=f.pose||f.face?Glide.begin():null; if(from) from.face=f.face; if(!from) Glide.stop(); Char.geometry(f.geo===2); Cam.follow(); if(from){ this.wasPose=S.mhPose; this.wasExpr=S.expr; if(Glide.go(from)) Idle.write(Idle.act*S.idleAmt); else if(f.pose) Stage.cut=1; } if(f.pose){ if(Cam.view==='full'||Cam.span>.8) Cam.go('full'); else Cam.go(Cam.view); } } if(f.skin){ if(Skin.lacking().length) await Skin.ready(); Char.skin(); } if(f.mat||f.slots) Char.materials(); if(f.stage) await Char.stage(f.env); if(f.lay) this.layout(); }catch(e){ console.error(e); if(/download/.test(e.message)) this.toast('Could not download that. Check your connection.'); } clearTimeout(slow); this.fetching=0; Stage.dirty=true;
    requestAnimationFrame(()=>{ this.busy=false; this.kick(); }); },
  all(){ Tailor.quick=false; this.flags={slots:1,geo:1,skin:1,mat:1,stage:1,env:1,...((this.wasPose||null)!==(S.mhPose||null)?{pose:1}:{}),...((this.wasExpr||null)!==(S.expr||null)?{face:1}:{})}; this.wasPose=S.mhPose; this.wasExpr=S.expr; this.kick(); },
  push(){ const j=JSON.stringify(S); if(this.hist[this.hp]===j) return; this.hist.length=this.hp+1; this.hist.push(j); if(this.hist.length>80) this.hist.shift(); this.hp=this.hist.length-1; this.hb(); },
  hb(){ $('#bUndo').disabled=this.hp<=0; $('#bRedo').disabled=this.hp>=this.hist.length-1; },
  step(d){ const n=this.hp+d; if(n<0||n>=this.hist.length) return; this.hp=n; this.load(JSON.parse(this.hist[n])); this.hb(); },
  load(o){ o=migrate(o); if(o.lf_job) o=Life.mend({...o}); const nm=S.name; Object.assign(S,DEF); for(const k in o) if(k in DEF||k==='name') S[k]=o[k]; if(!('name' in o)) S.name=nm; $('#name').value=S.name||''; this.all(); const y=$('#body').scrollTop, r=this.ready; this.ready=false; this.show(this.tab); this.ready=r; $('#body').scrollTop=y; this.persist(); this.kick(); },
  preset(p){ const lent={}, o={...DEF,...migrate(p.s),name:S.name&&!PRESETS.some(q=>q.who===S.name)?S.name:p.who}; for(const k in META) if(META[k].side&&k in p.s&&!(k+'#r' in p.s)) o[k+'#r']=p.s[k]; for(const t of TABS) if(t.id==='studio') for(const g of t.groups) for(const i of g.items) if(i.k&&i.k!=='env'&&i.k!=='bg'){ const L=this.lent, was=L&&i.k in L&&S[i.k]===L[i.k][0]?L[i.k][1]:S[i.k]; if(i.k in p.s) lent[i.k]=[p.s[i.k],was]; else o[i.k]=was; } this.lent=lent; this.load(o); this.push(); }, // a look that brings its own lighting gives yours back when you pick another
  persist(){ clearTimeout(this.pt); this.pt=setTimeout(()=>{ try{ localStorage.setItem('atelier.current',JSON.stringify(S)); }catch(e){} },300); },
  store(v){ try{ if(v) localStorage.setItem('atelier.saved',JSON.stringify(v)); else return JSON.parse(localStorage.getItem('atelier.saved')||'[]'); }catch(e){ if(v) this.toast('This browser blocked saving. Copy the character code instead.'); } return this.mem=v||this.mem||[]; },
  /* a name that came with a preset or the dice still needs the player's say */
  borrowed(n){ n=(n||'').trim(); if(!n) return true; try{ if(localStorage.getItem('btl.named')===n) return false; }catch(e){} const i=n.indexOf(' '); return PRESETS.some(p=>p.who===n)||NAMES[0].includes(n.slice(0,i))&&NAMES[1].includes(n.slice(i+1)); },
  setOut(){ if(World.busy||World.on) return; const go=n=>{ S.name=n; $('#name').value=n; try{ localStorage.setItem('btl.named',n); }catch(e){} this.persist(); $('#sheet').close(); World.enter(); }; if(!this.borrowed(S.name)){ World.enter(); return; } const old=(S.name||'').trim();
    this.sheet('What is your name?',b=>{ b.append(el('p','','Everyone who walks into the jungle needs a name.')); const f=el('form','namer'), i=el('input'), d=el('button','',svg(I.dice)), k=el('button','start','Begin adventure'); i.type='text'; i.maxLength=28; i.placeholder='Your character\u2019s name'; i.setAttribute('aria-label','Character name'); i.autocomplete='off'; i.spellcheck=false; i.enterKeyHint='go'; d.type='button'; d.setAttribute('aria-label','Suggest a name'); k.type='submit'; k.disabled=true; i.oninput=()=>{ k.disabled=!i.value.trim(); }; d.onclick=()=>{ const p=a=>a[Math.random()*a.length|0]; i.value=p(NAMES[0])+' '+p(NAMES[1]); i.oninput(); }; f.onsubmit=e=>{ e.preventDefault(); const n=i.value.trim(); if(n) go(n); }; f.append(i,d,k); b.append(f); if(old){ const o=el('button','plain'); o.textContent='Keep the name '+old; o.onclick=()=>go(old); b.append(o); } setTimeout(()=>i.focus(),60); }); },
  toast(t){ const x=$('#toast'); x.textContent=t; x.classList.add('on'); clearTimeout(this.tt); this.tt=setTimeout(()=>x.classList.remove('on'),2600); },
  sheet(title,fill){ const d=$('#sheet'), b=$('#sheetBody'); $('#sheetT').textContent=title; b.innerHTML=''; fill(b); $('#sheetX').innerHTML=svg(I.x,20); $('#sheetX').onclick=()=>d.close(); d.onclick=e=>{ if(e.target===d&&!this.held) d.close(); }; if(!d.open) d.showModal(); d.focus(); },
  /* keep the pose cards in step with the pose */
  posed(){ document.querySelectorAll('.card').forEach(b=>{ if('_pose' in b) b.setAttribute('aria-pressed',b._pose===(S[b._lib]||null)); }); },
  tip(){ try{ if(localStorage.getItem('atelier.dice')) return; localStorage.setItem('atelier.dice','1'); }catch(e){ if(this.tipped) return; this.tipped=1; } this.toast('Hold the dice to change only one part'); },
  menuDice(){ this.sheet('Randomize',b=>{ const w=el('div','big'); [['Everything',()=>randomize('all')],['Face only',()=>randomize('face')],['Body only',()=>randomize('body')],['Hair and colors',()=>randomize('style')],['Outfit',()=>randomize('outfit')],['Pose',()=>randomize('pose')],['Expression',()=>randomize('expression')],['Personality',()=>randomize('mind')],['Life and job',()=>randomize('life')],['Name',()=>randomize('name')]].forEach(([l,f])=>{ const x=el('button','wide',l); x.onclick=()=>{ f(); $('#sheet').close(); }; w.append(x); }); const t=el('label','tog','<span>Fantasy range<small>Doubles every shape slider for exaggerated characters</small></span>'); const i=el('input'); i.type='checkbox'; i.checked=!!EXTRA.wild; i.onchange=()=>{ EXTRA.wild=i.checked; S.wild=i.checked; this.flags.geo=1; this.kick(); }; t.append(i); b.append(w,t); }); },
  code(){ const o={}; for(const k in S) if(S[k]!==DEF[k]) o[k]=S[k]; return btoa(unescape(encodeURIComponent(JSON.stringify(o)))); },
  saves(){ this.sheet('Characters',b=>{ const L=this.store(), g=el('div','slots'); const add=el('button','wide pri','Save this character'); add.onclick=async()=>{ const t=await this.shot(240,320,3); L.unshift({n:S.name||'Unnamed',s:JSON.stringify(S),t}); if(L.length>24) L.pop(); this.store(L); this.toast('Saved '+(S.name||'character')); this.saves(); };
      L.forEach((c,i)=>{ const d=el('div','slot'); const im=el('img'); im.src=c.t; im.alt=''; const n=el('button','nm'); n.append(im,document.createTextNode(c.n)); n.onclick=()=>{ this.load(JSON.parse(c.s)); this.push(); $('#sheet').close(); }; const x=el('button','del',svg(I.x,16)); x.setAttribute('aria-label','Delete '+c.n); x.onclick=()=>{ if(x.dataset.sure){ L.splice(i,1); this.store(L); this.saves(); } else { x.dataset.sure=1; x.textContent='Delete?'; } }; const k=el('label','cast','<input type="checkbox"><span>In scenes</span>'), kb=k.firstChild; kb.checked=!!c.in; kb.setAttribute('aria-label','Include '+c.n+' in the scenes'); kb.onchange=()=>{ if(kb.checked&&L.filter(q=>q.in).length>=Cast.max){ kb.checked=false; this.toast('Up to '+Cast.max+' characters can join'); return; } c.in=kb.checked?1:0; this.store(L); this.toast(kb.checked?c.n+' will be at the yoga class and the campfire':c.n+' stays home'); }; const rl=el('select'); rl.setAttribute('aria-label','What '+c.n+' is to you'); for(const [v,l] of [['','Relationship'],...Cast.RELS]) rl.append(new Option(l,v)); rl.value=c.rel||''; const tint=()=>rl.classList.toggle('sig',Cast.SIG.test(c.rel||'')); tint(); rl.onchange=()=>{ const v=rl.value; c.rel=v||undefined; if(Cast.SIG.test(v)&&!c.in){ if(L.filter(q=>q.in).length<Cast.max){ c.in=1; kb.checked=true; } } this.store(L); tint(); this.toast(Cast.SIG.test(v)?c.n+' will always be at your camp':v?c.n+' is your '+v:c.n+' is just '+c.n); }; d.append(n,x,k,rl); g.append(d); }); if(L.length) g.append(el('p','','Tick "In scenes" to meet your saved characters at the yoga class and, in the evening, at your campfire. A girlfriend, boyfriend, partner, wife or husband is at your camp day and night.'));
      if(!L.length) g.append(el('p','','Nothing saved yet. Your current character is remembered on this device automatically.'));
      const ta=el('textarea'); ta.placeholder='Paste a character code here'; ta.rows=2; ta.setAttribute('aria-label','Character code'); const cp=el('button','wide','Copy character code'); cp.onclick=()=>{ const t=this.code(); navigator.clipboard?.writeText(t).then(()=>this.toast('Code copied'),()=>{ ta.value=t; ta.select(); this.toast('Select and copy the code'); }); }; const ld=el('button','wide','Load code'); ld.onclick=()=>{ try{ const o=JSON.parse(decodeURIComponent(escape(atob(ta.value.trim())))); this.load(o); this.push(); $('#sheet').close(); }catch(e){ this.toast('That code could not be read'); } };
      b.append(el('p','ver','Born To Live, version '+VERSION)); const cr=el('details','cred','<summary>Asset credits</summary><p>Body, sculpt targets, skins, clothes and most hair: MakeHuman Community and contributors, CC0. Brow and lash strands and muscle maps: Mindfront, CC0. Mesh simplification: meshoptimizer by Arseny Kapoulkine, MIT. Pompadour, Spiked, Curly puff, Shaggy, Side sweep, Long waves, Flowing and Loose layers hair: Elvaerwyn, CC BY, texture recolored. Sports top, Briefs, Lace balconette, Lace briefs, Brazilian, Bandeau and Frill bikinis: punkduck, CC BY 3.0, textures resized. Tall boots: culturalibre, CC BY, recolored. Poses: MakeHuman and its community, CC0, by Anrico, blindsaypatten, callharvey3d, culturalibre, DredNicolson, Elvaerwyn, gpedroso, gschabau, Henny, jjones, joachip, milkman, Mindfront, punkduck, sohh, spreadcore, sweetan008, wolgade, xhado84, DaMaster, do_rich, mr_tawan, Neoflip, raygman, Sandy and Talavil. Expressions: MakeHuman, CC0. Newer hair, irises and Viking set: Elvaerwyn, punkduck, Rehman Polanski and the MakeHuman community, CC0. Environments: Poly Haven, CC0. Rendering: three.js, MIT.</p>');
      b.append(add,g,cp,ta,ld,cr); }); },
  async shot(w,h,n,free){ // render off the live canvas at any size
    Glide.stop();
    const o=[Stage.w,Stage.h,Stage.full,Stage.ox,Stage.oy,Stage.scale], c=Stage.cam, asp=c.aspect, d=Cam.d, cv=Stage.r.domElement; const k=UI.H/UI.free().h; this.shooting=true; Stage.frame(1); const still=document.createElement('canvas'); still.width=cv.width; still.height=cv.height; still.getContext('2d').drawImage(cv,0,0); still.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:0;pointer-events:none'; cv.after(still); /* hold the picture while the camera works */ Idle.blink.v=0; Idle.write(Idle.act*S.idleAmt); Stage.ox=Stage.oy=0; Stage.size(w,h,1); c.aspect=w/h; Cam.d=d/k*Math.max(1,(UI.free().w/UI.free().h)/(w/h)*(Cam.view==='full'?.62:1)); Cam.apply(); c.updateProjectionMatrix(); Stage.still=0; for(let i=0;i<n;i++){ Stage.frame(); if(i%4===3) await tick(); } Stage.frame(); const u=await new Promise(r=>cv.toBlob(b=>{ const f=new FileReader(); f.onload=()=>r(f.result); f.readAsDataURL(b); },w<400?'image/webp':'image/png',.8)); Cam.d=d; [Stage.ox,Stage.oy]=[o[3],o[4]]; Stage.size(o[0],o[1],o[2],o[5]); c.aspect=asp; Cam.apply(); c.updateProjectionMatrix(); Stage.frame(2); this.shooting=false; requestAnimationFrame(()=>requestAnimationFrame(()=>still.remove())); return u; },
  async photo(){ this.toast('Developing photo'); await tick(); const u=await this.shot(1080,1440,24); this.sheet(S.name||'Portrait',b=>{ const im=el('img','photo'); const bs=atob(u.split(',')[1]), bin=new Blob([Uint8Array.from(bs,q=>q.charCodeAt(0))],{type:'image/png'}); im.src=u; im.alt='Photo of '+(S.name||'your character'); const p=el('p','','Press and hold the photo to save it.'); b.append(im,p); const a=el('a','wide pri','Download PNG'); a.href=u; a.download=(S.name||'character').replace(/[^\w -]/g,'')+'.png'; if(self===top) b.append(a); else window.claude?.use?.('downloads').then(d=>{ if(!d) return; const x=el('button','wide pri','Download PNG'); x.onclick=()=>d.save({filename:a.download,data:bin}).then(()=>this.toast('Photo saved'),()=>this.toast('Photo not saved')); b.append(x); }).catch(()=>{}); }); },
  /* One stick: a light push walks, all the way runs, and the direction is the way you see it on screen.
     It comes up under the finger wherever the lower part of the character view is touched, and rests at the right between touches. */
  stick(){ const b=$('#stick'), k=b.querySelector('i'), st=Move.stick; let id=null,cx=0,cy=0,far=0;
    const rest=()=>{ st.mag=0; k.style.transform=''; b.classList.remove('on','run'); b.style.left=b.style.top=b.style.right=b.style.bottom=''; id=null; };
    this.pad={ get id(){ return id; }, get far(){ return far; },
      /* the lower part of the visible view; a mouse uses the resting stick itself, so dragging elsewhere still turns the camera */
      hit:e=>{ if(id!==null||World.still()) return false; if(e.pointerType==='mouse'){ const r=b.getBoundingClientRect(); return e.button===0&&Math.hypot(e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2)<r.width/2; }
        const p=$('#panel').getBoundingClientRect(), wide=this.W>this.H, bot=wide||World.on?this.H:p.top, right=wide?this.W-p.width:this.W, h=World.on?clamp(bot*.2,146,184):Math.min(bot*.55,Math.max(140,(bot-50)*.38)); return e.clientX<right&&e.clientY>bot-h&&e.clientY<bot; },
      down:e=>{ id=e.pointerId; far=0; cx=e.clientX; cy=e.clientY; const r=b.offsetWidth/2; if(e.pointerType==='mouse'){ const q=b.getBoundingClientRect(); cx=q.left+r; cy=q.top+r; } b.style.right=b.style.bottom='auto'; b.style.left=cx-r+'px'; b.style.top=cy-r+'px'; b.classList.add('on'); Idle.hold=0; this.pad.move(e); },
      move:e=>{ const R=b.offsetWidth*.36, x=e.clientX-cx,y=e.clientY-cy,d=Math.hypot(x,y),q=Math.min(d,R); far=Math.max(far,d); st.x=d?x/d:0; st.y=d?y/d:0; st.mag=q/R; k.style.transform=`translate(${st.x*q}px,${st.y*q}px)`; b.classList.toggle('run',st.mag>.8); },
      up:rest };
    const D=new Set(), W=Move.keys, upd=()=>{ const x=D.has('KeyD')-D.has('KeyA'), y=D.has('KeyS')-D.has('KeyW'), l=Math.hypot(x,y); W.x=l?x/l:0; W.y=l?y/l:0; W.mag=l?(D.has('ShiftLeft')||D.has('ShiftRight')?1:.55):0; };
    addEventListener('keydown',e=>{ if(/INPUT|TEXTAREA/.test(document.activeElement?.tagName)||e.ctrlKey||e.metaKey||!/^(Key[WASD]|Shift(Left|Right))$/.test(e.code)) return; D.add(e.code); upd(); }); addEventListener('keyup',e=>{ if(D.delete(e.code)) upd(); });
    addEventListener('blur',()=>{ D.clear(); upd(); if(id!==null) rest(); }); },
  gestures(){ const c=$('#view'), P=new Map(); let last=null,tap=0,moved=0;
    const mid=()=>{ const a=[...P.values()]; return {x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}; };
    const pan=(dx,dy)=>{ if(World.on) return; const k=2*Math.tan(S.fov*Math.PI/360)*Cam.d/this.H, t=Cam.t; t.x-=dx*k*Math.cos(Cam.th); t.z+=dx*k*Math.sin(Cam.th); t.y=clamp(t.y+dy*k,-.1,2.4); t.x=clamp(t.x,-1,1); t.z=clamp(t.z,-1,1); };
    const zoom=f=>{ Cam.t.d=World.on?clamp(Cam.t.d*f,1.5,9):clamp(Cam.t.d*f,.18,48); };
    const J=this.pad; let at=0, first=null; // when the latest single finger landed, and where the stick's finger is
    c.addEventListener('pointerdown',e=>{ if(World.cine){ World.cine.skip=1; return; } c.setPointerCapture(e.pointerId); document.activeElement?.blur?.(); const now=e.timeStamp, quick=now-at<260;
      // two fingers landing together are a pinch, wherever they land
      if(J.id!==null&&quick&&J.far<14&&first){ P.set(J.id,first); J.up(); }
      else if(J.hit(e)&&!(P.size&&quick)){ at=now; first={x:e.clientX,y:e.clientY}; J.down(e); return; }
      if(!P.size) at=now; P.set(e.pointerId,{x:e.clientX,y:e.clientY}); moved=0; last=P.size===2?mid():null; });
    c.addEventListener('pointermove',e=>{ if(e.pointerId===J.id){ first={x:e.clientX,y:e.clientY}; J.move(e); return; } const p=P.get(e.pointerId); if(!p) return; const dx=e.clientX-p.x,dy=e.clientY-p.y; p.x=e.clientX;p.y=e.clientY; moved+=Math.abs(dx)+Math.abs(dy);
      if(P.size===1){ if(e.shiftKey||e.buttons===2) pan(dx,dy); else { Cam.t.th-=dx*.0085; Cam.t.ph=World.on?clamp(Cam.t.ph+dy*.006,Fly.on?-1.15:-.32,Fly.on?1.35:1.1):clamp(Cam.t.ph+dy*.006,-.5,1.35); World.drag=performance.now(); } } else if(P.size===2){ const n=mid(); if(last){ zoom(last.d/Math.max(10,n.d)); pan(n.x-last.x,n.y-last.y); } last=n; } Cam.move(); });
    const up=e=>{ if(e.pointerId===J.id){ moved=J.far; J.up(); if(e.type!=='pointerup'||e.timeStamp-at>300) return; } else if(!P.delete(e.pointerId)) return; last=null; if(moved<8){ if(World.on){ World.pick(e.clientX,e.clientY); return; } const n=Date.now(); if(n-tap<320){ Cam.go(Cam.span>1?'face':'full'); tap=0; } else tap=n; } };
    c.addEventListener('pointerup',up); c.addEventListener('pointercancel',up); c.addEventListener('lostpointercapture',e=>{ if(e.pointerId===J.id) J.up(); }); c.addEventListener('contextmenu',e=>e.preventDefault()); c.addEventListener('wheel',e=>{ e.preventDefault(); zoom(Math.exp(e.deltaY*.0012)); Cam.move(); },{passive:false});
    addEventListener('keydown',e=>{ if(/INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return; const k=e.key; if(World.cine){ World.cine.skip=1; return; } World.drag=performance.now(); if(k==='ArrowLeft') Cam.t.th-=.2; else if(k==='ArrowRight') Cam.t.th+=.2; else if(k==='+'||k==='=') zoom(.88); else if(k==='-') zoom(1.14); else if((e.ctrlKey||e.metaKey)&&k==='z'&&!World.on){ this.step(e.shiftKey?1:-1); return; } else return; Cam.move(); });
  }
};
const POSES={Relaxed:{armDown:.82,armFwd:-.08,elbow:-.24,twistArm:.3,fingers:.16,stance:-.28},'Hero':{armDown:.42,armFwd:-.05,elbow:.34,twistArm:.4,fingers:.85,stance:.55},'A-pose':{armDown:0,armFwd:0,elbow:0,twistArm:0,fingers:0,stance:0},'T-pose':{armDown:-1,armFwd:0,elbow:0,twistArm:0,fingers:0,stance:0},'Offering':{armDown:.62,armFwd:.35,elbow:.62,twistArm:-.9,fingers:.2,stance:-.3},'Fists':{armDown:.6,armFwd:.5,elbow:.95,twistArm:.3,fingers:1,stance:.3}};
const VERSION='3.2.7';
const PRESETS=[
 {n:'Wanderer',who:'Mara Quill',s:{top:'T-shirt',topTint:'#2e5a4a',topAmt:.85}},
 {n:'Viking',who:'Torvald Ash',s:{gender:1,age:44,height:.72,muscle:.86,weight:.62,african:0,asian:0,caucasian:1,'chin-bones':.4,'nose-hump':.3,hair:'Viking braid',hairRoot:'#7a4e2a',hairTip:'#a0713f',beard:'Viking beard',stache:'Moustache',stubble:.6,brow:'Bold',tone:'#dba686',redness:.6,irisPhoto:'Light blue',irisIn:'#8fb3cf',irisOut:'#3f6f8f',tatType:1,tatOp:.75,top:'Mail tunic',bottom:'Leather breeches',shoes:'Viking boots',scar:.6,muscleDef:.9,lipOp:0,linerOp:0,blushOp:0,scalp:.8}},
 {n:'Elder',who:'Tomas Okoro',s:{gender:1,age:78,weight:.42,muscle:.4,african:1,asian:0,caucasian:0,tone:'#5b3726',grey:.95,hair:'Crew',beard:'Full beard',stubble:.5,wrinkles:1.4,'head-age':.4,glasses:'Round',outfit:'Suit and tie',shoes:'Leather shoes',irisIn:'#5a3a22',irisOut:'#2a170d',lipOp:0,linerOp:0,blushOp:0,eyeDark:.4,brow:'Bold'}},
 {n:'Athlete',who:'Zuri Adeyemi',s:{gender:.12,age:25,height:.62,muscle:.85,weight:.4,african:1,asian:0,caucasian:0,tone:'#74472f',hair:'Ponytail',hairRoot:'#0d0b0b',hairTip:'#1d1410',outfit:'Activewear',outfitTint:'#b8623a',outfitAmt:1,shoes:'Trainers',muscleDef:1.1,oil:.5,irisIn:'#6b3f1c',irisOut:'#1c0f08',lipOp:.2,lipC:'#7c2b2f',brow:'Natural'}},
 {n:"Juno",who:"Juno Ashdown",s:{"ht":65,"muscle":0.5,"weight":2.189,"prop":0.53,"african":0,"asian":0,"caucasian":1,"torso-vshape":0.15,"torso-scale-horiz":-0.08,"torso-muscle-pectoral":0.32,"torso-muscle-dorsi":0.1,"measure-frontchest-dist":0.06,"cup":1.0125,"measure-bust-circ":0.39,"measure-waist-circ":0.06,"stomach-tone":-0.21,"stomach-pregnant":0.26,"hip-waist":0.18,"measure-waisttohip-dist":-0.04,"stomach-navel:down:up":0.13,"stomach-navel:in:out":-0.05,"measure-hips-circ":0.3,"hip-scale-horiz":0.4,"hip-scale-depth":0.49,"hip-scale-vert":0.23,"buttocks-volume":2.4825,"pelvis-tone":0.22,"l-upperarm-muscle":0.2,"l-upperarm-muscle#r":0.2,"l-upperarm-shoulder-muscle":0.44,"l-upperarm-shoulder-muscle#r":0.44,"l-upperarm-fat":0.5,"l-upperarm-fat#r":0.5,"l-upperarm-scale-horiz":0.17,"l-upperarm-scale-horiz#r":0.17,"l-lowerarm-muscle":-0.2,"l-lowerarm-muscle#r":-0.2,"measure-wrist-circ":0.74,"l-hand-scale":0.23,"l-hand-scale#r":0.23,"l-upperleg-muscle":0.21,"l-upperleg-muscle#r":0.21,"l-upperleg-scale-horiz":0.56,"l-upperleg-scale-horiz#r":0.56,"l-lowerleg-muscle":0.36,"l-lowerleg-muscle#r":0.36,"measure-ankle-circ":0.27,"l-foot-scale":0.54,"l-foot-scale#r":0.54,"head-scale-horiz":0.43,"head-fat":0.71,"head-age":0.12,"head-oval":0.065,"head-round":0.09,"forehead-scale-vert":0.05,"l-cheek-bones":0.26,"l-cheek-bones#r":0.26,"chin-bones":0.35,"measure-neck-circ":0.47,"neck-scale-horiz":0.43,"x-mouth-corner-puller":0.34,"hair":"Flowing","outfit":"Kimono","top":null,"topTint":"#2e5a4a","topAmt":0.85,"bottom":null,"bra":"Everyday bra","briefTint":"#5d6b3a","briefAmt":0.9,"lightRot":-3.14,"rimI":1.62,"softness":0.11,"fog":0,"bgBlur":0.995,"fov":50,"vig":0.625,"sharp":0.46,"sat":0.968}},
 {n:"Mara",who:"Mara Quill",s:{"ht":65,"cup":0.69,"measure-waist-circ":-0.25,"measure-hips-circ":0.26,"hip-scale-horiz":0.13,"buttocks-volume":1.1175,"l-upperarm-muscle":0.2,"l-upperarm-muscle#r":0.2,"l-upperleg-muscle":0.17,"l-upperleg-muscle#r":0.17,"l-eye-scale":1,"l-eye-scale#r":1,"l-eye-trans:in:out":1,"l-eye-trans:in:out#r":1,"l-eye-trans:down:up":-0.88,"l-eye-trans:down:up#r":-0.88,"l-eye-height2":1,"l-eye-height2#r":1,"l-eye-height1":1,"l-eye-height1#r":1,"l-eye-height3":1,"l-eye-height3#r":1,"l-eye-corner1":1,"l-eye-corner1#r":1,"l-eye-corner2":-0.33,"l-eye-corner2#r":-0.33,"l-eye-push1":0.79,"l-eye-push1#r":0.79,"l-eye-push2":1,"l-eye-push2#r":1,"l-eye-eyefold:down:up":1,"l-eye-eyefold:down:up#r":1,"l-eye-eyefold:concave:convex":0.96,"l-eye-eyefold:concave:convex#r":0.96,"l-eye-epicanthus":-0.6,"l-eye-epicanthus#r":-0.6,"l-eye-bag:decr:incr":1,"l-eye-bag:decr:incr#r":1,"l-eye-bag-height":1,"l-eye-bag-height#r":1,"nose-scale-vert":-0.31,"nose-scale-horiz":1,"nose-scale-depth":1,"nose-volume":1,"nose-trans:down:up":0.32,"nose-trans:in:out":-0.08,"nose-hump":0.39,"nose-curve":0.54,"nose-greek":0.11,"nose-width1":-0.39,"nose-width2":-0.32,"nose-width3":-0.55,"nose-compression":-0.69,"nose-point":0.75,"nose-point-width":0.33,"nose-base":-0.24,"nose-flaring":0.96,"+jujube_nostril_deepen":0.23,"+mindfront_nose_alar_crease":0.09,"mouth-scale-horiz":0.91,"mouth-scale-vert":0.72,"mouth-scale-depth":-0.8,"mouth-trans:down:up":-0.07,"mouth-angles":-0.28,"mouth-trans:in:out":-0.46,"mouth-upperlip-volume":-0.49,"mouth-upperlip-height":0.15,"mouth-upperlip-width":0.21,"mouth-upperlip-ext":0.62,"mouth-cupidsbow":0.79,"mouth-lowerlip-volume":0.46,"mouth-lowerlip-ext":0.27,"mouth-dimples":0.95,"mouth-laugh-lines":0.79,"teethTone":0.47,"l-ear-scale":0.13,"l-ear-scale#r":0.13,"hair":"Flowing","hairBlend":0.19,"hairVol":0.4225,"hairLen":-0.104,"tone":"#c08560","top":null,"topTint":"#2e5a4a","topAmt":0.85,"bottom":"Leggings","pack":"Trail pack","shoes":"Trainers"}},
 {n:'Trail Rider',who:'Dakota Vance',s:{"age":27,"ht":69,"muscle":0.66,"weight":0.44,"prop":0.72,"african":0.12,"asian":0.18,"caucasian":0.7,"cup":0.36,"head-oval":0.35,"head-scale-vert":0.12,"forehead-scale-vert":0.1,"l-cheek-bones":0.42,"chin-width":0.18,"chin-prominent":0.2,"chin-bones":0.2,"l-eye-scale":0.12,"l-eye-corner1":0.25,"nose-hump":0.14,"nose-point":0.2,"nose-width2":-0.12,"mouth-scale-horiz":0.22,"mouth-lowerlip-volume":0.22,"mouth-angles":0.12,"l-upperarm-muscle":0.18,"l-upperleg-muscle":0.24,"l-lowerleg-muscle":0.2,"hair":"Braid","hairRoot":"#4a2314","hairTip":"#8f4a26","hairBlend":0.6,"brow":"Natural","tone":"#d9a07a","freckles":0.6,"freckleSize":0.35,"redness":0.02,"tan":0.15,"irisIn":"#8a5a2a","irisOut":"#3f2412","lipOp":0,"linerOp":0.15,"blushOp":0,"shadowOp":0,"top":"Dirt bike tee","topTint":"#141417","topAmt":0.85,"bottom":"Cutoff shorts","bottomTint":"#5d86ad","bottomAmt":0.45,"shoes":"Cowgirl boots","band":1,"bandC":"#1f8a86"}},
 {n:'Night muse',who:'Vesper Lane',s:{gender:0,age:29,african:.1,asian:.5,caucasian:.4,tone:'#ecc1a3',warmth:-.3,hair:'Fringe bob',hairRoot:'#0d0b0b',hairTip:'#6d2f86',hairBlend:.7,lipC:'#5a1020',lipOp:.85,lipGloss:.8,shadowC:'#5a2f7a',shadowOp:.6,linerOp:.95,lash:'Dramatic',brow:'Angled',nails:'Long',nailC:'#171314',outfit:'Halter gown',outfitTint:'#25182c',outfitAmt:1,shoes:'Ballet flats',shoesTint:'#171314',shoesAmt:1,'mouth-upperlip-volume':.4,'mouth-lowerlip-volume':.4,env:1,bg:'#6f2f2f'}},
 {n:'Tony',who:'Tony',s:{gender:1,age:43,ht:71,muscle:.62,weight:.52,african:0,asian:0,caucasian:1,prop:.7,tone:'#dfb196',redness:.75,warmth:.12,contrast:1.35,pores:.9,wrinkles:1.8,creases:1.2,'head-age':.6,moles:0,hair:null,hairRoot:'#41392c',hairTip:'#9c7850',scalp:1.35,grey:.08,beard:'Full beard',stache:'Moustache',beardTint:1,beardC:'#94603c',beardLen:.12,stubble:.85,stubbleCover:.9,brow:'Straight',browTint:1,browC:'#8f6a45','head-scale-vert':-.3,'head-scale-horiz':.15,'head-square':.2,'head-round':.15,'forehead-scale-vert':-.15,'eyebrows-trans:backward:forward':.45,'eyebrows-trans:down:up':-.25,'l-eye-scale':-.25,'l-eye-height2':-.3,'l-eye-eyefold-angle':-.3,'l-eye-corner2':-.15,'l-eye-bag:decr:incr':.3,'nose-scale-vert':.2,'nose-scale-horiz':.25,'nose-point-width':.35,'nose-greek':.2,'nose-scale-depth':.2,'l-cheek-bones':.3,'chin-bones':.35,'chin-width':.25,'l-ear-wing':.35,'l-ear-scale':.2,'mouth-upperlip-volume':-.3,'mouth-laugh-lines':.6,'x-mouth-corner-puller':.35,'neck-scale-horiz':.25,irisIn:'#7a6d50',irisOut:'#37332a',lipOp:0,linerOp:0,blushOp:0,shadowOp:0,top:'Riding jacket',bottom:'Cargo pants',shoes:'Ankle boots'}}
];
const NAMES=[['Ada','Bram','Cleo','Dario','Elin','Faye','Goran','Hana','Idris','Juno','Kaito','Leona','Milo','Nadia','Orin','Petra','Quinn','Rafa','Suri','Tess','Uma','Viggo','Wren','Yara','Zane'],['Ashdown','Bellweather','Castellan','Dray','Everhart','Falk','Greaves','Holloway','Ito','Jarrow','Kestrel','Lindqvist','Marsh','Nightingale','Okafor','Pryce','Reyes','Sorrel','Thorne','Vance','Whitlock']];
const rnd=Math.random, gs=()=>(rnd()+rnd()+rnd()-1.5)/1.5, pick=a=>a[rnd()*a.length|0];
function randomize(w){
  const all=w==='all', lab=c=>Pack.H.assets.filter(e=>e.c===c).map(e=>e.l), keys=[];
  const mo=(tabs,k)=>{ for(const t of TABS) if(tabs.includes(t.id)) for(const g of t.groups) if(!/xpression/.test(g.t)) for(const it of g.items) if(it.type==='morph'){ if(/pregnant|trans:in:out|navel|valgus/.test(it.k)) continue; let v=rnd()<.6?gs()*k:0; if(!resolve(it.k)[0]) v=rnd()<.2?rnd()*k*.7:0; S[it.k]=v; if(it.side) S[it.k+'#r']=clamp(v+gs()*.04,-1,1); } };
  if(all||w==='body'){ S.gender=clamp(rnd()<.5?rnd()*.2:.8+rnd()*.2,0,1); S.age=20+Math.floor(Math.pow(rnd(),1.7)*60); S.ht=Math.round(lerp(65,70,S.gender)+gs()*7); S.muscle=clamp(.55+gs()*.4,0,1); S.weight=clamp(.46+gs()*.38,0,1); S.prop=.5+rnd()*.5; S.cup=clamp(.45+gs()*.4,0,1); mo(['body'],.4); }
  if(all||w==='face'){ const a=[rnd()**3,rnd()**3,rnd()**3], t=a[0]+a[1]+a[2]; S.african=a[0]/t;S.asian=a[1]/t;S.caucasian=a[2]/t; mo(['face','eyes','nose','mouth','ears'],.62); S['head-age']=0; S['l-ear-shape-pointed']=S['l-ear-shape-pointed#r']=0; if(all){ const l=[lerp(.82,.3,S.african),lerp(.6,.18,S.african),lerp(.46,.12,S.african)], q=1+gs()*.16; S.tone='#'+new THREE.Color().setRGB(clamp(l[0]*q,.1,.95),clamp(l[1]*q,.07,.85),clamp(l[2]*q,.05,.8),THREE.SRGBColorSpace).getHexString(); S.freckles=rnd()<.25?rnd():0; S.moles=rnd()*.4; } }
  const masc=S.gender>.5;
  if(all||w==='style'){ S.hair=rnd()<.06?null:pick(masc?['Cropped','Tousled','Side part','Crew','Pompadour','Spiked','Afro','Top bun','Bob','Ponytail']:lab('hair')); const q=pick(HAIRS.slice(0,S.african>.6?4:12)); S.hairRoot=q; S.hairTip=rnd()<.6?q:pick(HAIRS); S.streakA=rnd()<.15?rnd()*.7:0; S.grey=S.age>50?rnd():0; S.brow=pick(masc?['Natural','Straight','Bold']:lab('brow')); S.irisPhoto=rnd()<.25?pick(Irises.list.filter(x=>!/rainbow|spark|opal/.test(x.l))).k:null; S.lash='Natural'; S.beard=masc&&rnd()<.35?pick(lab('beard')):null; S.stache=masc&&rnd()<.2?'Moustache':null; S.stubble=masc?rnd()*rnd():0; const ir=[['#8a5a2a','#3f2412'],['#6b3f1c','#1c0f08'],['#8a8a3a','#33502f'],['#4f7a45','#1f4f3c'],['#6fa0c5','#1f3f73'],['#9a9da0','#5b6066']]; [S.irisIn,S.irisOut]=S.african>.5?ir[rnd()*2|0]:pick(ir); if(!masc&&rnd()<.5){ S.lipC=pick(PAINTS); S.lipOp=rnd()*.8; S.shadowC=pick(PAINTS); S.shadowOp=rnd()*.5; S.linerOp=rnd(); } else { S.lipOp=0; S.shadowOp=0; S.linerOp=masc?0:.3; } if(masc) S.blushOp=0; }
  if(all||w==='outfit'){ const both=['Racing suit','Mechanic coveralls','Flight suit','Tracksuit','Hero suit','Camo hunting suit'], fem=[...both,'Tee and jeans','Activewear','Blouse and skirt','Tailored suit','Shift dress','Full-skirt dress','Halter gown','Kimono','Skinsuit','Sci-fi armor'], man=[...both,'Shirt and jeans','Jacket and jeans','Dungarees','Suit and tie','Dinner jacket','Monk robe','Cyborg suit','Sci-fi armor']; S.outfit=rnd()<.6?pick(masc?man:fem):null; S.swim=null; const F=['Crop top','Off-shoulder top','Tube top','Camisole','Bodice','Tank top']; S.top=pick(lab('top').filter(x=>x!=='Mail tunic'||masc).filter(x=>!masc||!F.includes(x))); S.pack=rnd()<.3?pick(lab('pack')):null; for(const n of ['top','bottom','outfit']){ S[n+'Pat']=rnd()<.14?2+(rnd()*9|0):0; S[n+'C2']=pick(CLOTHC); } S.bottom=pick(lab('bottom').filter(x=>!masc||!/^(Hot shorts|Capri)/.test(x))); S.shoes=pick(lab('shoes')); S.hat=rnd()<.2?pick(['Fedora','Newsboy cap','Cloche','Beanie','Baseball cap','Cowboy hat','Bucket hat','Crown']):null; S.mask=rnd()<.09?pick(lab('mask')):null; S.wings=!S.pack&&rnd()<.05?pick(lab('wings')):null; S.tail=rnd()<.05?pick(lab('tail')):null; S.aear=!S.hat&&rnd()<.06?pick(lab('aear')):null; for(const n of ['hat','mask','wings','tail','aear']) S[n+'Amt']=0; S.maskPat=0; S.glasses=rnd()<.18?pick(lab('glasses')):null; for(const n of ['outfit','top','bottom','shoes','hat','pack']){ S[n+'Amt']=rnd()<.55?.85:0; S[n+'Tint']=pick(CLOTHC); } }
  if(all||w==='name'){ S.name=pick(NAMES[0])+' '+pick(NAMES[1]); }
  if(all||w==='mind') Mind.roll(); if(all||w==='life'){ Life.roll(S); Gear.roll(); }
  if(all||w==='expression') { S.expr=w==='expression'||rnd()<.45?pick(Faces.list.filter(f=>all?/smile|sceptical|attention|determination01/.test(f.k):1)).k:null; S.exprAmt=1; }
  if(all||w==='pose') S.mhPose=w==='pose'||rnd()<.35?pick(Poses.list.filter(p=>p.c!=='Reference'&&(w==='pose'||p.c==='Standing'))).k:null;
  UI.load({...S}); UI.push();
}

/* ============================================================
   JUNGLE: the world behind "Begin adventure". The character stays at the centre and an endless
   rainforest is laid out around them, always the same at the same place. Plants, terrain, stream,
   mist and light have shaders of their own; the studio's key light becomes the sun, so the
   character is lit through the very same leaves as the forest.
   ============================================================ */
const World={
  on:false, pos:{x:0,z:0}, gy:0, cam:{}, cine:null, t:0, lit:1, CELL:6, LAT:.8,
  /* ---- numbers that are the same for everyone, everywhere */
  h(a,b,k){ let n=Math.imul(a|0,1597334677)^Math.imul(b|0,3812015801|0)^Math.imul(k|0,2798796415|0); n^=n>>>15; n=Math.imul(n,2246822519|0); n^=n>>>13; n=Math.imul(n,3266489917|0); n^=n>>>16; return (n>>>0)/4294967296; },
  n(x,z,k){ const i=Math.floor(x),j=Math.floor(z); let u=x-i,v=z-j; u=u*u*(3-2*u); v=v*v*(3-2*v); return lerp(lerp(this.h(i,j,k),this.h(i+1,j,k),u),lerp(this.h(i,j+1,k),this.h(i+1,j+1,k),u),v); },
  rng(a,b,k){ let i=0; const f=()=>this.h(a*7919+i++,b,k); f.at=n=>{ i=n*4096; }; return f; },
  ss(a,b,x){ x=clamp((x-a)/(b-a),0,1); return x*x*(3-2*x); },
  /* ---- the lie of the land: a broad river winds down a valley between mountains. The trail keeps to one side of it,
     climbing to open lookouts and coming back down to the bank, with a brook tumbling alongside. */
  trail(z){ return 5*Math.sin(z*.045)+9*Math.sin(z*.0173+1.3)+1.2*Math.sin(z*.11+.5)-9.25+46*Math.sin(z*.0071); },
  climb(z){ return .5+.5*Math.cos((z+40)*.020944); },                       // 1 at a lookout, 0 down by the river
  rl(z){ return -.012*z; },                                                  // the river's surface
  th(z){ return this.rl(z)+1.5+24*this.climb(z)+.5*Math.sin(z*.13); },      // the trail's height
  river(z){ return this.trail(z)-29-50*this.climb(z)-7*Math.sin(z*.021+2); },
  rw(z){ return 14+3.5*Math.sin(z*.017); },
  brook(z){ const c=this.climb(z); return this.ss(.05,.17,c)*this.ss(.97,.86,c); }, // it rises near the top and is lost in the river
  stream(z){ return this.trail(z)+6.3*Math.tanh(2.6*Math.cos(z*.02+.9))+.8*Math.sin(z*.23); },
  sill(i){ return Math.min(this.th(12*i),this.th(12*i+12))-.42; },
  level(z){ const u=z/12,i=Math.floor(u); return lerp(this.sill(i),this.sill(i+1),this.ss(.94,1,u-i)); },
  bank(z){ return 1.45+.6*this.n(z*.2,0,3); },
  /* mountains: ridges within ridges */
  peaks(x,z){ const wx=x+130*(this.n(x*.0031,z*.0031,58)-.5), wz=z+130*(this.n(x*.0031,z*.0031,59)-.5); let a=0,f=.0029,w=1,t=0,p=1; for(let k=0;k<4;k++){ const c=.80,s=.60, u=wx*(k&1?c:1)+wz*(k&1?s:0), q=wz*(k&1?c:1)-wx*(k&1?s:0), b=this.n(u*f+k*7.3,q*f-k*3.1,60+k)*2-1; let v=1-Math.sqrt(b*b+.05); v=v*v*(k?p:1); a+=v*w; t+=w; p=Math.min(1,v*1.5); w*=.5; f*=2.03; } return a/t; },
  rise(e,x,z){ if(e<=0) return 0; const q=e-26*this.n(x*.011,z*.011,70); return this.ss(0,70,q)*(7+16*this.n(x*.017,z*.017,71))+(e>34?this.ss(34,900,q)*(30+520*this.peaks(x,z)):0); },
  /* the big shapes only: shared by the ground underfoot and the far hills */
  macro(x,z){ const T=this.trail(z),R=this.river(z),W=this.rw(z),y=this.rl(z),h=this.th(z),ss=this.ss, d=Math.abs(x-R); if(d<W){ const q=d/W; return y-2.7*(1-q*q*q); }
    if(x<R) return y+.25+this.rise(R-W-x,x,z); if(x>T) return h+this.rise(x-T-7,x,z); const t=(x-R-W)/Math.max(4,T-R-W); return lerp(y+.12,h,ss(0,.84,t)*.92+.08*ss(0,.25,t)); },
  raw(x,z){ let y=Lodge.dirt(x,z,this.lay_(x,z)); for(const [px,pz,pr,py] of Camp.pads){ const q=Math.hypot(x-px,z-pz); if(q<pr+2.4) y=lerp(y,py,this.ss(pr+2.4,pr,q)); } return y; },
  /* the hillside before anyone walked there */
  lay0(x,z){ const d=Math.abs(x-this.trail(z)),ss=this.ss,e=Math.abs(x-this.river(z))-this.rw(z); return this.macro(x,z)+(this.n(x*.045,z*.045,1)*2-1)*1.5*ss(2.5,15,d)*ss(.5,9,e); },
  /* how far to the nearest path of any kind */
  pd(x,z){ return Math.min(Math.abs(x-this.trail(z)),Paths.d(x,z)); },
  lay_(x,z){ const d=Math.abs(x-this.trail(z)), ds=Math.abs(x-this.stream(z)), w=this.bank(z), ss=this.ss, f=this.brook(z), e=Math.abs(x-this.river(z))-this.rw(z), sh=ss(.5,9,e);
    const hill=((this.n(x*.045,z*.045,1)*2-1)*1.5*ss(2.5,15,d)+(this.n(x*.35,z*.35,4)-.5)*.42*ss(1.1,4,d))*(f?lerp(1,ss(w,w+5,ds),f):1)*sh+(this.n(x*1.2,z*1.2,5)-.5)*.1;
    let y=this.macro(x,z)+hill-.09*(1-ss(.4,1.7,d)); { const q=Paths.d(x,z); if(q<4) y=lerp(y,Paths.hy-.08*(1-ss(.4,1.5,q))+(this.n(x*1.2,z*1.2,5)-.5)*.08,ss(3.9,1.1,q)*ss(1.0,3.6,d)*ss(1.2,3.2,e)); } if(!f||ds>w*1.8) return y; const bed=Math.min(this.level(z-.9),this.level(z+.9),this.level(z))-.36+(this.n(x*1.7,z*1.7,6)-.5)*.16; return lerp(y,Math.min(y,lerp(bed,y,ss(w*.62,w*1.75,ds))),f); },
  /* the height of any water here, or far below */
  water_(x,z){ if(Math.abs(x-this.river(z))<this.rw(z)+3) return this.rl(z); return this.brook(z)>.6&&Math.abs(x-this.stream(z))<this.bank(z)*1.7?this.level(z):-1e4; },
  /* how open the view is: 1 at a lookout or out on the river, 0 under the trees */
  open(x,z){ const u=x-this.trail(z), e=Math.abs(x-this.river(z))-this.rw(z); return Math.max(this.ss(.72,.93,this.climb(z))*this.ss(12,2,u)*this.ss(-46,-22,u),this.ss(9,-1,e)*.85); },
  vista(x,z){ const u=x-this.trail(z); return this.climb(z)>.80&&u<1.5&&u>-44; },
  chunk(i,j){ const k=i+','+j; let c=this.ch.get(k); if(!c){ c=new Float32Array(512); for(let b=0;b<16;b++) for(let a=0;a<16;a++){ const x=(i*16+a)*this.LAT,z=(j*16+b)*this.LAT; c[b*16+a]=this.raw(x,z); c[256+b*16+a]=this.pd(x,z); } this.ch.set(k,c); if(this.ch.size>420) this.ch.delete(this.ch.keys().next().value); } return c; },
  at(a,b){ return this.chunk(a>>4,b>>4)[(b&15)*16+(a&15)]; },
  ground(x,z){ const L=this.LAT,a=Math.floor(x/L),b=Math.floor(z/L),u=x/L-a,v=z/L-b, p=this.at(a,b),q=this.at(a+1,b),r=this.at(a,b+1),s=this.at(a+1,b+1); return u+v<1?p+(q-p)*u+(r-p)*v:s+(r-s)*(1-u)+(q-s)*(1-v); },
  /* ---- how light falls through the canopy, the same sum as in the shaders */
  dapple(x,h,z){ const s=this.sun,N=this.noise; if(!N) return 1; x-=s.x/s.y*h; z-=s.z/s.y*h; const t=(u,v,c)=>{ u=(u-Math.floor(u))*256-.5; v=(v-Math.floor(v))*256-.5; const i=Math.floor(u),j=Math.floor(v),f=u-i,g=v-j,q=(a,b)=>N[(((b+256)&255)*256+((a+256)&255))*4+c]/255; return lerp(lerp(q(i,j),q(i+1,j),f),lerp(q(i,j+1),q(i+1,j+1),f),g); }; return this.ss(.45,.57,t(x*3/64,z*3/64,0)*.6+t(x*9/64,z*9/64,1)*.4); },

  /* ================= shapes ================= */
  UV:{banana:[0,0,512,1024],palm:[512,0,512,1024],fern:[1024,0,512,1024],vine:[1536,0,256,1024],strap:[1792,0,256,1024],stalk:[1829,670,14,250],cala:[0,1024,512,512],fan:[512,1024,512,512],canA:[1024,1024,512,512],canB:[1536,1024,512,512],mons:[0,1536,512,512],cover:[512,1536,512,512],heli:[1024,1536,256,512],flow:[1280,1536,256,512],moss:[1536,1536,512,512]},
  mesh(){ return {p:[],n:[],u:[],x:[],i:[],q:[],e:[]}; }, ex:1,
  /* every leaf knows where it is attached and where it ends, so it can swing as one piece */
  hinge(g,a,b,from=g.q.length/6){ while(g.e.length<g.p.length/3) g.e.push(this.ex); for(let i=from;i<g.p.length/3;i++) for(let k=0;k<3;k++){ g.q[i*6+k]=a[k]; g.q[i*6+3+k]=b[k]; } return b; },
  /* a leaf that arcs out of (x,y,z): yaw, pitch, length, width, droop; V-folded along its rib */
  leaf(g,cell,b,yaw,pitch,len,wid,droop,seg,fold,o={}){ const [X,Y,W,H]=this.UV[cell],cy=Math.cos(yaw),sy=Math.sin(yaw), side=[-sy,0,cy], ac=o.across||1, base=g.p.length/3, ph=o.ph??Math.random(), v0=o.v0||0, roll=o.roll||0; let p=[...b],end=p;
    for(let k=0;k<=seg;k++){ const t=k/seg,a=pitch-droop*t*t, f=[cy*Math.cos(a),Math.sin(a),sy*Math.cos(a)], up=[-cy*Math.sin(a),Math.cos(a),-sy*Math.sin(a)], cr=Math.cos(roll*t),sr=Math.sin(roll*t);
      for(let s=-ac;s<=ac;s++){ const q=s/ac, S=side.map((v,i)=>v*cr+up[i]*sr), N=up.map((v,i)=>v*cr-side[i]*sr), lift=Math.abs(q)*fold*wid; for(let i=0;i<3;i++) g.p.push(p[i]+S[i]*q*wid*.5+N[i]*lift); const n=N.map((v,i)=>v-S[i]*q*fold*1.4), l=Math.hypot(...n); g.n.push(n[0]/l,n[1]/l,n[2]/l); g.u.push((X+W*(.5+q*.497))/2048,(Y+H*(1-(v0+(1-v0)*t)*.996-.002))/2048); g.x.push((o.sw??1)*t*t*len*.55+(o.s0||0),(o.ao??1)*lerp(o.a0??.45,1,Math.min(1,t*1.6)),o.k||0,ph); }
      const sub=Math.ceil(12/seg); for(let m=0;m<sub;m++){ const tt=t+(m+.5)/sub/seg,aa=pitch-droop*tt*tt,l=len/seg/sub; p[0]+=cy*Math.cos(aa)*l; p[1]+=Math.sin(aa)*l; p[2]+=sy*Math.cos(aa)*l; } if(k===seg-1) end=[...p]; }
    p=end; const w=ac*2+1; for(let k=0;k<seg;k++) for(let s=0;s<ac*2;s++){ const a=base+k*w+s; g.i.push(a,a+1,a+w+1,a,a+w+1,a+w); } this.hinge(g,b,p); return p; },
  tube(g,pts,r0,r1,rad,seg,o={}){ const V=THREE.Vector3,c=new THREE.CatmullRomCurve3(pts.map(p=>new V(...p))),F=c.computeFrenetFrames(seg,false),L=c.getLength(),base=g.p.length/3; for(let k=0;k<=seg;k++){ const t=k/seg,q=c.getPointAt(t); for(let j=0;j<=rad;j++){ const a=j/rad*Math.PI*2, R=lerp(r0,r1,t)*(o.r?o.r(t,a,q.y):1), n=F.normals[k].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[k],Math.sin(a)); g.p.push(q.x+n.x*R,q.y+n.y*R,q.z+n.z*R); g.n.push(n.x,n.y,n.z); g.u.push(j/rad*Math.max(1,Math.round(r0*7)),t*L*.55); g.x.push(o.ao?o.ao(t,q.y):1,o.moss??.4,0,(o.sw||0)*Math.sin(Math.PI*t)); } }
    const w=rad+1; for(let k=0;k<seg;k++) for(let j=0;j<rad;j++){ const a=base+k*w+j; g.i.push(a,a+w+1,a+1,a,a+w,a+w+1); } return c; },
  /* cards of foliage around a point, facing outward like the twigs of a crown */
  crown(g,cell,c,r,n,size,R,o={}){ for(let i=0;i<n;i++){ this.ex=o.few?(i<o.few?o.big||1:0):1; const u=R()*2-1,a=R()*Math.PI*2,s=Math.sqrt(1-u*u),d=.35+.6*Math.sqrt(R()), b=[c[0]+Math.cos(a)*s*r[0]*d,c[1]+u*r[1]*d,c[2]+Math.sin(a)*s*r[2]*d], z=size*(.7+R()*.6); this.leaf(g,R()<.25&&o.alt?o.alt:cell,b,a+(R()-.5)*1.4,.5*u+.35+(R()-.5)*.9,z,z,.7+R()*.7,2,-.08,{ao:(o.ao??1)*(.45+.55*clamp((b[1]-c[1]+r[1])/(2*r[1]),0,1)),a0:.7,roll:(R()-.5)*1.2,ph:R(),sw:.35,s0:.05}); } this.ex=1; },
  curtain(g,x,y,z,yaw,w,l,R){ const [X,Y,W,H]=this.UV.moss,b=g.p.length/3,c=Math.cos(yaw),s=Math.sin(yaw),ph=R(),sg=4,u0=R()*.4,u1=u0+.6; for(let k=0;k<=sg;k++) for(const q of [-.5,.5]){ const t=k/sg; g.p.push(x+c*q*w+s*Math.sin(t*3+ph*6)*.08,y-l*t,z+s*q*w+c*Math.sin(t*3+ph*6)*.08); g.n.push(-s*.7,.5,c*.7); g.u.push((X+W*lerp(u0,u1,q+.5))/2048,(Y+3+(H-6)*t)/2048); g.x.push(t*t*l*.22,.8,2,ph); } for(let k=0;k<sg;k++){ const a=b+k*2; g.i.push(a,a+1,a+3,a,a+3,a+2); } this.hinge(g,[x,y,z],[x,y-l,z]); },
  /* every kind of plant, up close and from afar */
  species(){ const K={}, W=this, make=(name,r,f,o={})=>{ const lod=q=>{ const R=W.rng(name.length*31+name.charCodeAt(0),name.charCodeAt(1),77), L=W.mesh(), B=W.mesh(); f(L,B,q,R); return {L:L.i.length?L:null,B:B.i.length?B:null}; }; K[name]={name,r,near:o.near??15,cast:o.cast??true,far:o.one?null:lod(0),lod0:lod(1),cap:o.cap||600,one:o.one,small:/cover|grass|flow/.test(name)}; };
    make('fern',34,(L,B,q,R)=>{ const n=q?15:9; for(let i=0;i<n;i++){ W.ex=q&&i>=9?0:1;  W.leaf(L,'fern',[0,.04,0],i*2.399+R()*.4,.5+R()*.85,.8+R()*.5,.34+R()*.1,1.3+R()*.8,q?6:2,.1,{ph:R(),ao:.8+R()*.25}); }  W.ex=1; },{cap:1300});
    make('banana',38,(L,B,q,R)=>{ for(let i=0;i<(q?11:8);i++){ W.ex=q&&i>=8?0:1; const u=i/11; W.leaf(L,'banana',[(R()-.5)*.12,.05+u*.55,(R()-.5)*.12],i*2.399+R()*.5,1.42-R()*.55-(1-u)*.35,1.35+u*.8+R()*.3,.42+R()*.14,1.0+R()*1.1,q?9:3,.16,{across:q?2:1,ph:R(),ao:.85+R()*.2,roll:(R()-.5)*.8,a0:.4}); } W.tube(B,[[0,-.1,0],[.02,.5,0],[0,.95,.02]],.085,.05,6,3,{moss:.55});  W.ex=1; },{cap:260});
    make('cala',30,(L,B,q,R)=>{ for(let i=0;i<(q?17:9);i++){ W.ex=q&&i>=9?0:1;  W.leaf(L,'cala',[(R()-.5)*.16,.03,(R()-.5)*.16],i*2.399,1.35-R()*.75,.55+R()*.4,.27+R()*.1,1.1+R()*.9,q?6:2,.2,{ph:R(),ao:.75+R()*.3,a0:.35}); }  W.ex=1; },{cap:420});
    make('mons',30,(L,B,q,R)=>{ for(let i=0;i<(q?12:7);i++){ W.ex=q&&i>=7?0:1; const y=i*2.399,l=.45+R()*.55,v0=L.p.length/3,e=W.leaf(L,'stalk',[0,0,0],y,1.25-R()*.35,l,.020,.5,q?4:1,.3,{ph:i/12,ao:.8,roll:1.2}); W.hinge(L,[0,0,0],W.leaf(L,'mons',e,y+(R()-.5)*.6,.15+R()*.35,.5+R()*.24,.48+R()*.2,1.0+R()*.5,q?5:2,.13,{ph:i/12,ao:.85+R()*.25,s0:.1,a0:.8}),v0); }  W.ex=1; },{cap:320});
    make('palm',36,(L,B,q,R)=>{ for(let i=0;i<(q?15:10);i++){ W.ex=q&&i>=10?0:1;  W.leaf(L,'palm',[0,.15,0],i*2.399+R()*.3,1.35-R()*.8,1.7+R()*.8,.78+R()*.2,1.3+R()*.8,q?9:3,-.16,{ph:R(),ao:.75+R()*.3,roll:(R()-.5)*.9}); } W.tube(B,[[0,-.1,0],[0,.2,0],[0,.4,0]],.1,.05,6,2,{moss:.4});  W.ex=1; },{cap:260});
    make('fan',32,(L,B,q,R)=>{ for(let i=0;i<(q?10:7);i++){ W.ex=q&&i>=7?0:1; const y=i*2.399,l=.7+R()*.8,v0=L.p.length/3,e=W.leaf(L,'stalk',[0,.05,0],y,1.3-R()*.5,l,.018,.35,q?3:1,.3,{ph:i/10,ao:.8,roll:1.2}); W.hinge(L,[0,.05,0],W.leaf(L,'fan',e,y,.5+R()*.35,.85+R()*.25,.95+R()*.2,1.0+R()*.5,q?4:2,-.14,{across:2,ph:i/10,ao:.9+R()*.2,s0:.14,a0:.75}),v0); }  W.ex=1; },{cap:260});
    make('cover',26,(L,B,q,R)=>{ for(let i=0;i<(q?4:2);i++){ W.ex=q&&i>=2?0:1;  W.leaf(L,'cover',[(R()-.5)*.1,-.03,(R()-.5)*.1],i*2.1+R(),1.25-R()*.5,.42+R()*.16,.5+R()*.12,.7+R()*.5,q?3:1,.06,{ph:R(),ao:.85+R()*.25,a0:.4}); }  W.ex=1; },{cap:3600,cast:false,near:12});
    make('grass',22,(L,B,q,R)=>{ for(let i=0;i<(q?9:5);i++){ W.ex=q&&i>=5?0:1;  W.leaf(L,'strap',[(R()-.5)*.26,-.02,(R()-.5)*.26],R()*6.28,1.45-R()*.7,.2+R()*.3,.075+R()*.05,1.0+R()*1.1,q?4:2,.15,{ph:R(),ao:.85+R()*.3,a0:.35}); }  W.ex=1; },{cap:4200,cast:false,near:9});
    make('heli',30,(L,B,q,R)=>{ for(let i=0;i<8;i++) W.leaf(L,'banana',[(R()-.5)*.1,.03,(R()-.5)*.1],i*2.399,1.45-R()*.5,.75+R()*.45,.2+R()*.07,.9+R()*.8,q?6:2,.18,{ph:R(),ao:.85+R()*.2}); for(let i=0;i<3;i++) W.leaf(L,'heli',[0,.35+R()*.1,0],i*2.1+.4,1.25-R()*.25,.62+R()*.18,.26,.3,q?3:1,0,{ph:R(),k:1,roll:R()*.6,a0:1}); },{cap:130});
    make('flow',22,(L,B,q,R)=>{ for(let i=0;i<3;i++) W.leaf(L,'flow',[0,-.02,0],i*2.1+R(),1.4-R()*.3,.34+R()*.12,.2,.3,q?2:1,0,{ph:R(),k:1,a0:.6}); },{cap:260,cast:false});
    make('bush',44,(L,B,q,R)=>{ W.crown(L,'canA',[0,.55,0],[.95,.7,.95],q?34:18,q?.72:.98,R,{alt:'canB',few:q&&18,big:1.36}); },{cap:420});
    make('thick',62,(L,B,q,R)=>{ W.crown(L,'canB',[0,2.0,0],[2.6,2.3,2.6],q?80:36,q?1.5:2.2,R,{alt:'canA',few:q&&36,big:1.47}); },{cap:260,near:22});
    make('roof',65,(L,B,q,R)=>{ W.crown(L,'canA',[0,0,0],[3.6,1.5,3.6],q?66:34,q?2.0:2.7,R,{alt:'canB',ao:.9,few:q&&34,big:1.35}); R.at(2); for(let i=0;i<3;i++) W.curtain(L,(R()-.5)*4,-.4,(R()-.5)*4,R()*6,.5,2+R()*3,R); },{cap:300,near:26});
    const H0={roof:11,far:14}; for(const k in K) K[k].h0=H0[k]||0;
    for(const [name,H,lean] of [['treeA',19,1.2],['treeB',15,-1.6]]) make(name,66,(L,B,q,R)=>{ const f=R()*6,nb=4+(R()*2|0); W.tube(B,[[0,-.6,0],[lean*.1,H*.2,.1],[lean*.5,H*.6,-.2],[lean,H,0]],.46,.2,q?18:9,q?22:9,{moss:.75,ao:(t,y)=>lerp(.45,1,clamp(y/1.6,0,1)),r:(t,a,y)=>1+1.7*Math.exp(-Math.max(0,y+.2)*1.15)*Math.pow(.5+.5*Math.cos(nb*a+f),2)+.07*Math.sin(a*3+y*.9)});
      for(let i=0;i<5;i++){ R.at(3+i); const y=H*(.42+i*.12),a=i*2.399+f,l=2.8+R()*2.4,x0=lean*(y/H)*.9, m=[x0+Math.cos(a)*l*.55,y+.35,Math.sin(a)*l*.55], e=[x0+Math.cos(a)*l,y+1.3+R()*.8,Math.sin(a)*l]; W.tube(B,[[x0,y-.3,0],m,e],.15,.05,q?7:4,q?7:3,{moss:.95}); W.crown(L,i%2?'canA':'canB',[e[0],e[1]+.3,e[2]],[2.3,1.2,2.3],q?26:13,q?1.7:2.35,R,{few:q&&13,big:1.38}); R.at(20+i); if(i<3){ W.curtain(L,m[0],m[1]-.05,m[2],a,1.5,2.2+R()*2.4,R); if(q) W.curtain(L,(m[0]+e[0])/2,m[1]+.3,(m[2]+e[2])/2,a+.5,1.1,2+R()*2.5,R); } } R.at(30); W.crown(L,'canA',[lean,H+.3,0],[3.2,1.7,3.2],q?34:17,q?2:2.8,R,{few:q&&17,big:1.4});
      R.at(40); for(let i=0;i<(q?14:12);i++){ const a=R()*6.28,y=.2+R()*7,r=.5+.5*Math.exp(-y); const b=L.p.length/3,[X,Y,w,h]=W.UV.vine,l=1.8+R()*1.6,ph=R(); for(let k=0;k<=4;k++) for(const s of [-1,1]){ const t=k/4,aa=a+t*.5+s*.42,yy=y+l*t,rr=(.46+(.2-.46)*yy/H)*(1+1.7*Math.exp(-yy*1.15)*Math.pow(.5+.5*Math.cos(nb*aa+f),2))+.1; L.p.push(Math.cos(aa)*rr+lean*yy/H*.8,yy,Math.sin(aa)*rr); L.n.push(Math.cos(aa),.25,Math.sin(aa)); L.u.push((X+w*(.5+s*.48))/2048,(Y+h*(1-t*.6-.2))/2048); L.x.push(.015,.85,0,ph); } for(let k=0;k<4;k++){ const c=b+k*2; L.i.push(c,c+1,c+3,c,c+3,c+2); } W.hinge(L,[0,0,0],[0,0,0]); } },{cap:110,near:24});
    make('far',250,(L,B,q,R)=>{ W.crown(L,'canA',[0,0,0],[3.9,2.5,3.9],q?13:13,4.4,R,{alt:'canB'}); },{one:1,cap:2200,near:999,cast:false});
    make('coco',56,(L,B,q,R)=>{ const H=8.5; W.tube(B,[[0,-.5,0],[.5,H*.35,.1],[1.0,H*.72,0],[1.9,H,0]],.17,.1,q?10:6,q?26:8,{moss:.25,r:(t,a,y)=>1+.5*Math.exp(-Math.max(0,y)*3)+(q?.06*Math.sin(y*22):0)}); for(let i=0;i<(q?19:12);i++) W.leaf(L,'palm',[1.9,H,0],i*2.399+R()*.3,1.25-i/19*1.7+(R()-.5)*.2,3.0+R()*.9,1.15+R()*.3,1.2+R()*.7,q?9:4,-.22,{ph:R(),ao:.8+R()*.3,roll:(R()-.5)*.8,sw:.5}); },{cap:70,near:24});
    make('liana',45,(L,B,q,R)=>{ for(let k=0;k<4;k++){ const z=(R()-.5)*3,h=5+R()*2.6,s=1.6+R()*2.4,l=4+R()*1.6; const c=W.tube(B,[[-l,h+R(),z-.4],[-l*.45,h-s*.8,z],[l*.15,h-s,z+.3],[l*.6,h-s*.55,z],[l,h+R()*1.4,z+.6]],k?.035:.11,k?.028:.08,q?6:3,q?22:8,{moss:k?.5:1.3,sw:.12}); if(!k) for(let i=1;i<8;i++){ const p=c.getPointAt(i/8); W.curtain(L,p.x,p.y+.02,p.z,.2,.7,.4+R()*1.1,R); } } R.at(9); for(let i=0;i<7;i++){ const x=(R()-.5)*7,z=(R()-.5)*3,h=6+R()*2; W.tube(B,[[x,h,z],[x+.1,h*.6,z+.08],[x-.04,1.4+R()*2,z]],.014,.009,3,q?6:3,{moss:.3,sw:.2}); } },{cap:90,near:20});
    make('arch',52,(L,B,q,R)=>{ const c=W.tube(B,[[-6,-.5,.4],[-4.1,1.7,.2],[-1.2,4.2,-.2],[2.4,5.7,.2],[7,7.4,-.3]],.36,.14,q?12:7,q?26:9,{moss:1.1}); for(let i=2;i<14;i++){ R.at(100+i); const p=c.getPointAt(i/14); if(i>3) W.curtain(L,p.x,p.y-.1,p.z+(R()-.5)*.3,(R()-.5)*.8,1.25+R()*.5,Math.min(p.y-1.9,1.2+R()*2.6),R); if(i%3===0) R.at(50+i); W.crown(L,'canA',[p.x,p.y+.35,p.z],[.7,.35,.7],q?9:6,.7,R,{few:q&&6}); R.at(70+i); if(i%4===1) for(let k=0;k<9;k++) W.leaf(L,'fern',[p.x,p.y+.25,p.z],k*2.4,.4+R()*.6,.5+R()*.3,.2,1.5,q?4:2,.1,{ph:R()}); } W.tube(B,[[-2,3.6,0],[-1.6,5.4,1],[-.4,7.2,2.2]],.13,.05,q?7:4,q?9:4,{moss:.8}); R.at(95); W.crown(L,'canB',[-.4,7.4,2.2],[1.8,.9,1.8],q?20:10,q?1.4:1.95,R,{few:q&&10,big:1.39}); },{cap:40,near:24});
    make('log',36,(L,B,q,R)=>{ W.tube(B,[[-2.4,.12,0],[-.8,.16,.1],[.9,.14,-.05],[2.5,.2,.05]],.21,.15,q?10:6,q?14:6,{moss:1.05,ao:()=>.85}); for(let i=0;i<4;i++) W.tube(B,[[-1.5+i,.2,0],[-1.4+i,.4+R()*.3,(R()-.5)*.8],[-1.2+i,.5+R()*.5,(R()-.5)*1.6]],.04,.012,4,4,{moss:.6}); },{cap:60});
    for(let v=0;v<3;v++) make('rock'+v,48,(L,B,q,R)=>{ const g=new THREE.IcosahedronGeometry(1,q?11:4),P=g.attributes.position,key=new Map(),n=(x,y,z,f,s)=>{ x=x*f+s;y=y*f;z=z*f; const k=Math.floor(y),t=y-k; return lerp(W.n(x+k*17,z,40+v),W.n(x+(k+1)*17,z,40+v),t*t*(3-2*t))*2-1; }; const id=[]; for(let i=0;i<P.count;i++){ let x=P.getX(i),y=P.getY(i),z=P.getZ(i); const k=[x,y,z].map(a=>Math.round(a*5e3)).join(); let j=key.get(k); if(j===undefined){ j=B.p.length/3; key.set(k,j); let d=1+.32*n(x,y,z,1.1,v*9)+.15*n(x,y,z,2.6,v*5+3)+.05*n(x,y,z,7,1); const fl=.78+.1*n(x,y,z,1.7,8); d=Math.min(d,fl/Math.max(.3,Math.abs(x*.6+y*.5+z*.62)),fl/Math.max(.3,Math.abs(x*.75-y*.35+z*-.55))*1.05); B.p.push(x*d,y*d*[.62,.5,.78][v],z*d*.9); B.n.push(0,0,0); B.u.push(0,0); B.x.push(lerp(.45,1,clamp((y+.55)/1.1,0,1)),1,1,0); } id.push(j); } for(let i=0;i<id.length;i+=3){ const t=[id[i],id[i+1],id[i+2]]; B.i.push(...t); const q=t.map(j=>B.p.slice(j*3,j*3+3)),a=q[1].map((x,k)=>x-q[0][k]),b=q[2].map((x,k)=>x-q[0][k]),c=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]; for(const j of t) for(let k=0;k<3;k++) B.n[j*3+k]+=c[k]; } for(let j=0;j<B.n.length;j+=3){ const l=Math.hypot(B.n[j],B.n[j+1],B.n[j+2])||1; B.n[j]/=l;B.n[j+1]/=l;B.n[j+2]/=l; } },{cap:320});
    return K; },

  /* ================= what grows where ================= */
  cell(i,j){ const key=i+','+j; let c=this.cells.get(key); if(c) return c; const C=this.CELL,R=this.rng(i,j,99),W=this,q=this.dens, list=[],col=[], add=(s,x,z,k,o={})=>list.push([s,x,(o.y??W.ground(x,z))+(o.dy||0),z,k,o.rot??R()*6.283,o.lx??(R()-.5)*.16,o.lz??(R()-.5)*.16,R()]);
    const spot=()=>{ const x=(i+R())*C,z=(j+R())*C; return {x,z,d:W.pd(x,z),s:W.brook(z)>.3?Math.abs(x-W.stream(z)):99,w:W.bank(z),r:Math.abs(x-W.river(z))-W.rw(z),v:W.vista(x,z)}; }, dry=p=>p.s>p.w*1.12&&p.r>.7, some=n=>{ const m=n*q; return Math.floor(m)+(R()<m%1?1:0); }, patch=(x,z,k)=>W.n(x*.16,z*.16,k);
    const mk=Paths.marks(i,j); for(const [x,z] of mk) if(W.brook(z)<.3||Math.abs(x-W.stream(z))>W.bank(z)*1.4){ const y=W.ground(x,z); if(W.water_(x,z)>y) continue; let h=0; for(const k of [.40,.31,.24,.17,.11]){ list.push(['rock'+(R()*3|0),x+(R()-.5)*.05,y+h+k*.32,z+(R()-.5)*.05,k,R()*6.28,(R()-.5)*.12,(R()-.5)*.12,0]); h+=k*.82; } col.push([x,z,.34,0]); }
    // giants first, well clear of the trail
    if(R()<.3){ const p=spot(); if(p.d>3.4&&p.s>p.w+1.4&&p.r>2&&!p.v){ const k=.8+R()*.5; add(R()<.55?'treeA':'treeB',p.x,p.z,k,{lx:(R()-.5)*.06,lz:(R()-.5)*.06}); col.push([p.x,p.z,.62*k,1]); } }
    if(R()<.13){ const p=spot(); if(p.d>1.9&&dry(p)&&(!p.v||R()<.12)){ const k=.8+R()*.45; add('coco',p.x,p.z,k,{lx:(R()-.5)*.1,lz:(R()-.5)*.1}); col.push([p.x,p.z,.24*k,1]); } }
    if(R()<.5){ const p=spot(); if(p.d>4.2&&p.r>1&&!p.v) add('roof',p.x,p.z,.8+R()*.6,{dy:8.5+R()*5}); }
    if(R()<.6){ const p=spot(); if(p.d>7.5&&p.s>4&&p.r>2.5&&!p.v) add('thick',p.x,p.z,.7+R()*.7,{dy:-.5}); }
    // the far bank is a wall of green
    if((i+.5)*C<W.river((j+.5)*C)-W.rw((j+.5)*C)) for(let n=0;n<5;n++){ const p=spot(); if(p.r>1.5&&p.d>(n<3?7.5:2.8)) add(n<3?'thick':'bush',p.x,p.z,n<3?.75+R()*.7:.8+R()*.8,{dy:-.7}); }
    if(R()<.15){ const p=spot(); if(p.r>1&&!p.v) add('liana',p.x,p.z,.85+R()*.4,{dy:.4,lx:0,lz:0}); }
    { const z=(j+.5)*C, m=((j%5)+5)%5; if(m===2&&Math.floor(W.trail(z)/C)===i&&W.climb(z)<.8){ const s=R()<.5?1:-1; add('arch',W.trail(z)+s*1.2,z+R()*2,.95+R()*.25,{rot:s>0?Math.PI+(R()-.5)*.5:(R()-.5)*.5,dy:-.1,lx:0,lz:0,y:W.ground(W.trail(z)+s*6,z)}); } }
    if(R()<.07){ const p=spot(); if(p.d>2.2&&dry(p)){ const k=.8+R()*.5; add('log',p.x,p.z,k,{lx:0,lz:0}); } }
    // broad leaves frame the trail
    for(let n=some(1.5);n--;){ const p=spot(); if(p.d>1.7&&p.s>p.w*1.3&&p.r>.7&&patch(p.x,p.z,21)>.38&&(!p.v||R()<.12)) { const k=.75+R()*.6; add('banana',p.x,p.z,k); col.push([p.x,p.z,.07*k,0]); } }
    for(let n=some(2.2);n--;){ const p=spot(); if(p.d>1.15&&dry(p)&&patch(p.x,p.z,22)>.42) add('cala',p.x,p.z,.7+R()*.75); }
    for(let n=some(1.5);n--;){ const p=spot(); if(p.d>1.4&&dry(p)&&patch(p.x,p.z,23)>.45) add('mons',p.x,p.z,.75+R()*.7); }
    for(let n=some(1.5);n--;){ const p=spot(); if(p.d>1.9&&p.s>p.w*1.3&&p.r>.7&&(!p.v||R()<.15)) add('palm',p.x,p.z,.65+R()*.7); }
    for(let n=some(.8);n--;){ const p=spot(); if(p.d>1.7&&dry(p)&&patch(p.x,p.z,24)>.45&&(!p.v||R()<.15)) add('fan',p.x,p.z,.75+R()*.6); }
    for(let n=some(2.3);n--;){ const p=spot(); if(p.d>2.3&&dry(p)&&(!p.v||R()<.12)) add('bush',p.x,p.z,.55+R()*.85,{dy:-.1}); }
    for(let n=some(9);n--;){ const p=spot(); if(p.d>.95&&dry(p)&&patch(p.x,p.z,25)>.3) add('fern',p.x,p.z,.45+R()*.75); }
    for(let n=some(26);n--;){ const p=spot(); if(p.d>.8+R()*.5&&dry(p)) add('cover',p.x,p.z,.6+R()*.85); }
    for(let n=some(46);n--;){ const p=spot(); if(dry(p)&&p.d<6.5&&(p.d>.6||R()<.3)) add('grass',p.x,p.z,(p.d<.8?.45:.7)+R()*.6); }
    if(R()<.3){ const p=spot(); if(p.d>1.2&&p.d<6&&dry(p)) for(let n=1+R()*2.6|0;n--;) add('heli',p.x+(R()-.5)*1.2,p.z+(R()-.5)*1.2,.75+R()*.5); }
    if(R()<.4){ const p=spot(); if(p.d>.75&&p.d<5&&dry(p)) for(let n=2+R()*5|0;n--;) add('flow',p.x+(R()-.5)*1.5,p.z+(R()-.5)*1.5,.6+R()*.6); }
    // stones: boulders on the banks, a sill across every little fall, a scatter in the bed
    const rock=(x,z,k,dy,lx)=>{ add('rock'+(R()*3|0),x,z,k,{dy:dy*k,lx:lx??0,lz:0}); if(k>.42) col.push([x,z,k*.82,0]); };
    for(let n=0;n<7;n++){ const p=spot(); if(p.r>-3.5&&p.r<2.4){ if(p.d>1.5) rock(p.x,p.z,.25+R()*R()*1.25,.12); } else if(p.r<=-3.5&&p.r>-11){ if(R()<.05) rock(p.x,p.z,1.3+R()*.9,.9); } else if(p.s>p.w*.8&&p.s<p.w*2.1&&p.d>1.7) rock(p.x,p.z,.22+R()*R()*.95,.1); else if(p.s<p.w*.8&&p.d>1.2&&R()<.5) rock(p.x,p.z,.14+R()*.28,.05); }
    if(R()<.35){ const p=spot(); if(p.d>1.9&&dry(p)) rock(p.x,p.z,.3+R()*.75,.05); }
    for(let k=Math.floor(j*C/12)-1;k<=Math.ceil((j+1)*C/12)+1;k++){ const z=(k+.97)*12; if(z>=j*C&&z<(j+1)*C&&W.brook(z)>.4){ const x=W.stream(z); if(Math.floor(x/C)===i){ const w=W.bank(z), open=Math.abs(x-W.trail(z))<2.6, A=W.level(z-1),B=W.level(z+1), T=Math.max(A,B), fall=Math.abs(A-B), dn=B<A?1:-1; for(let a=-5;a<=5;a++){ const u=a/5*w*1.6+(R()-.5)*.25, big=Math.abs(a)>1&&!open, k=big?.46+R()*.42:.24+R()*.16; list.push(['rock'+(R()*3|0),x+u,T-(big?.10:.17)-k*.32,z+(R()-.5-.1*dn)*.55,k,R()*6.28,(R()-.5)*.3,(R()-.5)*.3,R()]); if(big) col.push([x+u,z,k*.8,0]); }
      if(fall>.8) for(let a=0;a<5+fall*3;a++){ const sd=R()<.5?-1:1,k=.4+R()*.55; list.push(['rock'+(R()*3|0),x+sd*w*(.55+R()*.6),T-R()*fall,z+dn*(R()*.9),k,R()*6.28,(R()-.5)*.5,(R()-.5)*.5,R()]); }
      for(let a=0;a<7;a++){ const k=.14+R()*.3,u=(R()*2-1)*w*1.2; if(!open||k<.24) list.push(['rock'+(R()*3|0),x+u,Math.min(A,B)-k*.25,z+dn*(.7+R()*2.2),k,R()*6.28,0,0,R()]); } } } }
    c=Lodge.fix({list:mk.length?list.filter(q=>/^rock/.test(q[0])||mk.every(m=>Math.hypot(m[0]-q[1],m[1]-q[3])>(/cover|grass|flow/.test(q[0])?.55:1.7))):list,col,x:(i+.5)*C,z:(j+.5)*C},i,j); this.cells.set(key,c); if(this.cells.size>1500) this.cells.delete(this.cells.keys().next().value); return c; },

  /* ================= surfaces ================= */
  GL:`uniform vec3 uP,uSun,uDisc,uSunC,uCam,uHead; uniform float uT,uFog,uCap,uLit,uOpen; uniform sampler2D tN,tS; uniform mat4 uSM; uniform float uSI; uniform vec4 uFire;
    vec3 ember(vec3 p,vec3 N){ vec3 l=uFire.xyz-p; float q=dot(l,l); return uFire.w<=0.||q>110.?vec3(0.):vec3(1.,.40,.11)*uFire.w*max(dot(N,l)*inversesqrt(q)*.78+.22,0.)/(.45+q*.55)*smoothstep(110.,20.,q); }
    /* mist under the trees; and out in the open, the colours of early morning */
    uniform vec3 uHaz,uGlo,uZen,uRay,uAmb; uniform float uNight,uIn,uAl;
    vec3 dawn(vec3 d){ float s=dot(d,uDisc)*.5+.5, u=max(d.y,0.); vec3 c=mix(uHaz,uGlo,pow(s,5.)); c=mix(c,mix(uZen,uZen+uGlo*.38,s*s*s),smoothstep(.02,.5,u)); return c+uRay*pow(s,40.)*.55; }
    vec3 mist(vec3 d){ float s=max(dot(d,uDisc),0.); vec3 c=mix(vec3(.050,.078,.056),vec3(.20,.275,.225),smoothstep(-.3,.6,d.y))*uAmb; c+=(uRay*.5+uGlo*.5)*(pow(s,4.)*.44+pow(s,28.)*.8); c=mix(c,dawn(vec3(d.x,max(d.y,0.),d.z))*.86,uOpen); return mix(c,uHaz*.55+uSunC*(.052+.05*pow(s,3.))+uAmb*.05,uIn*.92); }
    vec3 heaven(vec3 d){ vec3 c=dawn(d); c*=mix(1.,mix(1.,.55,smoothstep(.0,.8,d.y)),uAl); float s=max(dot(d,uDisc),0.), k=0.; if(d.y>.005){ vec2 q=d.xz/(d.y+.16); float n=texture2D(tN,q*.055+vec2(uT*.0006,0.)).r*.55+texture2D(tN,q*vec2(.13,.17)+.3).g*.3+texture2D(tN,q*.41).r*.15; k=smoothstep(.47,.68,n)*smoothstep(.015,.14,d.y)*(1.-uAl); float e=smoothstep(.47,.56,n)-smoothstep(.56,.74,n);
        if(uNight>.01){ vec2 g=vec2(atan(d.x,d.z)*34.,asin(clamp(d.y,0.,1.))*40.); q=g; vec2 i=floor(g), f=fract(g)-.5; vec4 h=texture2D(tN,(i+.5)/256.); float r=h.r*7.3+h.g*13.1; r=fract(r*5.); vec2 o=vec2(fract(r*17.),fract(r*41.))*.5-.25; c+=vec3(.8,.88,1.)*smoothstep(.10,.0,length(f-o))*step(.80,r)*(.35+2.2*fract(r*97.))*(.75+.25*sin(uT*2.+r*60.))*uNight*(1.-k)*smoothstep(.03,.25,d.y); }
        c=mix(c,mix(uHaz*.95,uGlo*.56+uHaz*.15,pow(s*.5+.5,3.)),k*.8)+uRay*max(e,0.)*(.05+pow(s,6.)*.8); }
      vec3 disc=mix(vec3(1.,.80,.45)*9.,vec3(.85,.92,1.)*1.5*(.72+.4*texture2D(tN,d.xz*3.).r),uNight); return c+disc*smoothstep(.99935,.99965,s)*(1.-k*.7)*smoothstep(-.02,.03,d.y)+(uRay+uGlo)*pow(s,420.)*.8; }
    float haze(float d,float h){ float q=d*uFog; return 1.-(1.-uCap*(1.-exp(-q*sqrt(q))))*exp(-d*(mix(.0006,.00085,uOpen)*(1.-.42*uAl)+uIn*uIn*.055)); }
    float dapple(vec3 p,float h){ vec2 q=p.xz+uP.xz-uSun.xz/uSun.y*h; float n=texture2D(tN,q*.046875).r*.6+texture2D(tN,q*.140625).g*.4; return mix(smoothstep(.45,.57,n),1.,uOpen*.8); }
    float ign(){ return fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uSI*.618034); }
    float unp(vec4 v){ return dot(v,vec4(1.,1./256.,1./65536.,1./16777216.)*255./256.); } float zl(float d){ return 9./(9.-d*8.); }
    float shade(vec3 p,float b){ vec4 c=uSM*vec4(p,1.); c.xyz/=c.w; vec2 e=abs(c.xy-.5); float m=max(e.x,e.y); if(m>.495||c.z>=.998||c.z<=0.) return 1.; float a=ign()*6.2832,z=zl(c.z)-b,s=0.; vec2 r=vec2(cos(a),sin(a))*.0021; vec2 q=vec2(-r.y,r.x)*.6;
      s+=step(z,zl(unp(texture2D(tS,c.xy+r)))); s+=step(z,zl(unp(texture2D(tS,c.xy-r)))); s+=step(z,zl(unp(texture2D(tS,c.xy+q)))); s+=step(z,zl(unp(texture2D(tS,c.xy-q)))); return mix(s*.25,1.,smoothstep(.4,.495,m)); }
    float sunAt(vec3 p,float b,float y){ float h=smoothstep(5.,13.,y); float d=mix(dapple(p,y),1.,h*.75); return d>.004?d*shade(p,b):0.; }
    vec3 sky(vec3 n,float ao){ float u=n.y*.5+.5; vec3 a=mix(vec3(.050,.062,.034),mix(vec3(.34,.43,.40),vec3(.36,.43,.50),uOpen),u*u); a*=uAmb; return (a+uSunC*vec3(.027,.021,.012)*pow(max(dot(n,normalize(uSun*vec3(1.,.3,1.))),0.),2.))*mix(ao*ao,ao,.6)*1.12; }
    /* thickets hold their own darkness */
    float thick(vec2 w){ return mix(.62,1.12,smoothstep(.30,.66,texture2D(tN,w*.019).r*.65+texture2D(tN,w*.071+.4).g*.35)); }
    /* foliage between the camera and the character, or right against the lens, melts away */
    /* whatever stands between the camera and the walker thins out as a fine grain, over a wide soft circle with no edge to it */
    float clear_(vec3 p,float a,float b,float n){ vec3 d=uHead-uCam, v=p-uCam; float L=length(d), l=smoothstep(.22,.48,length(v)); d/=max(L,.01); float t=dot(v,d); if(t<.02||t>L-n) return l; vec3 e=v-d*t; float r=length(e*vec3(1.,.86,1.))/t*L, o=mix(1.,mix(.03,1.,smoothstep(a,b,r)),(1.-smoothstep(L-n-.6,L-n,t))*smoothstep(.04,.30,p.y)); return l*o; }
    float grainy(float c){ return c>.985?1.:step(.04+.93*ign(),c); } float grain(vec3 p){ return grainy(clear_(p,.55,2.75,.12)); } /* leaves close around the walker stay whole, legs lost among them and all; only what stands nearer the camera thins out */ float grainL(vec3 p){ return grainy(clear_(p,.55,2.75,1.15)); } /* people are always solid; only what would be inside the lens is left out */ float grainP(vec3 p){ return step(.26,length(p-uCam)); }
    `,
  WET:`float hh(vec2 q){ return texture2D(tN,q*.21-vec2(0.,uT*.10)).r+texture2D(tN,q*.57+vec2(.3,-uT*.21)).g*.55+texture2D(tN,q*1.3+vec2(uT*.03,-uT*.37)).r*.3; }
    vec4 wet(vec3 p,float dep,float st,vec2 q,float big){ vec3 V=uCam-p; float d=length(V); V/=d; if(big>.5) q*=.42; float e=.03+d*.004, h0=hh(q), calm=big>.5?.45:1.; calm/=1.+d*.012; vec2 gr=vec2(hh(q+vec2(e,0.))-h0,hh(q+vec2(0.,e))-h0)/e; vec3 N=normalize(vec3(-gr.x*.05*(1.+st*2.)*calm,1.,-gr.y*.04*(1.+st*2.)*calm+st*.8)); float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
      vec3 R=reflect(-V,N); R.y=abs(R.y); float s=sunAt(p,.006,0.), gap=smoothstep(.42,.62,texture2D(tN,(p.xz+uP.xz+R.xz/max(R.y,.12)*7.)*.03).r); vec3 rf=mix(vec3(.03,.05,.022)*uAmb,mist(R)*vec3(.8,.92,.78),.16+gap*.5);
      if(big>.5){ float wall=smoothstep(.06,.30,R.y+(texture2D(tN,vec2(atan(R.x,R.z)*1.3,.2)).r-.5)*.34); rf=mix(vec3(.012,.022,.016)*uAmb+mist(R)*.10,mix(mist(R),heaven(R),.6),wall); }
      vec3 body=big>.5?mix(vec3(.050,.062,.034),vec3(.010,.040,.038),smoothstep(0.,1.6,dep)):mix(vec3(.045,.06,.028),vec3(.02,.045,.03),smoothstep(0.,.5,dep)); body*=uAmb+uSunC*s*.25;
      float fo=smoothstep(.52,.95,h0*.46+st*1.5+smoothstep(.09,.0,dep)*.22)*smoothstep(0.,.03,dep)*(big>.5?.35:1.), streak=texture2D(tN,vec2(q.x*2.6,q.y*.35-uT*.55)).g; fo=max(fo*.8,smoothstep(.1,.3,st)*smoothstep(.36,.62,streak));
      vec3 c=mix(body,rf,fr); float g=max(dot(R,uDisc),0.); c+=uSunC*mix(s,1.,uOpen)*(pow(g,240.)*1.5+pow(g,30.)*.018*big); c=mix(c,vec3(.62,.70,.66)*(.24*uAmb+uSunC*s*.20),fo*.85); float al=clamp(mix(smoothstep(0.,big>.5?1.1:.42,dep)*.78+.12,1.,fr)+fo,0.,1.)*smoothstep(0.,.035,dep); return vec4(mix(c,mist(-V),haze(d,0.)),al); }`,
  VP:`attribute vec4 iA,iB; mat3 pose(){ float c=cos(iB.x),s=sin(iB.x); mat3 r=mat3(c,0.,s, 0.,1.,0., -s,0.,c); vec3 u=normalize(vec3(iB.y,1.,iB.z)), x=normalize(vec3(1.,-u.x/u.y,0.)), z=cross(x,u); return mat3(x,u,z)*r; }
    uniform float uR,uFi; float fd_; float grow(vec3 b){ float e=uR*(.84+.16*iB.w), d=length(b.xz-uFar); fd_=smoothstep(e,e*.87,d)*(uFi>0.?smoothstep(uFi*.84,uFi,d):1.); return step(.004,fd_); }`,
  mats(){ const T=THREE, U=this.U={uP:{value:new T.Vector3()},uSun:{value:this.sun},uSunC:{value:new T.Color()},uCam:{value:new T.Vector3()},uHead:{value:new T.Vector3(0,1.2,0)},uT:{value:0},uGo:{value:new T.Vector4()},uFog:{value:1/31},uCap:{value:1},uOpen:{value:0},uHaz:{value:new T.Color()},uGlo:{value:new T.Color()},uZen:{value:new T.Color()},uRay:{value:new T.Color()},uAmb:{value:new T.Color(1,1,1)},uNight:{value:0},uDisc:{value:new T.Vector3(-.3,.215,-.95).normalize()},tC:{value:this.tx.crowns},uLit:{value:1},tN:{value:this.tx.noise},tS:{value:null},uSM:{value:Stage.key.shadow.matrix},uSI:{value:0},uFire:{value:new T.Vector4()},uRm:{value:new T.Vector4()},uRc:{value:1},uRs:{value:0},uLamp:{value:0},uMe:{value:0},uCld:{value:0},uIn:{value:0},uAl:{value:0},uLp:{value:Array.from({length:5},()=>new T.Vector4())},uWay:{value:Array.from({length:4},()=>new T.Vector2())},uFar:{value:new T.Vector2()},tL:{value:this.tx.leaves},tR:{value:this.tx.relief},tG:{value:this.tx.ground},tM:{value:this.tx.moss},tB:{value:this.tx.bark},tK:{value:this.tx.rock},tR1:{value:this.tx.r1},tR2:{value:this.tx.r2}};
    const mk=(o,extra)=>{ const m=new T.ShaderMaterial({fog:false,lights:false,toneMapped:false,...o}); m.uniforms={...U,...extra}; return m; }, G=this.GL;
    const leafV=`uniform vec2 uFar; uniform float uH0; ${this.VP} attribute vec4 ax; uniform vec3 uCam,uHead; uniform float uSee; attribute float ex; attribute vec3 root,tip; uniform float uN; uniform vec3 uP; uniform vec4 uGo; uniform float uT;
      /* how far, and about which axis, a leaf from A along D has to swing to clear someone standing at c: it turns about its own stem, so it keeps its length and shape */
      vec3 brush(vec3 A,vec3 D,vec2 go,vec2 c){ vec2 a=A.xz-c; float s=clamp((.012-dot(a,D.xz))/(dot(D.xz,D.xz)+.024),0.,1.), L=length(D); vec3 C=vec3(a+D.xz*s,A.y+D.y*s).xzy; float d=length(C.xz), push=smoothstep(.40,.04,d)*.27*smoothstep(2.05,1.6,C.y); if(push<=0.) return vec3(0.);
        vec2 w=C.xz+(a+D.xz*.5)*.35; w=w/(length(w)+.40)+go; float mw=length(w); vec3 to=normalize(vec3(w.x,-.10*mw-.001,w.y)), x=cross(D/L,to); float l=length(x), cap=atan(l,dot(D/L,to)); return x/max(l,.001)*smoothstep(0.,.5,l)*min(min(.95,cap),push*1.4/max(s*L,.28)*min(1.,mw)); }
      /* leaves between the camera and the walker, or crowding the lens, draw back to their stems as whole leaves */
      float gap(vec3 q){ return length(q-uCam)/1.1; }
      float part(vec3 A,vec3 D){ return smoothstep(.80,1.30,min(gap(A+D*.3),min(gap(A+D*.65),gap(A+D)))); }
      vec3 place(out vec3 nn){ vec3 b=iA.xyz-uP; mat3 M=pose(); float g=iA.w*grow(b); float ld=smoothstep(uN*.74,uN*.95,length(b.xz-uFar)); vec3 lp=root+(position-root)*(ex<.5?step(ld,.995):mix(1.,ex,ld)); if(ex<.5) fd_*=1.-ld; if(uSee>.5&&dot(b.xz-uFar,b.xz-uFar)<170.&&dot(tip-root,tip-root)>1e-4) lp=root+(lp-root)*part(M*root*g+b,M*(tip-root)*g); vec3 p=M*lp*g+b; nn=M*normal; float w=ax.x*iA.w, h=iB.w*6.283+ax.w*6.283, gust=.6+.4*sin(uT*.31+iA.x*.13+iA.z*.09); p+=vec3(sin(uT*1.1+h),sin(uT*1.63+h*1.7)*.55,cos(uT*.93+h*1.3))*w*.085*gust+vec3(sin(uT*4.1+h*3.),cos(uT*3.6+h*2.),0.)*w*.011;
        if(dot(b.xz,b.xz)<30.&&dot(tip-root,tip-root)>1e-4){ vec3 A=M*root*g+b, D=M*(tip-root)*g; vec3 v=brush(A,D,uGo.xy,vec2(0.)), v2=brush(A,D,uGo.xy*.6,uGo.zw)*.6; float m=length(v); v+=v2*(1.-smoothstep(0.,.9,m)); float q=length(v2); v+=v2*sin(uT*11.+h)*.055*smoothstep(0.,.5,q-m*.5);
          float an=length(v); if(an>.002){ vec3 k=v/an, e=p-A; float t=length(e)/length(D); an=min(an,1.35)*smoothstep(-.12,.75,t); float c=cos(an),s=sin(an); p=A+e*c+cross(k,e)*s+k*dot(k,e)*(1.-c); nn=nn*c+cross(k,nn)*s+k*dot(k,nn)*(1.-c); } } return p; }`;
    const leafA=`uniform sampler2D tL; varying vec2 vU; float cut(float a){ vec2 s=vU*2048.; float l=.5*log2(max(dot(dFdx(s),dFdx(s)),dot(dFdy(s),dFdy(s)))); a*=1.+max(0.,l)*.22; return clamp((a-.45)/max(fwidth(a),.0001)+.5,0.,1.); }`;
    this.leafM=side=>mk({side:T.DoubleSide,alphaToCoverage:true,vertexShader:leafV+`varying vec2 vU; varying vec3 vP,vN; varying vec4 vX; varying float vI,vH,vFd; void main(){ vec3 n; vP=place(n); vFd=fd_; vH=vP.y-iA.y+uP.y+uH0; vN=n; vU=uv; vX=ax; vI=iB.w; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+leafA+`uniform sampler2D tR; varying vec3 vP,vN; varying vec4 vX; varying float vI,vH,vFd; void main(){ vec4 t=texture2D(tL,vU); float a=cut(t.a); if(a<.02) discard; a*=grainL(vP); a=min(a,vFd+(ign()-.5)*.24*step(vFd,.995)); if(a<.1) discard;
        vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); float f=gl_FrontFacing?1.:-1.; N*=f;
        vec3 q0=dFdx(vP),q1=dFdy(vP); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 c0=cross(q1,N),c1=cross(N,q0), Tn=c0*s0.x+c1*s1.x, B=c0*s0.y+c1*s1.y; float mx=max(dot(Tn,Tn),dot(B,B)); if(mx>1e-20){ vec2 r=(texture2D(tR,vU).rg*2.-1.)*(1.-smoothstep(10.,24.,d)); mx=inversesqrt(mx); N=normalize(N+(Tn*r.x-B*r.y)*mx*f*.6); }
        float kd=vX.z; vec3 al=t.rgb; float h=fract(vI*7.31+vX.w*.37), h2=fract(vI*17.7+vX.w*2.9); if(kd<.5||kd>1.5) al*=mix(vec3(.62,.70,.66),vec3(1.06,1.03,.74),h)*mix(.68,1.14,h2); if(kd<.5) al=mix(al,vec3(.20,.125,.045),smoothstep(.93,1.,fract(vI*3.7+vX.w*5.3))*.32);
        float ao=vX.y*mix(.50,1.,smoothstep(0.,1.2,vH+.12))*thick(vP.xz+uP.xz), nl=dot(N,uSun), s=sunAt(vP,.006,vH); vec3 L=uSunC*s;
        vec3 c=al*(sky(N,ao)+L*max(nl*.85+.15,0.)*.62+(ember(vP,N)+ember(vP,-N)*.35)*ao); float th=max(-nl,0.)*.8+pow(max(dot(-V,uSun),0.),6.)*.5; vec3 tr=al*vec3(1.18,1.34,.36); c+=tr*(L*th*.66+vec3(.055,.065,.022)*uAmb*ao*(1.-abs(N.y)*.4));
        vec3 H=normalize(V+uSun); float gl=kd>1.5?.15:1., fr=.035+.42*pow(1.-max(dot(N,V),.12),5.); c+=L*pow(max(dot(N,H),0.),60.)*.07*gl +min(mist(reflect(-V,N)),vec3(.20,.23,.21))*(fr+.045*max(N.y,0.))*ao*(.55+.7*dot(t.rgb,vec3(1.5)))*gl;
        c=mix(c,mist(-V),haze(d,vH)); gl_FragColor=vec4(c,a); }`},{uR:{value:1},uFi:{value:0},uH0:{value:0},uN:{value:1},uSee:{value:1}});
    this.leafD=()=>mk({side:T.DoubleSide,vertexShader:leafV+`varying vec2 vU; void main(){ vec3 n; vec3 p=place(n); vU=uv; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,fragmentShader:`#include <packing>
      varying vec2 vU; uniform sampler2D tL; void main(){ if(texture2D(tL,vU).a<.45) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }`},{uR:{value:1},uFi:{value:0},uH0:{value:0},uN:{value:1},uSee:{value:0}});
    const solidV=`uniform vec3 uCam,uHead; uniform float uStem; uniform vec2 uFar; ${this.VP} attribute vec4 ax; uniform vec3 uP; uniform float uT; vec3 place(out vec3 nn){ vec3 b=iA.xyz-uP; mat3 M=pose(); float k=1.; vec3 p=M*position*iA.w*k*mix(1.,grow(b),step(ax.z,2.))+b; nn=M*normal; p+=vec3(sin(uT*.8+iB.w*6.),0.,cos(uT*.7+iB.w*9.))*ax.w*.4; return p; }`;
    this.solidM=()=>mk({alphaToCoverage:true,vertexShader:solidV+`varying vec2 vU; varying vec3 vP,vN,vL,vM; varying vec4 vX; varying float vH,vFd; void main(){ vec3 n; vP=place(n); vFd=fd_; vH=vP.y-iA.y+uP.y; vN=n; vM=normal; vL=position*iA.w+iB.w*7.; vU=uv; vX=ax; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+`uniform sampler2D tB,tK,tM,tR1,tR2; varying vec2 vU; varying vec3 vP,vN,vL,vM; varying vec4 vX; varying float vH,vFd; void main(){ float a=grain(vP); a=min(a,vFd+(ign()-.5)*.24*step(vFd,.995)); if(a<.1) discard; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN), al, q0=dFdx(vP), q1=dFdy(vP); float hg, mo;
        /* trunks and vines use their own wrap; boulders are papered from the side they face most, the joins mixed grain by grain */
        vec2 uv=vU*vec2(1.,1.15), s0=dFdx(uv), s1=dFdy(uv); bool rk=vX.z>.5; if(rk){ vec3 w=pow(abs(normalize(vM)),vec3(5.)), l=vL*.62, lx=dFdx(l), ly=dFdy(l); w/=w.x+w.y+w.z; float k=ign(); if(k<w.x){ uv=l.zy; s0=lx.zy; s1=ly.zy; } else if(k<w.x+w.y){ uv=l.xz; s0=lx.xz; s1=ly.xz; } else { uv=l.xy; s0=lx.xy; s1=ly.xy; } }
        vec4 g1=textureGrad(tR1,uv,s0,s1)-.502; vec2 gb; if(rk){ al=textureGrad(tK,uv,s0,s1).rgb*vec3(.82,.84,.76); gb=textureGrad(tR2,uv,s0,s1).zw-.502; } else { al=textureGrad(tB,uv,s0,s1).rgb*1.05; gb=g1.zw; } hg=dot(al,vec3(.4));
        vec2 nu=rk?vL.xz*.33+vL.y*.21:vU*.37; float n1=texture2D(tN,nu*.7).r, n2=texture2D(tN,nu+.3).g; mo=smoothstep(.42,.72,N.y*.42+(n1*.6+n2*.4)*.85+vX.y*.42-.14-hg*.35); vec3 mt=textureGrad(tM,uv,s0,s1).rgb; mt=mix(vec3(dot(mt,vec3(.3,.6,.1))),mt,.74)*mix(vec3(.55,.62,.45),vec3(1.12,1.,.62),n2); al=mix(al,mt,mo);
        float k=1.-smoothstep(8.,22.,d); if(k>0.){ vec2 g=mix(gb*(rk?1.5:2.2),g1.xy*1.3,mo)*k; vec3 c0=cross(q1,N),c1=cross(N,q0), T=c0*s0.x+c1*s1.x, B=c0*s0.y+c1*s1.y; float mx=max(dot(T,T),dot(B,B)); if(mx>1e-20) N=normalize(N-(T*g.x+B*g.y)*inversesqrt(mx)*sign(dot(q0,c0))); }
        float wet=vX.z*(1.-mo), ao=vX.x*mix(.5,1.,smoothstep(-.2,.9,vH)), nl=max(dot(N,uSun),0.), s=nl>0.||mo>.1?sunAt(vP,.006,vH):0.; vec3 L=uSunC*s; vec3 c=al*(sky(N,ao)+L*(nl*.62+mo*.08)+ember(vP,N)); vec3 H=normalize(V+uSun); c+=L*pow(max(dot(N,H),0.),30.)*.22*(.25+wet)+mist(reflect(-V,N))*(.03+.5*pow(1.-max(dot(N,V),0.),5.))*ao*(.2+wet*.6);
        c=mix(c,mist(-V),haze(d,vH)); gl_FragColor=vec4(c,a); }`},{uR:{value:1},uFi:{value:0},uStem:{value:0}});
    this.solidD=()=>mk({vertexShader:solidV+`void main(){ vec3 n; gl_Position=projectionMatrix*viewMatrix*vec4(place(n),1.); }`,fragmentShader:`#include <packing>
      void main(){ gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }`},{uR:{value:1},uFi:{value:0},uStem:{value:0}});
    this.landM=mk({vertexShader:`uniform vec3 uP; attribute vec4 g; varying vec3 vP,vN; varying vec2 vG; void main(){ vP=position-uP; vN=vec3(g.x,1.,g.y); vG=g.zw; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+`uniform sampler2D tG,tM,tK,tR1,tR2; uniform vec2 uWay[4]; uniform vec4 uRm; varying vec3 vP,vN; varying vec2 vG; float way(vec2 p){ float d=99.; for(int i=0;i<3;i++){ vec2 a=uWay[i],b=uWay[i+1]-a,q=p-a; d=min(d,length(q-b*clamp(dot(q,b)/dot(b,b),0.,1.))); } return d; } void main(){ vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); vec2 w=vP.xz+uP.xz; float n1=texture2D(tN,w*.06).r,n2=texture2D(tN,w*.23).g,n3=texture2D(tN,w*.017+.4).r;
        vec3 gr=mix(texture2D(tG,w*.95).rgb,texture2D(tG,mat2(.8,.6,-.6,.8)*w*.57+.3).rgb,.45), ms=mix(texture2D(tM,w*.5).rgb,texture2D(tM,mat2(.7,-.71,.71,.7)*w*.19).rgb,.4), rk=texture2D(tK,w*.8).rgb; gr=mix(vec3(dot(gr,vec3(.35,.5,.15))),gr,.72)*vec3(.80,.80,.62); ms=mix(vec3(dot(ms,vec3(.3,.6,.1))),ms,.74)*mix(vec3(.50,.55,.40),vec3(1.08,.95,.60),n1);
        float hG=dot(gr,vec3(.5)), path=1.-smoothstep(.35,1.25,vG.x+(n2-.5)*.8), m=clamp(.78-path*.55+(n1-.5)*1.7+(n2-.5)*.7+(n3-.5)*.8,0.,1.); float b=smoothstep(.36,.66,m+(.30-hG)*1.1); vec3 al=mix(gr*(1.-path*.12),ms,b); float bed=1.-smoothstep(.62,1.05,vG.y+(n2-.5)*.3), wet=1.-smoothstep(.75,1.6,vG.y); al=mix(al,rk*mix(vec3(.55,.52,.4),vec3(.75,.7,.55),n2),bed); float wy=0.; { float q=vG.x+(n2-.5)*.75+(texture2D(tN,w*.9).r-.5)*.35, k=(1.-smoothstep(.30,.72,q))*.72; vec3 e=vec3(.175,.108,.058)*(.60+.55*texture2D(tN,w*.55).g+.35*texture2D(tN,w*3.1).r); al=mix(al,e,k*(1.-bed)); } if(uRm.w>.5&&length(vP.xz-uRm.xz)<24.){ /* the path to the studio: bare earth, trodden smooth down the middle, crumbs and pebbles at its edges */ float q=way(vP.xz)+(n2-.5)*.62+(texture2D(tN,w*.9).r-.5)*.30; wy=1.-smoothstep(.60,.86,q); float p1=texture2D(tN,w*.55).g,p2=texture2D(tN,w*3.1).r; vec3 e=vec3(.215,.128,.066)*(.62+.55*p1+.35*p2)*mix(1.14,.80,smoothstep(.1,.7,q)); float pb=smoothstep(.60,.66,texture2D(tN,w*2.3+.37).b); e=mix(e,rk*1.05,pb*.55*smoothstep(.05,.5,q)); al=mix(al,e,wy); bed*=1.-wy; b*=1.-wy; } al*=1.-.45*wet; float h=dot(al,vec3(.6));
        float k=1.-smoothstep(6.,20.,d); if(k>0.){ vec2 g=mix(mix(texture2D(tR2,w*.95).xy,texture2D(tR1,w*.5).xy,b),texture2D(tR2,w*.8).zw,bed)-.502; N=normalize(N-vec3(g.x,0.,g.y)*1.35*k); }
        float ao=.80*smoothstep(.02,.42,length(vP.xz*vec2(1.))+.12)*mix(.62,1.,n2)*thick(w), s=sunAt(vP,.004,0.); vec3 L=uSunC*s, H=normalize(V+uSun); vec3 c=al*(sky(N,ao)+L*max(dot(N,uSun),0.)*.62+ember(vP,N)); c+=L*pow(max(dot(N,H),0.),24.)*(.03+.05*wet)+mist(reflect(-V,N))*(.02+.4*pow(1.-max(dot(N,V),0.),5.))*ao*(.10+wet*.28);
        c=mix(c,mist(-V),haze(d,0.)); gl_FragColor=vec4(c,1.); }`});
    this.waterM=mk({transparent:true,depthWrite:false,vertexShader:`uniform vec3 uP; attribute vec4 g; varying vec3 vP; varying vec4 vG; varying vec2 vF; void main(){ vP=position-uP; vG=g; vF=uv; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+this.WET+`varying vec3 vP; varying vec4 vG; varying vec2 vF; void main(){ if(vG.x<.004) discard; gl_FragColor=wet(vP,vG.x,vG.y,vF,vG.z); }`});
    this.farM=mk({vertexShader:`uniform vec3 uP; attribute vec4 g; varying vec3 vP,vN; varying float vR; void main(){ vP=position-uP; vN=g.xyz; vR=g.w; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+this.WET+`uniform sampler2D tC,tM; varying vec3 vP,vN; varying float vR;
        float trail(float z){ return 5.*sin(z*.045)+9.*sin(z*.0173+1.3)+1.2*sin(z*.11+.5)-9.25+46.*sin(z*.0071); } 
        void main(){ vec2 w=vP.xz+uP.xz; vec3 V=uCam-vP; float d=length(V); V/=d; float cx=trail(w.y)-54.-25.*cos((w.y+40.)*.020944)-7.*sin(w.y*.021+2.), W=14.+3.5*sin(w.y*.017), e=abs(w.x-cx)-W; if(e<0.){ vec4 c=wet(vP,2.*min(1.,-e*.4),0.,vec2(w.x-cx,w.y),1.); gl_FragColor=vec4(mix(vec3(.02,.03,.02),c.rgb,c.a),1.); return; }
          vec3 t=texture2D(tC,w*.0105).rgb, t2=texture2D(tC,mat2(.8,.6,-.6,.8)*w*.0037).rgb; vec3 vn=normalize(vN); float side=smoothstep(.86,.62,vn.y); if(side>0.){ vec2 q=vec2(abs(vn.x)>abs(vn.z)?w.y:w.x,vP.y+uP.y); t=mix(t,texture2D(tC,q*.0105).rgb,side); t2=mix(t2,texture2D(tC,q*.0037).rgb,side); } float cn=smoothstep(36.,58.,d)*smoothstep(1.,9.,e), n1=texture2D(tN,w*.0031).r; vec3 N=normalize(normalize(vN)-vec3(t.x-.502,0.,t.y-.502)*2.6*cn-vec3(t2.x-.502,0.,t2.y-.502)*1.8);
          vec3 al=mix(vec3(.008,.026,.009),vec3(.045,.088,.022),t.z*.75+n1*.35); al=mix(texture2D(tM,w*.21).rgb*.8,al,cn); float ao=mix(.7,t.z*t.z*1.9,cn)*mix(.7,1.15,t2.z), nl=max(dot(N,uSun),0.), bk=pow(max(dot(-V,uSun),0.),3.);
          vec3 c=al*(sky(N,ao)*1.1+uSunC*(nl*.62+bk*.25*t.z)*mix(dapple(vP,0.),1.,cn)); float m=haze(d,0.); c=mix(c,mist(-V),m);
          /* mist lies along the river and in the folds of the hills */
          float b=texture2D(tN,w*.0045+vec2(uT*.0011,0.)).r*.6+texture2D(tN,w*.013-vec2(uT*.0016,0.)).g*.4, lo=smoothstep(64.,4.,vR-40.*(b-.5))*smoothstep(.34,.60,b)*smoothstep(70.,210.,d), b2=texture2D(tN,w*.0021-vec2(uT*.0008,0.)).g, hi=smoothstep(34.,0.,abs(vR-105.-70.*(b2-.5)))*smoothstep(.46,.68,b)*smoothstep(200.,500.,d); c=mix(c,dawn(vec3(-V.x,.05,-V.z))*1.12+uAmb*.012,max(lo*.55,hi*.5)*uOpen); gl_FragColor=vec4(c,1.); }`});
    this.skyM=mk({side:T.BackSide,depthWrite:false,vertexShader:`varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }`,fragmentShader:G+`varying vec3 d; void main(){ vec3 n=normalize(d); gl_FragColor=vec4(mix(mist(n),heaven(n),(.12+.88*uOpen)*(1.-uIn*uIn)),1.); }`});
    this.rayM=mk({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`attribute vec4 iA; uniform vec3 uP,uSun,uCam; varying vec2 vU; varying vec3 vP; varying float vS; void main(){ vec3 b=iA.xyz-uP; float s=iA.w, L=13.+4.*fract(s*7.), w=.55+1.5*fract(s*13.); vec3 m=b+uSun*(position.y*L-.6), sd=normalize(cross(uSun,m-uCam)); vP=m+sd*position.x*w; vU=vec2(position.x*2.,position.y); vS=s; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+`varying vec2 vU; varying vec3 vP; varying float vS; void main(){ float d=length(uCam-vP), x=1.-vU.x*vU.x; vec3 V=(vP-uCam)/d; float n=texture2D(tN,vec2(vU.x*.10+vS*3.,vS+uT*.006)).r*.7+texture2D(tN,vec2(vU.x*.32+vS,vS*2.-uT*.004)).g*.5; float a=x*x*smoothstep(0.,.10,vU.y)*smoothstep(1.,.45,vU.y)*smoothstep(1.2,5.5,d)*smoothstep(-.5,2.5,d-length(uHead-uCam))*exp(-d*.035)*smoothstep(.38,.8,n)*(.35+.65*pow(max(dot(V,uSun)*.5+.5,0.),2.)); gl_FragColor=vec4(uSunC*vec3(1.,.92,.70)*a*.078*(1.-uOpen),1.); }`});
    this.moteM=mk({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:G.replace('uniform sampler2D tN,tS','uniform sampler2D tN,tS').replace(/float ign\(\)[\s\S]*$/,'')+`uniform float uPx; varying float vA,vB; void main(){ vec3 p=position*vec3(16.,5.,16.)+vec3(sin(uT*.23+position.y*40.),sin(uT*.17+position.x*50.)*.5,cos(uT*.2+position.z*60.))*.6; p=vec3(mod(p.x-uP.x,16.)-8.,p.y,mod(p.z-uP.z,16.)-8.); float d=length(p-uCam); vA=dapple(p,1.5)*smoothstep(.4,1.5,d)*smoothstep(12.,5.,d); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); float f=fract(position.x*91.7); vB=uNight*step(.62,f)*pow(max(sin(uT*(.7+f)+f*80.),0.),5.)*smoothstep(.5,1.5,d)*smoothstep(12.,7.,d); gl_PointSize=clamp(uPx*mix(.011,.05,step(.01,vB))/d,1.5,34.); }`,fragmentShader:`varying float vA,vB; uniform vec3 uSunC; uniform float uNight; void main(){ float r=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uSunC*vA*.32*smoothstep(1.,0.,r)+vec3(.62,1.,.16)*vB*(smoothstep(1.,0.,r)*.5+smoothstep(.45,.0,r)*3.),1.); }`},{uPx:{value:1000}}); },

  /* ================= making it ================= */
  async art(){ const J=Pack.H.jungle, im=k=>Pack.image(J[k]), T=THREE, tile=async(k,srgb)=>{ const t=new T.Texture(await im(k)); t.flipY=false; t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace; t.wrapS=t.wrapT=T.RepeatWrapping; t.generateMipmaps=true; t.minFilter=T.LinearMipmapLinearFilter; t.anisotropy=4; t.needsUpdate=true; return t; }, px=b=>{ const c=document.createElement('canvas'); c.width=b.width; c.height=b.height; const x=c.getContext('2d',{willReadFrequently:true}); x.drawImage(b,0,0); return x.getImageData(0,0,b.width,b.height); };
    const [c,a,relief,ground,moss,bark,rock,n,crowns]=await Promise.all([im('leaves'),im('alpha'),tile('relief'),tile('ground',1),tile('moss',1),tile('bark',1),tile('rock',1),im('noise'),tile('crowns')]); await tick();
    // colour and outline travel separately so leaf edges keep their colour, and meet again here
    const D=px(c), A=px(a).data, w=a.width/c.width; for(let i=0,n=D.width*D.height;i<n;i++) D.data[i*4+3]=A[i*4]; const L=new T.DataTexture(new Uint8Array(D.data.buffer),D.width,D.height,T.RGBAFormat); L.colorSpace=T.SRGBColorSpace; L.generateMipmaps=true; L.minFilter=T.LinearMipmapLinearFilter; L.magFilter=T.LinearFilter; L.anisotropy=4; L.needsUpdate=true; relief.wrapS=relief.wrapT=T.ClampToEdgeWrapping;
    const N=px(n), slope=async(ka,kb)=>{ const Z=512, g=async k=>{ const b=await im(k), c=document.createElement('canvas'); c.width=c.height=Z; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingQuality='high'; x.drawImage(b,0,0,Z,Z); const d=x.getImageData(0,0,Z,Z).data, h=new Float32Array(Z*Z); for(let i=0;i<h.length;i++) h[i]=d[i*4]*.35+d[i*4+1]*.5+d[i*4+2]*.15; return h; }, A=await g(ka),B=await g(kb), o=new Uint8ClampedArray(Z*Z*4), M=Z-1; for(let y=0;y<Z;y++) for(let x=0;x<Z;x++){ const i=y*Z+x,l=y*Z+(x-1&M),q=y*Z+(x+1&M),u=(y-1&M)*Z+x,v=(y+1&M)*Z+x; o[i*4]=128+(A[q]-A[l])*1.1; o[i*4+1]=128+(A[v]-A[u])*1.1; o[i*4+2]=128+(B[q]-B[l])*1.1; o[i*4+3]=128+(B[v]-B[u])*1.1; } const t=new T.DataTexture(new Uint8Array(o.buffer),Z,Z,T.RGBAFormat); t.wrapS=t.wrapT=T.RepeatWrapping; t.minFilter=T.LinearMipmapLinearFilter; t.magFilter=T.LinearFilter; t.generateMipmaps=true; t.anisotropy=4; t.needsUpdate=true; return t; }, r1=await slope('moss','bark'), r2=await slope('ground','rock'), nt=new T.DataTexture(new Uint8Array(N.data.buffer),N.width,N.height,T.RGBAFormat); nt.wrapS=nt.wrapT=T.RepeatWrapping; nt.minFilter=T.LinearMipmapLinearFilter; nt.magFilter=T.LinearFilter; nt.generateMipmaps=true; nt.needsUpdate=true; this.noise=N.data; this.tx={crowns,leaves:L,relief,r1,r2,ground,moss,bark,rock,noise:nt}; },
  async make(say){ if(this.group) return; this.ch=new Map(); this.cells=new Map(); Lodge.site(); Paths.B.clear(); Paths.E.clear(); this.tops=new Map(); this.dens=[.5,.8,1][S.quality]; this.full=this.reach=[.72,.9,1][S.quality]; this.keep_=this.want_=1; this.sun=new THREE.Vector3(-.36,.60,-.80).normalize();
    say('Growing the leaves',.15); await this.art(); say('Planting the forest',.45); await tick(); this.mats(); const g=this.group=new THREE.Group(); g.visible=false; Stage.scene.add(g); this.sp=this.species(); await tick(); Lodge.make(); this.set=[];
    const key=Stage.key, geo=(M,cap)=>{ const q=new THREE.InstancedBufferGeometry(); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(M.p),3)); q.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(M.n),3)); q.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(M.u),2)); q.setAttribute('ax',new THREE.BufferAttribute(new Float32Array(M.x),4)); q.setIndex(M.i); if(M.q.length){ const b=new THREE.InterleavedBuffer(new Float32Array(M.q),6); q.setAttribute('root',new THREE.InterleavedBufferAttribute(b,3,0)); q.setAttribute('tip',new THREE.InterleavedBufferAttribute(b,3,3)); q.setAttribute('ex',new THREE.BufferAttribute(new Float32Array(cap?M.e:M.e.map(()=>1)),1)); } return q; };
    const inst=cap=>{ const A=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4), B=new THREE.InstancedBufferAttribute(new Float32Array(cap*4),4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); return {A,B}; };
    for(const s of Object.values(this.sp)){ /* a ball around the whole plant, for asking whether any of it can be seen */ let y0=1e9,y1=-1e9,w=0; for(const m of [s.lod0.L,s.lod0.B,s.far?.L,s.far?.B]) if(m) for(let i=0;i<m.p.length;i+=3){ y0=Math.min(y0,m.p[i+1]); y1=Math.max(y1,m.p[i+1]); w=Math.max(w,m.p[i]*m.p[i]+m.p[i+2]*m.p[i+2]); } s.cy=(y0+y1)/2; s.top=y1; s.br=Math.hypot((y1-y0)/2,Math.sqrt(w))+.35; s.rock=/^rock/.test(s.name);
      for(const [lod,m] of [[0,s.lod0],[1,s.far]]) if(m){ const cap=lod||s.one?s.cap:Math.min(s.cap,1500), u={s,lod,cap,...inst(cap),n:0,ms:[]}; this.set.push(u); (s.u??=[])[lod]=u;
        for(const [M,leaf] of [[m.B,0],[m.L,1]]) if(M){ const q=geo(M,!lod&&!!s.far); q.setAttribute('iA',u.A); q.setAttribute('iB',u.B); q.instanceCount=0; const mt=(this['_m'+leaf+s.r+'_'+s.near]??=leaf?this.leafM():this.solidM()); mt.uniforms.uR.value=s.r*this.reach; if(s.name==='far') this.farMt=mt; if(leaf) mt.uniforms.uN.value=s.near*this.reach; else mt.uniforms.uStem.value=/palm|banana/.test(s.name)?1:0; if(leaf) mt.uniforms.uH0.value=s.h0||0; const o=new THREE.Mesh(q,mt); o.frustumCulled=false; o.userData.noAO=true; o.renderOrder=leaf?1:0; g.add(o); u.ms.push(o);
          if(!lod&&(leaf?s.cast&&!/tree|coco|roof|thick/.test(s.name):s.cast)){ const S0=s.sh??={s,cap:Math.min(cap,500),...inst(Math.min(cap,500)),n:0,ms:[]}, qs=geo(s.rock?s.far.B:M,!s.rock&&!!s.far); qs.setAttribute('iA',S0.A); qs.setAttribute('iB',S0.B); qs.instanceCount=0; const dm=(this['_d'+leaf+s.r+'_'+s.near]??=leaf?this.leafD():this.solidD()); dm.uniforms.uR.value=s.r*this.reach; if(leaf) dm.uniforms.uN.value=s.near*this.reach; const c=new THREE.Mesh(qs,mt); c.frustumCulled=false; c.userData.noAO=true; c.castShadow=true; c.customDepthMaterial=dm; c.onBeforeShadow=(r,ob,cm,sc)=>{ qs.instanceCount=sc===key.shadow.camera?S0.n:0; }; c.onAfterShadow=()=>{ qs.instanceCount=0; }; g.add(c); S0.ms.push(c); } } } }
    this.shs=Object.values(this.sp).map(s=>s.sh).filter(Boolean);
    { const n=this.GN=112, q=new THREE.BufferGeometry(), I=new Uint32Array(n*n*6); let o=0; for(let b=0;b<n;b++) for(let a=0;a<n;a++){ const i=b*(n+1)+a; I.set([i,i+n+1,i+1,i+1,i+n+1,i+n+2],o); o+=6; } q.setIndex(new THREE.BufferAttribute(I,1)); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array((n+1)*(n+1)*3),3)); q.setAttribute('g',new THREE.BufferAttribute(new Float32Array((n+1)*(n+1)*4),4)); this.land=new THREE.Mesh(q,this.landM); }
    { const R=this.WR=420,C=this.WC=10, q=new THREE.BufferGeometry(), I=[]; for(let b=0;b<R;b++) for(let a=0;a<C;a++){ const i=b*(C+1)+a; I.push(i,i+C+1,i+1,i+1,i+C+1,i+C+2); } q.setIndex(I); const n=(R+1)*(C+1); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3)); q.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2)); q.setAttribute('g',new THREE.BufferAttribute(new Float32Array(n*4),4)); this.water=new THREE.Mesh(q,this.waterM); this.water.renderOrder=4; }
    { const R=this.RR=170,C=this.RC=26, q=new THREE.BufferGeometry(), I=[]; for(let b=0;b<R;b++) for(let a=0;a<C;a++){ const i=b*(C+1)+a; I.push(i,i+C+1,i+1,i+1,i+C+1,i+C+2); } q.setIndex(I); const n=(R+1)*(C+1); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(n*3),3)); q.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2),2)); q.setAttribute('g',new THREE.BufferAttribute(new Float32Array(n*4),4)); this.flow=new THREE.Mesh(q,this.waterM); this.flow.renderOrder=4; }
    this.makeFar();
    this.sky=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),this.skyM); this.sky.renderOrder=3;
    { const q=new THREE.InstancedBufferGeometry(), p=[],I=[]; for(let k=0;k<=6;k++) p.push(-.5,k/6,0,.5,k/6,0); for(let k=0;k<6;k++) I.push(k*2,k*2+1,k*2+3,k*2,k*2+3,k*2+2); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(p),3)); q.setIndex(I); this.rA=new THREE.InstancedBufferAttribute(new Float32Array(70*4),4); q.setAttribute('iA',this.rA); this.rays=new THREE.Mesh(q,this.rayM); this.rays.renderOrder=6; }
    { const q=new THREE.BufferGeometry(), R=this.rng(5,5,5), p=new Float32Array(240*3).map(()=>R()); q.setAttribute('position',new THREE.BufferAttribute(p,3)); this.motes=new THREE.Points(q,this.moteM); this.motes.renderOrder=7; }
    for(const o of [this.land,this.water,this.flow,this.hills,this.sky,this.rays,this.motes]){ o.frustumCulled=false; o.userData.noAO=true; g.add(o); } this.off=[]; const m=Math.ceil(66/this.CELL)+1; for(let j=-m;j<=m;j++) for(let i=-m;i<=m;i++) this.off.push([i,j,Math.hypot(i,j)]); this.off.sort((a,b)=>a[2]-b[2]); this.off=this.off.filter(o=>o[2]*this.CELL<72); },
  /* the ground ahead is worked out a little at a time, before it is needed */
  scout(){ const s=16*this.LAT,i=Math.floor(this.pos.x/s),j=Math.floor(this.pos.z/s); if(this._si!==i||this._sj!==j){ this._si=i;this._sj=j; this.todo=[]; for(let b=-6;b<=6;b++) for(let a=-6;a<=6;a++) if(!this.ch.has((i+a)+','+(j+b))) this.todo.push([i+a,j+b,Math.hypot(a,b)]); this.todo.sort((p,q)=>q[2]-p[2]); } const t=this.todo.pop(); if(t) this.chunk(t[0],t[1]); },
  /* ---- the far country: rings of hills around the walker, reworked a little each frame as they travel */
  makeFar(){ const A=this.FA=[180,224,256][S.quality],K=this.FK=74, q=new THREE.BufferGeometry(), I=new Uint32Array(A*(K-1)*6); let o=0; for(let k=0;k<K-1;k++) for(let a=0;a<A;a++){ const b=(a+1)%A,i=k*A+a,j=k*A+b,l=i+A,m=j+A; I.set([i,j,l,j,m,l],o); o+=6; } q.setIndex(new THREE.BufferAttribute(I,1)); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(A*K*3),3)); q.setAttribute('g',new THREE.BufferAttribute(new Float32Array(A*K*4),4)); this.farM.side=THREE.DoubleSide; this.hills=new THREE.Mesh(q,this.farM); this.hills.renderOrder=2; this.job=null; this.fc=null; },
  crest(x,z,r){ let y=this.macro(x,z); const e=Math.abs(x-this.river(z))-this.rw(z), ss=this.ss; if(e<0) return this.rl(z)-(r<74?2.8:.12); const v=this.vista(x,z)?ss(70,110,r):1; y+=ss(54,82,r)*ss(1+Math.max(0,r-80)*.022,13+Math.max(0,r-80)*.07,e)*v*Math.min(8.5+6*this.n(x*.10,z*.10,80),Math.max(.3,Lodge.brow(x,z)-y)); y-=1.6*ss(47,40,r); return Lodge.inside(x,z,4)?Math.min(y,Lodge.c.y-1):y; },
  /* far above the trees the close-up forest gives way to the great landscape alone */
  modes(){ const want=Fly.on&&(this.gy-this.ground(this.pos.x,this.pos.z)>(this.hi?120:150)-Fly.B*85); if(want!==!!this.hiW){ this.hiW=want; this.job=null; this.fc=null; if(!want) this.layFar(1); } const h=!!this.hi; if(this.land.visible===h){ this.land.visible=this.water.visible=this.flow.visible=!h; this.laid=null; this._a=null; } },
  layFar(all){ const A=this.FA,K=this.FK,p=this.pos; if(!this.job){ if(!all&&this.fc&&Math.hypot(this.fc[0]-p.x,this.fc[1]-p.z)<14) return; const fs=Fly.on?1:0; this.job={hi:!!this.hiW,x:p.x+Fly.v.x*.35*fs,z:p.z+Fly.v.z*.35*fs,i:0,P:this._P??=new Float32Array(A*K*3),H:this._R??=new Float32Array(A*K)}; } const j=this.job,P=j.P,n=A*K,end=all?n:Math.min(n,j.i+(Fly.on?[700,1100,1500][S.quality]:420));
    for(;j.i<end;j.i++){ const a=j.i%A,k=j.i/A|0,r=j.hi&&!k?1.5:33*Math.pow(1.0615,k),t=a/A*Math.PI*2,x=j.x+Math.cos(t)*r,z=j.z+Math.sin(t)*r,o=j.i*3; P[o]=x; P[o+2]=z; P[o+1]=this.crest(x,z,j.hi?Math.max(r,120):r); j.H[j.i]=P[o+1]-this.rl(z); }
    if(j.i<n) return; const at=this.hills.geometry.attributes,G=at.g.array; at.position.array.set(P); for(let k=0;k<K;k++) for(let a=0;a<A;a++){ const i=k*A+a,l=k*A+(a+A-1)%A,m=k*A+(a+1)%A,u=Math.max(0,k-1)*A+a,v=Math.min(K-1,k+1)*A+a, ax=P[m*3]-P[l*3],ay=P[m*3+1]-P[l*3+1],az=P[m*3+2]-P[l*3+2],bx=P[v*3]-P[u*3],by=P[v*3+1]-P[u*3+1],bz=P[v*3+2]-P[u*3+2]; let nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx; const s=(ny<0?-1:1)/(Math.hypot(nx,ny,nz)||1); G[i*4]=nx*s;G[i*4+1]=ny*s;G[i*4+2]=nz*s;G[i*4+3]=j.H[i]; } at.position.needsUpdate=at.g.needsUpdate=true; this.fc=[j.x,j.z]; this.hi=j.hi; this.job=null; },
  layLand(){ const n=this.GN,L=this.LAT,a0=Math.round(this.pos.x/L)-n/2,b0=Math.round(this.pos.z/L)-n/2; if(this._a===a0&&this._b===b0||Math.abs(this._a-a0)<3&&Math.abs(this._b-b0)<3) return; this._a=a0;this._b=b0; const m=n+3,H=this._H??=new Float32Array(m*m),D=this._D??=new Float32Array(m*m); for(let q=(b0-1)>>4;q<=(b0+n+1)>>4;q++) for(let k=(a0-1)>>4;k<=(a0+n+1)>>4;k++){ const c=this.chunk(k,q),x0=Math.max(k*16,a0-1),x1=Math.min(k*16+15,a0+n+1),y0=Math.max(q*16,b0-1),y1=Math.min(q*16+15,b0+n+1); for(let y=y0;y<=y1;y++) for(let x=x0;x<=x1;x++){ const o=(y-b0+1)*m+x-a0+1,q=(y&15)*16+(x&15); H[o]=c[q]; D[o]=c[256+q]; } } const P=this.land.geometry.attributes.position,G=this.land.geometry.attributes.g; let i=0; for(let b=0;b<=n;b++){ const z=(b0+b)*L,st=this.stream(z),w=this.bank(z),br=this.brook(z),rv=this.river(z),rw=this.rw(z); for(let a=0;a<=n;a++,i++){ const x=(a0+a)*L; P.array[i*3]=x; const o=(b+1)*m+a+1; P.array[i*3+1]=H[o]; P.array[i*3+2]=z; G.array[i*4]=-(H[o+1]-H[o-1])/(2*L); G.array[i*4+1]=-(H[o+m]-H[o-m])/(2*L); G.array[i*4+2]=D[o]; G.array[i*4+3]=Math.min(br>.3?Math.abs(x-st)/w:9,1+(Math.abs(x-rv)-rw)/2.4); } } P.needsUpdate=G.needsUpdate=true;
    const strip=(m,R,C,s,cx,wd,lv,big)=>{ const W=m.geometry.attributes, z0=Math.round(this.pos.z/s)-R/2; let i=0; for(let b=0;b<=R;b++){ const z=(z0+b)*s,x0=cx(z),w=wd(z),y=lv(z), sl=big?0:Math.min(1.2,Math.abs(this.level(z-.3)-this.level(z+.3))/.6*.6), dir=big||this.climb(z+1)<this.climb(z-1)?1:-1, gone=!big&&this.brook(z)<.55; for(let a=0;a<=C;a++,i++){ const u=(a/C*2-1)*w,x=x0+u; W.position.array[i*3]=x; W.position.array[i*3+1]=y; W.position.array[i*3+2]=z; W.uv.array[i*2]=u; W.uv.array[i*2+1]=z*dir; W.g.array[i*4]=gone?-1:y-this.ground(x,z); W.g.array[i*4+1]=sl; W.g.array[i*4+2]=big; } } W.position.needsUpdate=W.uv.needsUpdate=W.g.needsUpdate=true; };
    strip(this.water,this.WR,this.WC,.2,z=>this.stream(z),z=>this.bank(z)*1.75,z=>this.level(z),0); strip(this.flow,this.RR,this.RC,.9,z=>this.river(z),z=>this.rw(z)+1.6,z=>this.rl(z),1); },
  /* what stands in the way: solid parts of the studio, and the hills themselves */
  veil_(ex,ey,ez,thr){ const O=this._O??=[]; O.length=0; if(Lodge.near(ex,ez,60)&&ey<Lodge.c.y+40) for(const q of Lodge.solids()){ const [a,b,c]=q, ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-b[0],vy=c[1]-b[1],vz=c[2]-b[2]; let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx; const l=Math.hypot(nx,ny,nz); nx/=l;ny/=l;nz/=l; let d=(ex-a[0])*nx+(ey-a[1])*ny+(ez-a[2])*nz; if(d<0){ nx=-nx;ny=-ny;nz=-nz;d=-d; } if(d<.35) continue; const P=[]; let mx=0,my=0,mz=0; for(const p of q){ mx+=p[0]/4;my+=p[1]/4;mz+=p[2]/4; } for(let i=0;i<4;i++){ const p=q[i],s=q[(i+1)%4], x1=p[0]-ex,y1=p[1]-ey,z1=p[2]-ez,x2=s[0]-ex,y2=s[1]-ey,z2=s[2]-ez; let x=y1*z2-z1*y2,y=z1*x2-x1*z2,z=x1*y2-y1*x2; const k=Math.hypot(x,y,z)||1, sg=(x*(mx-ex)+y*(my-ey)+z*(mz-ez))<0?-1:1; P.push(x/k*sg,y/k*sg,z/k*sg); } O.push({nx,ny,nz,d,P}); } const H=this._H8??=new Map(); H.clear(); this._ve=[ex,ey,ez,thr]; },
  RG:[4,6,9,12,16,20,25,30,36,42,49,56,64],
  hid(x,y,z,R,top,d){ const [ex,ey,ez,thr]=this._ve, rx=x-ex,ry=y-ey,rz=z-ez; for(const o of this._O){ const b=-(rx*o.nx+ry*o.ny+rz*o.nz); if(b<o.d+R) continue; const m=R+thr*Math.min(12,b/o.d); let ok=1; for(let i=0;i<12;i+=3) if(rx*o.P[i]+ry*o.P[i+1]+rz*o.P[i+2]<m){ ok=0; break; } if(ok) return true; }
    if(d<12||this.camA>14) return false; const RG=this.RG; let k=-1; while(k<RG.length-1&&RG[k+1]<d-R-1) k++; if(k<0) return false; const sl=(top+.5-ey)/Math.max(1,d-R)+.03, a=Math.atan2(rx,rz), w=Math.asin(Math.min(1,R/d)), i0=Math.floor((a-w)*14.3239),i1=Math.ceil((a+w)*14.3239); if(sl>.6) return false; for(let i=i0;i<=i1;i++){ const n=((i%90)+90)%90; let h=this._H8.get(n); if(!h){ h=new Float32Array(RG.length); const an=n/14.3239,s=Math.sin(an),c=Math.cos(an); let m=-9; for(let q=0;q<RG.length;q++){ m=Math.max(m,(this.ground(ex+s*RG[q],ez+c*RG[q])-ey-.25)/RG[q]); h[q]=m; } this._H8.set(n,h); } if(h[k]<sl) return false; } return true; },
  /* hand the right plants to the graphics card: near ones in full, far ones lighter, none that are out of sight */
  lay(force){ const cam=Stage.cam,c=cam.position, dir=this._dir??=new THREE.Vector3(); cam.getWorldDirection(dir); const p=this.pos, l=this.laid, cx=c.x+p.x,cy=c.y+this.gy,cz=c.z+p.z, thr=Fly.on?clamp(Fly.alt*.12,.9,6):Lodge.near(cx,cz,18)?.3:.9; if(!force&&l&&Math.hypot(cx-l.x,cz-l.z)<thr&&Math.abs(cy-l.y)<thr&&dir.x*l.dx+dir.y*l.dy+dir.z*l.dz>.9945&&l.f===cam.fov) return; this.laid={x:cx,y:cy,z:cz,dx:dir.x,dy:dir.y,dz:dir.z,f:cam.fov};
    const F=this._F??=new THREE.Frustum(), M4=this._M4??=new THREE.Matrix4(); F.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse.copy(cam.matrixWorld).invert())); const PL=F.planes, seen=(x,y,z,R,d)=>{ const m=-(R+thr+d*.11); for(let i=0;i<4;i++){ const q=PL[i],n=q.normal; if(n.x*x+n.y*y+n.z*z+q.constant<m) return false; } return true; }; this.seen=seen; this.veil_(cx,cy,cz,thr);
    // the patch of ground and air the sun's shadow picture covers
    const S8=this.sun, q0=2.6+.8*Lodge.inn, ax=-Math.sin(Cam.th)*q0, az=-Math.cos(Cam.th)*q0, hw=Math.tan(.215+.045*Lodge.inn), hl=Math.hypot(S8.x,S8.z)||1, rx=S8.z/hl,rz=-S8.x/hl, ux=-rz*S8.y,uy=rz*S8.x-rx*S8.z,uz=rx*S8.y, lit=(x,y,z,R)=>{ x-=ax;y-=.9;z-=az; const k=x*S8.x+y*S8.y+z*S8.z, w=(40-k)*hw+R+1.2; return Math.abs(x*rx+z*rz)<w&&Math.abs(x*ux+y*uy+z*uz)<w; };
    for(const u of this.set) u.n=0; for(const h of this.shs) h.n=0; const C=this.CELL,i0=Math.floor(cx/C),j0=Math.floor(cz/C), rr=this.reach, yaw=Math.atan2(dir.x,dir.z), fx=Math.sin(yaw),fz=Math.cos(yaw), half=Math.atan(Math.tan(cam.fov*Math.PI/360)*Math.max(cam.aspect,.6))+.36, co=Math.abs(dir.y)>.45?-2:Math.cos(half); let rays=0; const RA=this.rA.array, X0=p.x,Y0=this.gy,Z0=p.z, put=(u,q)=>{ const k=u.n++*4,a=u.A.array,b=u.B.array; a[k]=q[1];a[k+1]=q[2];a[k+2]=q[3];a[k+3]=q[4]; b[k]=q[5];b[k+1]=q[6];b[k+2]=q[7];b[k+3]=q[8]; };
    if(!this.hi) for(const [oi,oj,dc] of this.off){ const cc=dc*C; if(cc>66*rr+8) break; const mx=(i0+oi+.5)*C-cx,mz=(j0+oj+.5)*C-cz,md=Math.hypot(mx,mz); const pd=Math.hypot(mx+cx-p.x,mz+cz-p.z); if(md>13&&pd>20&&(mx*fx+mz*fz)/md<co-6/md) continue; const cell=this.cell(i0+oi,j0+oj);
      for(const q of cell.list){ const s=this.sp[q[0]], d=Math.hypot(q[1]-cx,q[3]-cz); if(d>s.r*rr||s.small&&q[8]>this.keep_) continue; if(Camp.bare&&Math.abs(q[1]-Camp.now.x)<8&&Math.abs(q[3]-Camp.now.z)<8&&!/tree|coco|rock|roof|arch/.test(q[0])&&Camp.bare.some(b=>Math.hypot(b[0]-q[1],b[1]-q[3])<b[2]+(s.r>40?1.4:s.small?-.25:.35))) continue; const k=q[4], R=s.br*k, x=q[1]-X0, y=q[2]-Y0+s.cy*k, z=q[3]-Z0, near=d<s.near*rr*(s.rock?Math.min(1,k*1.5):1);
        if(s.sh&&d<s.near*rr&&s.sh.n<s.sh.cap&&lit(x,y,z,R)) put(s.sh,q);
        const u=s.u[near?0:1]||s.u[0]; if(u.n>=u.cap||!seen(x,y,z,R,d)) continue; if(d>R+1.5&&this.hid(q[1],q[2]+s.cy*k,q[3],R,q[2]+s.top*k,d)) continue; put(u,q); }
      if(md<34&&rays<70&&(md<13||(mx*fx+mz*fz)/md>co-6/md)){ if(cell.ray===undefined){ const R=this.rng(i0+oi,j0+oj,55); cell.ray=[]; for(let t=0;t<7&&cell.ray.length<2;t++){ const x=(i0+oi+R())*C,z=(j0+oj+R())*C,y=this.ground(x,z); if(this.dapple(x,0,z)>.75) cell.ray.push([x,y,z,R()]); } } for(const r of cell.ray) if(rays<70) RA.set(r,rays++*4); } }
    { const s=this.sp.far,u=s.u[0],D=9,R0=s.r,fi=Math.floor(cx/D),fj=Math.floor(cz/D),m=Math.ceil(R0/D), far2=(this.opn>.02||this.camA>8); if(far2) for(let j=-m;j<=m;j++) for(let i=-m;i<=m;i++){ const x=(fi+i+this.h(fi+i,fj+j,91))*D,z=(fj+j+this.h(fi+i,fj+j,92))*D,dx=x-cx,dz=z-cz,d=Math.hypot(dx,dz); if(d>R0||d<44&&!this.hi||u.n>=u.cap||(dx*fx+dz*fz)/d<co-.04) continue; let t=this.tops.get((fi+i)+','+(fj+j)); if(t===undefined){ t=Math.abs(x-this.river(z))-this.rw(z)<5?null:this.crest(x,z,200); this.tops.set((fi+i)+','+(fj+j),t); } if(t===null||this.vista(x,z)&&d<95||t+3>Lodge.brow(x,z)) continue; const h=this.h(fi+i,fj+j,93); if(!seen(x-X0,t-1.6+h*2-Y0,z-Z0,7,d)) continue; const k=u.n++*4; u.A.array[k]=x;u.A.array[k+1]=t-1.6+h*2;u.A.array[k+2]=z;u.A.array[k+3]=(.8+h*.75); u.B.array[k]=h*6.28;u.B.array[k+1]=0;u.B.array[k+2]=0;u.B.array[k+3]=h; } if(this.tops.size>9000) this.tops.clear(); }
    if(this.farMt) this.farMt.uniforms.uFi.value=this.hi?0:58; this.rays.geometry.instanceCount=rays; this.rA.clearUpdateRanges(); this.rA.needsUpdate=true; for(const u of this.set){ for(const o of u.ms){ o.geometry.instanceCount=u.n; o.visible=u.n>0; } if(u.n) for(const a of [u.A,u.B]){ a.clearUpdateRanges(); a.addUpdateRange(0,u.n*4); a.needsUpdate=true; } } for(const h of this.shs) if(h.n) for(const a of [h.A,h.B]){ a.clearUpdateRanges(); a.addUpdateRange(0,h.n*4); a.needsUpdate=true; } },
  /* walking: solid things push back, water slows, the ground carries you */
  walk(dx,dz){ const p=this.pos, x0=p.x, z0=p.z, dep=(x,z)=>this.water_(x,z)-this.ground(x,z), wade=clamp(dep(p.x,p.z)/.35,0,1); this.wade=wade; const q=1-.4*wade-.2*clamp((dep(p.x,p.z)-.4)*2,0,1); dx*=q; dz*=q; /* no deeper than the waist: past that you follow the bank */ const deep=(x,z)=>{ const d=dep(x,z); return d>1&&d>dep(p.x,p.z); }; if(!deep(p.x+dx,p.z+dz)){ p.x+=dx; p.z+=dz; } else if(!deep(p.x,p.z+dz)) p.z+=dz; else if(!deep(p.x+dx,p.z)) p.x+=dx; const C=this.CELL,i=Math.floor(p.x/C),j=Math.floor(p.z/C); for(let t=0;t<2;t++) for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) for(const [x,z,r] of this.cell(i+a,j+b).col){ const ex=p.x-x,ez=p.z-z,d=Math.hypot(ex,ez),R=r+.24; if(d<R){ const k=d>1e-4?R/d:1; p.x=x+(d>1e-4?ex:R)*k; p.z=z+ez*k; } } if(!Camp.seat) for(const [x,z,r] of Mates.cols?.length?Camp.cols.concat(Mates.cols):Camp.cols){ const ex=p.x-x,ez=p.z-z,d=Math.hypot(ex,ez),R=r+.24; if(d<R){ const m=Math.min(R-d,.05)/Math.max(d,1e-3); p.x+=ex*m; p.z+=ez*m; } } Lodge.wall(p,x0,z0); },
  floor(x,z){ let y=0; for(const [a,b] of [[0,0],[.22,0],[-.22,0],[0,.22],[0,-.22]]) y+=Math.max(this.ground(x+a,z+b),Lodge.top(x+a,z+b))/5; return y; },

  /* ================= being there ================= */
  FOV(){ return UI.W>UI.H?46:clamp(46+(1.05-UI.W/UI.H)*24,46,60); },
  /* the camera keeps the distance it was given: whatever comes in the way is drawn see-through instead */
  room(th,want){ return want; },
  steer(dt){ this.near_=Cam.t.d; this.side=0; },
  sight(){ const c=Stage.cam,p=this.pos,D=(this.cine?Cam.d:Math.min(Cam.d,this.near_??Cam.d))+(Fly.on?Fly.pull:0); const q=Math.cos(Cam.ph), x=Cam.x+Math.sin(Cam.th)*q*D, z=Cam.z+Math.cos(Cam.th)*q*D; let y=Cam.y+Math.sin(Cam.ph)*D; const low=this.ground(p.x+x,p.z+z)-this.gy+.38, wl=this.water_(p.x+x,p.z+z)-this.gy+.3; for(const t of [.2,.4,.6,.8]) y=Math.max(y,(this.ground(p.x+x*t,p.z+z*t)-this.gy+.12-.30*(1-t))/t); y=Math.max(y,low,wl); c.position.set(x,Lodge.lid(p.x+x,p.z+z,Math.min(y,Cam.y+D*1.6)),z); Fly.shake(c.position); c.lookAt(Cam.x,Cam.y,Cam.z); c.near=.12; c.far=3400; c.updateMatrixWorld(); },
  step(dt){ if(!this.on) return; { const q=this.still(); if(q!==this._st){ this._st=q; document.body.classList.toggle('still',q); if(q&&UI.pad?.id!==null) UI.pad?.up?.(); } } this.t+=dt; this.dt_=dt; const U=this.U,p=this.pos,M=Move, go=M.speed*M.m*Char.k*dt*(Net.fw!==null?1+clamp(((Net.fq?.d||0)-2.6)*.14,0,.7):1); Camp.step(dt); Lodge.step(dt); Net.step(dt); if(go>0&&!Fly.on&&!Camp.seat) this.walk(Math.sin(M.face)*go,Math.cos(M.face)*go); Fly.rest(dt); if(Fly.on) Fly.step(dt); else { const y=this.floor(p.x,p.z); this.gy+=(y-this.gy)*(1-Math.exp(-dt*14)); }
    if(this.cine) this.film(dt); else { const h=(Char.H||1.7)*(Camp.seat?.50:.72); const t=Cam.t; t.x=t.z=0; t.y=h; Lodge.aim(t); Camp.aim(t); if(M.p&&performance.now()-(this.drag||0)>1600){ const e=Math.atan2(Math.sin(M.face+Math.PI-Cam.t.th),Math.cos(M.face+Math.PI-Cam.t.th)); if(!this.side) Cam.t.th+=Math.sin(e)*Math.min(1,Math.abs(e)*2)*dt*.75*M.m; } if(Fly.on){ Fly.aim?.(); t.y=h*.84; this.side=0; this.near_=this.room(Cam.th,Cam.t.d*Math.cos(Cam.ph))/Math.max(.2,Math.cos(Cam.ph)); } else if(Camp.bed) this.near_=Cam.t.d; else this.steer(dt); Cam.active=true; }
    { const g=this.go??=[p.x,p.z,0,0], k=1-Math.exp(-dt*5.5), n=dt>0?1/dt:0, f=1-Math.exp(-dt*7), vx=go>0?Math.sin(M.face)*go*n:0, vz=go>0?Math.cos(M.face)*go*n:0; if(Math.hypot(g[0]-p.x,g[1]-p.z)>3){ g[0]=p.x; g[1]=p.z; } g[0]+=(p.x-g[0])*k; g[1]+=(p.z-g[1])*k; const v=Math.hypot(vx,vz), q=v>0?Math.min(1,v/2.2)/v:0; g[2]+=(vx*q-g[2])*f; g[3]+=(vz*q-g[3])*f; U.uGo.value.set(g[2],g[3],g[0]-p.x,g[1]-p.z); }
    // the sun reaches the character through the same gaps as it reaches the ground
    this.trim(dt); this.clearing(dt); this.sky_(dt); const d=lerp(this.dapple(p.x,1.1,p.z),1,this.opn*.9); this.lit+=(d-this.lit)*(1-Math.exp(-dt*7)); this.light();
    U.uT.value=this.t; U.uP.value.set(p.x,this.gy,p.z); this.scout(); this.layFar(); if(!this.hi) this.layLand(); this.snd?.tick(dt); if((this.sv=(this.sv||0)+dt)>3){ this.sv=0; this.keep(); } },
  light(){ const s=Stage,k=.12+.88*this.lit; s.key.intensity=this.SUN*k*(this.bright??1); },
  /* ---- day and night. A day lasts DAY minutes and the dark hours pass quicker. Each row is the sky at one height of the sun:
     haze away from it, glow toward it, overhead, rays, direct light and the light of the open sky */
  DAY:16, hour:6.4, rush:0,
  SKY:[[-16,[.010,.019,.030],[.028,.050,.072],[.0028,.006,.015],[.035,.055,.075],[.42,.62,1,1.5],[.18,.27,.36]],[-7,[.022,.032,.056],[.075,.050,.060],[.006,.012,.032],[.10,.05,.04],[.42,.62,1,.9],[.34,.42,.56]],[-1.5,[.060,.070,.105],[.42,.135,.050],[.022,.040,.085],[.70,.22,.05],[1,.55,.28,0],[.70,.72,.80]],[4,[.105,.135,.165],[.62,.27,.075],[.055,.105,.17],[1,.46,.10],[1,.70,.38,6.2],[.92,.93,.95]],[14,[.135,.18,.215],[.44,.28,.13],[.060,.14,.26],[.70,.42,.17],[1,.84,.59,7.6],[1.05,1.06,1.03]],[40,[.20,.28,.35],[.34,.37,.37],[.055,.15,.33],[.45,.42,.34],[1,.92,.78,8.6],[1.15,1.2,1.2]],[90,[.21,.29,.37],[.34,.38,.40],[.055,.15,.34],[.42,.40,.34],[1,.94,.82,8.8],[1.18,1.22,1.22]]],
  /* where the sun (or, at night, the moon) stands: both climb over the far side of the river */
  arc(q,out,low){ const az=lerp(-.36,-2.75,q), top=Math.sin(Math.PI*clamp(q,0,1)), e=low?clamp(24+top*40,24,64)*Math.PI/180:(q<0?q*220:q>1?(1-q)*220:top*62)*Math.PI/180; return out.set(Math.sin(az)*Math.cos(e),Math.sin(e),-Math.cos(az)*Math.cos(e)); },
  sky_(dt){ const U=this.U,h0=this.hour; const dark=h0<5.4||h0>18.9; let v=24/(this.DAY*60)*(dark?1.7:1); if(this.rush>0){ const k=Math.min(this.rush,dt*2.6); this.rush-=k; v+=k/Math.max(dt,1e-4); } this.hour=(h0+v*dt)%24; const h=this.hour, q=(h-6)/12.4, day=q>-.06&&q<1.06, el=day?(q<0?q*220:q>1?(1-q)*220:Math.sin(Math.PI*q)*62):-16*this.ss(0,1.6,Math.min(Math.abs(h-(6-.06*12.4+24)),Math.abs(h-(6-.06*12.4)),Math.abs(h-(6+1.06*12.4))))-13.2*(1-this.ss(0,1.6,Math.min(Math.abs(h-(6-.06*12.4+24)),Math.abs(h-(6-.06*12.4)),Math.abs(h-(6+1.06*12.4)))));
    const K=this.SKY; let i=0; while(i<K.length-2&&el>K[i+1][0]) i++; const a=K[i],b=K[i+1],t=clamp((el-a[0])/(b[0]-a[0]),0,1), m=j=>a[j].map((x,n)=>lerp(x,b[j][n],t)); const L=m(5),A=m(6); U.uHaz.value.setRGB(...m(1)); U.uGlo.value.setRGB(...m(2)); U.uZen.value.setRGB(...m(3)); U.uRay.value.setRGB(...m(4)); U.uAmb.value.setRGB(...A);
    const nq=((h-18.75+24)%24)/11.1, moon=!day; this.night=this.ss(-3,-12,el); U.uNight.value=moon?this.night:0; this.arc(moon?.08+nq*.84:q,this.sun,1); this.arc(moon?.10+nq*.8:q,U.uDisc.value,0); const s=L[3]*(moon?this.ss(-6,-11,el):this.ss(-1.5,2,el)); U.uSunC.value.setRGB(L[0]*s,L[1]*s,L[2]*s); this.bright=s/7.6; this.tone=L; const amb=(A[0]+A[1]+A[2])/3; this.amb=amb;
    const S0=Stage; S0.key.color.setRGB(L[0],lerp(L[1],1,.12),lerp(L[2],1,.12)); S0.scene.environmentIntensity=.85*Math.min(1.05,amb*.96+.02); S0.rim.intensity=16*lerp(.10,1,Math.min(1,amb)); S0.rim2.intensity=.5*Math.min(1,amb); S0.fill.intensity=.12*amb; S0.r.toneMappingExposure=lerp(1,1.75,this.ss(3,-8,el)); Camp.glow(); Lodge.glow(); if(this.dial) this.dial(h,moon); this.clock?.(); },
  /* back to where every walk begins. Camp, time of day and character stay as they are */
  async restart(){ if(!this.on||this.busy||this.cine) return; this.busy=1; const v=$('#veil'); $('#veilT').textContent='Back to the start of the trail'; $('#veil i').style.width='100%'; v.classList.add('on'); Move.stick.mag=0; await new Promise(q=>setTimeout(q,600)); try{ Fly.drop(); Lodge.off(); Camp.stand(); this.pos.x=this.trail(0); this.pos.z=0; this.walk(0,0); this.gy=this.floor(this.pos.x,this.pos.z); this.go=null; const d=Math.atan2(this.trail(-6)-this.pos.x,-6); Move.face=Move.to=d; Move.m=0; Object.assign(Cam.t,{th:d+Math.PI,ph:.15,d:3.8}); Cam.th=Cam.t.th; Cam.ph=.15; Cam.d=3.8; this.near_=undefined; this.side=0; this.laid=null; this.job=null; this.layFar(1); this.layLand(); Stage.cut=1; this.keep(); await new Promise(q=>setTimeout(q,450)); }finally{ v.classList.remove('on'); this.busy=0; } UI.toast('Follow the dirt trail ahead. The yoga studio is a short walk up, on the left'); },
  opn:0,
  /* the view clears as you come out of the trees, or rise above them */
  clearing(dt){ const c=Stage.cam.position,p=this.pos, ca=this.camA=this.gy+c.y-this.ground(p.x+c.x,p.z+c.z), up=this.ss(9,17,Math.max(c.y>9&&!Fly.on?c.y:0,ca)), o=Math.max(this.open(p.x,p.z),up); this.opn+=(o-this.opn)*(dt?1-Math.exp(-dt*1.6):1); const U=this.U,k=this.opn; U.uOpen.value=k; U.uAl.value=this.ss(60,420,Fly.on?this.gy-this.rl(p.z):0); Fly.drift(dt); U.uFog.value=lerp(1/31,1/170,k)*(this.thin||1); U.uCap.value=lerp(1,.20,k); const m=this.U.uHaz.value,g=this.U.uGlo.value; Stage.scene.fog.color.setRGB((m.r+g.r)*.6,(m.g+g.g)*.7,(m.b+g.b)*.8); },
  /* once a frame, after the camera has settled */
  /* a phone that is still behind at the lowest resolution gets a slightly smaller, sparser forest */
  keep_:1, want_:1,
  ease(){ const m=Stage.ms; if(this.want_>.5) this.want_*=.9; if(this.want_<.8&&m.samples>2){ m.samples=2; m.dispose(); } },
  trim(dt){ if(this.keep_<=this.want_+.001) return; this.keep_=Math.max(this.want_,this.keep_-dt*.05); this.reach=this.full*lerp(.72,1,this.keep_); for(const k in this) if(/^_[md][01]\d/.test(k)){ const [a,b]=k.slice(3).split('_'), u=this[k].uniforms; u.uR.value=a*this.reach; if(u.uN) u.uN.value=b*this.reach; } this.thin=1+.25*(1-this.keep_); },
  mo:0,
  ready(){ const U=this.U,c=Stage.cam; { const e=c.matrixWorld.elements,l=this._e??=e.slice(); let d=0; for(let i=8;i<15;i++) d+=Math.abs(e[i]-l[i]); this._e=e.slice(); this.mo=Math.max(clamp(d*14,0,1),Move.m,Fly.on?Fly.mo:0,this.mo*.8); } U.uCam.value.copy(c.position); U.uFar.value.set(c.position.x,c.position.z); U.uHead.value.set(0,(Char.H||1.7)*(Camp.seat?.45:.62),0); if(Poses.bench) Poses.bench.visible=false; U.uSI.value=Stage.turn; U.tS.value=Stage.key.shadow.map?.texture||null; this.motes.visible=!(Fly.on&&Fly.alt>12); this.moteM.uniforms.uPx.value=Stage.ms.height; this.lay(); Stage.movers(); Fly.optics(this.dt_||0); Net.tags(); },
  /* sitting, lying or on the mat: only the button gets you up again */
  still(){ return !!(this.on&&(Camp.seat||Camp.bed||Lodge.me?.p&&!Lodge.me.over)); },
  /* who was tapped: friends at the fire, or saved characters in the class */
  pick(x,y){ if(this.cine||this.busy) return; const c=Stage.cam,p=this.pos,L=[],see=(q,wx,wy,wz)=>{ if(q.mesh.visible&&q.name) L.push([q,wx-p.x,wy-this.gy,wz-p.z]); }; if(Camp.now) for(const q of Mates.people){ const [a,b]=Camp.at(Camp.now,q.u,q.v); see(q,a,Camp.now.y+(q.y||0),b); } for(const q of Lodge.people){ const [a,b]=Lodge.out(q.mx,q.mz); see(q,a,Lodge.c.y,b); } let best=null,bd=1; if(Net.on) for(const q of Net.peers.values()) if(q.X!==undefined&&q.person?.mesh.visible) L.push([{net:q,h:q.f&3?1:1.75},q.X-p.x,q.Y-this.gy-(q.f&3?.55:.95),q.Z-p.z]); const V=(X,Y,Z)=>{ const v=new THREE.Vector3(X,Y,Z).project(c); return v.z>1?null:[(v.x*.5+.5)*UI.W,(.5-v.y*.5)*UI.H]; }; for(const [q,X,Y,Z] of L){ const a=V(X,Y,Z),b=V(X,Y+(q.h||1.7),Z); if(!a||!b) continue; const h=Math.max(30,a[1]-b[1]), d=Math.max(Math.abs(x-(a[0]+b[0])/2)/(h*.26+12),Math.abs(y-(a[1]+b[1])/2)/(h*.55+8)); if(d<bd){ bd=d; best=q; } } if(best) best.net?Net.bio(best.net):Life.meet(best.name); },
  keep(){ try{ localStorage.setItem('btl.jungle',JSON.stringify({x:+this.pos.x.toFixed(2),z:+this.pos.z.toFixed(2),f:+Move.face.toFixed(2),h:+this.hour.toFixed(2)})); }catch(e){} },
  /* the arrival: down from the canopy, past the character's face, and round to walk behind them */
  FILM:[[0,.42,-.03,9,21],[2.6,.40,.02,9.5,18.5],[5.2,-.25,.16,8,9],[7.4,-1.7,.16,4.6,1.9],[9.0,-2.72,.03,2.55,1.42],[10.4,-2.2,.05,2.75,1.36],[12.8,0,.15,3.8,1.25]],
  film(dt){ const K=this.FILM,c=this.cine; c.t+=dt*(c.skip?3.2:1); const t=c.t,n=K.length-1,k=(Char.H||1.7)/1.7; let i=0; while(i<n-1&&t>K[i+1][0]) i++; const a=K[i],b=K[i+1],h=b[0]-a[0],u=clamp((t-a[0])/h,0,1), q=j=>{ const m=e=>e<=0||e>=n?0:(K[e+1][j]-K[e-1][j])/(K[e+1][0]-K[e-1][0]), m0=i===0?(b[j]-a[j])/h*.35:m(i), m1=m(i+1),u2=u*u,u3=u2*u; return (2*u3-3*u2+1)*a[j]+(u3-2*u2+u)*h*m0+(-2*u3+3*u2)*b[j]+(u3-u2)*h*m1; };
    Object.assign(Cam,{th:this.home+q(1),ph:q(2),d:q(3)*(q(3)<8?k:1),x:0,y:q(4)*k,z:0}); Object.assign(Cam.t,{th:Cam.th,ph:Cam.ph,d:Cam.d,x:0,y:Cam.y,z:0}); Cam.active=true; if(t>=K[n][0]){ this.cine=null; this.near_=Cam.d; document.body.classList.remove('film'); this.drag=0; } },
  async enter(){ if(this.on||this.busy) return; UI.bio(false); this.busy=1; const v=$('#veil'), say=(t,p)=>{ $('#veilT').textContent=t; $('#veil i').style.width=Math.round(p*100)+'%'; }; v.classList.add('on'); say('Finding the trail',.05); this.sound(1);
    try{ await new Promise(r=>setTimeout(r,420)); this.was={idle:S.idle,pose:S.mhPose,backdrop:S.backdrop}; S.idle=1; if(Poses.leave()){ UI.changed(['mhPose'],false); UI.posed(); } await this.make(say); await Cast.gather(say); if(Net.want) await Net.begin(say); say('Letting the light in',.8); await tick();
      let o=null; try{ o=JSON.parse(localStorage.getItem('btl.jungle')||'null'); }catch(e){} if(!o||!isFinite(o.x+o.z)) o={x:this.trail(0),z:0,f:Math.PI}; o=Net.place(o); if(this.water_(o.x,o.z)-this.ground(o.x,o.z)>.7||Math.abs(o.x-this.trail(o.z))>2e4) o.x=this.trail(o.z); Object.assign(this.pos,{x:o.x,z:o.z}); this.hour=isFinite(o.h)?o.h:6.4; this.sky_(0); this.walk(0,0); this.gy=this.floor(this.pos.x,this.pos.z); Move.face=Move.to=o.f; this.home=o.f-Math.PI; Move.stick.mag=0;
      this.on=true; document.body.classList.add('adv','film'); $('#advName').textContent=$('#filmName').textContent=S.name; await this.dress(); UI.layout(); this.cine={t:0}; this.film(0); this.sight(); say('Raising the mountains',.88); await tick(); this.layFar(1); if(Net.on&&!Net.host){ this.busy=0; Net.settle(); this.busy=1; } else { Camp.load(); Net.settle(); } this.step(0); this.ready(); await Stage.ready([Stage.scene]); say('Ready',1); Stage.cut=1; Stage.touch(); await tick(); await new Promise(r=>setTimeout(r,250)); this.cine={t:0}; this.film(0); this.sight(); this.clearing(0); v.classList.remove('on'); this.busy=0; }
    catch(e){ console.error(e); this.busy=0; this.on=false; this.sound(0); document.body.classList.remove('adv','film','still'); this._st=false; v.classList.remove('on'); if(this.group) this.group.visible=false; Stage.key.decay=2; await Char.stage(true); UI.layout(); UI.toast('The jungle could not be loaded. Check your connection and try again.'); } },
  /* swap the studio for the forest */
  SUN:3.3,
  async dress(){ const s=Stage; s.cyc.visible=s.disc.visible=false; this.group.visible=true; s.gtao.enabled=false; s.scene.background=null; s.scene.fog.density=.012; s.scene.fog.color.setRGB(.36,.46,.40); s.cam.fov=this.FOV(); s.bloom.enabled=true; s.bloom.strength=.34; await s.setEnv('Forest',.9,0,.85); s.scene.background=null;
    s.key.color.setRGB(1,.80,.50); s.key.decay=0; s.key.shadow.camera.near=8; s.key.shadow.camera.far=72; s.key.shadow.normalBias=.02; s.rim.color.setRGB(.62,.86,.72); s.rim.intensity=16; s.rim2.color.setRGB(.7,.95,.75); s.rim2.intensity=.5; s.outU.vig.value=.46; s.outU.film.value=1; s.outU.sat.value=1.0; s.outU.grain.value=.018; s.outU.sharp.value=.4; this.U.uSunC.value.setRGB(1,.84,.59).multiplyScalar(7.6); Move.track.visible=false; },
  async leave(){ if(!this.on||this.busy) return; this.busy=1; const v=$('#veil'); $('#veilT').textContent='Back to the studio'; $('#veil i').style.width='100%'; v.classList.add('on'); await new Promise(r=>setTimeout(r,420)); this.keep(); if(Net.on) Net.stop(); Fly.drop(); Lodge.off(); Lodge.bt=0; Camp.stand(); Camp.act=0; $('#aAct').hidden=true; this.sound(0); this.shut?.(); this.on=false; this.cine=null; this.group.visible=false; Stage.outU.film.value=0; const k=Stage.key; k.decay=2; k.shadow.camera.near=1; k.shadow.camera.far=9; document.body.classList.remove('adv','film','still'); this._st=false; S.idle=this.was.idle; if(this.was.pose){ S.mhPose=this.was.pose; UI.changed(['mhPose'],false); } Move.stick.mag=0; Move.home(); Object.assign(Move,{face:0,m:0,r:0,speed:0}); Idle.step(.016); await Char.stage(true); Stage.cam.fov=S.fov; UI.fitted=''; UI.layout(); Cam.t.th=.42; Cam.go('full',true); Cam.t.th=Cam.th=.42; Cam.t.ph=Cam.ph=.02; Cam.apply(); Stage.cut=1; Stage.touch(); await tick(); v.classList.remove('on'); this.busy=0; },
  /* ---- the sounds are in sound.js */
  quiet:false,
  sound(on){ if(!this.snd&&on){ try{ this.snd=Sound.make(); }catch(e){ return; } }
    const s=this.snd; if(!s) return; const v=on&&!this.quiet?.75:0; if(v) s.x.resume(); s.m.gain.setTargetAtTime(v,s.x.currentTime,v?1.1:.12); if(!v) setTimeout(()=>{ if(!this.on||this.quiet) s.x.suspend(); },700); }
};
/* ============================================================
   PATHS: footpaths without end. Lanes run the length of the country side by side: one along each bank of the
   river, the main trail, and level after level up the mountains on both sides. Between neighbouring lanes, slanting
   paths branch off and join, so every fork leads somewhere and nothing ever stops. All of it comes from the same
   arithmetic for everyone, so friends in a shared game walk the same paths.
   Lanes are numbered from the river: -1 the near bank, 0 the main trail, 1,2,3… up the mountain; -2 the far bank, -3,-4… up the other side.
   ============================================================ */
const Paths={
  S:62, UP:40, M:5, B:new Map(), E:new Map(),
  /* where a lane lies at this point along the river */
  lane(L,z){ const W=World; if(!L) return W.trail(z); const T=W.trail(z), w=(W.n(z*.021,L*7.7,81)-.5)*2+(W.n(z*.057,L*3.1,82)-.5)*.7; if(L>0) return T+this.UP*L+w*13; const R=W.river(z),k=W.rw(z); if(L===-1){ const b=R+k+5+(w+1)*2.2, g=T-b; /* where the bank comes close, the two paths are one */ return T-Math.max(0,g)*W.ss(5,13,g); } return L===-2?R-k-5.5-(w+1)*2.4:R-k-6-(this.UP+6)*(-2-L)-w*13; },
  node(L,k){ return (k+(World.h(L,k,83)-.5)*.42)*this.S; },
  /* the slanting path from a lane to the next one up: 0 none, or which way along the river it leans */
  joins(L,k){ if(L===-2) return 0; const W=World,h=W.h(L,k,84); if(h>(L===-1?.42:.66)) return 0; const s=W.h(L,k,85)<.5?-1:1, a=this.node(L,k),b=this.node(L+1,k+s); if(L===-1){ let g=0; for(const z of [a,b]) g=Math.max(g,W.trail(z)-this.lane(-1,z)); if(g<9) return 0; } const c=Lodge.c; if(L===-1&&c&&Math.abs((a+b)/2-c.z)<75) return 0; return s; },
  /* one stretch of path as points two metres apart, each with the height the ground is levelled to */
  edge(L,k,j){ const key=L+','+k+','+j; let e=this.E.get(key); if(e!==undefined) return e; const W=World; e=null; let s=1,z0,z1; if(j){ s=this.joins(L,k); z0=this.node(L,k); z1=s?this.node(L+1,k+s):0; } else { z0=this.node(L,k); z1=this.node(L,k+1); }
    if(s&&(L||j)){ const n=Math.max(6,Math.ceil(Math.hypot(z1-z0,j?this.UP:0)/2)), P=new Float32Array((n+1)*3); let x0=1e9,x1=-1e9; for(let i=0;i<=n;i++){ const t=i/n,z=lerp(z0,z1,t), x=j?lerp(this.lane(L,z),this.lane(L+1,z),W.ss(0,1,t))+Math.sin(t*Math.PI)*Math.sin(t*9+k)*2.2:this.lane(L,z); P[i*3]=x; P[i*3+2]=z; x0=Math.min(x0,x); x1=Math.max(x1,x); }
      const y=[]; for(let i=0;i<=n;i++) y.push(W.lay0(P[i*3],P[i*3+2])); for(let i=0;i<=n;i++){ let a=0,m=0; for(let q=-3;q<=3;q++){ const v=y[i+q]; if(v!==undefined){ const g=4-Math.abs(q); a+=v*g; m+=g; } } P[i*3+1]=a/m; }
      /* ends meet the other path at its own height */ e={P,n,x0,x1,z0:Math.min(z0,z1),z1:Math.max(z0,z1)}; }
    if(this.E.size>4000) this.E.clear(); this.E.set(key,e); return e; },
  near(x,z){ const W=World,T=W.trail(z),R=W.river(z); return x>T?Math.round((x-T)/this.UP):x>R?-1:-2-Math.max(0,Math.round((R-W.rw(z)-6-x)/(this.UP+6))); },
  /* the stretches that touch one square of ground, worked out once */
  cell(i,j){ const key=i*131071+j; let c=this.B.get(key); if(c!==undefined) return c; const C=World.CELL,M=this.M,x0=i*C-M,x1=i*C+C+M,z0=j*C-M,z1=j*C+C+M, k0=Math.floor((j+.5)*C/this.S), l=this.near((i+.5)*C,(j+.5)*C); const S=[]; for(let L=l-2;L<=l+2;L++) for(let k=k0-2;k<=k0+2;k++) for(let q=0;q<2;q++){ const e=this.edge(L,k,q); if(!e||e.x1<x0||e.x0>x1||e.z1<z0||e.z0>z1) continue; const P=e.P; for(let a=0;a<e.n;a++){ const o=a*3; if(Math.max(P[o],P[o+3])<x0||Math.min(P[o],P[o+3])>x1||Math.max(P[o+2],P[o+5])<z0||Math.min(P[o+2],P[o+5])>z1) continue; S.push(P[o],P[o+1],P[o+2],P[o+3],P[o+4],P[o+5]); } }
    c=S.length?Float32Array.from(S):null; if(this.B.size>9000) this.B.clear(); this.B.set(key,c); return c; },
  /* how far to the nearest of these paths (9 when none is close), and the height it is dug at */
  hy:0, d(x,z){ const C=World.CELL,s=this.cell(Math.floor(x/C),Math.floor(z/C)); if(!s) return 9; let b=81,hy=0,wt=0; for(let i=0;i<s.length;i+=6){ const ax=s[i],az=s[i+2],ux=s[i+3]-ax,uz=s[i+5]-az,t=clamp(((x-ax)*ux+(z-az)*uz)/(ux*ux+uz*uz),0,1),dx=x-ax-ux*t,dz=z-az-uz*t,q=dx*dx+dz*dz; if(q<b) b=q; if(q<16){ const w=1/(q*q+.02); hy+=(s[i+1]+(s[i+4]-s[i+1])*t)*w; wt+=w; } } this.hy=wt?hy/wt:0; const d=Math.sqrt(b); return d<this.M?d*1.12:9; },
  /* a little pile of stones marks where the way divides */
  marks(i,j){ const W=World,C=W.CELL,k0=Math.floor((j+.5)*C/this.S),l=this.near((i+.5)*C,(j+.5)*C),O=[]; for(let L=l-2;L<=l+1;L++) for(let k=k0-2;k<=k0+2;k++){ const s=this.joins(L,k); if(!s) continue; for(const [A,K,g] of [[L,k,1],[L+1,k+s,-1]]){ const z=this.node(A,K)+s*g*9, x=this.lane(A,z)-g*1.15; if(Math.floor(x/C)===i&&Math.floor(z/C)===j) O.push([x,z]); } } return O; }
};
/* ============================================================
   CAMP: a tent, or a hammock with bug net and tarp, a campfire and a log to sit on.
   Everything is shaped here; the fire lights the forest and the character around it.
   ============================================================ */
const Camp={
  now:null, seat:false, fl:0, parts:{}, pads:[], cols:[], want:{shelter:'tent',fire:1,log:1,pals:1},
  A0:null,
  /* ---- finding a good spot: dry, fairly level, clear of trunks and boulders */
  clear(x,z,r){ if(Lodge.near(x,z,17)){ const [X,Z]=Lodge.loc(x,z); if(Math.abs(X)<9+r&&Math.abs(Z)<10.5+r||X>0&&X<15&&Lodge.toWay(x,z)<1.2+r) return false; } const W=World,C=W.CELL,i=Math.floor(x/C),j=Math.floor(z/C); for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) for(const [cx,cz,cr,t] of W.cell(i+a,j+b).col) if(Math.hypot(cx-x,cz-z)<r+cr*(t?1.5:1)) return false; if(W.water_(x,z)>-1e3&&W.water_(x,z)>W.ground(x,z)-.3) return false; const e=Math.abs(x-W.river(z))-W.rw(z); return e>r+1&&(W.brook(z)<.3||Math.abs(x-W.stream(z))>W.bank(z)*1.7+r); },
  at(c,u,v){ const a=Math.cos(c.rot),b=Math.sin(c.rot); return [c.x+u*a+v*b,c.z-u*b+v*a]; },
  /* two living trees the right distance apart, with nothing between them */
  trees(){ const W=World,p=W.pos,C=W.CELL,i=Math.floor(p.x/C),j=Math.floor(p.z/C),T=[]; for(let b=-3;b<=3;b++) for(let a=-3;a<=3;a++) for(const q of W.cell(i+a,j+b).col) if(q[3]&&q[2]>.15) T.push(q); let best=null; for(let a=0;a<T.length;a++) for(let b=a+1;b<T.length;b++){ const A=T[a],B=T[b],d=Math.hypot(A[0]-B[0],A[1]-B[1])-A[2]-B[2], ya=W.ground(A[0],A[1]),yb=W.ground(B[0],B[1]); if(d<3.3||d>6.2||Math.abs(ya-yb)>1) continue; const mx=(A[0]+B[0])/2,mz=(A[1]+B[1])/2; if(!this.clear(mx,mz,.9)) continue; const far=Math.hypot(mx-p.x,mz-p.z); if(far>17) continue; const al=Math.atan2(-(B[1]-A[1]),B[0]-A[0]); for(const f of [0,Math.PI]){ const c={x:mx,z:mz,rot:al+f}, [fx,fz]=this.at(c,0,2.9),[lx,lz]=this.at(c,0,4.3); if(!this.clear(fx,fz,1.1)||!this.clear(lx,lz,.8)) continue; const y0=W.ground(fx,fz),sl=Math.abs(W.ground(lx,lz)-y0)+Math.abs(W.ground(mx,mz)-y0); const s=far+sl*6; if(!best||s<best.s) best={s,x:fx,z:fz,rot:al+f,off:-2.9,ends:f?[B,A]:[A,B]}; } } return best; },
  site(kind){ const W=World,p=W.pos,f=Move.face; if(kind==='hammock'){ const t=this.trees(); if(t) return t; } let best=null; const R=kind==='none'?2.2:3.4; for(let r=2.6;r<20;r+=1.2) for(let k=0;k<16;k++){ const a=f+(k&1?-1:1)*Math.ceil(k/2)*.39,x=p.x+Math.sin(a)*r,z=p.z+Math.cos(a)*r; if(!this.clear(x,z,1.3)) continue; for(let m=0;m<8;m++){ const c={x,z,rot:a+Math.PI+(m&1?-1:1)*Math.ceil(m/2)*.7}; const [sx,sz]=this.at(c,0,-3.2),[lx,lz]=this.at(c,0,1.5); if(kind!=='none'&&!this.clear(sx,sz,kind==='tent'?1.6:1.4)||!this.clear(lx,lz,.9)) continue; let lo=1e9,hi=-1e9; for(let q=0;q<9;q++){ const [gx,gz]=q?this.at(c,Math.cos(q*.785)*R*.8,Math.sin(q*.785)*R-1.1):[x,z], y=W.ground(gx,gz); lo=Math.min(lo,y); hi=Math.max(hi,y); } const s=r*.8+(hi-lo)*5+m*.35+k*.1+(W.pd(x,z)<2.6?5:0); if((hi-lo)<2.4&&(!best||s<best.s)) best={s,x,z,rot:c.rot,off:-3.2}; } if(best&&best.s<r*.8) return best; } return best; },
  /* ---- putting it up and taking it down */
  raise(o,quiet){ this.strike(true); const W=World; this.now=o; const [sx,sz]=this.at(o,0,o.off); let y=0; for(let q=0;q<9;q++){ const [gx,gz]=q?this.at(o,Math.cos(q*.785)*1.6,Math.sin(q*.785)*1.6-(o.ends?0:1)):[o.x,o.z]; y+=W.raw(gx,gz)/9; } o.y=y; this.pads=o.ends?[[o.x,o.z,2.3,y]]:[[o.x,o.z,2.4,y],[sx,sz,2.2,y]]; this.dirt(); this.bare=o.ends?[[o.x,o.z,2.5],[sx,sz,2.0],[...this.at(o,1.6,o.off),1.5],[...this.at(o,-1.6,o.off),1.5]]:[[o.x,o.z,2.5],[sx,sz,2.3]]; this.fit(quiet); this.save(); },
  dirt(){ const W=World,o=this.now; if(!W.ch) return; const s=16*W.LAT; for(const k of [...W.ch.keys()]){ const [i,j]=k.split(',').map(Number); if(Math.abs((i+.5)*s-o.x)<s/2+7.5&&Math.abs((j+.5)*s-o.z)<s/2+7.5) W.ch.delete(k); } for(const k of [...W.cells.keys()]){ const [i,j]=k.split(',').map(Number); if(Math.abs((i+.5)*W.CELL-o.x)<11&&Math.abs((j+.5)*W.CELL-o.z)<11) W.cells.delete(k); } W._a=null; W._si=null; W.laid=null; },
  strike(keep){ if(!this.now) return; this.stand(); Pals.clear(); for(const k in this.parts){ const m=this.parts[k]; World.group.remove(m); m.traverse(q=>q.geometry?.dispose()); } this.parts={}; const o=this.now; this.pads=[]; this.cols=[]; this.bare=null; this.dirt(); if(!keep) this.now=null; else this.now=null; this.save(); return o; },
  save(){ Net.campOut(); if(Net.on&&!Net.host) return; try{ const o=this.now; o?localStorage.setItem('btl.camp',JSON.stringify({x:o.x,z:o.z,rot:o.rot,off:o.off,ends:o.ends||null,shelter:this.want.shelter,fire:this.want.fire,log:this.want.log,pals:this.want.pals})):localStorage.removeItem('btl.camp'); }catch(e){} },
  load(){ if(this.now) return; try{ const o=JSON.parse(localStorage.getItem('btl.camp')||'null'); if(!o||!isFinite(o.x+o.z+o.rot)) return; this.want={shelter:o.shelter==='none'||Gear.own().includes(o.shelter)?o.shelter:Gear.own()[0],fire:o.fire,log:o.log,pals:o.pals??1}; if(!this.clear(o.x,o.z,1.5)&&Lodge.near(o.x,o.z,17)){ const s=this.site(o.shelter); if(!s){ localStorage.removeItem('btl.camp'); return; } this.raise(s,true); return; } this.raise({x:o.x,z:o.z,rot:o.rot,off:o.off,ends:o.ends},true); }catch(e){ console.warn(e); } },
  /* bring the pieces in line with what is wanted */
  fit(quiet){ const o=this.now,w=this.want; if(!o) return; const put=(k,on,mk,u,v,turn=0,y)=>{ if(on&&!this.parts[k]){ const m=mk(), [x,z]=this.at(o,u,v); m.userData.at.set(x,y??o.y,z,o.rot+turn); m.userData.g=quiet?1:-Object.values(this.parts).filter(p=>p.userData.g<1).length*.45; this.parts[k]=m; World.group.add(m); } else if(!on&&this.parts[k]){ World.group.remove(this.parts[k]); this.parts[k].traverse(q=>q.geometry?.dispose()); delete this.parts[k]; } };
    for(const k of ['tent','bivy','cowboy']) put(k,w.shelter===k,()=>this.make(k,o),0,o.ends?-3.4:o.off,k==='bivy'?Math.PI:0); put('hammock',w.shelter==='hammock',()=>this.hammock(o),0,o.off); put('fire',w.fire,()=>this.fire(),0,0); put('log',w.log,()=>this.log(),0,1.42);
    this.cols=[]; const c=(u,v,r,t)=>this.cols.push([...this.at(o,u,v),r,t]); if(w.shelter==='tent'){ c(0,o.off-.35,.95,1); c(0,o.off+.4,.85,0); } if(w.shelter==='bivy'||w.shelter==='cowboy') for(const v of [-.6,0,.6]) c(0,(o.ends?-3.4:o.off)+v,.36,0); if(w.shelter==='hammock') for(const u of [-1,-.35,.35,1]) c(u,o.off,.38,0); if(w.fire) c(0,0,.42,0); if(w.log) for(const u of [-.8,-.4,0,.4,.8]) c(u,1.42,.13,0); World.laid=null; this.save(); },
  /* ---- the workshop: small helpers that add surfaces to one mesh. kind: 0 cloth, 1 netting, 2 bark, 3 cord and metal, 4 charred wood, 5 stone, 6 sleeping bag */
  mesh(){ return {p:[],n:[],u:[],c:[],i:[]}; },
  sheet(g,f,nu,nv,kind,col,skip,us=1,vs=1){ const b=g.p.length/3, P=(a,c)=>f(a,c), e=1e-3; for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ const a=i/nu,c=j/nv,p=P(a,c),q=P(Math.min(1,a+e),c),q0=P(Math.max(0,a-e),c),r=P(a,Math.min(1,c+e)),r0=P(a,Math.max(0,c-e)), x=[0,1,2].map(k=>q[k]-q0[k]),y=[0,1,2].map(k=>r[k]-r0[k]); let n=[x[1]*y[2]-x[2]*y[1],x[2]*y[0]-x[0]*y[2],x[0]*y[1]-x[1]*y[0]]; const l=Math.hypot(...n)||1; g.p.push(...p); g.n.push(...n.map(v=>v/l)); g.u.push(a*us,c*vs); g.c.push(...(typeof col==='function'?col(a,c):col),kind); } const w=nu+1; for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ if(skip&&skip((i+.5)/nu,(j+.5)/nv)) continue; const k=b+j*w+i; g.i.push(k,k+1,k+w+1,k,k+w+1,k+w); } },
  rod(g,pts,r0,r1,kind,col,rad=6,seg=0,ends=true){ pts=pts.filter((p,i)=>!i||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1],p[2]-pts[i-1][2])>1e-5); if(pts.some(p=>!isFinite(p[0]+p[1]+p[2]))) throw Error('bad rod '+JSON.stringify(pts)); const V=THREE.Vector3,c=new THREE.CatmullRomCurve3(pts.map(p=>new V(...p)),false,'centripetal'); seg=seg||Math.max(1,(pts.length-1)*4); const F=c.computeFrenetFrames(seg,false),L=c.getLength(),b=g.p.length/3; for(let k=0;k<=seg;k++){ const t=k/seg,q=c.getPointAt(t); for(let j=0;j<=rad;j++){ const a=j/rad*Math.PI*2,R=(typeof r0==='function'?r0(t,a):r0+(r1-r0)*t), n=F.normals[k].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[k],Math.sin(a)); g.p.push(q.x+n.x*R,q.y+n.y*R,q.z+n.z*R); g.n.push(n.x,n.y,n.z); g.u.push(j/rad*Math.max(1,Math.round((typeof r0==='function'?.2:r0)*8)),t*L); g.c.push(...(typeof col==='function'?col(t,a):col),kind); } } const w=rad+1; for(let k=0;k<seg;k++) for(let j=0;j<rad;j++){ const a=b+k*w+j; g.i.push(a,a+w+1,a+1,a,a+w,a+w+1); }
    if(ends) for(const [t,s] of [[0,-1],[1,1]]){ const q=c.getPointAt(t),d=c.getTangentAt(t).multiplyScalar(s),k=t?seg:0,m=g.p.length/3,cc=typeof col==='function'?col(t,0):col; g.p.push(q.x,q.y,q.z); g.n.push(d.x,d.y,d.z); g.u.push(.5,.5); g.c.push(...(kind===2?[.66,.57,.44]:cc),kind===2?7:kind); for(let j=0;j<=rad;j++){ const o=(b+k*w+j)*3,a=j/rad*Math.PI*2; g.p.push(g.p[o],g.p[o+1],g.p[o+2]); g.n.push(d.x,d.y,d.z); g.u.push(.5+Math.cos(a)*.5,.5+Math.sin(a)*.5); g.c.push(...(kind===2?[.66,.57,.44]:cc),kind===2?7:kind); } for(let j=0;j<rad;j++) s>0?g.i.push(m,m+1+j,m+2+j):g.i.push(m,m+2+j,m+1+j); } return c; },
  peg(g,x,z,tx,ty,tz,y=0){ const d=Math.hypot(tx-x,tz-z),ux=(x-tx)/d,uz=(z-tz)/d; this.rod(g,[[x+ux*.05,y+.09,z+uz*.05],[x-ux*.05,y-.12,z-uz*.05]],.007,.004,3,[.75,.28,.08],5,1); this.rod(g,[[tx,ty,tz],[(tx+x)/2,(ty+y+.06)/2-.015,(tz+z)/2],[x+ux*.03,y+.06,z+uz*.03]],.0035,.0035,3,[.80,.74,.55],4,6,false); },
  done(g){ const T=THREE,W=World,q=new T.BufferGeometry(); q.setAttribute('position',new T.BufferAttribute(new Float32Array(g.p),3)); q.setAttribute('normal',new T.BufferAttribute(new Float32Array(g.n),3)); q.setAttribute('uv',new T.BufferAttribute(new Float32Array(g.u),2)); q.setAttribute('col',new T.BufferAttribute(new Float32Array(g.c),4)); q.setIndex(g.i); const at=new T.Vector4(), uG={value:1}, mk=m=>{ const c=m.clone(); c.uniforms={...m.uniforms,uAt:{value:at},uG}; return c; }, M=this.mats(); const o=new T.Mesh(q,mk(M[0])); o.frustumCulled=false; o.userData={at,uG,noAO:true,g:1}; o.castShadow=true; o.customDepthMaterial=mk(M[1]); const n=g.i.length; o.onBeforeShadow=(r,ob,c,sc)=>{ if(sc!==Stage.key.shadow.camera) q.setDrawRange(0,0); }; o.onAfterShadow=()=>q.setDrawRange(0,Infinity); return o; },
  mats(){ if(this._m) return this._m; const T=THREE,U=World.U, PLACE=`uniform vec4 uAt; uniform float uG; uniform vec3 uP; attribute vec4 col; vec3 put(vec3 p){ float g=clamp(uG,0.,1.), e=g<.001?0.:1.+pow(1.-g,3.)*-1.+sin(g*3.1416)*.08; p*=vec3(mix(.55,1.,e),e,mix(.55,1.,e)); float c=cos(uAt.w),s=sin(uAt.w); return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c)+uAt.xyz-uP; } vec3 turn(vec3 p){ float c=cos(uAt.w),s=sin(uAt.w); return vec3(p.x*c+p.z*s,p.y,-p.x*s+p.z*c); }`;
    const a=new T.ShaderMaterial({side:T.DoubleSide,alphaToCoverage:true,vertexShader:PLACE+`varying vec3 vP,vN,vL; varying vec2 vU; varying vec4 vC; void main(){ vP=put(position); vN=turn(normal); vU=uv; vC=col; vL=position; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:World.GL+`uniform sampler2D tB,tK,tR1,tR2; varying vec3 vP,vN,vL; varying vec2 vU; varying vec4 vC; void main(){ if(uAt_g()<.004) discard; float a=grain(vP); if(a<.1) discard; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); float k=vC.w; bool thin=k<1.5||k>5.5&&k<6.5; if(thin&&dot(N,V)<0.) N=-N; vec3 G=N; float thru=0., sp=.04, gl=18., e=0.; vec3 al=vC.rgb*vC.rgb;
        vec3 q0=dFdx(vP),q1=dFdy(vP); vec2 s0=dFdx(vU),s1=dFdy(vU); vec3 c0=cross(q1,N),c1=cross(N,q0),Tn=c0*s0.x+c1*s1.x,Bn=c0*s0.y+c1*s1.y; float mx=max(dot(Tn,Tn),dot(Bn,Bn)); mx=mx>1e-20?inversesqrt(mx):0.; vec2 g=vec2(0.);
        if(k<.5||k>5.5&&k<6.5){ /* ripstop: a fine weave with a heavier thread every few millimetres, creased and a little damp */ vec2 q=vU*140.; float rip=max(smoothstep(.40,.5,abs(fract(q.x*.5)-.5)),smoothstep(.40,.5,abs(fract(q.y*.5)-.5))), fade=smoothstep(9.,2.,d); float cr=texture2D(tN,vU*.55).r*.6+texture2D(tN,vU*1.7+.3).g*.4; al*=(.80+.4*cr)*(1.-.10*rip*fade); vec2 h=vec2(.02,0.); float c2=texture2D(tN,vU*.55+h.xy).r*.6+texture2D(tN,vU*1.7+.3+h.xy).g*.4, c3=texture2D(tN,vU*.55+h.yx).r*.6+texture2D(tN,vU*1.7+.3+h.yx).g*.4; g=vec2(cr-c2,cr-c3)*(k>1.?5.:2.6); al=mix(al,al*vec3(.45,.40,.30),smoothstep(.22,.0,vL.y)*.6*texture2D(tN,vU*2.).g*1.5*step(k,.5)); thru=k>1.?0.:.55; sp=.10; gl=26.; }
        else if(k<1.5){ /* bug netting */ vec2 q=vU*210.; float w=max(fwidth(q.x),fwidth(q.y)); vec2 l=smoothstep(.30+w*.6,.5,abs(fract(q)-.5)); float net=mix(max(l.x,l.y),.30,smoothstep(.35,1.1,w)); a*=clamp(net*.62+.16*pow(1.-abs(dot(N,V)),2.),0.,.75); thru=.5; }
        else if(k<2.5){ al=texture2D(tB,vU*vec2(1.,1.4)).rgb; al=mix(vec3(dot(al,vec3(.33))),al,.42)*vC.rgb*1.15; float ms=smoothstep(.50,.70,texture2D(tN,vU*vec2(.5,.45)).r*.7+texture2D(tN,vU*2.1).g*.3+N.y*.10-.02); al=mix(al,vec3(.075,.095,.030)*(.6+.8*texture2D(tN,vU*9.).g),ms*.75); g=(texture2D(tR1,vU*vec2(1.,1.4)).zw-.502)*2.2; }
        else if(k<3.5){ sp=.25; gl=40.; }
        else if(k<4.5){ vec3 b=texture2D(tB,vU*vec2(1.,2.)).rgb; float ch=vC.r; al=mix(b*.9,vec3(.012)+b*.05,ch); g=(texture2D(tR1,vU*vec2(1.,2.)).zw-.502)*2.4; float cr=smoothstep(.50,.66,texture2D(tN,vU*vec2(.7,1.4)+uT*.01).r)*ch; e=cr*uFire.w*.32*(.7+.3*sin(uT*3.+vL.x*30.)); }
        else if(k<5.5){ al=mix(texture2D(tK,vL.xz*1.6).rgb,texture2D(tK,vL.xy*1.6).rgb,step(abs(N.y),.6))*vC.rgb; }
        else { /* sawn end: rings */ float r=length(vU-.5)*2.; float n=texture2D(tN,vU*.6).r; float ring=.5+.5*sin((r+n*.10)*62.); al=mix(al*.62,al,ring)*(1.-.45*smoothstep(.82,1.,r)); al*=1.-.4*smoothstep(.02,.0,abs(vU.x-.5-(n-.5)*.2))*step(r,.8); }
        N=normalize(N-(Tn*g.x+Bn*g.y)*mx*.55); float hh=vL.y, ao=mix(.55,1.,smoothstep(0.,.8,hh))*mix(.72,1.,N.y*.5+.5), nl=dot(N,uSun), s=sunAt(vP,.006,hh); vec3 L=uSunC*s; if(k<.5&&dot(normalize(vN),V)<0.) ao*=.42;
        vec3 c=al*(sky(N,ao)+L*max(nl,0.)*.62+ember(vP,N)); if(thru>0.) c+=al*(L*max(-nl,0.)*thru*.62+ember(vP,-N)*thru*.8+uAmb*.05*thru); vec3 H=normalize(V+uSun); c+=L*pow(max(dot(N,H),0.),gl)*sp*step(0.,nl)+min(mist(reflect(-V,N)),vec3(.4))*sp*pow(1.-max(dot(N,V),0.),4.)*ao;
        /* a lantern left on inside after dark */ if(k<.5&&uLan>0.){ float q=length(vL-vec3(0.,.55,-.1)); c+=al*vec3(1.,.62,.26)*uNight*uLan*1.5/(1.+q*q*1.6); } c+=vec3(1.,.24,.03)*e; c=mix(c,mist(-V),haze(d,hh)); gl_FragColor=vec4(c,a); }`.replace('uAt_g()','uG').replace('uniform sampler2D tB','uniform float uG,uLan; uniform sampler2D tB')});
    a.uniforms={...U,uLan:{value:0}}; const b=new T.ShaderMaterial({side:T.DoubleSide,vertexShader:PLACE+`varying float vK; void main(){ vK=col.w; gl_Position=projectionMatrix*viewMatrix*vec4(put(position),1.); }`,fragmentShader:`#include <packing>
      varying float vK; void main(){ if(vK>.5&&vK<1.5&&fract(gl_FragCoord.x*.25+gl_FragCoord.y*.5)>.2) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }`}); b.uniforms={...U}; return this._m=[a,b]; },
  /* ---- a two-person dome: crossed poles, taut fly, open door, bed inside. The door looks along +z */
  tent(){ const g=this.mesh(), X=1.02,Z=1.28,H=1.18, fly=Gear.rgb(this.look().col)||[.50,.56,.40], dark=fly.map(v=>v*.62), BG=Gear.rgb(this.look().bag)||[.20,.42,.55], or=[.86,.40,.12], foot=t=>{ const a=t*Math.PI*2,c=Math.cos(a),s=Math.sin(a),e=.62; return [Math.sign(c)*Math.pow(Math.abs(c),e)*X,Math.sign(s)*Math.pow(Math.abs(s),e)*Z,a]; };
    const F=(k=1)=>(t,r)=>{ const [x,z,a]=foot(t), q=1-r, y=H*Math.pow(1-Math.pow(q,2.5),.62), sag=Math.pow(Math.sin(2*a),2), pull=1-.085*(1-sag)*Math.sin(Math.PI*Math.min(1,q))*1.25; return [x*q*pull*k,Math.max(0,y*(1-.05*(1-sag)*Math.sin(Math.PI*q)))*k+.045*(q>.98?1:1)*q,z*q*pull*k]; };
    const f=F(), door=(t,r)=>{ const p=f(t,r); return p[2]>.35&&Math.abs(p[0])<.40*Math.sqrt(Math.max(0,1-Math.pow(p[1]/.98,2.4)))&&p[1]<.98; };
    this.sheet(g,f,96,34,0,(t,r)=>{ const b=1-r; return b>.955?dark:Math.abs((t*4+.5)%1-.5)<.02&&b>.1?dark:fly; },door,7,2.2);
    // the inner tent's netting across the doorway sides, a bathtub floor, mat and sleeping bag
    this.sheet(g,(a,c)=>{ const p=foot(a); return [p[0]*.95*c,.02+.12*Math.pow(c,14),p[1]*.95*c]; },48,8,0,[.20,.22,.22],null,5,2);
    this.sheet(g,(a,c)=>[(a-.5)*.56-.30,.075+.045*Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,a))),.3)*(1+.15*Math.cos(c*60)),(c-.5)*1.9-.05],10,60,6,[.72,.52,.20],null,.6,2);
    if(!this.bed||this.sty) this.sheet(g,(a,c)=>{ const w=.29*(1-.28*c)*Math.pow(Math.sin(Math.PI*Math.min(.99,Math.max(.012,c*.97+.02))),.22), th=(a-.5)*Math.PI; return [-.30+Math.sin(th)*w,.10+Math.cos(th)*.20*(1-.25*c)*(.9+.1*Math.pow(Math.abs(Math.cos(c*42)),.5)),.86-c*1.78]; },22,90,6,BG,null,.8,2);
    this.sheet(g,(a,c)=>{ const u=(a-.5)*2,v=(c-.5)*2; return [-.30+u*.22,.13+.10*Math.sqrt(Math.max(0,1-u*u*u*u))*Math.sqrt(Math.max(0,1-v*v*v*v)),-.80+v*.14]; },12,10,6,[.80,.78,.70],null,.4,.3);
    // door trim and the rolled-back flap
    const edge=[]; for(let i=0;i<=26;i++){ const an=Math.PI*i/26, x=Math.cos(an)*.40, y=Math.pow(Math.max(0,Math.sin(an)),.75)*.98; let z=0; edge.push([x,y,z]); }
    const zAt=(x,y)=>{ let lo=0,hi=Z*1.02; for(let it=0;it<22;it++){ const z=(lo+hi)/2, ax=Math.pow(Math.abs(x)/X,1/.62), az=Math.pow(z/Z,1/.62), q=Math.pow(ax*ax+az*az,.31), a=Math.atan2(az,ax), s2=Math.pow(Math.sin(2*a),2), pl=1-.085*(1-s2)*Math.sin(Math.PI*Math.min(1,q))*1.25, qq=Math.min(1,q/pl), h=H*Math.pow(Math.max(0,1-Math.pow(qq,2.5)),.62)*(1-.05*(1-s2)*Math.sin(Math.PI*qq))+.045*qq; if(h>y) lo=z; else hi=z; } return lo; };
    for(const p of edge) p[2]=zAt(p[0],Math.max(.05,p[1]))+.006; this.rod(g,edge,.011,.011,3,or,6,60,false); this.rod(g,[[.43,.06,zAt(.43,.1)+.03],[.45,.45,zAt(.45,.45)+.035],[.36,.80,zAt(.36,.80)+.04]],(t,a)=>.045+.010*Math.sin(a*3+t*9),0,0,fly,10,14); this.rod(g,[[.40,.45,zAt(.45,.45)+.09],[.50,.45,zAt(.5,.45)+.02]],.008,.008,3,or,5,2);
    // poles in their sleeves, corner to corner over the top, and the guy lines
    for(const s of [1,-1]){ const P=[]; for(let i=0;i<=24;i++){ const t=i/24*2-1, r=1-Math.abs(t), an=(s>0?.125:.375)+(t<0?.5:0), p=f(an,r); P.push([p[0]*1.012,p[1]*1.012+.008,p[2]*1.012]); } this.rod(g,P,.0085,.0085,3,[.72,.74,.76],7,70); }
    for(const [x,z] of [[1.55,1.75],[-1.55,1.75],[1.6,-1.8],[-1.6,-1.8]]){ const p=f(z>0?(x>0?.125:.375):(x>0?.875:.625),.42); this.peg(g,x,z,p[0],p[1],p[2]); } for(const t of [0,.5,.75]){ const p=f(t,0); this.rod(g,[[p[0]*1.06,.09,p[2]*1.06],[p[0]*1.0,-.1,p[2]*1.0]],.007,.004,3,[.75,.28,.08],5,1); }
    // boots by the door would be nice company: a stuff sack and a small lantern
    this.sheet(g,(a,c)=>{ const an=a*Math.PI*2,r=.10*Math.pow(Math.sin(Math.PI*Math.min(.995,Math.max(.005,c))),.35); return [.42+Math.cos(an)*r,.13+Math.sin(an)*r*.9,.15+(c-.5)*.40]; },16,14,6,[.55,.20,.12],null,.5,.4);
    const m=this.done(g); m.material.uniforms.uLan={value:1}; return m; },
  /* ---- a gathered-end hammock along x: straps, body, quilt, zipped net on a ridgeline, and a tarp over it all */
  hammock(o){ const TC=Gear.rgb(this.look().col)||[.44,.47,.30], HC=TC.map((v,i)=>v*.55+[.05,.09,.10][i]), BG=Gear.rgb(this.look().bag)||[.58,.26,.16], g=this.mesh(), W=World, gy=(x)=>{ const [wx,wz]=this.at(o,x,o.off); return W.ground(wx,wz)-o.y; }; let half=2.25, ends=null; if(o.ends){ const d=Math.hypot(o.ends[0][0]-o.ends[1][0],o.ends[0][1]-o.ends[1][1]); half=d/2; ends=o.ends.map(e=>e[2]); }
    const b0=(gy(-half*.9)+gy(half*.9)+gy(0)*2)/4, top=b0+1.72, L=1.42, dip=.62, low=top-.42, w=s=>.66*Math.pow(Math.max(0,Math.cos(s*Math.PI/2)),.55)+.025, cy=s=>low-dip+dip*Math.pow(Math.abs(s),1.7), rise=s=>.36*Math.pow(Math.max(0,Math.cos(s*Math.PI/2)),.7);
    const body=(a,c)=>{ const s=a*2-1,t=c*2-1; return [s*L,cy(s)+rise(s)*Math.pow(Math.abs(t),2.2)+.018*Math.sin(t*16)*Math.pow(Math.abs(s),3),t*w(s)*.80]; };
    this.sheet(g,body,64,26,0,(a,c)=>Math.abs(c-.5)>.485?[.80,.42,.14]:HC,null,4,2);
    if(!this.bed||this.sty) this.sheet(g,(a,c)=>{ const s=(a*2-1)*.80,t=(c*2-1)*.78, y=cy(s)+rise(s)*Math.pow(Math.abs(t),2.2)+.03+.085*Math.pow(Math.max(0,1-t*t),.5)*Math.pow(Math.max(0,1-Math.pow(Math.abs(a*2-1),6)),.5)*(.82+.18*Math.abs(Math.cos(a*30))); return [s*L,y,t*w(s)*.80]; },90,14,6,BG,null,2.4,1);
    this.sheet(g,(a,c)=>{ const u=(a-.5)*2,v=(c-.5)*2,s=-.70; return [s*L+u*.13,cy(s)+.10+.09*Math.sqrt(Math.max(0,1-u*u*u*u))*Math.sqrt(Math.max(0,1-v*v*v*v)),v*.21]; },12,12,6,[.78,.76,.68],null,.4,.4);
    const ry=s=>top-.035*Math.cos(s*Math.PI/2); for(const q of this.bed&&!this.sty?[-1]:[-1,1]) this.sheet(g,(a,c)=>{ const s=a*2-1,p=body(a,q>0?1:0),y=ry(s), k=c, pinch=Math.sin(Math.PI*k)*.07*Math.cos(s*Math.PI/2); return [p[0],lerp(p[1],y,k),p[2]*(1-k)*(1-pinch)+q*.012+q*pinch*-.3]; },48,14,1,[.62,.66,.66],null,2.84,1); 
    this.rod(g,Array.from({length:25},(_,i)=>{ const a=i/24; return body(a,1).map((v,k)=>k===1?v+.006:v); }),.006,.006,3,[.10,.11,.11],5,40,false); // zip
    const E=half-(ends?0:.02); for(const q of [-1,1]){ const e=ends?ends[q<0?0:1]:0, ax=q*(E-(ends?e:0)), ay=top+.12; this.rod(g,[[q*L,low,0],[q*(L+.10),low+.03,0],[ax,ay,0]],.012,.010,3,[.13,.13,.12],6,8,false); this.rod(g,[[q*L*.98,ry(1),0],[ax,ay-.02,0]],.003,.003,3,[.80,.74,.55],4,2,false); const k=Array.from({length:9},(_,i)=>{ const an=i/8*Math.PI*2; return [q*L+q*.02+Math.cos(an)*.02,low+Math.sin(an)*.028,Math.sin(an*2)*.01]; }); this.rod(g,k,.010,.010,3,[.13,.13,.12],5,16,false);
      if(ends){ const R=e+.012, c0=q*half; this.rod(g,Array.from({length:21},(_,i)=>{ const an=i/20*Math.PI*2; return [c0+Math.cos(an)*R,ay,Math.sin(an)*R]; }),.020,.020,3,[.13,.13,.12],5,40,false); this.rod(g,Array.from({length:21},(_,i)=>{ const an=i/20*Math.PI*2; return [c0+Math.cos(an)*R,ay+.42,Math.sin(an)*R]; }),.006,.006,3,[.80,.74,.55],5,40,false); }
      else { const by=gy(q*half); for(const z of [-1,1]) this.rod(g,[[q*(half+.10),by-.15,z*.72],[q*(half+.03),(by+top)/2,z*.34],[q*half,top+.62,-z*.10]],.040,.030,2,[.95,.85,.7],9,10); for(let i=0;i<4;i++) this.rod(g,Array.from({length:13},(_,j)=>{ const an=j/12*Math.PI*2; return [q*half+Math.cos(an)*.055,top+.40+i*.018+Math.sin(an)*.03,Math.sin(an)*.075]; }),.008,.008,3,[.62,.52,.34],5,20,false); const px=q*(half+1.35); this.peg(g,px,0,q*half,top+.42,0,gy(px)); } }
    // the tarp: a hex with curved edges, pitched low against the rain
    const ty=top+.50, TL=Math.min(1.85,half-.15), tw=s=>1.42-.20*Math.pow(1-Math.abs(s),.8)-.42*Math.pow(Math.abs(s),4); for(const q of this.bed&&!this.sty?[-1]:[-1,1]) this.sheet(g,(a,c)=>{ const s=a*2-1,k=c*tw(s); return [s*TL*(1-.10*c*(1-Math.abs(s))*0),ty-k*.60-.05*Math.sin(Math.PI*c)*(1-s*s)-.03*Math.cos(s*Math.PI/2),q*k*.86]; },40,16,0,(a,c)=>c>.965||Math.abs(a-.5)>.488?TC.map(v=>v*.6):TC,null,4,1.8);
    this.rod(g,[[-E,ty-.02,0],[-TL,ty,0],[0,ty-.02,0],[TL,ty,0],[E,ty-.02,0]],.005,.005,3,[.80,.74,.55],5,20,false); for(const q of this.bed&&!this.sty?[-1]:[-1,1]) for(const s of [-1,1]){ const k=tw(s), x=s*TL,y=ty-k*.60,z=q*k*.86, px=s*(TL+.35),pz=q*(k*.86+1.05); const [wx,wz]=this.at(o,px,o.off+pz); this.peg(g,px,pz,x,y,z,W.ground(wx,wz)-o.y); }
    const m=this.done(g); m.userData.cy=x=>cy(clamp(x/L,-1,1)); m.userData.rise=x=>rise(clamp(x/L,-1,1)); return m; },
  /* ---- a round of wood to sit on, chocked so it cannot roll */
  log(){ const g=this.mesh(), R=World.rng(3,8,21), L=1.15; this.rod(g,[[-L,.24,.02],[-.4,.245,0],[.4,.24,.015],[L,.235,-.01]],(t,a)=>.215*(1+.05*Math.sin(a*2+1)+.035*Math.sin(a*5+t*6)+.02*Math.sin(a*9-t*14)+.03*Math.sin(t*9)),0,2,[.95,.86,.72],26,34); this.rod(g,[[.52,.36,-.10],[.56,.47,-.17],[.58,.53,-.20]],.050,.040,2,[.9,.8,.66],10,4); for(const x of [-.72,.74]) for(const z of [-1,1]) this.rod(g,[[x-.02,.05,z*.10],[x+.02,.045,z*.36]],.050,.045,2,[.85,.75,.6],8,2);
    return this.done(g); },
  /* ---- the fire: a ring of river stones, crossed logs burnt black in the middle, flames, sparks and smoke */
  fire(){ const g=this.mesh(), W=World, R=W.rng(9,4,33); for(let i=0;i<11;i++){ const M=W.sp['rock'+(i%3)].far.B, a=i/11*Math.PI*2+R()*.2, k=.105+R()*.05, r=.47+R()*.05, t=R()*6, b=g.p.length/3, c=Math.cos(t),s=Math.sin(t), sh=.55+R()*.35; for(let j=0;j<M.p.length;j+=3){ const x=M.p[j],y=M.p[j+1],z=M.p[j+2]; g.p.push(Math.cos(a)*r+(x*c+z*s)*k,.03+y*k*1.15,Math.sin(a)*r+(z*c-x*s)*k); g.n.push(M.n[j]*c+M.n[j+2]*s,M.n[j+1],M.n[j+2]*c-M.n[j]*s); g.u.push(0,0); g.c.push(sh,sh*.97,sh*.93,5); } for(const q of M.i) g.i.push(b+q); }
    this.sheet(g,(a,c)=>[Math.cos(a*6.2832)*c*.46,.012+.05*(1-c*c)+.012*Math.sin(a*40+c*20),Math.sin(a*6.2832)*c*.46],30,8,4,(a,c)=>[1,0,0],null,2,1);
    for(let i=0;i<8;i++){ const a=i*2.4+R()*.4, l=.36+R()*.12, h=.24+R()*.12, r=.026+R()*.020; this.rod(g,[[Math.cos(a)*l,.03,Math.sin(a)*l],[Math.cos(a)*l*.45,h*.55,Math.sin(a)*l*.45],[-Math.cos(a)*.05,h,-Math.sin(a)*.05]],r,r*.72,4,t=>[clamp(t*2.1-.15,0,1),0,0],8,6); } for(let i=0;i<3;i++){ const a=i*1.1+.4; this.rod(g,[[Math.cos(a)*.34,.06+i*.04,Math.sin(a)*.34],[-Math.cos(a)*.32,.07+i*.04,-Math.sin(a)*.32]],.040,.034,4,t=>[.4+.6*Math.sin(t*Math.PI),0,0],8,6); }
    const o=this.done(g), U=World.U, T=THREE, at=o.userData.at, uG=o.userData.uG, base={uAt:{value:at},uG}; const quad=(n,w,h)=>{ const q=new T.InstancedBufferGeometry(); q.setAttribute('position',new T.BufferAttribute(new Float32Array([-w/2,0,0,w/2,0,0,w/2,h,0,-w/2,h,0]),3)); q.setIndex([0,1,2,0,2,3]); q.setAttribute('sd',new T.InstancedBufferAttribute(new Float32Array(Array.from({length:n},(_,i)=>(i+.5)/n)),1)); q.instanceCount=n; return q; };
    const flame=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP,uCam; varying vec2 vQ; varying float vS; void main(){ vec3 b=uAt.xyz-uP+vec3(sin(sd*19.)*.10,.05,cos(sd*23.)*.10); vec3 t=uCam-b; vec2 r=normalize(vec2(t.z,-t.x)); float k=(.62+.42*fract(sd*7.7))*clamp(uG*1.4-.4,0.,1.); vec3 p=b+vec3(r.x,0.,r.y)*position.x*k+vec3(0.,position.y*k,0.); p+=normalize(t)*.05; vQ=vec2(position.x/.9,position.y/1.15); vS=sd; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader:`varying vec2 vQ; varying float vS; uniform sampler2D tN; uniform float uT,uG; void main(){ vec2 p=vQ; float y=p.y, t=uT*(.9+.25*vS)+vS*37.; float n=texture2D(tN,vec2(p.x*.16+vS*5.,y*.11-t*.21)).r*.6+texture2D(tN,vec2(p.x*.34-vS*3.,y*.22-t*.40)).g*.4; float n2=texture2D(tN,vec2(p.x*.75+vS,y*.42-t*.72)).r; p.x+=(n-.5)*.62*y+(n2-.5)*.16*y; float w=.36*pow(max(1.-y,0.),.62)*smoothstep(-.05,.16,y)+.015; float b=1.-smoothstep(w*.25,w,abs(p.x)); b*=smoothstep(1.02,.30,y+(n-.42)*1.25); b*=.72+.5*n2; float h=clamp(b*1.35-y*.42,0.,1.); vec3 c=mix(vec3(.75,.06,.005),vec3(1.,.33,.04),smoothstep(.0,.42,h)); c=mix(c,vec3(1.,.60,.18),smoothstep(.5,1.,h)); c+=vec3(.05,.12,.5)*smoothstep(.16,.0,y)*b*.5; gl_FragColor=vec4(c*b*b*1.15,1.); }`}); flame.uniforms={...U,...base};
    const spark=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP,uCam; varying vec2 vQ; varying float vA; void main(){ float r=fract(sd*41.3), f=fract(uT*(.22+.25*r)+sd*7.), a=sd*61.; vec3 p=uAt.xyz-uP+vec3(cos(a)*(.07+f*.30)+sin(uT*2.3+a)*.10*f,.25+f*(1.3+1.4*r),sin(a)*(.07+f*.30)+cos(uT*1.9+a)*.10*f); vec4 v=viewMatrix*vec4(p,1.); float s=(.006+.008*r); v.xy+=position.xy*s/.5; vQ=position.xy; vA=smoothstep(1.,.35,f)*step(.35,fract(sd*17.+floor(uT*(.22+.25*r)+sd*7.)*.618))*clamp(uG*2.-1.,0.,1.); gl_Position=projectionMatrix*v; }`,fragmentShader:`varying vec2 vQ; varying float vA; void main(){ gl_FragColor=vec4(vec3(1.,.42,.08)*vA*6.*smoothstep(.5,.1,length(vQ)),1.); }`}); spark.uniforms={...U,...base};
    const smoke=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`attribute float sd; uniform vec4 uAt; uniform float uG,uT; uniform vec3 uP; varying vec2 vQ; varying float vA,vS; void main(){ float f=fract(uT*.085+sd), r=.22+f*1.15; vec3 p=uAt.xyz-uP+vec3(f*f*.8+sin(uT*.4+sd*9.)*.12*f,.75+f*3.2,f*.3+cos(uT*.33+sd*7.)*.12*f); vec4 v=viewMatrix*vec4(p,1.); float a=sd*20.+uT*.12, c=cos(a),s=sin(a); v.xy+=position.xy*r*2.; vQ=mat2(c,-s,s,c)*position.xy; vS=sd; vA=smoothstep(0.,.18,f)*smoothstep(1.,.35,f)*clamp(uG*2.-1.,0.,1.); gl_Position=projectionMatrix*v; }`,fragmentShader:`varying vec2 vQ; varying float vA,vS; uniform sampler2D tN; uniform vec3 uAmb,uSunC; uniform float uT; void main(){ float r=length(vQ)*2., n=texture2D(tN,vQ*.16+vS*3.+uT*.01).r*.6+texture2D(tN,vQ*.4-vS).g*.4; float a=smoothstep(1.,.15,r+(n-.5)*.9)*vA*.17; gl_FragColor=vec4(uAmb*.26+uSunC*.022,a); }`}); smoke.uniforms={...U,...base};
    for(const [m,q,z] of [[smoke,quad(9,1,1),8],[flame,quad(5,.9,1.15),9],[spark,quad(26,1,1),10]]){ if(m!==flame) q.attributes.position.array.set([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]); const x=new T.Mesh(q,m); x.frustumCulled=false; x.userData.noAO=true; x.renderOrder=z; o.add(x); } return o; },
  /* ---- every frame */
  step(dt){ const W=World,U=W.U,o=this.now; for(const k in this.parts){ const u=this.parts[k].userData; if(u.g<1) u.g=Math.min(1,u.g+dt/.8); u.uG.value=Math.max(0,u.g); if(k==='tent') u.uL=1; }
    const f=this.parts.fire, t=W.t; this.fl=f?Math.max(0,f.userData.g)*(.80+.10*Math.sin(t*9.1)+.07*Math.sin(t*15.7+1.3)+.06*Math.sin(t*23.3+.4)+.05*W.n(t*7,0,88)):0; if(f){ const a=f.userData.at; U.uFire.value.set(a.x-W.pos.x+Math.sin(t*7)*.03,a.y-W.gy+.50,a.z-W.pos.z+Math.cos(t*6)*.03,this.fl*3.2); } else U.uFire.value.w=0;
    const s=Poses.sits, l=this.parts.log; if(l&&this.seat&&s) l.userData.at.y+=(o.y+(s.h-.462)-l.userData.at.y)*(1-Math.exp(-dt*5));
    if(this.seat){ if(!S.mhPose&&!this.wait_||!l){ this.seat=false; } else { if(Net.on&&this.spot){ const [a,b]=this.at(o,this.spot[0],this.spot[1]), w=Net.near(a,b,.42,1); if(w&&w.id<Net.me){ const t=this.seats().filter(q=>!Net.near(...this.at(o,q[0],q[1]),.55,1))[0]; if(t) this.spot=t; } } const st=this.spot||[0,1.42,Math.PI], [x,z]=this.at(o,st[0],st[1]), fc=o.rot+st[2]; Move.to=fc; const q=s||{x:0,z:-.2}, c=Math.cos(fc),n=Math.sin(fc), tx=x-(q.x*c+q.z*n), tz=z-(q.z*c-q.x*n), e=1-Math.exp(-dt*4.5); W.pos.x+=(tx-W.pos.x)*e; W.pos.z+=(tz-W.pos.z)*e; } }
    this.rest(dt); Mates.step(dt); { const a=l&&l.userData.at, d=a?Math.hypot(a.x-W.pos.x,a.z-W.pos.z)+(Fly.on?99:0):99, n=W.cine?0:this.bed?4:this.seat?2:this.bedside()?3:d<2.1?1:0; if(n!==this.act||n===3&&this.act_!==this.want.shelter){ this.act=n; this.act_=this.want.shelter; const b=$('#aAct'); b.hidden=!n; if(n) b.textContent=n===4?'Get up':n===3?Gear.NAME[this.want.shelter][0]:n===2?'Stand up':this.parts.fire?'Sit by the fire':'Sit down'; } } },
  /* firelight on the character: the studio's rim light comes and sits in the flames */
  glow(){ const r=Stage.rim,u=World.U.uFire.value,d=Math.hypot(u.x,Math.max(0,Math.abs(u.y)-2),u.z); this.warm=0; if(u.w<=0||d>9) return; if(d>6.5){ r.intensity*=(d-6.5)/2.5; return; } this.warm=1; const k=World.ss(6.5,5,d), L=Math.max(2.3,Math.hypot(d,.5)), E=u.w*3.6/(.75+d*d*.62); r.color.setRGB(1,.50,.20); r.intensity=E*L*L*k*.62; this.dir=[u.x/(d||1)*L,Math.max(.75,L*.30),u.z/(d||1)*L]; },
  toggle(){ if(this.bed){ this.getUp(); return; } if(this.act===3){ this.turnIn(); return; } this.seat||S.mhPose&&this.seat?this.stand():this.sit(); },
  /* places on the logs: alone you take the middle, friends share */
  seats(){ const s=Mates.side||1; return [[0,1.42,Math.PI],...(Net.on?[[-.74,1.42,Math.PI],[.74,1.42,Math.PI],...(this.parts.log2?[[s*1.45,-.36,-s*Math.PI/2],[s*1.45,.40,-s*Math.PI/2]]:[])]:[])]; },
  sit(){ const l=this.parts.log; if(!l||this.seat) return; { const o=this.now,p=World.pos,L=this.seats().filter(q=>!Net.near(...this.at(o,q[0],q[1]),.55,1)); if(!L.length){ UI.toast('The logs are full'); return; } const d=q=>{ const [x,z]=this.at(o,q[0],q[1]); return Math.hypot(x-p.x,z-p.z); }; this.spot=L.sort((a,b)=>d(a)-d(b))[0]; } this.seat=true; this.act=-1; Move.stick.mag=0; S.seat=1; this.wait_=1; const go=()=>{ this.wait_=0; if(!this.seat) return; S.mhPose='callharvey3d_sittingnatural'; UI.changed(['mhPose'],false); }; Poses.ready().then(go).catch(()=>{ this.wait_=0; this.seat=false; UI.toast('That pose could not be loaded. Check your connection.'); }); },
  stand(){ if(this.bed) this.out(); if(!this.seat) return; this.seat=false; this.act=-1; if(Poses.leave()) UI.changed(['mhPose'],false); },
  /* the work happens while the screen is dark; you come to beside the finished camp */
  async pitch(s){ this.hue=null; const W=World,v=$('#veil'); W.busy=1; Lodge.off(); Move.stick.mag=0; $('#veilT').textContent=this.want.shelter==='hammock'?'Hanging the hammock':this.want.shelter==='tent'?'Pitching the tent':this.want.shelter==='bivy'?'Raising the bivy':this.want.shelter==='cowboy'?'Rolling out the bed':'Gathering wood'; $('#veil i').style.width='100%'; v.classList.add('on'); await new Promise(q=>setTimeout(q,650)); try{ this.raise(s,true); const [x,z]=this.at(s,1.35,2.45); W.pos.x=x; W.pos.z=z; W.walk(0,0); W.gy=W.floor(W.pos.x,W.pos.z); W.go=null; Move.face=Move.to=s.rot+Math.PI; Move.m=0; Object.assign(Cam.t,{th:s.rot+.66,ph:.17,d:4.2}); Cam.th=Cam.t.th; Cam.ph=.17; Cam.d=4.2; W.near_=undefined; W.side=0; W.hour=(W.hour+.4)%24; W.layLand(); Stage.cut=1; await new Promise(q=>setTimeout(q,500)); }finally{ v.classList.remove('on'); W.busy=0; this.save(); W.keep(); } UI.toast(s.ends?'Hung between two trees':this.want.shelter==='hammock'?'Hung on lashed poles':'Camp is set'); },
  /* ---- the camp sheet */
  menu(){ const W=World; if(W.cine||W.busy) return; if(this.bed) this.stand(); UI.sheet(this.now?'Your camp':'Set up camp',b=>{ const w=this.want, ic={...Gear.IC,pals:'M8 6 3 17h10L8 6ZM17 10l-3.500 7H21l-4-7Z',fire:'M12 3c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3 2-4 .500 1.500 1.500 2 2 2 .500-3-1-5 1-9Z',log:'M6 8h12a4 4 0 0 1 0 8H6M6 8a2.500 4 0 1 0 0 8 2.500 4 0 1 0 0-8Z'};
      const row=(t,items,cur,on)=>{ b.append(el('p','',t)); const r=el('div','camps'); for(const [k,l] of items){ const c=el('button','',svg(ic[k],30)+`<span>${l}</span>`); c.type='button'; c.setAttribute('aria-pressed',cur(k)); c.onclick=()=>{ on(k); [...r.children].forEach((q,i)=>q.setAttribute('aria-pressed',cur(items[i][0]))); if(this.now){ if(this.seat&&!w.log) this.stand(); this.fit(); } }; r.append(c); } b.append(r); };
      { const own=Gear.own(); if(w.shelter!=='none'&&!own.includes(w.shelter)&&!this.now) w.shelter=own[0]; row(own.length>1?'Sleep in':'Your '+Gear.KIT.find(x=>x[0]===own[0])[1].toLowerCase(),[...own.map(k=>[k,Gear.KIT.find(x=>x[0]===k)[1]]),['none','None']],k=>w.shelter===k,k=>w.shelter=k); b.append(el('p','fine','Pack other ways to sleep, and pick their colors, under Gear in the character builder.')); } row('Around it',[['fire','Campfire'],['log','Log to sit on']],k=>!!w[k],k=>w[k]=w[k]?0:1); if(Mates.guests.length&&!Net.on) row('Friends',[['pals','Put up their own shelters nearby']],k=>w[k]!==0,k=>w[k]=w[k]===0?1:0);
      const g=el('button','start',this.now?'Move camp here':'Set up here'); g.type='button'; g.onclick=()=>{ if(w.shelter==='none'&&!w.fire&&!w.log){ UI.toast('Choose something to set up first'); return; } this.stand(); if(this.now) this.strike(); const s=this.site(w.shelter); if(!s){ UI.toast('No level, dry ground nearby. Try a little further on.'); return; } $('#sheet').close(); this.pitch(s); }; b.append(g);
      if(this.now){ const q=el('button','plain'); q.textContent='Pack everything up'; q.onclick=()=>{ this.strike(); $('#sheet').close(); }; b.append(q); } }); }
};
/* ============================================================
   SOUND: real recordings of the rainforest. Long takes of the forest by day and by night, a stream,
   a campfire and strong wind run underneath; single calls come from somewhere among the trees, each at
   its own place and distance; footsteps are struck as the heel lands, on whatever lies underfoot.
   ============================================================ */
const Sound={
  LOOP:{day:.95,night:.85,tink:.55,stream:1,fire:1.5,wind:1},
  /* who calls by day, how often, how far off, how loud */
  CALL:[['piha',3,2.4,16,40,.42],['cac',4,3,8,26,.40],['arr',4,2.6,7,20,.34],['val',3,3,10,30,.32],['peck',2,1.4,8,20,.42]],
  make(){ const AC=self.AudioContext||self.webkitAudioContext; if(!AC) return null; const x=new AC(), out=x.createDynamicsCompressor(), m=x.createGain(); out.threshold.value=-14; out.ratio.value=3; out.attack.value=.004; out.release.value=.22; m.gain.value=0; m.connect(out); out.connect(x.destination);
    /* everything out of doors passes through one filter, so walls can dull it */ const wild=x.createBiquadFilter(); wild.type='lowpass'; wild.frequency.value=18000; wild.Q.value=.3; wild.connect(m);
    /* the forest answers: a soft, dark tail that gives a far call its space */ const n=x.sampleRate*2.1|0, ib=x.createBuffer(2,n,x.sampleRate); for(let c=0;c<2;c++){ const d=ib.getChannelData(c); let l=0; for(let i=0;i<n;i++){ const t=i/n; l+=(Math.random()*2-1-l)*(.55-.42*t); d[i]=l*Math.pow(1-t,3.2)*(i<x.sampleRate*.018?0:1); } } const rev=x.createConvolver(), rg=x.createGain(); rev.buffer=ib; rg.gain.value=.55; rev.connect(rg); rg.connect(wild);
    const s={x,m,wild,rev,buf:{},loops:{},last:{},half:0,next:2.5,howl:35+Math.random()*50,n:0}; s.tick=dt=>this.tick(s,dt); s.boom=()=>this.boom(s); s.land=v=>this.foot(s,1,v);
    return s; },
  /* fetched and unpacked only when first wanted; until then that sound is simply not there yet */
  get(s,n){ const b=s.buf[n]; if(b!==undefined) return b; s.buf[n]=null; const r=Pack.H.sound?.[n]; if(!r) return null; (async()=>{ try{ const u=(await Pack.raw(r)).slice(), a=await new Promise((ok,no)=>{ const p=s.x.decodeAudioData(u.buffer,ok,no); p?.catch?.(no); }); if(!this.LOOP[n]){ /* skip the silence the format puts in front, so a step sounds as the foot lands */ const d=a.getChannelData(0); let i=0; while(i<d.length&&Math.abs(d[i])<.012) i++; a.at0=Math.max(0,i/a.sampleRate-.004); } s.buf[n]=a; }catch(e){ console.warn('sound',n,e); } })(); return null; },
  loop(s,n,v,to,rate){ let l=s.loops[n]; if(!l){ if(v<.004) return; const b=this.get(s,n); if(!b) return; const q=s.x.createBufferSource(), g=s.x.createGain(), f=s.x.createBiquadFilter(); q.buffer=b; q.loop=true; q.loopStart=.12; q.loopEnd=.12+Pack.H.sound[n][3]-.24; f.type='lowpass'; f.frequency.value=18000; f.Q.value=.2; g.gain.value=0; q.connect(f); f.connect(g); g.connect(n==='wind'?s.m:s.wild); q.start(0,.12+Math.random()*(q.loopEnd-.2)); l=s.loops[n]={q,g,f}; } const t=s.x.currentTime; l.g.gain.setTargetAtTime(v*this.LOOP[n],t,to||.5); if(rate) l.q.playbackRate.setTargetAtTime(rate,t,.3); return l; },
  /* one recording, once. at: where it is, as metres from the walker */
  shot(s,n,v,o={}){ const b=this.get(s,n); if(!b) return false; const x=s.x,t=x.currentTime,q=x.createBufferSource(),g=x.createGain(); let e=q; q.buffer=b; q.playbackRate.value=o.rate||1; if(o.lp){ const f=x.createBiquadFilter(); f.type='lowpass'; f.frequency.value=o.lp; f.Q.value=.3; e.connect(f); e=f; } e.connect(g); g.gain.value=v; let p=g; if(o.pan!==undefined&&x.createStereoPanner){ p=x.createStereoPanner(); p.pan.value=clamp(o.pan,-1,1); g.connect(p); } p.connect(o.wet?s.wild:s.m); if(o.wet){ const w=x.createGain(); w.gain.value=o.wet; g.connect(w); w.connect(s.rev); } q.start(t,b.at0||0); q.onended=()=>{ g.disconnect(); p.disconnect(); }; return true; },
  call(s,n,near,far,loud){ const d=near+Math.random()*(far-near), a=Math.random()*6.283, k=near/d; return this.shot(s,n,loud*(.25+.75*k),{pan:Math.sin(a)*.85,wet:.25+.55*(1-k),lp:14000-9500*(1-k),rate:.95+Math.random()*.1}); },
  any(s,n,k){ let i=Math.random()*k|0; if(i===s.last[n]) i=(i+1)%k; s.last[n]=i; return n+i; },
  /* r 0 walking, 1 running */
  foot(s,r,v=1){ const W=World,p=W.pos; s.side=-(s.side||1); const pan=s.side*.10, u=()=>.93+Math.random()*.14, bare=S.shoes==='none'||S.shoes===null||Lodge.me?.7:1; const g=v*(.85+Math.random()*.3)*bare;
    if(W.wade>.2){ this.shot(s,this.any(s,'wade',2),g*(.45+.40*r)*Math.min(1,.5+W.wade*.6),{pan,rate:(1.15-.2*r)*u()}); return; }
    if(Lodge.inside?.(p.x,p.z)&&W.gy<Lodge.c.y+2.7&&W.gy>Lodge.c.y-.4){ this.shot(s,this.any(s,'deck',6),g*(.34+.34*r),{pan,rate:.86*u(),lp:2200}); return; }
    const off=clamp((W.pd(p.x,p.z)-.8)/1.6,0,1); /* bare earth on the path, leaves and twigs beside it */
    this.shot(s,this.any(s,'walk',6),g*(.62*(1-r)+.40*r)*(1-.25*off),{pan,rate:u()*(1+.12*r),lp:9000}); if(r>.25) this.shot(s,this.any(s,'run',6),g*.95*r,{pan,rate:.9*u()});
    if(Math.random()<.25+.75*off) this.shot(s,this.any(s,'leaf',6),g*(.28+.62*off)*(1+.35*r),{pan,rate:u()}); },
  boom(s){ if(World.quiet) return; const x=s.x,t=x.currentTime,o=x.createOscillator(),g=x.createGain(); o.frequency.setValueAtTime(74,t); o.frequency.exponentialRampToValueAtTime(26,t+.9); g.gain.setValueAtTime(1e-4,t); g.gain.exponentialRampToValueAtTime(.75,t+.02); g.gain.exponentialRampToValueAtTime(1e-4,t+1.3); o.connect(g); g.connect(s.m); o.start(t); o.stop(t+1.4); this.shot(s,'run0',.9,{rate:.32,lp:700}); },
  tick(s,dt){ const W=World,x=s.x; if(x.state!=='running'||W.quiet) return; const p=W.pos, N=clamp(W.night||0,0,1), fly=Fly.on, lo=fly?1-W.ss(12,110,Fly.alt):1, inn=Lodge.inn||0;
    s.wild.frequency.setTargetAtTime(inn>.5?2600:18000,x.currentTime,.35);
    this.loop(s,'day',(1-N)*lo*(1-.35*inn),1.2); this.loop(s,'night',N*lo*(1-.35*inn),1.5); this.loop(s,'tink',N>.5?(N-.5)*2*lo:0,2);
    { const near=Math.exp(-Math.max(0,Math.min(W.brook(p.z)>.4?Math.abs(p.x-W.stream(p.z))-1.2:99,Math.abs(p.x-W.river(p.z))-W.rw(p.z)))*.13), l=this.loop(s,'stream',(.03+.80*near*near)*lo*(1-.5*inn),.5); l?.f.frequency.setTargetAtTime(1200+13000*near,x.currentTime,.5); }
    { const u=W.U.uFire.value; this.loop(s,'fire',u.w>0?Math.exp(-Math.hypot(u.x,u.z)*.30)*(fly?lo*.5:1):0,.3); }
    /* the faster the flight, the louder, brighter and higher the rush of air */
    { const v=fly?Math.hypot(Fly.v.x,Fly.v.y,Fly.v.z):0, k=Math.min(1,v/60), l=this.loop(s,'wind',fly?.10+.85*Math.pow(k,.7)+Fly.rush*.75+Math.min(.12,Fly.alt*.0006):.035*(1-inn),fly?.18:.6,fly?.85+.55*k+.25*Fly.rush:.8); l?.f.frequency.setTargetAtTime(fly?500+7500*k+6000*Fly.rush:700,x.currentTime,.2); }
    const st=Math.floor(Move.ph*2+.08); if(st!==s.half&&Move.m>.4&&!fly&&!Camp.seat&&!Camp.bed&&!Lodge.me) this.foot(s,Move.r,.75+.25*Math.min(1,Move.m)); s.half=st;
    if((s.next-=dt)<0){ s.next=N>.6?14+Math.random()*22:lo<.3?6:5+Math.random()*10; if(lo>.3&&N<.6){ let q=Math.random()*this.CALL.reduce((a,c)=>a+c[2],0); for(const [n,k,w,a,b,v] of this.CALL) if((q-=w)<0){ const id=this.any(s,n,Math.min(k,Object.keys(Pack.H.sound).filter(z=>z.replace(/\d+$/,'')===n).length)); if(!this.call(s,id,a,b,v*lo)) s.next=1; /* now and then another answers */ else if(Math.random()<.35) setTimeout(()=>{ if(W.on&&!W.quiet) this.call(s,this.any(s,n,2),a*1.4,b*1.5,v*lo*.8); },1800+Math.random()*2200); break; } } }
    /* howler monkeys, a long way off: mostly at first and last light */
    if((s.howl-=dt)<0){ const h=W.hour, dawn=h>4.8&&h<8||h>16.8&&h<19.5; s.howl=dawn?45+Math.random()*60:150+Math.random()*160; if(lo>.3&&!this.call(s,this.any(s,'howl',2),60,120,.42*lo)) s.howl=3; } }
};
/* ============================================================
   YOGA: every pose of the class, worked out for the body of whoever joins in. Hands and feet are placed on
   the mat and the limbs solved to reach them, so a tall, short, broad or slight character all end up in good form.
   ============================================================ */
const Yoga=(()=>{ const H=Human,V3=THREE.Vector3,Q4=THREE.Quaternion,M4=THREE.Matrix4;
const v=(x,y,z)=>new V3(x,y,z), basis=(a,b)=>{ const x=a.clone().normalize(), y=b.clone().addScaledVector(x,-b.dot(x)).normalize(), z=x.clone().cross(y); return new M4().makeBasis(x,y,z); }, map=(a0,b0,a1,b1)=>new Q4().setFromRotationMatrix(basis(a1,b1).multiply(basis(a0,b0).transpose())), eul=(x,y,z,o='YXZ')=>{ return new Q4().setFromEuler(new THREE.Euler(x*Math.PI/180,y*Math.PI/180,z*Math.PI/180,o)); };
/* ---- the poses. Metres on the mat for someone 1.7 m tall: x to their left, y up, z toward the front of the mat */
const both=(f)=>({L:f(1),R:f(-1)}), foot=(x,z,tx=0)=>({t:[x,.085,z],toe:[tx,0,1],up:[0,1,0]});
const over=(w=.13,z=0)=>both(k=>({dir:[k*w,1,z],pole:[k*.5,0,-1],fd:[0,1,0],pn:[-k,0,.15],lift:26}));
const P={
 mountain:{hip:[0,'s',.45],pel:[0,0,0],sp:[-3,0,0],arm:both(k=>({t:[k*.022,1.17,.70],pole:[k,-.75,0],fd:[0,1,.12],pn:[-k,0,0]})),leg:both(k=>({...foot(k*.09,.45,k*.12),pole:[k*.1,0,1]}))},
 salute:{hip:[0,'s',.45],pel:[-3,0,0],sp:[-14,0,0],hd:[-16,0,0],arm:over(.12,-.12),leg:both(k=>({...foot(k*.09,.45,k*.12),pole:[k*.1,0,1]}))},
 fold:{hip:[0,'s',.24],pel:[92,0,0],sp:[62,0,0],hd:[10,0,0],arm:both(k=>({t:[k*.15,.09,.45],pole:[k,.3,-.3],fd:[0,-.75,.65],pn:[0,-.5,-.8]})),leg:both(k=>({...foot(k*.10,.36,0),pole:[0,0,1]}))},
 chair:{hip:[0,.58,.12],pel:[34,0,0],sp:[-6,0,0],hd:[-14,0,0],arm:both(k=>({dir:[k*.14,1,.72],pole:[k*.6,-.2,-1],fd:[0,1,.72],pn:[-k,0,0],lift:20})),leg:both(k=>({...foot(k*.09,.42,0),pole:[0,0,1]}))},
 plank:{hip:[0,.445,-.06],pel:[71,0,0],sp:[0,0,0],hd:[-14,0,0],arm:both(k=>({t:[k*.20,.045,.52],pole:[k*.35,0,-1],fd:[0,0,1],pn:[0,-1,0]})),leg:both(k=>({t:[k*.09,.125,-.79],toe:[0,-.90,.42],up:[0,.42,.90],pole:[0,-1,.2]}))},
 cobra:{hip:[0,.125,-.10],pel:[76,0,0],sp:[-66,0,0],hd:[-16,0,0],arm:both(k=>({t:[k*.22,.045,.28],pole:[k*.35,.1,-1],fd:[0,0,1],pn:[0,-1,0]})),leg:both(k=>({t:[k*.08,.065,-.91],toe:[0,-.12,-1],up:[0,-1,.1],pole:[0,-1,0]}))},
 dog:{hip:[0,.80,-.18],pel:[133,0,0],sp:[2,0,0],hd:[2,0,0],arm:both(k=>({t:[k*.20,.05,.56],pole:[k,.2,-.5],fd:[k*-.05,0,1],pn:[0,-1,0],lift:22})),leg:both(k=>({t:[k*.12,.105,-.52],toe:[0,-.12,1],up:[0,1,.12],pole:[0,.1,1]}))},
 child:{hip:[0,.255,-.40],pel:[74,0,0],sp:[38,0,0],hd:[-6,0,0],arm:both(k=>({t:[k*.17,.045,.62],pole:[k,.35,-.2],fd:[0,0,1],pn:[0,-1,0],lift:20})),leg:both(k=>({t:[k*.085,.065,-.53],toe:[-k*.1,-.1,-1],up:[0,-1,.1],pole:[k*.28,-.35,1]}))},
 seat:{free:1,hip:[0,.125,-.12],pel:[-2,0,0],sp:[0,0,0],hd:[4,0,0],arm:both(k=>({t:[k*.27,.235,.13],pole:[k*.8,0,-1],fd:[k*.25,-.12,1],pn:[0,1,0],curl:.35})),leg:{L:{t:[-.13,.075,.20],toe:[-1,-.1,-.05],up:[0,.45,.9],pole:[1,.18,.5]},R:{t:[.13,.085,.27],toe:[1,-.1,-.05],up:[0,.45,.9],pole:[-1,.18,.5]}}},
 reach:{hip:[0,.125,-.38],pel:[42,0,0],sp:[58,0,0],hd:[18,0,0],arm:both(k=>({t:[k*.12,.16,.40],pole:[k,-.4,0],fd:[-k*.1,.1,1],pn:[-k,-.3,0]})),leg:both(k=>({t:[k*.09,.085,.47],toe:[k*.08,1,.12],up:[0,.12,-1],pole:[0,1,0]}))},
 tree:{hip:[.045,'s',.40],pel:[0,0,0],sp:[0,0,0],arm:both(k=>({dir:[k*.10,1,.02],pole:[k,0,-.3],fd:[-k*.10,1,0],pn:[-k,0,0],lift:28})),leg:{L:{...foot(.045,.40),pole:[.1,0,1]},R:{t:[.02,.60,.42],toe:[.16,-1,.05],up:[-1,-.1,.2],pole:[-1,-.25,.22]}}},
 warrior1:{hip:[0,.62,.06],pel:[0,-10,0],sp:[-12,0,0],hd:[-10,0,0],arm:over(.12,-.05),leg:{L:{...foot(.09,.58),pole:[0,.2,1]},R:{t:[-.10,.085,-.60],toe:[-.62,0,.78],up:[0,1,0],pole:[-.3,0,1]}}},
 warrior2:{hip:[0,.585,.04],pel:[0,-86,0],sp:[0,0,0],hd:[0,72,0],arm:{L:{dir:[-.05,.02,1],pole:[.2,-1,0],fd:[0,0,1],pn:[0,-1,0]},R:{dir:[-.05,.02,-1],pole:[.2,-1,0],fd:[0,0,-1],pn:[0,-1,0]}},leg:{L:{...foot(.0,.60),pole:[-.06,.2,1]},R:{t:[-.02,.085,-.69],toe:[-1,0,.22],up:[0,1,0],pole:[-1,.1,.2]}}},
 triangle:{hip:[0,.755,-.13],pel:[0,-86,-44],sp:[0,0,-30],hd:[0,-34,-6],arm:{L:{dir:[-.10,-1,.10],pole:[.3,0,-1],fd:[0,-1,.1],pn:[-1,0,0]},R:{dir:[-.02,1,.02],pole:[.3,0,1],fd:[0,1,0],pn:[-1,0,0]}},leg:{L:{...foot(.02,.56),pole:[-.1,0,1]},R:{t:[-.02,.085,-.62],toe:[-1,0,.25],up:[0,1,0],pole:[-1,.1,0]}}},
 runner:{hip:[0,.43,.02],pel:[70,0,0],sp:[16,0,0],hd:[-22,0,0],arm:both(k=>({t:[k*.24,.055,.50],pole:[k*.35,0,-1],fd:[0,-.25,1],pn:[0,-1,-.25]})),leg:{L:{...foot(.08,.50),pole:[.12,.3,1]},R:{t:[-.09,.125,-.70],toe:[0,-.90,.42],up:[0,.42,.90],pole:[0,-1,.2]}}},
 lunge:{hip:[0,.485,.10],pel:[4,0,0],sp:[-16,0,0],hd:[-8,0,0],arm:over(.13,-.08),leg:{L:{...foot(.09,.55),pole:[0,.2,1]},R:{t:[-.10,.07,-.62],toe:[0,-.15,-1],up:[0,-1,.1],pole:[0,-1,.5]}}},
};
const mir=a=>[-a[0],a[1],a[2]], flip=p=>{ const m=q=>{ const o={...q}; for(const k of ['t','dir','pole','fd','pn','toe','up']) if(o[k]) o[k]=mir(o[k]); return o; }; return {...p,hip:[-(p.hip[0]),p.hip[1],p.hip[2]],pel:[p.pel[0],-p.pel[1],-p.pel[2]],sp:[p.sp[0],-p.sp[1],-p.sp[2]],hd:p.hd&&[p.hd[0],-p.hd[1],-p.hd[2]],arm:{L:m(p.arm.R),R:m(p.arm.L)},leg:{L:m(p.leg.R),R:m(p.leg.L)}}; };
for(const k of ['tree','warrior1','warrior2','triangle','lunge','runner']) P[k+'R']=flip(P[k]);
const NAMES_=Object.keys(P);
/* ---- one pose for one body: global rotations, then local ones */
function solve(p){ const B=H.bones,bi=H.bi,k=Char.k,s=H_/1.7, J=B.map((b,i)=>ext_?v(ext_.J[i*3],ext_.J[i*3+1],ext_.J[i*3+2]):v(...H.J[i]).multiplyScalar(k)), G=B.map(()=>new Q4()), X=B.map(()=>v(0,0,0)), I=n=>bi[n], arr=a=>v(...a);
  const place=i=>{ const q=B[i][1]; if(q>=0) X[i].copy(J[i]).sub(J[q]).applyQuaternion(G[q]).add(X[q]); };
  const pel=eul(...p.pel), hj=J[I('upperleg01.L')].clone().add(J[I('upperleg01.R')]).multiplyScalar(.5), LL=J[I('upperleg01.L')].distanceTo(J[I('lowerleg01.L')])+J[I('lowerleg01.L')].distanceTo(J[I('foot.L')]);
  const rf=J[I('foot.L')].y-R0; // how high the ankle sits when standing
  const hip=v(p.hip[0]*s,p.hip[1]==='s'?rf+LL*.997:p.hip[1]==='w'?rf+LL*.955:p.hip[1]*s,p.hip[2]*s); G[0].copy(pel); X[0].copy(J[0]).sub(hj).applyQuaternion(pel).add(hip);
  const sw=[.10,.20,.25,.25,.20], sn=['spine05','spine04','spine03','spine02','spine01']; let c=0; sn.forEach((n,j)=>{ const i=I(n); c+=sw[j]; G[i].copy(pel).multiply(eul(p.sp[0]*c,p.sp[1]*c,p.sp[2]*c)); place(i); });
  const ch=G[I('spine01')], hd=p.hd||[0,0,0]; ['neck01','neck02','neck03','head','jaw'].forEach((n,j)=>{ const i=I(n),w=[.2,.45,.65,1,1][j]; G[i].copy(ch).multiply(eul(hd[0]*w,hd[1]*w,hd[2]*w)); place(i); });
  const limb=(a,b,e,S,T,pole)=>{ const la=J[a].distanceTo(J[b]), lb=J[b].distanceTo(J[e]), D=T.clone().sub(S); let d=D.length(); const mx=(la+lb)*.9985; if(d>mx){ over_=Math.max(over_,d-mx); T=S.clone().addScaledVector(D,mx/d); d=mx; } D.normalize(); const x=(la*la-lb*lb+d*d)/(2*d), y=Math.sqrt(Math.max(0,la*la-x*x)), po=pole.clone().addScaledVector(D,-pole.dot(D)).normalize(); return {m:S.clone().addScaledVector(D,x).addScaledVector(po,y),T,po,D}; }; let over_=0;
  for(const [sd,kk] of [['L',1],['R',-1]]){ const j=n=>I(n+'.'+sd);
    // legs
    { const g=p.leg[sd]; const a=j('upperleg01'),b=j('lowerleg01'),e=j('foot'); for(const n of ['pelvis']){ const i=j(n); G[i].copy(pel); place(i); } G[a].copy(pel); place(a); const S=X[a], T=arr(g.t).multiplyScalar(s); const foot_=map(v(0,0,1),v(0,1,0),arr(g.toe),arr(g.up)); if(!p.free&&g.t[1]<.14) T.y=touch_('foot',sd,foot_); const {m,T:Tt,po,D}=limb(a,b,e,S,T,arr(g.pole)); const u0=J[b].clone().sub(J[a]),f0=J[e].clone().sub(J[b]), D0=J[e].clone().sub(J[a]).normalize(), z=v(0,0,1), p0=z.clone().addScaledVector(D0,-z.dot(D0)).normalize(), h0=p0.clone().cross(D0),h=po.clone().cross(D);
      const Gu=map(u0,h0,m.clone().sub(S),h),Gl=map(f0,h0,Tt.clone().sub(m),h); /* the hip lets half its turn into the top of the thigh */ const sw0=new Q4().setFromUnitVectors(u0.clone().normalize(),u0.clone().applyQuaternion(pel.clone().invert().multiply(Gu)).normalize()), free=pel.clone().multiply(sw0); G[a].copy(free).slerp(Gu,.55); G[j('upperleg02')].copy(Gu); place(j('upperleg02')); G[b].copy(Gl); X[b].copy(m); G[j('lowerleg02')].copy(Gl); place(j('lowerleg02')); X[e].copy(Tt); G[e].copy(map(z,v(0,1,0),arr(g.toe),arr(g.up))); }
    // arms
    { const g=p.arm[sd], cl=j('clavicle'),sh=j('shoulder01'),a=j('upperarm01'),b=j('lowerarm01'),e=j('wrist'); const lift=eul(0,0,kk*(g.lift||0)*.55); G[cl].copy(ch).multiply(lift); place(cl); G[sh].copy(ch).multiply(eul(0,0,kk*(g.lift||0))); place(sh); G[a].copy(G[sh]); place(a); const S=X[a].clone(), la=J[a].distanceTo(J[b])+J[b].distanceTo(J[e]); const T=g.t?arr(g.t).multiplyScalar(s):S.clone().addScaledVector(arr(g.dir).normalize(),la*.995); const fd0=J[j('finger3-2')].clone().sub(J[j('finger3-1')]).normalize(), ac=J[j('finger5-1')].clone().sub(J[j('finger2-1')]).normalize(); let pn0=fd0.clone().cross(ac).normalize(); if(-kk*pn0.x-pn0.y<0) pn0.negate(); const Gh=map(fd0,pn0,arr(g.fd),arr(g.pn)), flat=g.t&&g.t[1]<.1; if(flat) T.y=touch_('hand',sd,Gh); const {m,T:Tt,po,D}=limb(a,b,e,S,T,arr(g.pole)); const u0=J[b].clone().sub(J[a]),f0=J[e].clone().sub(J[b]),D0=J[e].clone().sub(J[a]).normalize(); let p0=J[b].clone().sub(J[a]); p0.addScaledVector(D0,-p0.dot(D0)); if(p0.length()<.012) p0=v(0,0,-1).addScaledVector(D0,D0.z); p0.normalize(); const h0=p0.clone().cross(D0),h=po.clone().cross(D);
      const Gu=map(u0,h0,m.clone().sub(S),h),Gf=map(f0,h0,Tt.clone().sub(m),h); const rel=G[sh].clone().invert().multiply(Gu), sw0=new Q4().setFromUnitVectors(u0.clone().normalize(),u0.clone().applyQuaternion(rel).normalize()), free=G[sh].clone().multiply(sw0); G[a].copy(free).slerp(Gu,.5); G[j('upperarm02')].copy(Gu); place(j('upperarm02'));

      const ax=f0.clone().normalize().applyQuaternion(Gf), rq=Gh.clone().multiply(Gf.clone().invert()), pr=rq.x*ax.x+rq.y*ax.y+rq.z*ax.z; let tw=2*Math.atan2(pr,rq.w); if(tw>Math.PI) tw-=2*Math.PI; if(tw<-Math.PI) tw+=2*Math.PI; G[b].copy(new Q4().setFromAxisAngle(ax,tw*.25)).multiply(Gf); X[b].copy(m); const l2=j('lowerarm02'); G[l2].copy(new Q4().setFromAxisAngle(ax,tw*.68)).multiply(Gf); place(l2); G[e].copy(Gh); X[e].copy(Tt); tw_=Math.max(tw_,Math.abs(tw));
      const axs=fd0.clone().cross(pn0).normalize(); for(let f=1;f<=5;f++){ let q=Gh.clone(); for(let n=1;n<=3;n++){ const i=j(`finger${f}-${n}`); if(!(n===1&&f>1)||true){ if(f>1) q=q.clone().multiply(new Q4().setFromAxisAngle(axs,(flat?0:g.curl||.05)*(n===1?.6:1))); G[i].copy(q); place(i); } } } } }
  return {G,X,over:over_}; }
/* how high an ankle or wrist has to be for the lowest point of that foot or hand, turned like this, to just touch the mat */
let limbs_=null, ext_=null; function touch_(what,sd,q){ if(ext_) return ext_.J[H.bi[(what==='foot'?'foot.':'wrist.')+sd]*3+1]*(what==='foot'?1:0)-(what==='foot'?R0:-.05); const kk=what+sd,k=Char.k; if(!limbs_[kk]){ const i0=H.bi[(what==='foot'?'foot.':'wrist.')+sd], rx=what==='foot'?/^foot/:/^(wrist|finger)/, o=[]; for(let v=0;v<13380;v++){ const n=H.bones[H.si[v]][0]; if(n.endsWith(sd)&&rx.test(n)&&H.sw[v]>120) o.push(H.R[v*3]-H.J[i0][0],H.R[v*3+1]-H.J[i0][1],H.R[v*3+2]-H.J[i0][2]); } limbs_[kk]=o; } const o=limbs_[kk],{x,y,z,w}=q,a=2*(x*y+z*w),b=1-2*(x*x+z*z),c=2*(y*z-x*w); let m=1e9; for(let i=0;i<o.length;i+=3) m=Math.min(m,a*o[i]+b*o[i+1]+c*o[i+2]); return -m*k; }
/* the lowest point of the body in a pose, felt with every fifth vertex */
function low(g){ const k=Char.k,R=H.R,NV=H.NV,A=g.G.map((q,i)=>{ const {x,y,z,w}=q,a=2*(x*y+z*w),b=1-2*(x*x+z*z),c=2*(y*z-x*w),j=H.J[i]; return [a*k,b*k,c*k,g.X[i].y-(a*j[0]+b*j[1]+c*j[2])*k]; }); let m=1e9; for(let v=0;v<13380;v+=5){ let y=0; for(let j=0;j<4;j++){ const w=H.sw[j*NV+v]; if(!w) continue; const M=A[H.si[j*NV+v]]; y+=w/255*(M[0]*R[v*3]+M[1]*R[v*3+1]+M[2]*R[v*3+2]+M[3]); } if(y<m) m=y; } return m; }
/* hands and feet stay down; if the belly, hips or knees would sink, the hips come up instead */
function fit(p){ const q={...p,hip:[...p.hip]}; let g=solve(q),y=low(g); if(q.hip[1]!=='s') for(let i=0;i<4&&y<-.003;i++){ q.hip[1]-=y/(H_/1.7); const g2=solve(q),y2=low(g2); if(y2<=y+.001) break; g=g2; y=y2; } return g; }
let H_=1.7,R0=0,tw_=0;
const loc=G=>H.bones.map((b,i)=>b[1]<0?G[i].clone():G[b[1]].clone().invert().multiply(G[i]).normalize());

  /* all poses for the character as they are now: joint turns, hip positions, joints in metres, and the sole's height at rest */
  function body(){ const k=Char.k; let r0=1e9; for(let i=0;i<13380;i++) r0=Math.min(r0,H.R[i*3+1]); R0=r0*k; H_=Char.H; limbs_={}; const Q=[],R=[],id={}; NAMES_.forEach((n,i)=>{ const g=fit(P[n]), y=low(g); id[n]=i; for(const q of loc(g.G)) Q.push(q.x,q.y,q.z,q.w); R.push(g.X[0].x,g.X[0].y-y,g.X[0].z); }); return {Q,R,id,low:R0,J:Float32Array.from(H.J.flat(),x=>x*k)}; }
  /* any set of poses, for this body or (given its joints, height and sole) for somebody else's */
  function custom(P,ext){ const h0=H_,r0=R0; try{ ext_=ext; limbs_={}; if(ext){ H_=ext.h; R0=ext.low; } else { let m=1e9; for(let i=0;i<13380;i++) m=Math.min(m,H.R[i*3+1]); R0=m*Char.k; H_=Char.H; } const Q=[],R=[],id={}; Object.keys(P).forEach((n,i)=>{ const g=solve(P[n]); id[n]=i; for(const q of loc(g.G)) Q.push(q.x,q.y,q.z,q.w); R.push(g.X[0].x,g.X[0].y,g.X[0].z); }); return {Q:new Float32Array(Q),R,id,low:R0,J:ext?ext.J:Float32Array.from(H.J.flat(),x=>x*Char.k)}; }finally{ ext_=null; H_=h0; R0=r0; } }
  return {body,loc,custom}; })();
/* ============================================================
   YOGA STUDIO: a timber room of glass at the lookout above the river, the dirt path that leads to its open door,
   and the people practising inside. Everything here is measured in the room's own directions:
   x from the valley windows (-) to the door (+), z along the trail, y up from the floor.
   ============================================================ */
const Lodge={
  X:4.5, Z:6.5, H:3.6, on:0, cols:[], people:[], inn:0, PH:2.6, PW:3,
  /* ---- where it stands */
  site(){ if(this.c) return this.c; const W=World,z0=-40,rot=.282,u=-12.6, tx=W.trail(z0), a=Math.cos(rot),b=Math.sin(rot); const c=this.c={x:tx+u*a,z:z0-u*b,rot,a,b}; const [dx,dz]=this.out(7.4,0); c.y=W.lay_(dx,dz)+.36;
    // the path: from the trail, a gentle bend, up to the step
    const e=this.out(6.6,0), m=this.out(9.2,-.25), z1=z0+5.2, t=[W.trail(z1),z1], n=this.out(11.2,2.1); this.way=[e,m,n,t]; return c; },
  out(X,Z){ const c=this.c; return [c.x+X*c.a+Z*c.b,c.z-X*c.b+Z*c.a]; },
  loc(x,z){ const c=this.site(),p=x-c.x,q=z-c.z; return [p*c.a-q*c.b,p*c.b+q*c.a]; },
  near(x,z,r){ const c=this.site(); return Math.abs(x-c.x)<r&&Math.abs(z-c.z)<r; },
  toWay(x,z){ let d=99; const w=this.way; for(let i=0;i<3;i++){ const [ax,az]=w[i],[bx,bz]=w[i+1],ux=bx-ax,uz=bz-az,t=clamp(((x-ax)*ux+(z-az)*uz)/(ux*ux+uz*uz),0,1); d=Math.min(d,Math.hypot(x-ax-ux*t,z-az-uz*t)); } return d; },
  /* the ground is levelled around it, falls away under the valley side, and never comes up through the floor */
  dirt(x,z,y){ if(!this.near(x,z,18)) return y; const c=this.c,[X,Z]=this.loc(x,z), q=Math.hypot(Math.max(0,Math.abs(X)-this.X),Math.max(0,Math.abs(Z)-this.Z)), ss=World.ss; let T=c.y-.30-.9*ss(1,-this.X,X); y=lerp(T,y,ss(1.8,6.2,q)); if(X>this.X-.5){ const w=this.toWay(x,z), g=lerp(c.y-.33,y,ss(7.5,11.5,X)); y=lerp(g,y,ss(1.0,2.8,w)); } return q<1.2?Math.min(y,c.y-.28):y; },
  /* what is underfoot: floor, landing, step, or nothing of ours */
  top(x,z){ if(!this.near(x,z,11)) return -1e5; const [X,Z]=this.loc(x,z),y=this.c.y; if(Math.abs(X)<this.X+.08&&Math.abs(Z)<this.Z+.08) return y; if(X>0&&X<6.4&&Math.abs(Z)<1.9) return y; if(X>0&&X<6.8&&Math.abs(Z)<1.3) return y-.17; return -1e5; },
  inside(x,z,m=0){ if(!this.near(x,z,12)) return false; const [X,Z]=this.loc(x,z); return Math.abs(X)<this.X+m&&Math.abs(Z)<this.Z+m; },
  /* room for the building and a planted border: what the forest may keep */
  TALL:{treeA:21,treeB:17.5,coco:10,thick:4.8,roof:2.2,arch:9,liana:8.5,bush:1.5,palm:2.4,banana:2.4,fan:2.2},
  /* the height nothing may pass, so that the windows look down to the river and across to the mountains */
  brow(x,z){ if(!this.near(x,z,96)) return 1e4; const [X,Z]=this.loc(x,z), D=-this.X-X; if(D<0||D>90) return 1e4; const e=Math.abs(Z)-(7+D*.42); return this.c.y+.3-D*.25+Math.max(0,e)*1.6; },
  allow(s,x,z,k,y){ if(!this.near(x,z,96)) return true; const [X,Z]=this.loc(x,z); /* nothing taller than the line of sight down to the river and across to the mountains */ { const h=this.TALL[s]; if(h&&y+h*k>this.brow(x,z)) return false; } if(!this.near(x,z,24)) return true; const q=Math.max(Math.abs(X)-this.X,Math.abs(Z)-this.Z), m=/tree|roof|thick|arch/.test(s)?6.2:/liana/.test(s)?5:/coco/.test(s)?3.2:/bush|palm|banana|fan|log/.test(s)?2.9:/rock/.test(s)?.5+k:/fern|cala|mons|heli/.test(s)?1.1:.5; if(q<m) return false; if(X>4.4&&X<14&&this.toWay(x,z)<(m>2.5?2.6:/bush|palm|banana|fan|log/.test(s)?1.7:/rock/.test(s)?.75+k:/fern|cala|mons|heli/.test(s)?1.05:.62)) return false; if(X>4.4&&X<8.6&&Math.abs(Z)<2.4&&/bush|palm|banana|fan|log|rock/.test(s)) return false; return true; },
  /* the garden: a hedge outside the side windows, ferns under the big ones, and colour by the door */
  beds(){ if(this._b) return this._b; const R=World.rng(4,17,61), L=[], add=(s,X,Z,k,o={})=>{ const [x,z]=this.out(X,Z); L.push([s,x,o.y!==undefined?this.c.y+o.y:null,z,k,R()*6.283,(R()-.5)*.1,(R()-.5)*.1,R(),o.y!==undefined]); }, r=(a,b)=>a+(b-a)*R(); this.site();
    for(const e of [-1,1]){ for(let i=0;i<9;i++) add('bush',r(-4.6,4.6),e*(this.Z+r(1.5,2.3)),r(.55,.85)); for(let i=0;i<5;i++) add(i%2?'palm':'banana',-3.6+i*1.9+r(-.5,.5),e*(this.Z+r(2.3,3.6)),r(.95,1.3)); for(let i=0;i<4;i++) add('fan',r(-4.5,4.5),e*(this.Z+r(1.6,2.6)),r(.8,1.1)); for(let i=0;i<13;i++) add(['fern','cala','mons'][i%3],r(-4.6,4.6),e*(this.Z+r(1.0,1.6)),r(.7,1.05)); for(let i=0;i<7;i++) add('thick',r(-7,5),e*(this.Z+r(6.5,11)),r(.8,1.25)); add('treeB',-8.5,e*14.5,1.15); add('coco',-9.2,e*(8.6+R()),1.1); add('coco',-13.5,e*(11.2+R()*2),1.25); add('banana',-6.6,e*6.9,1.25); add('palm',-7.6,e*7.8,1.4); }
    for(let i=0;i<30;i++) add(['fern','cala','fern','mons'][i%4],-this.X-r(1.05,2.8),r(-6.2,6.2),r(.75,1.15)); for(let i=0;i<16;i++) add(['fern','cala','heli'][i%3],-this.X-r(2.6,6),r(-7,7),r(.8,1.3));
    for(const e of [-1,1]){ for(let i=0;i<12;i++) add(['mons','fern','cala','heli'][i%4],this.X+r(1.25,2.5),e*r(2.7,6.4),r(.7,1.0)); add('banana',this.X+3.7,e*5.7,1.05); add('fan',this.X+2.9,e*4.1,.95); add('palm',this.X+4.4,e*7.3,1.15); for(let i=0;i<6;i++) add('flow',r(6.9,10.5),e*r(1.3,1.9),r(.8,1.2)); for(let i=0;i<9;i++) add('fern',r(7,11),e*r(1.5,2.8)+(e>0?.6:0),r(.4,.75)); }
    for(const [X,Z,s,k,y] of this.POTS){ add(s,X,Z,k,{y}); const q=L[L.length-1]; q[6]=q[7]=0; if(X>this.X) continue; /* turned, and if need be trimmed, until no leaf touches a wall */ const P=World.sp[s].lod0.L.p, wall=(t,g)=>{ let n=0; const c=Math.cos(t),d=Math.sin(t); for(let i=0;i<P.length;i+=3){ const [A,B]=this.loc(q[1]+(c*P[i]-d*P[i+2])*g,q[3]+(d*P[i]+c*P[i+2])*g); if(Math.abs(A)>this.X-.16||Math.abs(B)>this.Z-.14) n++; } return n; }; let best=1e9; for(let g=k;g>k*.6&&best;g*=.93) for(let i=0;i<36;i++){ const t=i*.1745,n=wall(t,g); if(n<best||!best&&0){ best=n; q[4]=g; q[5]=t; } if(!best) break; } } return this._b=L; },
  /* pots: where, what grows in them, how big, and the height of the soil; the last two are the pot's own size */
  POTS:[[3.78,5.78,'fan',.98,.42],[3.78,-5.78,'palm',.62,.42],[-3.85,5.85,'mons',.9,.36],[-3.85,-5.85,'fern',1.05,.36],[5.55,1.62,'cala',.95,.42],[5.55,-1.62,'fern',1.0,.42]],
  /* the parts nothing shows through, as rectangles: two stretches of the door wall, the floor and the ceiling */
  solids(){ return this._sl??=(()=>{ const {X,Z,H,c}=this, P=(x,y,z)=>{ const q=this.out(x,z); return [q[0],c.y+y,q[1]]; }, w=s=>[P(X,.02,s*1.16),P(X,.02,s*(Z-.05)),P(X,2.70,s*(Z-.05)),P(X,2.70,s*1.16)], f=y=>[P(-X,y,-Z),P(X,y,-Z),P(X,y,Z),P(-X,y,Z)]; return [w(1),w(-1),f(-.03),f(H)]; })(); },
  /* would any leaf of this plant reach through a wall or window? */
  pokes(q){ if(!this.near(q[1],q[3],12)||/rock|thick|roof|tree|coco|arch|liana|log/.test(q[0])) return false; const L=World.sp[q[0]].lod0.L; if(!L) return false; const c=Math.cos(q[5]),s=Math.sin(q[5]),ul=Math.hypot(q[6],1,q[7]),u=[q[6]/ul,1/ul,q[7]/ul],xl=Math.hypot(1,u[0]/u[1]),x=[1/xl,-u[0]/u[1]/xl,0],z=[x[1]*u[2]-x[2]*u[1],x[2]*u[0]-x[0]*u[2],x[0]*u[1]-x[1]*u[0]],k=q[4],y0=this.c.y; for(let i=0;i<L.p.length;i+=3){ const a=L.p[i],b=L.p[i+1],d=L.p[i+2],px=c*a-s*d,pz=s*a+c*d, [X,Z]=this.loc(q[1]+(x[0]*px+u[0]*b+z[0]*pz)*k,q[3]+(x[2]*px+u[2]*b+z[2]*pz)*k); if(Math.abs(X)<this.X+.10&&Math.abs(Z)<this.Z+.06){ const y=q[2]+(x[1]*px+u[1]*b+z[1]*pz)*k-y0; if(y>-.05&&y<3.7) return true; } } return false; },
  fix(c,i,j){ const W=World,C=W.CELL,x=(i+.5)*C,z=(j+.5)*C; if(!this.near(x,z,100)) return c; const n0=c.list.length, gone=[]; c.list=c.list.filter(q=>this.allow(q[0],q[1],q[3],q[4],q[2])||(gone.push(q),false)); if(gone.length) c.col=c.col.filter(q=>!gone.some(g=>g[1]===q[0]&&g[3]===q[1])); if(!this.near(x,z,30)) return c; c.col=c.col.filter(q=>{ const [X,Z]=this.loc(q[0],q[1]); const m=q[3]?(q[2]>.4?6.2:3.2):.6+q[2]; return Math.max(Math.abs(X)-this.X,Math.abs(Z)-this.Z)>=m&&!(X>4.4&&X<14&&this.toWay(q[0],q[1])<(q[3]?2.6:.8+q[2])); }); c.list=c.list.filter(q=>!this.pokes(q)); for(const b of this.beds()) if(Math.floor(b[1]/C)===i&&Math.floor(b[3]/C)===j){ const q=b.slice(0,9); if(q[2]===null) q[2]=W.ground(q[1],q[3])-(b[0]==='thick'?.6:b[0]==='bush'?.12:0); if(!b[9]){ const [X,Z]=this.loc(q[1],q[3]), ex=Math.abs(X)-this.X, ez=Math.abs(Z)-this.Z, dx=ex>ez?Math.sign(X)*.3:0, dz=ex>ez?0:Math.sign(Z)*.3; let n=0; while(n<4&&this.pokes(q)){ n++; const o=this.out(X+dx*n,Z+dz*n); q[1]=o[0]; q[3]=o[1]; q[2]=W.ground(o[0],o[1])-(b[0]==='bush'?.12:0); } if(n===4&&this.pokes(q)) continue; } c.list.push(q); if(/tree/.test(q[0])) c.col.push([q[1],q[3],.62*q[4],1]); if(q[0]==='coco') c.col.push([q[1],q[3],.24*q[4],1]); } return c; },
  /* ---- walls you cannot walk through, and a door you can */
  wall(p,x0,z0){ if(!this.near(p.x,p.z,12)) return; let [X,Z]=this.loc(p.x,p.z); const [A,B]=this.loc(x0,z0), r=.34, D=.80, gx=this.X,gz=this.Z; if(Math.abs(X)>gx+1||Math.abs(Z)>gz+1) return; let hit=0;
    const door=X>0&&Math.abs(B)<=D+.02; if(Math.abs(Z)<gz+r) for(const w of [gx,-gx]){ if(Math.abs(X-w)<r||(A-w)*(X-w)<0){ if(w>0&&door){ const q=clamp(Z,-D,D); if(q!==Z&&Math.abs(X-w)<r){ Z=q; hit=1; } } else { X=w+(A>=w?r:-r); hit=1; } } } if(Math.abs(X)<gx+r) for(const w of [gz,-gz]) if(Math.abs(Z-w)<r||(B-w)*(Z-w)<0){ Z=w+(B>=w?r:-r); hit=1; }
    for(const [cx,cz,cr] of this.cols){ const ex=X-cx,ez=Z-cz,d=Math.hypot(ex,ez),R=cr+.22; if(d<R){ const m=Math.min(R-d,.06)/Math.max(d,1e-3); X+=ex*m; Z+=ez*m; hit=1; } } if(hit){ const q=this.out(X,Z); p.x=q[0]; p.z=q[1]; } },
  /* how far the camera can go before it meets a wall; the doorway is open to it */
  ray(p,ux,uz,m){ if(World.gy>this.c.y+3.1||!this.near(p.x,p.z,11+m)) return m; const c=this.c,[X,Z]=this.loc(p.x,p.z),dx=ux*c.a-uz*c.b,dz=ux*c.b+uz*c.a, k=.30; for(const w of [this.X,-this.X]) if(Math.abs(dx)>1e-4){ const s=X>w?1:-1,t=(w+s*k-X)/dx, q=Z+dz*t; if((X-w-s*k)*s>=-.02&&dx*s<0&&t<m&&Math.abs(q)<this.Z+k&&!(w>0&&Math.abs(q)<.85)) m=Math.max(.5,t); } for(const w of [this.Z,-this.Z]) if(Math.abs(dz)>1e-4){ const s=Z>w?1:-1,t=(w+s*k-Z)/dz, q=X+dx*t; if((Z-w-s*k)*s>=-.02&&dz*s<0&&t<m&&Math.abs(q)<this.X+k) m=Math.max(.5,t); } return m; },
  lid(x,z,y){ if(World.gy>this.c.y+2.7||!this.near(x,z,12)) return y; const [X,Z]=this.loc(x,z), f=this.c.y-World.gy; if(Math.abs(X)<this.X+.1&&Math.abs(Z)<this.Z+.1) return clamp(y,f+.22,f+this.H-.36); if(Math.abs(X)<this.X+1.4&&Math.abs(Z)<this.Z+1.4&&World.gy>this.c.y-1) return Math.min(y,f+3.3); return y; },

  /* ================= the building ================= */
  /* a box with its grain along the longest side */
  box(g,x0,x1,y0,y1,z0,z1,kind,col,o={}){ const P=[[x0,x1],[y0,y1],[z0,z1]], L=[x1-x0,y1-y0,z1-z0], long=o.along??L.indexOf(Math.max(...L)), j=o.seed??(x0*7.13+z0*3.77+y0*5.1); for(let a=0;a<3;a++) for(const s of [0,1]){ if(o.skip&&o.skip.includes((s?'+':'-')+'xyz'[a])) continue; const u=(a+1)%3,v=(a+2)%3, b=g.p.length/3; for(const [m,n] of [[0,0],[1,0],[1,1],[0,1]]){ const q=[0,0,0]; q[a]=P[a][s]; q[u]=P[u][m]; q[v]=P[v][n]; g.p.push(...q); const N=[0,0,0]; N[a]=s?1:-1; g.n.push(...N); const l=long===a?u:long, w=l===u?v:u; g.u.push(q[l]+j,q[w]+j*.37); g.c.push(...col,kind); } s?g.i.push(b,b+1,b+2,b,b+2,b+3):g.i.push(b,b+2,b+1,b,b+3,b+2); } },
  quad(g,p,n,uv,kind,col){ const b=g.p.length/3; p.forEach((q,i)=>{ g.p.push(...q); g.n.push(...n); g.u.push(...uv[i]); g.c.push(...col,kind); }); g.i.push(b,b+1,b+2,b,b+2,b+3); },
  build(){ const g=Camp.mesh(), B=(...a)=>this.box(g,...a), {X,Z,H,PH,PW}=this, T=[.20,.115,.062], T2=[.25,.15,.085], dk=[.13,.078,.045], e=.09, lo=-2.6;
    // floor on its frame, the landing and the step
    B(-X,X,-.02,0,-Z,Z,1,[.52,.30,.145],{skip:['-y','+x','-x','+z','-z']}); B(-X-.12,X+.12,-.34,-.004,-Z-.12,Z+.12,0,dk,{skip:['+y']}); B(X+.12,6.4,-.06,0,-1.9,1.9,2,[.36,.235,.14],{along:2}); B(6.36,6.40,-.30,-.05,-1.9,1.9,0,dk); for(const s of [-1,1]) B(X,6.4,-.30,-.05,s*1.9-.02,s*1.9+.02,0,dk); B(6.40,6.8,-.23,-.17,-1.3,1.3,2,[.36,.235,.14],{along:2}); B(6.42,6.76,-.6,-.23,-1.25,1.25,0,dk);
    // posts on the valley side and the two ends, with rails, a transom and a deep head beam
    const post=(x,z,w=e)=>B(x-w,x+w,lo,3.62,z-w,z+w,0,T); for(let k=0;k<=5;k++) post(-X,-Z+k*PH,k===0||k===5?.12:e); for(let k=1;k<=3;k++) for(const s of [-1,1]) post(-X+k*PW,s*Z,k===3?.12:e);
    for(const [y0,y1,w] of [[0,.12,.07],[2.52,2.59,.045],[3.32,3.62,.08]]){ B(-X-w,-X+w,y0,y1,-Z,Z,0,T2); for(const s of [-1,1]) B(-X,X,y0,y1,s*Z-w,s*Z+w,0,T2); }
    // the door wall: limewashed inside, boarded outside, high windows above and an open doorway
    const D=1.1, DH=2.55; for(const s of [-1,1]){ const a=Math.min(s*D,s*Z),b=Math.max(s*D,s*Z); B(X-.07,X-.02,0,2.72,a,b,4,[.90,.82,.70]); B(X-.02,X+.07,-.02,2.72,a,b,3,[.56,.37,.22],{along:1}); B(X-.10,X-.065,0,.14,a,b,0,T2); B(X-.09,X+.10,0,DH+.17,s*(D+.055)-.055,s*(D+.055)+.055,0,T); for(const q of [2.55,4.5]) B(X-.07,X+.07,2.72,3.34,s*q-.045,s*q+.045,0,T); }
    B(X-.09,X+.10,DH,2.76,-D-.11,D+.11,0,T); B(X-.09,X+.09,2.68,2.77,-Z,Z,0,T2); B(X-.08,X+.08,3.32,3.62,-Z,Z,0,T2);
    // ceiling boards, tie beams and a long spine
    this.quad(g,[[-X,H,-Z],[X,H,-Z],[X,H,Z],[-X,H,Z]],[0,-1,0],[[-Z,-X],[-Z,X],[Z,X],[Z,-X]],3,[.60,.40,.235]); for(let k=1;k<5;k++) B(-X,X,H-.24,H-.004,-Z+k*PH-.085,-Z+k*PH+.085,0,T2); B(-.11,.11,H-.30,H-.02,-Z,Z,0,T);
    // the roof: hipped shingles over deep eaves, rafters showing underneath
    { const ex=5.5,ez=7.5,ye=3.60,yr=5.95,zr=2.5, F=[[[-ex,ye,-ez],[-ex,ye,ez],[0,yr,zr],[0,yr,-zr]],[[ex,ye,ez],[ex,ye,-ez],[0,yr,-zr],[0,yr,zr]],[[-ex,ye,ez],[ex,ye,ez],[0,yr,zr],[0,yr,zr]],[[ex,ye,-ez],[-ex,ye,-ez],[0,yr,-zr],[0,yr,-zr]]]; for(const q of F){ const V=THREE.Vector3,a=new V(...q[0]),b=new V(...q[1]),c=new V(...q[2]),n=b.clone().sub(a).cross(c.clone().sub(a)).normalize(); if(n.y<0) n.negate(); const t=b.clone().sub(a).normalize(), up=n.clone().cross(t); if(up.y<0) up.negate(); this.quad(g,q,n.toArray(),q.map(p=>{ const v=new V(...p).sub(a); return [v.dot(t),v.dot(up)]; }),5,[.215,.165,.125]); }
      const s=ye-.03; for(const [a,b,c,d] of [[-ex,-X,-ez,ez],[X,ex,-ez,ez],[-X,X,-ez,-Z],[-X,X,Z,ez]]) this.quad(g,[[a,s,c],[b,s,c],[b,s,d],[a,s,d]],[0,-1,0],[[a,c],[b,c],[b,d],[a,d]].map(q=>[q[1],q[0]]),3,[.40,.27,.165]); for(const k of [-1,1]){ B(k*ex-.03,k*ex+.03,ye-.14,ye+.05,-ez,ez,0,dk); B(-ex,ex,ye-.14,ye+.05,k*ez-.03,k*ez+.03,0,dk); for(let i=0;i<=12;i++){ const z=-ez+.3+i*(2*ez-.6)/12; B(Math.min(k*X,k*ex),Math.max(k*X,k*ex),ye-.13,ye-.03,z-.035,z+.035,0,T); } for(let i=0;i<=8;i++){ const x=-X+i*2*X/8; B(x-.035,x+.035,ye-.13,ye-.03,Math.min(k*Z,k*ez),Math.max(k*Z,k*ez),0,T); } }
      Camp.rod(g,[[0,yr+.02,-zr-.1],[0,yr+.02,zr+.1]],.085,.085,0,dk,8,1); for(const a of [-1,1]) for(const b of [-1,1]) Camp.rod(g,[[a*ex,ye+.05,b*ez],[0,yr+.03,b*zr]],.06,.06,0,dk,6,1,false); }
    // mats, some with a block or a folded blanket
    this.mats_=[]; for(const [r,x] of [[0,-2.75],[1,.55]]) for(const z of [-5.1,-3.4,-1.75,1.75,3.4,5.1]) this.mats_.push([x,z]); const tint=[[.105,.150,.125],[.10,.135,.145],[.125,.15,.105]]; this.mats_.forEach(([x,z],i)=>{ B(x-.94,x+.94,0,.009,z-.33,z+.33,6,tint[(i*5)%3],{skip:['-y'],along:0}); if(i%3===1){ B(x+1.06,x+1.21,0,.075,z+.05,z+.28,0,[.52,.36,.21]); } if(i%4===2) for(let k=0;k<3;k++) B(x+1.03+k*.005,x+1.38-k*.004,k*.032,k*.032+.030,z-.25+k*.006,z+.10-k*.005,7,[[.62,.52,.38],[.45,.23,.15],[.62,.52,.38]][k]); });
    // along the door wall: rolled mats on a rack, a bench, a singing bowl
    { const a=2.75,b=5.35; for(const z of [a,(a+b)/2,b]) B(X-.50,X-.12,0,1.12,z-.02,z+.02,0,[.40,.27,.16]); for(const y of [.06,.40,.74,1.10]) B(X-.50,X-.12,y,y+.03,a,b,0,[.42,.28,.165]); const R=World.rng(6,2,9); for(const y of [.09,.43,.77]) for(let i=0;i<14;i++){ const z=a+.11+i*(b-a-.2)/13.6; if(R()<.16||Math.abs(z-(a+b)/2)<.07) continue; Camp.rod(g,[[X-.53+R()*.05,y+.078,z],[X-.13,y+.078,z]],.073,.073,7,tint[R()*3|0].map(v=>v*(.8+R()*.7)),14,1); }
      B(X-.52,X-.12,.40,.45,-5.3,-2.9,0,[.44,.30,.18]); for(const z of [-5.15,-3.05]) B(X-.48,X-.16,0,.40,z-.03,z+.03,0,[.38,.25,.15]); for(let k=0;k<4;k++) B(X-.48+k*.006,X-.18-k*.005,.45+k*.045,.493+k*.045,-3.75,-3.35,7,[[.78,.74,.66],[.55,.60,.52],[.78,.74,.66],[.66,.48,.34]][k]);
      Camp.sheet(g,(u,v)=>{ const t=u*Math.PI*2, r=[0,.055,.095,.112,.110,.104,.088,.04,0][Math.min(8,Math.floor(v*8.001))], y=[0,.0,.022,.062,.085,.080,.03,.012,.012][Math.min(8,Math.floor(v*8.001))]; return [X-.32+Math.cos(t)*r,1.13+y,3.35+Math.sin(t)*r]; },24,8,8,[.75,.50,.20]); }
    // pots
    const pot=(x,z,h,r)=>{ const P=[[0,.72],[.02,.74],[.45,.92],[.82,1.0],[.84,1.10],[1,1.12],[1,.98],[.88,.94]]; Camp.sheet(g,(u,v)=>{ const k=Math.min(P.length-1.001,v*(P.length-1)),i=Math.floor(k),f=k-i,q=P[i],w=P[i+1],t=-u*Math.PI*2; return [x+Math.cos(t)*r*lerp(q[1],w[1],f),h*lerp(q[0],w[0],f),z+Math.sin(t)*r*lerp(q[1],w[1],f)]; },26,21,9,[.52,.25,.135]); Camp.sheet(g,(u,v)=>{ const t=u*Math.PI*2; return [x+Math.cos(t)*r*v,h*.88+.02*(1-v),z+Math.sin(t)*r*v]; },16,2,9,[.06,.04,.028]); }; for(const [x,z,,,y] of this.POTS) pot(x,z,y*1.10,.21+y*.08);
    // lamps: paper globes under the beams, and one by the door
    this.LAMPS=[[-2.1,2.72,-3.9],[-2.1,2.72,3.9],[2.1,2.72,-3.9],[2.1,2.72,3.9],[5.05,2.55,1.42]]; this.LAMPS.forEach(([x,y,z],i)=>{ const r=i<4?.21:.10; Camp.sheet(g,(u,v)=>{ const t=-u*Math.PI*2,a=v*Math.PI; return [x+Math.cos(t)*Math.sin(a)*r,y-Math.cos(a)*r*.88,z+Math.sin(t)*Math.sin(a)*r]; },24,14,10,[.92,.84,.70]); Camp.rod(g,[[x,y+r*.86,z],[x,i<4?H:3.5,z]],.006,.006,0,dk,5,1,false); });
    // stones along the path
    { const R=World.rng(8,3,12); for(let i=0;i<30;i++){ const M=World.sp['rock'+(i%3)].far.B, w=this.way, t=R()*2.4, k=Math.min(2,t|0), f=t-k, a=this.loc(...w[k]), b=this.loc(...w[k+1]), dx=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dx,dz), s=(R()<.5?-1:1)*(.78+R()*.22), x=a[0]+dx*f-dz/l*s, z=a[1]+dz*f+dx/l*s, q=.055+R()*.085, [wx,wz]=this.out(x,z), y=World.ground(wx,wz)-this.c.y, n0=g.p.length/3, c=Math.cos(i),d=Math.sin(i), sh=.7+R()*.4; for(let j=0;j<M.p.length;j+=3){ g.p.push(x+(M.p[j]*c+M.p[j+2]*d)*q,y+q*.12+M.p[j+1]*q,z+(M.p[j+2]*c-M.p[j]*d)*q); g.n.push(M.n[j]*c+M.n[j+2]*d,M.n[j+1],M.n[j+2]*c-M.n[j]*d); g.u.push(0,0); g.c.push(sh,sh,sh,11); } for(const v of M.i) g.i.push(n0+v); } }
    const q=new THREE.BufferGeometry(); for(const [n,a,s] of [['position',g.p,3],['normal',g.n,3],['uv',g.u,2],['col',g.c,4]]) q.setAttribute(n,new THREE.BufferAttribute(new Float32Array(a),s)); q.setIndex(g.i); return q; },
  /* window panes */
  panes(){ const g=Camp.mesh(),{X,Z,PH,PW}=this; for(let k=0;k<5;k++) for(const [a,b] of [[.12,2.52],[2.59,3.32]]) this.quad(g,[[-X,a,-Z+k*PH],[-X,a,-Z+k*PH+PH],[-X,b,-Z+k*PH+PH],[-X,b,-Z+k*PH]],[-1,0,0],[[0,0],[1,0],[1,1],[0,1]],0,[k,0,0]); for(const s of [-1,1]) for(let k=0;k<3;k++) for(const [a,b] of [[.12,2.52],[2.59,3.32]]) this.quad(g,[[-X+k*PW,a,s*Z],[-X+k*PW+PW,a,s*Z],[-X+k*PW+PW,b,s*Z],[-X+k*PW,b,s*Z]],[0,0,s],[[0,0],[1,0],[1,1],[0,1]],0,[k,0,0]); this.quad(g,[[X,2.77,-Z],[X,2.77,Z],[X,3.32,Z],[X,3.32,-Z]],[1,0,0],[[0,0],[1,0],[1,1],[0,1]],0,[0,0,0]);
    const q=new THREE.BufferGeometry(); q.setAttribute('position',new THREE.BufferAttribute(new Float32Array(g.p),3)); q.setAttribute('normal',new THREE.BufferAttribute(new Float32Array(g.n),3)); q.setIndex(g.i); return q; },

  /* ================= light inside ================= */
  /* the sun comes through the panes and nowhere else; the open sky enters by the windows and fades with distance */
  RM:`uniform vec4 uRm; uniform float uRc,uRs,uLamp,uMe; uniform vec4 uLp[5];
    vec3 toR(vec3 p){ return vec3(p.x*uRc-p.z*uRs,p.y,p.x*uRs+p.z*uRc); } vec3 inR(vec3 p){ return toR(p-uRm.xyz); }
    bool room(vec3 q){ return abs(q.x)<4.52&&abs(q.z)<6.52&&q.y>-.05&&q.y<3.62; }
    float pane(float u,float y,float half_,float bay,float b){ float q=abs(fract((u+half_)/bay)-.5)*bay; return smoothstep(bay*.5-.09+b,bay*.5-.09-b,q)*smoothstep(.12-b,.12+b,y)*smoothstep(3.32+b,3.32-b,y)*smoothstep(.035-b,.035+b,abs(y-2.555))*step(abs(u),half_); }
    float roomSun(vec3 q){ vec3 S=toR(uSun); if(S.x>-.02&&abs(S.z)<.02) return 0.; float tx=S.x<-.001?(-4.5-q.x)/S.x:1e3, tz=abs(S.z)>.001?((S.z>0.?6.5:-6.5)-q.z)/S.z:1e3; tx=max(tx,0.); tz=max(tz,0.); float t=min(tx,tz), y=q.y+S.y*t, b=.008+t*.007; if(y>3.5||t>50.) return 0.; float n=tx<tz?-S.x:abs(S.z); float lit=tx<tz?pane(q.z+S.z*t,y,6.5,2.6,b):pane(q.x+S.x*t,y,4.5,3.,b); return lit*smoothstep(3.5+b*2.,3.5-b*2.,y+S.y*.96/max(n,.05)); }
    vec3 lamps(vec3 q,vec3 N){ vec3 c=vec3(0.); if(uLamp<.004) return c; for(int i=0;i<5;i++){ vec3 l=uLp[i].xyz-q; float d=dot(l,l); c+=uLp[i].w*max(dot(N,l)*inversesqrt(d)*.6+.4,0.)/(.5+d); } return c*vec3(1.,.62,.32)*uLamp; }
    vec3 glow_(){ return uHaz*.62+uGlo*.16+uAmb*vec3(.075,.095,.070); }
    vec3 indoor(vec3 q,vec3 N,float ao){ float a=q.x+4.5, b=6.5-q.z, c=q.z+6.5; vec3 w=vec3(1.35/(1.+a*a*.035),.95/(1.+b*b*.05),.95/(1.+c*c*.05)); vec3 f=vec3(-N.x,N.z,-N.z)*.5+.5; f*=f*.6+.4; float s=dot(w,f)*(.80+.20*N.y);
      float sun=clamp(uSunC.g*.13,0.,1.); vec3 bounce=(glow_()*.30+vec3(1.,.74,.48)*sun*.085)*(1.1-.5*N.y)/(1.+a*a*.02); return (glow_()*vec3(1.10,1.,.86)*s*2.5+bounce*1.9)*mix(ao*ao,ao,.5)+lamps(q,N)*mix(1.,ao,.5); }
    /* where walls, floor and ceiling meet it is a little darker */
    float nook(vec3 q,vec3 N){ vec3 d=vec3(min(4.45-q.x,9.),min(q.y,3.6-q.y),9.); vec3 k=1.-.42*exp(-max(d,0.)*3.2)*(1.-abs(N)); return k.x*k.y; }
    /* the view a polished surface would mirror from inside the room: windows, posts, walls, ceiling */
    vec3 seen(vec3 q,vec3 R,vec3 Rw,float rough){ float tx=(R.x<0.?-4.5-q.x:4.5-q.x)/(abs(R.x)<1e-4?1e-4:R.x), tz=(R.z<0.?-6.5-q.z:6.5-q.z)/(abs(R.z)<1e-4?1e-4:R.z), ty=(3.6-q.y)/max(R.y,1e-4), t=min(tx,tz); vec3 lamp=vec3(1.,.66,.36)*uLamp; if(ty<t){ return vec3(.10,.065,.036)*(glow_()*1.2+lamp*.5); } vec3 h=q+R*t; float b=.006+t*rough; if(tx<tz&&R.x>0.){ vec3 wl=mix(vec3(.55,.51,.44),vec3(.10,.06,.035),step(2.72,h.y)); float dr=smoothstep(1.1+b,1.1-b,abs(h.z))*smoothstep(2.55+b,2.55-b,h.y); return mix(wl*(glow_()*.9+lamp*.5),mist(Rw)*.8,dr); } float g=tx<tz?pane(h.z,h.y,6.5,2.6,b):pane(h.x,h.y,4.5,3.,b); float n=texture2D(tN,vec2(atan(Rw.x,Rw.z)*1.9,Rw.y*1.6)).r; vec3 leaf=vec3(.030,.052,.020)*(uAmb*1.2+uSunC*.05)*(.5+1.1*n); vec3 o=mix(leaf,dawn(Rw),smoothstep(.02,.20,Rw.y-(tx<tz?-.06:.16)-(n-.5)*.30)); return mix(vec3(.05,.03,.017)*(glow_()+lamp*.4),o,g); }
    `,
  PLACE:`uniform vec4 uRm; uniform float uRc,uRs; vec3 put(vec3 p){ return vec3(p.x*uRc+p.z*uRs,p.y,-p.x*uRs+p.z*uRc)+uRm.xyz; } vec3 turn(vec3 p){ return vec3(p.x*uRc+p.z*uRs,p.y,-p.x*uRs+p.z*uRc); }`,
  mats(){ const T=THREE,W=World,U=W.U,G=W.GL, mk=(o,u={})=>{ const m=new T.ShaderMaterial(o); m.uniforms={...U,...u}; return m; }, V=this.PLACE+`attribute vec4 col; varying vec3 vP,vN,vL,vM; varying vec2 vU; varying vec4 vC; void main(){ vP=put(position); vN=turn(normal); vL=position; vM=normal; vU=uv; vC=col; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
    this.solid=mk({side:T.DoubleSide,vertexShader:V,fragmentShader:G+this.RM+`uniform sampler2D tK; varying vec3 vP,vN,vL,vM; varying vec2 vU; varying vec4 vC; float ln(float x,float w){ float f=fwidth(x)*.75+1e-5; return smoothstep(w+f,w-f*.2,abs(fract(x-.5)-.5))*min(1.,w*2.5/f); } float hs(float n){ return fract(sin(n*12.9898)*4375.5453); }
      void main(){ if(grain(vP)<.5) discard; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN), n=normalize(vM); if(dot(N,V)<0.){ N=-N; n=-n; } float k=floor(vC.w+.5); vec3 al=vC.rgb; float sp=.05,gl=16.,gloss=0.,rough=.03,e=0., ao=1.; vec2 u=vU;
        if(k<.5){ float g=texture2D(tN,vec2(u.x*.10,u.y*2.6)).r, f=texture2D(tN,vec2(u.x*.55,u.y*17.)).g; al*=(.52+.62*g+.30*f); sp=.10; gl=22.; }
        else if(k<1.5){ /* long polished boards, each cut from a different tree */ float w=u.y/.115, i=floor(w), o=hs(i)*7., x=u.x/2.1+o, j=floor(x); float t=hs(i*3.1+j*17.7), g=texture2D(tN,vec2(u.x*.16+t*9.,u.y*3.1+t*5.)).r, f=texture2D(tN,vec2(u.x*.7+t*3.,u.y*21.)).g; al*=mix(vec3(.62,.56,.50),vec3(1.22,1.20,1.12),t*.75+.12)*(.62+.45*g+.26*f); float gap=max(ln(w,.012),ln(x,.0010)*.6); al*=1.-.55*gap; gloss=(1.-gap*.8)*(.88+.24*f); rough=.012+.018*g; N=normalize(N+vec3((g-.5)*.012,0.,(f-.5)*.010+(t-.5)*.006)); sp=.0; }
        else if(k<2.5){ float w=u.y/.125,i=floor(w),t=hs(i+3.),g=texture2D(tN,vec2(u.x*.2+t*7.,u.y*4.)).r; al*=(.6+.45*t)*(.6+.8*g)*(1.-.85*ln(w,.045)); sp=.07; }
        else if(k<3.5){ float w=u.y/.145,i=floor(w),t=hs(i*1.7),g=texture2D(tN,vec2(u.x*.13+t*7.,u.y*2.7)).r,f=texture2D(tN,vec2(u.x*.6+t,u.y*15.)).g; al*=(.74+.42*t)*(.60+.50*g+.25*f)*(1.-.75*ln(w,.030)); }
        else if(k<4.5){ float g=texture2D(tN,u*.35).r*.6+texture2D(tN,u*1.7).g*.4; al*=.90+.20*g; }
        else if(k<5.5){ /* split shingles gone silver, with moss in the wet corners */ float r=u.y/.17,i=floor(r),w=u.x/.13+hs(i)*5.,j=floor(w),t=hs(i*7.+j*3.3); float a=fract(r), g=texture2D(tN,vec2(u.x*3.+t,u.y*.4)).g; al*=(.55+.75*t)*(.7+.6*g)*mix(1.,.45,smoothstep(.22,.0,a)*smoothstep(30.,8.,d))*(1.-.6*ln(w,.05)*smoothstep(20.,6.,d)); float m=.75*smoothstep(.56,.78,texture2D(tN,u*.11).r*.6+texture2D(tN,u*.7).g*.45); al=mix(al,vec3(.075,.095,.030)*(.6+.8*g),m*.8); }
        else if(k<6.5){ /* natural rubber */ float w=texture2D(tN,u*9.).g; vec2 q=vec2(abs(fract(vL.x)-.5),0.); al*=.82+.36*w; sp=.012; gl=9.; }
        else if(k<7.5){ al*=.72+.5*texture2D(tN,u*vec2(7.,7.)+n.xy*.3).g; }
        else if(k<8.5){ sp=.9; gl=40.; gloss=.6; }
        else if(k<9.5){ float g=texture2D(tN,u*vec2(1.,1.)).r; al*=.72+.55*g; al=mix(al,al*vec3(.75,.82,.70)+.02,smoothstep(.55,.75,texture2D(tN,u*.6+.3).g)*.7); }
        else if(k<10.5){ e=uLamp; al*=.96+.04*step(.5,fract(vL.y*26.)); }
        else { al=mix(texture2D(tK,vL.xz*1.6).rgb,texture2D(tK,vL.xy*1.6).rgb,step(abs(n.y),.6))*vC.rgb; }
        vec3 q=vL, qi=q+n*.06; bool in_=room(qi); float nl=dot(N,uSun), s; vec3 c, H=normalize(V+uSun);
        if(in_){ ao=nook(q,n); if(k>.5&&k<1.5||k>5.5&&k<6.5) ao*=mix(.45,1.,smoothstep(.02,.40,length(vP.xz)+.05+uMe)); s=nl>0.?roomSun(qi)*shade(vP,.012):0.; vec3 L=uSunC*s; c=al*(indoor(q,n,ao)+L*nl*.62); c+=L*pow(max(dot(N,H),0.),gl)*sp;
          if(gloss>0.){ vec3 Rw=reflect(-V,N); Rw.y=abs(Rw.y); float fr=.045+.80*pow(1.-max(dot(N,V),0.),4.2); if(k>7.5){ fr=.7; Rw=reflect(-V,N); c+=al*seen(q,toR(normalize(vec3(Rw.x,abs(Rw.y),Rw.z))),Rw,.05)*fr; } else { c+=seen(q,toR(Rw),Rw,rough)*fr*gloss*ao; c+=uSunC*roomSun(qi)*shade(vP,.012)*pow(max(dot(Rw,uSun),0.),90.)*.35; } } }
        else { float h=max(vL.y+.3,0.); ao=n.y<-.5?.95:mix(.55,1.,smoothstep(-.3,.6,vL.y)); s=nl>0.?sunAt(vP,.012,h):0.; vec3 L=uSunC*s; c=al*(sky(N,ao)+L*nl*.62+lamps(q,n)); c+=L*pow(max(dot(N,H),0.),gl)*sp; }
        if(k>9.5&&k<10.5) c=al*(indoor(q,n,1.)*.9+uSunC*.0)+vec3(1.,.66,.34)*e*(1.3+.8*max(dot(N,V),0.)); c=mix(c,mist(-V),haze(d,max(vL.y,0.))); gl_FragColor=vec4(c,1.); }`});
    this.solidD=mk({side:T.DoubleSide,vertexShader:this.PLACE+`attribute vec4 col; varying float k; void main(){ k=col.w; gl_Position=projectionMatrix*viewMatrix*vec4(put(position),1.); }`,fragmentShader:`#include <packing>
      varying float k; void main(){ gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }`});
    this.glass=mk({side:T.DoubleSide,transparent:true,depthWrite:false,vertexShader:this.PLACE+`varying vec3 vP,vN,vL; void main(){ vP=put(position); vN=turn(normal); vL=position; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,fragmentShader:G+this.RM+`varying vec3 vP,vN,vL; void main(){ vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); bool out_=dot(N,V)>0.; if(!out_) N=-N; float fr=.04+.80*pow(1.-max(dot(N,V),0.),5.); vec3 R=reflect(-V,N); vec3 c; if(out_){ float n=texture2D(tN,vec2(atan(R.x,R.z)*2.1,R.y*1.7)).r; vec3 leaf=vec3(.030,.052,.020)*(uAmb*1.2+uSunC*.06)*(.5+1.1*n); c=mix(leaf,heaven(R),smoothstep(.10,.34,R.y-(n-.5)*.35)); fr=fr*1.3+.05; } else { vec3 q=vL-toR(-N)*.0+toR(N)*.05; vec3 r=toR(R); c=r.y<0.&&(-q.y/r.y)<14.?vec3(.17,.10,.05)*(glow_()*1.5+vec3(1.,.66,.36)*uLamp*.35):seen(q,r,R,.02); for(int i=0;i<4;i++){ vec3 l=uLp[i].xyz-q; float t=dot(l,r); c+=vec3(1.,.66,.34)*uLamp*1.8*smoothstep(.24,.20,length(l-r*t))*step(0.,t); } } float dust=.012*texture2D(tN,vL.zy*.6+vL.xy*.6).r; gl_FragColor=vec4(c,clamp(fr+dust,0.,.9)); }`});
    const SK=this.PLACE+`uniform highp sampler2D uPal; uniform float uRow; attribute vec4 pos_,nrm,wgt; attribute vec4 bon; mat4 bn(float i){ int x=int(i+.5)*3,y=int(uRow+.5); vec4 a=texelFetch(uPal,ivec2(x,y),0),b=texelFetch(uPal,ivec2(x+1,y),0),c=texelFetch(uPal,ivec2(x+2,y),0); return mat4(vec4(a.x,b.x,c.x,0.),vec4(a.y,b.y,c.y,0.),vec4(a.z,b.z,c.z,0.),vec4(a.w,b.w,c.w,1.)); } mat4 skin(){ return bn(bon.x)*wgt.x+bn(bon.y)*wgt.y+bn(bon.z)*wgt.z+bn(bon.w)*wgt.w; }`, sc=(2.4/32767).toExponential(8);
    this.body=()=>mk({side:T.DoubleSide,alphaToCoverage:true,vertexShader:SK+`varying vec3 vP,vN,vL; varying vec2 vU; varying float vK; void main(){ mat4 M=skin(); vec4 p=M*vec4(pos_.xyz*${sc},1.); vL=p.xyz; vP=put(p.xyz); vN=turn(mat3(M)*nrm.xyz); vU=uv; vK=pos_.w; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:G+this.RM+`uniform sampler2D tA,tO; varying vec3 vP,vN,vL; varying vec2 vU; varying float vK; void main(){ if(grainP(vP)<.5) discard; float a=1.; bool hair=vK>1.5&&vK<2.5; if(hair){ a=texture2D(tO,vU).g; a=clamp((a-.42)/max(fwidth(a),1e-3)+.5,0.,1.); if(a<.04) discard; } vec3 al=texture2D(tA,vU).rgb; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 n=toR(N); bool sk=vK<.5; float ao=mix(.62,1.,smoothstep(.0,.45,vL.y))*mix(.80,1.,n.y*.5+.5), nl=dot(N,uSun), s=nl>-.35?roomSun(vL+n*.02)*shade(vP,.016):0.; vec3 L=uSunC*s, H=normalize(V+uSun); vec3 c=al*(indoor(vL,n,ao)*1.08+L*max(nl,0.)*.62); if(sk) c+=al*vec3(1.,.35,.18)*L*smoothstep(-.35,.1,nl)*smoothstep(.45,.0,nl)*.10; float fz=pow(1.-max(dot(N,V),0.),4.); if(!hair&&!sk&&vK<1.5) c+=al*glow_()*fz*.5; c+=L*pow(max(dot(N,H),0.),sk?26.:hair?18.:9.)*(sk?.075:hair?.10:.02); c+=glow_()*(sk?.10:.04)*(.25+fz)*max(-n.x*.6+.4,0.); if(vK>2.5){ c+=glow_()*.5*smoothstep(.985,1.,dot(N,normalize(V+vec3(0.,.5,0.)))); } c=mix(c,mist(-V),haze(d,1.)); gl_FragColor=vec4(c,a); }`},{uPal:{value:null},uRow:{value:0},tA:{value:null},tO:{value:null}});
    this.bodyD=()=>mk({side:T.DoubleSide,vertexShader:SK+`void main(){ gl_Position=projectionMatrix*viewMatrix*vec4(put((skin()*vec4(pos_.xyz*${sc},1.)).xyz),1.); }`,fragmentShader:`#include <packing>
      void main(){ gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }`},{uPal:{value:null},uRow:{value:0}});
    /* the soft dark where hands, feet and hips rest */
    this.press=()=>mk({side:T.DoubleSide,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,vertexShader:this.PLACE+`varying vec3 vL; uniform vec4 uAt; void main(){ vL=vec3(uAt.x,.0105,uAt.y)+vec3(position.x*uAt.z,0.,position.y*uAt.w); gl_Position=projectionMatrix*viewMatrix*vec4(put(vL),1.); }`,fragmentShader:`uniform vec4 uC[12]; varying vec3 vL; void main(){ float k=1.; for(int i=0;i<12;i++){ vec3 e=uC[i].xyz-vL; float h=max(uC[i].y,.0); float r=uC[i].w*1.25; k*=1.-.72*exp(-dot(e.xz,e.xz)/(r*r*(1.+h*9.)))/(1.+h*h*70.); } gl_FragColor=vec4(0.,0.,0.,1.-k); }`},{uAt:{value:new T.Vector4()},uC:{value:Array.from({length:12},()=>new T.Vector4())}}); },
  make(){ if(this.group) return; const T=THREE,W=World; this.site(); this.mats(); const g=this.group=new T.Group(), key=Stage.key; const add=(q,m,o)=>{ const x=new T.Mesh(q,m); x.frustumCulled=false; x.userData.noAO=true; x.renderOrder=o; g.add(x); return x; }; const q=this.build(), a=this.shell=add(q,this.solid,0); a.castShadow=true; a.customDepthMaterial=this.solidD; a.onBeforeShadow=(r,ob,c,sc)=>{ if(sc!==key.shadow.camera) q.setDrawRange(0,0); }; a.onAfterShadow=()=>q.setDrawRange(0,Infinity); add(this.panes(),this.glass,5); W.group.add(g); W.U.uLp.value=this.LAMPS.map(([x,y,z],i)=>new T.Vector4(x,y,z,i<4?1:.45)); },

  /* ================= the class ================= */
  FLOW:{stand:[['mountain',1]],mountain:[['salute',3],['tree',1],['treeR',1],['chair',1]],salute:[['fold',3],['chair',1]],fold:[['plank',3],['mountain',1]],plank:[['cobra',1]],cobra:[['dog',1],['child',.4]],dog:[['runner',1.2],['runnerR',1.2],['child',.5]],runner:[['lunge',1.6],['warrior1',1]],lunge:[['warrior1',2],['back',1]],back:[['plank',1],['dog',1]],warrior1:[['warrior2',1]],warrior2:[['triangle',1]],triangle:[['mountain',1],['warrior2',.3]],tree:[['mountain',1]],chair:[['fold',1]],child:[['seat',1],['dog',1]],seat:[['reach',1],['child',1]],reach:[['seat',1]]},
  HOLD:{seat:[14,24],child:[10,16],mountain:[4,7],salute:[3,5],fold:[5,9],plank:[4,7],chair:[5,8],tree:[9,15],runner:[1.5,3],back:[1.2,2.5]},
  next(p,from){ const r=/R$/.test(from), k=from.replace(/R$/,''), L=this.FLOW[k]; let t=L.reduce((a,x)=>a+x[1],0)*Math.random(), n=L[0][0]; for(const [a,w] of L) if((t-=w)<0){ n=a; break; } if(r&&!/R$/.test(n)&&(p.id[n+'R']!==undefined||n==='back')) n+='R'; return n; },
  span(n){ const [a,b]=this.HOLD[n.replace(/R$/,'')]||[6,11]; return a+(b-a)*Math.random(); },
  async invite(){ if(this.asked||!Pack.H.yogi||Net.on) return; this.asked=1; try{ const own=this.guests.slice(), all=Pack.H.yogi.map((_,i)=>i), n=Math.max(S.quality?5:4,own.length), spots=this.mats_.map((_,i)=>i), pick=(a,k)=>{ const o=[]; while(o.length<k&&a.length) o.push(a.splice(Math.random()*a.length|0,1)[0]); return o; }; /* spread over the room: three in one row, two in the other */ const f=Math.random()<.5?0:6, who=[...own,...pick(all,n-own.length)], seats=[...pick(spots.slice(f,f+6),Math.ceil(n/2)),...pick(spots.slice(6-f,12-f),n>>1)], turn=this.turn;
      const T=THREE; this.pal=new T.DataTexture(new Float32Array(201*n*4),201,n,T.RGBAFormat,T.FloatType); this.pal.minFilter=this.pal.magFilter=T.NearestFilter; const open=['mountain','dog','warrior2','tree','seat','triangle','child','warrior1R','cobra','triangleR','treeR','warrior2R'], first=pick(open,n); 
      for(let i=0;i<n;i++){ const p=await this.person(who[i],i,this.mats_[seats[i]],first[i]); if(turn!==this.turn) return; this.group.add(p.press,p.mesh); this.people.push(p); this.pose(p,0); this.pal.needsUpdate=true; await new Promise(r=>setTimeout(r,30)); } }catch(e){ console.warn('class',e); this.asked=0; } },
  guests:[], turn:0,
  /* everyone leaves, so a new class can come in */
  dismiss(){ this.turn++; this.asked=0; for(const p of this.people){ this.group.remove(p.mesh,p.press); p.mesh.geometry.dispose(); const u=p.mesh.material.uniforms; u.tA.value.dispose(); u.tO.value.dispose(); p.mesh.material.dispose(); p.mesh.customDepthMaterial.dispose(); p.press.material.dispose(); } this.people=[]; this.pal?.dispose(); },
  async person(f,row,[mx,mz],pose,host=this){ const u=f instanceof Uint8Array?f:await Pack.raw(Pack.H.yogi[f]), b=new Uint8Array(u.length); b.set(u); const hl=new DataView(b.buffer).getUint32(0,true), h=JSON.parse(new TextDecoder().decode(b.subarray(4,4+hl))), at=(i,A)=>{ const [o,n]=h.at[i]; return new A(b.buffer,4+hl+o,n/A.BYTES_PER_ELEMENT); }, T=THREE, tex=async(i,srgb)=>{ const im=await createImageBitmap(new Blob([at(i,Uint8Array)],{type:'image/webp'}),{premultiplyAlpha:'none',colorSpaceConversion:'none'}); const t=new T.Texture(im); t.flipY=false; t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace; t.generateMipmaps=true; t.minFilter=T.LinearMipmapLinearFilter; t.anisotropy=4; t.needsUpdate=true; return t; };
    const q=new T.BufferGeometry(), at_=(n,A,s,norm)=>q.setAttribute(n,new T.BufferAttribute(A,s,norm)); at_('pos_',at(0,Int16Array),4,false); at_('nrm',at(1,Int8Array),4,true); at_('uv',at(2,Uint16Array),2,true); at_('bon',at(3,Uint8Array),4,false); at_('wgt',at(4,Uint8Array),4,true); q.setAttribute('position',q.attributes.pos_); const hi=new T.BufferAttribute(at(5,Uint16Array),1),lo=new T.BufferAttribute(at(6,Uint16Array),1); q.setIndex(hi);
    const [A,O]=await Promise.all([tex(10,1),tex(11)]), m=host.body(), d=host.bodyD(); for(const x of [m,d]){ x.uniforms.uPal.value=host.pal; x.uniforms.uRow.value=row; } m.uniforms.tA.value=A; m.uniforms.tO.value=O; const mesh=new T.Mesh(q,m); mesh.frustumCulled=false; mesh.userData.noAO=true; Stage.figs.push(mesh); mesh.castShadow=true; mesh.customDepthMaterial=d; const key=Stage.key; mesh.onBeforeShadow=(r,ob,c,sc)=>{ q.setIndex(lo); if(sc!==key.shadow.camera) q.setDrawRange(0,0); }; mesh.onAfterShadow=()=>{ q.setIndex(p.far?lo:hi); q.setDrawRange(0,Infinity); };
    const press=new T.Mesh(this._pq??=new T.PlaneGeometry(1,1),host.press()); press.frustumCulled=false; press.userData.noAO=true; press.renderOrder=1; press.material.uniforms.uAt.value.set(mx,mz,2.8,1.9); const Q=at(7,Int16Array),R=at(8,Float32Array),J=at(9,Float32Array), id={}; h.poses.forEach((n,i)=>id[n]=i);
    const p={mesh,press,row,mx,mz,Q,R,J,id,name:h.n,a:id[pose],b:id[pose],pose,t:1,wait:2+Math.random()*9,time:3,br:Math.random()*6,cur:new Float32Array(268),G:new Float32Array(268),P:new Float32Array(201),yaw:Math.PI*1.5+(Math.random()-.5)*.05,ka:new Float32Array(36),kb:new Float32Array(36),k:new Float32Array(36)}; let low=1e9; { const v=q.attributes.pos_.array; for(let i=1;i<v.length;i+=4) low=Math.min(low,v[i]); low*=2.4/32767; } p.low=low; p.h=h.h; this.rig(p,low); this.keys(p,p.a,p.ka); p.kb.set(p.ka); return p; },
  rig(p,low){ const J=p.J; p.par=Pack.H.bones.map(x=>x[1]); p.grp=Pack.H.bones.map(x=>/leg|foot|pelvis/.test(x[0])?(/L$/.test(x[0])?1:2):/arm|wrist|finger|shoulder|clav/.test(x[0])?(/L$/.test(x[0])?3:4):/neck|head|jaw/.test(x[0])?5:0); const ix=n=>Pack.H.bones.findIndex(x=>x[0]===n);
    // twelve points that can touch the mat: ball, heel and knee of each leg, palm and elbow of each arm, hips and brow
    p.tips=[]; for(const s of ['L','R']){ const f=ix('foot.'+s),fy=J[f*3+1]-low; p.tips.push([f,0,-fy+.01,.13,.09],[f,0,-fy+.01,-.03,.08],[ix('lowerleg01.'+s),0,-.03,.02,.09],[ix('finger3-1.'+s),0,0,0,.09],[ix('lowerarm01.'+s),0,0,0,.08]); } p.tips.push([0,0,-.05,-.05,.17],[ix('head'),0,.06,.09,.11]);  },
  /* bones: turn everything down the chain, then the twelve points */
  chain(p,rx,ry,rz){ const {cur:c,G,P,J,par}=p; for(let i=0;i<67;i++){ const o=i*4,q=par[i]; if(q<0){ G[o]=c[o];G[o+1]=c[o+1];G[o+2]=c[o+2];G[o+3]=c[o+3]; P[0]=rx;P[1]=ry;P[2]=rz; continue; } const a=q*4,ax=G[a],ay=G[a+1],az=G[a+2],aw=G[a+3],bx=c[o],by=c[o+1],bz=c[o+2],bw=c[o+3]; G[o]=aw*bx+ax*bw+ay*bz-az*by; G[o+1]=aw*by-ax*bz+ay*bw+az*bx; G[o+2]=aw*bz+ax*by-ay*bx+az*bw; G[o+3]=aw*bw-ax*bx-ay*by-az*bz; const x=J[i*3]-J[q*3],y=J[i*3+1]-J[q*3+1],z=J[i*3+2]-J[q*3+2], tx=2*(ay*z-az*y),ty=2*(az*x-ax*z),tz=2*(ax*y-ay*x); P[i*3]=P[q*3]+x+aw*tx+ay*tz-az*ty; P[i*3+1]=P[q*3+1]+y+aw*ty+az*tx-ax*tz; P[i*3+2]=P[q*3+2]+z+aw*tz+ax*ty-ay*tx; } },
  touch(p,k){ const {G,P}=p; p.tips.forEach(([b,x,y,z],i)=>{ const a=b*4,ax=G[a],ay=G[a+1],az=G[a+2],aw=G[a+3],tx=2*(ay*z-az*y),ty=2*(az*x-ax*z),tz=2*(ax*y-ay*x); k[i*3]=P[b*3]+x+aw*tx+ay*tz-az*ty; k[i*3+1]=P[b*3+1]+y+aw*ty+az*tx-ax*tz; k[i*3+2]=P[b*3+2]+z+aw*tz+ax*ty-ay*tx; }); },
  keys(p,n,k){ for(let i=0;i<268;i++) p.cur[i]=p.Q[n*268+i]/32767; this.chain(p,p.R[n*3],p.R[n*3+1],p.R[n*3+2]); this.touch(p,k); },
  pose(p,dt){ const ss=World.ss; p.br+=dt*(.95+.1*Math.sin(p.row)); if(p.t>=1){ if((p.wait-=dt)<0&&!(p.me&&(p.me.hold||Net.lead!=null))){ const n=this.next(p,p.pose); p.a=p.b; p.ka.set(p.kb); p.b=p.id[n.replace('back','runner')]; p.pose=n; p.t=0; const jump=Math.hypot(p.R[p.b*3]-p.R[p.a*3],p.R[p.b*3+1]-p.R[p.a*3+1],p.R[p.b*3+2]-p.R[p.a*3+2]); p.time=2.3+jump*2.6+Math.random()*.7; this.keys(p,p.b,p.kb); p.wait=this.span(n); if(p.me) Net.flow(); } } else p.t=Math.min(1,p.t+dt/p.time);
    const t=p.t,{Q,R,cur:c}=p, A=p.a*268,B=p.b*268, mv=p.a!==p.b, led=Math.floor(p.row)%2, E=[ss(0,1,t),ss(led?0:.16,led?.84:1,t),ss(led?.16:0,led?1:.84,t),ss(.04,.96,t),ss(.04,.96,t),ss(.10,1,t)]; for(let i=0;i<67;i++){ const o=i*4, e=mv?E[p.grp[i]]:1; let ax=Q[A+o],ay=Q[A+o+1],az=Q[A+o+2],aw=Q[A+o+3],bx=Q[B+o],by=Q[B+o+1],bz=Q[B+o+2],bw=Q[B+o+3]; let d=(ax*bx+ay*by+az*bz+aw*bw)/1.0737e9, s=1; if(d<0){ d=-d; s=-1; } let u=1-e,v=e; if(d<.9995){ const th=Math.acos(Math.min(1,d)),q=1/Math.sin(th); u=Math.sin((1-e)*th)*q; v=Math.sin(e*th)*q; } v*=s; const x=ax*u+bx*v,y=ay*u+by*v,z=az*u+bz*v,w=aw*u+bw*v,l=1/Math.hypot(x,y,z,w); c[o]=x*l;c[o+1]=y*l;c[o+2]=z*l;c[o+3]=w*l; }
    // breath: the chest lifts and the shoulders follow, and nobody balances perfectly still
    const br=Math.sin(p.br*1.05), nudge=(i,x,y,z)=>{ const o=i*4,ax=c[o],ay=c[o+1],az=c[o+2],aw=c[o+3]; c[o]=ax+aw*x+ay*z-az*y; c[o+1]=ay+aw*y+az*x-ax*z; c[o+2]=az+aw*z+ax*y-ay*x; c[o+3]=aw-ax*x-ay*y-az*z; }; nudge(3,-.007*br,0,0); nudge(4,-.009*br,0,0); nudge(5,-.006*br,.002*Math.sin(p.br*.31),0); nudge(62,.010*br,0,0); if(/mountain|salute|tree|seat|warrior|chair|lunge/.test(p.pose)){ nudge(6,0,0,.008*br); nudge(7,0,0,-.008*br); const sw=/tree/.test(p.pose)?.007:.002; nudge(1,sw*Math.sin(p.br*.83),0,sw*Math.sin(p.br*.57+1)); nudge(65,0,.02*Math.sin(p.br*.19+p.row),0); }
    let e=mv?E[0]:1, rx=lerp(R[p.a*3],R[p.b*3],e), ry=lerp(R[p.a*3+1],R[p.b*3+1],e), rz=lerp(R[p.a*3+2],R[p.b*3+2],e); this.chain(p,rx,ry,rz);
    // while moving: whatever is planted stays planted, and nothing sinks through the floor
    if(mv&&t<1){ this.touch(p,p.k); const {ka,kb,k}=p; let m0=9,m1=9,m=9,sx=0,sz=0,sw=1e-4; for(let i=0;i<12;i++){ m0=Math.min(m0,ka[i*3+1]); m1=Math.min(m1,kb[i*3+1]); m=Math.min(m,k[i*3+1]); const g=Math.hypot(ka[i*3]-kb[i*3],ka[i*3+2]-kb[i*3+2]), w=ss(.16,.05,g)*ss(.09,.05,Math.max(ka[i*3+1],kb[i*3+1])); sx+=w*(lerp(ka[i*3],kb[i*3],e)-k[i*3]); sz+=w*(lerp(ka[i*3+2],kb[i*3+2],e)-k[i*3+2]); sw+=w; } const f=sw>.3?1/sw:0; this.chain(p,rx+sx*f,ry+lerp(m0,m1,e)-m,rz+sz*f); } this.touch(p,p.k);
    // into the room: turned to face the valley, on this person's own mat
    const cy=Math.cos(p.yaw), sy=Math.sin(p.yaw), {G,P,J}=p, D=this.pal?.image.data; if(!p.me) for(let i=0;i<67;i++){ const o=i*4,x=G[o],y=G[o+1],z=G[o+2],w=G[o+3], r=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)], j=i*3, T=[0,1,2].map(a=>P[j+a]-(r[a*3]*J[j]+r[a*3+1]*J[j+1]+r[a*3+2]*J[j+2])), b=(p.row*201+j)*4; for(let a=0;a<3;a++){ const X=a<2?r[a]:r[2]; D[b+a]=r[a]*cy+r[6+a]*sy; D[b+4+a]=r[3+a]; D[b+8+a]=-r[a]*sy+r[6+a]*cy; } D[b+3]=T[0]*cy+T[2]*sy+p.mx; D[b+7]=T[1]+.009; D[b+11]=-T[0]*sy+T[2]*cy+p.mz; }
    const C=p.press.material.uniforms.uC.value; for(let i=0;i<12;i++) C[i].set(p.k[i*3]*cy+p.k[i*3+2]*sy+p.mx,Math.max(0,p.k[i*3+1]-.02),-p.k[i*3]*sy+p.k[i*3+2]*cy+p.mz,p.tips[i][4]); },
  /* ---- every frame */
  step(dt){ if(!this.group) return; const W=World,U=W.U,c=this.c,p=W.pos, dx=c.x-p.x,dz=c.z-p.z,d=Math.hypot(dx,dz), on=d<(Fly.on?W.hi?420:150:92); this.group.visible=on; U.uRm.value.set(dx,c.y-W.gy,dz,on?1:0); U.uRc.value=c.a; U.uRs.value=c.b; const N=W.ss(.55,.18,W.amb??1); U.uLamp.value=lerp(.05,2.0,N)*(.985+.015*Math.sin(W.t*2.1)); this.way.forEach((q,i)=>U.uWay.value[i].set(q[0]-p.x,q[1]-p.z)); const i=this.inside(p.x,p.z)&&W.gy<c.y+3?1:0; this.inn+=(i-this.inn)*(dt?1-Math.exp(-dt*4):1); if(!on) return; if(d<75) this.invite();
    const see=d<48, far=d>17||W.keep_<.75; for(const q of this.people){ q.mesh.visible=q.press.visible=see; q.far=far; if(see) this.pose(q,Math.min(dt,.1)); if(see&&!i&&W.seen&&W._ve){ const [wx,wz]=this.out(q.mx,q.mz); q.mesh.visible=q.press.visible=!W.hid(wx,c.y+1,wz,1.3,c.y+2.2,Math.hypot(wx-W._ve[0],wz-W._ve[2])); } } if(see&&this.people.length) this.pal.needsUpdate=true; this.cols=this.FURN.concat(this.people.flatMap(q=>[[q.mx-.45,q.mz,.34],[q.mx+.35,q.mz,.30]])); this.mine(dt); this.chime(dt); },
  /* ================= joining in ================= */
  me:null, bt:0,
  /* the nearest mat nobody is using */
  spare(){ if(Fly.on||!this.inside(World.pos.x,World.pos.z)) return null; const [X,Z]=this.loc(World.pos.x,World.pos.z); let best=null,bd=1.35; for(const m of this.mats_){ if(this.people.some(p=>p.mx===m[0]&&p.mz===m[1])||Net.on&&Net.near(...this.out(m[0],m[1]),1.0,8)) continue; const d=Math.hypot(Math.max(0,Math.abs(X-m[0])-.6),Z-m[1]); if(d<bd){ bd=d; best=m; } } return best; },
  /* shoes and bags come off for the class, and a gown gives way to something you can move in. Only what is shown changes, never the saved character */
  suit(){ const bed=Camp.suited; if((!this.me||this.me.over)&&!bed) return S; const o={...S,shoes:null,pack:null,...(bed?{hat:null,mask:null,glasses:null,wings:null}:{})}, gown=/dress|gown|skirt|kimono|robe/i; if(gown.test(S.outfit||'')||gown.test(S.bottom||'')){ if(S.gender<.62) o.outfit='Activewear'; else { o.outfit=null; o.top='T-shirt'; o.bottom='Joggers'; } } return o; },
  dressed(){ return S.shoes||S.pack||/dress|gown|skirt|kimono|robe/i.test((S.outfit||'')+' '+(S.bottom||'')); },
  toggle(){ this.me?this.rise():this.join(); },
  join(){ const m=this.spare(); if(!m||this.me||World.cine||World.busy) return; if(!this.press_){ this.press_=new THREE.Mesh(this._pq??=new THREE.PlaneGeometry(1,1),this.press()); this.press_.frustumCulled=false; this.press_.userData.noAO=true; this.press_.renderOrder=1; this.press_.visible=false; this.group.add(this.press_); } this.me={mat:m,go:1,t:0,w:0}; if(this.dressed()) UI.changed(['shoes'],false); },
  /* standing up again, by the button */
  rise(){ const m=this.me; if(!m||m.over) return; if(!m.p){ this.off(); return; } if(m.end) return; Net.unsync(); const p=m.p; for(let i=0;i<268;i++) p.Q[m.now*268+i]=p.cur[i]*32767; for(let i=0;i<3;i++) p.R[m.now*3+i]=p.P[i]; p.a=m.now; p.b=m.stand; p.pose='stand'; p.t=0; this.keys(p,p.a,p.ka); this.keys(p,p.b,p.kb); p.time=1.1+Math.abs(p.R[m.stand*3+1]-p.P[1])*1.9; m.hold=1; m.end=1; },
  off(){ const m=this.me; if(!m) return; this.me=null; Net.unsync(); World.U.uMe.value=0; Idle.U.uHang.value.w=0; if(this.press_) this.press_.visible=false; if(this.dressed()) UI.changed(['shoes'],false); },
  /* where to walk: the front of the mat, facing the valley. Given as a push on the stick, seen from the camera */
  lead(){ const m=this.me; if(!m||m.go!==1) return null; const [x,z]=this.out(m.mat[0]-.45,m.mat[1]),dx=x-World.pos.x,dz=z-World.pos.z,d=Math.hypot(dx,dz)||1; if(d<.10||m.t>4) return null; const c=Math.cos(Cam.th),s=Math.sin(Cam.th),a=dx/d,b=dz/d; return {x:a*c-b*s,y:a*s+b*c,mag:clamp(d*.6,.2,.45)}; },
  user(){ return [Move.stick,Move.pad,Move.keys].some(q=>q.mag>.25); },
  mine(dt){ const m=this.me, W=World, want=m?(m.end||m.over?0:2):!W.cine&&!W.busy&&this.spare()?1:0; if(want!==this.bt){ this.bt=want; const b=$('#aAct'); b.hidden=!want; if(want) b.textContent=want===2?'Step off the mat':'Join the class'; }
    if(!m) return; m.t+=dt; const p=m.p;
    if(m.go){ if(this.user()&&m.t>.3){ this.off(); return; } const [x,z]=this.out(m.mat[0]-.45,m.mat[1]), d=Math.hypot(x-W.pos.x,z-W.pos.z); if(m.go===1&&(d<.10||m.t>4)){ m.go=2; m.t=0; } if(m.go===2){ const e=1-Math.exp(-dt*5); W.pos.x+=(x-W.pos.x)*e; W.pos.z+=(z-W.pos.z)*e; Move.to=this.c.rot+Math.PI*1.5; const a=Move.to-Move.face; if(m.t>.35&&Math.abs(Math.atan2(Math.sin(a),Math.cos(a)))<.05&&Move.m<.03&&d<.02&&!UI.busy&&!Object.keys(UI.flags).length&&!Glide.on) this.begin(); } return; }
    if(m.over){ m.w=Math.max(0,m.w-dt/.3); } else m.w=Math.min(1,m.w+dt/.35); this.pose(p,Math.min(dt,.1)); this.press_.material.uniforms.uAt.value.set(p.mx,p.mz,2.8,1.9); World.U.uMe.value=m.w; this.press_.visible=true; if(m.end&&p.t>=1&&!m.over) m.over=1; if(m.over&&m.w<=0) this.off(); },
  begin(){ const m=this.me,B=Yoga.body(),H=Human,n=Object.keys(B.id).length,k=Char.k; m.go=0; m.stand=n; m.now=n+1; const q=H.BM.map(M=>new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(M[0],M[1],M[2],0,M[4],M[5],M[6],0,M[8],M[9],M[10],0,0,0,0,1))), Q=new Float32Array((n+2)*268), R=new Float32Array((n+2)*3), J=H.J[0],M=H.BM[0]; Q.set(B.Q.map(x=>x*32767)); R.set(B.R); let i=n*268; for(const a of Yoga.loc(q)) for(const c of ['x','y','z','w']) Q[i++]=a[c]*32767;
    R[n*3]=(M[0]*J[0]+M[1]*J[1]+M[2]*J[2]+M[3])*k; R[n*3+1]=(M[4]*J[0]+M[5]*J[1]+M[6]*J[2]+M[7])*k+Stage.char.position.y; R[n*3+2]=(M[8]*J[0]+M[9]*J[1]+M[10]*J[2]+M[11])*k+.45;
    const p=m.p={me:m,row:0,mx:m.mat[0],mz:m.mat[1],press:this.press_,Q,R,J:B.J,id:{...B.id,stand:n},a:n,b:n,pose:'stand',t:1,wait:.25,time:2,br:Idle.t,cur:new Float32Array(268),G:new Float32Array(268),P:new Float32Array(201),yaw:Math.PI*1.5,ka:new Float32Array(36),kb:new Float32Array(36),k:new Float32Array(36)}; this.rig(p,B.low); this.keys(p,n,p.ka); p.kb.set(p.ka);
    m.inv=H.BM.map(M=>new THREE.Matrix4().set(M[0],M[1],M[2],M[3],M[4],M[5],M[6],M[7],M[8],M[9],M[10],M[11],0,0,0,1).invert()); m.y=Stage.char.position.y; },
  /* hand the pose to the skeleton that draws the character */
  wear(out){ const m=this.me; if(!m||!m.p||m.w<=0) return; const p=m.p,H=Human,k=Char.k,ix=Glide.map(),w=m.w*m.w*(3-2*m.w),A=this._A??=new THREE.Matrix4(),q=this._Q??=new THREE.Quaternion(),L=Idle.look; for(let i=0;i<Idle.N;i++){ const b=ix[i],o=b*4,j=H.J[b]; q.set(p.G[o],p.G[o+1],p.G[o+2],p.G[o+3]); A.makeRotationFromQuaternion(q); const e=A.elements,x=p.P[b*3]/k,y=(p.P[b*3+1]+.009-m.y)/k,z=(p.P[b*3+2]-.45)/k; e[12]=x-(e[0]*j[0]+e[4]*j[1]+e[8]*j[2]); e[13]=y-(e[1]*j[0]+e[5]*j[1]+e[9]*j[2]); e[14]=z-(e[2]*j[0]+e[6]*j[1]+e[10]*j[2]); A.multiply(m.inv[b]); const M=out[i].elements,a=A.elements; for(let c=0;c<16;c++) M[c]+=(a[c]-M[c])*w; } },
  /* what hangs, hangs down: the bandana from the hip, and long hair once the back is upside down */
  hang(dt){ const m=this.me,U=Idle.U,H_=U.uHang.value; if(!m||!m.p||m.w<.5){ H_.w=0; if(m) m.sw=null; return; } const V=THREE.Vector3,M=Idle.M,P=M[31],e=P.elements,fl=-Stage.char.position.y/Char.k+.09, s=m.sw??={d:new V(),v:new V(),h:0}, h=Char.slots.sash; H_.w=1;
    if(h){ const k=new V(h.V[h.tail*3],h.V[h.tail*3+1],h.V[h.tail*3+2]).applyMatrix4(P), L=2.35, dn=Math.min(L,Math.max(.1,k.y-fl)), out=new V(-e[0],0,-e[2]), own=new V(-e[4],-e[5],-e[6]).multiplyScalar(L); if(out.length()<.2) out.set(0,0,-1); out.normalize(); const T=M[33].elements, flex=clamp(1-(T[4]*e[4]+T[5]*e[5]+T[6]*e[6]),0,1); const to=new V(0,-dn,0).addScaledVector(out,Math.sqrt(Math.max(0,L*L-dn*dn))).sub(own), n=Math.max(1,Math.ceil(dt*120)),q=dt/n; if(!s.on){ s.d.copy(to); s.on=1; } for(let i=0;i<n;i++){ s.v.addScaledVector(to.clone().sub(s.d),46*q).multiplyScalar(Math.exp(-5.5*q)); s.d.addScaledVector(s.v,q); } H_.x=s.d.x; H_.y=s.d.y; H_.z=s.d.z; U.uHango.value.copy(out).multiplyScalar(.75*flex); }
    const g=Char.slots.hair; if(!g||(g.e.len||0)<2.6) return; const a=World.ss(.15,-.35,M[0].elements[5]); s.h+=(a-s.h)*(1-Math.exp(-dt*5)); if(s.h<.01) return; const R=Move.hair.map(q=>q.r), N=R[0], L=R[0].distanceTo(R[2]), hd=M[2].elements, bk=new V(-hd[8],0,-hd[10]); if(bk.length()>.1) bk.normalize(); const dn=Math.min(L,Math.max(.1,N.y-fl)), rem=Math.sqrt(Math.max(0,L*L-dn*dn)); [.5,1].forEach((f,i)=>{ const t=N.clone().addScaledVector(bk,.55*Math.sin(f*2)+rem*f*f); t.y-=dn*Math.min(1,f*1.25); U.uHr.value[i+2].addScaledVector(t.sub(R[i+1]),s.h); }); },
  /* the camera follows the hips down to the floor and back up */
  aim(t){ const m=this.me; if(!m||!m.p) return; const p=m.p,c=Math.cos(Move.face),s=Math.sin(Move.face),e=m.w; const x=p.P[0],z=p.P[2]-.45; t.x=(x*c+z*s)*e; t.z=(z*c-x*s)*e; t.y=lerp(t.y,clamp(p.P[1]+.28,.5,1.25),e); },
  FURN:[[4.2,3.0,.2],[4.2,3.6,.2],[4.2,4.2,.2],[4.2,4.8,.2],[4.2,5.3,.2],[4.2,-3.0,.2],[4.2,-3.6,.2],[4.2,-4.3,.2],[4.2,-5.1,.2],[3.78,5.78,.24],[3.78,-5.78,.24],[-3.85,5.85,.24],[-3.85,-5.85,.24],[5.55,1.62,.22],[5.55,-1.62,.22]],
  /* the light on the walker while indoors: less sky, and the lamps after dark */
  glow(){ const k=this.inn; if(k<.01) return; const s=Stage,U=World.U,L=U.uLamp.value; s.scene.environmentIntensity*=lerp(1,.95,k); s.fill.intensity+=k*L*.35; s.rim.intensity=lerp(s.rim.intensity,s.rim.intensity*.6+L*9,k); s.rim.color.setRGB(lerp(.62,1,k*Math.min(1,L)),lerp(.86,.72,k*Math.min(1,L)),lerp(.72,.45,k*Math.min(1,L))); },
  /* now and then the bowl is struck: a few pure tones that take their time to fade */
  bell:6, chime(dt){ const s=World.snd; if(this.inn<.5||!s||World.quiet||s.x.state!=='running') return; if((this.bell-=dt)>0) return; this.bell=26+Math.random()*22; const x=s.x,t=x.currentTime+.05; for(const [f,v,l] of [[196,.055,11],[196.9,.045,11],[542,.022,7],[1040,.009,4]]){ const o=x.createOscillator(),g=x.createGain(); o.frequency.value=f; g.gain.setValueAtTime(1e-5,t); g.gain.exponentialRampToValueAtTime(v,t+.03); g.gain.exponentialRampToValueAtTime(1e-5,t+l); o.connect(g); g.connect(s.m); o.start(t); o.stop(t+l+.1); } }
};
/* ============================================================
   FLIGHT: off the ground, over the canopy, through the clouds and too high for anyone's good.
   Real cloud banks lie across the valley; above them the air is thin. Stay up there and the lights go out:
   an upside-down tumble with flailing arms, until the thicker air brings the walker round, always in time.
   ============================================================ */
const Fly={
  on:false, state:'', w:0, v:{x:0,y:0,z:0}, alt:0, up:0, dn:0, s:0, f:0, fast:0, out:0, thin:0, wind:0, t:0, mo:0, high:false, haze:0, B:0, full:0, boom:0, pull:0,
  WARN:560, TOP:690, BASE:330,
  /* poses from the library, as joint turns */
  KEYS:{hover:'elvs_superher_flight_idle1',glide:'culturalibre_floating',fast:'fly02',fall:'callharvey3d_fallinginvertedimpact'},
  /* ---- height above whatever is below: ground, water or the studio's roof */
  under(x,z,y){ const W=World; let g=W.ground(x,z); const w=W.water_(x,z); if(w>g+.5) g=w+.55; const L=Lodge, t=L.top(x,z); if(t>-1e4){ g=Math.max(g,t); } const r=this.roof(x,z); if(r>-1e4&&y>r-1.2) g=Math.max(g,r); return g; },
  roof(x,z){ const L=Lodge; if(!L.near(x,z,12)) return -1e5; const [X,Z]=L.loc(x,z),a=Math.abs(X),b=Math.abs(Z); if(a>5.5||b>7.5) return -1e5; const t=Math.min(1-a/5.5,b<=2.5?1:1-(b-2.5)/5); return L.c.y+3.62+2.4*t; },
  rel(){ return World.gy-World.rl(World.pos.z); },
  /* ---- taking off and coming down */
  async toggle(){ if(this.on){ if(this.state==='fly') this.land(); return; } const W=World; if(!W.on||W.cine||W.busy||this.wait) return; this.wait=1; try{ await Poses.ready(); }catch(e){ UI.toast('Could not get off the ground. Check your connection.'); this.wait=0; return; } this.wait=0; if(Lodge.me) Lodge.off(); Camp.stand(); if(Glide.on) Glide.stop();
    const H=Human,Q=THREE.Quaternion,V=THREE.Vector3; if(!this.p){ this.p={cur:new Float32Array(268),G:new Float32Array(268),P:new Float32Array(201),par:H.bones.map(b=>b[1])}; } this.p.J=Float32Array.from(H.J.flat(),x=>x*Char.k); if(!this.K){ this.K={}; for(const n in this.KEYS){ const p=Poses.by[this.KEYS[n]], a=new Float32Array(268); H.bones.forEach((b,i)=>{ const r=Poses.bone(p,i), q=r?new Q().setFromAxisAngle(new V(...r[0]),r[1]):new Q(); a.set([q.x,q.y,q.z,q.w],i*4); }); this.K[n]=a; } }
    this.inv=H.BM.map(M=>new THREE.Matrix4().set(M[0],M[1],M[2],M[3],M[4],M[5],M[6],M[7],M[8],M[9],M[10],M[11],0,0,0,1).invert()); this.on=true; this.state='up'; this.t=0; Object.assign(this.v,{x:0,y:0,z:0}); this.s=this.f=this.fast=this.out=0; this.pitch=this.bank=0; Cam.t.d=Math.max(Cam.t.d,5); document.body.classList.add('fly'); this.label(); if(!this.told){ this.told=1; UI.toast('Push the stick to fly. A light push drifts, all the way is full speed. Tilt the view or hold the arrows to climb and dive'); } },
  label(){ const b=$('#aFly'), on=this.on; b.setAttribute('aria-label',on?'Land':'Fly'); b.innerHTML=on?svg('M12 4v13M6 12l6 6 6-6M5 21h14',24):svg('M2 13c3-6 7-7 10-3 3-4 7-3 10 3-3-2-5-2-7 0-1 1-2 3-3 3s-2-2-3-3c-2-2-4-2-7 0Z',28); },
  /* somewhere to put the feet down: not deep water, not a roof */
  firm(){ const p=World.pos,W=World,r=this.roof(p.x,p.z); return W.water_(p.x,p.z)-W.ground(p.x,p.z)<=.9&&!(r>-1e4&&W.gy>r-1.2); },
  land(){ const p=World.pos, W=World; if(!this.firm()&&this.roof(p.x,p.z)>-1e4){ UI.toast('Not on the roof. Fly down in front of the door to land'); return; } if(W.water_(p.x,p.z)-W.ground(p.x,p.z)>1){ UI.toast('That is deep water. Find dry ground to land'); return; } this.state='land'; },
  /* back on foot at once, for menus and leaving */
  drop(){ if(!this.on&&!this.w) return; this.on=false; this.state=''; this.w=0; this.s=this.f=this.out=this.thin=this.wind=0; this.high=false; this.calm(); this.veil(); Idle.U.uHang.value.w=0; document.body.classList.remove('fly'); Stage.outU.sat.value=1; const W=World; if(W.on){ W.gy=W.floor(W.pos.x,W.pos.z); W.modes(); } Cam.t.ph=clamp(Cam.t.ph,-.32,1.1); Stage.cam.fov=W.FOV(); Stage.cam.updateProjectionMatrix(); this.label(); },
  /* the push of the stick, seen from the camera */
  push(){ const q=[Move.stick,Move.pad,Move.keys].find(p=>p.mag>.1); if(!q) return null; const c=Math.cos(Cam.th),s=Math.sin(Cam.th),m=q.mag; return {a:Math.atan2(q.x*c+q.y*s,-q.x*s+q.y*c),m,f:-q.y,x:q.x}; },
  /* ---- every frame */
  step(dt){ const W=World,p=W.pos,v=this.v,ss=W.ss; this.t+=dt; let g=this.under(p.x,p.z,W.gy); this.alt=W.gy-g; const rel=this.rel(), top=Math.max(this.TOP,g-W.rl(p.z)+330), q=this.state==='fly'||this.state==='up'?this.push()||(Net.fw!==null?Net.wing(dt):Mates.hug?.net?{a:Mates.hug.th??Move.face,m:.2,f:0,x:0,F:[0,0,0]}:null):null;
    let tx=0,ty=0,tz=0,resp=2.1; /* like walking and running, the push sets the speed: a touch drifts, all the way is flat out. The top speed grows with height, and once there it is not lost in a dive, only by easing off */ const top_=lerp(8,46,ss(6,240,this.alt))+lerp(12,112,ss(8,190,this.alt)); this.peak=q?Math.max(this.peak||0,top_):0; const V_=q?lerp(1.2,this.peak,Math.pow(clamp((q.m-.1)/.86,0,1),1.8)):0; this.keep=V_>(this.keep||0)?Math.min(V_,Math.max(this.keep||0,Math.min(V_,(this.sp||0)*.8))+(12+(this.keep||0)*.45)*dt):V_; if(q?.F) this.keep=Math.hypot(...q.F); const vm=lerp(8,46,ss(6,240,this.alt)); this.B=clamp(this.keep/158,0,1);
    if(this.state==='up'){ ty=3.2; if(this.t>1.1||this.alt>2.6) this.state='fly'; }
    if(this.state==='fly'||this.state==='up'){ if(q?.F){ /* flying after somebody */ [tx,ty,tz]=q.F; resp=3.2; const G=this.under(p.x+v.x*.7,p.z+v.z*.7,W.gy)+2.2; if(W.gy<G) ty=Math.max(ty,Math.min(40,(G-W.gy)/.6)); if(Math.hypot(tx,tz)>1) Move.to=q.a; } else if(q){ const V=this.state==='fly'?this.keep:Math.min(this.keep,vm), look=Cam.ph-.15, d=Math.abs(look)<.10?0:look-Math.sign(look)*.10, cl=clamp(-d*1.25*Math.max(0,q.f),-1.25,1.25); ty+=Math.sin(cl)*V*lerp(.85,1,ss(20,50,V)); if(V>22){ const a=.7, G=this.under(p.x+v.x*a,p.z+v.z*a,W.gy)+3.5; if(W.gy<G) ty=Math.max(ty,Math.min(V*.8,(G-W.gy)/a)); } if(ty<-.3&&this.alt<9) ty*=lerp(.25,1,ss(.3,9,this.alt)); const h=Math.max(V*Math.cos(cl),Math.sqrt(Math.max(0,V*V-ty*ty))); tx=Math.sin(q.a)*h; tz=Math.cos(q.a)*h; Move.to=q.a; } ty+=(this.up-this.dn)*lerp(4.5,26,ss(6,240,this.alt)); if(!q&&!this.up&&!this.dn&&this.state==='fly') ty+=Math.sin(this.t*1.3)*.14; if(!q&&ty<-.3&&this.alt<9) ty*=lerp(.25,1,ss(.3,9,this.alt)); if(this.state==='fly'&&this.alt<.12&&(this.sp||0)<16&&(this.dn||ty<-.2)&&this.t>1.6&&this.firm()) { this.touch(); return; }
      // thinner and thinner air
      this.thin+=(ss(this.WARN,top,rel)-this.thin)*(1-Math.exp(-dt*2)); if(rel>this.WARN&&!this.warned){ this.warned=1; UI.toast('The air is getting thin'); } if(rel<this.WARN-60) this.warned=0; if(rel>top){ this.state='out'; this.from=W.gy; this.deep=150+Math.random()*90; this.t=0; this.roll=Math.random()<.5?-1:1; { const h=Math.hypot(v.x,v.z); if(h>45){ v.x*=45/h; v.z*=45/h; } v.y=Math.min(v.y,24); } this.falls=(this.falls||0)+1; } }
    else if(this.state==='out'){ resp=.35; v.y=Math.max(-60,v.y-17*dt); ty=v.y; const n=this.under(p.x+v.x*1.2,p.z+v.z*1.2,W.gy); g=Math.max(g,n); const left=W.gy-g; if((this.from-W.gy>this.deep&&this.t>2.6)||left<135){ this.state='wake'; this.t=0; } }
    else if(this.state==='wake'){ resp=3.2; ty=0; this.thin*=Math.exp(-dt*1.4); if(this.t>1.5){ this.state='fly'; this.t=2; UI.toast('You passed out up there. Easy now, stay below the thin air'); } }
    else if(this.state==='land'){ ty=-Math.min(38,1.1+this.alt*.75); resp=3; this.thin*=Math.exp(-dt); if(this.alt<.10){ if(this.firm()){ this.touch(); return; } this.state='fly'; } if(this.push()&&this.t>.5&&this.alt>1.5) this.state='fly'; }
    const e=1-Math.exp(-dt*resp), h0=Math.hypot(v.x,v.z), h1=Math.hypot(tx,tz); if(q&&h0>12&&h1>4){ /* a fast turn is a curve, it does not brake */ const a0=Math.atan2(v.x,v.z), da=Math.atan2(tx,tz)-a0, d=Math.atan2(Math.sin(da),Math.cos(da)), a=a0+clamp(d*e,-dt*2.4,dt*2.4), h=h0+(h1-h0)*e; v.x=Math.sin(a)*h; v.z=Math.cos(a)*h; } else { v.x+=(tx-v.x)*e; v.z+=(tz-v.z)*e; } if(this.state!=='out') v.y+=(ty-v.y)*e;
    let nx=p.x+v.x*dt, nz=p.z+v.z*dt, ny=W.gy+v.y*dt; const x0=p.x,z0=p.z; p.x=nx; p.z=nz;
    // trunks below the canopy, and the studio's walls, floor, ceiling and roof
    if(this.alt<15){ const C=W.CELL,i=Math.floor(nx/C),j=Math.floor(nz/C); for(let b=-1;b<=1;b++) for(let a=-1;a<=1;a++) for(const [x,z,r,tree] of W.cell(i+a,j+b).col) if(tree||this.alt<1.2){ const ex=p.x-x,ez=p.z-z,d=Math.hypot(ex,ez),R=r+.45; if(d<R&&d>1e-4){ p.x=x+ex/d*R; p.z=z+ez/d*R; } } }
    const L=Lodge, In=L.inside(p.x,p.z), rf=this.roof(p.x,p.z); if(L.near(p.x,p.z,12)&&W.gy<L.c.y+3.0&&W.gy>L.c.y-6) L.wall(p,x0,z0); if(In&&W.gy<L.c.y+2.6) ny=Math.min(ny,L.c.y+L.H-1.95); else if(rf>-1e4&&W.gy<rf-1.2) ny=Math.min(ny,Math.max(W.gy-.02,rf-2.1));
    g=this.under(p.x,p.z,ny); if(ny<g+.05){ ny=g+.05; if(v.y<0) v.y=0; } W.gy=ny; this.alt=ny-g;
    // how the body answers: from hovering to stretched out, leaning into climbs and turns
    const hv=Math.hypot(v.x,v.z), sp=Math.hypot(hv,v.y), S1=(a,b,k)=>a+(b-a)*(1-Math.exp(-dt*k)), away=this.state==='out'||this.state==='wake'&&this.t<.35; /* straight up or down the body stays upright; it stretches out and tips only with forward speed */ const fw=ss(1.2,7,hv); this.s=S1(this.s,away?0:fw,3.2); this.fast=S1(this.fast,away?0:ss(16,30,sp),2.4); this.f=S1(this.f,away?1:0,this.state==='out'?3.4:2.6); this.w=Math.min(1,this.w+dt/.35); const cl=sp>1?Math.asin(clamp(v.y/sp,-1,1)):0; this.pitch=S1(this.pitch,away?0:cl*fw*.9,3); { /* a quick lean as a turn begins, straight again as soon as the body is going the new way, even while the turn goes on */ const h=hv>3?Math.atan2(v.x,v.z):Move.face, e0=q&&!away?q.a-h:0, u=Math.tanh(Math.atan2(Math.sin(e0),Math.cos(e0))*2.4); this.yr=S1(this.yr||0,u,2.3); let L=(u-this.yr)*1.3; if(L*u<=0) L=0; if(q) L*=lerp(.25,1,ss(.05,.3,Math.abs(q.x))); /* levelling out is no turn */ L=clamp(L,-1,1); this.lean=S1(this.lean||0,L,Math.abs(L)>Math.abs(this.lean||0)?15:7); this.bank=S1(this.bank,-L*lerp(.62,.95,this.fast)*this.s,Math.abs(L)>Math.abs(this.bank)?11:6.5); } this.wind=S1(this.wind,Math.min(34,hv*2.2),4); this.mo=sp>.3?1:.25;
    // the camera drifts round behind, and the view widens with speed
    if(q&&performance.now()-(W.drag||0)>1300){ const a=Math.atan2(Math.sin(Move.face+Math.PI-Cam.t.th),Math.cos(Move.face+Math.PI-Cam.t.th)); if(Math.abs(a)<2.6) Cam.t.th+=Math.sin(a)*dt*.7*q.m; } Cam.t.x=Cam.t.z=0; Cam.t.y=(Char.H||1.7)*.60; this.sp=sp; { const k=ss(58,140,sp); this.rush=S1(this.rush||0,k,4); if(sp>92&&!this.burst&&this.state==='fly'){ this.burst=1; this.bang(); } if(sp<60) this.burst=0; this.pull=S1(this.pull,k*.9,2.2); this.boom*=Math.exp(-dt*3.2); } const fv=W.FOV()+ss(8,46,sp)*8+this.rush*11+this.boom*6+this.f*5; if(Math.abs(fv-Stage.cam.fov)>.02){ Stage.cam.fov+=(fv-Stage.cam.fov)*(1-Math.exp(-dt*3)); Stage.cam.updateProjectionMatrix(); }
    // eyes close; the picture drains of colour and goes dark at the edges, then all over
    const dark=this.state==='out'?(this.t<.7?ss(0,.6,this.t):lerp(1,.38,ss(.8,1.9,this.t))):this.state==='wake'?.38*(1-ss(.1,1.1,this.t)):0; this.out=dark; this.veil(); Stage.outU.sat.value=lerp(1,.25,Math.max(this.thin*.8,this.f)); W.modes(); const A=$('#aAlt'), ft=Math.round(Math.max(0,W.gy-W.rl(p.z))*3.281/10)*10, mph=Math.round(sp*2.237/5)*5; if(ft!==this.ft||mph!==this.mph){ this.ft=ft; this.mph=mph; A.textContent=ft.toLocaleString('en-US')+' ft'+(mph>25?'  \u00b7  '+mph+' mph':''); } },
  touch(){ const W=World; if(W.snd&&!W.quiet) W.snd.land(1.3); this.on=false; this.state=''; this.up=this.dn=0; this.thin=this.wind=0; this.calm(); W.gy=Math.max(W.floor(W.pos.x,W.pos.z),W.gy-.1); document.body.classList.remove('fly'); this.veil(); Stage.outU.sat.value=1; Cam.t.ph=clamp(Cam.t.ph,-.32,1.1); Stage.cam.fov=W.FOV(); Stage.cam.updateProjectionMatrix(); this.label(); W.modes(); W.keep(); },
  veil(){ const o=Math.max(this.thin*.75,0), b=$('#faint'); b.style.setProperty('--e',o.toFixed(3)); b.style.setProperty('--d',this.out.toFixed(3)); b.hidden=o<.01&&this.out<.01; },
  /* after landing the last of the pose melts away */
  rest(dt){ if(!this.on&&this.w>0){ this.w=Math.max(0,this.w-dt/.3); this.s*=Math.exp(-dt*8); this.f*=Math.exp(-dt*8); this.pitch*=Math.exp(-dt*8); this.lean=(this.lean||0)*Math.exp(-dt*8); this.yr=0; this.bank*=Math.exp(-dt*8); if(!this.w){ Idle.U.uHang.value.w=0; } } },
  /* ---- the body in the air */
  wear(out,dt){ if(this.w<=0||!this.p) return; const p=this.p,K=this.K,c=p.cur,t=this.t_=(this.t_||0)+dt,f=this.f,s=this.s*(1-f),fa=this.fast*s,ho=Math.max(0,1-s-f),gl=s-fa; const A=K.hover; for(let i=0;i<67;i++){ const o=i*4; let x=0,y=0,z=0,w=0; for(const [q,k] of [[K.hover,ho],[K.glide,gl],[K.fast,fa],[K.fall,f]]){ if(k<.001) continue; const d=q[o]*A[o]+q[o+1]*A[o+1]+q[o+2]*A[o+2]+q[o+3]*A[o+3]<0?-k:k; x+=q[o]*d;y+=q[o+1]*d;z+=q[o+2]*d;w+=q[o+3]*d; } const l=1/(Math.hypot(x,y,z,w)||1); c[o]=x*l;c[o+1]=y*l;c[o+2]=z*l;c[o+3]=w*l; }
    const b=Human.bi, E=this._e??=new THREE.Euler(), q1=this._q1??=new THREE.Quaternion(), q2=this._q2??=new THREE.Quaternion(), tw=(n,x,y,z,pre)=>{ const o=b[n]*4; q1.setFromEuler(E.set(x,y,z)); q2.set(c[o],c[o+1],c[o+2],c[o+3]); pre?q2.premultiply(q1):q2.multiply(q1); c[o]=q2.x;c[o+1]=q2.y;c[o+2]=q2.z;c[o+3]=q2.w; };
    // small corrections in calm flight; arms and legs thrown about by the wind in a fall
    const a=(1-f)*(1-.6*fa), S=Math.sin, kick=this.gown()?.35:1; for(const [sd,k,h] of [['L',1,0],['R',-1,2.3]]){ tw('upperarm01.'+sd,.05*a*S(t*1.7+h)+f*.62*S(t*3.9+h),f*.45*S(t*3.1+h*1.7+1),k*(.06*a*S(t*1.3+h*.7)+f*.55*S(t*4.6+h+.6))); tw('lowerarm01.'+sd,f*(.42*S(t*5.2+h*1.3)-.12),k*f*.35*S(t*4.1+h),k*f*.30*S(t*4.7+h*.4)); tw('wrist.'+sd,f*.42*S(t*6.1+h),0,k*f*.35*S(t*5.5+h*2)); tw('upperleg01.'+sd,.05*a*S(t*1.1+h)+f*.24*kick*S(t*2.7+h),0,k*f*.12*kick*S(t*2.1+h)); tw('lowerleg01.'+sd,.05*a*S(t*1.4+h)+f*(.22+.24*S(t*3.0+h+1))*kick,0,0); } tw('head',f*.16*S(t*2.4),f*.22*S(t*1.9),f*.12*S(t*2.9)); tw('spine03',f*.10*S(t*1.7),f*.12*S(t*1.4),.02*a*S(t));
    // the body curves into a turn: chest, neck and legs follow the arc, shoulders roll, the inside arm drops and the outside one reaches
    const n=(this.lean||0)*(1-f), g=n*(.35+.65*s); if(Math.abs(n)>.002){ for(const [q,z,y] of [['spine05',.09,.03],['spine04',.11,.04],['spine03',.13,.05],['spine02',.12,.05],['spine01',.10,.04],['neck01',.10,.05],['head',.14,.12]]) if(q in b) tw(q,0,g*y,-g*z); const lg=this.gown()?.6:1; for(const [sd,k] of [['L',1],['R',-1]]){ const ins=Math.max(0,g*k), ous=Math.max(0,-g*k); tw('upperleg01.'+sd,ins*.10*lg,0,g*.24*lg); tw('lowerleg01.'+sd,ins*.28*lg,0,g*.05*lg); tw('upperarm01.'+sd,ins*.16,0,k*(ous*.22-ins*.16)); } }
    // the whole body: nose up in a climb, wing down in a turn, slowly turning over in a fall
    tw('root',-this.pitch*(1-f)+f*.45*S(t*.9),f*(this.roll||1)*t*.75%6.2832,this.bank*(1-f)+f*.35*S(t*.7),1);
    Lodge.chain(p,0,0,0); const k=Char.k,hy=(Char.H||1.7)*.56-Stage.char.position.y,ix=Glide.map(),w=this.w*this.w*(3-2*this.w),Mx=this._M??=new THREE.Matrix4(),H=Human; for(let i=0;i<Idle.N;i++){ const n=ix[i],o=n*4,j=H.J[n]; q1.set(p.G[o],p.G[o+1],p.G[o+2],p.G[o+3]); Mx.makeRotationFromQuaternion(q1); const e=Mx.elements,x=p.P[n*3]/k,y=(p.P[n*3+1]+hy)/k,z=p.P[n*3+2]/k; e[12]=x-(e[0]*j[0]+e[4]*j[1]+e[8]*j[2]); e[13]=y-(e[1]*j[0]+e[5]*j[1]+e[9]*j[2]); e[14]=z-(e[2]*j[0]+e[6]*j[1]+e[10]*j[2]); Mx.multiply(this.inv[n]); const M=out[i].elements,a=Mx.elements; for(let q=0;q<16;q++) M[q]+=(a[q]-M[q])*w; } },
  gown(){ return !!(Char.slots.outfit?.hasSkirt||Char.slots.bottom?.hasSkirt); },
  /* loose things stream in the wind */
  hang(){ if(this.w<=0) return; const t=this.t_||0,U=Idle.U,H=U.uHang.value,s=this.s,f=this.f,S=Math.sin; H.set((.25+.5*f)*S(t*7.3)*(s+f),(.18+.9*f)*S(t*9.1+1)*(s+f)+f*1.2,-.3*s+.25*S(t*8.2)*(s+f),this.w>.5?(this.gown()?2:1):0); U.uHango.value.set(-.25,0,0); const h=U.uHr.value; for(let i=1;i<4;i++){ h[i].x+=S(t*6.5-i*.9)*.16*i*(s+f*1.4); h[i].y+=f*i*.75+S(t*8-i)*.10*i*(s+f); h[i].z+=S(t*5.1-i)*.10*i*f; } },
  /* ================= speed ================= */
  rush:0, sp:0, HN:34,
  calm(){ this.keep=this.peak=0; this.B=this.full=this.rush=this.boom=this.pull=this.burst=this.sp=0; const u=Stage.outU; u.mb.value.set(0,0,0,0); u.rb.value.set(0,0); if(this.tr){ this.tr.visible=this.st.visible=this.rg.visible=false; } this.hist=null; },
  gear(){ if(this.st) return; const T=THREE,W=World,U=W.U,add={transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide};
    // streaks of moisture tearing past
    { const N=[36,60,90][S.quality],q=new T.InstancedBufferGeometry(); q.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,0,0,1,0,0,1,1,0,-1,1,0]),3)); q.setIndex([0,1,2,0,2,3]); const R=W.rng(3,1,77); q.setAttribute('sd',new T.InstancedBufferAttribute(new Float32Array(N*4).map(()=>R()),4)); q.instanceCount=N; const m=new T.ShaderMaterial({...add,vertexShader:`attribute vec4 sd; uniform vec3 uCam,uV; uniform float uQ,uRun; varying vec2 vQ; varying float vA; void main(){ vec3 d=normalize(uV), a=normalize(cross(d,vec3(.13,1.,.07))), b=cross(d,a); float an=sd.x*6.2832, r=2.6+15.*sd.y*sd.y, f=fract(sd.z+uRun*(.7+.6*sd.w)); vec3 p=(a*cos(an)+b*sin(an))*r+vec3(0.,1.,0.)+d*(38.-76.*f); float L=2.+13.*uQ*(.5+sd.w); vec3 q=p+d*(position.y-.5)*L, s=normalize(cross(d,uCam-q)); float z=length(uCam-q); q+=s*position.x*(.006+.0016*z); vQ=vec2(position.x,position.y); vA=uQ*smoothstep(0.,.15,f)*smoothstep(1.,.8,f)*smoothstep(1.2,4.,z)*(.35+.65*sd.w); gl_Position=projectionMatrix*viewMatrix*vec4(q,1.); }`,fragmentShader:`uniform vec3 uHaz,uSunC,uAmb; varying vec2 vQ; varying float vA; void main(){ float a=(1.-vQ.x*vQ.x)*smoothstep(0.,.3,vQ.y)*smoothstep(1.,.6,vQ.y); gl_FragColor=vec4((uHaz*.5+uSunC*.05+uAmb*.03)*a*vA,1.); }`}); m.uniforms={...U,uV:{value:new T.Vector3(0,0,1)},uQ:{value:0},uRun:{value:0}}; this.st=new T.Mesh(q,m); this.st.renderOrder=10; }
    // vapour drawn from both hands
    { const n=this.HN,q=new T.BufferGeometry(),I=[]; q.setAttribute('position',new T.BufferAttribute(new Float32Array(n*4*3),3)); q.setAttribute('a',new T.BufferAttribute(new Float32Array(n*4*2),2)); for(let k=0;k<2;k++) for(let i=0;i<n-1;i++){ const o=k*n*2+i*2; I.push(o,o+1,o+3,o,o+3,o+2); } q.setIndex(I); const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`attribute vec2 a; uniform vec3 uP,uCam; varying vec2 vA; void main(){ vec3 p=position-uP; vA=vec2(a.x*smoothstep(.7,3.,length(p-uCam)),a.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,fragmentShader:`uniform vec3 uHaz,uSunC,uAmb; varying vec2 vA; void main(){ float s=1.-vA.y*vA.y; gl_FragColor=vec4(uHaz*.7+uSunC*.085+uAmb*.06,vA.x*s*s); }`}); m.uniforms={...U}; this.tr=new T.Mesh(q,m); this.tr.renderOrder=9; }
    // the ring of cloud as you break through
    { const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:`uniform vec3 uP,uAt3,uV; uniform float uR; varying vec2 vQ; void main(){ vec3 d=normalize(uV),a=normalize(cross(d,vec3(.13,1.,.07))),b=cross(d,a); vQ=position.xy; vec3 p=uAt3-uP+(a*position.x+b*position.y)*uR-d*uR*.22*length(position.xy)*length(position.xy); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,fragmentShader:`uniform vec3 uHaz,uSunC,uAmb; uniform sampler2D tN; uniform float uF,uR; varying vec2 vQ; void main(){ float r=length(vQ); if(r>1.) discard; float n=texture2D(tN,vec2(atan(vQ.x,vQ.y)*.8,r*.4+uR*.01)).r; float a=smoothstep(.50,.86,r+(n-.5)*.25)*smoothstep(1.,.90,r)+.10*smoothstep(1.,.2,r); gl_FragColor=vec4(uHaz*.75+uSunC*.09+uAmb*.06,a*uF*(.55+.7*n)); }`}); m.uniforms={...U,uV:{value:new T.Vector3(0,0,1)},uAt3:{value:new T.Vector3()},uR:{value:1},uF:{value:0}}; this.rg=new T.Mesh(new T.PlaneGeometry(2,2,24,24),m); this.rg.renderOrder=11; }
    for(const o of [this.st,this.tr,this.rg]){ o.frustumCulled=false; o.userData.noAO=true; o.visible=false; W.group.add(o); } },
  /* the thump of breaking through: a ring of cloud, a jolt and a boom */
  bang(){ this.gear(); const W=World,u=this.rg.material.uniforms,v=this.v; this.boom=1; this.rt=0; u.uV.value.set(v.x,v.y,v.z).normalize(); u.uAt3.value.set(W.pos.x+v.x*.05,W.gy+1+v.y*.05,W.pos.z+v.z*.05); this.rg.visible=true; W.snd?.boom?.(); },
  /* once a frame, after the body and the camera are where they will be drawn */
  optics(dt){ const u=Stage.outU,W=World; if(!this.on||this.sp<12&&!this.rush){ if(u.mb.value.w){ u.mb.value.w=0; u.rb.value.set(0,0); } this.pth=null; if(this.tr) this.tr.visible=this.st.visible=false; this.hist=null; } else { this.gear(); const v=this.v,sp=this.sp||1,c=Stage.cam,e=c.matrixWorld.elements,k=this.rush, x=(v.x*e[0]+v.y*e[1]+v.z*e[2])/sp,y=(v.x*e[4]+v.y*e[5]+v.z*e[6])/sp,z=-(v.x*e[8]+v.y*e[9]+v.z*e[10])/sp, ty=Math.tan(c.fov*Math.PI/360),tx=ty*c.aspect; u.mb.value.set(x/(2*tx),y/(2*ty),z,k*.20+this.boom*.05); const h=(Char.H||1.7), D=Math.max(1,Cam.d+this.pull), hy=h*.52/(ty*D), hx=h*.52/(tx*D); u.mc.value.set(.5,.5,hx,hy); if(this.pth&&dt>0){ const lim=.05,f=Math.min(1,.5*k+.25*W.ss(30,60,sp))*.011/Math.max(dt,.008); u.rb.value.set(clamp(Math.atan2(Math.sin(Cam.th-this.pth[0]),Math.cos(Cam.th-this.pth[0]))/(2*tx)*f,-lim,lim),clamp((Cam.ph-this.pth[1])/(2*ty)*f,-lim,lim)); } this.pth=[Cam.th,Cam.ph];
      const s=this.st.material.uniforms; this.st.visible=k>.02; s.uQ.value=k; s.uV.value.set(v.x,v.y,v.z); s.uRun.value=(s.uRun.value+dt*sp/76)%1000; this.trail(dt,k); }
    if(this.rg&&this.rg.visible){ const q=this.rg.material.uniforms; this.rt+=dt; q.uR.value=2+34*(1-Math.exp(-this.rt*3.4)); q.uF.value=Math.max(0,1-this.rt/1.0)*.75; if(this.rt>1) this.rg.visible=false; } },
  trail(dt,k){ const W=World,n=this.HN,H=this.hist??=[], c=Math.cos(Move.face),s=Math.sin(Move.face),kk=Char.k,t=this._tv??=new THREE.Vector3(), at=sd=>{ t.copy(Idle.hand[sd].tip).applyMatrix4(Idle.M[Idle.off[sd]+3]).multiplyScalar(kk); return [W.pos.x+t.x*c+t.z*s,W.gy+t.y+Stage.char.position.y,W.pos.z+t.z*c-t.x*s]; }; this.tt=(this.tt||0)+dt; if(!H.length||this.tt>.014){ this.tt=0; H.unshift([at('L'),at('R'),k]); if(H.length>n) H.pop(); } else if(dt) { H[0][0]=at('L'); H[0][1]=at('R'); H[0][2]=k; } const m=this.tr; m.visible=H.length>2&&H.some(h=>h[2]>.02); if(!m.visible) return; const P=m.geometry.attributes.position.array,A=m.geometry.attributes.a.array,cx=W.pos.x+Stage.cam.position.x,cy=W.gy+Stage.cam.position.y,cz=W.pos.z+Stage.cam.position.z; for(let h=0;h<2;h++) for(let i=0;i<n;i++){ const j=Math.min(i,H.length-1),a=H[j][h],b=H[Math.min(j+1,H.length-1)][h],z=H[Math.max(0,j-1)][h], x1=z[0]-b[0],y1=z[1]-b[1],z1=z[2]-b[2],x2=cx-a[0],y2=cy-a[1],z2=cz-a[2]; let sx=y1*z2-z1*y2,sy=z1*x2-x1*z2,sz=x1*y2-y1*x2; const l=Math.hypot(sx,sy,sz)||1,g=j/n,w=(.012+.16*g)/l; sx*=w;sy*=w;sz*=w; const o=(h*n+i)*2; for(let q=0;q<2;q++){ const d=q?1:-1,e=(o+q)*3; P[e]=a[0]+sx*d;P[e+1]=a[1]+sy*d;P[e+2]=a[2]+sz*d; A[(o+q)*2]=H[j][2]*(1-g)*(1-g)*.42*Math.min(1,j/2); A[(o+q)*2+1]=d; } } m.geometry.attributes.position.needsUpdate=m.geometry.attributes.a.needsUpdate=true; },
  /* a little buffeting at speed */
  shake(c){ if(!this.on) return; const t=World.t,a=this.rush*.012+this.boom*.09+(this.state==='out'?.025:0); if(a<.0005) return; const S=Math.sin; c.x+=a*(S(t*47)+.6*S(t*83+1)); c.y+=a*(S(t*53+2)+.6*S(t*91)); c.z+=a*(S(t*59+4)+.6*S(t*71+3)); },
  /* ================= clouds ================= */
  CL:300, puffs:[],
  clouds(){ if(this.cl) return; const T=THREE,W=World,N=this.CN=[80,140,210][S.quality], q=new T.InstancedBufferGeometry(); q.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3)); q.setIndex([0,1,2,0,2,3]); this.cA=new T.InstancedBufferAttribute(new Float32Array(N*4),4); this.cB=new T.InstancedBufferAttribute(new Float32Array(N*2),2); q.setAttribute('iA',this.cA); q.setAttribute('sd',this.cB); q.instanceCount=0;
    const m=new T.ShaderMaterial({transparent:true,depthWrite:false,vertexShader:`attribute vec4 iA; attribute vec2 sd; uniform vec3 uP; varying vec2 vQ; varying vec3 vP,vR,vU2; varying float vS,vA; void main(){ vec3 c=iA.xyz-uP; vec3 r=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]),u=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]); u=normalize(mix(u,vec3(0.,1.,0.),.55)); vP=c+(r*position.x*1.25+u*position.y*.72)*iA.w; vR=r; vU2=u; vQ=position.xy; vS=sd.x; vA=sd.y; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
      fragmentShader:W.GL+`varying vec2 vQ; varying vec3 vP,vR,vU2; varying float vS,vA; uniform float uCld; void main(){ float r=length(vQ); if(r>1.) discard; vec2 q=vQ*.16+vec2(vS*7.3,vS*3.1); float n=texture2D(tN,q+uT*.0009).r*.60+texture2D(tN,q*2.7-uT*.0013).g*.28+texture2D(tN,q*7.1).r*.12; float a=smoothstep(.98,.30,r+(n-.5)*1.25); if(a<.01) discard; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vR*(vQ.x+(n-.5)*.9)+vU2*(vQ.y+(n-.5)*.9)+V*sqrt(max(0.,1.-r*r))*.9); float l=dot(N,uSun)*.5+.5, back=pow(max(dot(-V,uDisc),0.),6.); vec3 c=uSunC*(.030+.092*l*l)*(.72+.5*n)+uSunC*back*(1.-a)*.13+(uZen*.55+uHaz*.55+uAmb*.035)*(.62+.38*smoothstep(-.8,.7,vQ.y))+uGlo*back*.4; float h=1.-exp(-d*.00055); c=mix(c,mist(-V),h*.8); gl_FragColor=vec4(c,a*vA*.86*uCld*smoothstep(34.,120.,d)*smoothstep(1500.,950.,d)); }`}); m.uniforms={...W.U}; this.cl=new T.Mesh(q,m); this.cl.frustumCulled=false; this.cl.userData.noAO=true; this.cl.renderOrder=8; this.cl.visible=false; W.group.add(this.cl); },
  /* banks of puffs on a slow drift, the same for everyone; far ones drawn first */
  drift(dt){ const W=World,U=W.U,al=W.gy-W.rl(W.pos.z), k=W.ss(35,120,this.on?al:0); this.ck=(this.ck||0)+(k-(this.ck||0))*(1-Math.exp(-dt*1.5)); U.uCld.value=this.ck; if(this.ck<.004){ if(this.cl) this.cl.visible=false; U.uIn.value=this.haze=0; return; } this.clouds(); this.cl.visible=true; const c=Stage.cam.position,cx=W.pos.x+c.x,cy=W.gy+c.y,cz=W.pos.z+c.z,C=this.CL,wx=W.t*2.2;
    if((this.cs=(this.cs??1)+dt)>.22){ this.cs=0; const L=[],i0=Math.floor((cx-wx)/C),j0=Math.floor(cz/C),R=4; for(let j=-R;j<=R;j++) for(let i=-R;i<=R;i++){ const a=i0+i,b=j0+j; if(W.h(a,b,201)>.70) continue; const n=4+(W.h(a,b,202)*4|0), x=(a+.2+.6*W.h(a,b,203))*C+wx, z=(b+.2+.6*W.h(a,b,204))*C, y=W.rl(z)+this.BASE+W.h(a,b,205)*85, big=.75+W.h(a,b,206)*.6; for(let m=0;m<n;m++){ const r=W.h(a*31+m,b,207),s=W.h(a,b*31+m,208),px=x+(r-.5)*230*big,pz=z+(s-.5)*170*big,rad=(48+46*W.h(a+m,b-m,209))*big*(m?1:1.25),py=y+(W.h(a-m,b+m,210)-.35)*38; const d=Math.hypot(px-cx,py-cy,pz-cz); if(d<1500) L.push([px,py,pz,rad,d,W.h(m+a,b+7,211)]); } } L.sort((a,b)=>b[4]-a[4]); const F=L.slice(-this.CN); this.puffs=F; F.forEach((q,i)=>{ this.cA.array.set([q[0],q[1],q[2],q[3]],i*4); this.cB.array[i*2]=q[5]; this.cB.array[i*2+1]=1; }); this.cA.needsUpdate=this.cB.needsUpdate=true; this.cl.geometry.instanceCount=F.length; }
    let h=0; for(const q of this.puffs){ const dx=(q[0]-cx)/(q[3]*1.15),dy=(q[1]-cy)/(q[3]*.62),dz=(q[2]-cz)/(q[3]*1.15),d=dx*dx+dy*dy+dz*dz; if(d<1) h+=(1-d)*1.25; } this.haze+=(Math.min(1,h)-this.haze)*(1-Math.exp(-dt*3)); U.uIn.value=this.haze*this.ck; }
};
/* ============================================================
   MATES: the saved characters who are ticked for scenes walk in at dusk, stand warming their hands or sit on the logs,
   and head home at dawn. BED: getting into the tent or the hammock and sleeping till morning.
   ============================================================ */
const Mates={
  guests:[], people:[], turn:0, on:0, uRm:{value:null}, uRc:{value:1}, uRs:{value:0},
  /* ---- poses, in metres from the point between the feet, facing the fire; every body gets its own */
  P(s,seat){ const b=f=>({L:f(1),R:f(-1)}), hang=k=>({t:[k*.255,.86,.05],pole:[k*.35,0,-1],fd:[0,-1,.12],pn:[-k,0,.1],curl:.32}), warm=(y,z,w=.15)=>k=>({t:[k*w,y,z],pole:[k*.55,-1,-.35],fd:[k*.05,.62,.78],pn:[0,-.78,.62],curl:.10}), rub=(y,z)=>k=>({t:[k*.040,y,z],pole:[k*.9,-1,-.2],fd:[0,.45,.9],pn:[-k,0,0],curl:.05}), feet=(x,a=.3,z=0,h=0)=>b(k=>({t:[k*x,.085,z+k*h],toe:[k*a,0,1],up:[0,1,0],pole:[k*.18,0,1]}));
    const h=(seat+.092*s)/s, up=(o,x=.105)=>({hip:[0,'s',0],pel:[1,0,0],sp:[2,0,0],hd:[8,0,0],leg:feet(x),...o}), sit=o=>({hip:[0,h,-.40/s],pel:[-4,0,0],sp:[13,0,0],hd:[2,0,0],leg:feet(.13,.28,0,.03),...o}), thigh=k=>({t:[k*.15,h+.135,-.02],pole:[k*1,-.1,-.6],fd:[-k*.25,-.35,1],pn:[0,-1,-.3],curl:.35});
    const toil=(L,Rr,pel)=>({hip:[0,.70,-.16],pel:[pel,0,0],sp:[24,0,0],hd:[-16,0,0],leg:{L:{t:[.15,.085,.12],toe:[.3,0,1],up:[0,1,0],pole:[.3,0,1]},R:{t:[-.15,.085,-.12],toe:[-.3,0,1],up:[0,1,0],pole:[-.3,0,1]}},arm:{L:{t:L,pole:[.7,.2,-.6],fd:[-.15,-.7,.7],pn:[-.5,-.5,-.6],curl:.6},R:{t:Rr,pole:[-.7,.2,-.6],fd:[.15,-.7,.7],pn:[.5,-.5,-.6],curl:.6}}});
    const o={ open:up({arm:b(hang)}), hug:up({arm:b(hang)}), work:toil([.20,.34,.44],[-.16,.30,.52],56), work2:toil([.12,.46,.56],[-.26,.26,.36],50), stand:up({arm:b(hang)}), lean:up({hip:[.045,'s',0],pel:[1,0,3],sp:[2,0,-4],arm:b(hang),leg:feet(.12,.35)}), warm:up({pel:[4,0,0],sp:[9,0,0],hd:[13,0,0],arm:b(warm(1.02,.40))}), rub:up({pel:[2,0,0],sp:[7,0,0],hd:[14,0,0],arm:b(rub(1.08,.27))}), talk:up({arm:{L:hang(1),R:{t:[-.25,1.10,.27],pole:[-.5,-1,-.4],fd:[.1,.25,1],pn:[.25,1,0],curl:.22}}}),
      sit:sit({arm:b(thigh)}), swarm:sit({pel:[2,0,0],sp:[20,0,0],hd:[-4,0,0],arm:b(warm(h+.29,.14))}), srub:sit({pel:[2,0,0],sp:[22,0,0],hd:[2,0,0],arm:b(rub(h+.24,.05))}), slean:sit({pel:[6,0,0],sp:[36,0,0],hd:[-16,0,0],arm:b(k=>({t:[k*.055,h+.10,.10],pole:[k*1.1,-.5,-.25],fd:[-k*.55,-.35,.75],pn:[-k*.6,0,-.45],curl:.5}))}), stalk:sit({arm:{L:thigh(1),R:{t:[-.24,h+.36,.02],pole:[-.5,-1,-.4],fd:[.1,.3,1],pn:[.25,1,0],curl:.22}}}) };
    const st=(q,a,c)=>{ const u=clamp((q-a)/(c-a),0,1); return u*u*(3-2*u); }; for(let i=0;i<12;i++){ const leg={},arm={}; for(const [sd,k,off] of [['L',1,0],['R',-1,.5]]){ const t=(i/12+off)%1, z=t<.6?.30-.60*t/.6:-.30+.60*st(t,.6,.97), r=-.26*(1-st(t,0,.10))*(t<.5?1:0)-.26*st(t,.86,1)+.62*st(t,.40,.62)*(1-st(t,.64,.86)), y=.085*Math.cos(r)+Math.max(0,r)*.13+(t>.6?.075*Math.sin(Math.PI*(t-.6)/.4):0); leg[sd]={t:[k*.075,y,z],toe:[k*.10,-Math.sin(r),Math.cos(r)],up:[0,Math.cos(r),Math.sin(r)],pole:[k*.06,0,1]}; const w=-Math.cos((t-.02)*Math.PI*2); arm[sd]={t:[k*.245,.885+.03*Math.abs(w),.05+.20*w],pole:[k*.3,0,-1],fd:[0,-1,.2+.25*w],pn:[-k,0,.1],curl:.35}; } const y=Math.cos(i/12*Math.PI*2); o['w'+i]={free:1,hip:[0,'w',0],pel:[3,5*y,0],sp:[1,-9*y,0],hd:[-2,4*y,0],arm,leg}; } return o; },
  /* ---- the picture: the class's figures, lit by sky and fire */
  body(){ const a=Lodge.body(), m=new THREE.ShaderMaterial({side:THREE.DoubleSide,alphaToCoverage:true,vertexShader:a.vertexShader,fragmentShader:World.GL+`uniform sampler2D tA,tO; varying vec3 vP,vN,vL; varying vec2 vU; varying float vK; void main(){ if(grainP(vP)<.5) discard; float a=1.; bool hair=vK>1.5&&vK<2.5; if(hair){ a=texture2D(tO,vU).g; a=clamp((a-.42)/max(fwidth(a),1e-3)+.5,0.,1.); if(a<.04) discard; } vec3 al=texture2D(tA,vU).rgb; vec3 V=uCam-vP; float d=length(V); V/=d; vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; bool sk=vK<.5; float h=max(vL.y,0.), ao=mix(.62,1.,smoothstep(0.,.45,h))*mix(.80,1.,N.y*.5+.5), nl=dot(N,uSun), s=nl>-.35?sunAt(vP,.016,h):0.; vec3 L=uSunC*s, H=normalize(V+uSun), F=ember(vP,N); vec3 c=al*(sky(N,ao)*1.08+L*max(nl,0.)*.62+F*mix(.55,1.,ao)); if(sk) c+=al*vec3(1.,.35,.18)*(L*smoothstep(-.35,.1,nl)*smoothstep(.45,.0,nl)*.10+F*.10); vec3 fl=normalize(uFire.xyz-vP); float fz=pow(1.-max(dot(N,V),0.),4.); c+=L*pow(max(dot(N,H),0.),sk?26.:hair?18.:9.)*(sk?.075:hair?.10:.02)+F*pow(max(dot(N,normalize(V+fl)),0.),sk?20.:12.)*(sk?.10:hair?.12:.02)+min(mist(reflect(-V,N)),vec3(.4))*fz*.05*ao; if(vK>2.5) c+=F*.6*smoothstep(.97,1.,dot(N,normalize(V+fl))); c=mix(c,mist(-V),haze(d,1.)); gl_FragColor=vec4(c,a); }`}); m.uniforms={...a.uniforms,uRm:this.uRm,uRc:this.uRc,uRs:this.uRs}; return m; },
  bodyD(){ const m=Lodge.bodyD(); m.uniforms={...m.uniforms,uRm:this.uRm,uRc:this.uRc,uRs:this.uRs}; return m; },
  press(){ const m=Lodge.press(); m.uniforms={...m.uniforms,uRm:this.uRm,uRc:this.uRc,uRs:this.uRs}; return m; },
  /* ---- who sits and who stands: measured round the fire from the log, never crossing in front of the shelter */
  at(f,r){ return [Math.sin(f)*r,Math.cos(f)*r]; },
  plan(){ const o=Camp.now,D=Math.PI/180; this.key=o; this.side=0; for(const s of [1,-1]){ const [x,z]=Camp.at(o,s*1.5,0); if(Camp.clear(x,z,.95)){ this.side=s; break; } } const s=this.side||1, L=[], log=!!Camp.want.log, sit=(u,v,gap)=>{ const yaw=Math.atan2(-u*(v>1.2?.45:1),-v*(v>1.2?1:.45)); L.push({sit:1,yaw,u:u+Math.sin(yaw)*.40,v:v+Math.cos(yaw)*.40,gap}); }, up=(f,r)=>{ const [u,v]=this.at(f*D,r); L.push({yaw:Math.atan2(-u,-v),u,v}); };
    if(log&&this.side) sit(s*1.45,-.36,s*142*D); if(log) sit(-s*.74,1.42,-s*56*D); up(-s*84,1.28); if(log&&this.side) sit(s*1.45,.40,s*142*D); up(-s*114,1.22); if(log) sit(s*.74,1.42,-s*56*D); if(!log||!this.side) for(const f of [84,116,-146,38,-38]) up(s*f,1.32); else { up(-s*146,1.34); up(s*146,1.42); } this.spots=L;
    /* the ways in through the trees: the longest clear lines */ const W=[]; for(let i=-12;i<=12;i++){ const f=i*10.5*D; let r=2.4; for(;r<17;r+=.6){ const [u,v]=this.at(f,r),[x,z]=Camp.at(o,u,v); if(!Camp.clear(x,z,.22)) break; } W.push([f,r-.6]); } W.sort((a,b)=>b[1]-a[1]); this.ways=W.slice(0,4); this.log2(); },
  log2(){ const want=this.side&&Camp.want.log&&Camp.parts.log&&(this.on||this.people.filter(p=>p.sig).length>1||Net.on&&Net.peers.size>1), C=Camp; if(want&&!C.parts.log2){ const m=C.log(),[x,z]=C.at(C.now,this.side*1.45,0); m.userData.at.set(x,C.now.y,z,C.now.rot+Math.PI/2); m.userData.g=0; C.parts.log2=m; World.group.add(m); } else if(!want&&C.parts.log2){ World.group.remove(C.parts.log2); C.parts.log2.geometry.dispose(); delete C.parts.log2; } },
  /* walking round the fire */
  arc(Q,a,b,r){ const n=Math.max(1,Math.ceil(Math.abs(b-a)/.35)); for(let i=1;i<=n;i++) Q.push(this.at(a+(b-a)*i/n,r)); },
  camping(p){ return Pals.of(p)&&!Pals.of(p).mesh; },
  /* from the ring at angle f to the edge of one's own shelter, and back */
  toSite(p,f){ const q=Pals.of(p),Q=[this.at(f,2.22)]; this.arc(Q,f,q.f,2.22); Q.push(this.at(q.f,Math.max(2.4,q.r-1.45))); return Q; },
  fromSite(p,to){ const q=Pals.of(p),Q=[this.at(q.f,2.22)]; if(!to){ this.arc(Q,q.f,p.way[0],2.22); Q.push(this.at(...p.way)); return Q; } const g=Math.atan2(to.u,to.v); if(to.sit){ this.arc(Q,q.f,to.gap,2.22); Q.push(this.at(to.gap,.98)); this.arc(Q,to.gap,g,.98); } else this.arc(Q,q.f,g,2.22); Q.push([to.u,to.v]); return Q; },
  route(p,to){ const Q=[], ring=2.22, inn=.98, arc=(a,b,r)=>{ const n=Math.max(1,Math.ceil(Math.abs(b-a)/.35)); for(let i=1;i<=n;i++) Q.push(this.at(a+(b-a)*i/n,r)); }, sp=p.spot; let f; if(sp){ if(sp.sit){ const f0=Math.atan2(sp.u,sp.v); arc(f0,sp.gap,inn); f=sp.gap; } else f=Math.atan2(sp.u,sp.v); Q.push(this.at(f,ring)); } else { f=p.way[0]; Q.push(this.at(f,ring)); }
    if(!to){ arc(f,p.way[0],ring); Q.push(this.at(p.way[0],p.way[1])); return Q; } const g=Math.atan2(to.u,to.v); if(to.sit){ arc(f,to.gap,ring); Q.push(this.at(to.gap,inn)); arc(to.gap,g,inn); } else arc(f,g,ring); Q.push([to.u,to.v]); return Q; },
  /* ---- bringing them in */
  dismiss(){ this.turn++; if(!this.hug?.net) this.hug=null; for(const p of this.people){ World.group.remove(p.mesh,p.press); p.mesh.geometry.dispose(); const u=p.mesh.material.uniforms; u.tA.value.dispose(); u.tO.value.dispose(); p.mesh.material.dispose(); p.mesh.customDepthMaterial.dispose(); p.press.material.dispose(); } this.people=[]; this.pal?.dispose(); this.pal=null; this.on=0; this.key=null; this.cols=[]; this.anySig=undefined; Pals.clear(); },
  async invite(){ if(this.busy) return; this.busy=1; const turn=this.turn, L=this.guests.slice(0,Cast.max), T=THREE, n=L.length; try{ this.pal=new T.DataTexture(new Float32Array(201*n*4),201,n,T.RGBAFormat,T.FloatType); this.pal.minFilter=this.pal.magFilter=T.NearestFilter; for(let i=0;i<n;i++){ const p=await Lodge.person(L[i],i,[0,0],'mountain',this); if(turn!==this.turn){ p.mesh.geometry.dispose(); break; } const low=p.low, s=p.J&&(p.h/1.7); const o=Yoga.custom(this.P(s,.455),{J:p.J,h:p.h,low}); Object.assign(p,{Q:o.Q,R:o.R,id:o.id,s,foot:[p.par.length&&Human.bi['foot.L'],Human.bi['foot.R']],mid:new Float32Array(268),r:[0,0,0],r2:[0,0,0],st:'away',u:0,v:0,y:0,w:0,ph:0,look:[0,0],next:6+Math.random()*14,swap:240+Math.random()*300,sig:Cast.SIG.test(Cast.rel(p.name)),late:1+i*3.2+Math.random()*2,n:'stand'}); p.mid.set(p.Q.subarray(0,268)); p.cur.set(p.mid); p.miss=p.sig; p.open=0; p.mesh.visible=p.press.visible=false; World.group.add(p.press,p.mesh); this.people.push(p); await new Promise(r=>setTimeout(r,40)); } }catch(e){ console.warn('mates',e); } this.busy=0; },
  evening(){ const h=World.hour; return h>=17.6||h<4.6; },
  /* ---- every frame */
  step(dt){ Pals.step(dt); const C=Camp,W=World,o=C.now; this.cols=Pals.cols.slice(); if(!o||!C.parts.fire||!this.guests.length||Net.on){ if(this.on||this.people.some(p=>p.st!=='away')){ this.on=0; for(const p of this.people){ p.st='away'; p.spot=null; p.miss=true; p.mesh.visible=p.press.visible=false; } } if(!this.hug?.net) this.hug=null; this.key=null; if(Net.on&&o&&C.parts.log){ if(this.netKey!==o){ this.netKey=o; this.plan(); } this.log2(); } else if(C.parts.log2) this.log2(); return; }
    const d=Math.hypot(o.x-W.pos.x,o.z-W.pos.z), near=d<34, eve=this.evening(); if(this.key!==o||this.had!==(C.want.log?1:0)+(C.parts.log?2:0)){ this.had=(C.want.log?1:0)+(C.parts.log?2:0); for(const p of this.people){ p.st='away'; p.spot=null; p.mesh.visible=p.press.visible=false; } this.on=0; if(!this.hug?.net) this.hug=null; if(C.parts.log2){ W.group.remove(C.parts.log2); C.parts.log2.geometry.dispose(); delete C.parts.log2; } this.plan(); this.fresh=1; }
    if((eve||this.guests.length&&(this.anySig??=Cast.list().some(c=>Cast.SIG.test(c.rel||''))))&&d<60&&!this.people.length&&!this.busy) this.invite(); if(!this.people.length) return;
    if(eve&&!this.on){ this.on=1; this.since=0; this.log2(); this.told=0; for(const p of this.people) p.late=1+p.row*3.4+Math.random()*2; } if(!eve&&this.on){ this.on=0; for(const p of this.people) p.late=p.row*1.3+Math.random(); } if(!this.on&&C.parts.log2&&this.people.every(p=>p.st==='away')) this.log2();
    /* already dark when you come upon the camp: they are there */ const there=this.on&&(!near||this.fresh&&(W.hour>19||W.hour<4.6)&&this.people.length>=Math.min(Cast.max,this.guests.length)); if(this.people.length>=Math.min(Cast.max,this.guests.length)&&this.on) this.fresh=0;
    this.uRm.value??=new THREE.Vector4(); this.uRm.value.set(o.x-W.pos.x,o.y-W.gy,o.z-W.pos.z,1); this.uRc.value=Math.cos(o.rot); this.uRs.value=Math.sin(o.rot); const see=d<(Fly.on?70:46); let any=0, moving=this.people.filter(p=>p.st==='walk').length;
    for(const p of this.people){ if(p.st==='away'){ p.home=0; p.job=''; if(Camp.want.pals!==0&&!Pals.key) continue; if(p.sig||this.on&&(there||(p.late-=dt)<0)){ const there_=there||p.sig; p.spot=null; p.way=this.ways[p.row%this.ways.length]; const open=this.spots.filter(s=>!this.people.some(q=>q!==p&&q.spot===s)), free=p.sig&&open.find(s=>s.sit&&s.v>.9)||open[0]; /* close to the middle of the big log, where you sit */ if(!free) continue; if(there_){ Object.assign(p,{spot:free,u:free.u,v:free.v,yaw:free.yaw,st:free.sit?'sit':'stand',n:free.sit?'sit':'stand',w:0}); this.snap(p); } else { const [u,v]=this.at(...p.way); const pa=this.camping(p)?this.toSite(p,p.way[0]):this.route(p,free); p.job=this.camping(p)?'up':''; Object.assign(p,{spot:free,u,v,path:pa,st:'walk',yaw:Math.atan2(pa[0][0]-u,pa[0][1]-v),w:1,n:'w0'}); this.snap(p); if(!this.told&&near){ this.told=1; const N=this.people.length; UI.toast(p.name+(N>1?` and ${N===2?this.people[1-p.row].name:'the others'} are`:' is')+' coming to the fire'); } } } else { p.mesh.visible=p.press.visible=false; continue; } }
      if(!this.stays(p)&&(p.st!=='walk'&&p.st!=='build'&&(p.late-=dt)<0||(p.st==='walk'||p.st==='build')&&!p.home)){ if(!near){ p.st='away'; p.spot=null; p.home=0; continue; } p.home=1; if(Pals.of(p)?.mesh){ const f=Math.atan2(p.spot?.u??p.u,p.spot?.v??p.v), g=p.spot?.sit?p.spot.gap:f; this.leave_(p,null); p.job='down'; const Q=p.path; p.path=[]; if(g!==f) this.arc(p.path,f,g,.98); p.path.push(this.at(g,2.22)); p.path.push(...this.toSite(p,g)); } else this.leave_(p,null); }
      if(p.st==='greet') this.greet(p,dt); else if(!this.spy(p,dt)) this.act(p,dt,moving); p.mesh.visible=p.press.visible=see&&p.st!=='away'; p.far=d>17||W.keep_<.75; if(see&&p.st!=='away'){ any=1; this.pose(p,Math.min(dt,.05)); } if(p.st==='sit'||p.st==='stand'||p.st==='build'){ const [x,z]=C.at(o,p.u,p.v); this.cols.push([x,z,.20,0]); } }
    if(any) this.pal.needsUpdate=true; },
  leave_(p,to){ p.path=this.route(p,to); p.up=p.st==='sit'?1.5:.25; p.st='walk'; p.n='stand'; p.spot=to; },
  act(p,dt,moving){ if(p.st==='build'){ const q=Pals.of(p), a=q?Math.atan2(Math.sin(q.f),Math.cos(q.f)):p.yaw, e=Math.atan2(Math.sin(a-p.yaw),Math.cos(a-p.yaw)); p.yaw+=e*(1-Math.exp(-dt*4)); p.w=Math.max(0,p.w-dt/.45); p.toil-=dt; if((p.next-=dt)<0){ p.next=1.1+Math.random()*1.3; p.n=p.toil<1.2?'stand':p.n==='work'?'work2':'work'; } if(!q||p.toil<0){ const to=p.home?null:p.spot; p.path=q?this.fromSite(p,to):this.route({...p,spot:null},to); p.job=''; p.st='walk'; p.up=.35; p.n='stand'; } return; }
    if(p.st==='walk'){ if(p.up>0){ p.up-=dt; p.n='stand'; return; } const t=p.path[0]; if(!t&&p.job){ p.st='build'; p.toil=p.job==='up'?7.5:5; p.next=0; p.n='stand'; return; } if(!t){ if(!p.spot){ /* at the end of the way home, even if a new evening has begun meanwhile */ p.st='away'; p.home=0; p.spot=null; return; } const a=p.spot.yaw-p.yaw, e=Math.atan2(Math.sin(a),Math.cos(a)); p.w=Math.max(0,p.w-dt/.45); p.yaw+=e*(1-Math.exp(-dt*4)); p.u+=(p.spot.u-p.u)*(1-Math.exp(-dt*4)); p.v+=(p.spot.v-p.v)*(1-Math.exp(-dt*4)); p.n='stand'; if(Math.abs(e)<.06&&p.w<=0){ p.st=p.spot.sit?'sit':'stand'; p.n=p.st; p.next=2+Math.random()*3; } return; }
      const dx=t[0]-p.u,dz=t[1]-p.v,l=Math.hypot(dx,dz), a=Math.atan2(dx,dz)-p.yaw, e=Math.atan2(Math.sin(a),Math.cos(a)), last=p.path.length===1&&(!p.home||!!p.job); if(l<(last?.10:.30)){ p.path.shift(); return; } p.yaw+=clamp(e,-dt*2.8,dt*2.8); const go=(last?clamp(l*2.2,.35,1):1)*clamp(1.2-Math.abs(e)*1.1,0,1); p.w+=((go>.05?1:0)-p.w)*(1-Math.exp(-dt*6)); const sp=1.0*p.s*go; p.u+=Math.sin(p.yaw)*sp*dt; p.v+=Math.cos(p.yaw)*sp*dt; p.ph=(p.ph+dt*Math.max(.35,go))%1; p.walk=1; return; }
    /* by the fire: mostly at ease, and every so often the hands go out to the flames */
    if((p.next-=dt)<0){ const sit=p.st==='sit', L=sit?[['sit',4],['swarm',2],['slean',4],['srub',.7],['stalk',.9]]:[['stand',3],['lean',4],['warm',2.6],['rub',.8],['talk',.9]], cool=!this.evening(), M=L.filter(x=>x[0]!==p.n&&!(cool&&/warm|rub/.test(x[0]))); let r=M.reduce((a,x)=>a+x[1],0)*Math.random(); for(const [k,w] of M) if((r-=w)<0){ p.n=k; break; } p.next=/talk|rub/.test(p.n)?3+Math.random()*4:/warm/.test(p.n)?9+Math.random()*12:22+Math.random()*34; const q=Math.random(); p.eye=/talk/.test(p.n)||q<.35?(Math.random()<.5&&!Fly.on?'you':this.people[Math.random()*this.people.length|0]):null; }
    /* people stay where they are comfortable: a change of place is rare, and never two close together */ if((p.swap-=dt)<0&&!moving&&this.stays(p)){ p.swap=300+Math.random()*400; for(const q of this.people) if(q!==p) q.swap=Math.max(q.swap,150); const want=this.spots.filter(s=>!!s.sit!==(p.st==='sit')&&!this.people.some(q=>q.spot===s)); if(want.length) this.leave_(p,want[Math.random()*want.length|0]); } },
  /* a figure put straight into its place, without easing */
  /* a significant other is at home here, whatever the hour */
  stays(p){ return this.on||p.sig; },
  snap(p){ const n=p.id[p.n]*268; p.cur.set(p.Q.subarray(n,n+268)); p.mid.set(p.cur); p.y=null; p.fz=null; },
  pose(p,dt){ const W=World,ss=W.ss,{Q,R,cur:c,mid:m}=p; p.br+=dt; let A,B,k,f; const w=(p.st==='walk'||p.st==='greet')&&!(p.up>0)?p.w:0; const st=p.id[p.st==='walk'?'stand':p.n]*268; { const t=p.ph*12; A=p.id['w'+(t|0)]*268; B=p.id['w'+((t|0)+1)%12]*268; f=t-(t|0); } k=lerp(p.st==='walk'?7:5,22,w); const e=1-Math.exp(-dt*k); for(let i=0;i<67;i++){ const o=i*4; let x=Q[st+o],y=Q[st+o+1],z=Q[st+o+2],q=Q[st+o+3]; if(w>0){ let ax=Q[A+o],ay=Q[A+o+1],az=Q[A+o+2],aw=Q[A+o+3],g=ax*Q[B+o]+ay*Q[B+o+1]+az*Q[B+o+2]+aw*Q[B+o+3]<0?-f:f; ax=ax*(1-f)+Q[B+o]*g; ay=ay*(1-f)+Q[B+o+1]*g; az=az*(1-f)+Q[B+o+2]*g; aw=aw*(1-f)+Q[B+o+3]*g; g=x*ax+y*ay+z*az+q*aw<0?-w:w; x=x*(1-w)+ax*g; y=y*(1-w)+ay*g; z=z*(1-w)+az*g; q=q*(1-w)+aw*g; }
        for(const h of [m,c]){ const s=x*h[o]+y*h[o+1]+z*h[o+2]+q*h[o+3]<0?-e:e; x=h[o]*(1-e)+x*s; y=h[o+1]*(1-e)+y*s; z=h[o+2]*(1-e)+z*s; q=h[o+3]*(1-e)+q*s; const l=1/(Math.hypot(x,y,z,q)||1); x*=l;y*=l;z*=l;q*=l; h[o]=x;h[o+1]=y;h[o+2]=z;h[o+3]=q; } }
    const keep=this._k??=new Float32Array(268); keep.set(c); if(p.open>.01){ /* arms thrown open on the way in */ const O=p.id.open*268; for(const i of this._arms??=Human.bones.map((b,i)=>/^(clavicle|shoulder|upperarm|lowerarm|wrist|metacarpal|finger)/.test(b[0])?i:-1).filter(i=>i>=0)){ const o=i*4; let d=0,l=0; for(let q=0;q<4;q++) d+=c[o+q]*Q[O+o+q]; const g=d<0?-p.open:p.open; for(let q=0;q<4;q++){ c[o+q]=c[o+q]*(1-p.open)+Q[O+o+q]*g; l+=c[o+q]*c[o+q]; } l=1/Math.sqrt(l||1); for(let q=0;q<4;q++) c[o+q]*=l; } } if(p.n==='hug'&&this.hug) this.sway(c,this.hug.t,-1); const nudge=(i,x,y,z)=>{ const o=i*4,ax=c[o],ay=c[o+1],az=c[o+2],aw=c[o+3]; c[o]=ax+aw*x+ay*z-az*y; c[o+1]=ay+aw*y+az*x-ax*z; c[o+2]=az+aw*z+ax*y-ay*x; c[o+3]=aw-ax*x-ay*y-az*z; }, b=Human.bi, S=Math.sin, br=S(p.br*1.5), calm=1-w; nudge(b.spine04,-.006*br*calm,.006*S(p.br*.23+p.row)*calm,.006*S(p.br*.31+p.row)*calm); nudge(b.spine02,-.008*br*calm,0,0); nudge(b.neck01,.008*br*calm,0,0);
    if(/rub/.test(p.n)&&calm>.5){ const q=S(p.br*13)*.055; nudge(b['lowerarm01.L'],q,0,0); nudge(b['lowerarm01.R'],-q,0,0); } if(/talk/.test(p.n)){ const q=S(p.br*4.1)*.05+S(p.br*6.7)*.03; nudge(b['lowerarm01.R'],q,0,q*.6); nudge(b['wrist.R'],q*1.4,0,0); } if(/warm/.test(p.n)){ nudge(b['wrist.L'],.03*S(p.br*1.1),0,0); nudge(b['wrist.R'],.03*S(p.br*1.3+1),0,0); }
    { /* eyes on the fire, on a friend, or on you */ let y=0,x=0; if(calm>.5&&p.eye&&p.n!=='hug'){ let u,v,h=1.5; if(p.eye==='you'){ const o=Camp.now,dx=W.pos.x-o.x,dz=W.pos.z-o.z,a=Math.cos(o.rot),s=Math.sin(o.rot); u=dx*a-dz*s; v=dx*s+dz*a; if(Camp.bed||Math.hypot(u,v)>7) u=undefined; h=Camp.seat?1.1:1.55; } else if(p.eye!==p&&p.eye.st!=='away'){ u=p.eye.u; v=p.eye.v; h=p.eye.st==='sit'?1.1:1.55; } if(u!==undefined){ const dx=u-p.u,dz=v-p.v,a=Math.atan2(dx,dz)-p.yaw; y=Math.atan2(Math.sin(a),Math.cos(a)); if(Math.abs(y)>1.7) y=0; else { x=-clamp((h-(p.st==='sit'?1.1:1.55))/Math.max(.8,Math.hypot(dx,dz)),-.4,.4)-.16; y=clamp(y,-1.15,1.15); } } } y+=.05*S(p.br*.41+p.row*2)*calm; const q=1-Math.exp(-dt*3.2); p.look[0]+=(y-p.look[0])*q; p.look[1]+=(x-p.look[1])*q; for(const [n,g] of [['spine01',.10],['neck01',.15],['neck02',.17],['neck03',.18],['head',.40]]) nudge(b[n],p.look[1]*g*.5,p.look[0]*g*.5,0); }
    Lodge.chain(p,0,0,0); const {G,P,J}=p,[fl,fr]=p.foot, ank=J[fl*3+1]-p.low; /* feet stay where they are planted; walking, the hips lead */ const mx=(P[fl*3]+P[fr*3])/2,mz=(P[fl*3+2]+P[fr*3+2])/2,my=Math.min(P[fl*3+1],P[fr*3+1]); const hy=R[p.id.w0*3+1], rx=lerp(-mx,0,w), rz=lerp(-mz,0,w), ry=lerp(ank-my,hy-.012+.014*Math.cos(p.ph*Math.PI*4+2.2),w); for(let i=0;i<67;i++){ P[i*3]+=rx; P[i*3+1]+=ry; P[i*3+2]+=rz; } Lodge.touch(p,p.k); c.set(keep);
    { const o=Camp.now,[x,z]=Camp.at(o,p.u,p.v),y=W.ground(x,z)-o.y; p.y=p.y===null?y:p.y+(y-p.y)*(1-Math.exp(-dt*9)); }
    const cy=Math.cos(p.yaw),sy=Math.sin(p.yaw),D=this.pal.image.data; for(let i=0;i<67;i++){ const o=i*4,x=G[o],y=G[o+1],z=G[o+2],q=G[o+3], r=[1-2*(y*y+z*z),2*(x*y-z*q),2*(x*z+y*q),2*(x*y+z*q),1-2*(x*x+z*z),2*(y*z-x*q),2*(x*z-y*q),2*(y*z+x*q),1-2*(x*x+y*y)],j=i*3,T=[0,1,2].map(a=>P[j+a]-(r[a*3]*J[j]+r[a*3+1]*J[j+1]+r[a*3+2]*J[j+2])),n=(p.row*201+j)*4; for(let a=0;a<3;a++){ D[n+a]=r[a]*cy+r[6+a]*sy; D[n+4+a]=r[3+a]; D[n+8+a]=-r[a]*sy+r[6+a]*cy; } D[n+3]=T[0]*cy+T[2]*sy+p.u; D[n+7]=T[1]+p.y; D[n+11]=-T[0]*sy+T[2]*cy+p.v; }
    const U=p.press.material.uniforms; U.uAt.value.set(p.u,p.v,1.8,1.8); U.uC.value.forEach((v,i)=>v.set(p.k[i*3]*cy+p.k[i*3+2]*sy+p.u,Math.max(0,p.k[i*3+1]-.02),-p.k[i*3]*sy+p.k[i*3+2]*cy+p.v,p.tips[i][4])); }
};
/* ============================================================
   BED: lying down in the sleeping bag or the hammock, with the quilt drawn over whoever is in it
   ============================================================ */
Object.assign(Camp,{
  bed:null, lids:0,
  /* close enough to climb in? */
  bedside(){ const k=this.want.shelter,m=this.parts[k]; if(!m||m.userData.g<1||this.bed||this.seat||Fly.on) return false; const a=m.userData.at,dx=World.pos.x-a.x,dz=World.pos.z-a.z,c=Math.cos(a.w),s=Math.sin(a.w),u=dx*c-dz*s,v=dx*s+dz*c; return k==='tent'?Math.hypot(u,v-1.55)<1.05:k!=='hammock'?Math.hypot(Math.max(0,Math.abs(u)-.4),Math.max(0,Math.abs(v)-.95))<.95:Math.hypot(Math.max(0,Math.abs(u)-.9),v)<1.25; },
  LIE:s=>{ const b=f=>({L:f(1),R:f(-1)}); return { tent:{free:1,hip:[0,.10,0],pel:[-90,0,0],sp:[2,0,0],hd:[12,0,0],arm:b(k=>({t:[k*.14,.265,-.16],pole:[k*1,-.35,.1],fd:[-k*.9,.05,.25],pn:[0,-1,0],curl:.3})),leg:b(k=>({t:[k*.11,.09,.84],toe:[k*.45,1,.18],up:[0,.18,-1],pole:[k*.25,1,0]}))}, hammock:{free:1,hip:[0,.10,0],pel:[-80,0,0],sp:[27,0,0],hd:[8,0,0],arm:b(k=>({t:[k*.12,.31,-.12],pole:[k*1,-.5,.1],fd:[-k*.9,.05,.25],pn:[0,-1,0],curl:.3})),leg:b(k=>({t:[k*.07,.30,.78],toe:[k*.3,1,-.1],up:[0,-.1,-1],pole:[k*.15,1,0]}))} }; },
  async turnIn(){ const k=this.want.shelter,W=World,v=$('#veil'), at=this.parts[k]?.userData.at, who=at&&Net.near(at.x,at.z,1.4,2); if(who){ UI.toast(who.name+' is already in there'); return; } if(this.bed||W.busy||W.cine||!this.parts[k]) return; W.busy=1; this.stand(); Lodge.off(); Move.stick.mag=0; $('#veilT').textContent=Gear.NAME[k][1]; $('#veil i').style.width='100%'; v.classList.add('on'); await new Promise(q=>setTimeout(q,560)); try{ for(let i=0;i<200&&(UI.busy||Object.keys(UI.flags).length||Glide.on);i++) await new Promise(q=>setTimeout(q,30)); this.suited=1; UI.changed(['shoes'],false); for(let i=0;i<400&&(!i||UI.busy||Object.keys(UI.flags).length);i++) await new Promise(q=>setTimeout(q,25)); this.lie(k); await new Promise(q=>setTimeout(q,260)); }catch(e){ console.warn('bed',e); this.bed=null; }finally{ v.classList.remove('on'); W.busy=0; } },
  lie(k0){ const k=k0==='hammock'?'hammock':'tent', bx=k0==='tent'?-.30:0; const W=World,H=Human,K=Char.k,s=(Char.H||1.7)/1.7,m=this.parts[k0],a=m.userData.at,B=Yoga.custom(this.LIE(s),null),n=B.id[k]*268, p={Q:B.Q,R:B.R,J:B.J,cur:new Float32Array(268),rest:B.Q.slice(n,n+268),G:new Float32Array(268),P:new Float32Array(201),par:Pack.H.bones.map(x=>x[1])}; p.cur.set(p.rest); Lodge.chain(p,B.R[B.id[k]*3],B.R[B.id[k]*3+1],B.R[B.id[k]*3+2]); const hx=p.P[0],hz=p.P[2];
    /* where every part of the body is, lying there */ const pts=[],M=H.bones.map((b,i)=>{ const o=i*4,x=p.G[o],y=p.G[o+1],z=p.G[o+2],w=p.G[o+3],r=[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)],j=H.J[i]; return [0,1,2].map(q=>[r[q*3]*K,r[q*3+1]*K,r[q*3+2]*K,p.P[i*3+q]-(r[q*3]*j[0]+r[q*3+1]*j[1]+r[q*3+2]*j[2])*K]); }); for(let q=0;q<13380;q+=2){ const X=H.R[q*3],Y=H.R[q*3+1],Z=H.R[q*3+2],o=[0,0,0]; for(let j=0;j<4;j++){ const w=H.sw[j*H.NV+q]/255; if(w) for(let c=0;c<3;c++){ const e=M[H.si[j*H.NV+q]][c]; o[c]+=w*(e[0]*X+e[1]*Y+e[2]*Z+e[3]); } } pts.push(o); }
    const hang=k==='hammock', head=p.P[H.bi.head*3+2]-hz, z0=(hang?-.99:-.80)-(head-.07*s)*1, F=hang?m.userData.cy:()=>k0==='tent'?.105:.075, long=q=>hang?z0+(q[2]-hz):0; let lift=-1e9; for(const q of pts) lift=Math.max(lift,F(z0+q[2]-hz)+.012-q[1]);
    const lx=hang?z0:bx, lz=hang?0:z0, c=Math.cos(a.w),d=Math.sin(a.w), face=a.w+(hang?Math.PI/2:0); const x=a.x+lx*c+lz*d,z=a.z-lx*d+lz*c; this.home=[W.pos.x,W.pos.z,Move.face,Cam.t.d];
    const inv=H.BM.map(M=>new THREE.Matrix4().set(M[0],M[1],M[2],M[3],M[4],M[5],M[6],M[7],M[8],M[9],M[10],M[11],0,0,0,1).invert()); this.bed={k:k0,pose:k,bx,p,inv,face,x,z,hx,hz,y:a.y+lift,t:0,st:'in',s,head,h0:W.hour,B}; W.pos.x=x; W.pos.z=z; W.gy=W.floor(x,z); W.go=null; Move.face=Move.to=face; Move.m=0; this.remake(k0); this.quilt(k0,pts.map(q=>[q[0]-hx,q[1]+lift,q[2]-hz]),z0);
    Object.assign(Cam.t,hang?{th:a.w+.30,ph:.30,d:1.45}:k0==='tent'?{th:a.w+.16,ph:.46,d:1.42}:k0==='bivy'?{th:a.w+.5,ph:.72,d:1.55}:{th:a.w+.55,ph:.55,d:1.75}); this.th0=Cam.t.th; Cam.th=Cam.t.th; Cam.ph=Cam.t.ph; Cam.d=Cam.t.d; W.near_=undefined; W.side=0; W.layLand(); Stage.cut=1; },
  /* the shelter is shaped again without its own bedding while somebody lies in it */
  remake(k){ const o=this.now,old=this.parts[k]; if(!old||!o) return; const at=old.userData.at.clone(), m=this.make(k,o); m.userData.at.copy(at); m.userData.g=1; m.userData.uG.value=1; World.group.remove(old); old.traverse(q=>q.geometry?.dispose()); this.parts[k]=m; World.group.add(m); },
  quilt(k,pts,z0){ const hang=k==='hammock',N=54,M=28,bx=this.bed.bx, y0=k==='tent'?.10:.07, BG=Gear.rgb(this.look().bag), W=hang?.33:k==='bivy'?.37:.47,g=this.mesh(),s=this.bed.s, a0=-.27*s, a1=1.04*s, f=this.parts[k].userData, Y=new Float32Array((N+1)*(M+1)), at=(i,j)=>i*(M+1)+j, base=(i,j)=>{ const c=(j/M*2-1),A=z0+a0+(a1-a0)*i/N; return hang?f.cy(A)+f.rise(A)*Math.pow(Math.abs(c),2.2)*.9+.022:y0-.055*Math.pow(Math.abs(c),6); }; for(let i=0;i<=N;i++) for(let j=0;j<=M;j++) Y[at(i,j)]=base(i,j); for(const [x,y,z] of pts){ const i=Math.round((z-a0)/(a1-a0)*N),j=Math.round((x/W+1)/2*M); for(let p=-1;p<=1;p++) for(let q=-1;q<=1;q++){ const I=i+p,J=j+q; if(I<0||J<0||I>N||J>M) continue; Y[at(I,J)]=Math.max(Y[at(I,J)],y+.030); } } /* cloth spans the dips between legs and arms */ for(let it=0;it<9;it++){ const Z=Y.slice(); for(let i=1;i<N;i++) for(let j=1;j<M;j++){ const v=(Z[at(i-1,j)]+Z[at(i+1,j)]+Z[at(i,j-1)]*1.5+Z[at(i,j+1)]*1.5)/5; Y[at(i,j)]=Math.max(Z[at(i,j)]*.55+v*.45,it<6?Z[at(i,j)]:0,v); } for(let j=0;j<=M;j++){ Y[at(0,j)]=Math.max(Y[at(0,j)],Y[at(1,j)]-.012); Y[at(N,j)]=Math.min(Y[at(N,j)],Math.max(base(N,j),Y[at(N-1,j)]-.05)); } }
    /* tucked in along the sides and under the feet */ for(let i=0;i<=N;i++) for(let j=0;j<=M;j++){ const q=Math.min(Math.min(j,M-j)/4,(N-i)/4), e=q>=1?1:q*q*(3-2*q); Y[at(i,j)]=lerp(base(i,j)-(hang?.0:.02),Y[at(i,j)],e); }
    const smp=(u,v)=>{ const x=u*N,y=v*M,i=Math.min(N-1,x|0),j=Math.min(M-1,y|0),p=x-i,q=y-j; return lerp(lerp(Y[at(i,j)],Y[at(i,j+1)],q),lerp(Y[at(i+1,j)],Y[at(i+1,j+1)],q),p); }; const col=BG||(hang?[.58,.26,.16]:[.20,.42,.55]); this.sheet(g,(u,v)=>{ const A=a0+(a1-a0)*u,x=(v*2-1)*W, y=smp(u,v)+.012*Math.pow(Math.abs(Math.sin(u*(hang?26:32))),.6)*Math.sin(Math.PI*v); return hang?[z0+A,y,-x]:[bx+x,y,z0+A]; },92,40,6,(u,v)=>u<.045?col.map(c=>c*1.35+.05):col,null,hang?2.4:.8,hang?1:2); const m=this.done(g),q=m.userData; q.at.copy(f.at); q.g=1; q.uG.value=1; this.parts.quilt=m; World.group.add(m); },
  /* out again, beside the bed */
  out(){ const b=this.bed; if(!b) return; this.bed=null; this.lids=0; if(this.suited){ this.suited=0; UI.changed(['shoes'],false); } const q=this.parts.quilt; if(q){ World.group.remove(q); q.geometry.dispose(); delete this.parts.quilt; } this.remake(b.k); const m=this.parts[b.k],a=m?.userData.at,W=World; if(a){ const v=b.k==='tent'?1.75:b.k==='hammock'?.95:0,u=b.k==='bivy'||b.k==='cowboy'?1.0:0,c=Math.cos(a.w),s=Math.sin(a.w); W.pos.x=a.x+v*s+u*c; W.pos.z=a.z+v*c-u*s; Move.face=Move.to=a.w; } Move.m=0; W.gy=W.floor(W.pos.x,W.pos.z); W.go=null; W.near_=undefined; Object.assign(Cam.t,{ph:.16,d:Math.max(3.4,this.home?.[3]||4)}); if(a){ Cam.t.th=a.w+.75; Cam.th=Cam.t.th; Cam.ph=.16; Cam.d=Cam.t.d; } this.act=-1; Stage.cut=1; W.keep(); },
  async getUp(){ const b=this.bed,W=World,v=$('#veil'); if(!b||W.busy) return; W.busy=1; Move.stick.mag=0; $('#veilT').textContent=b.st==='up'?'Good morning':'Getting up'; $('#veil i').style.width='100%'; v.classList.add('on'); await new Promise(q=>setTimeout(q,520)); try{ this.out(); await new Promise(q=>setTimeout(q,260)); }finally{ v.classList.remove('on'); W.busy=0; } },
  rest(dt){ const b=this.bed,W=World; if(!b) return; b.t+=dt; W.pos.x=b.x; W.pos.z=b.z; Move.face=Move.to=b.face; const h=W.hour, night=h>=18.2||h<5.2; if(b.st==='in'&&b.t>3.2){ b.st='sleep'; b.night=night; b.left=night?(h<12?6.6-h:30.6-h):2; b.t=0; b.v=0; } if(b.st==='sleep'){ const top=b.night?1.15:.45; b.v+=(Math.min(top,Math.max(.08,b.left*.9))-b.v)*(1-Math.exp(-dt*.9)); const k=Math.min(b.left,b.v*dt); if(Net.on&&Net.peers.size){ if(!b.told){ b.told=1; UI.toast('Time keeps its own pace while friends are playing'); } } else if(b.t>1.2){ W.hour=(W.hour+k)%24; b.left-=k; } if(b.left<.02){ b.st='up'; b.t=0; UI.toast(b.night?'Good morning. You slept until sunrise':'You dozed for a couple of hours'); W.keep(); } }
    const shut=b.st==='sleep'?1:b.st==='up'?0:Math.max(0,(b.t-2.2)/.9); this.lids+=(clamp(shut,0,1)-this.lids)*(1-Math.exp(-dt*(b.st==='up'?1.6:3))); const a=Cam.t.th-this.th0,e=Math.atan2(Math.sin(a),Math.cos(a)),m=b.k==='tent'?(Cam.t.d>1.55?.10:.42):b.k==='cowboy'?3.2:1.15; Cam.t.th=this.th0+clamp(e,-m,m); Cam.t.d=clamp(Cam.t.d,1.0,b.k==='tent'?3.0:b.k==='hammock'?2.6:3.6); Cam.t.ph=clamp(Cam.t.ph,.08,b.k==='tent'?(Cam.t.d>1.6?.26:.50):b.k==='hammock'?.42:1.1); },
  aim(t){ const b=this.bed; if(!b) return; const z=b.head*.45,c=Math.cos(b.face),s=Math.sin(b.face); t.x=z*s; t.z=z*c; t.y=b.y-World.gy+.18; },
  /* hand the lying pose to the skeleton that draws the character */
  wear(out,dt){ const b=this.bed; if(!b) return; const p=b.p,c=p.cur,H=Human,k=Char.k,t=b.w_=(b.w_||0)+dt,S=Math.sin; c.set(p.rest); const nudge=(n,x,y,z)=>{ const o=H.bi[n]*4,ax=c[o],ay=c[o+1],az=c[o+2],aw=c[o+3]; c[o]=ax+aw*x+ay*z-az*y; c[o+1]=ay+aw*y+az*x-ax*z; c[o+2]=az+aw*z+ax*y-ay*x; c[o+3]=aw-ax*x-ay*y-az*z; }; nudge('spine02',-.007*S(t*1.15),0,0); nudge('neck01',.006*S(t*1.15),0,0); nudge('head',0,.10*this.lids+.03*S(t*.21),.05*this.lids); Lodge.chain(p,b.B.R[b.B.id[b.pose]*3]-b.hx,b.B.R[b.B.id[b.pose]*3+1],b.B.R[b.B.id[b.pose]*3+2]-b.hz);
    const hy=b.y-World.gy-Stage.char.position.y,ix=Glide.map(),A=this._A??=new THREE.Matrix4(),q=this._Q??=new THREE.Quaternion(); for(let i=0;i<Idle.N;i++){ const n=ix[i],o=n*4,j=H.J[n]; q.set(p.G[o],p.G[o+1],p.G[o+2],p.G[o+3]); A.makeRotationFromQuaternion(q); const e=A.elements,x=p.P[n*3]/k,y=(p.P[n*3+1]+hy)/k,z=p.P[n*3+2]/k; e[12]=x-(e[0]*j[0]+e[4]*j[1]+e[8]*j[2]); e[13]=y-(e[1]*j[0]+e[5]*j[1]+e[9]*j[2]); e[14]=z-(e[2]*j[0]+e[6]*j[1]+e[10]*j[2]); A.multiply(b.inv[n]); out[i].copy(A); } }
});
/* ============================================================
   HUG: someone who loves you has seen you come back. They get up, hurry over with open arms and hold you, and you
   hold them. Both bodies are measured, so arms reach round whoever is there.
   Once for every time you have been away; walking off lets go.
   ============================================================ */
Object.assign(Mates,{
  hug:null,
  /* both hold each other the same way: right arm over the shoulder, left arm round the ribs. D: how far apart they stand; o: the other's back, shoulder and height, in metres; s: own size */
  HOLD(s,D,o){ const X=.075, foot=f=>({L:f(1),R:f(-1)}), feet=foot(k=>({t:[k*.10+(k<0?.0:.01),.085,k*.035],toe:[k*.25,0,1],up:[0,1,0],pole:[k*.18,0,1]})), q=v=>v.map(x=>x/s), base={hip:[0,'s',0],pel:[2,0,0],leg:feet}; const zb=D+o.back-.045;
    return { open:{...base,sp:[2,0,0],hd:[-4,0,0],arm:foot(k=>({t:[k*.52,1.16,.34],pole:[k*.5,-1,-.4],fd:[k*.55,.25,1],pn:[-k*.8,.45,.5],curl:.12}))},
      hug:{...base,sp:[9,-3,2],hd:[4,-16,9],arm:{ R:{t:q([X-.085,Math.min(o.sh*.95,1.50*s),zb]),pole:[-.55,.55,.1],fd:[.75,-.55,-.10],pn:[-.10,-.05,-1],curl:.26}, L:{t:q([X+.03,Math.min(o.sh*.80,1.22*s),zb]),pole:[1,-.35,.1],fd:[-1,.12,-.12],pn:[.12,0,-1],curl:.26} }} }; },
  /* front and back of a chest, measured from the hips */
  chest(n,at,H,z0){ let f=.05,b=.05; for(let i=0;i<n;i++){ const p=at(i); if(!p||p[1]<H*.66||p[1]>H*.80||Math.abs(p[0])>.10) continue; f=Math.max(f,p[2]-z0); b=Math.max(b,z0-p[2]); } return [Math.min(f,.40),Math.min(b,.35)]; },
  sized(p){ if(p.ch) return p.ch; const g=p.mesh.geometry.getAttribute('pos_'),sc=g.normalized?2.4:2.4/32767, k=g.normalized?32767:1, j=Human.bi['upperleg01.L']*3; return p.ch=this.chest(g.count,i=>{ const w=g.getW(i)*k; return w>1.5&&w<2.5?null:[g.getX(i)*sc,g.getY(i)*sc-p.low,g.getZ(i)*sc]; },p.h,p.J[j+2]); },
  /* you, in camp directions */
  you(){ const o=Camp.now,W=World,dx=W.pos.x-o.x,dz=W.pos.z-o.z,a=Math.cos(o.rot),b=Math.sin(o.rot); return [dx*a-dz*b,dx*b+dz*a]; },
  free(){ return !Fly.on&&!Camp.seat&&!Camp.bed&&!Lodge.me&&!World.cine&&!World.busy; },
  /* time to run over? */
  spy(p,dt){ if(!p.sig) return false; const [u,v]=this.you(), d=Math.hypot(u-p.u,v-p.v); if(d>26) p.miss=true; if(!p.miss||this.hug||p.home||p.job||!/^(sit|stand|walk)$/.test(p.st)||d>9||!this.free()||p.st==='walk'&&p.up>0) return false;
    p.miss=false; const up=p.st!=='walk', from=p.spot; p.back=from; p.path=[]; const r0=Math.hypot(p.u,p.v), f0=Math.atan2(p.u,p.v), f1=Math.atan2(u,v), turn=(a,b)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a)); let f=f0; if(from?.sit&&up){ if(Math.hypot(u,v)>1.7){ this.arc(p.path,f0,from.gap,.98); p.path.push(this.at(from.gap,2.0)); f=from.gap; } }
    /* round the fire, never through it */ const cu=u-Math.sin(f)*2,cv=v-Math.cos(f)*2, t=clamp(-(Math.sin(f)*2*cu+Math.cos(f)*2*cv)/(cu*cu+cv*cv||1),0,1), near=Math.hypot(Math.sin(f)*2+cu*t,Math.cos(f)*2+cv*t); if((r0<2.4||Math.hypot(u,v)<2.4)&&near<1.5) this.arc(p.path,f,turn(f,f1),1.95);
    this.hug={p,t:0,go:0,w:0,on:false}; p.st='greet'; p.up=up?(from?.sit?.75:.15):0; p.n='stand'; p.eye='you'; p.open=0; p.press.visible=true; UI.toast(p.name+' has missed you'); return true; },
  /* the hold is shaped for these two */
  fit2(h){ const p=h.p,H=Human,K=Char.k,jl=H.bi['upperleg01.L']; let lo=1e9; for(let i=0;i<13380;i+=3) lo=Math.min(lo,H.R[i*3+1]); const me=this.chest(13380,i=>[H.R[i*3]*K,(H.R[i*3+1]-lo)*K,H.R[i*3+2]*K],Char.H,H.J[jl][2]*K), it=this.sized(p), sh=(J,low)=>J-low; h.D=clamp(me[0]+it[0]+.055,.26,.62); const js=H.bi['upperarm01.L'];
    const mine={back:me[1],sh:(H.J[js][1]-lo)*K,h:Char.H}, its={back:it[1],sh:p.J[js*3+1]-p.low,h:p.h}; const A=Yoga.custom(this.HOLD(p.s,h.D,mine),{J:p.J,h:p.h,low:p.low}), B=Yoga.custom(this.HOLD(Char.H/1.7,h.D,its),null); for(const n of ['open','hug']){ const a=A.id[n]; p.Q.set(A.Q.subarray(a*268,a*268+268),p.id[n]*268); for(let q=0;q<3;q++) p.R[p.id[n]*3+q]=A.R[a*3+q]; }
    h.B=B; h.me={Q:B.Q,R:B.R,J:B.J,cur:new Float32Array(268),G:new Float32Array(268),P:new Float32Array(201),par:Pack.H.bones.map(x=>x[1])}; h.inv=H.BM.map(M=>new THREE.Matrix4().set(M[0],M[1],M[2],M[3],M[4],M[5],M[6],M[7],M[8],M[9],M[10],M[11],0,0,0,1).invert()); },
  /* only my own arms: the other body belongs to another player */
  fitMe(h,p){ const H=Human,K=Char.k,jl=H.bi['upperleg01.L'],js=H.bi['upperarm01.L']; let lo=1e9; for(let i=0;i<13380;i+=3) lo=Math.min(lo,H.R[i*3+1]); const me=this.chest(13380,i=>[H.R[i*3]*K,(H.R[i*3+1]-lo)*K,H.R[i*3+2]*K],Char.H,H.J[jl][2]*K), it=this.sized(p); h.D??=clamp(me[0]+it[0]+.055,.26,.62); const B=Yoga.custom(this.HOLD(Char.H/1.7,h.D,{back:it[1],sh:p.J[js*3+1]-p.low,h:p.h}),null);
    h.B=B; h.me={Q:B.Q,R:B.R,J:B.J,cur:new Float32Array(268),G:new Float32Array(268),P:new Float32Array(201),par:Pack.H.bones.map(x=>x[1])}; h.inv=H.BM.map(M=>new THREE.Matrix4().set(M[0],M[1],M[2],M[3],M[4],M[5],M[6],M[7],M[8],M[9],M[10],M[11],0,0,0,1).invert()); },
  letGo(h){ const p=h.p; h.off=1; p.st='walk'; p.up=.7; p.n='stand'; p.w=0; const to=p.back; p.spot=null; const f=Math.atan2(p.u,p.v), Q=[]; const g=to?(to.sit?to.gap:Math.atan2(to.u,to.v)):p.way[0], g1=f+Math.atan2(Math.sin(g-f),Math.cos(g-f)); Q.push(this.at(f,2.22)); this.arc(Q,f,g1,2.22); if(to){ if(to.sit){ Q.push(this.at(to.gap,.98)); this.arc(Q,to.gap,to.gap+Math.atan2(Math.sin(Math.atan2(to.u,to.v)-to.gap),Math.cos(Math.atan2(to.u,to.v)-to.gap)),.98); } Q.push([to.u,to.v]); } p.path=Q; p.spot=to; if(!to) p.st='walk'; },
  greet(p,dt){ const h=this.hug, o=Camp.now; if(!h||h.p!==p){ p.st='stand'; return; } h.go+=dt; const [u,v]=this.you(), dx=u-p.u,dz=v-p.v,d=Math.hypot(dx,dz);
    if(!h.on){ if(!this.free()||h.go>16||d>16){ this.letGo(h); this.hug=null; p.miss=d>16; return; } if(p.up>0){ p.up-=dt; const a=Math.atan2(dx,dz)-p.yaw,e=Math.atan2(Math.sin(a),Math.cos(a)); if(p.up<.3) p.yaw+=clamp(e,-dt*4,dt*4); return; }
      if(!h.B) this.fit2(h); const t=p.path[0]||[u,v], ex=t[0]-p.u,ez=t[1]-p.v,l=Math.hypot(ex,ez), a=Math.atan2(ex,ez)-p.yaw,e=Math.atan2(Math.sin(a),Math.cos(a)); if(p.path.length&&(l<.45||d<1.6&&Math.hypot(p.u,p.v)>1.2)){ p.path.shift(); return; } p.yaw+=clamp(e,-dt*4.5,dt*4.5); const gap=p.path.length?9:d-h.D, still=Move.m<.25;
      const sp=1.95*p.s*clamp(gap*1.9,0,1)*clamp(1.25-Math.abs(e)*1.1,0,1), m=Math.min(sp*dt,Math.max(0,p.path.length?l:d-h.D)); p.w+=((sp>.12?1:0)-p.w)*(1-Math.exp(-dt*8)); p.u+=Math.sin(p.yaw)*m; p.v+=Math.cos(p.yaw)*m; p.ph=(p.ph+dt*Math.max(.4,sp/(p.s*1.12)))%1; p.open+=((d<2.7&&!p.path.length?1:0)-p.open)*(1-Math.exp(-dt*5));
      if(d<h.D+.42&&still&&!p.path.length&&Math.abs(e)<.6){ h.on=true; h.t=0; h.th=Math.atan2(p.u-u,p.v-v)+o.rot; } return; }
    /* holding on */
    h.t+=dt; const T=4.6, leave=h.t>T||h.t>1.1&&(Move.m>.3||!this.free()); if(leave&&!h.out) h.out=1; const f=Move.face, e=Math.atan2(Math.sin(h.th-f),Math.cos(h.th-f)); if(!h.out){ Move.face=Move.to=f+e*(1-Math.exp(-dt*9)); } h.w=clamp(h.w+(h.out?-dt/.55:dt/.42),0,1);
    const F=h.th-o.rot, q=1-Math.exp(-dt*9), X=.075; if(!h.out){ p.u+=(u+Math.sin(F)*h.D+Math.cos(F)*X-p.u)*q; p.v+=(v+Math.cos(F)*h.D-Math.sin(F)*X-p.v)*q; const y=F+Math.PI-p.yaw; p.yaw+=Math.atan2(Math.sin(y),Math.cos(y))*q; } p.w+=(0-p.w)*q; p.n='hug'; p.open=Math.max(0,p.open-dt/.35);
    if(h.out&&h.w<=0){ this.hug=null; p.open=0; this.letGo(h); } },
  /* your own arms */
  wear(out,dt){ const h=this.hug; if(!h||!h.on||!h.me) return; const m=h.me,H=Human,k=Char.k,c=m.cur,S=Math.sin,w=h.w*h.w*(3-2*h.w), a=h.B.id.open*268,b=h.B.id.hug*268, f=World.ss(.25,1,h.w); for(let i=0;i<67;i++){ const o=i*4; let d=0; for(let q=0;q<4;q++) d+=m.Q[a+o+q]*m.Q[b+o+q]; const g=d<0?-f:f; let l=0; for(let q=0;q<4;q++){ c[o+q]=m.Q[a+o+q]*(1-f)+m.Q[b+o+q]*g; l+=c[o+q]*c[o+q]; } l=1/Math.sqrt(l||1); for(let q=0;q<4;q++) c[o+q]*=l; }
    this.sway(c,h.t,1); const r=h.B.id.hug*3; Lodge.chain(m,m.R[r],m.R[r+1],m.R[r+2]); const fl=H.bi['foot.L']*3,fr=H.bi['foot.R']*3,mx=(m.P[fl]+m.P[fr])/2,mz=(m.P[fl+2]+m.P[fr+2])/2; const ix=Glide.map(),A=this._A??=new THREE.Matrix4(),q=this._q??=new THREE.Quaternion(); /* stand as high as you already do */ let dy=0; { const s=ix.indexOf(H.bi.root),e=out[s<0?0:s].elements,j=H.J[ix[s<0?0:s]],n=ix[s<0?0:s]; dy=e[1]*j[0]+e[5]*j[1]+e[9]*j[2]+e[13]-m.P[n*3+1]/k; }
    for(let i=0;i<Idle.N;i++){ const n=ix[i],o=n*4,j=H.J[n]; q.set(m.G[o],m.G[o+1],m.G[o+2],m.G[o+3]); A.makeRotationFromQuaternion(q); const e=A.elements,x=(m.P[n*3]-mx)/k,y=m.P[n*3+1]/k+dy,z=(m.P[n*3+2]-mz)/k; e[12]=x-(e[0]*j[0]+e[4]*j[1]+e[8]*j[2]); e[13]=y-(e[1]*j[0]+e[5]*j[1]+e[9]*j[2]); e[14]=z-(e[2]*j[0]+e[6]*j[1]+e[10]*j[2]); A.multiply(h.inv[n]); const M=out[i].elements,E=A.elements; for(let v=0;v<16;v++) M[v]+=(E[v]-M[v])*w; } },
  /* a squeeze as they meet, then rocking gently side to side together */
  sway(c,t,sg){ const b=Human.bi, k=Math.min(1,t/.6), r=.045*k*Math.sin(t*2.3)*sg, z=.05*Math.exp(-Math.pow((t-.7)/.28,2))+.035*Math.exp(-Math.pow((t-2.9)/.35,2)); const n=(i,x,y,zz)=>{ const o=i*4,ax=c[o],ay=c[o+1],az=c[o+2],aw=c[o+3]; c[o]=ax+aw*x+ay*zz-az*y; c[o+1]=ay+aw*y+az*x-ax*zz; c[o+2]=az+aw*zz+ax*y-ay*x; c[o+3]=aw-ax*x-ay*y-az*zz; }; n(b.spine04,z*.4,0,r*.5); n(b.spine02,z*.4,0,r*.4); n(b.neck01,-z*.3,0,-r*.3); }
});
/* ============================================================
   GEAR: what a character sleeps in and carries. Chosen in the character builder; the camp uses what they own.
   PALS: friends at the fire put up their own shelters close by.
   ============================================================ */
const Gear={
  KIT:[['tent','Tent','A two-person dome'],['hammock','Hammock','With bug net and tarp'],['bivy','Bivy tent','One low hoop, just your size'],['cowboy','Cowboy camping','A bedroll under the stars']],
  IC:{tent:'M12 4 3 19h18L12 4ZM12 11l-4 8M12 11l4 8',hammock:'M3 5v15M21 5v15M3 9c4 8 14 8 18 0M3 6h18',bivy:'M2 18h20M3 18c0-7 4-10 7-10 5 0 9 5 11 10M8 8.500c2 2 3 6 3 9.500',cowboy:'M3 16h18v3H3v-3ZM4 16c0-2 1-3 3-3h11c2 0 3 1 3 3M18 4l.8 1.700 1.900.2-1.400 1.300.4 1.800-1.700-.9-1.700.9.4-1.800-1.400-1.300 1.900-.2L18 4ZM8 6v.1M12 4v.1',none:'M6 6l12 12M18 6 6 18'},
  own(o=S){ const l=(o.gr_kit||'').split(' ').filter(k=>this.KIT.some(x=>x[0]===k)); return l.length?l:['tent']; },
  rgb(h,k=1){ const m=/^#([0-9a-f]{6})$/i.exec(h||''); if(!m) return null; const n=parseInt(m[1],16); return [n>>16,n>>8&255,n&255].map(v=>Math.min(1,v/255*k)); },
  style(o=S){ return {col:o.gr_col||DEF.gr_col,bag:o.gr_bag||DEF.gr_bag}; },
  view(){ const d=el('div','kit'), draw=()=>{ d.innerHTML=''; const own=this.own(); for(const [k,l,s] of this.KIT){ const b=el('button','',svg(this.IC[k],30)+'<span></span>'); b.type='button'; b.lastChild.textContent=l; b.append(el('small','',s)); b.setAttribute('aria-pressed',own.includes(k)); b.onclick=()=>{ let n=this.own(); if(n.includes(k)){ if(n.length===1){ UI.toast('Carry at least one way to sleep'); return; } n=n.filter(x=>x!==k); } else n=[...n,k]; S.gr_kit=this.KIT.map(x=>x[0]).filter(x=>n.includes(x)).join(' '); UI.changed(['gr_kit'],true); draw(); }; d.append(b); } }; draw(); return d; },
  roll(){ const r=()=>Math.random(), p=a=>a[r()*a.length|0]; const l=this.KIT.map(x=>x[0]).filter(()=>r()<.38); S.gr_kit=(l.length?l:[p(this.KIT)[0]]).join(' '); S.gr_col=p(['#808f66','#b0543a','#3f6f8f','#c79a3a','#5b5f66','#7a4f86','#a8a08c']); S.gr_bag=p(['#336b8c','#8c3a2e','#4d6b3a','#c7862e','#5a3f73','#3a3f47']); },
  NAME:{tent:['Sleep in the tent','Crawling into the sleeping bag'],hammock:['Sleep in the hammock','Climbing into the hammock'],bivy:['Sleep in the bivy','Wriggling into the bivy'],cowboy:['Sleep under the stars','Rolling out under the stars']}
};
const Pals={
  L:[], cols:[], key:null,
  clear(){ for(const q of this.L) if(q.mesh) this.pack(q); this.L=[]; this.cols=[]; this.key=null; if(this.pads0&&Camp.now){ Camp.pads=this.pads0; Camp.bare=this.bare0; Camp.dirt(); } this.pads0=this.bare0=null; },
  of(p){ return this.L.find(q=>q.p===p)||null; },
  pack(q){ World.group.remove(q.mesh); q.mesh.geometry.dispose(); q.mesh=null; },
  /* a level, open place for each friend, a few steps back from the fire and off the paths in */
  plan(){ const o=Camp.now,W=World,D=Math.PI/180; this.clear(); this.key=o; const used=[]; for(const p of Mates.people){ const c=UI.store().find(q=>q.n===p.name); let s={}; try{ s=migrate(JSON.parse(c.s)); }catch(e){} const kit=Gear.own(s), kind=kit[p.row%kit.length], st=Gear.style(s); if(!s.gr_col) st.col=['#808f66','#b0543a','#3f6f8f','#c79a3a','#7a4f86','#5b5f66','#a8a08c','#4d7a6b'][p.row%8]; if(!s.gr_bag) st.bag=['#8c3a2e','#336b8c','#c7862e','#4d6b3a','#3a3f47','#5a3f73','#8c3a2e','#336b8c'][p.row%8]; let best=null; const need=kind==='hammock'?1.9:1.45; for(let i=0;i<46;i++){ const f=(i*137.5+p.row*61)*D, r=4.9+(i%5)*.95, u=Math.sin(f)*r,v=Math.cos(f)*r; const [x,z]=Camp.at(o,u,v); if(Math.hypot(u,v-o.off)<3.6||used.some(q=>Math.hypot(q[0]-x,q[1]-z)<3.3)||!Camp.clear(x,z,need)) continue; if(Mates.ways.some(([a,l])=>{ const t=clamp(u*Math.sin(a)+v*Math.cos(a),0,l); return Math.hypot(u-Math.sin(a)*t,v-Math.cos(a)*t)<need+.5; })) continue; let lo=1e9,hi=-1e9; for(const [a,b] of [[0,0],[1.2,0],[-1.2,0],[0,1.2],[0,-1.2]]){ const y=W.raw(x+a,z+b); lo=Math.min(lo,y); hi=Math.max(hi,y); } const g=(hi-lo)*4+r*.35; if(hi-lo<1.1&&(!best||g<best.g)) best={g,x,z,f:Math.atan2(u,v),r,y:(lo+hi)/2}; } if(!best) continue; used.push([best.x,best.z]); this.L.push({p,kind,st,f:best.f,r:best.r,x:best.x,z:best.z,y:best.y,rot:o.rot+best.f+Math.PI+(p.row%2?.35:-.3),mesh:null,g:0}); }
    if(this.L.length){ this.pads0=Camp.pads; this.bare0=Camp.bare; Camp.pads=[...Camp.pads,...this.L.map(q=>[q.x,q.z,1.5,q.y])]; Camp.bare=[...Camp.bare,...this.L.map(q=>[q.x,q.z,q.kind==='hammock'?2.1:1.7])]; Camp.dirt(); } },
  step(dt){ const M=Mates,o=Camp.now, on=o&&Camp.want.pals!==0&&!Net.on&&Camp.parts.fire; if(!on||this.key&&this.key!==o){ if(this.key) this.clear(); if(!on) return; } const n=Math.min(Cast.max,M.guests.length); if(!this.key){ if(n&&M.people.length>=n&&!M.busy&&M.ways) this.plan(); else return; } this.cols=[]; for(const q of this.L){ const p=q.p, raising=p.st==='build'&&p.job==='up', packing=p.st==='build'&&p.job==='down', here=raising||!packing&&p.st!=='away'&&(!!q.mesh&&!q.gone||p.st==='sit'||p.st==='stand'); if(packing) q.gone=1; if(p.st==='away') q.gone=0; if(!p.home&&p.st!=='build') q.gone=0; if(here&&!q.mesh){ const was=Camp.sty; Camp.sty=q.st; try{ q.mesh=Camp.make(q.kind,{x:q.x,z:q.z,y:q.y,rot:q.rot,off:0,ends:null}); }finally{ Camp.sty=was; } q.mesh.userData.at.set(q.x,q.y,q.z,q.rot); q.g=raising?0:1; World.group.add(q.mesh); } else if(!here&&q.mesh&&(q.g-=dt/(packing?4:.8))<=0) this.pack(q); if(q.mesh){ if(here) q.g=Math.min(1,q.g+dt/(raising?5.5:1.2)); q.mesh.userData.uG.value=q.g; const c=Math.cos(q.rot),s=Math.sin(q.rot); for(const v of q.kind==='hammock'?[]:[-.55,.45]) this.cols.push([q.x+v*s,q.z+v*c,q.kind==='tent'?.9:.42,q.kind==='tent'?1:0]); if(q.kind==='hammock') for(const u of [-.9,0,.9]) this.cols.push([q.x+u*c,q.z-u*s,.38,0]); } } }
};
/* ---- two more ways to sleep */
Object.assign(Camp,{
  /* sty: a friend's colours while their shelter is made; hue: the shared camp's colours when playing together */
  sty:null, hue:null,
  make(k,o){ const m=k==='tent'?this.tent():k==='hammock'?this.hammock(o):k==='bivy'?this.bivy():this.cowboy(); return m; },
  look(){ return this.sty||this.hue||Gear.style(); },
  /* mat, bag and pillow, laid along z with the pillow at the far end */
  bedroll(g,x,y,empty=true,mat=true){ const B=Gear.rgb(this.look().bag)||[.20,.42,.55]; if(mat) this.sheet(g,(a,c)=>[x+(a-.5)*.60,y+.045*Math.pow(Math.sin(Math.PI*Math.min(1,Math.max(0,a))),.3)*(1+.15*Math.cos(c*60)),(c-.5)*1.95-.02],10,60,6,[.62,.55,.38],null,.6,2);
    if(empty) this.sheet(g,(a,c)=>{ const w=.30*(1-.28*c)*Math.pow(Math.sin(Math.PI*Math.min(.99,Math.max(.012,c*.97+.02))),.22), th=(a-.5)*Math.PI; return [x+Math.sin(th)*w,y+.025+Math.cos(th)*.17*(1-.25*c)*(.9+.1*Math.pow(Math.abs(Math.cos(c*42)),.5)),.88-c*1.78]; },22,90,6,B,null,.8,2);
    this.sheet(g,(a,c)=>{ const u=(a-.5)*2,v=(c-.5)*2; return [x+u*.22,y+.055+.10*Math.sqrt(Math.max(0,1-u*u*u*u))*Math.sqrt(Math.max(0,1-v*v*v*v)),-.80+v*.14]; },12,10,6,[.80,.78,.70],null,.4,.3); },
  /* one hoop over the head end, tapering to the feet; the upper part is netting, and unzips */
  bivy(){ const g=this.mesh(), C=Gear.rgb(this.look().col)||[.5,.56,.4], dk=C.map(v=>v*.62), zh=-.52, w=z=>z<zh?lerp(.30,.47,(z+1.12)/(zh+1.12)):lerp(.47,.27,(z-zh)/(1.16-zh)), h=z=>z<zh?.60*Math.pow(clamp((z+1.12)/(zh+1.12),0,1),.62)+.05:lerp(.65,.30,Math.pow((z-zh)/(1.16-zh),.72))*(1-.012*Math.cos(z*30)), P=(a,c)=>{ const z=-1.12+2.28*c, th=(a-.5)*Math.PI, s=Math.sin(th), k=Math.cos(th); return [Math.sign(s)*Math.pow(Math.abs(s),.82)*w(z),.02+Math.pow(Math.max(0,k),.72)*h(z)*(z>1.0?Math.sqrt(Math.max(0,1-Math.pow((z-1.0)/.17,2))):1),z]; }, top=(a,c)=>{ const z=-1.12+2.28*c; return z<-.18&&z>-1.0&&Math.abs(a-.5)<.33; }; const bed=!!this.bed&&this.bed.k==='bivy'&&!this.sty;
    this.sheet(g,P,40,60,0,(a,c)=>Math.abs(a-.5)>.40?dk:Math.abs(c-.265)<.012?dk:C,top,3,3); if(!bed) this.sheet(g,P,40,60,1,[.60,.64,.64],(a,c)=>!top(a,c),3,3); else this.rod(g,[[-.40,.30,-.28],[-.44,.42,-.10],[-.36,.52,.10],[-.10,.58,.12],[.16,.56,.10]],(t,a)=>.035+.010*Math.sin(a*3+t*9),0,0,C,9,16);
    this.sheet(g,(a,c)=>{ const z=-1.10+2.24*c; return [(a-.5)*2*w(z)*.97,.022,z]; },8,20,0,[.17,.18,.18],null,1,2); const hoop=[]; for(let i=0;i<=18;i++){ const q=P(i/18,(zh+1.12)/2.28); hoop.push([q[0]*1.015,q[1]*1.012+.004,q[2]]); } this.rod(g,hoop,.0085,.0085,3,[.80,.42,.12],7,40);
    for(const [x,z] of [[.62,-1.02],[-.62,-1.02],[.42,1.36],[-.42,1.36]]) this.peg(g,x,z,x*.66,.05,z*.92); this.peg(g,0,-1.95,0,h(zh)+.01,zh); this.bedroll(g,0,.028,!bed); return this.done(g); },
  /* a ground sheet, a bedroll and the sky */
  cowboy(){ const g=this.mesh(), C=Gear.rgb(this.look().col)||[.5,.56,.4], bed=!!this.bed&&this.bed.k==='cowboy'&&!this.sty; this.sheet(g,(a,c)=>{ const x=(a-.5)*1.30,z=(c-.5)*2.45, e=Math.min(1,Math.min(a,1-a,c,1-c)*14); return [x+.012*Math.sin(z*7),.014+.012*(1-e)+.006*Math.sin(x*9+z*5)*Math.sin(z*11),z]; },30,50,0,(a,c)=>Math.min(a,1-a)<.022||Math.min(c,1-c)<.014?C.map(v=>v*.6):C,null,3,5); this.bedroll(g,0,.030,!bed);
    /* a hat's worth of company: a pack as a windbreak, a bottle, a little lantern */
    this.sheet(g,(a,c)=>{ const an=a*Math.PI*2,r=.17*Math.pow(Math.sin(Math.PI*Math.min(.995,Math.max(.005,c))),.28); return [.02+(c-.5)*.60,.17+Math.sin(an)*r*.95,-1.14+Math.cos(an)*r*.8]; },20,18,6,(a,c)=>Math.abs(c-.3)<.03||Math.abs(c-.7)<.03?[.13,.13,.12]:C.map(v=>v*.75),null,.8,.8); this.rod(g,[[.50,.03,-.55],[.50,.20,-.55]],.036,.036,3,[.55,.62,.66],12,2); this.rod(g,[[.50,.20,-.55],[.50,.235,-.55]],.018,.018,3,[.12,.12,.12],10,1); return this.done(g); }
});
/* ============================================================
   NET: playing together. One player hosts and the others connect straight to them, browser to browser. A public
   introduction service passes one note each way so the two browsers can find each other, and is then out of it.
   If the host goes, the next player takes over the same code.
   ============================================================ */
const Net={
  on:false, host:false, code:'', me:0, links:new Map(), peers:new Map(), figs:new Map(), wait:new Map(), MAX:8, want:null, sig:null, t:0, seq:0, ICE:[{urls:['stun:stun.l.google.com:19302','stun:stun.cloudflare.com:3478']}],
  SITE:'https://tonyispht.github.io/BornToLive/', BR:null,
  /* ---- the introduction: a named mailbox that passes notes */
  mail(id){ return new Promise((ok,no)=>{ let ws,done=0; const end=e=>{ if(!done){ done=1; clearTimeout(t); no(e); } }; const t=setTimeout(()=>{ end(Error('slow')); try{ ws.close(); }catch(e){} },9000); try{ ws=new WebSocket((window.__mail||'wss://0.peerjs.com/peerjs')+`?key=peerjs&id=${encodeURIComponent(id)}&token=${Math.random().toString(36).slice(2)}&version=1.5.5`); }catch(e){ end(Error('blocked')); return; } const m={ws,on:()=>{},gone:()=>{},send:(type,dst,p)=>{ /* the service only passes on notes written in its own form */ const id='dc_'+Math.random().toString(36).slice(2,12), payload={sdp:{type:type.toLowerCase(),sdp:p.sdp||'v=0\r\n'},type:'data',connectionId:id,browser:p.no?'no-'+p.no:'chrome',...(type==='OFFER'?{label:id,reliable:true,serialization:'json'}:{})}; if(ws.readyState===1) ws.send(JSON.stringify({type,payload,dst})); },close:()=>{ clearInterval(m.beat); m.gone=()=>{}; ws.close(); }};
    ws.onmessage=e=>{ let d; try{ d=JSON.parse(e.data); }catch(_){ return; } if(d.type==='OPEN'){ if(!done){ done=1; clearTimeout(t); m.beat=setInterval(()=>ws.readyState===1&&ws.send('{"type":"HEARTBEAT"}'),5000); ok(m); } } else if(d.type==='ID-TAKEN') end(Error('taken')); else if(d.type==='ERROR'||d.type==='INVALID-KEY') end(Error('refused')); else { const q=d.payload||{}, no=/^no-(\w+)$/.exec(q.browser||''); m.on({type:d.type,src:d.src,payload:{sdp:typeof q.sdp?.sdp==='string'?q.sdp.sdp:'',no:no&&no[1]}}); } }; ws.onerror=()=>end(Error('blocked')); ws.onclose=()=>{ clearInterval(m.beat); end(Error('blocked')); m.gone(); }; }); },
  room:c=>'born-to-live-'+c,
  fresh(){ const A='23456789ABCDEFGHJKLMNPQRSTUVWXYZ', r=crypto.getRandomValues(new Uint8Array(5)); return [...r].map(x=>A[x%32]).join(''); },
  tidy:c=>(c||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,5),
  ice:pc=>new Promise(ok=>{ if(pc.iceGatheringState==='complete') return ok(); const t=setTimeout(ok,2500); pc.addEventListener('icegatheringstatechange',()=>{ if(pc.iceGatheringState==='complete'){ clearTimeout(t); ok(); } }); }),
  /* one connection: a sure channel for news and figures, and a quick one for movement */
  link(pc){ const l={pc,r:null,u:null,id:null,last:performance.now(),born:performance.now(),q:Promise.resolve()}; l.take=ch=>{ ch.binaryType='arraybuffer'; if(ch.label==='r'){ l.r=ch; ch.onmessage=e=>{ l.last=performance.now(); try{ typeof e.data==='string'?this.hear(l,JSON.parse(e.data)):this.piece(l,e.data); }catch(x){ console.warn('net',x); } }; ch.onclose=()=>this.lost(l); } else { l.u=ch; ch.onmessage=e=>{ l.last=performance.now(); this.moved(l,e.data); }; } }; pc.onconnectionstatechange=()=>{ if(/failed|closed/.test(pc.connectionState)) this.lost(l); }; return l; },
  say(l,o){ if(l?.r?.readyState==='open') l.r.send(JSON.stringify(o)); },
  all(o,but){ for(const l of this.links.values()) if(l.id!==null&&l!==but) this.say(l,o); },
  up(o){ this.host?this.all(o):this.say(this.links.get(0),o); },
  /* ---- hosting */
  async open(code){ const m=await this.mail(this.room(code)); this.sig?.close(); this.sig=m; this.host=true; this.code=code; m.on=async d=>{ if(d.type!=='OFFER'||!d.payload?.sdp) return; if(this.peers.size+1>=this.MAX||[...this.links.values()].filter(l=>l.id===null).length>6){ m.send('ANSWER',d.src,{no:'full'}); return; } try{ const pc=new RTCPeerConnection({iceServers:this.ICE}), l=this.link(pc); pc.ondatachannel=e=>l.take(e.channel); await pc.setRemoteDescription({type:'offer',sdp:d.payload.sdp}); await pc.setLocalDescription(await pc.createAnswer()); await this.ice(pc); m.send('ANSWER',d.src,{sdp:pc.localDescription.sdp}); this.links.set('w'+Math.random(),l); }catch(e){ console.warn('net',e); m.send('ANSWER',d.src,{no:'failed'}); } };
    m.gone=()=>{ if(this.sig===m){ this.sig=null; this.again(); } }; },
  /* the mailbox closed but the game goes on: quietly get it back so new friends can still find it */
  async again(){ let n=0; while(this.on&&this.host&&!this.sig&&n++<200){ await new Promise(r=>setTimeout(r,Math.min(15000,1500*n))); if(!this.on||!this.host||this.sig) return; try{ await this.open(this.code); }catch(e){} } },
  /* ---- joining */
  async reach(code){ const m=await this.mail('btl-guest-'+Math.random().toString(36).slice(2,12)); const pc=new RTCPeerConnection({iceServers:this.ICE}), l=this.link(pc); try{ l.take(pc.createDataChannel('r')); l.take(pc.createDataChannel('u',{ordered:false,maxRetransmits:0})); await pc.setLocalDescription(await pc.createOffer()); await this.ice(pc); await new Promise((ok,no)=>{ const t=setTimeout(()=>no(Error('nobody')),10000); m.on=async d=>{ if(d.type==='EXPIRE'){ clearTimeout(t); no(Error('nobody')); } if(d.type!=='ANSWER') return; clearTimeout(t); if(d.payload?.no) return no(Error(d.payload.no)); try{ await pc.setRemoteDescription({type:'answer',sdp:d.payload.sdp}); ok(); }catch(e){ no(e); } }; m.send('OFFER',this.room(code),{sdp:pc.localDescription.sdp}); });
      await new Promise((ok,no)=>{ const t0=performance.now(), f=()=>l.r.readyState==='open'?ok():/failed|closed/.test(pc.connectionState)||performance.now()-t0>14000?no(Error('path')):setTimeout(f,60); f(); }); l.id=0; return l; }catch(e){ l.dead=1; pc.close(); throw e; }finally{ m.close(); } },
  WHY:{nobody:'No game is open under that code. Check the code, and that your friend still has the game open.',full:'That game is full. Eight can play together.',path:'Found the game, but your two networks will not connect directly. Try Wi-Fi on one or both phones.',blocked:'Could not reach the service that introduces players. Check your connection.',slow:'The service that introduces players is not answering. Try again in a moment.',taken:'That code is in use. Try again.',refused:'The service that introduces players turned us away. Try again in a moment.',version:'You and the host have different versions of the game. Both reload the page, then try again.'},
  why(e){ return this.WHY[e?.message]||'That did not work. Try again.'; },
  /* ---- who I am, for the others */
  key(s){ return 'm'+Cast.key(s).replace(/[^a-z0-9]/gi,''); },
  async myself(say){ const o={}; for(const k in S) if(k!=='idle') o[k]=S[k]; const s=JSON.stringify(o), key=this.key(s); if(this.mine?.key===key) return this.mine; let u=await Cast.box('readonly',t=>t.get(key)); say('Getting ready to be seen',.5); await tick(); const lbs=Char.lbs; let pic=''; if(!World.on) try{ Cam.go('full',true); pic=await UI.shot(240,320,3); }catch(e){} if(!u){ const k=Cast.hold(); try{ u=await Cast.make(JSON.parse(s),S.name,2); }finally{ await Cast.release(k); } Cast.box('readwrite',t=>t.put(u,key)); } this.figs.set(key,u); return this.mine={key,name:S.name||'Someone',s,lbs,pic:pic||this.mine?.pic||''}; },
  /* strangers' data is only ever taken for what it should be */
  clean(p){ if(!p||typeof p.key!=='string'||!/^m[a-z0-9]{4,40}$/i.test(p.key)) return null; let o={}; try{ const r=JSON.parse(p.s); for(const k in r) if(k in DEF&&(r[k]===null||typeof r[k]===typeof (DEF[k]??r[k])&&typeof r[k]!=='object')) o[k]=r[k]; }catch(e){ return null; } return {key:p.key,name:String(p.name||'Someone').slice(0,28),s:JSON.stringify(o),lbs:+p.lbs>0&&p.lbs<2000?Math.round(p.lbs):0,pic:typeof p.pic==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.pic)&&p.pic.length<4e5?p.pic:''}; },
  /* called while the jungle loads, or at once if you are already out there */
  async begin(say){ const w=this.want; if(!w) return; this.want=null; const me=await this.myself(say); this.on=true; Lodge.dismiss(); Mates.dismiss(); if(w.host){ this.me=0; } else { this.host=false; this.code=w.code; this.links.clear(); this.links.set(0,w.link); this.home={camp:localStorage.getItem('btl.camp')}; const ok=await new Promise((yes,no)=>{ this.greeted=yes; const t=setTimeout(()=>no(Error('nobody')),12000); this.refused=e=>{ clearTimeout(t); no(e); }; this.say(w.link,{k:'hello',v:VERSION,p:me}); }).catch(e=>e); this.greeted=this.refused=null; if(ok!==true){ this.stop(); UI.toast(this.why(ok)); } } this.beat(); },
  beat(){ clearInterval(this.tick); this.tick=setInterval(()=>{ const n=performance.now(); for(const l of [...this.links.values()]){ this.say(l,{k:'p'}); if(n-l.last>16000||l.id===null&&n-l.born>180000) this.lost(l); } },3000); },
  /* ---- news */
  hear(l,m){ if(!m||typeof m!=='object') return; if(/^(sy|sl|yo|ye|hu|hy|hn|hb|he)$/.test(m.k)){ if(this.host){ if(l.id===null) return; if(m.to){ const t=this.links.get(m.to|0); if(t) this.say(t,{...m,from:l.id}); return; } m.from=l.id; } m.k[0]==='h'?this.hugs(m):this.yoga(m); return; } if(this.host){ if(m.k==='hello'){ if(m.v!==VERSION){ this.say(l,{k:'no',why:'version'}); return; } const p=this.clean(m.p); if(!p||l.id!==null) return; let id=1; while(this.peers.has(id)) id++; if(id>=this.MAX){ this.say(l,{k:'no',why:'full'}); return; } for(const [k,v] of this.links) if(v===l) this.links.delete(k); l.id=id; this.links.set(id,l); const W=World; this.say(l,{k:'welcome',id,hour:W.hour,camp:this.campNow(),at:W.on?[W.pos.x,W.pos.z]:null,ps:[{id:0,p:this.mine},...[...this.peers.values()].map(q=>({id:q.id,p:q.p}))]}); this.all({k:'in',id,p},l); this.add(id,p); return; }
      if(l.id===null) return; if(m.k==='camp'){ this.campIn(m.c); this.all({k:'camp',c:m.c},l); } else if(m.k==='away'){ const q=this.peers.get(l.id); if(q) q.away=!!m.on; this.all({k:'away',id:l.id,on:!!m.on},l); } }
    else { if(m.k==='no'){ this.refused?.(Error(m.why)); return; } if(m.k==='welcome'){ this.me=m.id|0; this.sunAt=+m.hour; this.at0=Array.isArray(m.at)&&isFinite(m.at[0]+m.at[1])?m.at:null; this.camp0=m.camp; for(const q of m.ps||[]){ const p=this.clean(q.p); if(p) this.add(q.id|0,p); } for(const id of [...this.peers.keys()]) if(!(m.ps||[]).some(q=>q.id===id)) this.drop(id); if(World.on&&!World.busy) this.settle(); this.greeted?.(true); } else if(m.k==='in'){ const p=this.clean(m.p); if(p) this.add(m.id|0,p); } else if(m.k==='out') this.drop(m.id|0,1); else if(m.k==='camp') this.campIn(m.c); else if(m.k==='h') this.sunAt=+m.h; else if(m.k==='away'){ const q=this.peers.get(m.id|0); if(q) q.away=!!m.on; } }
    if(m.k==='want'&&typeof m.key==='string') this.give(l,m.key); },
  add(id,p){ const o=this.peers.get(id); if(o&&o.p.key===p.key){ o.p=p; return; } if(o) this.drop(id); const q={id,p,name:p.name,buf:[],off:null,person:null,seen:0}; this.peers.set(id,q); if(this.on&&World.on) UI.toast(p.name+' is here'); this.dress(q); this.badge(); },
  drop(id,loud){ const q=this.peers.get(id); if(!q) return; this.peers.delete(id); this.fol.delete(id); if(Mates.hug?.net===q) Mates.hug.out=1; if(this.lead===id){ this.lead=null; this.syncs(); } if(this.fw===id) this.unfollow(); if(loud&&World.on) UI.toast(q.name+' has left'); this.undress(q); q.tag?.remove(); this.badge(); },
  /* ---- figures travel once, in pieces */
  async give(l,key){ const u=this.figs.get(key); if(!u){ (this.owed??=[]).push([l,key]); return; } l.q=l.q.then(async()=>{ const N=15000,n=Math.ceil(u.length/N),kb=new TextEncoder().encode(key); for(let i=0;i<n;i++){ const c=u.subarray(i*N,(i+1)*N),b=new Uint8Array(10+kb.length+c.length),d=new DataView(b.buffer); b[0]=0xF1; b[1]=kb.length; b.set(kb,2); d.setUint32(2+kb.length,i); d.setUint32(6+kb.length,n); b.set(c,10+kb.length); while(l.r.readyState==='open'&&l.r.bufferedAmount>4e5) await new Promise(r=>setTimeout(r,30)); if(l.r.readyState!=='open') return; l.r.send(b); } }); },
  piece(l,b){ const u=new Uint8Array(b); if(u[0]!==0xF1) return; const kn=u[1],key=new TextDecoder().decode(u.subarray(2,2+kn)),d=new DataView(b),i=d.getUint32(2+kn),n=d.getUint32(6+kn); if(!this.wait.has(key)||n>700||i>=n) return; const w=this.wait.get(key); w.n=n; w.p[i]=u.slice(10+kn); if(w.p.filter(Boolean).length<n) return; this.wait.delete(key); let len=0; for(const x of w.p) len+=x.length; const o=new Uint8Array(len); let a=0; for(const x of w.p){ o.set(x,a); a+=x.length; } this.figs.set(key,o); for(const q of this.peers.values()) if(q.p.key===key) this.dress(q); if(this.owed){ const L=this.owed.filter(x=>x[1]===key); this.owed=this.owed.filter(x=>x[1]!==key); for(const [t,k] of L) this.give(t,k); } },
  async dress(q){ const u=this.figs.get(q.p.key); if(!u){ if(!this.wait.has(q.p.key)){ this.wait.set(q.p.key,{p:[]}); } this.say(this.host?this.links.get(q.id):this.links.get(0),{k:'want',key:q.p.key}); return; } if(!World.group||q.person||q.making) return; q.making=1; try{ const T=THREE,H={pal:new T.DataTexture(new Float32Array(201*4),201,1,T.RGBAFormat,T.FloatType),uRm:{value:new T.Vector4()},uRc:{value:1},uRs:{value:0},body:Mates.body,bodyD:Mates.bodyD,press:Mates.press}; H.pal.minFilter=H.pal.magFilter=T.NearestFilter; const p=await Lodge.person(u,0,[0,0],'mountain',H); if(this.peers.get(q.id)!==q){ p.mesh.geometry.dispose(); return; } p.H=H; p.out=[p.mesh.material,p.mesh.customDepthMaterial]; const m=Lodge.body(),d=Lodge.bodyD(); for(const x of [m,d]){ x.uniforms.uPal.value=H.pal; x.uniforms.uRow.value=0; } m.uniforms.tA.value=p.out[0].uniforms.tA.value; m.uniforms.tO.value=p.out[0].uniforms.tO.value; p.in=[m,d]; p.mesh.visible=p.press.visible=false; World.group.add(p.press,p.mesh); q.person=p; }catch(e){ console.warn('figure',e); this.figs.delete(q.p.key); }finally{ q.making=0; } },
  undress(q){ const p=q.person; if(!p) return; q.person=null; World.group.remove(p.mesh,p.press); p.mesh.geometry.dispose(); const u=p.out[0].uniforms; u.tA.value.dispose(); u.tO.value.dispose(); for(const m of [...p.out,...p.in,p.press.material]) m.dispose(); p.H.pal.dispose(); },
  /* ---- movement. Which bones are told, and which part of my moving body tells each of them */
  bones(){ if(this.BR) return this.BR; const b=Human.bi, M=Move, L=[['root',M.PEL],['spine05',M.PEL,0,.25],['spine04',M.PEL,0,.5],['spine03',M.PEL,0,.75],['spine02',0],['spine01',0],['neck01',0,1,.4],['neck02',1],['neck03',1,2,.5],['head',2]]; for(const s of ['L','R']){ const k=Idle.off[s]; L.push(['clavicle.'+s,0],['shoulder01.'+s,0,k,.3],['upperarm01.'+s,k],['lowerarm01.'+s,k+1],['lowerarm02.'+s,k+2],['wrist.'+s,k+3],['upperleg01.'+s,M.TH[s]],['lowerleg01.'+s,M.SH[s]],['foot.'+s,M.FT[s]]); for(let f=0;f<5;f++) L.push([`finger${f+1}-${f?1:2}.${s}`,k+4+f],[`finger${f+1}-${f?2:3}.${s}`,k+9+f]); } return this.BR=L.map(([n,a,c,w])=>[b[n],a,c??a,w||0]).filter(x=>x[0]!==undefined); },
  squeeze(q){ const a=[q.x,q.y,q.z,q.w]; let m=0; for(let i=1;i<4;i++) if(Math.abs(a[i])>Math.abs(a[m])) m=i; const s=a[m]<0?-1:1; let v=m; for(let i=0;i<4;i++) if(i!==m) v=v*1024+Math.round(clamp(a[i]*s*Math.SQRT2*.5+.5,0,1)*1023); return v>>>0; },
  loosen(v,o,i){ const c=[]; for(let k=0;k<3;k++){ c.unshift(((v%1024)/1023-.5)*Math.SQRT2); v=Math.floor(v/1024); } const w=Math.sqrt(Math.max(0,1-c[0]*c[0]-c[1]*c[1]-c[2]*c[2])); for(let k=0,j=0;k<4;k++) o[i+k]=k===v?w:c[j++]; },
  flags(){ return (Camp.seat?1:0)|(Camp.bed?2:0)|(Fly.on?4:0)|(Lodge.me?.p?8:0); },
  /* my own body as it is drawn this very frame */
  sample(M){ if(!this.on||!World.on||World.cine||!this.links.size) return; const n=performance.now(); if(n-(this.sent||0)<62) return; this.sent=n; const L=this.bones(),T=THREE,W=World,H=Human,k=Char.k,b=new ArrayBuffer(20+L.length*4),d=new DataView(b), q=this._q??=[0,1,2,3,4].map(()=>new T.Quaternion()), m=this._m??=new T.Matrix4(), f=q[4].setFromAxisAngle(this._y??=new T.Vector3(0,1,0),Move.face); const J=H.J[0],B=H.BM[0],R=M[Move.PEL].elements, x=B[0]*J[0]+B[1]*J[1]+B[2]*J[2]+B[3],y=B[4]*J[0]+B[5]*J[1]+B[6]*J[2]+B[7],z=B[8]*J[0]+B[9]*J[1]+B[10]*J[2]+B[11], X=(R[0]*x+R[4]*y+R[8]*z+R[12])*k,Y=(R[1]*x+R[5]*y+R[9]*z+R[13])*k+Stage.char.position.y,Z=(R[2]*x+R[6]*y+R[10]*z+R[14])*k, c=Math.cos(Move.face),s=Math.sin(Move.face); d.setUint8(0,this.me); d.setUint8(1,this.flags()); d.setUint16(2,this.seq=(this.seq+1)&65535); d.setUint32(4,n>>>0); d.setFloat32(8,W.pos.x+X*c+Z*s); d.setFloat32(12,W.gy+Y); d.setFloat32(16,W.pos.z+Z*c-X*s); L.forEach(([bn,a,e,w],i)=>{ q[0].setFromRotationMatrix(m.extractRotation(M[a])); if(w) q[0].slerp(q[1].setFromRotationMatrix(m.extractRotation(M[e])),w); const g=H.BM[bn]; (this._g??=new T.Matrix4()).set(g[0],g[1],g[2],0,g[4],g[5],g[6],0,g[8],g[9],g[10],0,0,0,0,1); q[2].setFromRotationMatrix(m.extractRotation(this._g)); q[3].copy(f).multiply(q[0]).multiply(q[2]).normalize(); d.setUint32(20+i*4,this.squeeze(q[3])); }); this.fling(b); },
  fling(b,but){ for(const l of this.links.values()) if(l.id!==null&&l!==but&&l.u?.readyState==='open'&&l.u.bufferedAmount<6e4) try{ l.u.send(b); }catch(e){} },
  moved(l,b){ if(!(b instanceof ArrayBuffer)||b.byteLength!==20+this.bones().length*4) return; const d=new DataView(b); if(this.host){ if(l.id===null||d.getUint8(0)!==l.id) return; this.fling(b,l); } const q=this.peers.get(d.getUint8(0)); if(!q) return; const n=performance.now(),t=d.getUint32(4),x=d.getFloat32(8),y=d.getFloat32(12),z=d.getFloat32(16); if(!isFinite(x+y+z)||Math.abs(x)>1e6||Math.abs(z)>1e6) return; const off=n-t; q.off=q.off===null||off<q.off||off-q.off>3000?off:q.off+(off-q.off)*.004; const L=q.buf; if(L.length&&t<=L[L.length-1].t){ if(L[L.length-1].t-t<3000) return; L.length=0; } const N=this.bones().length,r=new Float32Array(N*4); for(let i=0;i<N;i++) this.loosen(d.getUint32(20+i*4),r,i*4); L.push({t,f:d.getUint8(1),x,y,z,r}); if(L.length>14) L.shift(); q.seen=n; q.x=x; q.y=y; q.z=z; q.f=d.getUint8(1); },
  /* ---- every frame: everyone else, a breath behind so that it is smooth */
  step(dt){ if(!this.on) return; const W=World,n=performance.now(); if(!this.host&&isFinite(this.sunAt)){ let e=this.sunAt-W.hour; e-=Math.round(e/24)*24; if(Math.abs(e)>.03) W.hour=(W.hour+e*(1-Math.exp(-dt*3))+24)%24; } if(this.host&&(this.ht=(this.ht||0)+dt)>(W.rush>0?.3:1.5)){ this.ht=0; this.all({k:'h',h:+W.hour.toFixed(3)}); } this.trail(dt); this.syncs(); this.hold(dt); this.room3(dt);
    for(const q of this.peers.values()) this.show(q,dt,n); },
  show(q,dt,n){ const W=World,L=q.buf,p=q.person; if(p) p.mesh.visible=p.press.visible=false; if(!L.length) return; if(!p&&this.figs.has(q.p.key)) this.dress(q); const t=n-q.off-150; let i=L.length-1; while(i>0&&L[i-1].t>=t) i--; const b=L[i],a=i?L[i-1]:b; let u=b===a?1:clamp((t-a.t)/Math.max(1,b.t-a.t),0,1.0); const jump=Math.hypot(b.x-a.x,b.z-a.z)>40; if(jump) u=1; let x=lerp(a.x,b.x,u),y=lerp(a.y,b.y,u),z=lerp(a.z,b.z,u); q.X=x;q.Y=y;q.Z=z; if(!p) return; const d=Math.hypot(x-W.pos.x,y-W.gy,z-W.pos.z); if(d>(W.hi?900:260)) return; p.far=d>17||W.keep_<.75; p.mesh.visible=true; const gi=p.gi??=this.bones().map(x=>x[0]), G=p.G,P=p.P,J=p.J,par=p.par; const room=Lodge.inside(x,z)&&y<Lodge.c.y+3.4, c=Lodge.c, th=room?-c.rot:0, sy=Math.sin(th/2), cy=Math.cos(th/2); if(p.room!==room){ p.room=room; const m=room?p.in:p.out; p.mesh.material=m[0]; p.mesh.customDepthMaterial=m[1]; }
    const set=p.set??=(()=>{ const s=new Uint8Array(67); for(const k of gi) s[k]=1; return s; })(); gi.forEach((k,j)=>{ const o=j*4; let ax=a.r[o],ay=a.r[o+1],az=a.r[o+2],aw=a.r[o+3]; const s=ax*b.r[o]+ay*b.r[o+1]+az*b.r[o+2]+aw*b.r[o+3]<0?-u:u; ax=ax*(1-u)+b.r[o]*s; ay=ay*(1-u)+b.r[o+1]*s; az=az*(1-u)+b.r[o+2]*s; aw=aw*(1-u)+b.r[o+3]*s; const l=1/(Math.hypot(ax,ay,az,aw)||1); ax*=l;ay*=l;az*=l;aw*=l; const e=k*4; G[e]=cy*ax+sy*az; G[e+1]=cy*ay+sy*aw; G[e+2]=cy*az-sy*ax; G[e+3]=cy*aw-sy*ay; });
    const g0=room?c.y:Fly.under(x,z,y), ca=Math.cos(th),sa=Math.sin(th), dx=room?x-c.x:0,dz=room?z-c.z:0; P[0]=dx*ca+dz*sa; P[1]=y-g0; P[2]=dz*ca-dx*sa; const D=p.H.pal.image.data; for(let k=0;k<67;k++){ const e=k*4,f=par[k]; if(f>=0){ const h=f*4; if(!set[k]){ G[e]=G[h];G[e+1]=G[h+1];G[e+2]=G[h+2];G[e+3]=G[h+3]; } const vx=J[k*3]-J[f*3],vy=J[k*3+1]-J[f*3+1],vz=J[k*3+2]-J[f*3+2],ax=G[h],ay=G[h+1],az=G[h+2],aw=G[h+3],tx=2*(ay*vz-az*vy),ty=2*(az*vx-ax*vz),tz=2*(ax*vy-ay*vx); P[k*3]=P[f*3]+vx+aw*tx+ay*tz-az*ty; P[k*3+1]=P[f*3+1]+vy+aw*ty+az*tx-ax*tz; P[k*3+2]=P[f*3+2]+vz+aw*tz+ax*ty-ay*tx; } const X=G[e],Y=G[e+1],Z=G[e+2],w=G[e+3],r=[1-2*(Y*Y+Z*Z),2*(X*Y-Z*w),2*(X*Z+Y*w),2*(X*Y+Z*w),1-2*(X*X+Z*Z),2*(Y*Z-X*w),2*(X*Z-Y*w),2*(Y*Z+X*w),1-2*(X*X+Y*Y)],o=k*12; for(let m=0;m<3;m++){ D[o+m*4]=r[m*3]; D[o+m*4+1]=r[m*3+1]; D[o+m*4+2]=r[m*3+2]; D[o+m*4+3]=P[k*3+m]-(r[m*3]*J[k*3]+r[m*3+1]*J[k*3+1]+r[m*3+2]*J[k*3+2]); } } p.H.pal.needsUpdate=true;
    p.H.uRm.value.set(x-W.pos.x,g0-W.gy,z-W.pos.z,1); if(!(q.f&4)&&y-g0<1.6&&d<30){ p.press.visible=!room; Lodge.touch(p,p.k); const U=p.press.material.uniforms; U.uAt.value.set(P[0],P[2],1.9,1.9); U.uC.value.forEach((v,j)=>v.set(p.k[j*3],Math.max(0,p.k[j*3+1]-.02),p.k[j*3+2],p.tips[j][4])); } },
  /* names over heads, once the camera has settled for this frame */
  tags(){ const T=$('#tags'); if(!this.on||!World.on||World.cine){ if(T.childElementCount&&!T.hidden) T.hidden=true; return; } T.hidden=false; const c=Stage.cam,W=World,v=this._v??=new THREE.Vector3(); for(const q of this.peers.values()){ if(!q.tag){ q.tag=el('div','tag','<b></b><i></i>'); q.tag.firstChild.textContent=q.name; T.append(q.tag); } if(q.X===undefined){ q.tag.hidden=true; continue; } const low=q.f&3, d=Math.hypot(q.X-W.pos.x,q.Y-W.gy,q.Z-W.pos.z); v.set(q.X-W.pos.x,q.Y-W.gy+(low?.75:1.0)+Math.min(1.2,d*.006),q.Z-W.pos.z).project(c); const off=v.z>1||Math.abs(v.x)>1.05||Math.abs(v.y)>1.05; q.tag.hidden=off; if(off) continue; const far=d>25, ft=Math.round(d*3.281), t=q.away?'away':!q.person?'arriving':far?(ft>2000?(ft/5280).toFixed(1)+' mi':ft+' ft'):''; if(q.said!==t){ q.said=t; q.tag.lastChild.textContent=t; } q.tag.style.transform=`translate(${((v.x*.5+.5)*UI.W).toFixed(1)}px,${((.5-v.y*.5)*UI.H).toFixed(1)}px) translate(-50%,-100%)`; } },
  near(x,z,r,bit){ if(this.on) for(const q of this.peers.values()) if(q.X!==undefined&&(!bit||q.f&bit)&&Math.hypot(q.X-x,q.Z-z)<r) return q; return null; },
  /* ---- one camp for everybody */
  campNow(){ const o=Camp.now,w=Camp.want; return o?{x:o.x,z:o.z,rot:o.rot,off:o.off,ends:o.ends||null,shelter:w.shelter,fire:w.fire?1:0,log:w.log?1:0,...(Camp.hue||Gear.style())}:null; },
  campOut(){ if(!this.on||this.taking) return; clearTimeout(this.ct); this.ct=setTimeout(()=>{ const c=this.campNow(),j=JSON.stringify(c); if(j===this.cj) return; this.cj=j; this.up({k:'camp',c}); },250); },
  campIn(c){ if(c!==null){ if(!c||!isFinite(c.x+c.z+c.rot+c.off)||!/^(tent|hammock|bivy|cowboy|none)$/.test(c.shelter)) return; const e=c.ends; c={x:+c.x,z:+c.z,rot:+c.rot,off:+c.off,ends:Array.isArray(e)&&e.length===2&&e.every(q=>Array.isArray(q)&&q.length<6&&q.every(isFinite))?e:null,shelter:c.shelter,fire:c.fire?1:0,log:c.log?1:0,col:Gear.rgb(c.col)?c.col:DEF.gr_col,bag:Gear.rgb(c.bag)?c.bag:DEF.gr_bag}; } this.camp0=c; if(!World.on||World.busy) return; this.cj=JSON.stringify(c); this.taking=1; try{ const n=Camp.now; if(!c){ if(n) Camp.strike(); } else { const same=n&&Math.hypot(n.x-c.x,n.z-c.z)<.01&&n.rot===c.rot&&!n.ends===!c.ends; Camp.want={shelter:c.shelter,fire:c.fire,log:c.log,pals:Camp.want.pals}; Camp.hue={col:c.col,bag:c.bag}; if(same){ if(Camp.bed&&Camp.bed.k!==c.shelter) Camp.out(); Camp.fit(); } else Camp.raise({x:c.x,z:c.z,rot:c.rot,off:c.off,ends:c.ends},true); } }catch(e){ console.warn('camp',e); }finally{ this.taking=0; } },
  /* arriving: beside the host, in their camp, at their hour */
  place(o){ if(this.on&&!this.host&&this.at0){ const a=Math.random()*6.28; return {x:this.at0[0]+Math.sin(a)*1.8,z:this.at0[1]+Math.cos(a)*1.8,f:a+Math.PI,h:isFinite(this.sunAt)?this.sunAt:12}; } return o; },
  settle(){ if(this.on&&!this.host) this.campIn(this.camp0??null); for(const q of this.peers.values()) this.dress(q); this.badge(); },
  /* ---- goodbyes */
  lost(l){ if(l.dead) return; l.dead=1; try{ l.pc.close(); }catch(e){} for(const [k,v] of this.links) if(v===l) this.links.delete(k); if(!this.on) return; if(this.host){ if(l.id!==null){ this.drop(l.id,1); this.all({k:'out',id:l.id}); } } else if(l.id===0) this.inherit(); },
  /* the host is gone: whoever joined first opens the same code again, and the rest come back to it */
  async inherit(){ if(this.moving) return; this.moving=1; const mine=this.me, code=this.code, t0=performance.now(); this.drop(0); const rank=[...this.peers.keys()].filter(i=>i<mine).length; UI.toast('The host left. Keeping the game going'); let ok=false; while(this.on&&performance.now()-t0<100000&&!ok){ const age=performance.now()-t0; if(age>=rank*9000){ try{ await this.open(code); for(const id of [...this.peers.keys()]) this.drop(id); this.me=0; ok=true; UI.toast('You are the host now. The code is still '+code); break; }catch(e){} } if(rank>0||age>4000) try{ const l=await this.reach(code); this.links.clear(); this.links.set(0,l); await new Promise((yes,no)=>{ this.greeted=yes; this.refused=no; setTimeout(()=>no(Error('slow')),9000); this.say(l,{k:'hello',v:VERSION,p:this.mine}); }); ok=true; UI.toast('Back together'); break; }catch(e){} await new Promise(r=>setTimeout(r,1200)); } this.moving=0; if(!ok&&this.on){ this.stop(); UI.toast('The game ended'); } },
  stop(){ const was=this.on, guest=was&&!this.host; this.unsync(); this.unfollow(); this.on=false; $('#aSync').hidden=true; $('#aHug').hidden=true; this.hb=null; this.shutAsk(); if(Mates.hug?.net) Mates.hug=null; clearInterval(this.tick); this.sig?.close(); this.sig=null; for(const l of this.links.values()){ l.dead=1; try{ l.pc.close(); }catch(e){} } this.links.clear(); for(const id of [...this.peers.keys()]) this.drop(id); this.host=false; this.code=''; this.sunAt=NaN; this.at0=null; this.wait.clear(); this.badge(); if(guest&&this.home){ const c=this.home.camp; try{ c?localStorage.setItem('btl.camp',c):localStorage.removeItem('btl.camp'); }catch(e){} if(World.on){ this.taking=1; Camp.hue=null; Camp.strike(true); c?localStorage.setItem('btl.camp',c):0; Camp.load(); this.taking=0; } this.home=null; } Camp.hue=null; if(was&&World.on){ Cast.sig=''; Cast.gather(()=>{}).catch(()=>{}); } },
  goTo(q){ const W=World; if(this.fw!==q.id) this.unfollow(); if(q.X===undefined){ UI.toast(q.name+' is still arriving'); return; } $('#sheet').close(); if(Fly.on) Fly.drop(); Lodge.off(); Camp.stand(); const a=Math.random()*6.28; W.pos.x=q.X+Math.sin(a)*1.7; W.pos.z=q.Z+Math.cos(a)*1.7; W.walk(0,0); W.gy=W.floor(W.pos.x,W.pos.z); W.go=null; Move.face=Move.to=Math.atan2(q.X-W.pos.x,q.Z-W.pos.z); Object.assign(Cam.t,{th:Move.face+Math.PI,ph:.15,d:4}); Cam.th=Cam.t.th; W.near_=undefined; W.laid=null; W.job=null; W.layFar(1); W.layLand(); Stage.cut=1; if(q.Y-W.gy>8) UI.toast(q.name+' is flying above you'); },
  /* ---- the sheet */
  badge(){ const b=$('#aNet'); if(b) b.lastChild.textContent=this.on?this.peers.size+1:''; if(this.list&&$('#sheet').open) this.list(); },
  link_(){ return (/^https?:$/.test(location.protocol)&&!/claude/.test(location.host)?location.origin+location.pathname:this.SITE)+'#join='+this.code; },
  menu(code){ this.list=null; if(this.on) return this.room_(); UI.sheet('Play together',b=>{ b.append(el('p','','Up to eight players in the same jungle, each as the character they made. Explore, fly, camp and do yoga side by side.')); const h=el('button','wide pri','Host a game'), s=el('p','net'), f=el('form','namer joiner'), i=el('input'), j=el('button','start','Join'); h.type='button'; i.type='text'; i.placeholder='Code from a friend'; i.maxLength=8; i.autocomplete='off'; i.spellcheck=false; i.setAttribute('aria-label','Code from a friend'); i.style.textTransform='uppercase'; j.type='submit'; if(code) i.value=code; f.append(i,j); const busy=t=>{ h.disabled=j.disabled=!!t; s.textContent=t||''; };
      h.onclick=async()=>{ busy('Opening a game'); try{ let e; for(let k=0;k<3;k++) try{ await this.open(this.fresh()); e=0; break; }catch(x){ e=x; if(x.message!=='taken') break; } if(e) throw e; busy(''); this.want={host:1}; this.go_(); }catch(e){ busy(''); s.textContent=this.why(e)+(location.host.includes('claude')?' Playing together works on the web version of the game.':''); } };
      f.onsubmit=async e=>{ e.preventDefault(); const c=this.tidy(i.value); if(c.length<5){ s.textContent='The code has five letters and numbers.'; return; } busy('Looking for the game'); try{ const link=await this.reach(c); busy(''); this.want={code:c,link}; this.go_(); }catch(x){ busy(''); s.textContent=this.why(x); } }; b.append(h,el('p','or','or join a friend'),f,s,el('p','fine','Players connect straight to each other, so play with people you know: their device can see your internet address.')); }); },
  /* into the jungle, or join in from where you stand */
  async go_(){ $('#sheet').close(); if(!World.on){ UI.setOut(); return; } const v=$('#veil'); World.busy=1; Lodge.off(); Camp.stand(); if(Fly.on) Fly.drop(); v.classList.add('on'); await new Promise(r=>setTimeout(r,420)); try{ await this.begin((t,p)=>{ $('#veilT').textContent=t; $('#veil i').style.width=p*100+'%'; }); }catch(e){ console.warn(e); this.stop(); UI.toast(this.why(e)); }finally{ World.busy=0; v.classList.remove('on'); } if(!this.on) return; if(!this.host&&this.at0){ this.settle(); const o=this.place(); World.pos.x=o.x; World.pos.z=o.z; World.walk(0,0); World.gy=World.floor(World.pos.x,World.pos.z); World.laid=null; World.job=null; World.layFar(1); Stage.cut=1; } else this.settle(); if(this.host) this.menu(); },
  room_(){ UI.sheet('Play together',b=>{ const c=el('div','code'); c.textContent=this.code; c.setAttribute('aria-label','Game code '+this.code.split('').join(' ')); const sh=el('button','wide pri',navigator.share?'Send the link':'Copy the link'); sh.onclick=async()=>{ const u=this.link_(); if(navigator.share) try{ await navigator.share({title:'Born To Live',text:'Join me in Born To Live. Code: '+this.code,url:u}); return; }catch(e){ if(e.name==='AbortError') return; } navigator.clipboard?.writeText(u).then(()=>UI.toast('Link copied'),()=>UI.toast('The code is '+this.code)); }; const L=el('div','crew'), out=el('button','wide','Leave the game'); out.onclick=()=>{ $('#sheet').close(); this.stop(); UI.toast('You are on your own again'); };
      b.append(el('p','','Friends open the link, or tap Play together and type this code:'),c,sh,L,out); this.list=()=>{ if(!L.isConnected){ this.list=null; return; } L.innerHTML=''; const row=(n,sub,q)=>{ const r=el('div'),a=el('span'); a.textContent=n; const s=el('small'); s.textContent=sub; a.append(s); r.append(a); if(q){ const g=el('button','chip','Go to'), i=el('button','chip','Bio'), w=el('button','chip',this.fw===q.id?'Following':'Follow'); w.setAttribute('aria-pressed',this.fw===q.id); w.onclick=()=>{ this.fw===q.id?this.unfollow(1):this.follow(q); $('#sheet').close(); }; g.onclick=()=>this.goTo(q); i.onclick=()=>this.bio(q); r.append(g,w,i); } L.append(r); }; row(S.name||'You',this.host?'You, hosting':'You'); for(const q of this.peers.values()){ const d=q.X===undefined?null:Math.hypot(q.X-World.pos.x,q.Z-World.pos.z)*3.281; row(q.name,(q.id===0?'Host, ':'')+(q.away?'away':d===null?'arriving':d<60?'right here':Math.round(d/10)*10+' ft away'),q); } if(!this.peers.size) L.append(el('p','','Nobody else is here yet.')); }; this.list(); }); },
  bio(q){ Life.meet(q.name,JSON.parse(q.p.s),q.p.pic,q.p.lbs); if(World.on&&this.peers.get(q.id)===q){ const b=el('button','wide pri',this.fw===q.id?'Stop following':'Follow '+q.name.split(' ')[0]); b.type='button'; b.onclick=()=>{ $('#sheet').close(); this.fw===q.id?this.unfollow(1):this.follow(q); }; $('#sheetBody').prepend(b); } },
  start(){ document.addEventListener('visibilitychange',()=>{ if(this.on) this.host?this.all({k:'away',id:0,on:document.hidden}):this.up({k:'away',on:document.hidden}); if(!document.hidden&&this.on&&this.host&&!this.sig) this.again(); }); const m=/#join=([A-Za-z0-9]{5})/.exec(location.hash); if(m){ history.replaceState(null,'',location.pathname+location.search); this.menu(m[1].toUpperCase()); } }
};
/* ============================================================
   TOGETHER: moving through the class in step with another player, and walking or flying after one
   ============================================================ */
Object.assign(Net,{
  lead:null, fol:new Set(), fw:null,
  post(to,m){ this.host?this.links.get(to)&&this.say(this.links.get(to),{...m,from:0}):this.links.get(0)&&this.say(this.links.get(0),{...m,to}); },
  /* the pose somebody is in or on the way to, and how far along they are */
  state(){ const p=Lodge.me?.p; return p&&!Lodge.me.end&&p.id[p.pose.replace('back','runner')]!==undefined&&p.pose!=='stand'?{k:'yo',n:p.pose,t:+p.t.toFixed(3),d:+p.time.toFixed(2),br:+(p.br%6000).toFixed(2)}:null; },
  /* the button: join the nearest player's flow, or go back to your own */
  sync(){ if(!Lodge.me?.p) return; if(this.lead!==null||this.fol.size){ this.unsync(); UI.toast('Back to your own flow'); return; } let b=null,bd=1e9; for(const q of this.peers.values()) if(q.f&8&&q.X!==undefined){ const d=Math.hypot(q.X-World.pos.x,q.Z-World.pos.z); if(d<bd){ bd=d; b=q; } } if(!b) return; this.lead=b.id; this.post(b.id,{k:'sy',on:1}); UI.toast('Moving in step with '+b.name); this.syncs(); },
  unsync(){ if(this.lead!==null){ this.post(this.lead,{k:'sy',on:0}); this.lead=null; const p=Lodge.me?.p; if(p&&!Lodge.me.end) p.wait=Math.min(p.wait,6); } if(this.fol.size){ for(const id of this.fol) this.post(id,{k:'ye'}); this.fol.clear(); } this.syncs(); },
  /* the one being followed has begun another pose */
  flow(){ if(!this.fol.size) return; const s=this.state(); if(s) for(const id of this.fol) this.post(id,s); },
  yoga(m){ const f=m.from|0, q=this.peers.get(f), p=Lodge.me?.p; if(!q) return;
    if(m.k==='sy'){ if(!m.on){ this.fol.delete(f); this.syncs(); return; } if(!p||Lodge.me.end){ this.post(f,{k:'ye'}); return; } if(this.lead===f){ /* both asked at once: the lower number leads */ if(this.me>f) return; this.lead=null; } if(this.lead!==null){ this.post(f,{k:'sl',id:this.lead}); return; } if(!this.fol.has(f)) UI.toast(q.name+' is moving in step with you'); this.fol.add(f); const s=this.state(); if(s) this.post(f,s); this.syncs(); }
    else if(m.k==='sl'){ if(this.lead===f&&(m.id|0)!==this.me&&this.peers.has(m.id|0)){ this.lead=m.id|0; this.post(this.lead,{k:'sy',on:1}); } }
    else if(m.k==='ye'){ if(this.lead===f){ this.lead=null; if(p) p.wait=Math.min(p.wait,8); UI.toast(q.name+' went their own way'); this.syncs(); } }
    else if(m.k==='yo'&&this.lead===f&&p&&!Lodge.me.end&&typeof m.n==='string'&&p.id[m.n.replace('back','runner')]!==undefined&&isFinite(m.t+m.d)) this.take(p,m); },
  /* go from wherever the body is to that pose, arriving when they do */
  take(p,m){ const M=Lodge.me, b=p.id[m.n.replace('back','runner')], left=m.t<1?clamp(m.d*(1-m.t),.9,9):2.4; if(isFinite(m.br)) p.br=m.br; p.wait=1e9; if(p.b===b&&(p.t>=1||p.pose===m.n&&Math.abs(p.time*(1-p.t)-left)<.5)){ p.pose=m.n; return; } for(let i=0;i<268;i++) p.Q[M.now*268+i]=p.cur[i]*32767; for(let i=0;i<3;i++) p.R[M.now*3+i]=p.P[i]; p.a=M.now; p.b=b; p.pose=m.n; p.t=0; this.keys_(p); p.time=left; },
  keys_(p){ Lodge.keys(p,p.a,p.ka); Lodge.keys(p,p.b,p.kb); },
  syncs(){ const b=$('#aSync'), mat=this.on&&Lodge.me?.p&&!Lodge.me.end&&!Lodge.me.over, w=!mat?0:this.lead!==null||this.fol.size?2:[...this.peers.values()].some(q=>q.f&8)?1:0; if(w===this.sb) return; this.sb=w; b.hidden=!w; b.setAttribute('aria-pressed',w===2); b.textContent=w===2?'In sync':'Sync poses'; },
  /* ---- following. Your own push on the stick ends it */
  follow(q){ if(q.X===undefined){ UI.toast(q.name+' is still arriving'); return; } Lodge.off(); Camp.stand(); if(Camp.bed) Camp.getUp(); this.fw=q.id; this.fq={x:q.X,y:q.Y,z:q.Z,vx:0,vy:0,vz:0,rest:false,stuck:0,side:0,best:1e9,slot:(this.me%2?1:-1)*(.55+.3*(this.me>>1))}; const b=$('#aFol'); b.hidden=false; b.firstChild.textContent='Following '+q.name; UI.toast('Following '+q.name+'. Move the stick to stop'); },
  unfollow(say){ if(this.fw===null) return; const q=this.peers.get(this.fw); this.fw=null; $('#aFol').hidden=true; if(say) UI.toast('No longer following'+(q?' '+q.name:'')); },
  /* once a frame: where they are and how fast they go */
  trail(dt){ const f=this.fq,q=this.fw===null?null:this.peers.get(this.fw); if(this.fw===null) return; if(!q||World.cine){ this.unfollow(); return; } if([Move.stick,Move.pad,Move.keys].some(s=>s.mag>.3)||Fly.up||Fly.dn||Camp.seat||Camp.bed||Lodge.me){ this.unfollow(1); return; } if(q.X===undefined||World.busy||dt<=0) return; const k=1-Math.exp(-dt*4), g=(a,b)=>clamp((a-b)/dt,-200,200); f.vx+=(g(q.X,f.x)-f.vx)*k; f.vy+=(g(q.Y,f.y)-f.vy)*k; f.vz+=(g(q.Z,f.z)-f.vz)*k; f.x=q.X; f.y=q.Y; f.z=q.Z; const W=World,d=Math.hypot(q.X-W.pos.x,q.Z-W.pos.z), up=!!(q.f&4); f.d=d;
    if(d>420||!up&&!Fly.on&&d>90){ this.goTo(q); return; }
    if(up&&!Fly.on&&q.Y-W.gy>2.2&&(f.air=(f.air||0)+dt)>.5){ f.air=0; Fly.toggle(); } if(!up&&Fly.on&&Fly.state==='fly'&&d<4.5) Fly.toggle(); },
  /* on foot: a push towards a place just behind them, seen from the camera */
  heel(){ const f=this.fq,q=this.peers.get(this.fw),W=World; if(!q||q.X===undefined||f.d===undefined) return null; const v=Math.hypot(f.vx,f.vz), hx=v>.4?f.vx/v:0,hz=v>.4?f.vz/v:0, tx=q.X-hx*1.5+hz*f.slot-W.pos.x, tz=q.Z-hz*1.5-hx*f.slot-W.pos.z, l=Math.hypot(tx,tz)||1; if(f.rest?f.d<2.5&&v<.5:f.d<1.75&&v<.6){ f.rest=true; f.stuck=0; f.best=1e9; return null; } f.rest=false;
    /* held up by a tree or a bank: step aside, and if that fails, simply arrive */ const dt=W.dt_||.016; if(f.d<f.best-.25||v>.8&&f.d<6){ f.best=f.d; f.stuck=0; } else f.stuck+=dt; if(f.stuck>9){ f.stuck=0; f.best=1e9; this.goTo(q); return null; } let a=Math.atan2(tx,tz); if(f.stuck>1.4) a+=(Math.floor(f.stuck/1.6)%2?1:-1)*1.15; const mag=clamp(Math.max(v>3?.95:0,l>5?1:.28+l*.13),.25,1), c=Math.cos(Cam.th),s=Math.sin(Cam.th),x=Math.sin(a),z=Math.cos(a); return {x:x*c-z*s,y:x*s+z*c,mag}; },
  /* in the air: close on them, then keep their speed, a little behind and to the side */
  wing(){ const f=this.fq,q=this.peers.get(this.fw),W=World; if(!q||q.X===undefined||f.d===undefined) return null; const v=Math.hypot(f.vx,f.vz), up=!!(q.f&4), go=v>1.2?(f.h=[f.vx/v,f.vz/v]):0, [hx,hz]=f.h??=(()=>{ const ax=q.X-W.pos.x,az=q.Z-W.pos.z,l=Math.hypot(ax,az)||1; return l>.3?[ax/l,az/l]:[Math.sin(Move.face),Math.cos(Move.face)]; })(), bk=up?lerp(1.0,2.6,clamp(v/8,0,1)):0, sd=up?f.slot*3.8+Math.sign(f.slot)*.2:0, dx=q.X-hx*bk+hz*sd-W.pos.x, dz=q.Z-hz*bk-hx*sd-W.pos.z, dy=(up?q.Y-1:q.Y+3)-W.gy, d=Math.hypot(dx,dy,dz), k=Math.min(1.5,150/(d+1)); let F=[f.vx+dx*k,f.vy+dy*k,f.vz+dz*k]; const V=Math.hypot(...F), m=165; if(V>m) F=F.map(x=>x*m/V); if(V<.35&&up) return null; return {a:Math.atan2(F[0],F[2]),m:Math.min(1,.3+V/60),f:0,x:0,F}; },
  /* ---- nobody stands inside anybody: people who are too close drift gently apart */
  room3(dt){ const W=World; if(World.cine||World.busy||Mates.hug||Camp.seat||Camp.bed||Lodge.me) return; const R=Fly.on?1.5:.72, air=Fly.on; let x=0,z=0; for(const q of this.peers.values()){ if(q.X===undefined||q.f&11||Math.abs(q.Y-W.gy-(Char.H||1.7)*.53)>1.7) continue; let dx=W.pos.x-q.X,dz=W.pos.z-q.Z,d=Math.hypot(dx,dz); if(d>=R) continue; if(d<.05){ const a=Move.face+Math.PI/2+(this.me<q.id?0:Math.PI); dx=Math.sin(a); dz=Math.cos(a); d=1; x+=dx; z+=dz; continue; } const k=(R-d)/R; x+=dx/d*k; z+=dz/d*k; } const l=Math.hypot(x,z); if(l<1e-3) return; const v=Math.min(1.6,(air?2.4:2.0)*l+.12)*dt/l; air?(W.pos.x+=x*v,W.pos.z+=z*v):W.walk(x*v,z*v); },
  /* ---- hugs. One asks, the other says yes; then the one who asked comes over */
  hb:null, able(q){ return q&&q.X!==undefined&&q.person&&!(q.f&11)&&!!(q.f&4)===!!Fly.on&&!World.cine&&!World.busy&&!Camp.seat&&!Camp.bed&&!Lodge.me&&(!Fly.on||Fly.state==='fly'); },
  close(q){ return Math.hypot(q.X-World.pos.x,q.Z-World.pos.z)<3.2&&Math.abs(q.Y-World.gy-.9)<2.4; },
  ask(){ const q=this.peers.get(this.hb); if(!q||Mates.hug) return; const n=performance.now(); if(n-(q.asked||-1e9)<5000) return; q.asked=n; if(this.asking===q.id){ this.yes(q); return; } this.post(q.id,{k:'hu'}); UI.toast('You open your arms to '+q.name); },
  shutAsk(){ this.asking=null; clearTimeout(this.askT); $('#ask').hidden=true; },
  yes(q){ this.shutAsk(); if(!this.able(q)||!this.close(q)){ this.post(q.id,{k:'hn'}); UI.toast('Come a little closer first'); return; } this.unfollow(); const h=Mates.hug={net:q,t:0,go:0,w:0,on:false,mover:false}; Mates.fitMe(h,q.person); this.post(q.id,{k:'hy',D:+h.D.toFixed(3)}); },
  hugs(m){ const q=this.peers.get(m.from|0), h=Mates.hug; if(!q) return;
    if(m.k==='hu'){ if(Mates.hug||!this.able(q)){ this.post(q.id,{k:'hn'}); return; } if(performance.now()-(q.asked||-1e9)<9000&&this.close(q)){ this.yes(q); return; } if(this.asking!==null&&this.asking!==undefined&&this.asking!==q.id) return; this.asking=q.id; const d=$('#ask'); d.innerHTML=''; const t=el('span'); t.textContent=q.name+' wants to hug you'; const y=el('button','','Hug'), x=el('button','no','Not now'); y.onclick=()=>this.yes(q); x.onclick=()=>{ this.shutAsk(); this.post(q.id,{k:'hn'}); }; d.append(t,y,x); d.hidden=false; clearTimeout(this.askT); this.askT=setTimeout(()=>this.shutAsk(),14000); }
    else if(m.k==='hn'){ if(performance.now()-(q.asked||-1e9)<16000) UI.toast('Not right now'); }
    else if(m.k==='hy'){ if(Mates.hug||performance.now()-(q.asked||-1e9)>16000||!this.able(q)){ this.post(q.id,{k:'he'}); return; } this.shutAsk(); this.unfollow(); const n=Mates.hug={net:q,t:0,go:0,w:0,on:false,mover:true,D:isFinite(m.D)?clamp(+m.D,.26,.62):undefined}; Mates.fitMe(n,q.person); }
    else if(h?.net===q){ if(m.k==='hb'&&!h.on){ h.on=true; h.t=0; h.th=Math.atan2(q.X-World.pos.x,q.Z-World.pos.z); } else if(m.k==='he') h.out=1; } },
  /* the last steps towards them */
  closer(){ const h=Mates.hug,q=h.net,W=World; if(h.on||!h.mover||Fly.on) return null; const dx=q.X-W.pos.x,dz=q.Z-W.pos.z,d=Math.hypot(dx,dz)||1; if(d<h.D+.30) return null; const c=Math.cos(Cam.th),s=Math.sin(Cam.th),x=dx/d,z=dz/d; return {x:x*c-z*s,y:x*s+z*c,mag:clamp((d-h.D)*.4,.24,.5)}; },
  hold(dt){ const b=$('#aHug'), W=World, h=Mates.hug; { let q=null,bd=1e9; if(!h) for(const p of this.peers.values()) if(this.able(p)&&this.close(p)){ const d=Math.hypot(p.X-W.pos.x,p.Z-W.pos.z); if(d<bd){ bd=d; q=p; } } const id=q?q.id:null; if(id!==this.hb){ this.hb=id; b.hidden=!q; if(q) b.setAttribute('aria-label','Hug '+q.name); } }
    if(!h?.net) return; const q=h.net,dx=q.X-W.pos.x,dz=q.Z-W.pos.z,d=Math.hypot(dx,dz), own=[Move.stick,Move.pad,Move.keys].some(s=>s.mag>.3)||Fly.up||Fly.dn, bye=()=>{ if(!h.out){ h.out=1; this.post(q.id,{k:'he'}); } };
    const turn=(a,k)=>{ const e=Math.atan2(Math.sin(a-Move.face),Math.cos(a-Move.face)); Move.face=Move.to=Move.face+e*(1-Math.exp(-dt*k)); };
    if(!h.on){ h.go+=dt; if(h.out||h.go>7||own&&h.go>.4||d>6){ bye(); Mates.hug=null; return; } if(!h.mover||d<h.D+.9) turn(Math.atan2(dx,dz),7); if(!h.mover) return; if(Fly.on){ const k=Math.min(1,dt*2.2); if(d>h.D+.06){ W.pos.x+=dx/d*(d-h.D)*k; W.pos.z+=dz/d*(d-h.D)*k; } W.gy+=(q.Y-this.hipY(q)-W.gy)*k; } if(d<h.D+(Fly.on?.22:.34)){ h.on=true; h.t=0; h.th=Math.atan2(dx,dz); this.post(q.id,{k:'hb'}); } return; }
    h.t+=dt; if(h.t>7||h.t>1.1&&own||d>2.2||q.f&11) bye(); h.w=clamp(h.w+(h.out?-dt/.55:dt/.45),0,1); if(!h.out){ turn(h.th,9); if(h.mover){ const k=1-Math.exp(-dt*7),S=Math.sin(h.th),C=Math.cos(h.th),X=.075; /* they stand D ahead and a little to my left */ W.pos.x+=(q.X-S*h.D-C*X-W.pos.x)*k; W.pos.z+=(q.Z-C*h.D+S*X-W.pos.z)*k; if(Fly.on) W.gy+=(q.Y-this.hipY(q)-W.gy)*k; } } if(h.out&&h.w<=0) Mates.hug=null; },
  /* how high their hips are above their feet */
  hipY(q){ const p=q.person; return p?p.J[1]-p.low:.9; }
});
/* ============================================================
   LIFE: what a character knows, does and works as. Schooling, skills, hobbies and a job; and the numbers that
   follow from all of it, together with body and personality. Everything is kept in S, so it travels with the character.
   ============================================================ */
const Life={
  STATS:[['str','Strength'],['sta','Stamina'],['agi','Agility'],['int','Intellect'],['wis','Wisdom'],['cha','Charm'],['cre','Creativity'],['han','Handiness'],['cou','Courage']],
  EDU:[['none','No diploma',''],['hs','High school','int2 wis1'],['assoc',"Associate degree",'int6 wis2'],['bach',"Bachelor's degree",'int11 wis4 cha1'],['mast',"Master's degree",'int16 wis7 cha1'],['doc','Doctorate','int22 wis10']],
  DEG:[['business','Business','cha3 int1'],['accounting','Accounting','int4'],['cs','Computer science','int5 cre1'],['engineering','Engineering','int4 han3'],['maths','Mathematics','int6'],['physics','Physics','int6'],['chemistry','Chemistry','int5'],['biology','Biology','int4 wis1'],['medicine','Medicine','int5 wis3'],['nursing','Nursing','wis3 int2 sta1'],['dentistry','Dentistry','int4 han2'],['physio','Physical therapy','wis2 sta2 int1'],['pa','Physician assistant studies','int4 wis2'],['optometry','Optometry','int4 han1'],['health','Public health','int2 wis2'],['vetmed','Veterinary medicine','int4 wis2'],['pharmacy','Pharmacy','int5'],['psychology','Psychology','wis4 cha2'],['education','Education','wis3 cha3'],['law','Law','int4 cha3'],['justice','Criminal justice','wis2 cou2'],['politics','Politics','cha4 int1'],['history','History','wis4 int1'],['english','English','cre3 int2'],['languages','Languages','int3 cha2'],['journalism','Journalism','cre2 cha3'],['philosophy','Philosophy','wis5'],['art','Fine art','cre6'],['design','Design','cre5 int1'],['music','Music','cre5 cha1'],['theatre','Theatre','cha4 cre3'],['film','Film','cre5'],['architecture','Architecture','cre3 int3'],['environment','Environmental science','int3 wis2'],['agriculture','Agriculture','han3 wis2'],['sport','Sports science','sta3 int2'],['archaeology','Archaeology','int3 wis2'],['aviation','Aviation','int3 agi2']],
  CERT:[['t_carp','Carpentry','han6 str1'],['t_elec','Electrical','han5 int2'],['t_plumb','Plumbing','han6'],['t_weld','Welding','han5 str2'],['t_auto','Automotive','han6'],['t_hvac','Heating and cooling','han5 int1'],['t_cook','Culinary arts','han2 cre4'],['t_hair','Hair and beauty','cre3 cha3'],['t_massage','Massage therapy','han2 wis2 cha1'],['t_med','Medical license (MD or DO)','int4 wis3'],['t_anes','Board certified in anesthesiology','int3 wis2 cou1'],['t_surg','Board certified in surgery','han4 cou2'],['t_em','Board certified in emergency medicine','cou3 wis1'],['t_ped','Board certified in pediatrics','cha2 wis2'],['t_card','Board certified in cardiology','int4 wis1'],['t_rad','Board certified in radiology','int4'],['t_psych','Board certified in psychiatry','wis3 cha1'],['t_ob','Board certified in obstetrics','wis2 han2'],['t_rn','Nursing license (RN)','wis3 sta1'],['t_np','Nurse practitioner license','wis2 int2'],['t_crna','Nurse anesthetist certification','int3 wis1'],['t_pa','Physician assistant license','int2 wis2'],['t_dent','Dental license','han3 int1'],['t_hyg','Dental hygiene license','han2 wis1'],['t_pharm','Pharmacist license','int3'],['t_pt','Physical therapist license','sta1 wis2'],['t_opt','Optometry license','int2'],['t_couns','Counseling license','wis3 cha1'],['t_xray','Radiology technician license','int2 han1'],['t_midw','Midwife certification','wis2 cou2'],['t_vetl','Veterinary license','wis2 int1'],['t_teach','Teaching license','cha2 wis1'],['t_bar','Bar admission','int2 cha2'],['t_cpa','Certified public accountant','int3'],['t_eng','Professional engineer license','int2 han1'],['t_arch','Architect license','int1 cre2'],['t_real','Real estate license','cha3'],['t_fit','Fitness instructor','sta2 cha1'],['t_yoga','Yoga teacher training','agi2 wis2'],['t_cpr','CPR and first aid','wis1 cou2'],['t_life','Lifeguard certification','sta2 cou1'],['t_moto','Motorcycle license','agi1 cou1'],['t_emt','EMT and paramedic','wis3 cou3'],['t_fire','Fire academy','cou5 sta3'],['t_police','Police academy','cou4 agi2'],['t_pilot',"Pilot's license",'int3 cou3'],['t_truck','Commercial driving','sta2 han2'],['t_dive','Commercial diving','sta3 cou3'],['t_hypno','Clinical hypnosis','cha4 wis3'],['t_life','Life coach training','wis2 cha2']],
  SK:[['Body',[['run','Running','sta4 agi2'],['climb','Climbing','str3 agi3 cou1'],['swim','Swimming','sta4 str1'],['fight','Martial arts','str2 agi4 cou2'],['lift','Heavy lifting','str6'],['flex','Yoga and balance','agi4 wis1'],['dance','Dancing','agi4 cha2']]],
    ['Outdoors',[['navigate','Navigation','wis2 int2'],['survive','Survival','sta2 wis2 cou2'],['forage','Foraging','wis3'],['fish','Fishing','wis2 han1'],['animals','Animal care','wis2 cha2'],['garden','Growing things','wis1 han2'],['firstaid','First aid','wis2 cou2']]],
    ['Hands',[['cook','Cooking','cre2 han2'],['wood','Woodwork','han4'],['electric','Wiring','han3 int2'],['pipes','Plumbing work','han4'],['weld','Metalwork','han4 str1'],['engines','Engines','han4 int1'],['sew','Sewing','han3 cre1'],['drive','Driving','agi1 han1'],['ride','Motorcycle riding','agi3 cou2'],['fly','Flying','int2 cou3']]],
    ['Mind',[['maths','Mathematics','int4'],['code','Programming','int4 cre1'],['research','Research','int3 wis1'],['write','Writing','cre3 int1'],['speak2','Second language','int3 cha1'],['strategy','Strategy','int2 wis2'],['books','Bookkeeping','int2 wis1'],['diagnose','Medical diagnosis','int3 wis2'],['lawk','Legal knowledge','int3 wis1'],['focus','Deep focus','wis3 int1']]],
    ['People',[['lead','Leadership','cha3 cou2'],['teach','Teaching','cha2 wis2'],['deal','Negotiation','cha3 int1'],['public','Public speaking','cha3 cou2'],['listen','Counseling','wis3 cha2'],['hypnosis','Hypnosis','cha4 wis2'],['sell','Selling','cha4']]],
    ['Arts',[['draw','Drawing','cre4 han1'],['design','Visual design','cre4'],['photo','Photography','cre3'],['sing','Singing','cre2 cha2'],['play','Playing an instrument','cre3 han2'],['act','Acting','cha3 cre2'],['story','Storytelling','cre3 cha2'],['edit','Video editing','cre3 int1']]]],
  HB:[['hike','Hiking','sta3 wis1'],['camp','Camping','wis1 sta1 han1'],['yoga','Yoga','agi2 wis1'],['gym','Working out','str3 sta1'],['jog','Jogging','sta3'],['bike','Cycling','sta3'],['moto','Motorcycles','cou2 han1'],['surf','Surfing','agi2 cou1'],['rock','Rock climbing','str2 cou1'],['dancing','Dancing','agi2 cha1'],['fishing','Fishing','wis2'],['birds','Birdwatching','wis2'],['plants','Gardening','wis1 han1'],['pets','Pets','cha1 wis1'],['cooking','Cooking','cre1 han1'],['baking','Baking','cre1 han1'],['wood','Woodworking','han3'],['knit','Knitting','han2'],['cars','Fixing up cars','han3'],['drawing','Drawing','cre3'],['photos','Photography','cre2'],['guitar','Playing guitar','cre2 cha1'],['karaoke','Karaoke','cha2'],['reading','Reading','int2 wis1'],['poetry','Writing','cre2'],['chess','Chess','int3'],['games','Video games','int1 agi1'],['boards','Board games','int1 cha1'],['stars','Stargazing','wis2'],['travel','Travel','cha1 wis1'],['meditate','Meditation','wis3'],['collect','Collecting','int1'],['help','Volunteering','cha2 wis1'],['movies','Movies','cre1'],['music','Listening to music','cre1 wis1'],['shows','Concerts','cha2'],['theater','Theater','cre1 cha1'],['museums','Museums','int2'],['history','History','int2'],['puzzles','Puzzles','int2'],['cards','Card games','int1 cha1'],['dnd','Role-playing games','cre2 cha1'],['build','Building models','han2'],['bricks','Building with bricks','han1 cre1'],['rc','Drones and RC','han1 agi1'],['radio','Ham radio','int2 han1'],['tinker','Electronics','int2 han1'],['coding','Coding for fun','int3'],['sewing','Sewing','han2 cre1'],['pottery','Pottery','han2 cre1'],['jewel','Making jewelry','han2 cre1'],['candles','Candles and soap','han1 cre1'],['paint','Painting','cre3'],['piano','Playing piano','cre2 int1'],['drums','Playing drums','agi1 cre1'],['sing','Singing','cha1 cre1'],['dj','DJing','cre1 cha2'],['fashion','Fashion','cre1 cha1'],['makeup','Makeup','cre2'],['tats','Tattoos','cre1 cou1'],['coffee','Coffee','wis1'],['wine','Wine tasting','wis1 cha1'],['bbq','Barbecue','han1 cha1'],['brew','Home brewing','int1 han1'],['swims','Swimming','sta3'],['kayak','Kayaking','sta2 agi1'],['skate','Skateboarding','agi2 cou1'],['ski','Skiing and snowboarding','agi2 cou1'],['golf','Golf','wis1 cha1'],['tennis','Tennis','agi2 sta1'],['hoops','Basketball','agi2 sta1'],['soccer','Soccer','sta2 agi1'],['bowl','Bowling','han1 cha1'],['pool','Pool and darts','han1 cha1'],['mma','Martial arts','agi1 cou2'],['archery','Archery','han1 wis1'],['hunt','Hunting','wis1 cou1'],['horses','Horse riding','agi1 cou1'],['roads','Off-roading','cou1 han1'],['van','Van life','wis1 han1'],['geo','Geocaching','int1 sta1'],['metal','Metal detecting','wis1'],['forag','Foraging','wis2'],['bees','Beekeeping','wis1 han1'],['fishk','Aquariums','wis1'],['dogs','Dog training','wis1 cha1'],['news','Podcasts','int1'],['blog','Making videos','cre1 cha1'],['lang','Learning languages','int2'],['astro','Astrology','wis1'],['tarot','Tarot','wis1 cha1'],['journal','Journaling','wis2'],['spirit','Spiritual practice','wis2'],['thrift','Thrifting','cha1'],['antique','Antiques','int1 wis1'],['party','Parties','cha2'],['family','Family time','cha1 wis1']],
  /* id, name, kind, least schooling, degrees that count, certificate, skills it takes, what the work gives you */
  JB:[
   ['doctor','Physician','Medical','doc','medicine','t_med','diagnose firstaid listen','int4 wis4 cha1'],['anesth','Anesthesiologist','Medical','doc','medicine','t_med t_anes','diagnose focus maths','int5 wis3 cou2'],['surgeon','Surgeon','Medical','doc','medicine','t_med t_surg','diagnose focus sew','han5 cou3 int2'],['erdoc','Emergency physician','Medical','doc','medicine','t_med t_em','diagnose firstaid lead','cou5 wis2 int2'],['pediatric','Pediatrician','Medical','doc','medicine','t_med t_ped','diagnose listen','cha4 wis4'],['cardio','Cardiologist','Medical','doc','medicine','t_med t_card','diagnose research','int6 wis2'],['radiol','Radiologist','Medical','doc','medicine','t_med t_rad','diagnose focus','int6 wis1'],['psychiat','Psychiatrist','Medical','doc','medicine','t_med t_psych','diagnose listen','wis6 cha2'],['obgyn','Obstetrician','Medical','doc','medicine','t_med t_ob','diagnose listen firstaid','wis4 han2 cha2'],
   ['nurse','Registered nurse','Medical','bach','nursing','t_rn','firstaid listen','wis4 sta3 cha2'],['nursep','Nurse practitioner','Medical','mast','nursing','t_rn t_np','diagnose firstaid listen','wis4 int3 cha1'],['crna','Nurse anesthetist','Medical','doc','nursing','t_rn t_crna','firstaid focus maths','int4 wis3 cou1'],['passt','Physician assistant','Medical','mast','pa','t_pa','diagnose firstaid','int3 wis3 cha2'],['dentist','Dentist','Medical','doc','dentistry','t_dent','diagnose focus','han4 int2 cha2'],['hygien','Dental hygienist','Medical','assoc','health biology nursing','t_hyg','listen','han3 cha3'],['optom','Optometrist','Medical','doc','optometry','t_opt','diagnose','int4 wis2 cha1'],['phys','Physical therapist','Medical','doc','physio','t_pt','listen flex teach','sta2 wis3 cha2'],['xray','Radiology technician','Medical','assoc','health biology physics','t_xray','focus','int3 han2'],['midwife','Midwife','Medical','mast','nursing health','t_midw','firstaid listen','wis4 cou2 cha2'],['psycho','Psychologist','Medical','doc','psychology','t_couns','listen research','wis5 int2 cha1'],['paramedic','Paramedic','Medical','hs','','t_emt','firstaid drive','cou5 sta3 wis1'],['vet','Veterinarian','Medical','doc','vetmed','t_vetl','animals diagnose','wis4 int2 han1'],['pharmacist','Pharmacist','Medical','doc','pharmacy','t_pharm','research','int4 wis2'],['therapist','Therapist','Care','mast','psychology','t_couns','listen focus','wis5 cha3'],['lifecoach','Life coach','Care','none','','','listen','wis3 cha4 cou1'],['hypnotist','Hypnotist','Care','hs','','t_hypno','hypnosis listen public','cha5 wis3'],['massage','Massage therapist','Care','hs','','t_massage','listen','han3 wis2'],
   ['yogat','Yoga teacher','Teaching','none','','t_yoga','flex teach','agi4 wis2 cha2'],['teacher','School teacher','Teaching','bach','education english maths history','t_teach','teach public','wis3 cha4'],['professor','Professor','Teaching','doc','','','teach research public','int4 wis3 cha1'],['trainer','Personal trainer','Teaching','hs','','t_fit','lift teach','str3 sta2 cha2'],['coach','Sports coach','Teaching','bach','sport education','','lead teach','cha4 sta2'],
   ['scientist','Scientist','Science','doc','physics chemistry biology environment maths','','research maths','int6 wis1'],['biologist','Field biologist','Science','bach','biology environment','','research navigate survive','int3 sta2 wis2'],['archaeologist','Archaeologist','Science','mast','archaeology history','','research navigate','int3 wis3 sta1'],['astronomer','Astronomer','Science','doc','physics','','maths research','int5 wis2'],['engineer','Engineer','Science','bach','engineering','t_eng','maths strategy','int4 han3'],['architect','Architect','Science','mast','architecture','t_arch','draw design maths','cre4 int3'],
   ['programmer','Programmer','Tech','none','','','code focus','int5 cre1'],['gamedev','Game developer','Tech','none','','','code design story','cre4 int4'],['analyst','Data analyst','Tech','bach','maths cs business physics','','maths research','int5'],['designer','Web designer','Tech','none','','','design code','cre4 int1'],
   ['artist','Artist','Arts','none','','','draw','cre6'],['tattoo','Tattoo artist','Arts','none','','','draw design','cre4 han3'],['musician','Musician','Arts','none','','','play','cre4 cha3'],['singer','Singer','Arts','none','','','sing public','cha5 cre2'],['actor','Actor','Arts','none','','','act public','cha5 cre2'],['author','Author','Arts','none','','','write story focus','cre5 wis1'],['photographer','Photographer','Arts','none','','','photo','cre4 agi1'],['film','Film director','Arts','none','','','lead story edit','cre4 cha3'],['creator','Content creator','Arts','none','','','edit story public','cha4 cre3'],['journalist','Journalist','Arts','bach','journalism english politics','','write research','int2 cha2 cou2'],
   ['carpenter','Carpenter','Trades','none','','t_carp','wood','han5 str2'],['electrician','Electrician','Trades','none','','t_elec','electric','han4 int2'],['plumber','Plumber','Trades','none','','t_plumb','pipes','han5 str1'],['welder','Welder','Trades','none','','t_weld','weld','han4 str2 cou1'],['mechanic','Mechanic','Trades','none','','t_auto','engines','han6'],['hvac','Heating technician','Trades','none','','t_hvac','electric pipes','han5'],['trucker','Truck driver','Trades','none','','t_truck','drive','sta3 wis1'],['courier','Motorcycle courier','Trades','none','','t_moto','ride navigate','agi3 cou2'],['tailor','Tailor','Trades','none','','','sew design','han4 cre2'],['hair','Hairdresser','Trades','none','','t_hair','listen','cha3 cre2 han1'],
   ['chef','Chef','Food','none','','t_cook','cook lead','cre3 han3 sta1'],['baker','Baker','Food','none','','','cook','han3 cre2'],['barista','Barista','Food','none','','','','cha2 agi1'],['farmer','Farmer','Food','none','','','garden animals','str2 sta3 han2'],['fisher','Fisher','Food','none','','','fish navigate','sta3 str1 wis1'],
   ['ranger','Park ranger','Outdoors','assoc','environment biology agriculture justice','','navigate firstaid survive','sta3 wis3 cou2'],['guide','Wilderness guide','Outdoors','none','','','navigate survive firstaid','sta3 wis2 cou2'],['diver','Commercial diver','Outdoors','none','','t_dive','swim weld','cou3 sta3 han1'],['pilot','Pilot','Outdoors','hs','','t_pilot','fly navigate','int2 cou3 agi2'],['climber','Climbing instructor','Outdoors','none','','','climb teach','str2 agi2 cou2'],['gardener','Gardener','Outdoors','none','','','garden','han2 wis2 sta1'],
   ['firefighter','Firefighter','Service','hs','','t_fire','lift firstaid','cou6 str2 sta2'],['police','Police officer','Service','hs','','t_police','fight drive','cou4 agi2 wis1'],['detective','Detective','Service','assoc','justice psychology law','t_police','research focus','int3 wis4'],['lifeguard','Lifeguard','Service','none','','t_life t_cpr','swim firstaid','sta3 cou2'],['social','Social worker','Service','bach','psychology education','','listen deal','wis4 cha3'],
   ['lawyer','Lawyer','Business','doc','law','t_bar','lawk public deal','int3 cha4'],['judge','Judge','Service','doc','law','t_bar','lawk public strategy','wis6 int2'],['realtor','Real estate agent','Business','hs','','t_real','sell deal','cha5 wis1'],['cpa','Tax accountant (CPA)','Business','bach','accounting','t_cpa','books maths','int5 wis1'],['accountant','Accountant','Business','bach','accounting business maths','','books maths','int4 wis1'],['manager','Manager','Business','none','','','lead strategy','cha3 wis2'],['founder','Business owner','Business','none','','','sell strategy books','cha3 cou2 int1'],['sales','Salesperson','Business','none','','','sell deal','cha5'],['politician','Politician','Business','bach','politics law history','','public lead deal','cha5 wis1'],['translator','Translator','Business','bach','languages','','speak2 write','int4 cha1']],
  /* ---- looking things up */
  tab(){ if(this._i) return this._i; const I=this._i={sk:{},hb:{},jb:{},deg:{},cert:{},edu:{}}; for(const [g,l] of this.SK) for(const x of l) I.sk[x[0]]=x; for(const x of this.HB) I.hb[x[0]]=x; for(const x of this.JB) I.jb[x[0]]=x; for(const x of this.DEG) I.deg[x[0]]=x; for(const x of this.CERT) I.cert[x[0]]=x; this.EDU.forEach((x,i)=>I.edu[x[0]]=[...x,i]); return I; },
  list:v=>(v||'').split(' ').filter(Boolean),
  rank(o=S){ return (this.tab().edu[o.lf_edu]||this.tab().edu.hs)[3]; },
  fx(s,f){ for(const q of this.list(s)) f(q.slice(0,3),+q.slice(3)); },
  /* ---- what a job still needs from this character: [kind, wording, how to fix it] and what is already there */
  needs(id,o=S){ const I=this.tab(),j=I.jb[id],miss=[],has=[]; if(!j) return {miss,has}; const [,,,lv,deg,cert,sk]=j, D=this.list(deg), r=I.edu[lv][3], mine=this.rank(o), md=this.list(o.lf_deg), okD=!D.length||D.some(x=>md.includes(x)), name=k=>I.edu[k][1], say=(l,d)=>name(l)+(d.length&&I.edu[l][3]>1?' in '+this.join(d.map(x=>I.deg[x]?.[1]).filter(Boolean)):'');
    if(r>0||D.length){ if(mine>=r&&okD) has.push(say(o.lf_edu,md)); else { const l=mine>=r?o.lf_edu:lv, d=okD?md:[...md,D[0]]; miss.push(['Education',say(o.lf_edu||'hs',md),say(l,d),q=>{ if(this.rank(q)<I.edu[l][3]) q.lf_edu=l; if(!okD) q.lf_deg=[...new Set([...this.list(q.lf_deg),D[0]])].join(' '); },D.length>1&&!okD?'Also counts: '+D.slice(1).map(x=>I.deg[x][1]).join(', '):'']); } }
    const mc=this.list(o.lf_cert); for(const c of this.list(cert)) mc.includes(c)?has.push(I.cert[c][1]):miss.push(['License','',I.cert[c][1],q=>{ const l=this.list(q.lf_cert); if(!l.includes(c)) q.lf_cert=[...l,c].join(' '); },'']);
    const K=this.list(o.lf_sk); for(const s of this.list(sk)) K.includes(s)?has.push(I.sk[s][1]):miss.push(['Skill','',I.sk[s][1],q=>{ const l=this.list(q.lf_sk); if(!l.includes(s)) q.lf_sk=[...l,s].join(' '); },'']); return {miss,has}; },
  grant(o,id){ for(const m of this.needs(id,o).miss) m[3](o); const l=this.list(o.lf_job); if(!l.includes(id)) o.lf_job=[...l,id].join(' '); return o; },
  /* an older save may name a job whose needs have changed since */
  mend(o){ const l=this.list(o.lf_job).filter(j=>this.tab().jb[j]); o.lf_edu??='hs'; o.lf_job=''; for(const j of l) this.grant(o,j); return o; },
  jobs(o=S){ return this.list(o.lf_job).map(j=>this.tab().jb[j]).filter(Boolean); },
  asks(i,o=S){ return [...new Set(this.jobs(o).flatMap(j=>this.list(j[i])))]; },
  works(L,the){ return this.join(L.map(j=>the?j[1].toLowerCase():this.an(j[1]))); },
  school(o=S){ const I=this.tab(),d=this.list(o.lf_deg).map(x=>I.deg[x]?.[1]).filter(Boolean); return (I.edu[o.lf_edu]||I.edu.hs)[1]+(this.rank(o)>1&&d.length?' in '+this.join(d):''); },
  title(o=S){ const I=this.tab(),J=this.jobs(o),L=this.list(o.lf_cert).filter(c=>I.cert[c]); return [J.length?J.map((j,i)=>i?j[1].toLowerCase():j[1]).join(', '):'No job yet',this.school(o),!L.length?'':L.length<3?L.map(c=>I.cert[c][1]).join(', '):L.length+' licenses'].filter(Boolean).join(' \u00b7 '); },
  /* ---- the numbers. Each remembers what it is made of */
  stats(o=S){ const I=this.tab(),R=Object.fromEntries(this.STATS.map(([k])=>[k,[['Everyone starts with',25]]])), add=(k,why,v)=>{ if(Math.abs(v)>=.5) R[k].push([why,Math.round(v)]); }, c=clamp;
    const mu=o.muscle??.55,we=o.weight??.45,age=o.age??26,ht=o.ht??66; add('str','Muscle',(mu-.35)*36); add('str','Size',c((we-.45)*8+(ht-66)*.35,-6,8)); add('sta','Muscle',(mu-.4)*12); add('sta','Weight',-c(we-.6,0,1.6)*14); add('agi','Weight',-c(we-.55,0,1.6)*14); add('agi','Muscle',(mu-.4)*7); const old=c((age-38)/40,0,1); add('str','Age',-old*11); add('sta','Age',-old*12); add('agi','Age',-old*14); add('wis','Age',c((age-22)/50,0,1.1)*16); add('int','Age',c((age-18)/14,0,1)*2);
    const m=k=>o['mind_'+k]||0, P=(k,t,l,v)=>add(k,l,m(t)*v); P('cha','outgoing','Outgoing or shy',8); P('cha','warm','Warmth',5); P('cha','funny','Humor',4); P('cou','brave','Bravery',14); P('sta','driven','Drive',5); P('int','curious','Curiosity',6); P('cre','curious','Curiosity',5); P('cre','romantic','Romantic or practical',4); P('han','romantic','Practical or romantic',-3); P('han','patient','Patience',4); P('wis','patient','Patience',5); P('wis','calm','Calm',5); P('int','orderly','Orderliness',3); P('cou','hopeful','Hope',3); P('cha','honest','Honesty',2);
    const e=I.edu[o.lf_edu]||I.edu.hs; this.fx(e[2],(k,v)=>add(k,e[1],v)); if(e[3]>1) for(const q of this.list(o.lf_deg)) if(I.deg[q]) this.fx(I.deg[q][2],(k,v)=>add(k,I.deg[q][1]+' degree',v)); for(const q of this.list(o.lf_cert)) if(I.cert[q]) this.fx(I.cert[q][2],(k,v)=>add(k,I.cert[q][1],v));
    for(const s of this.list(o.lf_sk)) if(I.sk[s]) this.fx(I.sk[s][2],(k,v)=>add(k,I.sk[s][1],v*1.4)); { /* time is shared out: past six hobbies each one gives a little less */ const H=this.list(o.lf_hb).filter(s=>I.hb[s]),q=Math.min(1,6/(H.length||1)),T={}; for(const s of H) this.fx(I.hb[s][2],(k,v)=>{ if(q===1) add(k,I.hb[s][1]+' (hobby)',v); else T[k]=(T[k]||0)+v*q; }); for(const k in T) add(k,H.length+' hobbies',T[k]); } this.jobs(o).forEach((j,i)=>this.fx(j[7],(k,v)=>add(k,'Working as '+this.an(j[1]),v*(i?1:1.6))));
    return this.STATS.map(([k,l])=>{ const t=R[k].reduce((a,x)=>a+x[1],0), v=t<=60?t:60+40*(1-Math.exp(-(t-60)/45)); return {k,l,v:Math.round(c(v,1,99)),raw:t,why:R[k]}; }); },
  an:n=>(/^[aeiou]/i.test(n)?'an ':'a ')+n.toLowerCase(),
  /* ---- the tab */
  parts:{}, cat:'All', LIM:{lf_sk:10,lf_hb:1e9},
  view(part){ const d=el('div','life'); this.parts[part]=d; this['p_'+part](d); return d; },
  paint(){ for(const k in this.parts){ const d=this.parts[k]; if(d.isConnected){ const y=d.querySelector('.scr')?.scrollLeft||0; d.innerHTML=''; this['p_'+k](d); const s=d.querySelector('.scr'); if(s) s.scrollLeft=y; } } UI.counts(); },
  /* a change made elsewhere (undo, reset) may leave a job without what it needs */
  settle(){ const L=this.list(S.lf_job), bad=L.filter(j=>this.needs(j).miss.length); if(bad.length){ S.lf_job=L.filter(j=>!bad.includes(j)).join(' '); UI.toast('No longer working as '+this.works(bad.map(j=>this.tab().jb[j]))); } },
  set(o){ const k=Object.keys(o).filter(q=>S[q]!==o[q]); if(!k.length) return; Object.assign(S,o); UI.changed(k,true); this.paint(); },
  who(){ return S.name||'your character'; },
  chip(t,on,f,o={}){ const b=el('button','chip'+(o.cls||''),t); b.type='button'; b.setAttribute('aria-pressed',!!on); b.onclick=f; return b; },
  p_stats(d){ const t=el('p','mind',''); t.textContent=this.title(); d.append(t); const g=el('div','stats'); for(const s of this.stats()){ const b=el('button','stat'); b.type='button'; b.innerHTML=`<span></span><b>${s.v}</b><i><u style="width:${s.v}%"></u></i>`; b.firstChild.textContent=s.l; b.setAttribute('aria-label',s.l+' '+s.v+'. See where it comes from'); b.onclick=()=>UI.sheet(s.l+' '+s.v,q=>{ q.append(el('p','','What it is made of:')); const l=el('div','why'); for(const [w,v] of s.why){ const r=el('div'); const a=el('span'); a.textContent=w; const n=el('b','',(v>0?'+':'\u2212')+Math.abs(v)); if(v<0) n.className='neg'; r.append(a,n); l.append(r); } q.append(l); if(s.raw>60) q.append(el('p','','Past 60 every further point counts for a little less.')); }); g.append(b); } d.append(g); const w=el('div','chips'); { const q=el('button','wide pri','See the full bio'); q.style.width='100%'; q.style.marginBottom='8px'; q.onclick=()=>UI.bio(true); d.append(q); } w.append(this.chip('Surprise me',0,()=>{ const o={}; this.roll(o); this.set(o); }),this.chip('Start fresh',0,()=>this.set({lf_edu:'hs',lf_deg:'',lf_cert:'',lf_sk:'',lf_hb:'',lf_job:''}))); d.append(w); },
  /* taking something away that the job depends on */
  loses(o,what,then){ const L=this.list(S.lf_job), t={...S,...o}, bad=L.filter(j=>this.needs(j,t).miss.length); if(!bad.length) return then(o); const n=this.works(bad.map(j=>this.tab().jb[j])); UI.sheet(bad.length>1?'Leave these jobs?':'Leave the job?',b=>{ const p=el('p'); p.textContent=`${this.who()} works as ${n}, and that needs ${what}.`; const y=el('button','wide pri',bad.length>1?'Change it and leave those jobs':'Change it and leave the job'), x=el('button','wide','Keep things as they are'); y.onclick=()=>{ $('#sheet').close(); then({...o,lf_job:L.filter(j=>!bad.includes(j)).join(' ')}); }; x.onclick=()=>$('#sheet').close(); b.append(p,y,x); }); },
  p_edu(d){ const I=this.tab(),r=this.rank(); d.append(el('p','lh','School')); const g=el('div','chips'); this.EDU.forEach(([k,l],i)=>g.append(this.chip(l,r===i,()=>{ const o={lf_edu:k}; if(i<2) o.lf_deg=''; else if(!S.lf_deg) o.lf_deg='business'; this.loses(o,'more schooling',q=>this.set(q)); }))); d.append(g);
    if(r>1){ const md=this.list(S.lf_deg); d.append(el('p','lh',md.length>1?'Degrees ('+md.length+')':'Degree in')); const w=el('div','chips'); for(const [k,l] of this.DEG){ const on=md.includes(k); w.append(this.chip(l,on,()=>{ const o={lf_deg:on?md.filter(x=>x!==k).join(' '):[...md,k].join(' ')}; on?this.loses(o,'that degree',q=>this.set(q)):this.set(o); })); } d.append(w); } else d.append(el('p','lh dim','Choose a college level to pick a degree.'));
    const lc=this.list(S.lf_cert), rq=this.asks(5); d.append(el('p','lh','Trades, licenses and certifications')); d.append(el('p','lh dim',lc.length?lc.length+' held. Tap to add or remove':'Choose as many as you like')); for(const [t,f] of [['Medical',c=>/^t_(med|anes|surg|em|ped|card|rad|psych|ob|rn|np|crna|pa|dent|hyg|pharm|pt|opt|couns|xray|midw|vetl|emt|cpr|massage|hypno)$/.test(c)],['Trades',c=>/^t_(carp|elec|plumb|weld|auto|hvac|cook|hair|truck|dive|moto)$/.test(c)],['Professional',()=>true]]){ const c=el('div','chips'); d.append(el('p','lh sub',t)); for(const [k,l] of this.CERT){ if(this._ct?.[k]&&this._ct[k]!==t) continue; if(!this._ct?.[k]){ if(!f(k)) continue; (this._ct??={})[k]=t; } const on=lc.includes(k); c.append(this.chip(l+(rq.includes(k)?' \u2022':''),on,()=>{ const o={lf_cert:on?lc.filter(x=>x!==k).join(' '):[...lc,k].join(' ')}; on?this.loses(o,l,q=>this.set(q)):this.set(o); })); } d.append(c); } if(rq.length) d.append(el('p','lh dim','\u2022 needed for the job')); },
  pick(key,id,label){ const l=this.list(S[key]), on=l.includes(id), req=key==='lf_sk'?this.asks(6):[]; if(on) return this.loses({[key]:l.filter(x=>x!==id).join(' ')},label.toLowerCase(),q=>this.set(q)); if(l.filter(x=>!req.includes(x)).length>=this.LIM[key]){ UI.toast('Ten skills is a full life. Let one go first'); return; } this.set({[key]:[...l,id].join(' ')}); },
  p_skills(d){ const l=this.list(S.lf_sk), req=this.asks(6); const n=l.filter(x=>!req.includes(x)).length; d.append(el('p','lh dim',`${n} of ${this.LIM.lf_sk} chosen${req.length?', plus what the job needs':''}`)); for(const [t,L] of this.SK){ d.append(el('p','lh',t)); const g=el('div','chips'); for(const [k,a] of L) g.append(this.chip(a+(req.includes(k)?' \u2022':''),l.includes(k),()=>this.pick('lf_sk',k,a))); d.append(g); } if(req.length) d.append(el('p','lh dim','\u2022 needed for the job')); },
  p_hobbies(d){ const l=this.list(S.lf_hb); d.append(el('p','lh dim',l.length?l.length+' chosen. Add as many as you like':'Choose as many as you like')); const g=el('div','chips'); for(const [k,a] of this.HB) g.append(this.chip(a,l.includes(k),()=>this.pick('lf_hb',k,a))); d.append(g); },
  p_job(d){ const mine=this.list(S.lf_job); if(mine.length) d.append(el('p','lh dim',mine.length>1?mine.length+' jobs held. Tap one to quit it, or add more':'Tap another job to hold more than one')); const C=['All','Ready now',...new Set(this.JB.map(j=>j[2]))], s=el('div','seg scr'); for(const c of C){ const b=el('button','',c); b.type='button'; b.setAttribute('aria-pressed',this.cat===c); b.onclick=()=>{ this.cat=c; this.paint(); }; s.append(b); } d.append(s); const g=el('div','jobs'); let k=0; for(const j of this.JB){ const n=this.needs(j[0]).miss.length; if(this.cat!=='All'&&(this.cat==='Ready now'?n&&!mine.includes(j[0]):j[2]!==this.cat)) continue; k++; const b=el('button','job'); b.type='button'; b.setAttribute('aria-pressed',mine.includes(j[0])); const a=el('span'); a.textContent=j[1]; const q=el('small','',mine.includes(j[0])?'Current job':n?'Needs '+n+(n>1?' things':' thing'):'Ready'); if(!n) b.classList.add('ok'); b.append(a,q); b.onclick=()=>this.apply(j[0]); g.append(b); } d.append(g); if(!k) d.append(el('p','lh dim','Nothing here yet. Add skills or schooling, or pick any job and get what it needs.')); },
  /* taking a job: straight away when everything is there, otherwise only after a clear yes */
  apply(id){ const j=this.tab().jb[id]; const mine=this.list(S.lf_job); if(mine.includes(id)){ UI.sheet(j[1],b=>{ const p=el('p'); p.textContent=this.who()[0].toUpperCase()+this.who().slice(1)+' works as '+this.an(j[1])+'.'; const h=this.needs(id).has; b.append(p); if(h.length) b.append(this.rows(h.map(x=>[x,'\u2713']))); const q=el('button','wide','Quit this job'), x=el('button','wide pri','Keep it'); q.onclick=()=>{ $('#sheet').close(); this.set({lf_job:mine.filter(x=>x!==id).join(' ')}); }; x.onclick=()=>$('#sheet').close(); b.append(x,q); }); return; }
    const {miss,has}=this.needs(id); if(!miss.length){ this.set({lf_job:[...mine,id].join(' ')}); UI.toast(this.who()+' is now '+(mine.length?'also ':'')+this.an(j[1])); return; }
    UI.sheet('Become '+this.an(j[1])+'?',b=>{ const p=el('p'); p.textContent='This job needs a few things '+this.who()+' does not have yet. Say yes and they will be changed:'; b.append(p); b.append(this.rows(miss.map(m=>[m[0]==='Skill'?'Learn '+m[2].toLowerCase():m[0]==='License'?m[2]:m[0]+': '+(m[1]&&m[1]!=='None'?m[1]+' \u2192 ':'')+m[2],m[0]==='Education'?'':'+',m[4]]),'new')); if(has.length){ b.append(el('p','','Already there:')); b.append(this.rows(has.map(x=>[x,'\u2713']))); } if(mine.length){ const o=el('p'); o.textContent=this.who()+' keeps working as '+this.works(this.jobs())+' too.'; b.append(o); } const y=el('button','wide pri','Update and take the job'), x=el('button','wide','Not now'); y.id='jobYes'; y.onclick=()=>{ $('#sheet').close(); const o={lf_edu:S.lf_edu,lf_deg:S.lf_deg,lf_cert:S.lf_cert,lf_sk:S.lf_sk,lf_job:S.lf_job}; this.grant(o,id); this.set(o); UI.toast(this.who()+' is now '+(mine.length?'also ':'')+this.an(j[1])); }; x.onclick=()=>$('#sheet').close(); b.append(y,x); }); },
  rows(L,c=''){ const l=el('div','why '+c); for(const [t,m,s] of L){ const r=el('div'), a=el('span'); a.textContent=t; if(s){ const q=el('small'); q.textContent=s; a.append(q); } r.append(a,el('b','',m)); l.append(r); } return l; },
  /* a believable life at random: a job, what it takes, and a few things of their own */
  roll(o){ const pk=a=>a[Math.random()*a.length|0], age=o.age??S.age??26; Object.assign(o,{lf_edu:pk(['hs','hs','hs','assoc','bach','bach','none']),lf_deg:'',lf_cert:'',lf_sk:'',lf_hb:'',lf_job:''}); if(this.rank(o)>1) o.lf_deg=pk(this.DEG)[0]; if(Math.random()<.92){ const J=this.JB.filter(j=>age>=[18,18,20,22,24,27][this.tab().edu[j[3]][3]]); this.grant(o,pk(J)[0]); if(Math.random()<.18) this.grant(o,pk(J.filter(j=>this.tab().edu[j[3]][3]<=Math.max(1,this.rank(o))&&!j[4]))[0]); } const all=this.SK.flatMap(g=>g[1]).map(x=>x[0]), sk=new Set(this.list(o.lf_sk)); for(let n=2+(Math.random()*4|0);n--;) sk.add(pk(all)); o.lf_sk=[...sk].join(' '); const hb=new Set(); for(let n=2+(Math.random()*3|0);n--;) hb.add(pk(this.HB)[0]); o.lf_hb=[...hb].join(' '); return o; }
};
for(const [who,job,hb] of [['Mara Quill','guide','hike camp photos'],['Torvald Ash','carpenter','wood fishing camp'],['Tomas Okoro','professor','chess reading stars'],['Zuri Adeyemi','trainer','jog gym dancing'],['Juno Ashdown','photographer','hike photos travel'],['Dakota Vance','courier','moto camp cars'],['Vesper Lane','singer','poetry stars karaoke']]){ const p=PRESETS.find(q=>q.who===who); if(p){ p.s.lf_edu??='hs'; Life.grant(p.s,job); p.s.lf_hb=hb; } }
/* ============================================================
   BIO: everything about the character on one card, under the character itself
   ============================================================ */
Object.assign(Life,{
  hue(hex,eyes){ const c=new THREE.Color(hex||'#444'),h={}; c.getHSL(h,THREE.SRGBColorSpace); const H=h.h*360,s=h.s,l=h.l; if(!eyes){ if(l<.09) return 'black'; if(s<.14) return l>.72?'white':l>.4?'gray':'dark gray'; if(H<14||H>345) return l<.22?'dark auburn':'red'; if(H<24) return l<.2?'dark brown':l<.36?'auburn':'copper'; if(H<52) return l<.17?'dark brown':l<.33?'brown':l<.5?'light brown':'blond'; } else { if(l<.10) return 'black'; if(s<.13) return 'gray'; if(H<48) return l<.2?'dark brown':l<.42?'brown':H>36?'amber':'hazel'; } return H<70?'gold':H<165?'green':H<195?'teal':H<255?'blue':H<290?'violet':H<330?'pink':'red'; },
  tall(){ return Math.floor(S.ht/12)+'\u2032'+Math.round(S.ht%12)+'\u2033'; },
  build(){ const m=S.muscle,w=S.weight; return w>1.35?'very heavy':w>.95?(m>.7?'big and powerful':'heavyset'):w>.68?(m>.7?'broad and strong':'full-figured'):w<.25?(m>.65?'lean and wiry':'slight'):m>.82?'very muscular':m>.66?'athletic':m<.3?'soft':'average'; },
  join:a=>a.length<2?a[0]||'':a.slice(0,-1).join(', ')+' and '+a[a.length-1],
  hairs(){ if(!S.hair) return 'No hair'; const c=S.grey>.6?'gray':this.hue(S.hairRoot); return S.hair+', '+c+(S.streakA>.25?' with '+this.hue(S.streak)+' streaks':''); },
  worn(){ return (S.outfit?[S.outfit]:[S.top,S.bottom]).concat(S.shoes,S.hat,S.mask,S.glasses,S.pack).filter(Boolean); },
  story(){ const I=this.tab(),n=(S.name||'').trim().split(/\s+/)[0]||'This character',J=this.jobs(),r=this.rank(),e=I.edu[S.lf_edu]||I.edu.hs,low=a=>a.map(x=>x.toLowerCase()), hb=low(this.list(S.lf_hb).map(k=>I.hb[k]?.[1]).filter(Boolean)), sk=low(this.list(S.lf_sk).map(k=>I.sk[k]?.[1]).filter(Boolean)), st=this.stats().slice().sort((a,b)=>b.v-a.v), own=n.endsWith('s')?n+'\u2019':n+'\u2019s'; const o=[];
    o.push(`${n} is ${S.age} years old and ${J.length?'works as '+this.works(J):'between jobs'}.`); if(r>1) o.push(`${n} holds ${this.an(e[1]).replace(/bachelor's/,'bachelor\u2019s').replace(/master's/,'master\u2019s')}${S.lf_deg?' in '+this.join(this.list(S.lf_deg).map(x=>I.deg[x][1].toLowerCase())):''}.`); if(sk.length) o.push(`People count on ${n} for ${this.join(sk.slice(0,3))}.`); if(hb.length) o.push(`Free time goes to ${hb.length>5?this.join([...hb.slice(0,4),(hb.length-4)+' other things']):this.join(hb)}.`); const w=Mind.words(); if(!/^Balanced/.test(w)) o.push(`Friends would say ${w[0].toLowerCase()+w.slice(1)}`); o.push(`${own} strongest sides are ${st[0].l.toLowerCase()} and ${st[1].l.toLowerCase()}.`); return o.join(' '); },
  /* somebody else's bio, on a sheet */
  meet(name,raw,pic,lbs){ const c=raw?null:UI.store().find(q=>q.n===name); if(c){ raw=JSON.parse(c.s); pic=c.t; } if(!raw) return false; UI.sheet('Bio',b=>{ if(pic){ const i=el('img','face'); i.src=pic; i.alt=''; b.append(i); } const d=el('div'); b.append(d); const own=JSON.stringify(S), o={...DEF,...migrate(raw),name}; try{ Object.assign(S,o); this.other=1; this.net=!c; this.lb=lbs; this.bio(d); }finally{ this.other=this.net=0; for(const k in S) if(!(k in JSON.parse(own))) delete S[k]; Object.assign(S,JSON.parse(own)); } }); return true; },
  weighs(){ const n=S.wtSep?S.wtOwn:this.other?this.lb:Char.lbs; return n?n+' lb':''; },
  bio(d){ d.innerHTML=''; const I=this.tab(),b=el('div','life bio'); d.append(b); const h=el('h2'); h.textContent=S.name||'Unnamed'; const J=this.jobs(), sub=el('p','sub'); sub.textContent=[J.map((j,i)=>i?j[1].toLowerCase():j[1]).join(', ')||'No job yet','Age '+S.age,this.tall(),this.weighs()].filter(Boolean).join(' \u00b7 '); const st=el('p','tale'); st.textContent=this.story(); b.append(h,sub,st); if(!this.other){ const n=UI.whole(),p=el('div','prog'+(n>99?' full':''),`<b>Character ${n}% complete</b><i><u style="width:${n}%"></u></i>`); b.append(p); }
    const head=t=>b.append(el('h3','',t)), facts=L=>{ const l=el('dl'); for(const [k,v] of L) if(v){ const a=el('dt','',k),c=el('dd'); c.textContent=v; l.append(a,c); } b.append(l); }, tags=L=>{ const w=el('div','tags'); for(const x of L){ const s=el('span'); s.textContent=x; w.append(s); } b.append(w); };
    head('Stats'); const g=el('div','stats'); for(const s of this.stats()){ const q=el('div','stat'); q.innerHTML=`<span></span><b>${s.v}</b><i><u style="width:${s.v}%"></u></i>`; q.firstChild.textContent=s.l; g.append(q); } b.append(g);
    head('Appearance'); const eye=S.irisPhoto?'Photo iris':this.hue(S.irisIn,1), cap=t=>t[0].toUpperCase()+t.slice(1); facts([['Looks',S.ageSep&&Math.abs(S.ageLook-S.age)>2?'About '+S.ageLook:''],['Height',this.tall()],['Weight',this.weighs()],['Build',cap(this.build())],['Eyes',cap(eye)+(S.hetero?' and '+this.hue(S.iris2In,1):'')],['Hair',this.hairs()],['Facial hair',[S.beard,S.stache].filter(Boolean).join(', ')],['Wearing',this.worn().join(', ')],['Camps with',Gear.own().map(k=>Gear.KIT.find(x=>x[0]===k)[1]).join(', ')]]);
    if(!this.net){ const me=S.name||'', R=this.other?[['To you',Cast.rel(me)?'Your '+Cast.rel(me):'']]:[['Relationships',UI.store().filter(c=>c.rel&&c.n!==me).map(c=>c.n+' ('+c.rel+')').join(', ')]]; if(R[0][1]){ head(this.other?'Relationship':'People'); facts(R); } }
    head('Education and work'); facts([[J.length>1?'Jobs':'Job',J.map(j=>j[1]).join(', ')||'None yet'],['Education',this.school()],['Licenses',this.list(S.lf_cert).map(c=>I.cert[c]?.[1]).filter(Boolean).join(', ')]]);
    const sk=this.list(S.lf_sk).map(k=>I.sk[k]?.[1]).filter(Boolean),hb=this.list(S.lf_hb).map(k=>I.hb[k]?.[1]).filter(Boolean); if(sk.length){ head('Skills'); tags(sk); } if(hb.length){ head('Hobbies'); tags(hb); }
    head('Personality'); const m=el('div','mindl'); for(const [t,lo,hi] of Mind.T){ const v=S['mind_'+t]||0,r=el('div'); r.innerHTML=`<span class="${v<-.08?'on':''}">${lo}</span><i><u style="left:${50+Math.min(0,v)*50}%;width:${Math.max(1.5,Math.abs(v)*50)}%"></u></i><span class="${v>.08?'on':''}">${hi}</span>`; m.append(r); } b.append(m);
    if(this.other) return; const e=el('button','wide pri','Edit life and job'); e.style.width='100%'; e.onclick=()=>{ UI.tab='life'; UI.bio(false); }; b.append(e); }
});
/* ============================================================
   CAST: your own saved characters, turned into light figures that can appear in the scenes. Each is dressed by the
   creator itself, painted onto one sheet, simplified, and posed for their own body; the result is kept in the browser.
   ============================================================ */
const simplifier=()=>{ // This file is part of meshoptimizer library and is distributed under the terms of MIT License.
// Copyright (C) 2016-2026, by Arseny Kapoulkine (arseny.kapoulkine@gmail.com)
var MeshoptSimplifier = (function () {
	// Built with clang version 22.1.0-wasi-sdk
	// Built from meshoptimizer 1.3
	var wasm =
		'b9H79Tebbbe;veC9Geueu9Geub9Gbb9Gsuuuuuuuuuuuu99uueu9Gvuuuuub9Gruuuuuuub9Gouuuuuue999Gvuuuuueu9Gzuuuuuuuuuuu99uuuub9Gquuuuuuu99uueu9GPuuuuuuuuuuu99uueu9Gquuuuuuuu99ueu9Gruuuuuu99eu9Gwuuuuuu99ueu9Giuuue999GDuuuuuuuuueu9Gkuuuuuuuu99uub9Gluuuueu9Gluuuub9Giuuueui3EdilvorlwDiqkrxmPszdHObAAbeAlve9Weiiviebeoweuecj:Gdkr:Sdmo9TW9T9VV95dbH9F9F939H79T9F9J9H229F9Jt9VV7bbz9TW79O9V9Wt9F79P9T9W29P9M95bw8E9TW79O9V9Wt9F79P9T9W29P9M959x9Pt9OcttV9P9I91tW7bD8A9TW79O9V9Wt9F79P9T9W29P9M959x9Pt9O9v9W9K9HtWbqQ9TW79O9V9Wt9F79P9T9W29P9M959t29V9W9W95bkX9TW79O9V9Wt9F79P9T9W29P9M959qV919UWbmQ9TW79O9V9Wt9F79P9T9W29P9M959q9V9P9Ut7bPX9TW79O9V9Wt9F79P9T9W29P9M959t9J9H2WbsP9TW79O9V9Wt9FVW9TW79Obza9TW79O9V9Wt9F9V9Wt9P9T9P96W9wWVtW94SWt9J9O9sW9T9H9WbA59TW79O9V9Wt9F9NW9UWV9HtW9q9V79Pt9P9V9U9sW9T9H9WbCl79IV9RbXDwebcekdKYq:p:1dElbzOk:Q:tekYue99iuQ99eui99Due99xue9:w998Jjjjjbcj;sb9Rgs8Kjjjjbcbhzasc:Cefcbc;Kbz:xjjjb8AdnabaeSmbabaeadcdtz:wjjjb8AkdnamcdGTmbalcrfci4cbyd;y:L:cjbHjjjjbbhHasc:Cefasyd;8egecdtfaHBdbasaecefBd;8ecbhlcbhednadTmbabheadhOinaHaeydbci4fcb86bbaeclfheaOcufgOmbkcbhlabheadhOinaHaeydbgAci4fgCaCRbbgCceaAcrGgAtV86bbaCcu7aA4ceGalfhlaeclfheaOcufgOmbkcualcdtalcFFFFi0Ehekaecbyd;y:L:cjbHjjjjbbhzasc:Cefasyd;8egecdtfazBdbasaecefBd;8ealcd4alfhOcehHinaHgecethHaeaO6mbkcbhXcuaecdtgOaecFFFFi0Ecbyd;y:L:cjbHjjjjbbhHasc:Cefasyd;8egAcdtfaHBdbasaAcefBd;8eaHcFeaOz:xjjjbhQdnadTmbaecufhLcbhKindndnaQabaKcdtfgYydbgAc:v;t;h;Ev2aLGgOcdtfgCydbgHcuSmbceheinazaHcdtfydbaASmdaOaefhHaecefheaQaHaLGgOcdtfgCydbgHcu9hmbkkazaXcdtfaABdbaCaXBdbaXhHaXcefhXkaYaHBdbaKcefgKad9hmbkkaQcbyd;C:L:cjbH:bjjjbbasasyd;8ecufBd;8ekcbh8AcualcefgecdtaecFFFFi0Ecbyd;y:L:cjbHjjjjbbhKasc:Cefasyd;8egecdtfaKBdbasaKBdNeasaecefBd;8ecuadcitadcFFFFe0Ecbyd;y:L:cjbHjjjjbbhEasc:Cefasyd;8egecdtfaEBdbasaEBd:yeasaecefBd;8eascNefabadalcbz:cjjjbcualcdtgealcFFFFi0Eg3cbyd;y:L:cjbHjjjjbbhHasc:Cefasyd;8egOcdtfaHBdbasaOcefBd;8ea3cbyd;y:L:cjbHjjjjbbhXasc:Cefasyd;8egOcdtfaXBdbasaOcefBd;8eaHaXaialavazasc:Cefz:djjjbalcbyd;y:L:cjbHjjjjbbh5asc:Cefasyd;8egOcdtfa5BdbasaOcefBd;8ea3cbyd;y:L:cjbHjjjjbbhOasc:Cefasyd;8egAcdtfaOBdbasaAcefBd;8ea3cbyd;y:L:cjbHjjjjbbhAasc:Cefasyd;8egCcdtfaABdbasaCcefBd;8eaOcFeaez:xjjjbh8EaAcFeaez:xjjjbh8FdnalTmbindnaKa8AgAcefg8AcdtfydbgCaKaAcdtgefydbgOSmbaCaO9RhYaEaOcitfhaa8Faefhha8EaefhLcbhCindndnaaaCcitfydbgQaA9hmbaLaABdbahaABdbxekdnaKaQcdtggfgeclfydbgOaeydbgeSmbaOae9RhOaEaecitfheinaeydbaASmdaecwfheaOcufgOmbkka8FagfgeaAaQaeydbcuSEBdbaLaQaAaLydbcuSEBdbkaCcefgCaY9hmbkka8Aal9hmbkaHhOaXhAa8EhQa8FhCcbheindndnaeaOydbgL9hmbdnaeaAydbgL9hmbaQydbhLdnaCydbgYcu9hmbaLcu9hmba5aefcb86bbxikdnaYcuSmbaLcuSmbaeaYSmbaHaYcdtfydbaHaLcdtfydb9hmba5aefcd86bbxika5aefhadnaeaYSmbaeaLSmbaace86bbxikaacv86bbxdkdnaeaXaLcdtgYfydb9hmbdnaCydbgacuSmbaeaaSmbaQydbggcuSmbaeagSmba8FaYfydbghcuSmbahaLSmba8EaYfydbgYcuSmbaYaLSmbaHaacdtfydbgLaHaYcdtfydb9hmbaLaHagcdtfydbgYSmbaYaHahcdtfydb9hmba5aefcd86bbxika5aefcv86bbxdka5aefcv86bbxeka5aefa5aLfRbb86bbkaOclfhOaAclfhAaQclfhQaCclfhCalaecefge9hmbkdnamcaGTmbcbh8Jindndna5a8Jfg8KRbbg8Lc9:fPlbeebekdndndnaHa8Jcdtfydbgea8J9hmbcbhYcbh8MaqTmednazTmbcbh8Ma8JheinaqazaecdtgefydbfRbbce4a8MVceGh8MaXaefydbgea8J9hmbxikkcbh8Ma8JheinaqaefRbbce4a8MVceGh8MaXaecdtfydbgea8J9hmbxdkka5aefRbbhexeka8JheindnaKaecdtg8AfgeclfydbgOaeydbgeSmbaOae9RhgaEaecitfhhaHa8AfhacbhLinahaLcitfydbgQhednindnaKaecdtgCfgeclfydbgOaeydbgeSmbaOae9RhOaEaecitfheaaydbhAdninaHaeydbcdtfydbaASmeaecwfheaOcufgOTmdxbkkcbhexdkaXaCfydbgeaQ9hmbkcehekaYaeVhYaLcefgLag9hmbkkaXa8Afydbgea8J9hmbka8LclciaYceGEa8MEheka8Kae86bbka8Jcefg8Jal9hmbkkdnaqTmbdndnazTmbazheaHhOalhAindnaqaeydbfRbbceGTmba5aOydbfcv86bbkaeclfheaOclfhOaAcufgAmbxdkkaqheaHhOalhAindnaeRbbceGTmba5aOydbfcv86bbkaecefheaOclfhOaAcufgAmbkkaHhealhAa5hOindna5aeydbfRbbcv9hmbaOcv86bbkaeclfheaOcefhOaAcufgAmbkkamceGTmba5healhOindndnaeRbbcufPlbeebekaecv86bbkaecefheaOcufgOmbkkcbh8Ncualcx2alc;v:Q;v:Qe0Ecbyd;y:L:cjbHjjjjbbh8Kasc:Cefasyd;8egecdtfa8KBdbasaecefBd;8eascbBd:qeas9cb83i1ea8Kaialavazasc1efz:ejjjbhydndnaDmbcbh8PcbhaxekcbhaawhecbhOindnaeIdbJbbbb9ETmbasaacdtfaOBdbaacefhakaeclfheaDaOcefgO9hmbkcuaaal2gecdtaecFFFFi0Ecbyd;y:L:cjbHjjjjbbh8Pasc:Cefasyd;8egecdtfa8PBdbasaecefBd;8ealTmbdnaambcbhaxekarcd4hgdnazTmbaacdthhcbhLa8PhYinaoazaLcdtfydbag2cdtfhQasheaYhOaahAinaOaQaeydbcdtgCfIdbawaCfIdbNUdbaeclfheaOclfhOaAcufgAmbkaYahfhYaLcefgLal9hmbxdkkaacdthhcbhLa8PhYinaoaLag2cdtfhQasheaYhOaahAinaOaQaeydbcdtgCfIdbawaCfIdbNUdbaeclfheaOclfhOaAcufgAmbkaYahfhYaLcefgLal9hmbkkcualc8S2gOalc;D;O;f8U0EgCcbyd;y:L:cjbHjjjjbbheasc:Cefasyd;8egAcdtfaeBdbasaAcefBd;8eaecbaOz:xjjjbhIcbh8RcbhgdnaaTmbcbh8NaCcbyd;y:L:cjbHjjjjbbhgasc:Cefasyd;8egecdtfagBdbasaecefBd;8eagcbaOz:xjjjb8Acuaaal2gecltgOaecFFFFb0Ecbyd;y:L:cjbHjjjjbbh8Rasc:Cefasyd;8egecdtfa8RBdbasaecefBd;8ea8RcbaOz:xjjjb8AamcjjjjdGTmbcualcltgealcFFFFb0Ecbyd;y:L:cjbHjjjjbbh8Nasc:Cefasyd;8egOcdtfa8NBdbasaOcefBd;8ea8Ncbaez:xjjjb8AkdnadTmbcbhQabhOina8KaOclfydbgLcx2fgeIdba8KaOydbgYcx2fgAIdbg8S:tgRa8KaOcwfydbghcx2fgCIdlaAIdlg8U:tg8VNaeIdla8U:tg8WaCIdba8S:tg8XN:tg8Ya8YNa8WaCIdwaAIdwg8Z:tg80NaeIdwa8Z:tg8Wa8VN:tg81a81Na8Wa8XNaRa80N:tg80a80NMMg8V:rhBa8Yh8Xa80h8Wa81hRdna8VJbbbb9EgATmba8YaB:vh8Xa80aB:vh8Wa81aB:vhRkaIaHaYcdtfydbgCc8S2fgeaRaB:rg8VaRNNg83aeIdbMUdbaea8Wa8Va8WNgUNg85aeIdlMUdlaea8Xa8Va8XNg86Ng87aeIdwMUdwaeaRaUNgUaeIdxMUdxaea86aRNg88aeIdzMUdzaea8Wa86Ng89aeIdCMUdCaeaRa8Va8Xa8ZNaRa8SNa8Ua8WNMM:mg8:Ng86NgRaeIdKMUdKaea8Wa86Ng8WaeId3MUd3aea8Xa86Ng8XaeIdaMUdaaea86a8:Ng86aeId8KMUd8Kaea8VaeIdyMUdyaIaHaLcdtfydbgLc8S2fgea83aeIdbMUdbaea85aeIdlMUdlaea87aeIdwMUdwaeaUaeIdxMUdxaea88aeIdzMUdzaea89aeIdCMUdCaeaRaeIdKMUdKaea8WaeId3MUd3aea8XaeIdaMUdaaea86aeId8KMUd8Kaea8VaeIdyMUdyaIaHahcdtfydbgYc8S2fgea83aeIdbMUdbaea85aeIdlMUdlaea87aeIdwMUdwaeaUaeIdxMUdxaea88aeIdzMUdzaea89aeIdCMUdCaeaRaeIdKMUdKaea8WaeId3MUd3aea8XaeIdaMUdaaea86aeId8KMUd8Kaea8VaeIdyMUdydna8NTmbdnaATmba8YaB:vh8Ya80aB:vh80a81aB:vh81ka8NaCcltfgeaBJbbbZNgRa80Ng8VaeIdlMUdlaeaRa8YNg8WaeIdwMUdwaeaRa81Ng8XaeIdbMUdbaeaRa8S:ma81Na8Ua80N:ta8Za8YN:tNgRaeIdxMUdxa8NaLcltfgea8VaeIdlMUdlaea8WaeIdwMUdwaea8XaeIdbMUdbaeaRaeIdxMUdxa8NaYcltfgea8VaeIdlMUdlaea8WaeIdwMUdwaea8XaeIdbMUdbaeaRaeIdxMUdxkaOcxfhOaQcifgQad6mbkkdnalTmbJq;x8J88J;n;m;m89J:v:;;w8ZamczGEamc;abGEh80cbhOaHhCazhQaIhea8KhAindnaOaCydb9hmbaOhLdnazTmbaQydbhLka80hRdnaqTmbJbbjZa80aqaLfRbbclGEhRkaecxfgLaLIdbJbbbbMUdbaeczfgLaLIdbJbbbbMUdbaecCfgLaLIdbJbbbbMUdbaeaRaecyfgLIdbg8YNgRaeIdbMUdbaeclfgYaRaYIdbMUdbaecwfgYaRaYIdbMUdbaecKfgYaYIdbaAIdbg8WaRN:tUdbaAcwfIdbh8Vaec3fgYaYIdbaRaAclfIdbg8XN:tUdbaecafgYaYIdbaRa8VN:tUdbaec8KfgYIdbh81aLa8YaRMUdbaYa81aRa8Va8VNa8Wa8WNa8Xa8XNMMNMUdbkaCclfhCaQclfhQaec8SfheaAcxfhAalaOcefgO9hmbkkdnadTmbcbh8AabhLinaba8AcdtfhYcbheindna5aLaefydbgCfRbbgOTmba5aYaec:G:G:cjbfydbcdtfydbgQfRbbcFeGgATmbdnaOclSghmbaOci6mbaAclSmbaAcd0mekdnaOcd0mba8EaCcdtfydbaQ9hmekdnaAcd0mba8FaQcdtfydbaC9hmekdndnahmbaAcl9hmekaOciSmeaAciSmekJbbbZJbbbZJbbacaAcdSEaOcdSEhUdna8KaYaec:K:G:cjbfydbcdtfydbcx2fgOIdwa8KaCcx2fgAIdwg86:tg8Sa8KaQcx2fghIdwa86:tg8Xa8XNahIdbaAIdbg8U:tg80a80NahIdlaAIdlg8Z:tg8Va8VNMMg81Na8Xa8Sa8XNaOIdba8U:tg83a80Na8VaOIdla8Z:tg85NMMg8WN:tg8Ya8YNa83a81Na80a8WN:tgRaRNa85a81Na8Va8WN:tg8Wa8WNMMgBJbbbb9ETmba8YaB:rgB:vh8Ya8WaB:vh8WaRaB:vhRkaUa81:rNgBa8Ya86NaRa8UNa8Za8WNMM:mg81Ng87a81Nh88a80a85Na8Va83N:tg81a81Na8Va8SNa8Xa85N:tg8Va8VNa8Xa83Na80a8SN:tg8Xa8XNMMg83:rh80a8Ya87Nh85a8Wa87Nh89aRa87Nh87a8WaBa8YNg8SNh8:a8SaRNhZaRaBa8WNgnNhca8Ya8SNh8Ya8WanNh8WaRaBaRNNh8Sdna83Jbbbb9ETmba81a80:vh81a8Xa80:vh8Xa8Va80:vh8VkaIaHaCcdtfydbc8S2fgOaOIdba8Sa8VaUa80:rNgRa8VNNMg80MUdbaOa8Wa8XaRa8XNg8SNMg83aOIdlMUdlaOa8Ya81aRa81Ng8WNMg8YaOIdwMUdwaOaca8Va8SNMg8SaOIdxMUdxaOaZa8Wa8VNMgUaOIdzMUdzaOa8:a8Xa8WNMg8WaOIdCMUdCaOa87a8VaRa81a86Na8Va8UNa8Za8XNMMg86:mNgRNMg8VaOIdKMUdKaOa89a8XaRNMg8XaOId3MUd3aOa85a81aRNMg81aOIdaMUdaaOa88a86aRN:tgRaOId8KMUd8KaOaBaOIdyMUdyaIaHaQcdtfydbc8S2fgOa80aOIdbMUdbaOa83aOIdlMUdlaOa8YaOIdwMUdwaOa8SaOIdxMUdxaOaUaOIdzMUdzaOa8WaOIdCMUdCaOa8VaOIdKMUdKaOa8XaOId3MUd3aOa81aOIdaMUdaaOaRaOId8KMUd8KaOaBaOIdyMUdykaeclfgecx9hmbkaLcxfhLa8Acifg8Aad6mbkkdnamcjeGTmbalTmbcbh9cindnaKa9cgecdtgOfydbghaKaecefg9ccdtfydbg8M9pmba8Kaecx2fhDaIaHaOfydbgCc8S2fh8AindnaHaEahcitfgeydbgLcdtfydbg8JaC0mbaeydlh8LcuhAaLheindnaKaecdtgYfgeclfydbgOaeydbgeSmbaOae9RhOaEaecitfheindnaHaeydbcdtfydbaC9hmbaAcu9hhQaLhAaQmbaeclfydbhAkaecwfheaOcufgOmbkkaXaYfydbgeaL9hmbkaAaLSmbaAcuSmba8KaLcx2fgeIdbaDIdbg81:tgRa8Ka8Lcx2fgOIdlaDIdlg80:tg8XNaeIdla80:tg8VaOIdba81:tg8YN:tg86a8KaAcx2fgAIdba81:tg8Za8VNaAIdla80:tg83aRN:tg8SNa8VaOIdwaDIdwgB:tg8UNaeIdwaB:tg8Wa8XN:tg85a83a8WNaAIdwaB:tg87a8VN:tgUNa8Wa8YNaRa8UN:tg88a87aRNa8Za8WN:tg89NMMa86a86Na85a85Na88a88NMM:rJ:A:z9z:;Na8Sa8SNaUaUNa89a89NMM:rN9Gmbdna8Ua8Wa8WNaRaRNa8Va8VNMMg8SNa8Wa8Ua8WNa8YaRNa8Va8XNMMg86N:tg8Ua8UNa8Ya8SNaRa86N:tg8Ya8YNa8Xa8SNa8Va86N:tg86a86NMMg8XJbbbb9ETmba8Ua8X:rg8X:vh8Ua86a8X:vh86a8Ya8X:vh8Yka8S:rg8Xa8UaBNa8Ya81Na80a86NMM:mgUNg85aUNhUa8Ua85Nh88a86a85Nh89a8Ya85Nh8:a86a8Xa8UNg85NhZa85a8YNhna8Ya8Xa86NgcNhJa8Ua85Nh8Ua86acNh86a8Ya8Xa8YNNh85dna87a8SNa8Wa87a8WNa8ZaRNa8Va83NMMg8YN:tg8Wa8WNa8Za8SNaRa8YN:tgRaRNa83a8SNa8Va8YN:tg8Va8VNMMg8YJbbbb9ETmba8Wa8Y:rg8Y:vh8Wa8Va8Y:vh8VaRa8Y:vhRka8Aa8AIdba85aRa8XaRNNMg8SMUdba8Aa86a8Va8Xa8VNg8ZNMg86a8AIdlMUdla8Aa8Ua8Wa8Xa8WNg8YNMg8Ua8AIdwMUdwa8AaJaRa8ZNMg8Za8AIdxMUdxa8Aana8YaRNMg83a8AIdzMUdza8AaZa8Va8YNMg85a8AIdCMUdCa8Aa8:aRa8Xa8WaBNaRa81Na80a8VNMMg81:mNg8YNMgRa8AIdKMUdKa8Aa89a8Va8YNMg8Va8AId3MUd3a8Aa88a8Wa8YNMg8Wa8AIdaMUdaa8AaUa81a8YN:tg8Ya8AId8KMUd8Ka8Aa8Xa8XMg8Xa8AIdyMUdyaIa8Jc8S2fgea8SaeIdbMUdbaea86aeIdlMUdlaea8UaeIdwMUdwaea8ZaeIdxMUdxaea83aeIdzMUdzaea85aeIdCMUdCaeaRaeIdKMUdKaea8VaeId3MUd3aea8WaeIdaMUdaaea8YaeId8KMUd8Kaea8XaeIdyMUdykahcefgha8M9hmbkka9cal9hmbkkdnadTmbaaTmbcbhYinJbbbbh80a8KabaYcdtfgeclfydbgLcx2fgOIdwa8Kaeydbghcx2fgAIdwg8Z:tg8Va8VNaOIdbaAIdbg83:tg8Wa8WNaOIdlaAIdlg85:tg8Xa8XNMMg8Sa8Kaecwfydbg8Acx2fgeIdwa8Z:tg8YNa8Va8YNa8WaeIdba83:tg81Na8XaeIdla85:tgBNMMgRa8VN:tJbbbbJbbjZa8Sa8Ya8YNa81a81NaBaBNMMg8UNaRaRN:tg86:va86Jbbbb9BEg86Nh88a8Ua8VNaRa8YN:ta86Nh89a8SaBNaRa8XN:ta86Nh8:a8Ua8XNaRaBN:ta86NhZa8Sa81NaRa8WN:ta86Nhna8Ua8WNaRa81N:ta86Nhca8WaBNa8Xa81N:tgRaRNa8Xa8YNa8VaBN:tgRaRNa8Va81Na8Wa8YN:tgRaRNMM:rJbbbZNhRa8Pahaa2g8JcdtfhOa8Pa8Aaa2g8McdtfhAa8PaLaa2gDcdtfhCa8Z:mhJa85:mh9ea83:mhTascjdfheaahQJbbbbhBJbbbbh86Jbbbbh8SJbbbbh8UJbbbbh8ZJbbbbh83Jbbbbh85Jbbbbh87JbbbbhUinaecwfaRa89aCIdbaOIdbg8Y:tg8XNa88aAIdba8Y:tg81NMg8VNUdbaeclfaRaZa8XNa8:a81NMg8WNUdbaeaRaca8XNana81NMg8XNUdbaecxfaRaJa8VNa9ea8WNa8YaTa8XNMMMg8YNUdbaRa8Va8WNNa8ZMh8ZaRa8Va8XNNa8UMh8UaRa8Wa8XNNa8SMh8SaRa8Ya8YNNaUMhUaRa8Va8YNNa87Mh87aRa8Wa8YNNa85Mh85aRa8Xa8YNNa83Mh83aRa8Va8VNNa86Mh86aRa8Wa8WNNaBMhBaRa8Xa8XNNa80Mh80aOclfhOaCclfhCaAclfhAaeczfheaQcufgQmbkagahc8S2fgea80aeIdbMUdbaeaBaeIdlMUdlaea86aeIdwMUdwaea8SaeIdxMUdxaea8UaeIdzMUdzaea8ZaeIdCMUdCaea83aeIdKMUdKaea85aeId3MUd3aea87aeIdaMUdaaeaUaeId8KMUd8KaeaRaeIdyMUdyagaLc8S2fgea80aeIdbMUdbaeaBaeIdlMUdlaea86aeIdwMUdwaea8SaeIdxMUdxaea8UaeIdzMUdzaea8ZaeIdCMUdCaea83aeIdKMUdKaea85aeId3MUd3aea87aeIdaMUdaaeaUaeId8KMUd8KaeaRaeIdyMUdyaga8Ac8S2fgea80aeIdbMUdbaeaBaeIdlMUdlaea86aeIdwMUdwaea8SaeIdxMUdxaea8UaeIdzMUdzaea8ZaeIdCMUdCaea83aeIdKMUdKaea85aeId3MUd3aea87aeIdaMUdaaeaUaeId8KMUd8KaeaRaeIdyMUdya8Ra8JcltfhLcbhOaahCinaLaOfgeascjdfaOfgAIdbaeIdbMUdbaeclfgQaAclfIdbaQIdbMUdbaecwfgQaAcwfIdbaQIdbMUdbaecxfgeaAcxfIdbaeIdbMUdbaOczfhOaCcufgCmbka8RaDcltfhLcbhOaahCinaLaOfgeascjdfaOfgAIdbaeIdbMUdbaeclfgQaAclfIdbaQIdbMUdbaecwfgQaAcwfIdbaQIdbMUdbaecxfgeaAcxfIdbaeIdbMUdbaOczfhOaCcufgCmbka8Ra8McltfhLcbhOaahCinaLaOfgeascjdfaOfgAIdbaeIdbMUdbaeclfgQaAclfIdbaQIdbMUdbaecwfgQaAcwfIdbaQIdbMUdbaecxfgeaAcxfIdbaeIdbMUdbaOczfhOaCcufgCmbkaYcifgYad6mbkkcbhAdndnamcwGgSmbJbbbbh86cbh9hcbh9icbh6xekcbh9ha3cbyd;y:L:cjbHjjjjbbh6asc:Cefasyd;8egecdtfa6BdbasaecefBd;8ecua6alabadaHz:fjjjbgCcltaCcjjjjiGEcbyd;y:L:cjbHjjjjbbh9iasc:Cefasyd;8egecdtfa9iBdbasaecefBd;8ea9iaCa6a8Kalz:gjjjbJFFuuh86aCTmba9iheaChOinaeIdbgRa86a86aR9EEh86aeclfheaOcufgOmbkaCh9hkdnalTmbaKclfheaKydbhCa5hOalhQcbhAincbaeydbgLaC9RaORbbcpeGEaAfhAaOcefhOaeclfheaLhCaQcufgQmbkaAce4hAkcuadaA9Rcifg9kcx2a9kc;v:Q;v:Qe0Ecbyd;y:L:cjbHjjjjbbh0asc:Cefasyd;8egecdtfa0BdbasaecefBd;8ecua9kcdta9kcFFFFi0Ecbyd;y:L:cjbHjjjjbbh9masc:Cefasyd;8egecdtfa9mBdbasaecefBd;8ea3cbyd;y:L:cjbHjjjjbbh9nasc:Cefasyd;8egecdtfa9nBdbasaecefBd;8ealcbyd;y:L:cjbHjjjjbbh9oasc:Cefasyd;8egecdtfa9oBdbasaecefBd;8eaxaxNayJbbjZamclGEg9pa9pN:vh87JbbbbhUdnadak9nmbdna9kci6mbamcjdGh9qaaclth9ra0cwfh9sJbbbbh85JbbbbhUinascNefabadalaHz:cjjjbabh8Acbh3cbh9tinaba9tcdtfh8McbheindnaHa8AaefydbgAcdtghfydbgCaHa8Maec:W:G:cjbfydbcdtfydbgOcdtg8JfydbgQSmba5aOfRbbgYco2a5aAfRbbgLfRb;a:G:cjbg8LaLco2aYfgDRb;a:G:cjbg9cVcFeGTmbdnaQaC9nmbaDRb;W:G:cjbcFeGmekdnaLcufcFeGce0mbaYTmba8EahfydbaO9hmekdnaLTmbaYcufcFeGce0mba8Fa8JfydbaA9hmeka0a3cx2fgCaOaAa9ccFeGgQEBdlaCaAaOaQEBdbaCaQa8LGcb9hBdwa3cefh3kaeclfgecx9hmbkdna9tcifg9tad9pmba8Acxfh8Aa3cifa9k9nmekka3TmdcbhDinaIaHa0aDcx2fghydbgLcdtgCfydbg8Jc8S2fgeIdwa8KahydlgYcx2fgOIdwg8WNaeIdzaOIdbg8XNaeIdaMgRaRMMa8WNaeIdlaOIdlg8YNaeIdCa8WNaeId3MgRaRMMa8YNaeIdba8XNaeIdxa8YNaeIdKMgRaRMMa8XNaeId8KMMM:lhRJbbbbJbbjZaeIdyg8V:va8VJbbbb9BEh8Vdndnahydwg8MmbJFFuuhBxekJbbbbJbbjZaIaHaYcdtfydbc8S2fgeIdyg81:va81Jbbbb9BEaeIdwa8KaLcx2fgOIdwg81NaeIdzaOIdbg80NaeIdaMgBaBMMa81NaeIdlaOIdlgBNaeIdCa81NaeId3Mg81a81MMaBNaeIdba80NaeIdxaBNaeIdKMg81a81MMa80NaeId8KMMM:lNhBka8VaRNh80dnaaTmbagaLc8S2fgAIdwa8WNaAIdza8XNaAIdaMgRaRMMa8WNaAIdla8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8PaYaa2gQcdtfhOa8RaLaa2g8AcltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbkaR:lgRa81aRa819DEaRa9qEh8Sdndna8MmbJbbbbhRxekagaYc8S2fgAIdwa8KaLcx2fgeIdwg8WNaAIdzaeIdbg8XNaAIdaMgRaRMMa8WNaAIdlaeIdlg8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8Pa8AcdtfhOa8RaQcltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbkaR:lgRa81aRa819DEaRa9qEhRka80a8SMh80aBaRMhBdndndna5aLfRbbc9:fPibeedkdna8Fa8Ea8EaCfydbaYSEaXaCfydbgQcdtfydbgCcu9hmbaXaYcdtfydbhCkagaQc8S2fgAIdwa8KaCcx2fgeIdwg8WNaAIdzaeIdbg8XNaAIdaMgRaRMMa8WNaAIdlaeIdlg8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8PaCaa2g8AcdtfhOa8RaQaa2g8JcltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbkaR:lgRa81aRa819DEaRa9qEh8Sdndna8MmbJbbbbhRxekagaCc8S2fgAIdwa8KaQcx2fgeIdwg8WNaAIdzaeIdbg8XNaAIdaMgRaRMMa8WNaAIdlaeIdlg8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8Pa8JcdtfhOa8Ra8AcltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbkaR:lgRa81aRa819DEaRa9qEhRka80a8SMh80aBaRMhBxdkaXaCfydbgCaLSmbaHaYcdtfydbh8Aindndna8EaCcdtgQfydbgecuSmbaHaecdtfydba8ASmekdna8FaQfydbgecuSmbaHaecdtfydba8ASmekaYhekagaCc8S2fgAIdwa8Kaecx2fgOIdwg8WNaAIdzaOIdbg8XNaAIdaMgRaRMMa8WNaAIdlaOIdlg8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8Paeaa2cdtfhOa8RaCaa2cltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbka80aR:lgRa81aRa819DEaRa9qEMh80aXaQfydbgCaL9hmbkkdna5aYfRbbgeciSmbaecl9hmeka8MTmbaXaYcdtfydbgCaYSmbindndna8EaCcdtgQfydbgecuSmbaHaecdtfydba8JSmekdna8FaQfydbgecuSmbaHaecdtfydba8JSmekaLhekagaCc8S2fgAIdwa8Kaecx2fgOIdwg8WNaAIdzaOIdbg8XNaAIdaMgRaRMMa8WNaAIdlaOIdlg8YNaAIdCa8WNaAId3MgRaRMMa8YNaAIdba8XNaAIdxa8YNaAIdKMgRaRMMa8XNaAId8KMMMhRa8Paeaa2cdtfhOa8RaCaa2cltfheaAIdyh81aahAinaOIdbg8Va8Va81NaecxfIdba8WaecwfIdbNa8XaeIdbNa8YaeclfIdbNMMMg8Va8VM:tNaRMhRaOclfhOaeczfheaAcufgAmbkaBaR:lgRa81aRa819DEaRa9qEMhBaXaQfydbgCaY9hmbkkahaBa80aBa809DgeEUdwahaLaYaea8Mcb9hGgeEBdlahaYaLaeEBdbaDcefgDa39hmbkascjdfcbcj;qbz:xjjjb8Aa9shea3hOinascjdfaeydbcA4cF8FGgAcFAaAcFA6EcdtfgAaAydbcefBdbaecxfheaOcufgOmbkcbhecbhOinascjdfaefgAydbhCaAaOBdbaCaOfhOaeclfgecj;qb9hmbkcbhea9shOinascjdfaOydbcA4cF8FGgAcFAaAcFA6EcdtfgAaAydbgAcefBdba9maAcdtfaeBdbaOcxfhOa3aecefge9hmbkadak9RgAci9Uh9udnalTmbcbhea9nhOinaOaeBdbaOclfhOalaecefge9hmbkkcbh9va9ocbalz:xjjjbh9caAcO9Uh9wa9uce4h9tcbh8Lcbh8Mdnina0a9ma8Mcdtfydbcx2fg8JIdwgRa879Emea8La9u9pmeJFFuuh8Vdna9ta39pmba0a9ma9tcdtfydbcx2fIdwJbb;aZNh8VkdnaRa8V9ETmbaRaU9ETmba8La9w0mdkdna9caHa8JydlgDcdtg9xfg8AydbgAfg9yRbba9caHa8Jydbghcdtg9zfydbgefg9ARbbVmba5ahfRbbh9BdndnaKaecdtfgOclfydbgCaOydbgOSmbaCaO9RhCa8KaAcx2fhLa8Kaecx2fhYaEaOcitfheindna9naeydbcdtfydbgOaASmba9naeclfydbcdtfydbgQaASmbaOaQSmba8KaQcx2fgQIdba8KaOcx2fgOIdbg8W:tgRaYIdlaOIdlg8X:tg80NaQIdla8X:tg8VaYIdba8W:tgBN:tg8YaRaLIdla8X:tg8SNa8VaLIdba8W:tg8UN:tg8XNa8VaYIdwaOIdwg81:tg8ZNaQIdwa81:tg8Wa80N:tg80a8VaLIdwa81:tg83Na8Wa8SN:tg8VNa8WaBNaRa8ZN:tg81a8Wa8UNaRa83N:tgRNMMa8Ya8YNa80a80Na81a81NMMa8Xa8XNa8Va8VNaRaRNMMN:rJbbj8:N9FmikaecwfheaCcufgCmbkkdndna9Bc99fcFeGce0mba9na9zfaDBdbaXa9zfydbgeahSmeina8AydbhAdndna8EaecdtgOfydbgecuSmbaHaecdtfydbaASmekdna8FaOfydbgecuSmbaHaecdtfydbaASmekaDheka9naOfaeBdbaXaOfydbgeah9hmbxdkkdndna9BcFeGcdSmbaDhexekdna8Fa8Ea8Ea9zfydbaDSEaXa9zfydbghcdtfydbgecu9hmbaXa9xfydbheka9na9zfaDBdbka9nahcdtfaeBdbka9Ace86bba9yce86bba8JIdwgRaUaUaR9DEhUa9vcefh9vcecda9BcFeGceSEa8Lfh8Lxeka9tcefh9tka8Mcefg8Ma39hmbkka9vTmddnalTmbcbhLcbhhindna9nahcdtgefydbgAahSmbaHaAcdtfydbh8AdnahaHaefydb9hg8JmbaIa8Ac8S2fgeaIahc8S2fgOIdbaeIdbMUdbaeaOIdlaeIdlMUdlaeaOIdwaeIdwMUdwaeaOIdxaeIdxMUdxaeaOIdzaeIdzMUdzaeaOIdCaeIdCMUdCaeaOIdKaeIdKMUdKaeaOId3aeId3MUd3aeaOIdaaeIdaMUdaaeaOId8KaeId8KMUd8KaeaOIdyaeIdyMUdya8NTmba8Na8Acltfgea8NahcltfgOIdbaeIdbMUdbaeaOIdlaeIdlMUdlaeaOIdwaeIdwMUdwaeaOIdxaeIdxMUdxkaaTmbagaAc8S2fgeagahc8S2g8MfgOIdbaeIdbMUdbaeaOIdlaeIdlMUdlaeaOIdwaeIdwMUdwaeaOIdxaeIdxMUdxaeaOIdzaeIdzMUdzaeaOIdCaeIdCMUdCaeaOIdKaeIdKMUdKaeaOId3aeId3MUd3aeaOIdaaeIdaMUdaaeaOId8KaeId8KMUd8KaeaOIdyaeIdyMUdya9raA2hYa8RhOaahCinaOaYfgeaOaLfgAIdbaeIdbMUdbaeclfgQaAclfIdbaQIdbMUdbaecwfgQaAcwfIdbaQIdbMUdbaecxfgeaAcxfIdbaeIdbMUdbaOczfhOaCcufgCmbka8JmbJbbbbJbbjZaIa8MfgeIdygR:vaRJbbbb9BEaeIdwa8Ka8Acx2fgOIdwgRNaeIdzaOIdbg8VNaeIdaMg8Wa8WMMaRNaeIdlaOIdlg8WNaeIdCaRNaeId3MgRaRMMa8WNaeIdba8VNaeIdxa8WNaeIdKMgRaRMMa8VNaeId8KMMM:lNgRa85a85aR9DEh85kaLa9rfhLahcefghal9hmbkcbhOa8EheindnaeydbgAcuSmbdnaOa9naAcdtgCfydbgA9hmbcuhAa8EaCfydbgCcuSmba9naCcdtfydbhAkaeaABdbkaeclfhealaOcefgO9hmbkcbhOa8FheindnaeydbgAcuSmbdnaOa9naAcdtgCfydbgA9hmbcuhAa8FaCfydbgCcuSmba9naCcdtfydbhAkaeaABdbkaeclfhealaOcefgO9hmbkka85aUaaEh85cbhOabhecbhAindnaHa9naeydbcdtfydbgLcdtfydbgCaHa9naeclfydbcdtfydbgYcdtfydbgQSmbaCaHa9naecwfydbcdtfydbg8AcdtfydbghSmbaQahSmbabaOcdtfgCaLBdbaCcwfa8ABdbaCclfaYBdbaOcifhOkaecxfheaAcifgAad6mbkdndnaSmbaOhdxekdnaOak0mbaOhdxekdna86a859FmbaOhdxekJFFuuh86cbhdabhecbhAindna9ia6aeydbgCcdtfydbcdtfIdbgRa859ETmbaeclf8Pdbh9CabadcdtfgQaCBdbaQclfa9C83dbaRa86a86aR9EEh86adcifhdkaecxfheaAcifgAaO6mbkkadak0mbxdkkascNefabadalaHz:cjjjbkdndnadak0mbadhYxekdnaSmbadhYxekdna86a879FmbadhYxekcehQina86Jbb;aZNgRa87aRa879DEh8WJbbbbhRdna9hTmba9ihea9hhOinaeIdbg8VaRa8Va8W9FEaRa8VaR9EEhRaeclfheaOcufgOmbkkJFFuuh86cbhYabhecbhOindna9ia6aeydbgAcdtfydbcdtfIdbg8Va8W9ETmbaeclf8Pdbh9CabaYcdtfgCaABdbaCclfa9C83dba8Va86a86a8V9EEh86aYcifhYkaecxfheaOcifgOad6mbkdnaQaYad9hVceGmbadhYxdkaRaUaUaR9DEhUaYak9nmecbhQaYhda86a879FmbkkdnamcjjjjdGTmba9ocbalz:xjjjbh8AdnaYTmbabheaYhOina8AaeydbgAfce86bba8AaHaAcdtfydbfce86bbaeclfheaOcufgOmbkkascNefabaYalaHz:cjjjbdndnalTmbcbhCindna8AaCfRbbTmbdna5aCfRbbPlbeebekdnaHaCcdtgLfydbgeaCSmba8KaCcx2fgOa8Kaecx2fgeydwBdwaOae8Pdb83dbxekaIaCc8S2fgQIdygnanJL:3;rUNgRMh87aQIdwgxaRMh8SaQIdlg9DaRMh8UaQIdbg9EaRMh81aQIdag9FaRa8KaCcx2fg8JIdwg88N:th8ZaQId3g9GaRa8JIdlg89N:th83aQIdKg9Ha8JIdbg8:aRN:th80JbbbbhZaQIdCg9IJbbbbMh85aQIdzg9JJbbbbMhBaQIdxg9KJbbbbMh86dndnaaTmbaChAinJbbbba87agaAc8S2fgOIdygR:vaRJbbbb9BEhRa8RaAaa2cltfheaOIdaa87Na8ZMh8ZaOId3a87Na83Mh83aOIdKa87Na80Mh80aOIdCa87Na85Mh85aOIdza87NaBMhBaOIdxa87Na86Mh86aOIdwa87Na8SMh8SaOIdla87Na8UMh8UaOIdba87Na81Mh81aahOina8ZaecwfIdbg8VaecxfIdbg8YNaRN:th8Za83aeclfIdbg8Wa8YNaRN:th83a85a8Wa8VNaRN:th85a81aeIdbg8Xa8XNaRN:th81a80a8Xa8YNaRN:th80aBa8Xa8VNaRN:thBa86a8Xa8WNaRN:th86a8Sa8Va8VNaRN:th8Sa8Ua8Wa8WNaRN:th8UaeczfheaOcufgOmbkaXaAcdtfydbgAaC9hmbka8NTmba8NaCcltfgeIdxhTaeIdwhcaeIdlhJaeIdbhRxekJbbbbhTJbbbbhcJbbbbhJJbbbbhRkaBa81:vg8Wa80Na8Z:ta85aBa86a81:vg8VN:tg8Za8Ua86a8VN:tg8Y:vg8Xa8Va80Na83:tg8UN:th83acaRa8WN:taJaRa8VN:tg86a8XN:tg85a8SaBa8WN:ta8Za8XN:tgB:vg8S:mh8Za86a8Y:vgc:mhJdnJbbbbaRaRa81:vg9eN:ta86acN:ta85a8SN:tg86:la87J:983:g81NgR9ETmba8Za83NaJa8UNa9ea80NaT:tMMa86:vhZka81:laR9ETmba8Y:laR9ETmbaB:laR9ETmba9e:maZNa8W:ma8ZaZNa83aB:vMgBNa8V:maJaZNa8X:maBNa8Ua8Y:vMMg85Na80:ma81:vMMMh87aKaLfgeclfydbgOaeydbge9RhhaEaecitfhLJbbbbhRdnaOaeSg8MmbJbbbbhRaLheahhAina8Kaeclfydbcx2fgOIdwa88:tg8Va8VNaOIdba8::tg8Va8VNaOIdla89:tg8Va8VNMMg8Va8Kaeydbcx2fgOIdwa88:tg8Wa8WNaOIdba8::tg8Wa8WNaOIdla89:tg8Wa8WNMMg8WaRaRa8W9DEgRaRa8V9DEhRaecwfheaAcufgAmbkaR:rgRaRNhRkaBa88:tg8Va8VNa87a8::tg8Va8VNa85a89:tg8Va8VNMMaR9EmbaQId8KhZdna8Mmbina8KaLclfydbcx2fgeIdba8KaLydbcx2fgOIdbg8W:tgRa89aOIdlg8X:tg80NaeIdla8X:tg8Va8:a8W:tg86N:tg8YaRa85a8X:tg8SNa8Va87a8W:tg8UN:tg8XNa8Va88aOIdwg81:tg8ZNaeIdwa81:tg8Wa80N:tg80a8VaBa81:tg83Na8Wa8SN:tg8VNa8Wa86NaRa8ZN:tg81a8Wa8UNaRa83N:tgRNMMa8Ya8YNa80a80Na81a81NMMa8Xa8XNa8Va8VNaRaRNMMN:rJbbj8:N9FmdaLcwfhLahcufghmbkkJbbbbJbbjZan:vanJbbbb9BEgRaxaBNa9Ja87Na9FMg8Va8VMMaBNa9Da85Na9IaBNa9GMg8Va8VMMa85Na9Ea87Na9Ka85Na9HMg8Va8VMMa87NaZMMM:lNaRaxa88Na9Ja8:Na9FMg8Va8VMMa88Na9Da89Na9Ia88Na9GMg8Va8VMMa89Na9Ea8:Na9Ka89Na9HMg8Va8VMMa8:NaZMMM:lNJbb;aZNJ:983:g81M9Emba8JaBUdwa8Ja85Udla8Ja87UdbkaCcefgCal9hmbkdnaambcbhaxdkcbhQindna8AaQfRbbTmbaHaQcdtgefydbaQ9hmba5aQfhhaXaefh8Ja8KaQcx2fhAa8PaQaa2cdtfh8McbhEincuhCdnahRbbc99fcFeGce0mbaQhCa8JydbgeaQSmba8PaEcdtgOfhLa8MaOfIdbhRaQhCinaChOcuhCdnaLaeaa2cdtfIdbaR9CmbaOcuSmbaOhCagaec8S2fIdyagaOc8S2fIdy9ETmbaehCkaXaecdtfydbgeaQ9hmbkka8PaEcdtfhLa8RaEcltfhKaQheinaLaeaa2cdtfJbbbbJbbjZagaeaCaCcuSEgOc8S2fIdygR:vaRJbbbb9BEaKaOaa2cltfgOIdwaAIdwNaOIdbaAIdbNaOIdlaAIdlNMMaOIdxMNUdbaXaecdtfydbgeaQ9hmbkaEcefgEaa9hmbkkaQcefgQal9hmbxdkkaambcbhakaiavaoarawaaala8Ka8Pazasayasc1efa5a8Aaqz:hjjjbkdnamcjjjjlGTmbazmbaYTmbabhecbhLina5aeydbgAfRbbc3thQaecwfgXydbhHcjjjj94hCdna8EaAcdtgEfydbaeclfgKydbgOSmbcjjjj94cba8FaOcdtfydbaASEhCkaeaQaCVaAVBdba5aOfRbbc3thacjjjj94hCcjjjj94hQdna8EaOcdtfydbaHSmbcjjjj94cba8FaHcdtfydbaOSEhQkaKaaaQVaOVBdba5aHfRbbc3thOdna8EaHcdtfydbaASmbcjjjj94cba8FaEfydbaHSEhCkaXaOaCVaHVBdbaecxfheaLcifgLaY6mbkkdnazTmbaYTmbaYheinabazabydbcdtfydbBdbabclfhbaecufgembkkdnaPTmbaPa9paU:rNUdbkdnasyd;8egHTmbaHcdtasc:Ceffc98fheinaeydbcbyd;C:L:cjbH:bjjjbbaec98fheaHcufgHmbkkascj;sbf8KjjjjbaYk;Yieouabydlhvabydbclfcbaicdtz:xjjjbhoadci9UhrdnadTmbdnalTmbaehwadhDinaoalawydbcdtfydbcdtfgqaqydbcefBdbawclfhwaDcufgDmbxdkkaehwadhDinaoawydbcdtfgqaqydbcefBdbawclfhwaDcufgDmbkkdnaiTmbcbhDaohwinawydbhqawaDBdbawclfhwaqaDfhDaicufgimbkkdnadci6mbinaecwfydbhwaeclfydbhDaeydbhidnalTmbalawcdtfydbhwalaDcdtfydbhDalaicdtfydbhikavaoaicdtfgqydbcitfaDBdbavaqydbcitfawBdlaqaqydbcefBdbavaoaDcdtfgqydbcitfawBdbavaqydbcitfaiBdlaqaqydbcefBdbavaoawcdtfgwydbcitfaiBdbavawydbcitfaDBdlawawydbcefBdbaecxfhearcufgrmbkkabydbcbBdbk:todDue99aicd4aifhrcehwinawgDcethwaDar6mbkcuaDcdtgraDcFFFFi0Ecbyd;y:L:cjbHjjjjbbhwaoaoyd9GgqcefBd9GaoaqcdtfawBdbawcFearz:xjjjbhkdnaiTmbalcd4hlaDcufhxcbhminamhDdnavTmbavamcdtfydbhDkcbadaDal2cdtfgDydlgwawcjjjj94SEgwcH4aw7c:F:b:DD2cbaDydbgwawcjjjj94SEgwcH4aw7c;D;O:B8J27cbaDydwgDaDcjjjj94SEgDcH4aD7c:3F;N8N27axGhwamcdthPdndndnavTmbakawcdtfgrydbgDcuSmeadavaPfydbal2cdtfgsIdbhzcehqinaqhrdnadavaDcdtfydbal2cdtfgqIdbaz9CmbaqIdlasIdl9CmbaqIdwasIdw9BmlkarcefhqakawarfaxGgwcdtfgrydbgDcu9hmbxdkkakawcdtfgrydbgDcuSmbadamal2cdtfgsIdbhzcehqinaqhrdnadaDal2cdtfgqIdbaz9CmbaqIdlasIdl9CmbaqIdwasIdw9BmikarcefhqakawarfaxGgwcdtfgrydbgDcu9hmbkkaramBdbamhDkabaPfaDBdbamcefgmai9hmbkkakcbyd;C:L:cjbH:bjjjbbaoaoyd9GcufBd9GdnaeTmbaiTmbcbhDaehwinawaDBdbawclfhwaiaDcefgD9hmbkcbhDaehwindnaDabydbgrSmbawaearcdtfgrydbBdbaraDBdbkabclfhbawclfhwaiaDcefgD9hmbkkk;:odvuv998Jjjjjbca9Rgocbyd1:G:cjbBdKaocb8Pdj:G:cjb83izaocbydN:G:cjbBdwaocb8Pd:m:G:cjb83ibdnadTmbaicd4hrdnabmbdnalTmbcbhwinaealawcdtfydbar2cdtfhDcbhiinaoczfaifgqaDaifIdbgkaqIdbgxaxak9EEUdbaoaifgqakaqIdbgxaxak9DEUdbaiclfgicx9hmbkawcefgwad9hmbxikkarcdthwcbhDincbhiinaoczfaifgqaeaifIdbgkaqIdbgxaxak9EEUdbaoaifgqakaqIdbgxaxak9DEUdbaiclfgicx9hmbkaeawfheaDcefgDad9hmbxdkkdnalTmbcbhwinabawcx2fgiaealawcdtfydbar2cdtfgDIdbUdbaiaDIdlUdlaiaDIdwUdwcbhiinaoczfaifgqaDaifIdbgkaqIdbgxaxak9EEUdbaoaifgqakaqIdbgxaxak9DEUdbaiclfgicx9hmbkawcefgwad9hmbxdkkarcdthlcbhwaehDinabawcx2fgiaeawar2cdtfgqIdbUdbaiaqIdlUdlaiaqIdwUdwcbhiinaoczfaifgqaDaifIdbgkaqIdbgxaxak9EEUdbaoaifgqakaqIdbgxaxak9DEUdbaiclfgicx9hmbkaDalfhDawcefgwad9hmbkkJbbbbaoIdbaoIdzgx:tgkakJbbbb9DEgkaoIdlaoIdCgm:tgPaPak9DEgkaoIdwaoIdKgP:tgsasak9DEhsdnabTmbadTmbJbbbbJbbjZas:vasJbbbb9BEhkinabakabIdbax:tNUdbabclfgoakaoIdbam:tNUdbabcwfgoakaoIdbaP:tNUdbabcxfhbadcufgdmbkkdnavTmbavaPUdwavamUdlavaxUdbkask:WlewudnaeTmbcbhvabhoinaoavBdbaoclfhoaeavcefgv9hmbkkdnaiTmbcbhrinadarcdtfhwcbhDinalawaDcdtgvyd:G:G:cjbcdtfydbcdtfydbhodnalawavfydbcdtfydbgqabaqcdtfgkydbgvSmbinakabavgqcdtfgxydbgvBdbaxhkaqav9hmbkkdnaoabaocdtfgkydbgvSmbinakabavgocdtfgxydbgvBdbaxhkaoav9hmbkkdnaqaoSmbabaqaoaqao0Ecdtfaqaoaqao6EBdbkaDcefgDci9hmbkarcifgrai6mbkkdnaembcbskcbhxindnalaxcdtgvfydbax9hmbaxhodnaxabavfgDydbgvSmbaDhqinaqabavgocdtfgkydbgvBdbakhqaoav9hmbkkaDaoBdbkaxcefgxae9hmbkcbhkabhvcbhoindndnaoalydbgq9hmbdnaoavydbgq9hmbavakBdbakcefhkxdkavabaqcdtfydbBdbxekavabaqcdtfydbBdbkalclfhlavclfhvaeaocefgo9hmbkakk;jiilud99euabcbaecltz:xjjjbhvdnalTmbadhoaihralhwinarcwfIdbhDarclfIdbhqavaoydbcltfgkarIdbakIdbMUdbakaqakIdlMUdlakaDakIdwMUdwakakIdxJbbjZMUdxaoclfhoarcxfhrawcufgwmbkkdnaeTmbavhkaehrinakcxfgoIdbhDaocbBdbakakIdbJbbbbJbbjZaD:vaDJbbbb9BEgDNUdbakclfgoaDaoIdbNUdbakcwfgoaDaoIdbNUdbakczfhkarcufgrmbkkdnalTmbinavadydbcltfgkaicwfIdbakIdw:tgDaDNaiIdbakIdb:tgDaDNaiclfIdbakIdl:tgDaDNMMgDakIdxgqaqaD9DEUdxadclfhdaicxfhialcufglmbkkdnaeTmbavcxfhkinabakIdbUdbakczfhkabclfhbaecufgembkkk:moerudnaoTmbaecd4hzdnavTmbaicd4hHavcdthOcbhAindnaPaAfRbbTmbaAhednaDTmbaDaAcdtfydbhekdnasTmbasaefRbbceGmekdnamaAfRbbcvSmbabaeaz2cdtfgiaraAcx2fgCIdbakNaxIdbMUdbaiaCIdlakNaxIdlMUdlaiaCIdwakNaxIdwMUdwkadaeaH2cdtfhXaqheawhiavhCinaXaeydbcdtgQfaiIdbalaQfIdb:vUdbaeclfheaiclfhiaCcufgCmbkkawaOfhwaAcefgAao9hmbxdkkdnasmbcbheaDhiindnaPaefRbbTmbaehCdnaDTmbaiydbhCkamaefRbbcvSmbabaCaz2cdtfgCarIdbakNaxIdbMUdbaCarclfIdbakNaxIdlMUdlaCarcwfIdbakNaxIdwMUdwkaiclfhiarcxfhraoaecefge9hmbxdkkdnaDTmbindnaPRbbTmbasaDydbgefRbbceGmbamRbbcvSmbabaeaz2cdtfgearIdbakNaxIdbMUdbaearclfIdbakNaxIdlMUdlaearcwfIdbakNaxIdwMUdwkaPcefhPaDclfhDamcefhmarcxfhraocufgombxdkkazcdthicbheindnaPaefRbbTmbasaefRbbceGmbamaefRbbcvSmbabarIdbakNaxIdbMUdbabclfarclfIdbakNaxIdlMUdbabcwfarcwfIdbakNaxIdwMUdbkarcxfhrabaifhbaoaecefge9hmbkkk8MbabaeadaialavcbcbcbcbcbaoarawaDz:bjjjbk8MbabaeadaialavaoarawaDaqakaxamaPz:bjjjbkRbababaeadaialavaoarawaDaqakaxcjjjjdVamz:bjjjbk:vgoque99due99duq998Jjjjjbc;Wb9Rgq8Kjjjjbcbhkaqcxfcbc;Kbz:xjjjb8Aaqcualcx2alc;v:Q;v:Qe0Ecbyd;y:L:cjbHjjjjbbgxBdxaqceBd2axaialavcbcbz:ejjjb8AaqcualcdtalcFFFFi0Egmcbyd;y:L:cjbHjjjjbbgiBdzaqcdBd2dndnJFF959eJbbjZawJbbjZawJbbjZ9DE:vawJ9VO:d869DEgw:lJbbb9p9DTmbaw:OhPxekcjjjj94hPkadci9Uhsarco9UhzdndnaombaPcd9imekdnalTmbaPcuf:YhwdnaoTmbcbhvaihHaxhOindndnaoavfRbbceGTmbavcjjjjlVhAxekdndnaOclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhAxekcjjjj94hAkaAcqthAdndnaOcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaAaXVhAdndnaOIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaAaXcCtVhAkaHaABdbaHclfhHaOcxfhOalavcefgv9hmbxdkkaxhvaihOalhHindndnavIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhAxekcjjjj94hAkaAcCthAdndnavclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaXcqtaAVhAdndnavcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaOaAaXVBdbavcxfhvaOclfhOaHcufgHmbkkadTmbcbhkaehvcbhOinakaiavclfydbcdtfydbgHaiavcwfydbcdtfydbgA9haiavydbcdtfydbgXaH9haXaA9hGGfhkavcxfhvaOcifgOad6mbkkarci9UhQdndnaz:Z:rJbbbZMgw:lJbbb9p9DTmbaw:Ohvxekcjjjj94hvkaQ:ZhLcbhKc:bwhzdninakaQ9pmeazaP9Rcd9imeavazcufgOavaO9iEaPcefavaP9kEhYdnalTmbaYcuf:YhwdnaoTmbcbhOaihHaxhvindndnaoaOfRbbceGTmbaOcjjjjlVhAxekdndnavclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhAxekcjjjj94hAkaAcqthAdndnavcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaAaXVhAdndnavIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaAaXcCtVhAkaHaABdbaHclfhHavcxfhvalaOcefgO9hmbxdkkaxhvaihOalhHindndnavIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhAxekcjjjj94hAkaAcCthAdndnavclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaXcqtaAVhAdndnavcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaOaAaXVBdbavcxfhvaOclfhOaHcufgHmbkkcbhOdnadTmbaehvcbhHinaOaiavclfydbcdtfydbgAaiavcwfydbcdtfydbgX9haiavydbcdtfydbgraA9haraX9hGGfhOavcxfhvaHcifgHad6mbkkdnas:ZgCaL:taY:Ygwaz:Y:tg8ANak:ZgEaO:Zg3:tNaEaL:tawaP:Y:tg5Na3aC:tNMg8EJbbbb9BmbaCaE:ta5a8Aa3aL:tNNNa8E:vawMhwkdndnaOaQ0mbaOhkaYhPxekaOhsaYhzkdndnaKcl0mbdnawJbbbZMgw:lJbbb9p9DTmbaw:Ohvxdkcjjjj94hvxekaPazfcd9ThvkaKcefgKcs9hmbkkdndndnakmbJbbjZhwcbhOcdhvaDmexdkalcd4alfhHcehOinaOgvcethOavaH6mbkaqcuavcdtavcFFFFi0Ecbyd;y:L:cjbHjjjjbbgYBdCaqciBd2aqamcbyd;y:L:cjbHjjjjbbgzBdKaqclBd2dnalTmbaPcuf:YhwdnaoTmbcbhOaihAaxhHindndnaoaOfRbbceGTmbaOcjjjjlVhXxekdndnaHclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaXcqthXdndnaHcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:Ohrxekcjjjj94hrkaXarVhXdndnaHIdbawNJbbbZMgC:lJbbb9p9DTmbaC:Ohrxekcjjjj94hrkaXarcCtVhXkaAaXBdbaAclfhAaHcxfhHalaOcefgO9hmbxdkkaxhOaihHalhAindndnaOIdbawNJbbbZMgC:lJbbb9p9DTmbaC:OhXxekcjjjj94hXkaXcCthXdndnaOclfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:Ohrxekcjjjj94hrkarcqtaXVhXdndnaOcwfIdbawNJbbbZMgC:lJbbb9p9DTmbaC:Ohrxekcjjjj94hrkaHaXarVBdbaOcxfhOaHclfhHaAcufgAmbkkaqcuaYavazaialz:mjjjbgXc8S2gvaXc;D;O;f8U0Ecbyd;y:L:cjbHjjjjbbgiBd3aqcvBd2aicbavz:xjjjbhOdnadTmbcbhraehiinaxaiclfydbgocx2fgvIdbaxaiydbgPcx2fgHIdbg3:tgCaxaicwfydbgYcx2fgAIdlaHIdlg8A:tgwNavIdla8A:tgEaAIdba3:tg8EN:tgLaLNaEaAIdwaHIdwg5:tg8FNavIdwa5:tgEawN:tgwawNaEa8ENaCa8FN:tgCaCNMMg8E:rhEJbbnnJbbjZazaPcdtfydbgvazaocdtfydbgASavazaYcdtfydbgoSGgHEh8Fdna8EJbbbb9ETmbaLaE:vhLaCaE:vhCawaE:vhwkaOavc8S2fgvavIdbawa8FaE:rNgEawNNg8FMUdbavaCaEaCNgaNghavIdlMUdlavaLaEaLNg8ENggavIdwMUdwavawaaNgaavIdxMUdxava8EawNg8JavIdzMUdzavaCa8ENg8EavIdCMUdCavawaEaLa5Nawa3Na8AaCNMM:mg8ANg3NgwavIdKMUdKavaCa3NgCavId3MUd3avaLa3NgLavIdaMUdaava3a8ANg3avId8KMUd8KavaEavIdyMUdydnaHmbaOaAc8S2fgva8FavIdbMUdbavahavIdlMUdlavagavIdwMUdwavaaavIdxMUdxava8JavIdzMUdzava8EavIdCMUdCavawavIdKMUdKavaCavId3MUd3avaLavIdaMUdaava3avId8KMUd8KavaEavIdyMUdyaOaoc8S2fgva8FavIdbMUdbavahavIdlMUdlavagavIdwMUdwavaaavIdxMUdxava8JavIdzMUdzava8EavIdCMUdCavawavIdKMUdKavaCavId3MUd3avaLavIdaMUdaava3avId8KMUd8KavaEavIdyMUdykaicxfhiarcifgrad6mbkkcbhAaqcuaXcdtgvaXcFFFFi0Egicbyd;y:L:cjbHjjjjbbgHBdaaqcoBd2aqaicbyd;y:L:cjbHjjjjbbgiBd8KaqcrBd2aHcFeavz:xjjjbhPdnalTmbazhHinJbbbbJbbjZaOaHydbgrc8S2fgvIdygw:vawJbbbb9BEavIdwaxcwfIdbgwNavIdzaxIdbgCNavIdaMgLaLMMawNavIdlaxclfIdbgLNavIdCawNavId3MgwawMMaLNavIdbaCNavIdxaLNavIdKMgwawMMaCNavId8KMMM:lNhwdndnaParcdtgvfgrydbcuSmbaiavfIdbaw9ETmekaraABdbaiavfawUdbkaHclfhHaxcxfhxalaAcefgA9hmbkkdndnaXmbJbbbbhwxekJbbbbhwinaiIdbgCawawaC9DEhwaiclfhiaXcufgXmbkaw:rhwkakcd4akfhOcehiinaigvcethiavaO6mbkcbhOaqcuavcdtgiavcFFFFi0Ecbyd;y:L:cjbHjjjjbbgHBdyaHcFeaiz:xjjjbhXdnadTmbavcufhrcbhkcbhxindnazaeaxcdtfgvydbcdtfydbgiazavclfydbcdtfydbgOSmbaiazavcwfydbcdtfydbgvSmbaOavSmbaPavcdtfydbhAdndnaPaOcdtfydbgvaPaicdtfydbgi9pmbavaA9pmbaAhlaihoavhAxekdnaAai9pmbaAav9pmbaihlavhoxekavhlaAhoaihAkabakcx2fgvaABdbavcwfaoBdbavclfalBdbdnaXaoc:3F;N8N2alc:F:b:DD27aAc;D;O:B8J27arGgOcdtfgvydbgicuSmbcehHinaHhvdnabaicx2fgiydbaA9hmbaiydlal9hmbaiydwaoSmikavcefhHaXaOavfarGgOcdtfgvydbgicu9hmbkkavakBdbakcefhkkaxcifgxad6mbkakci2hOkcwhvaDTmekaDawUdbkavcdthvaqcxfc98fhiinaiavfydbcbyd;C:L:cjbH:bjjjbbavc98fgvmbkaqc;Wbf8KjjjjbaOk:0iewuabcFeaecdtz:xjjjbhbdnalmbcbskaecufhvdndnaiTmbcbhocbhrindndndnabaiarcdtgwfydbgDcm4aD7c:v;t;h;Ev2gecs4ae7avGgqcdtfgkydbgxcuSmbceheinaiaxcdtgxfydbaDSmdaqaefhxaecefheabaxavGgqcdtfgkydbgxcu9hmbkkakarBdbaoheaocefhoxekadaxfydbhekadawfaeBdbarcefgral9hmbxdkkcbhocbhDindnabaDcm4aD7c:v;t;h;Ev2gecs4ae7avGgqcdtfgkydbgxcuSmbaxaDSmbceheinabaqaefavGgqcdtfgkydbgxcuSmeaecefheaxaD9hmbkkdndnaxcu9hmbakaDBdbaoheaocefhoxekadaxcdtfydbhekadaDcdtfaeBdbaDcefgDal9hmbkkaok:3ldrue9:8Jjjjjbc;Wb9Rgr8Kjjjjbcbhwarcxfcbc;Kbz:xjjjb8AdnabaeSmbabaeadcdtz:wjjjb8AkarcualcdtalcFFFFi0EgDcbyd;y:L:cjbHjjjjbbgqBdxarceBd2aqcbaialavcbarcxfz:djjjbcualcx2alc;v:Q;v:Qe0Ecbyd;y:L:cjbHjjjjbbhkarcxfaryd2gxcdtfakBdbaraxcefgmBd2akaialavcbcbz:ejjjb8AarcxfamcdtfaDcbyd;y:L:cjbHjjjjbbgiBdbaraxcdfgvBd2arcxfavcdtfcuaialaeadaqz:fjjjbgecltaecjjjjiGEcbyd;y:L:cjbHjjjjbbgqBdbaqaeaiakalz:gjjjbaxcifhkdnadTmbaoaoNhocbhwabhlcbheindnaqaialydbgvcdtfydbcdtfIdbao9ETmbalclf8PdbhPabawcdtfgDavBdbaDclfaP83dbawcifhwkalcxfhlaecifgead6mbkkdnakTmbaxcdtarcxffcwfhlinalydbcbyd;C:L:cjbH:bjjjbbalc98fhlakcufgkmbkkarc;Wbf8Kjjjjbawk;lOoDud99oue99vuv998Jjjjjbc;Wb9Rgw8KjjjjbdndnarmbcbhDxekawcxfcbc;Kbz:xjjjb8Aawcuadcx2adc;v:Q;v:Qe0Ecbyd;y:L:cjbHjjjjbbgqBdxawceBd2aqaeadaicbcbz:ejjjb8AawcuadcdtadcFFFFi0Egkcbyd;y:L:cjbHjjjjbbgxBdzawcdBd2adcd4adfhecehiinaigmcethiamae6mbkcbhPawcuamcdtgsamcFFFFi0Ecbyd;y:L:cjbHjjjjbbgzBdCawciBd2dndnar:ZgH:rJbbbZMgO:lJbbb9p9DTmbaO:Ohixekcjjjj94hikamcufhAc:bwhCcbhXadhQcbhLinaiaCcufgeaiae9iEaPcefaiaP9kEhDdndnadTmbaDcuf:YhOaqhiaxheadhKindndnaiIdbaONJbbbZMgY:lJbbb9p9DTmbaY:Oh8Axekcjjjj94h8Aka8AcCth8AdndnaiclfIdbaONJbbbZMgY:lJbbb9p9DTmbaY:OhExekcjjjj94hEkaEcqta8AVh8AdndnaicwfIdbaONJbbbZMgY:lJbbb9p9DTmbaY:OhExekcjjjj94hEkaea8AaEVBdbaicxfhiaeclfheaKcufgKmbkazcFeasz:xjjjbh3cbh5cbh8Eindna3axa8Ecdtfydbg8Acm4a8A7c:v;t;h;Ev2gics4ai7aAGgKcdtfgEydbgecuSmbaea8ASmbcehiina3aKaifaAGgKcdtfgEydbgecuSmeaicefhiaea8A9hmbkkaEa8ABdba5aecuSfh5a8Ecefg8Ead9hmbxdkkazcFeasz:xjjjb8Acbh5kdnaQ:ZgYaH:taD:YgOaC:Y:tg8FNaX:Zgaa5:Zgh:tNaaaH:taOaP:Y:tggNahaY:tNMg8JJbbbb9BmbaYaa:taga8FahaH:tNNNa8J:vaOMhOkaPaDa5ar0geEhPaXa5aeEhXdna5arSmbaDaCaeEgCaP9Rcd9imbdndnaLcl0mbdnaOJbbbZMgO:lJbbb9p9DTmbaO:Ohixdkcjjjj94hixekaPaCfcd9Thika5aQaeEhQaLcefgLcs9hmekkdndnaXmbcihicbhDxekawakcbyd;y:L:cjbHjjjjbbg8ABdKawclBd2aPcuf:YhYdnadTmbaqhiaxheadhKindndnaiIdbaYNJbbbZMgO:lJbbb9p9DTmbaO:OhExekcjjjj94hEkaEcCthEdndnaiclfIdbaYNJbbbZMgO:lJbbb9p9DTmbaO:Oh3xekcjjjj94h3ka3cqtaEVhEdndnaicwfIdbaYNJbbbZMgO:lJbbb9p9DTmbaO:Oh3xekcjjjj94h3kaeaEa3VBdbaicxfhiaeclfheaKcufgKmbkkawcuazama8Aaxadz:mjjjbgDc32giaDc;j:KM;jb0Ecbyd;y:L:cjbHjjjjbbgeBd3awcvBd2aecbaiz:xjjjbh3avcd4hxdnadTmbdnalTmbaxcdth8Ea8AhEaqhealhKadhAina3aEydbc32fgiaeIdbaiIdbMUdbaiaeclfIdbaiIdlMUdlaiaecwfIdbaiIdwMUdwaiaKIdbaiIdxMUdxaiaKclfIdbaiIdzMUdzaiaKcwfIdbaiIdCMUdCaiaiIdKJbbjZMUdKaEclfhEaecxfheaKa8EfhKaAcufgAmbxdkka8AhKaqheadhEina3aKydbc32fgiaeIdbaiIdbMUdbaiaeclfIdbaiIdlMUdlaiaecwfIdbaiIdwMUdwaiaiIdxJbbbbMUdxaiaiIdzJbbbbMUdzaiaiIdCJbbbbMUdCaiaiIdKJbbjZMUdKaKclfhKaecxfheaEcufgEmbkkdnaDTmba3hiaDheinaiaiIdbJbbbbJbbjZaicKfIdbgO:vaOJbbbb9BEgONUdbaiclfgKaOaKIdbNUdbaicwfgKaOaKIdbNUdbaicxfgKaOaKIdbNUdbaiczfgKaOaKIdbNUdbaicCfgKaOaKIdbNUdbaic3fhiaecufgembkkcbhEawcuaDcdtgCaDcFFFFi0Egicbyd;y:L:cjbHjjjjbbgeBdaawcoBd2awaicbyd;y:L:cjbHjjjjbbg8EBd8KaecFeaCz:xjjjbh5dnadTmbaoJbbjZJbbjZaY:vaPceSENgOaONhYaxcdthxalheinaYaecN:H:cjbalEgKIdwa3a8AydbgAc32fgiIdC:tgOaONaKIdbaiIdx:tgOaONaKIdlaiIdz:tgOaONMMNaqcwfIdbaiIdw:tgOaONaqIdbaiIdb:tgOaONaqclfIdbaiIdl:tgOaONMMMhOdndna5aAcdtgifgKydbcuSmba8EaifIdbaO9ETmekaKaEBdba8EaifaOUdbka8Aclfh8AaqcxfhqaeaxfheadaEcefgE9hmbkkaba5aCz:wjjjb8Acrhikaicdthiawcxfc98fheinaeaifydbcbyd;C:L:cjbH:bjjjbbaic98fgimbkkawc;Wbf8KjjjjbaDk:Pdidui99ducbhi8Jjjjjbca9Rglcbyd1:G:cjbBdKalcb8Pdj:G:cjb83izalcbydN:G:cjbBdwalcb8Pd:m:G:cjb83ibdndnaembJbbjFhvJbbjFhoJbbjFhrxekadcd4cdthwincbhdinalczfadfgDabadfIdbgvaDIdbgoaoav9EEUdbaladfgDavaDIdbgoaoav9DEUdbadclfgdcx9hmbkabawfhbaicefgiae9hmbkalIdwalIdK:thralIdlalIdC:thoalIdbalIdz:thvkJbbbbavavJbbbb9DEgvaoaoav9DEgvararav9DEk:H8Modui99lud99Aus998Jjjjjbcji9RgD8KjjjjbcbhqaDcxfcbc;Kbz:xjjjb8AaDcbBdwaD9cb83ibaDcbyd;i:L:cjbBd1eaDcb8Pd;a:L:cjb83ijeaDcbyd;u:L:cjbBd94aDcb8Pd;m:L:cjb83i9WdndnavmbJbbjFhkJbbjFhxJbbjFhmxekaocd4cdthPalhsincbhzinaDcjefazfgHasazfIdbgkaHIdbgxaxak9EEUdbaDc;WbfazfgHakaHIdbgxaxak9DEUdbazclfgzcx9hmbkasaPfhsaqcefgqav9hmbkaDId94aDId1e:thmaDIdtaDId:ee:thxaDId9WaDIdje:thkkJbbbbhOdnar:YgAJq;x8J88MaA:vJbbbbakakJbbbb9DEgkaxaxak9DEgkamamak9DENgxJbbbb9Bmbarc9:f:Yax:vhOkaDcCfhCaDcxfcxfhXcbhzinaDazfaDcjefazfIdbgkaxaDc;WbfazfIdbak:t:tJbbb:;NMUdbazclfgzcx9hmbkcbhQaDarar2gLar2gzcbyd;y:L:cjbHjjjjbbgHBdxaDceBd2aHcbazz:xjjjbgKcbcbadaialaoaraOaDawz:rjjjbcdhYaDcuaLcdtaLcFFFFi0Eg8Acbyd;y:L:cjbHjjjjbbgEBdzaDcdBd2aDcjefcbarz:xjjjb8Acbh3dnaLTmbdnarcb9kmbaKhzaEhHaLhsincbh3aHcbcuazaDcjefarz:AjjjbEBdbazarfhzaHclfhHascufgsmbxdkkaKhPcbh3cbhvindndnaKavar2faDcjefarz:AjjjbTmbcbhHaPhzarhsinazaHazRbbgqfgHcbaqE86bbazcefhzascufgsmbkaEavcdtfa3BdbaHa3fh3xekaEavcdtfcuBdbkaParfhPavcefgvaL9hmbkkdnabTmbaDcua3cotgza3cFFF8F0Ecbyd;y:L:cjbHjjjjbbgQBdCcihYaDciBd2aQcbazz:xjjjb8AaXhCkdnawceGmbaCa8Acbyd;y:L:cjbHjjjjbbg5BdbaDaYcefgzBd2aDcxfazcdtfaLcbyd;y:L:cjbHjjjjbbgzBdbaDaYcdfgYBd2azcbaLz:xjjjbh8EarcufhXdnarci9imbarc9:fhCararcef2aKfcefh8Aceh8Fina8Far2hPa8AhvcehqindnaEaqaPfcdtfydbcuSmbavhzaChHinazazRbbgscuasE86bbazcefhzaHcufgHmbkkavarfhvaqcefgqaX9hmbka8AaLfh8Aa8Fcefg8FaX9hmbkkarce9imbcbh8Acbhqcbhvina8EaqfhscbhzindnasazfgHRbbmbaHce86bba5a8AcdtfaqazfBdba8Acefh8Akarazcefgz9hmbkaqarfhqavcefgvar9hmbka8ATmbaKcefhaaKc9:fhharc9:fhgarci9ih8Jina8Ea5a8Acufg8Acdtfydbgvfcb86bbavar2hPdna8JmbaEavcdtfydbcuSmbaKaPfhHaghqindnaHcefgzRbbgscFe9hmbaHRbbmbcbhskazas86bbazhHaqcufgqmbkaharavcef2fhzaXhsindnazRbbgHcFe9hmbazcefRbbmbcbhHkazaH86bbazcufhzascufgsce9kmbkkaaaPfh8Kavavar9Ug8Lar29Rh8FcbhCindnaCceScuaCEa8Ffgzce9imbazaX9ombcuaCciSaCcdSEa8LfgHce9imbaHaX9ombaEaHar2azfg8McdtfydbcuSmba8Jmbaaa8Mar2fhzcbhqa8KhsaghvinazazRbbgHcbaHaHcFeSEasRbbEgP86bbascefhsazcefhzaPaH7aqVhqavcufgvmbkaqcFeGTmba8Ea8MfgzRbbmbazce86bba5a8Acdtfa8MBdba8Acefh8AkaCcefgCcl9hmbka8AmbkkdnaQTmbaKaEaQadaialaoaraOaDawz:rjjjba3TmbJbbjZaO:vhkawcjjjjlGhPdnawcdGTmbJbbnnaOaON:vh8NakJbbbZNhyaQhzinazczfgsIdbg8PazcCfIdbgx:vhmazcxfgqIdbgIax:vhAazcwfgvIdbg8Rax:vh8SakazydbgHcFrG:ZNhRakaHcq4cFrG:ZNh8UakaHcC4cFrG:ZNh8VdnaxJ:p;c;188Ng8WazcKfIdbMg8X:laxJ:983:g81Ngx9ETmba8Wazc3fIdbMazc8KfIdbg8Ya8Ya8X:vg8YN:tg8Z:lax9ETmba8WazcafIdbMazcyfIdbg8Wa8Wa8X:vg80N:tazc8SfIdba8Wa8YN:tg8Wa8Wa8Z:vg8WN:tg81:lax9ETmba8PJ:p;c;188NazcUfIdb:ta80a8RJ:p;c;188Nazc8WfIdb:tg8PN:ta8WaIJ:p;c;188Nazc80fIdb:ta8Ya8PN:tgIN:ta81:vgxam:tg8Ra8RNa8Pa8X:va8YaIa8Z:va8WaxN:tg8XN:ta80axN:tg8Wa8S:tg8Ya8YNa8XaA:tg8Ya8YNMMa8N9DTmbaxaRaxaR9EEgxakaRMgmaxam9DEhma8Xa8Ua8Xa8U9EEgxaka8UMgAaxaA9DEhAa8Wa8Va8Wa8V9EEgxaka8VMg8Saxa8S9DEh8SkdnaPTmbayaRMhmaya8UMhAaya8VMh8SkasamUdbaqaAUdbava8SUdbazc;abfhza3cufg3mbxdkkdnaPTmbakJbbbZNhxaQhzinazczfaxakazydbgHcFrG:ZNMUdbazcxfaxakaHcq4cFrG:ZNMUdbazcwfaxakaHcC4cFrG:ZNMUdbazc;abfhza3cufg3mbxdkkaQcCfhzinazc98fgHaHIdbazIdbgk:vUdbazc94fgHaHIdbak:vUdbazctfgHaHIdbak:vUdbazc;abfhza3cufg3mbkkcbhsdndnarcd9imbarcufh3aEarcdtfhadnabmbaKcefg8Mararcefgz2fh8JaKazfhba8MaLfh8Ecbhscbh8Kina8Kar2h8La8Mheabh8Aa8Eh8Fa8Jh5cbhXindnaEaXa8LfgqcdtgzfgHclfydbaHydbGaaazfgzydbGazclfydbGcuSmbclcbaKaqar2fgzarfRbbEazRbbcb9hVczcbazaLfgzRbbEVc;abcbazarfRbbEVhPaehza8AhHa8Fhqa5hva3hQindnaPclcbaHRbbEazRbbcb9hVczcbaqRbbEVc;abcbavRbbEVgPcetVgCTmbaCcFeSmbasaCRb;W;p:cjbfhskazcefhzaHcefhHaqcefhqavcefhvaQcufgQmbkkaearfhea8Aarfh8Aa8Farfh8Fa5arfh5aXcefgXa39hmbka8MaLfh8MabaLfhba8EaLfh8Ea8JaLfh8Ja8Kcefg8Ka39hmbxdkkJbbjZaO:vgkakJk;x8J88NNh8RawcdGh8EaDIdwhkaDIdlhxaDIdbhmcbhscbhPinaPar2h8KcbhvindnaEava8KfgqcdtgzfgHclfydbaHydbGaaazfgzydbGazclfydbGcuSmbcbh8AclcbaKaqar2fgYarfRbbEaYRbbcb9hVczcbaYaLfg8JRbbEVc;abcba8JarfRbbEVh8Lindna8LclcbaYa8Ag8Mcefg8AfgzarfRbbEazRbbcb9hVczcba8Ja8AfgzRbbEVc;abcbazarfRbbEVg8LcetVgCTmbaCcFeSmbcbhqdndndnaCRb;W;n:cjbcufPdebdka8ETmeaCcC2gz8Ve;W:L:cjbcltaz8Ve;Y:L:cjbcsGVh8FaKa8Mfh5cxhzaDcjefhHinaHaQaEa8Faz4gqce4ceGavfaqcd4ceGaPfar2fgXcdtfydbcotfa5aqceGfaXar2fRbbcotfcnfBdbaHclfhHazc98fgzc989hmbkaDydjegzIdyaDyd:megHIdyMaDyd:eegqIdyaDyd1egXIdyMMg8XaqIdwaXIdwMJbbbZNgANazIdUaHIdUMaqIdUaXIdUMMg8WMg8Sa8SMazIdaaHIdaMaqIdaaXIdaMMg8YaqIdzaXIdzMJbbbZNg8SNMa8SNazId8SaHId8SMaqId8SaXId8SMMgRa8SNazId80aHId80MaqId80aXId80MMg8UMg8Sa8SMazId3aHId3MaqId3aXId3MMg8VaqIdxaXIdxMJbbbZNg8SNMa8SNazId8KaHId8KMaqId8KaXId8KMMg8Za8SNazId8WaHId8WMaqId8WaXId8WMMg80Mg8Sa8SMazIdKaHIdKMaqIdKaXIdKMMgyaANMaANazId88aHId88MaqId88aXId88MMg8PMMM:lgIa8RazIdCaHIdCMaqIdCaXIdCMMN9Ea8XazIdwaHIdwMJbbbZNgANa8WMg8Sa8SMa8YazIdzaHIdzMJbbbZNg8SNMa8SNaRa8SNa8UMg8Sa8SMa8VazIdxaHIdxMJbbbZNg8SNMa8SNa8Za8SNa80Mg8Sa8SMayaANMaANa8PMMM:laIJ;d;1UZN9DGhqxekaKa8Mfh8FcbhzcrhHindnaCaz4ceGTmba8FazceGfazce4ceGavfazcd4aPfar2fgqar2fRbbgXcFeSmbaQaEaqcdtfydbcotfaXcotfc9efRbbaH4ceGTmbcbhqxdkaHcufhHcehqazcefgzcw9hmbkkaCcC2aqcq2fgH8Ve;W:L:cjbgzTmbaHc;Y:L:cjbfhqaKa8MfhCabasc8K2fhHindnasae9pmbaHaQaEazcD4ceGavfazcq4ceGaPfar2fgXcdtfydbcotfaCazcw4ceGfaXar2fRbbcotfgXc9ifIdbamMUdbaHclfaXc9mfIdbaxMUdbaHcwfaXc9qfIdbakMUdbaHcxfamaQaEazcv4ceGavfazco4ceGaPfar2fgXcdtfydbcotfaCazcl4ceGfaXar2fRbbcotfgXc9ifIdbMUdbaHczfaxaXc9mfIdbMUdbaHcCfakaXc9qfIdbMUdbaHcKfamaQaEazce4ceGavfazcd4ceGaPfar2fgXcdtfydbcotfaCazceGfaXar2fRbbcotfgzc9ifIdbMUdbaHc3faxazc9mfIdbMUdbaHcafakazc9qfIdbMUdbkaHc8KfhHascefhsaq8Vebhzaqcdfhqazmbkka8Aa39hmbkkavcefgva39hmbkaPcefgPa39hmbkaDyd2gYTmekaYcdtaDcxffc98fhzinazydbcbyd;C:L:cjbH:bjjjbbazc98fhzaYcufgYmbkkaDcjif8Kjjjjbask;Kxmiue99due99euz99eui99eud99dud99oudnalTmbaocd4hkaqcdGhxarc99fhqarcethmawawMhPcbhsindndnawavaiascdtfgoclfydbak2cdtfgzIdwgHavaoydbak2cdtfgOIdwgA:tgCaCNazIdbgXaOIdbgQ:tgLaLNazIdlgKaOIdlgY:tg8Aa8ANMMgEavaocwfydbak2cdtfgoIdwg3aA:tg5a5NaoIdbg8EaQ:tg8Fa8FNaoIdlgaaY:tghahNMMggaEag9EEgEa3aH:tgHaHNa8EaX:tgHaHNaaaK:tgHaHNMMgHaEaH9EE:rNgHaHMgH:lJbbb9p9DTmbaH:Ohoxekcjjjj94hokdnaLahNa8Aa8FN:tgHaHNa8Aa5NaCahN:tgXaXNaCa8FNaLa5N:tgKaKNMMg3Jbbbb9BmbJbbjZhEdnaoceaoce9kEgoamaoam9iEg8Jcd9imbJbbjZa8J:Z:vhEkarcb9imbaAaDIdw:th8KaYaDIdl:th8LaQaDIdb:th8Ma8Jcba8Jcb9kEh8NdnadTmbaHJbbjZa3:rgA:vgQNg3aAa8Jcefa8Jcdf2:Y:vgANh8EaKaQNgKaANhyaXaQNgXaXaANNh8PcbhIina8Jcba8Jcb9kEcefh8RaEaI:ZNgQaCNa8KMhgaQa8ANa8LMh8SaQaLNa8MMhRcbhzindndnaPaEaz:ZNgQahNa8SMgYNgH:lJbbb9p9DTmbaH:OhOxekcjjjj94hOkaOce91goaqaoaq6Eh8UdndnaPaQa5NagMgHNga:lJbbb9p9DTmbaa:Oh8Vxekcjjjj94h8Vka8Ua8Vce91goaqaoaq6Eg8Wcefar2fcefgoar2h8XdndnaPaQa8FNaRMgQNga:lJbbb9p9DTmbaa:Oh8Yxekcjjjj94h8Ykadaeaocdtfydbcotfaba8Yce91goaqaoaq6Eg8Zfa8XfcefRbbcotfgocnfa8Ucqta8ZcCtVa8WVBdbaoc9efg8Ua8URbbcea8YceGaOcetcdGVa8VcdtclGVtV86bbaoc9ifgOaQaANaOIdbMUdbaoc9mfgOaYaANaOIdbMUdbaoc9qfgOaHaANaOIdbMUdbaoc9ufgOaAaOIdbMUdbdnaxTmbaoc9yfgOa8PaOIdbMUdbaoc9CfgOaKayNaOIdbMUdbaoc9GfgOa3a8ENaOIdbMUdbaoc9KfgOaXayNaOIdbMUdbaoc9OfgOaXa8ENaOIdbMUdbaoc2fgOaKa8ENaOIdbMUdbaoc9WfgOaXaAa3aHNaXaQNaKaYNMMgY:mNgQNaOIdbMUdbaoctfgOaKaQNaOIdbMUdbaoc94fgOa3aQNaOIdbMUdbaoc98fgoaoIdbaYaQN:tUdbka8Razcefgz9hmbka8Jcufh8JaIa8NShoaIcefhIaoTmbxdkkcbh8Vina8Jcba8Jcb9kEcefh8UaEa8V:ZNgAaCNa8KMhYaAa8ANa8LMhHaAaLNa8MMhXcbhoindndnaPaEao:ZNgAahNaHMNgQ:lJbbb9p9DTmbaQ:Ohzxekcjjjj94hzkazce91gzaqazaq6EhzdndnaPaAa5NaYMNgQ:lJbbb9p9DTmbaQ:OhOxekcjjjj94hOkazaOce91gOaqaOaq6Ecefar2fcefar2hzdndnaPaAa8FNaXMNgA:lJbbb9p9DTmbaA:OhOxekcjjjj94hOkabaOce91gOaqaOaq6Efazfcefce86bba8Uaocefgo9hmbka8Jcufh8Ja8Va8NShoa8Vcefh8VaoTmbkkascifgsal6mbkkk:Nvezu8Jjjjjbcjd9Rgb8Kjjjjbcbheabcbcjdz:xjjjbhdc:W:H:cjbhbinabRbbgicC2glabcqf8Veb87e;4:L:cjbalabcdfgv8Peb83e;W:L:cjbaiabcefRbb86b;W;n:cjbadaifce86bbalavabcxfceaetc:F:d;avGEgi8Peb83e;6:L:cjbalai8Vew87e:c:M:cjbabcQfhbaecefgecK9hmbkcbhoinc;Y:L:cjbhrcbhvindnadavfgwRbbce9hmbavcC2c;W:L:cjbfhDcbhbcehqavc;W;n:cjbfhkinabcitc:G:H:cjbfhlcbhbcbheinaeavab4ceGalabfRbbtVheabcefgbcw9hmbkdnadaecFeGgxfgmRbbmbaxcC2c;W:L:cjbfhPcbhbcehsindnaDabcq2gif8VebgbTmbaraifheaPaifhiinaialabcl4csGfRbbcltalabcw4csGfRbbcwtValabcsGfRbbV87ebaicdfhiae8VebhbaecdfheabmbkkcehbasceGhecbhsaembkamce86bbaxakRbb86b;W;n:cjbkcehbaqceGhlcbhqalmbkawcd86bbkarcCfhravcefgvcjd9hmbkaocefgoci9hmbkcbhic;W:L:cjbhvincuhlavhbinalcefhlab8Vebheabcdfhbaembkaial86b;W;p:cjbavcCfhvaicefgicjd9hmbkadcjdf8Kjjjjbk9DeeuabcFeaicdtz:xjjjbhlcbhbdnadTmbindnalaeydbcdtfgiydbcu9hmbaiabBdbabcefhbkaeclfheadcufgdmbkkabk;Bidqui998Jjjjjbc;Wb9Rgl8Kjjjjbalcxfcbc;Kbz:xjjjb8Aadcd4adfhvcehoinaogrcethoarav6mbkalcuarcdtgoarcFFFFi0Ecbyd;y:L:cjbHjjjjbbgvBdxavcFeaoz:xjjjbhwdnadTmbaicd4hDarcufhqcbhkindndnawcbaeakaD2cdtfgrydlgiaicjjjj94SEgocH4ao7c:F:b:DD2cbarydbgxaxcjjjj94SEgocH4ao7c;D;O:B8J27cbarydwgmamcjjjj94SEgrcH4ar7c:3F;N8N27aqGgvcdtfgrydbgocuSmbam::hPai::hsax::hzcehiinaihrdnaeaoaD2cdtfgiIdbaz9CmbaiIdlas9CmbaiIdwaP9BmikarcefhiawavarfaqGgvcdtfgrydbgocu9hmbkkarakBdbakhokabakcdtfaoBdbakcefgkad9hmbkkalydxcbyd;C:L:cjbH:bjjjbbalc;Wbf8Kjjjjbk9teiucbcbyd;G:L:cjbgeabcifc98GfgbBd;G:L:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaik;LeeeudndnaeabVciGTmbabhixekdndnadcz9pmbabhixekabhiinaiaeydbBdbaiclfaeclfydbBdbaicwfaecwfydbBdbaicxfaecxfydbBdbaeczfheaiczfhiadc9Wfgdcs0mbkkadcl6mbinaiaeydbBdbaeclfheaiclfhiadc98fgdci0mbkkdnadTmbinaiaeRbb86bbaicefhiaecefheadcufgdmbkkabk;aeedudndnabciGTmbabhixekaecFeGc:b:c:ew2hldndnadcz9pmbabhixekabhiinaialBdbaicxfalBdbaicwfalBdbaiclfalBdbaiczfhiadc9Wfgdcs0mbkkadcl6mbinaialBdbaiclfhiadc98fgdci0mbkkdnadTmbinaiae86bbaicefhiadcufgdmbkkabk9teiucbcbyd;G:L:cjbgeabcrfc94GfgbBd;G:L:cjbdndnabZbcztgd9nmbcuhiabad9RcFFifcz4nbcuSmekaehikaikTeeucbabcbyd;G:L:cjbge9Rcifc98GaefgbBd;G:L:cjbdnabZbcztge9nmbabae9RcFFifcz4nb8Akk6eiucbhidnadTmbdninabRbbglaeRbbgv9hmeaecefheabcefhbadcufgdmbxdkkalav9Rhikaikk;0vdbcj:Gdk;yvFFuuFFuuFFuuFFuFFFuFFFuFbbbbbbbbebbbdbbbbbbbebbbebbbdbbbbbbbbbbbeeeeeebebbeebbebbebbbeeebbbbebbbbbbbbbbbbbbbbbbbeeeeeeebebbbeeebbeebbbbbebbbbbebebbbbbbbbbbbbbbbdiorbelvlbodveribbbbbbbbbbbbbbbbbbbbbbebbbbbbbbbbbbbbbbbbbbbibbbbbbbbbbbbbbbbbbbbbobbbbbbbbbbbbbbbbbbbbbrbaebbbbbbbbbbbbbbbbbbsd8We8YbbbbbbbhiaebbbbbbQe8Ke9cebbbbbbbbbbbbbbbbLb8KebbbbbbbbbbbbbbbbbbKbbbbbbbbbbbbbbbbbbbbbYeJbilbbbbbbbbbbbbbbbbEe80e8WlbbbbbbzlAbbbbbbb5eJdnibbbbbbai8Kbbbbbbb8Ee9ce8Ylcibbbb8Yebbbbbbbb8FdOlAdbbbbbb80e8Ylbbbbbb88eTi8KiJv8Jlbbbbbbbbbbbb89e9td8Kv9qibbbbndlvaibbbbZd8Li8KvbbbbbbJdTibbbbbb9Pe81b9GvoiBvbbbbbbbbbbbb9Re9JbvoWibbbbvibbbbbbbb9VeWi9Gvbbbbbb8WvBbbbbbbb9:b9ceBvbbbbbbbbbbbbbbbbubWibbbbbbbbbbbbbbbbbb;Wd9hvSrbbbbbbWl9NvbbbbbbFbbbbbbbbbbbbbbbbbbbbbFFuuFFuuFFuuFFuFFFuFFFuFbc;y:Ldkxebbbdbbb;W:Obb'; // embed! wasm

	var wasmpack = new Uint8Array([
		32, 0, 65, 2, 1, 106, 34, 33, 3, 128, 11, 4, 13, 64, 6, 253, 10, 7, 15, 116, 127, 5, 8, 12, 40, 16, 19, 54, 20, 9, 27, 255, 113, 17, 42, 67,
		24, 23, 146, 148, 18, 14, 22, 45, 70, 69, 56, 114, 101, 21, 25, 63, 75, 136, 108, 28, 118, 29, 73, 115,
	]);

	if (typeof WebAssembly !== 'object') {
		return {
			supported: false,
		};
	}

	var instance;

	var ready = WebAssembly.instantiate(unpack(wasm), {}).then(function (result) {
		instance = result.instance;
		instance.exports.__wasm_call_ctors();
	});

	function unpack(data) {
		var result = new Uint8Array(data.length);
		for (var i = 0; i < data.length; ++i) {
			var ch = data.charCodeAt(i);
			result[i] = ch > 96 ? ch - 97 : ch > 64 ? ch - 39 : ch + 4;
		}
		var write = 0;
		for (var i = 0; i < data.length; ++i) {
			result[write++] = result[i] < 60 ? wasmpack[result[i]] : (result[i] - 60) * 64 + result[++i];
		}
		return result.buffer.slice(0, write);
	}

	function assert(cond) {
		if (!cond) {
			throw new Error('Assertion failed');
		}
	}

	function bytes(view) {
		return new Uint8Array(view.buffer, view.byteOffset, view.byteLength);
	}

	function genremap(fun, positions, vertices, stride) {
		var sbrk = instance.exports.sbrk;
		var rp = sbrk(vertices * 4);
		var sp = sbrk(vertices * stride * 4);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(positions), sp);
		fun(rp, sp, vertices, stride * 4);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var remap = new Uint32Array(vertices);
		new Uint8Array(remap.buffer).set(heap.subarray(rp, rp + vertices * 4));
		sbrk(rp - sbrk(0));
		return remap;
	}

	function reorder(fun, indices, vertices) {
		var sbrk = instance.exports.sbrk;
		var ip = sbrk(indices.length * 4);
		var rp = sbrk(vertices * 4);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		var indices8 = bytes(indices);
		heap.set(indices8, ip);
		var unique = fun(rp, ip, indices.length, vertices);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var remap = new Uint32Array(vertices);
		new Uint8Array(remap.buffer).set(heap.subarray(rp, rp + vertices * 4));
		sbrk(ip - sbrk(0));

		for (var i = 0; i < indices.length; ++i) indices[i] = remap[indices[i]];

		return [remap, unique];
	}

	function maxindex(source) {
		var result = 0;
		for (var i = 0; i < source.length; ++i) {
			var index = source[i];
			result = result < index ? index : result;
		}
		return result;
	}

	function simplify(fun, indices, index_count, vertex_positions, vertex_count, vertex_positions_stride, target_index_count, target_error, options) {
		var sbrk = instance.exports.sbrk;
		var te = sbrk(4);
		var ti = sbrk(index_count * 4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var si = sbrk(index_count * 4);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(indices), si);
		var result = fun(ti, si, index_count, sp, vertex_count, vertex_positions_stride, target_index_count, target_error, options, te);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Uint32Array(result);
		bytes(target).set(heap.subarray(ti, ti + result * 4));
		var error = new Float32Array(1);
		bytes(error).set(heap.subarray(te, te + 4));
		sbrk(te - sbrk(0));
		return [target, error[0]];
	}

	function simplifyAttr(
		fun,
		indices,
		index_count,
		vertex_positions,
		vertex_count,
		vertex_positions_stride,
		vertex_attributes,
		vertex_attributes_stride,
		attribute_weights,
		vertex_lock,
		target_index_count,
		target_error,
		options
	) {
		var sbrk = instance.exports.sbrk;
		var te = sbrk(4);
		var ti = sbrk(index_count * 4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var sa = sbrk(vertex_count * vertex_attributes_stride);
		var sw = sbrk(attribute_weights.length * 4);
		var si = sbrk(index_count * 4);
		var vl = vertex_lock ? sbrk(vertex_count) : 0;
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(vertex_attributes), sa);
		heap.set(bytes(attribute_weights), sw);
		heap.set(bytes(indices), si);
		if (vertex_lock) {
			heap.set(bytes(vertex_lock), vl);
		}
		var result = fun(
			ti,
			si,
			index_count,
			sp,
			vertex_count,
			vertex_positions_stride,
			sa,
			vertex_attributes_stride,
			sw,
			attribute_weights.length,
			vl,
			target_index_count,
			target_error,
			options,
			te
		);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Uint32Array(result);
		bytes(target).set(heap.subarray(ti, ti + result * 4));
		var error = new Float32Array(1);
		bytes(error).set(heap.subarray(te, te + 4));
		sbrk(te - sbrk(0));
		return [target, error[0]];
	}

	function simplifyUpdate(
		fun,
		indices,
		index_count,
		vertex_positions,
		vertex_count,
		vertex_positions_stride,
		vertex_attributes,
		vertex_attributes_stride,
		attribute_weights,
		vertex_lock,
		target_index_count,
		target_error,
		options
	) {
		var sbrk = instance.exports.sbrk;
		var te = sbrk(4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var sa = sbrk(vertex_count * vertex_attributes_stride);
		var sw = sbrk(attribute_weights.length * 4);
		var si = sbrk(index_count * 4);
		var vl = vertex_lock ? sbrk(vertex_count) : 0;
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(vertex_attributes), sa);
		heap.set(bytes(attribute_weights), sw);
		heap.set(bytes(indices), si);
		if (vertex_lock) {
			heap.set(bytes(vertex_lock), vl);
		}
		var result = fun(
			si,
			index_count,
			sp,
			vertex_count,
			vertex_positions_stride,
			sa,
			vertex_attributes_stride,
			sw,
			attribute_weights.length,
			vl,
			target_index_count,
			target_error,
			options,
			te
		);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		bytes(indices).set(heap.subarray(si, si + result * 4));
		bytes(vertex_positions).set(heap.subarray(sp, sp + vertex_count * vertex_positions_stride));
		bytes(vertex_attributes).set(heap.subarray(sa, sa + vertex_count * vertex_attributes_stride));
		var error = new Float32Array(1);
		bytes(error).set(heap.subarray(te, te + 4));
		sbrk(te - sbrk(0));
		return [result, error[0]];
	}

	function simplifyScale(fun, vertex_positions, vertex_count, vertex_positions_stride) {
		var sbrk = instance.exports.sbrk;
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		var result = fun(sp, vertex_count, vertex_positions_stride);
		sbrk(sp - sbrk(0));
		return result;
	}

	function simplifyPoints(
		fun,
		vertex_positions,
		vertex_count,
		vertex_positions_stride,
		vertex_colors,
		vertex_colors_stride,
		color_weight,
		target_vertex_count
	) {
		var sbrk = instance.exports.sbrk;
		var ti = sbrk(target_vertex_count * 4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var sc = vertex_colors ? sbrk(vertex_count * vertex_colors_stride) : 0;
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		if (vertex_colors) {
			heap.set(bytes(vertex_colors), sc);
		}
		var result = fun(ti, sp, vertex_count, vertex_positions_stride, sc, vertex_colors_stride, color_weight, target_vertex_count);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Uint32Array(result);
		bytes(target).set(heap.subarray(ti, ti + result * 4));
		sbrk(ti - sbrk(0));
		return target;
	}

	function simplifySloppy(
		fun,
		indices,
		index_count,
		vertex_positions,
		vertex_count,
		vertex_positions_stride,
		vertex_lock,
		target_index_count,
		target_error
	) {
		var sbrk = instance.exports.sbrk;
		var te = sbrk(4);
		var ti = sbrk(index_count * 4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var si = sbrk(index_count * 4);
		var vl = vertex_lock ? sbrk(vertex_count) : 0;
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(indices), si);
		if (vertex_lock) {
			heap.set(bytes(vertex_lock), vl);
		}
		var result = fun(ti, si, index_count, sp, vertex_count, vertex_positions_stride, vl, target_index_count, target_error, te);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Uint32Array(result);
		bytes(target).set(heap.subarray(ti, ti + result * 4));
		var error = new Float32Array(1);
		bytes(error).set(heap.subarray(te, te + 4));
		sbrk(te - sbrk(0));
		return [target, error[0]];
	}

	function simplifyPrune(fun, indices, index_count, vertex_positions, vertex_count, vertex_positions_stride, target_error) {
		var sbrk = instance.exports.sbrk;
		var ti = sbrk(index_count * 4);
		var sp = sbrk(vertex_count * vertex_positions_stride);
		var si = sbrk(index_count * 4);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(indices), si);
		var result = fun(ti, si, index_count, sp, vertex_count, vertex_positions_stride, target_error);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Uint32Array(result);
		bytes(target).set(heap.subarray(ti, ti + result * 4));
		sbrk(ti - sbrk(0));
		return target;
	}

	function remesh(fun, indices, vertex_positions, vertex_positions_stride, resolution, options) {
		var sbrk = instance.exports.sbrk;
		var sp = sbrk(vertex_positions.byteLength);
		var si = sbrk(indices.byteLength);
		var heap = new Uint8Array(instance.exports.memory.buffer);
		heap.set(bytes(vertex_positions), sp);
		heap.set(bytes(indices), si);
		var vertex_count = vertex_positions.byteLength / vertex_positions_stride;
		var capacity = fun(0, 0, si, indices.length, sp, vertex_count, vertex_positions_stride, resolution, options);
		var tp = sbrk(capacity * 9 * 4);
		var count = fun(tp, capacity, si, indices.length, sp, vertex_count, vertex_positions_stride, resolution, options);
		assert(count <= capacity);
		// heap may have grown
		heap = new Uint8Array(instance.exports.memory.buffer);
		var target = new Float32Array(count * 9);
		bytes(target).set(heap.subarray(tp, tp + target.byteLength));
		sbrk(sp - sbrk(0));
		return target;
	}

	var simplifyOptions = {
		LockBorder: 1,
		Sparse: 2,
		ErrorAbsolute: 4,
		Prune: 8,
		Regularize: 16,
		Permissive: 32,
		RegularizeLight: 64,
		PreserveFolds: 128,
		ErrorClamped: 256,
		_InternalDebug: 1 << 30, // internal, don't use!
	};

	var remeshOptions = {
		Shell: 1,
		Solve: 2,
		Thicken: 0, // currently a no-op but may be re-added in the future
		_InternalDebug: 1 << 30, // internal, don't use!
	};

	return {
		ready: ready,
		supported: true,

		compactMesh: function (indices) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = reorder(instance.exports.meshopt_optimizeVertexFetchRemap, indices32, maxindex(indices) + 1);
			if (indices !== indices32) {
				// copy back indices if they were converted to Uint32Array
				for (var i = 0; i < indices32.length; ++i) {
					indices[i] = indices32[i];
				}
			}
			return result;
		},

		generatePositionRemap: function (vertex_positions, vertex_positions_stride) {
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);

			return genremap(
				instance.exports.meshopt_generatePositionRemap,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride
			);
		},

		simplify: function (indices, vertex_positions, vertex_positions_stride, target_index_count, target_error, flags) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(target_index_count >= 0 && target_index_count <= indices.length);
			assert(target_index_count % 3 == 0);
			assert(target_error >= 0);

			var options = 0;
			for (var i = 0; i < (flags ? flags.length : 0); ++i) {
				assert(flags[i] in simplifyOptions);
				options |= simplifyOptions[flags[i]];
			}

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = simplify(
				instance.exports.meshopt_simplify,
				indices32,
				indices.length,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4,
				target_index_count,
				target_error,
				options
			);
			result[0] = indices instanceof Uint32Array ? result[0] : new indices.constructor(result[0]);

			return result;
		},

		simplifyWithAttributes: function (
			indices,
			vertex_positions,
			vertex_positions_stride,
			vertex_attributes,
			vertex_attributes_stride,
			attribute_weights,
			vertex_lock,
			target_index_count,
			target_error,
			flags
		) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(vertex_attributes instanceof Float32Array);
			assert(vertex_attributes.length == vertex_attributes_stride * (vertex_positions.length / vertex_positions_stride));
			assert(vertex_attributes_stride >= 0);
			assert(vertex_lock == null || vertex_lock instanceof Uint8Array);
			assert(vertex_lock == null || vertex_lock.length == vertex_positions.length / vertex_positions_stride);
			assert(target_index_count >= 0 && target_index_count <= indices.length);
			assert(target_index_count % 3 == 0);
			assert(target_error >= 0);
			assert(Array.isArray(attribute_weights));
			assert(vertex_attributes_stride >= attribute_weights.length);
			assert(attribute_weights.length <= 32);
			for (var i = 0; i < attribute_weights.length; ++i) {
				assert(attribute_weights[i] >= 0);
			}

			var options = 0;
			for (var i = 0; i < (flags ? flags.length : 0); ++i) {
				assert(flags[i] in simplifyOptions);
				options |= simplifyOptions[flags[i]];
			}

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = simplifyAttr(
				instance.exports.meshopt_simplifyWithAttributes,
				indices32,
				indices.length,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4,
				vertex_attributes,
				vertex_attributes_stride * 4,
				new Float32Array(attribute_weights),
				vertex_lock,
				target_index_count,
				target_error,
				options
			);
			result[0] = indices instanceof Uint32Array ? result[0] : new indices.constructor(result[0]);

			return result;
		},

		simplifyWithUpdate: function (
			indices,
			vertex_positions,
			vertex_positions_stride,
			vertex_attributes,
			vertex_attributes_stride,
			attribute_weights,
			vertex_lock,
			target_index_count,
			target_error,
			flags
		) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(vertex_attributes instanceof Float32Array);
			assert(vertex_attributes.length == vertex_attributes_stride * (vertex_positions.length / vertex_positions_stride));
			assert(vertex_attributes_stride >= 0);
			assert(vertex_lock == null || vertex_lock instanceof Uint8Array);
			assert(vertex_lock == null || vertex_lock.length == vertex_positions.length / vertex_positions_stride);
			assert(target_index_count >= 0 && target_index_count <= indices.length);
			assert(target_index_count % 3 == 0);
			assert(target_error >= 0);
			assert(Array.isArray(attribute_weights));
			assert(vertex_attributes_stride >= attribute_weights.length);
			assert(attribute_weights.length <= 32);
			for (var i = 0; i < attribute_weights.length; ++i) {
				assert(attribute_weights[i] >= 0);
			}

			var options = 0;
			for (var i = 0; i < (flags ? flags.length : 0); ++i) {
				assert(flags[i] in simplifyOptions);
				options |= simplifyOptions[flags[i]];
			}

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = simplifyUpdate(
				instance.exports.meshopt_simplifyWithUpdate,
				indices32,
				indices.length,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4,
				vertex_attributes,
				vertex_attributes_stride * 4,
				new Float32Array(attribute_weights),
				vertex_lock,
				target_index_count,
				target_error,
				options
			);
			if (indices !== indices32) {
				// copy back indices if they were converted to Uint32Array
				for (var i = 0; i < result[0]; ++i) {
					indices[i] = indices32[i];
				}
			}
			return result;
		},

		getScale: function (vertex_positions, vertex_positions_stride) {
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			return simplifyScale(
				instance.exports.meshopt_simplifyScale,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4
			);
		},

		simplifyPoints: function (vertex_positions, vertex_positions_stride, target_vertex_count, vertex_colors, vertex_colors_stride, color_weight) {
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(target_vertex_count >= 0 && target_vertex_count <= vertex_positions.length / vertex_positions_stride);
			if (vertex_colors) {
				assert(vertex_colors instanceof Float32Array);
				assert(vertex_colors.length % vertex_colors_stride == 0);
				assert(vertex_colors_stride >= 3);
				assert(vertex_positions.length / vertex_positions_stride == vertex_colors.length / vertex_colors_stride);
				return simplifyPoints(
					instance.exports.meshopt_simplifyPoints,
					vertex_positions,
					vertex_positions.length / vertex_positions_stride,
					vertex_positions_stride * 4,
					vertex_colors,
					vertex_colors_stride * 4,
					color_weight || 0,
					target_vertex_count
				);
			} else {
				return simplifyPoints(
					instance.exports.meshopt_simplifyPoints,
					vertex_positions,
					vertex_positions.length / vertex_positions_stride,
					vertex_positions_stride * 4,
					undefined,
					0,
					0,
					target_vertex_count
				);
			}
		},

		simplifySloppy: function (indices, vertex_positions, vertex_positions_stride, vertex_lock, target_index_count, target_error) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(vertex_lock == null || vertex_lock instanceof Uint8Array);
			assert(vertex_lock == null || vertex_lock.length == vertex_positions.length / vertex_positions_stride);
			assert(target_index_count >= 0 && target_index_count <= indices.length);
			assert(target_index_count % 3 == 0);
			assert(target_error >= 0);

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = simplifySloppy(
				instance.exports.meshopt_simplifySloppy,
				indices32,
				indices.length,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4,
				vertex_lock,
				target_index_count,
				target_error
			);
			result[0] = indices instanceof Uint32Array ? result[0] : new indices.constructor(result[0]);

			return result;
		},

		simplifyPrune: function (indices, vertex_positions, vertex_positions_stride, target_error) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(target_error >= 0);

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			var result = simplifyPrune(
				instance.exports.meshopt_simplifyPrune,
				indices32,
				indices.length,
				vertex_positions,
				vertex_positions.length / vertex_positions_stride,
				vertex_positions_stride * 4,
				target_error
			);
			result = indices instanceof Uint32Array ? result : new indices.constructor(result);

			return result;
		},

		remesh: function (indices, vertex_positions, vertex_positions_stride, resolution, flags) {
			assert(
				indices instanceof Uint32Array || indices instanceof Int32Array || indices instanceof Uint16Array || indices instanceof Int16Array
			);
			assert(indices.length % 3 == 0);
			assert(vertex_positions instanceof Float32Array);
			assert(vertex_positions.length % vertex_positions_stride == 0);
			assert(vertex_positions_stride >= 3);
			assert(resolution >= 4 && resolution <= 256);

			var options = 0;
			for (var i = 0; i < (flags ? flags.length : 0); ++i) {
				assert(flags[i] in remeshOptions);
				options |= remeshOptions[flags[i]];
			}

			var indices32 = indices.BYTES_PER_ELEMENT == 4 ? indices : new Uint32Array(indices);
			return remesh(instance.exports.meshopt_remesh, indices32, vertex_positions, vertex_positions_stride * 4, resolution, options);
		},
	};
})();


 return MeshoptSimplifier; };
const Cast={
  /* what they are to you; a significant other lives at your camp */
  RELS:['girlfriend','boyfriend','partner','fianc\u00e9e','fianc\u00e9','wife','husband','best friend','friend','sister','brother','mother','father','daughter','son','cousin','roommate','coworker','rival'].map(x=>[x,x[0].toUpperCase()+x.slice(1)]), SIG:/^(girlfriend|boyfriend|partner|fianc\u00e9e?|wife|husband)$/,
  rel(n){ return UI.store().find(c=>c.n===n)?.rel||''; },
  V:'cast1', mem:new Map(), max:8, sig:'',
  /* ---- a small cupboard in the browser */
  db(){ return this._db??=new Promise(ok=>{ try{ const q=indexedDB.open('btl.cast',1); q.onupgradeneeded=()=>q.result.createObjectStore('c'); q.onsuccess=()=>ok(q.result); q.onerror=q.onblocked=()=>ok(null); setTimeout(()=>ok(null),1500); }catch(e){ ok(null); } }); },
  async box(mode,f){ const d=await this.db(); if(!d) return null; return new Promise(ok=>{ try{ const t=d.transaction('c',mode).objectStore('c'), q=f(t); q.onsuccess=()=>ok(q.result??null); q.onerror=()=>ok(null); }catch(e){ ok(null); } }); },
  key(s){ let h=5381,g=52711; for(let i=0;i<s.length;i++){ const c=s.charCodeAt(i); h=Math.imul(h,33)^c; g=Math.imul(g,31)+c|0; } return this.V+'.'+(h>>>0).toString(36)+(g>>>0).toString(36); },
  list(){ return UI.store().filter(c=>c.in).slice(0,this.max); },
  /* before a walk begins: everyone who is ticked gets ready, the first time only */
  async gather(say){ const L=this.list().filter(c=>c.n!==(S.name||'')), keys=L.map(c=>this.key(c.s)), sig=keys.join()+L.map(c=>c.rel||'').join(); const out=[],camp=[]; let keep=null;
    try{ for(let i=0;i<L.length;i++){ const kc='o'+keys[i]; let u=this.mem.get(keys[i])||await this.box('readonly',t=>t.get(keys[i])), w=this.mem.get(kc)||await this.box('readonly',t=>t.get(kc)); if(!u||!w){ say('Inviting '+L[i].n,(i+.3)/L.length); await tick(); keep??=this.hold(); try{ const raw=JSON.parse(L[i].s); if(!u){ u=await this.make(raw,L[i].n); await this.box('readwrite',t=>t.put(u,keys[i])); } if(!w){ w=raw.shoes===null?u:await this.make(raw,L[i].n,1); await this.box('readwrite',t=>t.put(w,kc)); } }catch(e){ console.warn('cast',L[i].n,e); continue; } } this.mem.set(keys[i],u); this.mem.set(kc,w); out.push(u); camp.push(w); } }finally{ if(keep) await this.release(keep); }
    const all=new Set(UI.store().flatMap(c=>[this.key(c.s),'o'+this.key(c.s)])); for(const k of await this.box('readonly',t=>t.getAllKeys())||[]) if(!all.has(k)&&k!==Net.mine?.key) this.box('readwrite',t=>t.delete(k)); if(sig!==this.sig){ this.sig=sig; Lodge.dismiss(); Mates.dismiss(); } Lodge.guests=out; Mates.guests=camp; },
  /* the creator is borrowed for a moment: nothing it does now is saved, and everything is put back */
  hold(){ const k={s:JSON.stringify(S),persist:UI.persist,rot:Char.poseRot,hands:Char.clearHands}; clearTimeout(UI.pt); UI.persist=()=>{}; Glide.stop(); return k; },
  idle:()=>new Promise((ok,no)=>{ const t=performance.now(), f=()=>!UI.busy&&!Object.keys(UI.flags).length?ok():performance.now()-t>60000?no(Error('slow')):setTimeout(f,25); setTimeout(f,40); }),
  async wear(o){ for(const k in S) delete S[k]; Object.assign(S,o); UI.flags={slots:1,geo:1,skin:1,mat:1}; UI.wasPose=S.mhPose; UI.wasExpr=S.expr; Tailor.quick=false; UI.kick(); await this.idle(); },
  async release(k){ Char.poseRot=k.rot; Char.clearHands=k.hands; await this.wear(JSON.parse(k.s)); UI.persist=k.persist; },
  async make(raw,name,shod){ const o={...DEF}, m=migrate(raw); for(const k in m) if(k in DEF||k==='wild') o[k]=m[k]; const gown=/dress|gown|skirt|kimono|robe/i; Object.assign(o,{name,quality:S.quality,idle:S.idle,mhPose:null,expr:null,shoes:shod?o.shoes:null,lash:null,pack:null,wings:null,tail:null,glasses:null,horns:null,aear:null,nails:null,band:2,brow:o.brow?'Viking brows':null}); if(shod===2) for(const k of ['glasses','pack','horns','aear']) o[k]=m[k]??null; if(shod!==2) if(gown.test(o.outfit||'')||gown.test(o.bottom||'')){ if(o.gender<.62) o.outfit='Activewear'; else Object.assign(o,{outfit:null,top:'T-shirt',bottom:'Joggers'}); }
    Char.poseRot=()=>({}); Char.clearHands=()=>false; await this.wear(o); return this.bake(name); },
  async bake(name){ const H=Human,k=Char.k; let lo=1e9; for(let i=0;i<13380;i++) lo=Math.min(lo,H.P[i*3+1]); const R0=lo*k; Glide.stop();
  const parts=[], top4=(acc)=>{ const e=[...acc.entries()].sort((a,b)=>b[1]-a[1]).slice(0,4); const t=e.reduce((a,x)=>a+x[1],0)||1; while(e.length<4) e.push([0,0]); return e.map(x=>[x[0],x[1]/t]); }, bodyW=vv=>{ const m=new Map(); for(let j=0;j<4;j++){ const w=H.sw[j*H.NV+vv]; if(w) m.set(H.si[j*H.NV+vv],(m.get(H.si[j*H.NV+vv])||0)+w/255); } return m; };
  const add=(name,sm,V,W,mesh,hid,kind)=>{ sm.update(V); if(hid!==undefined) sm.setIndex(hid); parts.push({name,sm,W,mesh,kind}); };
  { const src=Char.body, sm=new SubMesh(src.nv,src.qv,src.qt,src.uv0,0); const del=new Set(), ix=src.geo.index.array; /* faces the game itself hides */ const seen=new Uint8Array(src.nf), qf=src.qf; const key=new Map(); const nq=src.ri.length/4; const on=new Set(); for(let i=0;i<ix.length;i+=3) on.add(ix[i]+','+ix[i+1]+','+ix[i+2]); for(let q=0;q<nq;q++){ const a=src.ri[q*4],bb=src.ri[q*4+1],c=src.ri[q*4+2]; if(on.has(a+','+bb+','+c)) seen[qf?qf[q]:q]=1; } const hid=new Uint8Array(src.nf); for(let f=0;f<src.nf;f++) hid[f]=seen[f]?0:1; add('body',sm,H.P.slice(),bodyW,Char.bodyMesh,hid,0); }
  for(const c of ['utop','top','bottom','outfit','shoes','pack','glasses','horns','aear','hat','mask','ubot','hair','brow','beard','stache']){ const g=Char.slots[c]; if(!g) continue; if(c==='ubot'&&(Char.slots.bottom||Char.slots.outfit)) continue; const m=g.mesh, sm=m.level?new SubMesh(m.nv,m.qv,m.qt,m.uv0,0):m; const W=i=>{ const a=new Map(); let s=0; const ws=[0,1,2].map(j=>{ const w=Math.min(1,Math.max(0,g.w[i*3+j])); s+=w; return w; }); for(let j=0;j<3;j++) for(const [bn,w] of bodyW(g.ref[i*3+j])) a.set(bn,(a.get(bn)||0)+w*ws[j]/(s||1)); return a; }; add(c,sm,g.V.slice(),W,g.group[0],undefined,/hair|brow|beard|stache/.test(c)?2:1); }
  // ---- texture: every part laid out on one sheet, painted by the game's own materials without their light
  const T=1024, rects={body:[0,0,.60,.60],face:[.60,0,.40,.40]}, cl=parts.filter(p=>p.kind===1), hr=parts.filter(p=>p.kind===2&&p.name!=='brow'); { const c=cl.length<3?cl.length:cl.length<5?2:3, q=Math.ceil(cl.length/Math.max(1,c)); cl.forEach((p,i)=>rects[p.name]=[i%c*.40/c,.60+(i/c|0)*.40/q,.40/c,.40/q]); } hr.forEach((p,i)=>rects[p.name]=i?[.40+.2*(i-1),.86,.19,.13]:[.40,.60,.40,.26]); rects.brow=[.81,.60,.18,.09]; rects.eye=[.62,.42,.16,.16];
  const RT=new Stage.ms.constructor(T,T,{depthBuffer:false}), r=Stage.r; const inF=(u,w)=>u>.75&&w>.37598&&u<1&&w<.62598; const out={k,H:Char.H,parts:[],J:H.J.map(j=>j.map(x=>x*k)),ground:R0};
  r.setRenderTarget(RT); const cc=r.getClearColor(new THREE.Color()).clone(), ca=r.getClearAlpha(); r.setClearColor(0x000000,0); r.clear(); r.autoClear=false; const tm=r.toneMapping; r.toneMapping=0;
  const used=[], verts=[],norm=[],uvs=[],bi=[],bw=[],kinds=[],index=[];
  for(const p of parts){ const g=p.sm.geo, n=g.attributes.position.count, uv=g.attributes.uv.array, P0=g.attributes.position.array, N0=g.attributes.normal.array, ix=[...g.index.array]; let box=[0,0,1,1]; if(p.kind){ let a=9,b2=9,c=-9,d=-9; for(const i of new Set(ix)){ a=Math.min(a,uv[i*2]);c=Math.max(c,uv[i*2]);b2=Math.min(b2,uv[i*2+1]);d=Math.max(d,uv[i*2+1]); } if(c-a<=1.001&&d-b2<=1.001) box=[a,b2,Math.max(1e-3,c-a),Math.max(1e-3,d-b2)]; else { box=[a,b2,c-a,d-b2]; } } const R=rects[p.name], pad=.004;
    const triF=i=>p.name==='body'&&[0,1,2].every(q=>inF(uv[ix[i+q]*2],1-uv[ix[i+q]*2+1])); const remap=new Map(), base=()=>verts.length/3, at=(vi,f)=>{ const kk=vi*2+(f?1:0); let o=remap.get(kk); if(o!==undefined) return o; o=base(); remap.set(kk,o); let u=uv[vi*2], w=p.name==='body'?1-uv[vi*2+1]:uv[vi*2+1], q; if(f){ q=rects.face; u=(u-.75)/.25; w=(w-.37598)/.25; } else { q=R; u=(u-box[0])/box[2]; w=(w-box[1])/box[3]; } uvs.push(q[0]+pad+(q[2]-2*pad)*u, q[1]+pad+(q[3]-2*pad)*w); for(let c=0;c<3;c++){ verts.push(P0[vi*3+c]*k); norm.push(N0[vi*3+c]); } const e=top4(p.W(p.sm.rp[vi])); for(const [b0,w0] of e){ bi.push(b0); bw.push(w0); } kinds.push(p.kind); return o; };
    const i0=index.length; for(let i=0;i<ix.length;i+=3){ const f=triF(i); index.push(at(ix[i],f),at(ix[i+1],f),at(ix[i+2],f)); } out.parts.push([p.name,p.kind,i0,index.length-i0]);
    // paint
    const src=p.mesh, geo=new src.geometry.constructor(); for(const a in src.geometry.attributes) geo.setAttribute(a,src.geometry.attributes[a].clone()); /* its own copies: throwing away shared ones would leave the player's clothes frozen in the fitting pose */ const su=src.geometry.attributes.uv.array, sn=su.length/2, Att=src.geometry.attributes.uv.constructor; const draw=(rect,face)=>{ const t=new Float32Array(sn*3); for(let i=0;i<sn;i++){ let u=su[i*2], w=p.name==='body'?1-su[i*2+1]:su[i*2+1]; if(face){ u=(u-.75)/.25; w=(w-.37598)/.25; } else { u=(u-box[0])/box[2]; w=(w-box[1])/box[3]; } t[i*3]=rect[0]+pad+(rect[2]-2*pad)*u; t[i*3+1]=rect[1]+pad+(rect[3]-2*pad)*w; } geo.setAttribute('aT',new Att(t,3)); if(face){ const o=[]; const si=src.geometry.index.array; for(let i=0;i<si.length;i+=3) if([0,1,2].every(q=>inF(su[si[i+q]*2],1-su[si[i+q]*2+1]))) o.push(si[i],si[i+1],si[i+2]); geo.setIndex(o); } else geo.setIndex(src.geometry.index.clone());
      const m0=src.material, ud=m0.userData, m=new m0.constructor(); m0.userData={}; try{ m.copy(m0); }finally{ m0.userData=ud; } m.userData=ud; m.defines={...m0.defines}; const ck=m0.customProgramCacheKey; m.onBeforeCompile=(sh,rr)=>{ m0.onBeforeCompile(sh,rr); sh.vertexShader='attribute vec3 aT;\n'+sh.vertexShader.replace(/\}\s*$/,' gl_Position=vec4(aT.xy*2.-1.,0.,1.); }'); const f=sh.fragmentShader.replace('#include <alphatest_fragment>','').replace(/discard;/g,';'); sh.fragmentShader=f.replace(/\}\s*$/,' gl_FragColor=vec4(pow(max(diffuseColor.rgb,0.),vec3(1./2.2)),diffuseColor.a); }'); }; m.customProgramCacheKey=()=>ck.call(m0)+'|sheet'; Object.assign(m,{side:2,depthTest:false,depthWrite:false,blending:0,transparent:false,alphaTest:0,alphaToCoverage:false});
      const o=new src.constructor(geo,m), sc=new THREE.Scene(); o.frustumCulled=false; sc.add(o); sc.environment=Stage.scene.environment; r.setRenderTarget(RT); r.render(sc,Stage.cam); used.push(m,geo); };
    draw(R,false); if(p.name==='body') draw(rects.face,true); }
  // eyes: two small spheres with a painted front
  const E=rects.eye; for(const c of Char.eyeC){ const hb=H.bi.head, C=c.slice(0,3).map(x=>x*k), rr=c[3]*k*1.0, b0=verts.length/3, nu=12,nv=10, i0=index.length; for(let j=0;j<=nv;j++) for(let i=0;i<=nu;i++){ const th=j/nv*Math.PI*.62, ph=i/nu*Math.PI*2, n=[Math.sin(th)*Math.cos(ph),Math.sin(th)*Math.sin(ph),Math.cos(th)]; verts.push(C[0]+n[0]*rr,C[1]+n[1]*rr,C[2]+n[2]*rr); norm.push(...n); uvs.push(E[0]+E[2]*(.5+.48*Math.sin(th)*Math.cos(ph)*Math.min(1,th/1.2+.2)),E[1]+E[3]*(.5+.48*Math.sin(th)*Math.sin(ph)*Math.min(1,th/1.2+.2))); bi.push(hb,0,0,0); bw.push(1,0,0,0); kinds.push(3); } for(let j=0;j<nv;j++) for(let i=0;i<nu;i++){ const a=b0+j*(nu+1)+i; index.push(a,a+nu+1,a+1,a+1,a+nu+1,a+nu+2); } out.parts.push(['eye',3,i0,index.length-i0]); }
  const px=new Uint8Array(T*T*4); r.readRenderTargetPixels(RT,0,0,T,T,px); r.setRenderTarget(null); RT.dispose(); used.forEach(x=>x.dispose()); parts.forEach(p=>{ if(p.sm!==p.mesh) 0; }); r.setClearColor(cc,ca); r.toneMapping=tm; r.autoClear=true;
  await tick();
    // fewer triangles, where nobody will miss them
    const V=new Float32Array(verts),N=new Float32Array(norm),U=new Float32Array(uvs),nv=V.length/3, hi=[],lw=[]; let M=null; try{ M=this._s??=simplifier(); await M.ready; M.useExperimentalFeatures=true; }catch(e){ M=null; } const A=new Float32Array(nv*5); for(let i=0;i<nv;i++){ A.set(N.subarray(i*3,i*3+3),i*5); A[i*5+3]=U[i*2]; A[i*5+4]=U[i*2+1]; } const I=new Uint32Array(index);
    for(const [n,kind,at,c] of out.parts){ const ix=I.slice(at,at+c), go=(q,e)=>q>=1||!M?ix:M.simplifyWithAttributes(ix,V,3,A,5,[.5,.5,.5,.6,.6],null,Math.max(3,Math.floor(c/3*q)*3),e,[])[0], t=c/3, f=kind===2?Math.min(1,Math.max(.4,4500/t)):kind===3?1:n==='body'?.42:Math.min(.9,Math.max(.2,4800/t)); for(const x of go(f,.01)) hi.push(x); if(kind!==3) for(const x of go(kind===2?.3:n==='body'?.09:Math.min(.3,900/t),.06)) lw.push(x); }
    const map=new Int32Array(nv).fill(-1), order=[], re=q=>Uint16Array.from(q,i=>{ if(map[i]<0){ map[i]=order.length; order.push(i); } return map[i]; }), HI=re(hi), LO=re(lw), n=order.length; if(n>65535) throw Error('too many points'); await tick();
    const sc=2.4/32767, P=new Int16Array(n*4),NN=new Int8Array(n*4),UU=new Uint16Array(n*2),B=new Uint8Array(n*4),W=new Uint8Array(n*4); order.forEach((v,i)=>{ let t=255; for(let c=0;c<3;c++){ P[i*4+c]=clamp(Math.round(V[v*3+c]/sc),-32767,32767); NN[i*4+c]=Math.round(N[v*3+c]*127); } P[i*4+3]=kinds[v]; UU[i*2]=clamp(Math.round(U[v*2]*65535),0,65535); UU[i*2+1]=clamp(Math.round(U[v*2+1]*65535),0,65535); for(let c=3;c>=0;c--){ B[i*4+c]=bi[v*4+c]; W[i*4+c]=c?Math.round(bw[v*4+c]*255):t; t-=W[i*4+c]; } });
    // the eyes, painted flat
    { const hx=c=>{ const q=new THREE.Color(c); return [q.r,q.g,q.b].map(x=>255*Math.pow(x,1/2.2)); }, a0=hx(S.irisIn||'#5a3a22'),a1=hx(S.irisOut||'#26140a'), st=(a,b,x)=>clamp((x-a)/(b-a),0,1), [ex,ey,ew,eh]=rects.eye.map(x=>Math.round(x*T)); for(let y=0;y<eh;y++) for(let x=0;x<ew;x++){ const u=(x+.5)/ew-.5,w=(y+.5)/eh-.5,q=Math.hypot(u,w),a=Math.atan2(w,u),i=st(.128,.145,q),d=st(.040,.052,q),ray=.86+.14*Math.sin(a*23)*Math.sin(a*9+1),o=((ey+y)*T+ex+x)*4; for(let c=0;c<3;c++) px[o+c]=clamp(((a0[c]+(a1[c]-a0[c])*st(.05,.13,q))*ray*(1-i)+[222,214,206][c]*(1-.35*st(.2,.5,q))*i)*d,0,255); px[o+3]=255; } }
    // colour runs a little past every seam; outline of the hair kept apart
    const al=new Uint8ClampedArray(T*T*4), on=new Uint8Array(T*T); for(let i=0;i<T*T;i++){ on[i]=px[i*4]+px[i*4+1]+px[i*4+2]>0?1:0; const x=i%T,y=i/T|0,h=y>=T*.6&&x>=T*.4; al[i*4]=al[i*4+1]=al[i*4+2]=h?px[i*4+3]:255; al[i*4+3]=255; px[i*4+3]=255; } let edge=[]; for(let i=T;i<T*T-T;i++) if(!on[i]&&(on[i-1]||on[i+1]||on[i-T]||on[i+T])) edge.push(i); for(let it=0;it<10&&edge.length;it++){ const nx=[]; for(const i of edge){ let r=0,g=0,b=0,c=0; for(const j of [i-1,i+1,i-T,i+T,i-T-1,i-T+1,i+T-1,i+T+1]) if(on[j]===1){ r+=px[j*4];g+=px[j*4+1];b+=px[j*4+2];c++; } if(c){ px[i*4]=r/c;px[i*4+1]=g/c;px[i*4+2]=b/c; } } for(const i of edge) on[i]=1; for(const i of edge) for(const j of [i-1,i+1,i-T,i+T]) if(j>T&&j<T*T-T&&!on[j]){ on[j]=2; nx.push(j); } for(const j of nx) on[j]=0; edge=nx; }
    const pic=async d=>{ const c=document.createElement('canvas'); c.width=c.height=T; c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer),T,T),0,0); const b=await new Promise(q=>c.toBlob(q,'image/webp',.88)); return new Uint8Array(await b.arrayBuffer()); }, col=await pic(px), alp=await pic(al), Y=Yoga.body(), poses=Object.keys(Y.id), bufs=[P,NN,UU,B,W,HI,LO,Int16Array.from(Y.Q,x=>Math.round(x*32767)),Float32Array.from(Y.R),Y.J,col,alp];
    let len=0; const at=bufs.map(b=>{ const q=[len,b.byteLength]; len+=b.byteLength+(4-b.byteLength%4)%4; return q; }), hd=new TextEncoder().encode(JSON.stringify({n:name,h:Char.H,nv:n,hi:HI.length,lo:LO.length,poses,at})), hl=hd.length+(4-hd.length%4)%4, u=new Uint8Array(4+hl+len).fill(32); new DataView(u.buffer).setUint32(0,hl,true); u.set(hd,4); u.fill(0,4+hl); bufs.forEach((b,i)=>u.set(new Uint8Array(b.buffer,b.byteOffset,b.byteLength),4+hl+at[i][0])); return u; }
};

/* ============================================================
   BOOT
   ============================================================ */
(async()=>{
  const bar=$('#bar'), say=(t,p)=>{ $('#loadT').textContent=t; bar.style.width=Math.round(p*100)+'%'; };
  try{
    if(!('DecompressionStream' in self)) throw Error('This browser is too old to unpack the character. Update it and try again.');
    say('Unpacking the studio',.04); await Pack.open(); Char.catalog(); Poses.open(); Faces.open(); Irises.open(); Pack.onProgress=p=>{ bar.style.width=Math.round(4+p*76)+'%'; };
    try{ let o=JSON.parse(localStorage.getItem('atelier.current')||'null'); if(o) o=migrate(o); if(!o) Object.assign(S,PRESETS[0].s); else for(const k in o) if(k in DEF||k==='name'||k==='wild') S[k]=o[k]; EXTRA.wild=S.wild?1:0; }catch(e){}
    try{ if(localStorage.getItem('atelier.look')!=='1.4'){ if(S.quality===1) S.quality=2; localStorage.setItem('atelier.look','1.4'); } }catch(e){} // the finer picture becomes the standard once; a later choice is kept
    if(!S.name) S.name='Mara Quill';
    Char.prefetch(); await Human.init(Pack.H);
    say('Mixing skin tones',.82); await tick(); Stage.init($('#view')); await Promise.all([Skin.init(Pack.H),Stage.source(META.env.opts[S.env])]); await Char.init();
    UI.sprite=URL.createObjectURL(new Blob([await Pack.raw(Pack.H.tex.thumbs)],{type:'image/webp'}));
    say('Dressing the set',.88); await tick(); if(S.lf_job) Life.mend(S); UI.build(); UI.layout(); await Promise.all([Char.syncSlots(),Skin.ready(),S.mhPose&&Poses.ready().catch(()=>{ S.mhPose=null; }),S.expr&&Faces.ready().catch(()=>{ S.expr=null; })]); Char.geometry(); Char.skin(); Char.materials(); await Char.stage(true); UI.ready=true; Cam.go('full',true); Cam.t.th=Cam.th=.42; Cam.apply(); UI.push(); UI.hb(); Pack.onProgress=null; Pack.drop([Pack.H.base.v]);
    say('Developing',.96); await tick(); await Stage.ready([Stage.scene]); Stage.frame(); document.body.classList.add('go'); setTimeout(()=>$('#load').remove(),700); Net.start(); setTimeout(()=>Pack.tidy().then(()=>Pack.warm()),5000);
    let pt=performance.now(), avg=20, cool=2, ups=0; const loop=t=>{ requestAnimationFrame(loop); if(window.__pause||UI.shooting||document.hidden){ pt=t; return; } const raw=(t-pt)/1000, dt=clamp(raw,0,.05); pt=t;
      World.step(dt); const cam=Cam.step(dt), live=Idle.step(dt); if(World.on) World.ready();
      if(live){ const changed=cam||Stage.dirty; Stage.dirty=false; Stage.frame(changed&&!World.on?2:1); Stage.still=0;
        // keep motion smooth: trade a little resolution if the phone falls behind, and win it back when it can
        avg+=(raw*1000-avg)*.06; cool-=dt; if(cool<0&&raw<.5){ const q=UI.live; if(avg>30&&q>.55) UI.live=Math.max(.55,q-.12); else if(avg>36&&World.on){ World.ease(); cool=2.5; } else if(avg<17.5&&q<1&&ups<3){ UI.live=Math.min(1,q+.12); ups++; } if(q!==UI.live){ cool=avg>30?1.2:8; UI.layout(); } else cool=.5; } }
      else if(Stage.dirty||Stage.still<Stage.maxStill){ if(UI.live<1){ UI.live=1; UI.layout(); } Stage.dirty=false; Stage.frame(); } }; requestAnimationFrame(loop);
  }catch(e){ console.error(e); $('#loadT').textContent=e.message||'Something went wrong while loading.'; bar.style.width='0'; }
})();
window.__app={VERSION,Idle,Move,S,UI,Char,Stage,Cam,Human,Skin,Pack,Bag,Tailor,randomize,PRESETS,Mind,Mask,Prop,Poses,Glide,Faces,Floor,Irises,World,Camp,Lodge,Paths,Yoga,Cast,Fly,Sound,Life,Mates,Net,Gear,Pals,SubMesh};

