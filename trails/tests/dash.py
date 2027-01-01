from base import *
# dash.py: the report window of the dashboard with a pretend server: connect, send to Claude, see the result, change the answer, send it
S={'linked':False,'rows':[],'log':[]}; rep=[{'id':32,'at':int(time.time()*1000)-3600000,'kind':'looks','text':'Shaking trees (glitchy)','contact':'a@b.c','info':json.dumps({'name':'Maple','cid':'secret-cid','mile':2107.8,'v':'v1','open':161}),'pic':1,'state':'open','reply':'','reply_at':0,'seen_at':0,'sent':2,'tag':'ab12','label':'AT-32'}]
def api(r):
    u=r.request.url; b=json.loads(r.request.post_data) if r.request.post_data else None
    if '127.0.0.1' in u: return r.continue_()
    if 'workers.dev' not in u: return r.abort()
    p=u.split('/api/')[1].split('?')[0]; out={}
    if b is not None: S['log'].append((p,b))
    if p=='admin/reports': out={'open':1,'rows':rep if 'ai-showcase' in u else []}
    elif p=='admin/reports/image': out={'img':'data:image/jpeg;base64,aGVsbG8='}
    elif p=='admin/fix': out={'linked':S['linked'],'rows':S['rows']}
    elif p=='admin/fix/link': S['linked']=bool(b.get('url')); out={'ok':True}
    elif p=='admin/fix/send': S['rows']=[{'id':1,'label':b['label'],'at':int(time.time()*1000),'state':'sent','note':'','draft':'','version':'','url':'https://claude.ai/code/session_1','done_at':0}]; out={'ok':True}
    elif p=='admin/reports/reply': rep[0]['reply']=b['text']; rep[0]['reply_at']=1; out={'ok':True}
    elif p=='admin/pulse': out={'online':0,'visits':0,'latest':0,'fresh':0}
    else: return r.fulfill(status=503,json={'error':'not here'},headers={'Access-Control-Allow-Origin':'*'})
    r.fulfill(json=out,headers={'Access-Control-Allow-Origin':'*'})
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); c=b.new_context(viewport={'width':412,'height':820}); c.route('**/*',api); g=c.new_page(); g.on('pageerror',lambda e:print('ERR',str(e)[:300])); g.goto(R+'PCT/news.json'); g.goto(R+'AppalachianTrail/all-trails.html'); g.wait_for_timeout(3000)
    J=g.evaluate; g.fill('#gateKey','x'); J("document.querySelector('#gate').requestSubmit()"); g.wait_for_timeout(3500); g.wait_for_selector('[data-rep]',timeout=90000); g.click('[data-rep]'); g.wait_for_timeout(1000); J("document.querySelector('[data-setfix]').scrollIntoView({block:'center'})"); g.screenshot(path='da00.png'); g.click('[data-setfix]'); say('opens the setup:',J("[document.querySelector('#donSetup2').open,document.querySelector('#rep').open]")); g.fill('#fixTok','sk-ant-x'); J("document.querySelector('#reports').scrollIntoView()"); g.screenshot(path='da0.png'); g.click('#fixForm button'); g.wait_for_timeout(1200); say(g.inner_text('#fixMsg'),'|',J("document.querySelector('#fixLink').textContent"),'| address filled in:',S['log'][-1][1]['url'].endswith('/fire'))
    g.wait_for_selector('[data-rep]',timeout=90000); g.click('[data-rep]'); g.wait_for_timeout(1500); g.fill('#fixSay','same as AT-33'); J("document.querySelector('#fixSay').scrollIntoView({block:'center'})"); g.screenshot(path='da1.png'); g.click('[data-fix]'); g.wait_for_timeout(1500); J("document.querySelector('#rep').scrollTop=200"); g.screenshot(path='da2.png'); say('starts by itself, no message to send:','Claude has been on it' in g.inner_text('#rep') and 'press send' not in g.inner_text('#rep')); s=[x for x in S['log'] if x[0]=='admin/fix/send'][0][1]; say('sent',json.dumps(s)[:400]); say('no address, no id:','a@b.c' not in json.dumps(s) and 'secret-cid' not in json.dumps(s))
    S['rows'][0].update(state='fixed',note='The gusts were counted from the whole play time, so after hours every small change made the treetops jump. Now they move evenly. Checked in numbers and in Maine.',draft='Thank you for the report! After a few hours of play the wind shook the treetops. It is fixed: refresh the game to get it.',version='v2027.01.01.1504',done_at=int(time.time()*1000)); J("document.querySelector('[data-close2]').click()"); g.reload(); g.wait_for_selector('[data-rep]',timeout=90000); g.wait_for_timeout(1500); g.click('[data-rep]'); g.wait_for_timeout(1500); J("document.querySelector('#repText').scrollIntoView({block:'end'})"); g.screenshot(path='da3.png'); say('box:',g.input_value('#repText')); g.fill('#repText',g.input_value('#repText')+' Happy trails!'); g.click('[data-answer="1"]'); g.wait_for_timeout(1500); say('player gets:',rep[0]['reply']); b.close()
