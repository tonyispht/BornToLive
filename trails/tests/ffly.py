from base import *
b0=None
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for T in ('pct','at'):
        js=open(f'/home/claude/dev/BornToLive/miles/{T}.js').read().replace('window.__booted = true;','window.__booted = true; window.__T = { get v(){ return [motes.visible, nightNow, tempNow]; } };')
        c=b.new_context(viewport={'width':412,'height':760},has_touch=True,service_workers='block'); c.route('**/*',(lambda T,js:lambda r:r.fulfill(body=js,content_type='text/javascript') if f'/{T}.js' in r.request.url else ok(r))(T,js)); g=c.new_page(); g.set_default_timeout(280000)
        h=hike(T,s=700*MI,hiked=700*MI,look=LOOKS['Ridge runner'],day=60,hour=23); g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':h,'at-net':'0'}); g.goto(R+D[T]+'/?q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); say(T,g.evaluate('__T.v')); c.close()
    b.close()
