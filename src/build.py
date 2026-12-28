#!/usr/bin/env python3
"""Builds index.html (loads data/ as needed) and born-to-live-offline.html (everything in one file)."""
import json,re,pathlib,sys,base64
root=pathlib.Path(__file__).resolve().parent.parent; src=root/'src'; rd=lambda n:(src/n).read_text(encoding='utf8')
H=rd('index-data.json'); files=json.loads(H)['files']; app=rd('app.js'); ver=re.search(r"const VERSION='([^']+)'",app)[1]
head=rd('page.html').replace('{{VERSION}}',ver).replace('{{HERO}}',base64.b64encode((src/'hero.webp').read_bytes()).decode()).replace('{{HEROW}}',base64.b64encode((src/'hero-wide.webp').read_bytes()).decode())
film=lambda f:json.dumps([f(n) for n in ('campfire-tall.mp4','campfire-wide.mp4')])
early="<script>/* the largest download starts before the rest of this page has even arrived */ window.__early={}; if(location.protocol!=='file:') for(const n of ['%s']){ let p; try{ p=caches.open('born-to-live').then(c=>c.match('data/'+n)).catch(()=>null).then(h=>h||fetch('data/'+n)); }catch(e){ p=fetch('data/'+n); } p.catch(()=>{}); __early[n]=p; }</script>"%files[0][0]
tail='<script type="application/json" id="index">'+H.replace('</','<\\/')+'</script>\n'; code='<script>'+rd('three.js')+'</script>\n<script>'+app+'</script>\n</body>\n</html>\n'
(root/'index.html').write_text(head.replace('{{EARLY}}',early).replace('{{FILM}}',film(lambda n:'data/'+n+'?'+ver))+tail+code,encoding='utf8')
AL='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ.-:+=^!/*?_~()[]{}@%$#,'; P=[a+b for a in AL for b in AL]; out=[]
for n,_ in files:
    b=(root/'data'/n).read_bytes(); assert len(b)%4==0
    for i in range(0,len(b),4):
        v=int.from_bytes(b[i:i+4],'big'); v,lo=divmod(v,7225); hi,mid=divmod(v,7225); out.append(AL[hi]+P[mid]+P[lo])
(root/'born-to-live-offline.html').write_text(head.replace('{{EARLY}}','').replace('{{FILM}}',film(lambda n:'data:video/mp4;base64,'+base64.b64encode((root/'data'/n).read_bytes()).decode()))+'<script type="text/plain" id="pack">\n'+''.join(out)+'</script>\n'+tail+code,encoding='utf8')
print(ver,(root/'index.html').stat().st_size,(root/'born-to-live-offline.html').stat().st_size)
