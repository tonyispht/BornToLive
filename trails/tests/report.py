import sys; sys.path.insert(0,'/home/claude/t')
from base import *
import base64
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for tr,w,h,touch,m in [('at',412,760,True,341.9),('cdt',1366,650,False,1500)]:
        c,g=page(b,w,h,touch,{tr+'-hike-v1':hike(tr,s=m*MI,hiked=m*MI,look=LOOKS['Ridge runner'],day=60,hour=11),tr+'-net':'0'},tr); walk(g); J=g.evaluate; g.wait_for_timeout(3000)
        got=[]; c.unroute('**/*'); c.route('**/*',lambda r:(got.append(r.request.post_data),r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body='{"id":"TEST-1"}')) if '/api/report' in r.request.url and r.request.method=='POST' and 'answers' not in r.request.url else ok(r))
        g.screenshot(path=f'rp-{tr}-real.png'); say('snap ms',J("(()=>{const t=performance.now();document.querySelector('#menuBtn').click();return Math.round(performance.now()-t)})()")); g.wait_for_timeout(500)
        J("document.querySelector('[data-mt=help]').click();document.querySelector('#menu [data-report]').click()"); g.wait_for_timeout(1200); g.screenshot(path=f'rp-{tr}-form.png')
        J("document.querySelector('#rt').value='test words';document.querySelector('[data-k=looks]').click();document.querySelector('[data-r=send]').click()"); g.wait_for_timeout(2500); q=json.loads(got[0]); print(tr,'sent',len(q['img']),q['kind'],q['info'].get('errors'),J("document.querySelector('#reportBox .done')?.innerText")); open(f'rp-{tr}.jpg','wb').write(base64.b64decode(q['img'].split(',')[1])); c.close()
    b.close()
from PIL import Image
for f in ('at','cdt'): print(Image.open(f'rp-{f}.jpg').size)
s=Image.new('RGB',(1500,1440)); s.paste(Image.open('rp-at-real.png').convert('RGB'),(0,0)); s.paste(Image.open('rp-at.jpg').resize((412,760)),(420,0)); s.paste(Image.open('rp-at-form.png').convert('RGB'),(840,0)); s.paste(Image.open('rp-cdt-real.png').convert('RGB').resize((745,355)),(0,770)); s.paste(Image.open('rp-cdt.jpg').resize((745,355)),(755,770)); s.save('rp.png')
