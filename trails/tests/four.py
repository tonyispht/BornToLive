from base import *
import threading
# four.py [w h]: the owner's four views with made-up players on a made-up server (two on the AT, one each on the PCT and the Florida Trail)
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (412,860)
L=list(LOOKS.items()); P={'appalachian-trail':{'aaaa1111':['Juniper',30*MI],'aaaa2222':['Moss',900*MI]},'pacific-crest-trail':{'bbbb1111':['Switchback',700*MI]},'continental-divide-trail':{},'florida-trail':{'dddd1111':['Gator Bait',300*MI]}}
bad=[]; t0=time.time(); pos=lambda q:round(q[1]+(time.time()-t0)*1.2); said=[]
def sock(ws):
    w=ws.url.split('//')[1].split('.')[0]; pl=P[w]; row=lambda i:[i,pl[i][0],pos(pl[i]),1,1.2,0,0,'',0,0,1,0]
    def msg(m):
        m=json.loads(m); said.append((w,m['t'],m.get('z') or m.get('f') or m.get('name')))
        if m['t']=='hi':
            if not m.get('z'): bad.append(('seen by players!',w,str(m)[:120]))
            ws.send(json.dumps({'t':'w','id':'zzzz'})); ws.send(json.dumps({'t':'r','p':[row(i) for i in pl]}))
        if m['t']=='p': ws.send(json.dumps({'t':'r','p':[row(i) for i in pl]})) if m.get('f')=='none' else ws.send(json.dumps({'t':'p','p':[row(i) for i in pl]}))
        if m['t']=='need': ws.send(json.dumps({'t':'l','id':m['id'],'look':L[sum(map(ord,m['id']))%len(L)][1]}))
    ws.on_message(msg)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS+['--enable-precise-memory-info']); c=b.new_context(viewport={'width':W,'height':H},has_touch=True,service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '&pane=' in r.request.url else r.fulfill(body=open('/home/claude/AppalachianTrail/four/index.html').read().replace('touch?512:1024','64'),content_type='text/html') if r.request.url.endswith('/four/') else ok(r)); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); c.route_web_socket('**/room',sock); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],(e.stack or '')[:400],flush=True))
    keep={'at-hike-v1':hike('at',s=30.6*MI,hiked=60*MI,look=LOOKS['Ridge runner'],day=9,hour=11),'adminKey':'test','at-net':'1'}; g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/four/')
    st=lambda:g.evaluate("V.map(v=>[v.who,v.state,v.e.querySelector('.tag').innerText.replace(/\\n/g,' | '),v.f?.contentWindow.__pane?.api?.who()?.shown])")
    last=''
    while time.time()-T0<400:
        q=st(); k=str([x[:2] for x in q]); 
        if k!=last: last=k; say(q)
        if all(x[1]=='on' for x in q): break
        g.wait_for_timeout(3000)
    g.wait_for_timeout(9000); say(st()); g.screenshot(path='four1.png',timeout=120000); print('MB',g.evaluate("[performance.memory.usedJSHeapSize/1e6|0,...V.map(v=>v.f?.contentWindow.__btl?.renderer?.info.memory)]"))
    print('views',g.evaluate('count'),g.evaluate("$('#say').textContent"))
    P['pacific-crest-trail'].clear(); P['appalachian-trail']['aaaa3333']=['Late Start',1200*MI]; g.evaluate("big(V[0])"); g.wait_for_timeout(20000); say(st()); g.screenshot(path='four2.png',timeout=120000); print('kept',g.evaluate("Object.keys(localStorage).sort().map(k=>k+':'+localStorage.getItem(k).length)"),'same hike',g.evaluate("localStorage.getItem('at-hike-v1')")==keep['at-hike-v1']); print('bad',bad,'sent',sorted(set(said))); b.close()
