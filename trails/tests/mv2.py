from playwright.sync_api import sync_playwright
import json,sys,time,copy
T0=time.time(); say=lambda *a:print(round(time.time()-T0),*a,flush=True)
ARGS=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--no-sandbox']
ok=lambda r: r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith(('data:','blob:')) else r.abort()
R='http://127.0.0.1:8132/'; MI=1609.344; D={'at':'AppalachianTrail','pct':'PCT','cdt':'CDT','ft':'FloridaTrail'}
LOOKS=dict(json.load(open('looks.json'))); ONLY=sys.argv[1:]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    try: BASE=json.load(open('bases.json'))
    except Exception:
        BASE={}
        for i,d in D.items():
            c=b.new_context(viewport={'width':412,'height':760}); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(200000); g.goto(R+d+'/classic/?q=low'); g.wait_for_function("window.__booted"); g.wait_for_timeout(1500); g.evaluate(f"localStorage.setItem('{i}-net','0')"); g.evaluate("document.querySelector('#goPeace').click()"); g.wait_for_timeout(1500)
            g.evaluate("[...document.querySelectorAll('button')].find(b=>/Start hiking/.test(b.textContent)&&b.offsetParent)?.click()"); g.wait_for_timeout(5000); BASE[i]=g.evaluate(f"localStorage.getItem('{i}-hike-v1')"); say('base',i,len(BASE[i] or '')); c.close()
        json.dump(BASE,open('bases.json','w'))
    def hike(i,**k): v=json.loads(BASE[i]); v['S'].update({'name':'Maple','mode':'challenge','cid':'cid-'+i,**k}); return json.dumps(v)
    def case(n,page,keep,enter=True,extra=None):
        if ONLY and n[0] not in ONLY: return
        say('=====',n); c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.on('console',lambda m:print('LOG',m.text[:200],flush=True) if m.type=='error' and 'load' not in m.text and 'fetch' not in m.text else None)
        g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
        g.goto(R+D[page]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); g.screenshot(path='mvc'+n[0]+'.png'); g.wait_for_function("document.querySelector('#lineup')") if keep else g.wait_for_timeout(5000); g.wait_for_timeout(3500)
        say('fire' if g.evaluate("!!document.querySelector('#lineup')") else 'creator','| sheet:',g.evaluate("document.querySelector('#sheet').open?document.querySelector('#sheet').innerText.replace(/\\n+/g,' | ').slice(0,190):'none'"))
        say('characters',g.evaluate("JSON.stringify(__app.UI.store().map(c=>[c.n,c.id===__app.Lives.who,__btl.hikeOf(c)&&[__btl.hikeOf(c).id,+__btl.hikeOf(c).mi.toFixed(1),__btl.hikeOf(c).style,__btl.hikeOf(c).more]]))"))
        say('untouched:',g.evaluate("o=>Object.keys(o).filter(k=>localStorage.getItem(k)!==o[k]).join()||'all'",{k:v for k,v in keep.items() if not k.startswith('btl.')}))
        if extra: extra(g)
        if enter:
            g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(9000)
            say('on',g.evaluate("__btl.on"),g.evaluate("JSON.stringify([document.querySelector('#mile')?.innerText.replace(/\\n+/g,' '),...(document.querySelector('#right')?.innerText.split('\\n').slice(0,3)||[]),document.querySelector('#visitBar')?.innerText])"))
            g.evaluate("__btl.trail.save()"); i=g.evaluate("__btl.on"); a=json.loads(g.evaluate(f"localStorage.getItem('{i}-hike-v1')"))['S']; o=json.loads(keep[i+'-hike-v1'])['S'] if i+'-hike-v1' in keep else {}
            say('same?',{k:(a.get(k)==o.get(k)) for k in ('name','mode','type','route','cid','day','start','cash','visit','sect','secA','secB') if k in o},'mi',round(a['s']/MI,2),round(o.get('s',0)/MI,2),'hiked',round(a['hiked']),round(o.get('hiked',0)),'old look',a.get('look0')==o.get('look'),'other hikes same',g.evaluate("o=>Object.keys(o).filter(k=>localStorage.getItem(k)!==o[k]).join()",{k:v for k,v in keep.items() if k.endswith('hike-v1') and not k.startswith(i)}) or 'yes')
        c.close()
    L=LOOKS['Ridge runner']; three={'at-hike-v1':hike('at',s=800*MI,hiked=802*MI,look=L,day=50),'pct-hike-v1':hike('pct',s=2300*MI,hiked=353*MI,route='sobo',look=L,day=22,type='fkt'),'ft-hike-v1':hike('ft',s=40*MI,hiked=40*MI,look=L,mode='peaceful'),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'trails-link':json.dumps({'k':'k'*32,'at':1})}
    case('A three hikes, southbound FKT, linked; opens PCT','pct',three)
    def vis(i):
        v=json.loads(hike(i,s=300*MI,hiked=300*MI,look=L)); S=v['S']; back={k:x for k,x in S.items() if k not in('journal','logs')}; S['visit']={'back':json.dumps(back),'notes':0,'who':'Knife Edge','key':'','scout':1}; S['s']=900*MI; S['mode']='peaceful'; return json.dumps(v)
    case('B left while scouting, CDT','cdt',{'cdt-hike-v1':vis('cdt')})
    case('C new player','ft',{},enter=False)
    case('D shared hiker, no hike yet on any trail','cdt',{'trails-hiker':json.dumps({'look':LOOKS['Long beard'],'name':'Fog','from':'at','t':5})},enter=False)
    btl={'btl.town':json.dumps({'money':777,'hrs':50}),'btl.jungle':'{}','btl.who':'cold1','btl.lives':'1','btl.v1':'x'}
    pv={'pv~btl.hike':json.dumps({'v':1,'own':{'poles':['alu']},'last':'at'}),'at-hike-v1-btl':hike('at',s=10*MI,hiked=10*MI,look=L,name='Tester')}
    def two(g): say('life put away:',g.evaluate("Object.keys(localStorage).filter(k=>/life|town/.test(k)).join()"))
    case('E test-version hike on this device beside the real one','at',{'at-hike-v1':hike('at',s=125*MI,hiked=125*MI,look=L),**pv},extra=two)
    b.close()
