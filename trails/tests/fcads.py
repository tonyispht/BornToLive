from playwright.sync_api import sync_playwright
from PIL import Image
import base64,io,sys,pathlib,os
# fcads.py [version]: the ad pictures of the update for AT-65 and AT-66 (forecast, food that is good cold, asking hikers for food), 1080x1350 each,
# from the pictures adshots.py takes (ash_forecast.png, ash_meal.png, ash_share.png). Same look as ads.py.
# Owner's rule (2027-01-01): every ad picture carries the version of the game it was made for. The number is the live build's (miles/version.txt), or the first argument.
V=pathlib.Path('/home/claude/BornToLive/miles/version.txt')
VER=(sys.argv[1] if len(sys.argv)>1 else V.read_text().split()[0]); VER=VER if VER.startswith('v') else 'v'+VER
NAME=f'Miles From Home <span class="ver">{VER}</span>'
def b(im):
    f=io.BytesIO(); im.convert('RGB').save(f,'JPEG',quality=94); return 'data:image/jpeg;base64,'+base64.b64encode(f.getvalue()).decode()
O=lambda f:Image.open(f)
fig=base64.b64encode(open('fig.woff2','rb').read()).decode() if os.path.exists('fig.woff2') else ''
CSS=(f'@font-face{{font-family:Figtree;src:url(data:font/woff2;base64,{fig});font-weight:300 900}}' if fig else '')+'''body{margin:0;width:1080px;height:1350px;position:relative;overflow:hidden;font-family:Figtree,Arial,sans-serif;color:#fff;background:#0b0d10}img{position:absolute;object-fit:cover}
.v{position:absolute;inset:auto 0 0 0;height:600px;background:linear-gradient(#06090c00,#06090cf0 60%)}.t{position:absolute;left:72px;right:72px;bottom:64px}
.v2{position:absolute;inset:auto 0 0 0;height:292px;background:linear-gradient(#06090c00,#06090cfd 8%)}
.vt{position:absolute;inset:0 0 auto 0;height:560px;background:linear-gradient(#06090cf2 48%,#06090c00)}.tt{position:absolute;left:72px;right:72px;top:60px}
h1{font-size:86px;line-height:1.02;margin:0 0 18px;letter-spacing:-2px;text-wrap:balance}p{text-wrap:balance;font-size:35px;line-height:1.32;margin:0 0 30px;color:#f0ebe6}.tt p{margin-bottom:22px}
.n{font-size:31px;font-weight:700;color:#ffb39d}.ver{font-weight:600;color:#f0ebe6;opacity:.82;margin-left:14px;padding-left:16px;border-left:2px solid #ffffff55}'''
im=lambda i,x,y,w,h,pos='50% 50%':f'<img src="{b(i)}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;object-position:{pos}">'
low=lambda h,p:f'<div class="v"></div><div class="t"><h1>{h}</h1><p>{p}</p><div class="n">{NAME}</div></div>'
under=lambda h,p:f'<div class="v2"></div><div class="t"><h1>{h}</h1><p>{p}</p><div class="n">{NAME}</div></div>'      # below a card that ends at 78% of the picture: a short shade, one line of words
top=lambda h,p:f'<div class="vt"></div><div class="tt"><h1>{h}</h1><p>{p}</p><div class="n">{NAME}</div></div>'
A={
'ad_forecast':('ash_forecast.png',under,'Check the forecast','Tap the weather. Plan your next three days'),
'ad_coldsoak':('ash_meal.png',top,'Supper without a stove','Instant mashed potatoes with Spam and protein bars are in every store now. As good cold as cooked'),
'ad_share':('ash_share.png',top,'Out of food? Ask','Bag nearly empty at a shelter? The hikers there share what they can spare. Nobody dies out here'),
}
made=[]
with sync_playwright() as p:
    B=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); g=B.new_page(viewport={'width':1080,'height':1350})
    for n,(f,put,h,t) in A.items():
        if not os.path.exists(f): print('no picture yet:',f); continue
        g.set_content(f'<style>{CSS}</style>{im(O(f),0,0,1080,1350)}{put(h,t)}'); g.wait_for_timeout(500); g.screenshot(path=n+'.png'); made.append(n); print(n+'.png',VER)
    B.close()
if made:
    o=Image.new('RGB',(432*len(made),540))
    for i,n in enumerate(made): o.paste(O(n+'.png').convert('RGB').resize((432,540)),(432*i,0))
    o.save('fcads_all.png'); print('fcads_all.png')
