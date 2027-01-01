from base import *
# slow.py <trail> <mile just before an overlook>: the check list, what it keeps, and the walk dropping from 4x to 1x at the overlook only when it is asked for
T,M=sys.argv[1],float(sys.argv[2]); js=open(f'/home/claude/dev/BornToLive/miles/{T}.js').read().replace('window.__booted = true;','window.__booted = true; window.__T = { get s(){ return slow; }, get pace(){ return paceNow(); }, get S(){ return __btl.trail.S(); } };')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',lambda r:r.fulfill(body=js,content_type='text/javascript') if f'/{T}.js' in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True)); J=g.evaluate
    h=json.loads(hike(T,s=M*MI,hiked=M*MI,look=LOOKS['Ridge runner'],day=9,hour=11,mode='peaceful')); h['cfg']['pace']=4; g.goto(R+'PCT/news.json'); J("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':json.dumps(h),'at-net':'0'}); g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g)
    J("document.querySelector('#menuBtn').click()"); g.wait_for_timeout(800); J("[...document.querySelectorAll('#menu .mTabs button')].find(e=>/Screen/.test(e.textContent)).click()"); g.wait_for_timeout(700); g.screenshot(path='slow0.png',timeout=120000); print('under',J("document.querySelector('#menu .mTabs .on,#menu .mTabs [aria-selected=true]')?.textContent"),J("!!document.querySelector('#sightBtn').offsetParent")); print('menu scrolls',J("(()=>{const m=document.querySelector('#menu');return m.scrollHeight>m.clientHeight+1})()"))
    J("document.querySelector('#sightBtn').click()"); g.wait_for_timeout(600)
    def ride(n,lab):
        J("document.querySelector('#anyBox [data-close]')?.click()"); J(f"__T.S.s={M*MI}"); g.wait_for_timeout(1500); J("!/Stop/.test(document.querySelector('#walk').textContent)&&document.querySelector('#walk').click()"); L=[]
        for i in range(n): g.wait_for_timeout(700); L.append((round(J("__T.S.s")-M*MI),J("__T.pace")))
        J("/Stop/.test(document.querySelector('#walk').textContent)&&document.querySelector('#walk').click()"); say(lab,L)
    if len(sys.argv)>3: b.close(); sys.exit()
    ride(25,'nothing checked'); J("document.querySelector('#menuBtn').click()"); J("document.querySelector('#sightBtn').click()"); J("document.querySelector('[data-see=view]').click()"); J("document.querySelector('[data-see=snake]').click()"); g.wait_for_timeout(400); g.screenshot(path='slow1.png',timeout=120000); print('box scrolls',J("(()=>{const m=document.querySelector('#anyBox');return m.scrollHeight>m.clientHeight+1})()"),J("document.querySelector('#sightBtn').textContent"))
    ride(40,'overlooks checked'); print('kept',J(f"JSON.stringify(JSON.parse(localStorage.getItem('{T}-hike-v1')).cfg.see)")); b.close()
from PIL import Image
o=Image.new('RGB',(824,760)); [o.paste(Image.open(f'slow{i}.png').convert('RGB'),(412*i,0)) for i in (0,1)]; o.save('slow.png')
