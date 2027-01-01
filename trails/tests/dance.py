from base import *
# dance.py <trail> [w h]: the dance button: all moves one after another, seen from the front; stop; walking; the line to other players; and a neighbour who dances
T=sys.argv[1]; W,H=(int(sys.argv[2]),int(sys.argv[3])) if len(sys.argv)>3 else (412,760); sent=[]; WS={}; S0=109.638*MI if T=='at' else 300*MI
def sock(ws):
    WS['w']=ws
    def msg(m):
        m=json.loads(m); m['t']=='p' and sent.append(m.get('st'))
        if m['t']=='hi': ws.send(json.dumps({'t':'w','id':'me000000','name':'Maple'})); ws.send(json.dumps({'t':'r','p':[['nb000000','Juniper',S0+5,-1,0,4,0]]}))
        if m['t']=='need': ws.send(json.dumps({'t':'l','id':m['id'],'look':list(LOOKS.values())[1]}))
    ws.on_message(msg)
src=open('/home/claude/dev/BornToLive/miles/index.html').read()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':W,'height':H},has_touch=True,service_workers='block'); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); c.route('**/*',lambda r:r.fulfill(body=src,content_type='text/html') if r.request.url.split('?')[0].endswith(D[T]+'/') else ok(r)); c.route_web_socket('**/room',sock); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:300],(e.stack or '')[:300],flush=True)); J=g.evaluate
    g.goto(R+'PCT/news.json'); J("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=S0,hiked=S0,look=LOOKS['Ridge runner'],day=9,hour=11),'at-net':'1','mfh-seen':'v2029.01.01.0000'}); g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(5000)
    im=[]; snap=lambda:(g.screenshot(path=f'dn{len(im)}.png',timeout=120000),im.append(f'dn{len(im)}.png')); print('row fits',J("(()=>{const r=[...document.querySelectorAll('#ctrl button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect());return [Math.round(r[0].left),Math.round(r[r.length-1].right),innerWidth,r.length]})()")); snap()
    J("document.querySelector('#danceBtn').click()"); g.wait_for_timeout(5000)
    for m in ['groove','hands','wave','pump','twist','robot']: J(f"document.querySelector('#dnBar [data-d={m}]').click()"); g.wait_for_timeout(4500); snap()
    say('sent states',sent[-8:]); J("document.querySelector('#dnBar [data-d=\"\"]').click()"); g.wait_for_timeout(3000); snap(); print('stopped',J("!document.body.classList.contains('dancing')")); b.close()
from PIL import Image
n=len(im); o=Image.new('RGB',((W+6)*min(n,4),(H+6)*((n+3)//4))); [o.paste(Image.open(f).convert('RGB'),((W+6)*(i%4),(H+6)*(i//4))) for i,f in enumerate(im)]; o.save('dance.png')
