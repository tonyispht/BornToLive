from base import *
# pace.py: changing the hiking speed mid-hike, both answers (AT-29)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    h=json.loads(hike('at',s=101.89*MI,hiked=103.7*MI,day=8,hour=12.3,food=8)); h['cfg']['hs']=.7; c,g=page(b,412,760,True,{'at-hike-v1':json.dumps(h),'at-net':'0'},'at'); walk(g); J=g.evaluate; J("(()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{}})()")
    d=lambda:J("[__btl.trail.S().day,document.querySelector('#hud').innerText.match(/Day \\d+ · [A-Z][a-z]+ \\d+/)?.[0]]"); say('start',d())
    for v,k in (('1.2',0),('0.7',1),('1.4',1)):
        J("v=>{const s=document.querySelector('#hsSel');s.value=v;s.dispatchEvent(new Event('change'))}",v); g.wait_for_timeout(2500); say(v,J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ')")); J("k=>document.querySelector(`[data-bath=\"cg:${k}\"]`)?.click()",k); g.wait_for_timeout(2500); say('->',d())
    b.close()
