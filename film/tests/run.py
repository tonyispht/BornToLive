from studio import *
# run.py [W H q mile hour owner|donor stills|nostills tag]: a film from the studio, without drawing, with a still after every new caption.
# QS='?plain' runs it without the handle. ENDWAIT=ms waits at the end (45000 for the walkthrough, while the game starts afresh).
# FROM=part begins there. REAL=part draws that part for real (slow) with a still every EVERY pictures. FILM=birds|tour
A = sys.argv[1:]; W = int(A[0]) if A else 960; Hh = int(A[1]) if len(A) > 1 else 540; q = A[2] if len(A) > 2 else 'high'; mile = float(A[3]) if len(A) > 3 else 30.6; hour = float(A[4]) if len(A) > 4 else 10.5
owner = (A[5] if len(A) > 5 else 'owner') == 'owner'; stills = (A[6] if len(A) > 6 else 'stills') == 'stills'; tag = A[7] if len(A) > 7 else 'b'
FROM = os.environ.get('FROM', ''); REAL = os.environ.get('REAL', ''); EVERY = int(os.environ.get('EVERY', '40')); FILM = os.environ.get('FILM', 'birds'); STOPAT = float(os.environ.get('STOPAT', '0')); SHOTS = [float(x) for x in os.environ.get('SHOTS', '').split(',') if x]
os.makedirs('/tmp/film', exist_ok=True)
with sync_playwright() as p:
    r = Studio(p, W, Hh, 1, q, mile=mile, hour=hour, owner=owner)
    print('ready?', repr(r.g.evaluate("(()=>{document.querySelector('#clap').click();return [document.querySelector('#say').textContent,document.body.className]})()"))); r.g.evaluate("document.body.classList.remove('menu')")
    r.blind(True); r.step(200)          # the welcome notice goes
    snap = r.g.evaluate("Object.fromEntries(Object.entries(localStorage))")
    r.g.evaluate("([f,a])=>{__studio.start(f,a||undefined)}", [FILM, FROM]); last = ''; k = 0; t0 = r.n; seen = 0; nn = 0; part = ''; real = False
    while True:
        r.step(1); i = r.info(); k += 1
        for n in r.g.evaluate("n=>__studio.notes.slice(n)", nn):
            nn += 1; say('NOTE', round((r.n - t0) / 30, 1), n[1:])
            if n[1] == 'part':
                part = n[2]; want = part == REAL
                if part == 'pack': SHOTS += [(r.n - t0) / 30 + 5.3, (r.n - t0) / 30 + 9.8]
                if want != real: real = want; r.blind(not real); say('drawing for real' if real else 'drawing off')
        if i['cap'] != last:
            last = i['cap']; say('CAP', round((r.n - t0) / 30, 1), repr(last), {a: (round(b, 1) if isinstance(b, float) else b) for a, b in i['now'].items()}); seen = r.n
        if real and k % EVERY == 0: r.shot(f"/tmp/film/{tag}-real-{round((r.n - t0) / 30 * 10):04d}.jpg"); say('real still', round((r.n - t0) / 30, 1), i['now'], 'veil', i['veil'])
        if stills and not real and seen and r.n - seen == 55 and last: r.still(f"/tmp/film/{tag}-{round((r.n - t0) / 30):03d}.jpg"); seen = 0
        if SHOTS and (r.n - t0) / 30 >= SHOTS[0]: r.still(f"/tmp/film/{tag}-at-{round(SHOTS.pop(0) * 10):04d}.jpg", not real)
        if k % 150 == 0: say('t', round((r.n - t0) / 30, 1), i['now'], 'veil', i['veil'])
        if STOPAT and (r.n - t0) / 30 >= STOPAT and i['run']: STOPAT = 0; r.g.evaluate("__studio.stop()"); say('STOP asked')
        if not i['run'] and k > 30: break
        if k > 30 * 240: print('TOO LONG'); break
    say('END', round((r.n - t0) / 30, 1), r.info())
    if FILM != 'tour':
        r.step(120); print('after', r.f.evaluate("(()=>{const s=window.__film&&__film.S;return s?[s.s,s.hiked,s.mode,!!s.visit,__film.mode(),__film.flight.F.mode,document.querySelector('#beastBar').className]:['no handle',document.querySelector('#beastBar').className,document.querySelector('.hudMile,#mile')?.textContent]})()"), r.g.evaluate("__studio.now()")); r.still(f'/tmp/film/{tag}-after.jpg', False)
    r.g.evaluate("__vt.free()")          # the studio runs by the real clock again; the game in the frame is left alone while it starts afresh
    r.g.wait_for_timeout(int(os.environ.get('ENDWAIT', '12000')))
    now = r.g.evaluate("Object.fromEntries(Object.entries(localStorage))"); ch = sorted(k for k in set(snap) | set(now) if snap.get(k) != now.get(k)); print('storage changed:', ch, 'keys', len(snap), len(now))
    try: r.shot(f'/tmp/film/{tag}-end.jpg')
    except Exception as e: print('no end shot', str(e)[:100])
    print('last', r.g.evaluate("__studio.last"), 'parent errs', r.g.evaluate("__vt.errs"))
    print('frames now', [x.url[-40:] for x in r.g.frames], 'body', r.g.evaluate("document.body.className"), 'veil', r.g.evaluate("getComputedStyle(document.querySelector('#veil')).opacity"))
    r.close()
