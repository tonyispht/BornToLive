from base import *
# trees.py: AT-32, AT-33: the woods of Maine draw, no shader fails, and the gust's running sum moves evenly
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARGS); keep={'at-hike-v1':hike('at',s=2106.75*MI,hiked=9*MI,look=LOOKS['Ridge runner'],day=7,hour=10),'at-net':'0'}
    c,g=page(b,keep=keep); bad=[]; g.on('console',lambda m: bad.append(m.text[:300]) if 'WebGLProgram' in m.text or 'shader' in m.text.lower() else None); walk(g); g.wait_for_timeout(15000); g.screenshot(path='tr0.png',timeout=200000)
    say('bad shaders',len(bad),bad[:2]); say(g.evaluate("(()=>{const q=window.__game?.ATM||null;return q&&[q.uGust?.value,q.uWindAt?.value]})()")); b.close()
