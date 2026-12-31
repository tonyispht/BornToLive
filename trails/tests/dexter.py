import sys; sys.path.insert(0,'/home/claude/t')
from base import *
L=LOOKS['Ridge runner']; m=float(sys.argv[1]) if len(sys.argv)>1 else 119.341
sheet="document.querySelector('#event').classList.contains('hidden')?'none':document.querySelector('#event').innerText.replace(/\\n+/g,' | ')"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    keep={'at-hike-v1':hike('at',s=(m*MI-9),hiked=m*MI,look=L,day=20,hour=11,cash=60),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c=b.new_context(viewport={'width':432,'height':640},has_touch=True,service_workers='block'); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(280000); g.on('pageerror',lambda e:print('ERR',str(e)[:600],flush=True)); g.on('console',lambda m:print('LOG',m.text[:400],flush=True) if m.type in('error','warning') and 'load' not in m.text and 'fetch' not in m.text and 'ERR_' not in m.text else None)
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",keep); g.goto(R+'AppalachianTrail/?q=med'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); g.wait_for_timeout(15000); say('in')
    g.evaluate("document.querySelector('#walk').click()"); g.wait_for_function("!document.querySelector('#event').classList.contains('hidden')"); say(g.evaluate(sheet)[:900]); g.wait_for_timeout(25000); g.screenshot(path='jan0.png')
    hit=lambda t:(g.evaluate("t=>[...document.querySelectorAll('#event button')].find(b=>b.textContent.includes(t)).click()",t),g.wait_for_timeout(2500),say('  ',t,'->',g.evaluate(sheet)[:300]))
    g.add_style_tag(content='.hid9 #event,.hid9 #hud,.hid9 #stick,.hid9 #toast,.hid9 #fsBtn,.hid9 #steer,.hid9 #peekBtn{opacity:0!important}')
    hit('Pet Dexter'); g.evaluate("document.body.classList.add('hid9')"); g.wait_for_timeout(800); g.screenshot(path='jan1.png')
    # closer: scroll zooms the scene
    g.mouse.move(216,250); 
    for _ in range(3): g.mouse.wheel(0,-200); g.wait_for_timeout(150)
    g.wait_for_timeout(5000); g.screenshot(path='jan2.png'); g.evaluate("document.body.classList.remove('hid9')")
    for t in ('Pet Dexter','Pet Dexter','Something cold','Selfie'): hit(t)
    g.wait_for_timeout(1500); g.screenshot(path='jan3.png'); hit('No, not that'); hit('Hike on'); g.wait_for_timeout(3000); say('town class left',g.evaluate("document.body.classList.contains('town')"),g.evaluate("document.querySelector('#mile').innerText.split('\\n')[0]")); g.screenshot(path='jan4.png')
    b.close()
