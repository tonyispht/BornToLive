from playwright.sync_api import sync_playwright
from PIL import Image
import base64,io,sys,pathlib
# Owner's rule (2027-01-01): every ad picture carries the version of the game it was made for, so the Trailhead and everyone who sees it knows which update it belongs to.
# The number is the live build's (miles/version.txt), or the first argument: python3 ads.py v2027.01.01.2009
VER=(sys.argv[1] if len(sys.argv)>1 else (pathlib.Path(__file__).resolve().parents[2]/'miles'/'version.txt').read_text().split()[0])
VER=VER if VER.startswith('v') else 'v'+VER
NAME=f'Miles From Home <span class="ver">{VER}</span>'
def b(im):
    f=io.BytesIO(); im.convert('RGB').save(f,'JPEG',quality=93); return 'data:image/jpeg;base64,'+base64.b64encode(f.getvalue()).decode()
O=lambda f:Image.open(f)
def crop(f,x,y,w,h): return O(f).crop((x,y,x+w,y+h))
fig=base64.b64encode(open('fig.woff2','rb').read()).decode() if __import__('os').path.exists('fig.woff2') else ''
CSS=(f'@font-face{{font-family:Figtree;src:url(data:font/woff2;base64,{fig});font-weight:300 900}}' if fig else '')+'''body{margin:0;width:1080px;height:1350px;position:relative;overflow:hidden;font-family:Figtree,Arial,sans-serif;color:#fff;background:#0b0d10}img{position:absolute;object-fit:cover}.v{position:absolute;inset:auto 0 0 0;height:600px;background:linear-gradient(#06090c00,#06090cf0 60%)}.t{position:absolute;left:72px;right:72px;bottom:64px}h1{font-size:86px;line-height:1.02;margin:0 0 18px;letter-spacing:-2px;text-wrap:balance}p{text-wrap:balance;font-size:35px;line-height:1.32;margin:0 0 30px;color:#f0ebe6}.n{font-size:31px;font-weight:700;color:#ffb39d}.ver{font-weight:600;color:#f0ebe6;opacity:.82;margin-left:14px;padding-left:16px;border-left:2px solid #ffffff55}.l{position:absolute;font-size:30px;font-weight:700;padding:10px 22px;border-radius:30px;background:#0b0d10c8}'''
im=lambda i,x,y,w,h,pos='50% 50%':f'<img src="{b(i)}" style="left:{x}px;top:{y}px;width:{w}px;height:{h}px;object-position:{pos}">'
txt=lambda h,p:f'<div class="v"></div><div class="t"><h1>{h}</h1><p>{p}</p><div class="n">{NAME}</div></div>'
A={
'ad_big_update':im(O('sh_walk.png'),0,0,1080,1350)+txt('The biggest update yet','Your trail game has become Miles From Home. Same hike, same gear, same miles, in a world with far more life in it'),
'ad_go_home':im(crop('hm_room0.png',160,110,438,690),0,0,537,846)+im(crop('hm_shop1.png',120,110,438,690),543,0,537,846)+'<div style="position:absolute;inset:auto 0 0 0;height:504px;background:#0b0d10"></div>'+f'<div class="t"><h1>Go home. Work. Gear up.</h1><p>Take a job, save your pay, and buy a better tent for the miles ahead. Your hike waits where you left it</p><div class="n">{NAME}</div></div>',
'ad_from_scratch':im(crop('sh_scr.png',150,190,928,1160),0,0,1080,1350)+txt('Start with nothing','From Scratch is the hardest hike there is. No pack, no tent, no poles. Every piece of gear is one you earned or found'),
'ad_your_hiker':im(O('life-adc.png'),0,0,1080,1350,'50% 60%')+f'<div style="position:absolute;right:44px;top:40px;width:186px;height:262px;border:5px solid #fff;border-radius:18px;overflow:hidden;box-shadow:0 14px 40px #000a">{im(crop("sh_old.png",380,540,340,484),0,0,186,262)}</div><div class="l" style="right:76px;top:278px;font-size:25px;background:#fff;color:#1c1c1f">Before</div>'+txt('Anyone you can imagine','Body, face, hair, beards, tattoos and more than a hundred clothes in any color. Your old hiker comes along, ready to be reshaped'),
'ad_friends':im(O('sh_stop.png').crop((240,300,1040,1300)),0,-40,1080,1350)+txt('Nobody hikes alone','Make your friends and family, and take up to four of them along. They walk with you and sit by your fire'),
}
with sync_playwright() as p:
    B=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); g=B.new_page(viewport={'width':1080,'height':1350})
    for n,h in A.items(): g.set_content(f'<style>{CSS}</style>{h}'); g.wait_for_timeout(500); g.screenshot(path=n+'.png')
o=Image.new('RGB',(432*5,540))
for i,n in enumerate(A): o.paste(O(n+'.png').convert('RGB').resize((432,540)),(432*i,0))
o.save('jl.png')
