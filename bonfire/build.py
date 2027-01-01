#!/usr/bin/env python3
"""Builds bonfire/index.html: Born To Live's engine with the bonfire clearing (bonfire/bonfire.js) added.
A test page of its own. Nothing in index.html, miles/ or preview/ is changed by it.
Like trails/build.mjs it edits the engine's text while bundling, and stops when the text it looks for is gone."""
import json,re,pathlib,base64,sys
root=pathlib.Path(__file__).resolve().parent.parent; src=root/'src'; here=root/'bonfire'; rd=lambda n:(src/n).read_text(encoding='utf8')
H=rd('index-data.json'); files=json.loads(H)['files']; app=rd('app.js'); ver=re.search(r"const VERSION='([^']+)'",app)[1]
def swap(t,a,b):
    if t.count(a)!=1: sys.exit('bonfire build: expected this text once, found %d times: %s'%(t.count(a),a[:90]))
    return t.replace(a,b)
# plants stay out of the clearing
app=swap(app,"if(this.hole&&!/tree|coco|rock|roof|arch|thick/.test(q[0])","if(self.__bfBare&&__bfBare(q[0],q[1],q[3],s)) continue; if(this.hole&&!/tree|coco|rock|roof|arch|thick/.test(q[0])")
# the one firelight can reach further (uFireR, 1 everywhere else): a bonfire lights the whole clearing, and no light is added
E0="vec3 ember(vec3 p,vec3 N){ vec3 l=uFire.xyz-p; float q=dot(l,l); return uFire.w<=0.||q>110.?vec3(0.):vec3(1.,.40,.11)*uFire.w*max(dot(N,l)*inversesqrt(q)*.78+.22,0.)"
E1="uniform float uFireR; vec3 ember(vec3 p,vec3 N){ vec3 l=uFire.xyz-p; float q0=dot(l,l),fr=max(uFireR,1.),q=q0/(fr*fr); return uFire.w<=0.||q>110.?vec3(0.):vec3(1.,.40,.11)*uFire.w*max(dot(N,l)*inversesqrt(q0)*.78+.22,0.)"
app=swap(app,E0,E1)   # the jungle's own; the lounge and the floors below keep theirs
app=swap(app,"uFire:{value:new T.Vector4()},","uFire:{value:new T.Vector4()},uFireR:{value:1},")
# the tiki bar, HS times as wide (Beach.HS, set in bonfire.js; 1 = the engine's own)
HX='(this.HS||1)'
for x,y in [
 ("{ const h=this.hut; g.push(h.x,h.y,h.z,this.HA); const bam=[.62,.46,.22]; g.cyl(0,0,0,3.6,3.55,.16,[.42,.28,.16],1,0,32); for(let i=0;i<8;i++){ const a=i*.7854+.39,x=Math.sin(a)*3.05,z=Math.cos(a)*3.05; g.cyl(x,.1,z,.085,.075,2.75,bam,14,0,10);",
  "{ const h=this.hut,HS=this.HS||1,BG=HS>1,NP=BG?12:8; g.push(h.x,h.y,h.z,this.HA); const bam=[.62,.46,.22]; g.cyl(0,BG?-.8:0,0,3.6*HS,3.55*HS,BG?.96:.16,[.42,.28,.16],1,0,BG?52:32); for(let i=0;i<NP;i++){ const a=i*6.2832/NP+.39,x=Math.sin(a)*3.05*HS,z=Math.cos(a)*3.05*HS; g.cyl(x,.1,z,BG?.105:.085,BG?.095:.075,2.75,bam,14,0,10);"),
 ("for(const [y,r0,r1,H] of [[2.42,4.35,2.9,.95],[3.10,3.35,1.95,.95],[3.80,2.3,.95,1.0],[4.55,1.25,.10,.95]]) g.cyl(0,y,0,r0,r1,H,",
  "for(const [y,r0,r1,H] of [[2.42,4.35,2.9,.95],[3.10,3.35,1.95,.95],[3.80,2.3,.95,1.0],[4.55,1.25,.10,.95]]) g.cyl(0,2.42+(y-2.42)*(BG?1.32:1),0,r0*HS,r1*HS,H*(BG?1.32:1),"),
 ("g.cyl(0,2.40,0,4.38,4.30,.06,","g.cyl(0,2.40,0,4.38*HS,4.30*HS,.06,"),
 ("for(let i=0;i<34;i++){ const a=-2.25+i*.1364; g.cyl(Math.sin(a+Math.PI)*2.05,.16,Math.cos(a+Math.PI)*2.05,.09,.09,.95,",
  "const NC=Math.round(34*HS); for(let i=0;i<NC;i++){ const a=-2.25+i*4.5/(NC-1); g.cyl(Math.sin(a+Math.PI)*2.05*HS,.16,Math.cos(a+Math.PI)*2.05*HS,.09,.09,.95,"),
 ("for(let i=0;i<17;i++){ const a=-2.22+i*.2775; g.at(Math.sin(a+Math.PI)*2.05,1.10,Math.cos(a+Math.PI)*2.05,a+Math.PI,",
  "const NT=Math.round(17*HS); for(let i=0;i<NT;i++){ const a=-2.22+i*4.44/(NT-1); g.at(Math.sin(a+Math.PI)*2.05*HS,1.10,Math.cos(a+Math.PI)*2.05*HS,a+Math.PI,"),
 ("for(let i=0;i<6;i++){ const a=-1.55+i*.62; g.at(Math.sin(a+Math.PI)*2.75,.16,Math.cos(a+Math.PI)*2.75,a,",
  "const NS=BG?Math.round(6*HS+.4):6; for(let i=0;i<NS;i++){ const a=-1.55+i*3.1/(NS-1); g.at(Math.sin(a+Math.PI)*(2.05*HS+.7),.16,Math.cos(a+Math.PI)*(2.05*HS+.7),a,"),
 ("g.at(-1.1+i*.72,1.17,-1.72+Math.abs(i-1.5)*.22,0,q=>{","g.at(BG?Math.sin((i-1.5)*.42/HS)*(2.05*HS-.1):-1.1+i*.72,1.17,BG?-Math.cos((i-1.5)*.42/HS)*(2.05*HS-.1):-1.72+Math.abs(i-1.5)*.22,0,q=>{"),
 ("g.ball(1.3+.09*(i%3),1.22+.07*(i>2),-1.25+.08*(i%2),.055,","g.ball((1.3+.09*(i%3))*(BG?(2.05*HS-.05)/1.82:1),1.22+.07*(i>2),(-1.25+.08*(i%2))*(BG?(2.05*HS-.05)/1.82:1),.055,"),
 ("for(let i=0;i<30;i++){ const a=i*.2094,y=2.30-.10*Math.abs(Math.sin(a*4)); g.ball(Math.sin(a)*3.5,y,Math.cos(a)*3.5,.034,",
  "const NL=Math.round(30*HS); for(let i=0;i<NL;i++){ const a=i*6.2832/NL,y=2.30-.10*Math.abs(Math.sin(a*NL/7.5)); g.ball(Math.sin(a)*3.5*HS,y,Math.cos(a)*3.5*HS,.034,"),
 ("g.push(0,2.92,-4.46,0);","g.push(0,2.92,-4.46*HS,0);"),
 ("g.at(s*3.0,0,-3.9,0,q=>{ q.rod([0,-.3,0],[0,1.9,0],.03,bam,14);","g.at(s*3.0*HS,0,-3.9*HS,0,q=>{ q.rod([0,BG?-1.1:-.3,0],[0,1.9,0],.03,bam,14);"),
 ("g.at(2.5,0,-3.35,.35,q=>{ q.cyl(0,-.1,0,.26,.24,1.75,","g.at(2.5*HS,0,-3.35*HS,.35,q=>{ q.cyl(0,BG?-.9:-.1,0,.26,.24,BG?2.55:1.75,"),
 ("for(let i=0;i<8;i++){ const a=i*.7854+.39+this.HA; this.cols.push([h.x+Math.sin(a)*3.05,h.z+Math.cos(a)*3.05,.10]); }",
  "{ const HS=this.HS||1,NP=HS>1?12:8; for(let i=0;i<NP;i++){ const a=i*6.2832/NP+.39+this.HA; this.cols.push([h.x+Math.sin(a)*3.05*HS,h.z+Math.cos(a)*3.05*HS,.12]); } }"),
 ("if(d<3.5) y=Math.max(y,h.y+.16);","if(d<3.5*"+HX+") y=Math.max(y,h.y+.16);"),
 ("if(!back&&l<2.62&&l>1.5){ const R=l>2.05?2.62:1.5;","if(!back&&l<2.05*"+HX+"+.57&&l>2.05*"+HX+"-.55){ const R=l>2.05*"+HX+"?2.05*"+HX+"+.57:2.05*"+HX+"-.55;"),
 ("if(Math.hypot(p.x-h.x,p.z-h.z)<3.9) s=Town.T?.gig?.p==='beach'","if(Math.hypot(p.x-h.x,p.z-h.z)<3.9*"+HX+") s=Town.T?.gig?.p==='beach'"),
 ("float in1=smoothstep(3.6,2.6,length(q.xz))*smoothstep(3.0,2.2,q.y)*step(0.,q.y);","float in1=smoothstep(${(3.6*"+HX+").toFixed(2)},${(2.6*"+HX+").toFixed(2)},length(q.xz))*smoothstep(${(this.HS>1?4.2:3.0).toFixed(2)},2.2,q.y)*step(0.,q.y);"),
 ("p.u=Math.sin(a)*-.35; p.v=Math.cos(a)*-.35;","p.u=Math.sin(a)*-(this.HS>1?2.05*this.HS-1.0:.35); p.v=Math.cos(a)*-(this.HS>1?2.05*this.HS-1.0:.35);"),
 ("{x:h.x,z:h.z,r:4.4}","{x:h.x,z:h.z,r:4.4*"+HX+"}"),
 ("this.hut={...at(13,-13)};","this.hut={...at(this.HS>1?17:13,-13)};"),
 ("{ const a=this.at(16,-20.5);","{ const a=this.at(this.HS>1?26.5:16,this.HS>1?-22:-20.5);"),
 # the wider beach: what grows where
 ("if(this.bank(z)>.4&&u>0&&u<44&&/tree|roof|thick|arch|liana|log/.test(s)) return true;","if(this.bank(z)>.4&&u>0&&u<(this.D?this.D(z)-2:44)&&/tree|roof|thick|arch|liana|log/.test(s)) return true;"),
 ("if(this.bank(pz)>.5&&u>12&&u<34&&s<.10&&","if(this.bank(pz)>.5&&u>12&&u<(this.F?this.F(pz)+15:34)&&s<.10&&"),
]: app=swap(app,x,y)
# books of its own (bf~): what the real game saved can be read, everything written here goes to a copy
books="""<base href="../"><script>(()=>{ const P=Storage.prototype, G=P.getItem, W=P.setItem, R=P.removeItem, K=P.key, PV='bf~', NO='\\u0000gone', own=k=>/^(btl|atelier)\\./.test(k), L=window.localStorage;
  P.getItem=function(k){ k=String(k); if(this!==L||!own(k)) return G.call(this,k); const v=G.call(this,PV+k); if(v!==null) return v===NO?null:v; return G.call(this,k); };
  P.setItem=function(k,v){ k=String(k); return W.call(this,this===L&&own(k)?PV+k:k,v); };
  P.removeItem=function(k){ k=String(k); if(this!==L||!own(k)) return R.call(this,k); return G.call(this,k)===null?R.call(this,PV+k):W.call(this,PV+k,NO); };
  P.key=function(i){ const k=K.call(this,i); if(this!==L||k===null) return k; if(k.startsWith(PV)) return G.call(this,k)===NO?'~':k.slice(PV.length); return own(k)&&G.call(this,PV+k)!==null?'~':k; };
  const o=IDBFactory.prototype.open; IDBFactory.prototype.open=function(n,...a){ return o.call(this,/^btl\\./.test(n)?PV+n:n,...a); };
})();</script>"""
page=rd('page.html')
head=swap(page,'<head>','<head>'+books).replace('{{VERSION}}',ver+' bonfire').replace('{{HERO}}',base64.b64encode((src/'hero.webp').read_bytes()).decode()).replace('{{HEROW}}',base64.b64encode((src/'hero-wide.webp').read_bytes()).decode())
film=json.dumps(['data/'+n+'?'+ver for n in ('campfire-tall.mp4','campfire-wide.mp4')])
tail='<script type="application/json" id="index">'+H.replace('</','<\\/')+'</script>\n'
code='<script>'+rd('three.js')+'</script>\n<script>'+app+'</script>\n<script>'+(here/'bonfire.js').read_text(encoding='utf8')+'</script>\n</body>\n</html>\n'
(here/'index.html').write_text(head.replace('{{EARLY}}','').replace('{{FILM}}',film)+tail+code,encoding='utf8')
print('bonfire page',ver,(here/'index.html').stat().st_size)
