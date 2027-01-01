from base import *
import base
# compass.py [w h]: the compass on the trail, walking free, turned round, off the path; and the menu
import sys
W,H=(int(sys.argv[1]),int(sys.argv[2])) if len(sys.argv)>2 else (412,760); K='a9b5835dd1a8165b828deb20487a840e336051b4a170f139160c3aadf98568c1'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c,g=page(b,W,H,True,{'at-hike-v1':hike('at',s=30.6*MI,hiked=60*MI,look=LOOKS['Ridge runner'],day=9,hour=11),'at-net':'0','adminKey':'test','at-dev':K},'at'); walk(g); J=g.evaluate; d=c.new_cdp_session(g); g.screenshot(path='cmp0.png',timeout=120000)
    q=J("(()=>{const r=document.querySelector('#stick').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()")
    def push(dx,dy,ms): d.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':q[0],'y':q[1]}]}); [d.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':q[0]+dx*k/8,'y':q[1]+dy*k/8}]}) for k in range(1,9)]; g.wait_for_timeout(ms)
    up=lambda:d.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    push(0,40,9000); g.wait_for_timeout(9000); g.screenshot(path='cmp1.png',timeout=120000); up(); g.wait_for_timeout(1500); push(-40,0,16000); up(); g.wait_for_timeout(2000); g.screenshot(path='cmp2.png',timeout=120000)
    J("document.querySelector('#menuBtn').click()"); g.wait_for_timeout(1200); J("[...document.querySelectorAll('#menu button')].find(e=>/Screen/.test(e.textContent)).click()"); g.wait_for_timeout(1200); g.screenshot(path='cmp3.png',timeout=120000); print(J("(()=>{const m=document.querySelector('#menu');return [m.scrollHeight,m.clientHeight,!!document.querySelector('#cmpSel')]})()")); b.close()
from PIL import Image
o=Image.new('RGB',(W*4,H)); [o.paste(Image.open(f'cmp{i}.png').convert('RGB'),(W*i,0)) for i in range(4)]; o.save('cmp.png')
