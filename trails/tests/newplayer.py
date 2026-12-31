import sys; sys.path.insert(0,'/home/claude/t')
from base import *
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    c,g=page(b,412,800,True,{}); J=g.evaluate; g.evaluate("localStorage.clear()"); g.reload(); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(4000)
    I="(()=>{const S=__app.S;return JSON.stringify([S.name,S.sex,S.ht,S.hair,S.beard,S.hat,S.top,S.tatType,S['l-upperarm-muscle'],S['l-upperarm-muscle#r'],__app.UI.borrowed(S.name),__app.Cast.list().map(c=>c.n)])})()"
    say('new device',J(I)); g.screenshot(path='nw0.png'); say(J("document.querySelector('#sheet').innerText.replace(/\\n+/g,' | ').slice(0,300)"))
    J("(()=>{const i=document.querySelector('#sheet .namer input');i.value='Maple';i.oninput();i.form.requestSubmit()})()"); g.wait_for_timeout(9000); g.screenshot(path='nw1.png'); say('named',J(I),J("localStorage.getItem('btl.named')")); J("__app.S.hat=null"); say('changed hat',J("__app.Cast.list().map(c=>c.n).join()")); c.close()
    c,g=page(b,412,800,True,{'at-hike-v1':hike('at',s=800*MI,hiked=802*MI,look=LOOKS['Ridge runner'],day=50),'trails-hiker':json.dumps({'look':LOOKS['Ridge runner'],'name':'Maple','from':'at','t':5})}); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(5000); say('moved over',g.evaluate(I),LOOKS['Ridge runner'].get('beard'),LOOKS['Ridge runner'].get('hair')); g.screenshot(path='nw2.png')
    b.close()
from PIL import Image
s=Image.new('RGB',(1236,800)); [s.paste(Image.open(f'nw{i}.png').convert('RGB'),(i*412,0)) for i in range(3)]; s.save('z.png')
