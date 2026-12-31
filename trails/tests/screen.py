import sys; sys.path.insert(0,'/home/claude/t')
from base import *
tr=sys.argv[1]; w,h,touch=int(sys.argv[2]),int(sys.argv[3]),sys.argv[4]=='1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); m={'at':341.9,'pct':1000,'cdt':1500,'ft':300}[tr]
    c,g=page(b,w,h,touch,{tr+'-hike-v1':hike(tr,s=m*MI,hiked=m*MI,look=LOOKS['Ridge runner'],day=60,hour=11),tr+'-net':'0'},tr); walk(g)
    J=lambda s:g.evaluate(s); vis=lambda s:J("(s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>2&&c.visibility!=='hidden'&&c.display!=='none'})('"+s+"')")
    say('default',tr,w,h,'stick',vis('#stick'),'arrows',vis('#stL'),J("document.querySelector('#stickSel').value"))
    # tutorial
    J("document.querySelector('#menuBtn').click();document.querySelector('#howBtn').click()"); g.wait_for_timeout(900)
    for i in range(14):
        t=J("document.querySelector('#tour .card h2')?.textContent+' :: '+document.querySelector('#tour .card').innerText.replace(/\\n+/g,' / ')"); print('  ',t[:420],flush=True)
        if 'stick' in t[:30] or 'yours' in t[:40]:
            g.wait_for_timeout(700); g.screenshot(path=f'tu-{tr}-{w}-{i}.png')
        if 'control stick' in t[:30]:
            r=J("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); g.mouse.move(*r); g.mouse.down(); g.mouse.move(r[0]+3,r[1]-12); g.mouse.move(r[0],r[1]-40); g.wait_for_timeout(2500); print('   pushing: ',J("document.querySelector('#tour .todo')?.textContent"),J("__btl.foot.P.x+' '+__btl.foot.P.z")); g.mouse.up(); g.wait_for_timeout(3500); continue
        if "That’s it" in t: J("document.querySelector('[data-tour=next]').click()"); break
        J("document.querySelector('[data-tour=next]').click()"); g.wait_for_timeout(700)
    # stick off
    J("document.querySelector('#menuBtn').click();document.querySelector('[data-mt=screen]').click()"); g.wait_for_timeout(500); g.screenshot(path=f'sc-{tr}-{w}.png')
    g.select_option('#stickSel','0'); J("document.querySelector('#menu [data-close]').click()"); g.wait_for_timeout(1200); say('off: stick',vis('#stick'),'arrows',vis('#stL'),vis('#stR'))
    P=lambda:J("[__btl.foot.P.x,__btl.foot.P.z]"); D2=lambda a,b:round(((a[0]-b[0])**2+(a[1]-b[1])**2)**.5,1)
    if vis('#stL'):
        a=P(); r=J("(()=>{const r=document.querySelector('#stL').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); g.mouse.move(*r); g.mouse.down(); g.wait_for_timeout(6000); g.mouse.up(); g.wait_for_timeout(6000); say('arrow led',D2(a,P()),'m; roam',J("document.body.classList.contains('roam')")); J("document.querySelector('#walk').click()"); a=P(); g.wait_for_timeout(2500); say('stopped, moved',D2(a,P()))
        J("document.querySelector('#walk').click()"); g.wait_for_timeout(15000); say('auto walk back; roam',J("document.body.classList.contains('roam')")); J("document.querySelector('#walk.stop')?.click()")
    else:
        a=P(); g.keyboard.down('w'); g.wait_for_timeout(4000); g.keyboard.up('w'); say('W walks',D2(a,P()))
    # hide / show / reset
    J("__btl.ui.edit()"); g.wait_for_timeout(1200); B=lambda k:J("(()=>{const e=document.querySelector('[data-u="+k+"]');return e.textContent+(e.disabled?' (off)':'')})()")
    def pick(s): J("document.querySelector('#uiCard').style.pointerEvents='none'"); J("(s=>{const b=[...document.querySelectorAll('.uiB')].find(b=>b.dataset.s===s),r=b.getBoundingClientRect(),o=document.querySelector('#uiEdit');for(const t of ['pointerdown','pointerup'])b.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:1,clientX:r.left+r.width/2,clientY:r.top+r.height/2}))})('"+s+"')"); J("document.querySelector('#uiCard').style.pointerEvents=''")
    print('   list has stick',J("!!document.querySelector('.uiB[data-s=\"#stick.rest\"]')"),'arrows',J("!!document.querySelector('.uiB[data-s=\"#stL\"]')"))
    for s in ['#photoBtn','#profile','#tentBtn','#menuBtn']:
        pick(s); print('   picked',s,B('hide')); J("document.querySelector('[data-u=hide]').click()"); g.wait_for_timeout(200); print('     ->',B('hide'),'|',B('show'))
    g.wait_for_timeout(500); g.screenshot(path=f'hd-{tr}-{w}.png'); k=J("(()=>{const r=document.querySelector('#uiCard').getBoundingClientRect();return [r.top,r.bottom,innerHeight]})()"); print('   card',k)
    J("document.querySelector('[data-u=done]').click()"); g.wait_for_timeout(700); L=['#photoBtn','#profile','#tentBtn','#menuBtn','#stick']; say('after Done',{s:vis(s) for s in L}); g.screenshot(path=f'hd2-{tr}-{w}.png')
    J("__btl.ui.edit()"); g.wait_for_timeout(500); J("document.querySelector('[data-u=show]').click()"); g.wait_for_timeout(300); print('  ',B('show')); J("document.querySelector('[data-u=done]').click()"); g.wait_for_timeout(500); say('after Show all',{s:vis(s) for s in L}, J("localStorage['mfh-ui']"))
    J("__btl.ui.edit()"); g.wait_for_timeout(300); pick('#photoBtn'); J("document.querySelector('[data-u=hide]').click();document.querySelector('[data-u=all]').click();document.querySelector('[data-u=all]').click()"); g.wait_for_timeout(300); J("document.querySelector('[data-u=done]').click()"); g.wait_for_timeout(500); say('after Reset',{s:vis(s) for s in L},J("localStorage['mfh-ui']"))
    b.close()
