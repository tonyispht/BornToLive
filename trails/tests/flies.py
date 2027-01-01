from base import *
import base
# flies.py [trail] [hour]: fireflies at night
T=sys.argv[1] if len(sys.argv)>1 else 'at'; H=float(sys.argv[2]) if len(sys.argv)>2 else 22; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=30.6*MI,hiked=30*MI,look=LOOKS['Ridge runner'],day=60,hour=H,mode='peaceful'),T+'-net':'0'},T); g.on('console',lambda m:m.type in('error','warning') and 'ERR_' not in m.text and print(m.text[:700])); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    for i in range(3): g.wait_for_timeout(2500); g.screenshot(path=f'fl{i}.png',timeout=200000)
    b.close()
from PIL import Image
L=[Image.open(f'fl{i}.png').convert('RGB') for i in range(3)]; o=Image.new('RGB',(412*3,760)); [o.paste(i,(k*412,0)) for k,i in enumerate(L)]; o.save('fls.png')
