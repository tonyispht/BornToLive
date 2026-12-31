from base import *
import sys,base,json,math,time
# flyers.py [trail]: what another player sees when the developer flies past as themselves. The room is played by this test (route_web_socket): nothing leaves this machine
T=sys.argv[1] if len(sys.argv)>1 else 'at'; ok0=ok
base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
S0=30.6*MI; sock=[]; LOOK=LOOKS['Ridge runner']
def row(s,o,y,alt): return ['fly1','Hypno',s,1,round(alt/10,2),5,0,'eagle',o,y,0,0,1]
def room(ws):
    print('socket',ws.url); sock.append(ws)
    def got(m):
        m=json.loads(m)
        if m['t']=='hi': print('hi keys',sorted(m)); ws.send(json.dumps({'t':'w','id':'me1','name':'x'})); ws.send(json.dumps({'t':'r','p':[row(S0+14,2,0.6,3)]}))
        if m['t']=='need': print('need',m['id']); ws.send(json.dumps({'t':'l','id':'fly1','look':LOOK}))
    ws.on_message(got)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); on=b.new_context
    def ctx(**k): c=on(**k); c.route_web_socket('**/*',room); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false})"); return c
    b.new_context=ctx; c,g=page(b,412,760,True,{T+'-hike-v1':hike(T,s=S0,hiked=60*MI,look=LOOKS['Ridge runner'],day=9,hour=11),T+'-net':'1'},T); walk(g); g.wait_for_timeout(12000); g.screenshot(path='flyers-0.png',timeout=120000)
    # past, and round: 14 m/s for a while
    t0=time.time(); k=0
    while time.time()-t0<16:
        u=time.time()-t0; s=S0+14+u*5; sock[-1].send(json.dumps({'t':'p','p':[row(round(s,1),round(2-u*0.6,1),0,4+u*0.4)]})); g.wait_for_timeout(420); k+=1
        if k==12: g.screenshot(path='flyers-1.png',timeout=120000)
    g.screenshot(path='flyers-2.png',timeout=120000); sock[-1].send(json.dumps({'t':'x','id':'fly1'})); g.wait_for_timeout(2500); print('left'); b.close()
from PIL import Image
o=Image.new('RGB',(412*3,760)); [o.paste(Image.open(f'flyers-{i}.png').convert('RGB'),(412*i,0)) for i in range(3)]; o.save('flyers.png')
