from base import *
import sys,base
# owner.py [trail]: the owner's tools (visitor counter, mile buttons, FPS) must not lie on the lines at the top. A made-up key; nothing leaves this machine
T=sys.argv[1] if len(sys.argv)>1 else 'at'
JS="""()=>{const N=['#ownerChip','#mile','#right','#bar','#next','#devBar','#devBtn','#fps','#fsBtn','#lampBtn'];const R={};for(const s of N){const e=document.querySelector(s);if(!e)continue;const c=getComputedStyle(e),k=e.getBoundingClientRect();if(c.display==='none'||c.visibility==='hidden'||k.width<1)continue;R[s]=[k.left,k.top,k.right,k.bottom].map(Math.round)}
document.querySelectorAll('#barLabel span').forEach((e,i)=>{const k=e.getBoundingClientRect();if(k.width>1)R['pct'+i]=[k.left,k.top,k.right,k.bottom].map(Math.round)});const X=[],K=Object.keys(R);for(let i=0;i<K.length;i++)for(let j=i+1;j<K.length;j++){const a=R[K[i]],b=R[K[j]];if(!['#ownerChip','#devBar','#devBtn','#fps'].some(s=>s===K[i]||s===K[j]))continue;if(Math.min(a[2],b[2])-Math.max(a[0],b[0])>1&&Math.min(a[3],b[3])-Math.max(a[1],b[1])>1)X.push(K[i]+' on '+K[j])}return [X,R]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={T+'-hike-v1':hike(T,s=0.23*MI,hiked=0.23*MI,look=LOOKS['Ridge runner'],day=1,hour=10),'trails-hiker':json.dumps({'look':LOOKS['Ridge runner'],'name':'Maple','from':T,'t':5}),T+'-net':'0','adminKey':'test','trails-fps':'1',T+'-dev':'a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1','at-dev':'a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1'}
    # the page of the new build, before it is deployed
    import re; ok0=ok; base.ok=lambda r: r.fulfill(path='/home/claude/serve2/BornToLive/miles/index.html',content_type='text/html') if re.search('8132/(AppalachianTrail|PCT|CDT|FloridaTrail)/[?]',r.request.url) else ok0(r)
    c,g=page(b,412,892,True,keep,T); walk(g); g.evaluate("(()=>{const f=document.querySelector('#fps');if(f){f.hidden=false;const s=document.querySelector('#fpsSel');s.value='1';s.onchange();const q=document.querySelector('#quality');q.value='auto';q.onchange({target:q})}})()")
    BASEUI={'v':2}
    for w,h,z,mv in [(412,892,1,0),(412,892,.6,0),(412,892,1.4,0),(412,892,1,1),(360,640,1,0),(892,412,1,0),(1280,720,1,0)]:
        g.set_viewport_size({'width':w,'height':h})
        g.evaluate('''([z,mv])=>{const i=document.querySelector('#menu [data-tab=screen] input[type=range]');i.value=z*100;i.oninput();const m=document.querySelector('#top');m.style.top=mv?'0px':'';m.style.marginTop=mv?'0px':'';document.querySelector('#next').style.marginTop=mv?'22px':''}''',[z,mv]); print('size',z,'moved',mv)
        g.wait_for_timeout(5000); x,r=g.evaluate(JS); say(T,w,h,'OVERLAPS',x,r); g.screenshot(path=f'owner-{T}-{w}-{z}-{mv}.png')
    b.close()
