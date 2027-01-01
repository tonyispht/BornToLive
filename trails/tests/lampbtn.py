from base import *
# lampbtn.py: the headlamp button is a 44 px square and covers none of its neighbours, upright and on its side; walks through its four settings
K='a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,412,900,True,{'at-hike-v1':hike('at',s=3*MI,hiked=3*MI,look=LOOKS['Ridge runner'],day=4,hour=1),'at-net':'0','adminKey':'test','at-dev':K},'at'); walk(g); J=g.evaluate; g.wait_for_timeout(4000)
    for W,H,n in [(412,900,'up'),(926,420,'side')]:
        g.set_viewport_size({'width':W,'height':H}); g.wait_for_timeout(5000)
        print(n,J("""()=>{const B=document.querySelector('#lampBtn'),a=B.getBoundingClientRect(),hit=[];document.querySelectorAll('button,#right,#mile,#next,#chips').forEach(e=>{if(e===B||B.contains(e))return;const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(!r.width||s.visibility==='hidden'||s.opacity==='0')return;if(r.left<a.right&&r.right>a.left&&r.top<a.bottom&&r.bottom>a.top)hit.push(e.id||e.textContent)});return [B.className,B.textContent,a.x|0,a.y|0,a.width,a.height,hit]}"""))
        g.screenshot(path=f'lamp-{n}.png',timeout=120000)
    for i in range(4): J("document.querySelector('#lampBtn').click()"); g.wait_for_timeout(400); print(J("[document.querySelector('#lampBtn').textContent,document.querySelector('#lampBtn').getAttribute('aria-label')]")); g.locator('#lampBtn').screenshot(path=f'lb{i}.png',timeout=60000)
    b.close()
from PIL import Image
a=Image.open('lamp-up.png').convert('RGB'); s=Image.open('lamp-side.png').convert('RGB'); o=Image.new('RGB',(a.width+s.width,a.height)); o.paste(a,(0,0)); o.paste(s,(a.width,0))
for i in range(4): m=Image.open(f'lb{i}.png').convert('RGB'); o.paste(m.resize((m.width*3,m.height*3)),(a.width+20+i*m.width*3+i*10,s.height+40))
o.save('lamp.png')
