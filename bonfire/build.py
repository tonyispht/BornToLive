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
