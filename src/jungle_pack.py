"""Packs the painted jungle textures into data/ and adds them to the index. usage: jungle_pack.py <art folder> <site folder>"""
import sys,io,json,hashlib,pathlib,re
from PIL import Image
A,site=map(pathlib.Path,sys.argv[1:]); ix=site/'src/index-data.json'; H=json.loads(ix.read_text())
def w(im,q,**k): b=io.BytesIO(); im.save(b,'webp',quality=q,method=6,**k); return b.getvalue()
o=lambda n:Image.open(A/f'{n}.png'); L=o('leaves'); parts={'leaves':w(L.convert('RGB'),80),'alpha':w(L.getchannel('A').convert('RGB'),70),'relief':w(o('leaves_n').convert('RGB').resize((1024,1024),Image.LANCZOS),82),'noise':w(o('noise'),100,lossless=True)}
for n in('ground','moss','bark','rock'): parts[n]=w(o(n).convert('RGB'),78)
parts['crowns']=w(o('crowns'),86)
f=H['files']; i=next((k for k,x in enumerate(f) if x[0].startswith('jungle.')),len(f)); blob=b''; J={}
for k,b in parts.items(): J[k]=[i,len(blob),len(b)]; blob+=b+b'\0'*(-len(b)%4); print(k,len(b))
n='jungle.%s.bin'%hashlib.sha1(blob).hexdigest()[:8]
for p in (site/'data').glob('jungle.*.bin'): p.unlink()
(site/'data'/n).write_bytes(blob); f[i:i+1]=[[n,len(blob)]]; H['jungle']=J; ix.write_text(json.dumps(H,separators=(',',':'))); print(n,len(blob))
