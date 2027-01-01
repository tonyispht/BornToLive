from base import *
import subprocess,threading
# panemem.py <max texture or 0>: what one view costs: the graphics process' memory and the list of large textures
exec(open('four.py').read().split("with sync_playwright")[0].split("import threading")[1])
P={'appalachian-trail':{'aaaa1111':['Juniper',30*MI]},'pacific-crest-trail':{},'continental-divide-trail':{},'florida-trail':{}}
MX=int(sys.argv[1]) if len(sys.argv)>1 else 0
def rss(): 
    o=subprocess.run("ps -eo rss,args | grep -- '--type=' | grep -v grep",shell=True,capture_output=True,text=True).stdout; r={}
    for l in o.splitlines():
        a=l.split(None,1); k=a[1].split('--type=')[1].split()[0]; r[k]=r.get(k,0)+int(a[0])//1024
    return r
HOOK="""(()=>{const MX=%d,P=WebGL2RenderingContext.prototype,T=window.__tex=new Map();let cur={};const gp=P.getParameter;if(MX)P.getParameter=function(k){return k===0x0D33?MX:gp.call(this,k)};
const b=P.bindTexture;P.bindTexture=function(t,x){cur[t]=x;return b.call(this,t,x)};const note=(g,t,w,h,d,f,m)=>{const x=cur[t>=0x8515&&t<=0x851A?0x8513:t];if(x){const B={0x881A:8,0x8814:16,0x8D7C:4,0x8C43:4,0x8C3A:4,0x8229:1,0x822B:2,0x8CAC:4,0x81A6:4,0x81A5:2}[f]||4;T.set(x,{w,h,d,f:f.toString(16),mb:w*h*d*B*(m?1.33:1)*(t===0x8513?6:1)/1e6})}};
const s=P.texStorage2D;P.texStorage2D=function(t,l,f,w,h){note(this,t,w,h,1,f,l>1);return s.apply(this,arguments)};const s3=P.texStorage3D;P.texStorage3D=function(t,l,f,w,h,d){note(this,t,w,h,d,f,l>1);return s3.apply(this,arguments)};
const i=P.texImage2D;P.texImage2D=function(t,l,f,w,h){if(l===0){if(arguments.length>6)note(this,t,w,h,1,f,false);else{const o=arguments[5];note(this,t,o?.width||0,o?.height||0,1,f,false)}}return i.apply(this,arguments)};const d=P.deleteTexture;P.deleteTexture=function(x){T.delete(x);return d.call(this,x)};
const BF=window.__buf=new Map();let cb={};const bb=P.bindBuffer;P.bindBuffer=function(t,x){cb[t]=x;return bb.call(this,t,x)};const bd=P.bufferData;P.bufferData=function(t,x){if(cb[t])BF.set(cb[t],(typeof x==='number'?x:x?.byteLength||0)/1e6);return bd.apply(this,arguments)};const db=P.deleteBuffer;P.deleteBuffer=function(x){BF.delete(x);return db.call(this,x)};
})()"""%MX
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS+['--enable-precise-memory-info']); c=b.new_context(viewport={'width':412,'height':860},has_touch=True,service_workers='block'); c.route('**/*',lambda r: r.fulfill(path='/home/claude/dev/BornToLive/miles/index.html',content_type='text/html') if '&pane=' in r.request.url else ok(r)); c.add_init_script("Object.defineProperty(navigator,'webdriver',{get:()=>false});"+HOOK); c.route_web_socket('**/room',sock); g=c.new_page(); g.set_default_timeout(300000); g.on('pageerror',lambda e:print('ERR',str(e)[:200],flush=True))
    g.goto(R+'PCT/news.json'); g.evaluate("localStorage.setItem('adminKey','test')"); g.goto(R+'AppalachianTrail/four/'); g.wait_for_timeout(3000); say('before',rss()); g.wait_for_function("V[0].state==='on'"); g.wait_for_timeout(25000); say('after',rss())
    print(g.evaluate("""()=>{const w=V[0].f.contentWindow,T=[...w.__tex.values()].sort((a,b)=>b.mb-a.mb),B=[...w.__buf.values()];return {tex:T.reduce((a,t)=>a+t.mb,0)|0,n:T.length,buf:B.reduce((a,t)=>a+t,0)|0,top:T.slice(0,32).map(t=>[t.w,t.h,t.d,t.f,t.mb|0].join(' '))}}""")); g.screenshot(path=f'pm{MX}.png',timeout=120000); b.close()
