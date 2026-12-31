from base import *
L=LOOKS['Ridge runner']; L2=LOOKS['Long beard']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for i,mi in (('at',800),('pct',958.35),('cdt',700),('ft',300)):
        keep={i+'-hike-v1':hike(i,s=mi*MI,hiked=(mi+3)*MI,look=L,day=53,dayAt=53,dayMi=(mi+3-11.4)*MI,dayPlus=0,dayN=0,nights=0,hour=10.9),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':i,'t':5}),i+'-net':'0'}
        c,g=page(b,412 if i!='pct' else 1440,760,i!='pct',keep,i); walk(g); g.screenshot(path='t-'+i+'.png'); say(i,g.evaluate("document.querySelector('#mile').innerText"))
        # midnight passes and a new day begins at nought; the stats page has it too
        r=g.evaluate("()=>{const S=__btl.trail.S();S.day++;return new Promise(q=>setTimeout(()=>q([document.querySelector('#mile').innerText,S.dayMi===S.hiked]),4000))}"); say('  next day',r)
        g.evaluate("document.querySelector('#statsBtn').click()"); g.wait_for_timeout(800); say('  stats',g.evaluate("(document.body.innerText.match(/Walked today[^\\n]*\\n?[^\\n]*/)||['only on the stats page'])[0]"))
        if i=='at':
            json.dump({'app':'trail-games','kind':'backup','v':1,'at':1,'hiker':{'look':L2,'name':'Fog','from':'at','t':3},'done':{},'hikes':{'at':json.loads(hike('at',name='Fog',s=100*MI,hiked=100*MI,look=L2))}},open('menu.txt','w'))
            g.evaluate("document.querySelector('[data-backup]').click()"); g.wait_for_timeout(700); g.set_input_files('#backupBox [data-file]','menu.txt'); g.wait_for_timeout(1500); g.evaluate("document.querySelectorAll('#backupBox [data-p]').forEach(x=>x.checked=true)"); h0=g.evaluate("__app.S.beard")
            with g.expect_navigation(timeout=120000): g.evaluate("document.querySelector('#backupBox [data-b=load]').click()")
            g.wait_for_function("window.__btl&&__btl.ready&&document.querySelector('#lineup')"); g.wait_for_timeout(9000); say('  menu load: beard',h0,'->',g.evaluate("__app.S.beard"),g.evaluate("document.querySelector('#lnA').textContent"),g.evaluate("localStorage.getItem('mfh-wear')"))
        c.close()
    b.close()
