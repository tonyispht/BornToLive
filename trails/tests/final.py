from base import *
import sys
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS)
    for T,s in (('at',2188.6),('pct',1500.2),('cdt',2800.2),('ft',1000)):
        c,g=page(b,360,560,True,{T+'-hike-v1':hike(T,s=s*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=1,hour=11),T+'-net':'0','trails-fps':'1'},T); walk(g); say(T,g.evaluate("[document.querySelector('meta[name=game-version]')?.content,!!document.querySelector('#gaveSel'),document.querySelector('#fps')?.textContent,document.querySelector('#hud,#next')?.textContent.slice(0,60)]")); c.close()
    h=open('ad2.html','w'); b.close()
