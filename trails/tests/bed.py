from base import *
import sys
# bed.py <trail> kind[,kind]: crawl in for the night at your own camp: in the bag, not on the log; then asleep; then the morning
w=sys.argv[1]; K=sys.argv[2].split(',')
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for k in K:
        kind,_,sty=k.partition(':'); h=json.loads(hike(w,s=61.7*MI,hiked=61*MI,look=LOOKS['Ridge runner'],day=8,hour=20,food=8)); bd={'kind':kind}
        if sty: bd.update(dict([sty.split('=')]))
        h['S']['bed']=bd; h['S']['gear']['shelter']={'on':kind!='cowboy','v':kind if kind!='cowboy' else 'tent'}; h['S']['hour']=18.3
        c,g=page(b,412,760,True,{D[w] and {'at':'at','pct':'pct','cdt':'cdt','ft':'ft'}[w]+'-hike-v1':json.dumps(h),'at-net':'0'},w); walk(g); J=g.evaluate
        J("(()=>{window.OFF=1;const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced']){const o=P[k];P[k]=function(...a){if(!window.OFF)return o.apply(this,a)}}})()")
        has=lambda q:J("q=>{const e=document.querySelector(q);return !!e&&e.getClientRects().length>0&&!e.disabled}",q)
        def until(q,n=80):
            for _ in range(n):
                if has(q): return True
                g.wait_for_timeout(700)
            print('never',q,J("[...document.querySelectorAll('button')].filter(e=>e.getClientRects().length).map(e=>e.textContent.slice(0,40))")); g.screenshot(path='bed-x.png'); return False
        click=lambda q:J("q=>document.querySelector(q)?.click()",q); click('#tentBtn'); g.wait_for_timeout(1500)
        say(kind,J("[...document.querySelectorAll('#arrive button')].map(e=>(e.dataset.wc||'-')+': '+e.textContent)"))
        if not until(f'[data-wc={kind}]',4): c.close(); continue
        click(f'[data-wc={kind}]'); until('#arrive [data-act=sleep]'); click('#arrive [data-act=sleep]'); until('#campGo'); g.wait_for_timeout(2500); J("window.OFF=0"); g.wait_for_timeout(4000); say('card',J("document.querySelector('#campText').textContent")); g.screenshot(path=f'bed-{w}-{kind}{sty}.png',timeout=120000)
        J("document.querySelector('#camp').style.opacity=0"); g.screenshot(path=f'bed-{w}-{kind}{sty}2.png',timeout=120000,clip={'x':0,'y':60,'width':412,'height':330}); J("window.OFF=1"); click('#campGo'); g.wait_for_timeout(2500); J("window.OFF=0"); g.wait_for_timeout(2000); g.screenshot(path=f'bed-{w}-{kind}{sty}3.png',timeout=120000,clip={'x':0,'y':60,'width':412,'height':330}); J("window.OFF=1")
        until('#campMorning button, #campGo',150); J("window.OFF=0"); g.wait_for_timeout(3000); g.screenshot(path=f'bed-{w}-{kind}{sty}4.png',timeout=120000,clip={'x':0,'y':60,'width':412,'height':330}); say('done',kind); c.close()
    b.close()
