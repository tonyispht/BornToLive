import functools,builtins
from base import *
import json
import sys,base,re
# games.py stove [perfect|over|early|bang] [stove kind] | hang [power] [side]: the camp games with the real hiker, at Stover Creek Shelter
what=sys.argv[1]; F='/home/claude/dev/BornToLive/miles/'; ok0=ok
def rt(r):
    if r.request.url.split('?')[0].endswith('miles/at.js'):
        s=open(F+'at.js').read(); s,a=re.subn(r'\n(\s*)(const|var|let)? ?(stage\d*) = \(\) => \(\{\n(\s*)get scene',lambda m:f'\n{m[1]}{m[2] or ""} {m[3]} = window.__STG = () => ({{\n{m[4]}get scene',s,count=1); s,b=re.subn(r'(async function (hangGame3D\w*)\()',r'setTimeout(()=>{window.__HG=\2});\n\1',s,count=1); print('hooks',a,b); return r.fulfill(body=s,content_type='text/javascript')
    return ok0(r)
base.ok=rt
from PIL import Image
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); W,H=412,760; h=json.loads(hike('at',s=2.76*MI,hiked=2.76*MI,look=LOOKS['Ridge runner'],day=8,hour=17.5,food=8))
    if what=='stove' and len(sys.argv)>3: h['S']['gear']=dict(h['S'].get('gear') or {}); h['S']['gear']['stove']={'on':True,'v':sys.argv[3]}
    c,g=page(b,W,H,True,{'at-hike-v1':json.dumps(h),'at-net':'0'},'at'); walk(g); J=g.evaluate; J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()"); J("document.querySelector('#walk').click()"); shots=[]
    has=lambda q:J("q=>{const e=document.querySelector(q);return !!e&&e.getClientRects().length>0&&!e.disabled}",q); click=lambda q:(has(q) or print('no',q,J("[...document.querySelectorAll('#arrive button,#event button')].map(e=>e.dataset.act||e.dataset.bath)")),J("q=>document.querySelector(q)?.click()",q))
    def until(q,n=90,d=700):
        for _ in range(n):
            if has(q): return True
            g.wait_for_timeout(d)
        print('never',q); g.screenshot(path='games-x.png',timeout=120000); return False
    def shot(): g.screenshot(path=f'games{len(shots)}.png',timeout=120000); shots.append(f'games{len(shots)}.png')
    until('#arrive [data-act=sleep]'); print('arrived'); J("window.OFF=0"); txt=lambda:J("document.querySelector('#event').innerText.replace(/\\n+/g,' | ')")
    if what=='stove':
        how=sys.argv[2]; click('#arrive [data-act=cook]'); g.wait_for_timeout(800); click('#arrive [data-act="k:coffee"]'); until('[data-bath="cg:gas"]'); g.wait_for_timeout(5000); say('start',txt()); shot(); click('[data-bath="cg:gas"]')
        lim=0.8 if how=='bang' else 0.45
        J("lim=>new Promise(ok=>{const f=()=>{const e=document.querySelector('.cgBar .at');if(e&&parseFloat(e.style.left)>=lim*100){document.querySelector('[data-bath=\"cg:spark\"]').click();return ok()}requestAnimationFrame(f)};f()})",lim); say('spark',txt()); g.wait_for_timeout(300); shot()
        goal={'perfect':80,'over':101,'early':45,'bang':80}[how]
        if how=='over': until('[data-bath="cg:eat"]')
        else: J("lim=>new Promise(ok=>{const f=()=>{const e=document.querySelector('.cgBar .fill');if(e&&parseFloat(e.style.width)>=lim){return ok()}requestAnimationFrame(f)};f()})",goal-4 if goal>50 else goal); shot(); J("lim=>new Promise(ok=>{const f=()=>{const e=document.querySelector('.cgBar .fill');if(!e||parseFloat(e.style.width)>=lim){return ok()}requestAnimationFrame(f)};f()})",goal); click('[data-bath="cg:off"]')
        until('[data-bath="cg:eat"]'); g.wait_for_timeout(600); say('end',txt()); shot(); click('[data-bath="cg:eat"]'); g.wait_for_timeout(2500); say('kitchen',J("document.querySelector('#arrive').innerText.slice(0,240)")); shot()
    else:
        J("()=>{window.__R=null;__HG(__STG(),{seed:+'"+(sys.argv[4] if len(sys.argv)>4 else '7')+"',wind:0.2,night:0,onDone:r=>{window.__R=r}}).then(v=>{window.__V=v})}"); g.wait_for_timeout(15000); print('panel',txt(),J("[window.__V,window.__R]")); shot(); st=lambda:J("(()=>{const s=__HG.now?.state;return s&&{mode:s.mode,ft:s.got?.ft,q:s.got?.q,n:s.n,limb:s.limb,gust:s.gust}})()")
        P=float(sys.argv[2]); X=float(sys.argv[3]); d=c.new_cdp_session(g); un=412*0.42; tp=lambda k,x,y:d.send('Input.dispatchTouchEvent',{'type':k,'touchPoints':[{'x':x,'y':y}] if k!='touchEnd' else []}); tp('touchStart',200,300); [tp('touchMove',200-X*un*i/6,300+P*un*i/6) for i in range(1,7)]; g.wait_for_timeout(1500); shot(); tp('touchEnd',0,0); g.wait_for_timeout(1500); shot()
        for _ in range(30):
            if st()['mode']!='throw': break
            g.wait_for_timeout(700)
        say('after',[st(),txt()]); g.wait_for_timeout(5000); shot()
        if has('[data-bath="cg:tie"]'): click('[data-bath="cg:tie"]'); g.wait_for_timeout(2500); say('done',J("[__R,document.querySelector('#arrive').className]"))
    b.close(); o=Image.new('RGB',(W*len(shots),H)); [o.paste(Image.open(n).convert('RGB'),(W*i,0)) for i,n in enumerate(shots)]; o.save('games.png')
