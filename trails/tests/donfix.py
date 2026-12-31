from base import *
import re
# donfix.py: the owner's all-trails page with a server that stumbles: no error may show when the second try works. A made-up key; nothing leaves this machine
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for fails in (2,99):
        n=[0]
        def rt(r):
            u=r.request.url
            if '127.0.0.1' in u or u.startswith(('data:','blob:')): return r.continue_()
            if u.split('?')[0].endswith('/admin/donors'):
                n[0]+=1; H={'access-control-allow-origin':'*','access-control-allow-headers':'*'}
                if r.request.method=='OPTIONS': n[0]-=1; return r.fulfill(status=204,headers=H)
                return r.fulfill(status=500,json={'error':'Something went wrong on our side. Try again.'},headers=H) if n[0]<=fails else r.fulfill(json={'linked':True,'test':0,'live':1767000000000,'rows':[]},headers=H)
            r.fulfill(json={},headers={'access-control-allow-origin':'*','access-control-allow-headers':'*'})
        c=b.new_context(viewport={'width':412,'height':800},service_workers='block'); c.route('**/*',rt); g=c.new_page(); g.goto(R+'AppalachianTrail/all-trails.html'); g.evaluate("for(const k of ['adminKey','at-dev'])localStorage.setItem(k,'test')"); g.reload(); g.wait_for_timeout(1200)
        g.wait_for_timeout(3000); f=lambda t:print(fails,t,'calls',n[0],repr(g.evaluate("document.querySelector('#donList')?.textContent.slice(0,90)"))); f('3 s'); g.wait_for_timeout(5000); f('8 s'); g.wait_for_timeout(14000); f('22 s'); c.close()
    b.close()
