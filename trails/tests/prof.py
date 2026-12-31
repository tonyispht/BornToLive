from base import *
import collections
# which: live page. Measures long frames while walking and the hiker card, with a CPU profile
def top(prof,n=22):
    N={x['id']:x for x in prof['nodes']}; self_=collections.Counter(); par={}
    for x in prof['nodes']:
        for k in x.get('children',[]): par[k]=x['id']
    tot=collections.Counter()
    for s,d in zip(prof['samples'],prof['timeDeltas']):
        f=N[s]['callFrame']; self_[(f['functionName'],f['lineNumber'],f['columnNumber'])]+=d; seen=set(); k=s
        while k:
            f=N[k]['callFrame']; q=(f['functionName'],f['lineNumber'],f['columnNumber'])
            if q not in seen: seen.add(q); tot[q]+=d
            k=par.get(k)
    print(' self'); [print('  ',round(v/1000),'ms',k) for k,v in self_.most_common(n)]; print(' total'); [print('  ',round(v/1000),'ms',k) for k,v in tot.most_common(n*2)]
if __name__=='__main__':
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); L=LOOKS['Ridge runner']
    keep={'at-hike-v1':hike('at',s=249.76*MI,hiked=250.1*MI,look=L,day=17,hour=8.6),'trails-hiker':json.dumps({'look':L,'name':'Maple','from':'at','t':5}),'at-net':'0'}
    c,g=page(b,640,360,False,keep); walk(g); d=c.new_cdp_session(g); d.send('Profiler.enable')
    g.evaluate("()=>{window.LF=[];let l=performance.now();(function f(){const n=performance.now();LF.push(n-l);l=n;requestAnimationFrame(f)})()}")
    d.send('Profiler.start'); g.evaluate("document.querySelector('#walk').click()"); g.wait_for_timeout(45000); r=d.send('Profiler.stop')['profile']
    f=sorted(g.evaluate("LF.splice(0)")); say('walk frames',len(f),'median',round(f[len(f)//2]),'worst',[round(x) for x in f[-8:]]); top(r)
    g.evaluate("document.querySelector('#walk').click()"); g.wait_for_timeout(1000); g.evaluate("LF.splice(0)")
    d.send('Profiler.start'); g.evaluate("()=>{const x=document.createElement('button');x.dataset.card='dl';document.body.append(x);x.click()}"); g.wait_for_timeout(60000); r=d.send('Profiler.stop')['profile']
    f=sorted(g.evaluate("LF.splice(0)")); say('card frames',len(f),'worst',[round(x) for x in f[-8:]],'toast',g.evaluate("document.querySelector('#toast').innerText")); top(r); g.screenshot(path='/home/claude/t/card.png')
    b.close()
