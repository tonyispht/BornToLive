from base import *
import base
# lbs.py: the weight in the creator is the weight on the trail, also for a hike that began with the old guess; what was lost on the way stays lost
ok0=ok; base.ok=lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if any('8132/'+x+'/?' in r.request.url for x in D.values()) else ok0(r)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); h=json.loads(hike('at',s=30*MI,hiked=60*MI,look=LOOKS['Ridge runner'],day=9,hour=11)); h['S'].update(bw=188,bw0=193,bwShown=188,bwMark=190,bwLo=188,bwHi=193,bwLog=[[1,193,3000,4000,1]])
    c,g=page(b,412,760,True,{'at-hike-v1':json.dumps(h),'at-net':'0'},'at'); print('stored',g.evaluate("(()=>{const s=JSON.parse(localStorage['at-hike-v1']).S;return [s.bw,s.bw0,s.bwC,s.bwT]})()")); walk(g); print(g.evaluate("(()=>{const s=__btl.trail.S(),a=__btl.app;return {creator:a.Char.lbs,own:a.S.wtSep?a.S.wtOwn:0,bw:s.bw,bw0:s.bw0,lo:s.bwLo,log:s.bwLog,c:s.bwC}})()")); b.close()
