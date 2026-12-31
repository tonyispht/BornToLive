from base import *
import os
JPG='data:image/jpeg;base64,'+'/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA='
L=LOOKS['Ridge runner']; L2=LOOKS['Long beard']
clem={'at-hike-v1':hike('at',name='Clementine',s=612.3*MI,hiked=640*MI,look=L2,day=44,journal=[{'d':3,'t':'Rain','photo':'pabcd12'}],cash=321),'ft-hike-v1':hike('ft',name='Clementine',s=40*MI,hiked=41*MI,look=L2,mode='peaceful'),'trails-hiker':json.dumps({'look':L2,'name':'Clementine','from':'at','t':5}),'at-hike-photos':json.dumps({'pabcd12':JPG}),'at-visitor':'clem-visitor-0123456789'}
mine={'at-hike-v1':hike('at',s=800*MI,hiked=802*MI,look=L,day=50),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5})}
def names(g): return g.evaluate("JSON.stringify(__app.UI.store().map(c=>[c.n,c.id===__app.Lives.who,(h=>h&&[h.id,+h.mi.toFixed(1),h.style,h.more])(__btl.hikeOf(c))]))")
sheet="document.querySelector('#sheet').open?document.querySelector('#sheet').innerText.replace(/\\n+/g,' | ').slice(0,400):'none'"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    # 1. the file as the earlier game writes it, by its own button
    c=b.new_context(viewport={'width':412,'height':760},service_workers='block',accept_downloads=True); c.route('**/*',ok); g=c.new_page(); g.set_default_timeout(240000); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",clem)
    g.goto(R+'AppalachianTrail/classic/?q=low'); g.wait_for_function("window.__booted"); g.wait_for_timeout(2500)
    if not g.query_selector('#backupBox'): g.evaluate("document.querySelector('[data-backup]').click()")
    code=g.evaluate("document.querySelector('[data-code]').value")
    with g.expect_download() as d: g.evaluate("document.querySelector('#backupBox [data-b=file]').click()")
    d.value.save_as('old.txt'); say('old file',d.value.suggested_filename,os.path.getsize('old.txt'),'code',code[:12],len(code)); c.close()
    json.dump({'app':'AppalachianTrail','kind':'hiker-build','v':1,'name':'My hiker','look':L2},open('build.json','w')); open('bad.txt','w').write('{"hello":1}')
    def fire(keep):
        c,g=page(b,412,760,True,keep); g.wait_for_function("document.querySelector('#lineup')"); g.wait_for_timeout(4500); g.evaluate("document.querySelector('#sheet').open&&document.querySelector('#sheet').close()"); g.wait_for_timeout(600); return c,g
    def openfile(g,f):
        g.evaluate("document.querySelector('#lnMore').click()"); g.wait_for_function("document.querySelector('#sheet').open",timeout=60000); g.wait_for_timeout(500); say('  buttons',g.evaluate("[...document.querySelectorAll('#sheet button')].map(b=>b.textContent).join(' / ').slice(0,300)"))
        with g.expect_file_chooser() as fc: g.evaluate("[...document.querySelectorAll('#sheet button')].find(b=>b.textContent==='Open a hiker file').click()")
        fc.value.set_files(f); g.wait_for_timeout(3000)
    press=lambda g,t: g.evaluate("t=>[...document.querySelectorAll('#sheet button')].find(b=>b.textContent.startsWith(t)).click()",t)
    c,g=fire(mine); say('before',names(g)); openfile(g,'bad.txt'); say('bad:',g.evaluate(sheet)); press(g,'OK'); g.wait_for_timeout(700)
    was=g.evaluate("localStorage.getItem('at-hike-v1')"); openfile(g,'old.txt'); say('offer:',g.evaluate(sheet)); g.screenshot(path='offer.png'); press(g,'Bring'); g.wait_for_timeout(9000); say('after',names(g),'| own hike untouched',g.evaluate("localStorage.getItem('at-hike-v1')")==was,'| shown',g.evaluate("document.querySelector('#lnN').textContent+', '+document.querySelector('#lnA').textContent")); g.screenshot(path='fire.png')
    openfile(g,'build.json'); say('build offer:',g.evaluate(sheet)); press(g,'Bring'); g.wait_for_timeout(4000); say(names(g))
    # a pasted long code
    g.evaluate("document.querySelector('#lnMore').click()"); g.wait_for_function("document.querySelector('#sheet').open",timeout=60000); g.wait_for_timeout(500); g.evaluate("c=>{document.querySelector('#sheet textarea').value=c;[...document.querySelectorAll('#sheet button')].find(b=>b.textContent==='Load code').click()}",code); g.wait_for_timeout(2500); say('code offer:',g.evaluate(sheet)); press(g,'Not now'); g.wait_for_timeout(700)
    # hike on as Clementine, then back up in the new game
    g.evaluate("()=>{[...document.querySelectorAll('#lnNames button')].find(b=>/Clementine/.test(b.textContent)).click()}"); g.wait_for_timeout(500); g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(9000)
    say('hiking',g.evaluate("(S=>JSON.stringify([S.name,+(S.s/1609.344).toFixed(1),+(S.hiked/1609.344).toFixed(1),S.day,S.cash,S.journal.length,Object.keys(JSON.parse(localStorage.getItem('at-hike-photos')||'{}'))]))(__btl.trail.S())")); g.screenshot(path='clem.png')
    g.evaluate("document.querySelector('#menu [data-backup],[data-backup]').click()"); g.wait_for_timeout(800)
    with g.expect_download() as d: g.evaluate("document.querySelector('#backupBox [data-b=file]').click()")
    d.value.save_as('new.txt'); j=json.load(open('new.txt')); say('new file: born',bool(j.get('born')),len(json.dumps(j.get('born'))),list(j['hikes'])); c.close()
    # 5. a new phone without anybody
    c,g=page(b,412,760,True,{}); g.wait_for_selector('#sheet .namer'); g.wait_for_timeout(1500); say('new phone:',g.evaluate(sheet))
    with g.expect_file_chooser() as fc: g.evaluate("[...document.querySelectorAll('#sheet button')].find(b=>b.textContent==='I have a hiker file').click()")
    fc.value.set_files('new.txt'); g.wait_for_timeout(3000); say(g.evaluate(sheet)); press(g,'Bring'); g.wait_for_timeout(8000); say(names(g),'visitor',g.evaluate("localStorage.getItem('at-visitor')"),'hair',g.evaluate("JSON.parse(__app.UI.store()[0].s).hair"),j['born']['s'].get('hair')); g.screenshot(path='phone.png')
    g.evaluate("document.querySelector('#lnGo').click()"); g.wait_for_function("window.__btl.trail&&window.__booted"); g.wait_for_timeout(6000); say('hiking',g.evaluate("(S=>JSON.stringify([S.name,+(S.s/1609.344).toFixed(1),S.cash]))(__btl.trail.S())")); c.close()
    b.close()
