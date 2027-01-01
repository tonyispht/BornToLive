from base import *
# victim.py: a player at whom the owner throws six animals, four times, and sends them away: the line to the shared trail and the game both hold
closed=[]; W={}
def sock(ws):
    W['ws']=ws
    def msg(m):
        m=json.loads(m); W.setdefault('n',[]).append(m['t'])
        if m['t']=='hi': ws.send(json.dumps({'t':'w','id':'me000000','name':'Maple'})); ws.send(json.dumps({'t':'r','p':[]}))
    ws.on_message(msg); ws.on_close(lambda c,r:closed.append((c,r)))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',ok); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); c.route_web_socket('**/room',sock); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],flush=True)); g.on('crash',lambda *a:print('CRASH'))
    S0=109*MI; g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{'at-hike-v1':hike('at',s=S0,hiked=S0,look=LOOKS['Ridge runner'],day=9,hour=11),'at-net':'1'}); g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(4000); say('joined',W.get('n'))
    T=[['bear','cub','cub'],['george','midnight','pumpkin','george','midnight','pumpkin'],['raven','golden','peregrine','eagle','vulture','osprey'],['ratsnake','greensnake','bullfrog','treefrog','toad','moose'],['lab','collie','buck','doe','fawn','nosuch']]
    for k,L in enumerate(T):
        for j in range(8): W['ws'].send(json.dumps({'t':'p','p':[[f'ab12cd-{k*10+i}','',round(S0+4+i*3-j*.4,1),1,.8,0,0,x,(-1)**i*(1.5+i*.4),.4] for i,x in enumerate(L)]})); g.wait_for_timeout(1200)
        if k==0: g.screenshot(path='vic.png',timeout=120000)
        for i in range(len(L)): W['ws'].send(json.dumps({'t':'x','id':f'ab12cd-{k*10+i}'}))
        say(L,'alive',g.evaluate("!!__btl.trail.S().s"),'closed',closed)
    b.close()
