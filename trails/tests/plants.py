import sys; sys.path.insert(0,'/home/claude/t')
from base import *
tr,mi,q=sys.argv[1],float(sys.argv[2]),sys.argv[3]; side=sys.argv[4]; secs=float(sys.argv[5]); day=int(sys.argv[6]) if len(sys.argv)>6 else 60
L=LOOKS['Ridge runner']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={tr+'-hike-v1':hike(tr,s=mi*MI,hiked=mi*MI,look=L,day=day,hour=11),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':tr,'t':5}),tr+'-net':'0'}
    c=b.new_context(viewport={'width':560,'height':420},service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:400],flush=True)); g.on('console',lambda m:print('LOG',m.text[:600],flush=True) if m.type=='error' and 'load' not in m.text and 'fetch' not in m.text else None)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
    g.goto(R+D[tr]+'/?q='+q); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(12000); say('in')
    st=lambda: g.evaluate("(()=>{const B=__brush,f=__btl.foot;return JSON.stringify([f.P.x,f.P.z,...B.uBod.value.toArray(),...B.uBgo.value.toArray(),'w',...B.uBwk.value.map(w=>Math.hypot(w.z,w.w))].map(x=>x.toFixed?+x.toFixed(2):x))})()")
    g.add_style_tag(content='#hud,#top,#chips,.meters,#right,#profile,#stick,button,#toast{opacity:0!important}')
    g.evaluate("(()=>{const v=__brush.uBod.value,s=v.set.bind(v);v.set=(x,y,z,w)=>s(x,y,z,window.__off?0:w);})()")
    say(st()); g.keyboard.down(side); g.wait_for_timeout(int(secs*1000)); say('beside',st()); g.keyboard.down('w'); g.wait_for_timeout(9000); g.keyboard.up(side)
    for i in range(3):
        g.wait_for_timeout(2500); say('walk',st()); g.screenshot(path=f'b2-{tr}-{i}.png')
    g.keyboard.up('w'); g.wait_for_timeout(300); g.screenshot(path=f'b2-{tr}-stop.png'); g.wait_for_timeout(9000); say('still',st()); g.screenshot(path=f'b2-{tr}-on.png'); g.evaluate("window.__off=1"); g.wait_for_timeout(3500); g.screenshot(path=f'b2-{tr}-off.png'); say('done')
    b.close()
from PIL import Image
n=['0','1','2','stop','on','off']; s=Image.new('RGB',(1120,1260))
for k,x in enumerate(n): s.paste(Image.open(f'b2-{tr}-{x}.png').convert('RGB'),((k%2)*560,k//2*420))
s.save(f'b2-{tr}.png')
