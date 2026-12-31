from base import *
import sys
# fire.py <name>: a shelter fire at night, photographed (the light of the fire on ground, people and trees)
name=sys.argv[1]; T=sys.argv[2] if len(sys.argv)>2 else 'at'; mile=float(sys.argv[3]) if len(sys.argv)>3 else 2.74; hour=float(sys.argv[4]) if len(sys.argv)>4 else 21.5
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']
    keep={T+'-hike-v1':hike(T,s=mile*MI,hiked=mile*MI,look=L,day=1,hour=hour),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':T,'t':5}),T+'-net':'0'}
    c,g=page(b,360,560,False,keep,T); g.on('console',lambda m:print('CON',m.type,m.text[:300],flush=True) if m.type in('error','warning') and 'ERR_FAILED' not in m.text else None); walk(g)
    print(g.evaluate("(()=>{const a=__btl.foot.active;if(a){a.lit=true}return [a?.data?.n,a?.lit,a?.s/1609.344,__btl.trail.S().s/1609.344,__btl.trail.S().hour]})()")); g.wait_for_timeout(45000)
    g.evaluate("(()=>{const a=__btl.foot.active;if(a)a.lit=true;const f=a.fire.getWorldPosition(a.fire.position.clone()),P=__btl.foot.P;console.warn('fire at',Math.hypot(f.x-P.x,f.z-P.z).toFixed(1));__btl.foot.face(Math.atan2(-(f.x-P.x),-(f.z-P.z)));for(const e of document.body.children)if(e.tagName!='CANVAS'&&e.id!='view')e.style.visibility='hidden'})()"); g.wait_for_timeout(9000); g.screenshot(path=f'fire-{name}.png'); say(name,'done'); b.close()
