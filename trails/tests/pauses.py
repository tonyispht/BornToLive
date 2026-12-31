from base import *
import base
port=sys.argv[1]; base.R=f'http://127.0.0.1:{port}/'; L=LOOKS['Ridge runner']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={'at-hike-v1':hike('at',s=249.76*MI,hiked=250.1*MI,look=L,day=17,hour=8.6),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':1440,'height':800} if len(sys.argv)>2 else {'width':640,'height':360},service_workers='block'); c.route('**/*',ok)
    # the pictures themselves are left out (this computer has no graphics chip): what is measured is the game's own work, on a processor slowed down four times, about a mid-range phone
    c.add_init_script("()=>{}"); g=c.new_page(); g.set_default_timeout(280000); g.goto(base.R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep)
    g.goto(base.R+'AppalachianTrail/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500)
    g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(3000); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(500)
    d=c.new_cdp_session(g)
    g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__booted&&window.__btl.trail")
    g.evaluate("""()=>{const P=WebGL2RenderingContext.prototype;for(const k of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])P[k]=()=>{};window.LT=[];new PerformanceObserver(l=>{for(const e of l.getEntries())LT.push(Math.round(e.duration))}).observe({entryTypes:['longtask']})}""")
    g.wait_for_function("window.LT"); d.send('Emulation.setCPUThrottlingRate',{'rate':4}); g.wait_for_timeout(5000); g.evaluate("LT.length=0;document.querySelector('#walk').click()"); g.wait_for_timeout(75000)
    say(port,'walking 75 s: pauses over 0.2 s:',g.evaluate("LT.filter(x=>x>200).length"),'| longest',g.evaluate("JSON.stringify(LT.sort((a,b)=>b-a).slice(0,14))"),'| total ms',g.evaluate("LT.reduce((a,b)=>a+b,0)"))
    d.send('Emulation.setCPUThrottlingRate',{'rate':1}); print(g.evaluate("(()=>{document.querySelector('#menuBtn').click();const b=[...document.querySelectorAll('#menu button')].find(b=>/stats/i.test(b.textContent));b?.click();return document.querySelector('#statsBox').innerText.slice(0,160).replace(/\\n/g,' ')})()"))
    b.close()
