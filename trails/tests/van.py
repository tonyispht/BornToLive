from base import *
L=LOOKS['Ridge runner']
sheet="document.querySelector('#event').classList.contains('hidden')?'none':document.querySelector('#event').innerText.replace(/\\n+/g,' | ')"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for k,a in enumerate(sys.argv[1:]):
        m,hr=map(float,a.split(',')); keep={'at-hike-v1':hike('at',s=(m*MI-12),hiked=m*MI,look=L,day=20,hour=hr,cash=60,food=4),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
        c=b.new_context(viewport={'width':360,'height':480},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:500],flush=True))
        g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(3000); g.screenshot(path=f'van{k}a.png')
        g.evaluate("document.querySelector('#walk').click()")
        for _ in range(30):
            g.wait_for_timeout(4000)
            if g.evaluate(sheet)!='none': break
        g.wait_for_timeout(3000); say(a,'mile',g.evaluate("document.querySelector('#mile').innerText.split('\\n')[0]"),g.evaluate(sheet)[:700]); g.screenshot(path=f'van{k}b.png')
        if k==0 and g.evaluate(sheet)!='none':
            hit=lambda t:(g.evaluate("t=>[...document.querySelectorAll('#event button')].find(b=>b.textContent.includes(t)).click()",t),g.wait_for_timeout(1200),say('  ',t,'->',g.evaluate(sheet)[:420],g.evaluate("(S=>[S.food,S.cash,S.hour,S.energy].map(x=>+x.toFixed(2)).join())(__btl.trail.S())")))
            for t in ('Something cold','Sit down','trail care','Ride to a store','Leave $5','Buy 2 days','Ride back','Selfie'): hit(t)
            g.wait_for_timeout(1500); g.screenshot(path='vanself.png'); hit('No, not that'); hit('Hike on'); 
        c.close()
    b.close()
