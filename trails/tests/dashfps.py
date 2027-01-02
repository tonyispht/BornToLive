from base import *
# dashfps.py: the all-trails dashboard shows every player's average frames a second (owner 2027-01-02): a list with the slowest first, and a line on the player's card. A pretend server.
now=int(time.time()*1000); rows=[{'cid':'c%d'%i,'name':n,'mile':m,'days':9,'hrs':200,'mode':'challenge','route':'nobo','type':'hiker','finished':0,'hidden':0,'removed':0,'first_at':now-9e8,'updated_at':now-i*3.6e6,'stats':json.dumps({'hiked':m,**({'fps':f} if f else {})})} for i,(n,m,f) in enumerate([('Maple',812.4,58),('Slowpoke',120.5,19),('Fern',44.1,33.4),('Old Build',300.2,0)])]
def api(r):
    u=r.request.url
    if '127.0.0.1' in u: return r.continue_()
    if 'workers.dev' not in u: return r.abort()
    p=u.split('/api/')[1].split('?')[0]; out=None
    if p=='admin/dashboard': out={'now':now,'today':0,'online':[],'peak':0,'series':[0]*24,'step':3600000,'spans':{k:{'sessions':0,'players':0,'avg_ms':0,'max_ms':0} for k in ('today','week','month','all')},'kinds':{},'days':[],'progress':[],'devices':{},'quality':{},'modes':{},'chars':{'total':0},'starts':{},'marks':{},'recent':[],'visits':{'today':0,'total':0,'days':[]}}
    elif p=='admin/board': out={'rows':rows if 'ai-showcase' in u else []}
    elif p=='admin/reports': out={'open':0,'rows':[]}
    elif p=='admin/pulse': out={'online':0,'visits':0,'latest':0,'fresh':0}
    if out is None: return r.fulfill(status=503,json={'error':'not here'},headers={'Access-Control-Allow-Origin':'*'})
    r.fulfill(json=out,headers={'Access-Control-Allow-Origin':'*'})
bad=[]
def need(name,v,want=True): print(('ok   ' if v==want else 'FAIL ')+name,'' if v==want else f'{v!r}, wanted {want!r}',flush=True); v==want or bad.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':820}); c.route('**/*',api); g=c.new_page(); g.on('pageerror',lambda e:print('(the pretend server is incomplete:',str(e)[:80],')')); g.goto(R+'PCT/news.json'); g.goto(R+'AppalachianTrail/all-trails.html'); g.wait_for_timeout(3000)
    J=g.evaluate; g.fill('#gateKey','x'); J("document.querySelector('#gate').requestSubmit()"); g.wait_for_selector('#frames table',timeout=90000); t=g.inner_text('#frames'); print(t)
    L=J("[...document.querySelectorAll('#frames tbody tr')].map(r=>[r.querySelector('.name').textContent,r.children[1].textContent.trim()])"); need('slowest first, players without a number left out',L,[['Slowpoke','19'],['Fern','33'],['Maple','58']]); need('the average of all',('37' in t) and 'on average' in t)
    J("document.querySelector('#frames').scrollIntoView()"); g.screenshot(path='dashfps.png'); g.click('#frames .name'); g.wait_for_timeout(800); w=g.inner_text('#who'); need("on the player's card",'Frames a second, on average' in w and '19' in w); g.screenshot(path='dashfps2.png'); b.close()
print('dashfps','FAILED: '+', '.join(bad) if bad else 'all ok'); sys.exit(1 if bad else 0)
