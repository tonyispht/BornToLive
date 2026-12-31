from base import *
import base,re,sys
# badge.py [trail]: counting problem reports and the badge of honor, with made-up servers. Nothing leaves this machine
T=sys.argv[1] if len(sys.argv)>1 else 'at'; N={'ai-showcase-api':8,'pacific-crest-trail':3,'continental-divide-trail':1,'florida-trail':0}
ok0=ok
def r2(r):
    u=r.request.url
    if re.search('8132/(AppalachianTrail|PCT|CDT|FloridaTrail)/[?]',u): return r.fulfill(path='/home/claude/serve2/BornToLive/miles/index.html',content_type='text/html')
    
    m=re.search('https://([a-z-]+).tonyispht.workers.dev/api/report/answers',u)
    if m: return r.fulfill(json={**({} if len(sys.argv)>2 else {'total':N[m[1]]}),'rows':[{'id':1,'label':'AT-1','at':1,'text':'hi','state':'open','reply':'','seen':0}]},headers={'access-control-allow-origin':'*'})
    ok0(r)
base.ok=r2
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']; keep={T+'-hike-v1':hike(T,s=0.6*MI,hiked=0.6*MI,look=L,day=1,hour=11),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':T,'t':5}),T+'-net':'0','trails-donor':json.dumps({'k':'a'*48,'b':1,'t':9e15})}
    for k in ('at','pct','cdt','ft'): keep[k+'-visitor']='0123456789abcdef-'+k
    c,g=page(b,412,820,True,keep,T); walk(g)
    op="document.querySelector('[data-report]').click()"
    g.evaluate(op); g.wait_for_timeout(3500); print('line:',g.evaluate("document.querySelector('.stwd')?.innerText"),'|',g.evaluate("localStorage['trails-reports']")); g.screenshot(path='badge-line.png'); g.evaluate("document.querySelector('[data-r=x]').click()")
    N['ai-showcase-api']=17; g.wait_for_timeout(61000); g.evaluate(op); g.wait_for_timeout(4000); print('line:',g.evaluate("document.querySelector('.stwd')?.innerText")); print('party while the page is open:',g.evaluate("!!document.querySelector('#stwBox')")); g.evaluate("document.querySelector('[data-r=x]').click()"); g.wait_for_timeout(5000); print('party after:',g.evaluate("document.querySelector('#stwBox')?.innerText")); g.screenshot(path='badge-party.png'); g.evaluate("document.querySelector('#stwBox button')?.click()")
    print('patches',g.evaluate("(()=>{const L=[];let s=__btl.foot.active?.G||__btl.app.Stage.char;while(s.parent)s=s.parent;s.traverse(o=>/-patch$/.test(o.name)&&L.push([o.name,o.userData.at.map(v=>+v.toFixed(3))]));return L})()"))
    g.evaluate("[...document.querySelectorAll('body>*')].forEach(e=>{if(e.tagName!='CANVAS')e.style.visibility='hidden'})"); g.mouse.move(200,300)
    for _ in range(12): g.mouse.wheel(0,-300); g.wait_for_timeout(150)
    g.wait_for_timeout(9000); g.screenshot(path='badge-pack.png'); g.evaluate("[...document.querySelectorAll('body>*')].forEach(e=>e.style.visibility='')"); g.evaluate("document.querySelector('#statsBtn').click()"); g.wait_for_timeout(2500); g.evaluate("document.querySelector('#mapStats').click()"); g.wait_for_timeout(1500); print('stats:',g.evaluate("(document.querySelector('#statsBox').textContent.match(/.{0,4}(Badge of Honor|Problem reports).{0,40}/)||[])[0]")); b.close()
