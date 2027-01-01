# pub.py <file.json>: publish everything: {news:[..], entries:[..], msg:"", docs:""}. Build, start all four, Trailhead, commit, push, confirm
import json,subprocess as sp,sys,time,re
H='/home/claude/'; q=json.load(open(sys.argv[1])); R=['AppalachianTrail','PCT','CDT','FloridaTrail']
def run(c,cwd=H+'BornToLive',t=590): r=sp.run(c,shell=True,cwd=cwd,capture_output=True,text=True,timeout=t); return (r.stdout+r.stderr).strip()
step=sys.argv[2]
if step=='build':
    p=H+'BornToLive/trails/news.txt'; t=open(p).read(); new='\n'.join(q['news'])+'\n'
    if q['news'] and not t.startswith(new): open(p,'w').write(new+t)
    if q.get('docs'):
        p=H+'BornToLive/trails/docs/design.md'; d=open(p).read()
        if q['docs'] not in d: open(p,'a').write('\n'+q['docs']+'\n')
    print(run('LIVE=1 node trails/build.mjs ../AppalachianTrail | tail -1; node trails/deploy.mjs /home/claude | tail -1; ln -sfn /home/claude/BornToLive ../serve2/BornToLive; cut -d" " -f1 miles/version.txt'))
if step=='push':
    V=open(H+'BornToLive/miles/version.txt').read().split()[0]; T=H+'AppalachianTrail/trailhead/'; u=json.load(open(T+'updates.json'))
    if q['entries'] and u['updates'][0]['title']!=q['entries'][0]['title']: u['updates'][:0]=q['entries']
    u['upto']=V; json.dump(u,open(T+'updates.json','w'),indent=1,ensure_ascii=False); s=json.load(open(T+'stats.json')); s['versions']={k:V for k in s['versions']}; json.dump(s,open(T+'stats.json','w'),indent=1)
    m=f"{q['msg']} ({V})\n\nCo-Authored-By: Claude <noreply@anthropic.com>"; open('/tmp/msg','w').write(m); C='git add -A && git commit -qF /tmp/msg; git pull -q --no-rebase --no-edit origin main 2>&1 | tail -2; git push -q origin HEAD:main 2>&1 | grep -v "^remote"'
    print('btl',run(C))
    for i in range(50):
        if run(f'curl -s "https://tonyispht.github.io/BornToLive/miles/version.txt?{i}{time.time()}"').split()[:1]==[V]: print('up',i); break
        time.sleep(8)
    for r in R: print(r,run(C,H+r))
    time.sleep(45)
    for r in R:
        for i in range(25):
            x=run(f'curl -s "https://tonyispht.github.io/{r}/?{i}{time.time()}" | grep -o \'game-version" content="[^"]*\'')
            if V in x: break
            time.sleep(8)
        print(r,x[-18:])
