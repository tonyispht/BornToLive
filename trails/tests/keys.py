from base import *
# keys.py: arrows, W A S D and a controller walk (Steam Deck); with the switch off they turn the view. Trail, then home
T=sys.argv[1] if len(sys.argv)>1 else 'at'; MILE={'at':2106.75,'pct':1500.2,'cdt':2800.2,'ft':1000}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':640,'height':400},service_workers='block'); page_=D[T]+'/?'; c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '8132/'+page_ in r.request.url else ok(r)); g=c.new_page(); g.set_default_timeout(240000); g.on('pageerror',lambda e:say('ERR',str(e)[:200],(e.stack or '')[:300]))
    g.add_init_script("window.__pad=null;navigator.getGamepads=()=>[window.__pad];window.mkpad=()=>({connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))})")
    g.goto(R+'PCT/news.json'); g.evaluate("o=>{for(const k in o)localStorage.setItem(k,o[k])}",{T+'-hike-v1':hike(T,s=MILE[T]*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=11),T+'-net':'0'}); g.goto(R+page_+'q=low'); g.wait_for_function("window.__btl&&__btl.ready"); g.wait_for_timeout(1500); walk(g); J=g.evaluate
    J("document.querySelectorAll('.modal:not(.hidden) [data-close]').forEach(e=>e.click())")
    pos=lambda: J("[__btl.foot.P.x,__btl.foot.P.z]"); far=lambda a,b_: round(((a[0]-b_[0])**2+(a[1]-b_[1])**2)**.5,2)
    yaw=lambda: J("(()=>{const q=window.__game;return q?.yaw??null})()")
    def hold(k,n=7000): a=pos(); g.keyboard.down(k); g.wait_for_timeout(n); z=pos(); g.keyboard.up(k); g.wait_for_timeout(1500); return far(a,z)
    for k in ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','w']: say('walks with',k,hold(k))
    J("window.__pad=mkpad();0"); g.wait_for_timeout(5000); 
    def pad(js,n=7000): a=pos(); J("()=>{"+js+"}"); g.wait_for_timeout(n); z=pos(); J("window.__pad=mkpad()"); g.wait_for_timeout(1500); return far(a,z)
    say('controller: direction pad',pad("__pad.buttons[12]={pressed:true,value:1}"),'stick',pad("__pad.axes[1]=-1"),'light',pad("__pad.axes[1]=-.45"),'at rest',pad("")); J("window.__pad=null")
    say('menu has the switch',J("[...document.querySelectorAll('#keySel option')].map(e=>e.textContent)")); J("__btl.turn.setKeys(0)"); say('switch off: left',hold('ArrowLeft'),'d',hold('d')); g.screenshot(path='k0.png',timeout=200000); g.keyboard.press('ArrowUp'); g.wait_for_timeout(4000); say('up starts the walk:',J("document.querySelector('#walk').textContent")); b.close()
