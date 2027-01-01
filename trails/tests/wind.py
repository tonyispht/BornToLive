# wind.py: nothing that moves may be "total time x something that changes": after hours of play every small change became a jump (AT-32, AT-33)
import re
for r in ['AppalachianTrail','PCT','CDT','FloridaTrail']:
    def ed(f,*S):
        p=f'/home/claude/{r}/src/{f}'; t=open(p).read()
        for a,b,n in S:
            assert t.count(a)==n,(r,f,a,t.count(a)); t=t.replace(a,b)
        open(p,'w').write(t)
    k=lambda f:open(f'/home/claude/{r}/src/{f}').read().count('uWindDir*uTime')
    ed('sky.js',('uWindDir*uTime','uWindAt',k('sky.js')),("uWind: { value: 0.3 }, uWindDir: { value: new THREE.Vector2(0.8, 0.6) },","uWind: { value: 0.3 }, uWindDir: { value: new THREE.Vector2(0.8, 0.6) }, uGust: { value: 0 }, uWindAt: { value: new THREE.Vector2() },      // the last two: how far the gusts and the wind have come so far. Never multiply uTime by the wind: after hours of play every small change is a jump\n ",1),("uniform vec2 uWindDir; uniform highp sampler2D tNoise;","uniform vec2 uWindDir, uWindAt; uniform highp sampler2D tNoise;",1))
    ed('materials.js',('uWindDir*uTime','uWindAt',k('materials.js')),("uTime*(0.8 + uWind*1.3)","uGust",1),("'uniform float uTime, uWind, uLodK;","'uniform float uTime, uWind, uGust, uLodK;",1))
    for f in ('water.js','fontana.js'):
        try: n=k(f)
        except FileNotFoundError: continue
        if n: ed(f,('uWindDir*uTime','uWindAt',n))
    ed('main.js',("ATM.uWindDir.value.set(Math.cos(wa), Math.sin(wa));","ATM.uWindDir.value.set(Math.cos(wa), Math.sin(wa)); ATM.uGust.value += dt * (0.8 + windA * 1.3); ATM.uWindAt.value.addScaledVector(ATM.uWindDir.value, dt);",1),
      ("drift = t * (0.35 * amt + 9 * biz), sway = 0.4 + 1.1 * biz, fast = 1 + 0.9 * biz;","q = flown, dt = Math.min(0.1, Math.max(0, t - q.t)), drift = dt * (0.35 * amt + 9 * biz), sway = 0.4 + 1.1 * biz; q.t = t; q.x += wd.x * drift; q.z += wd.y * drift; q.y += dt * (1 + 0.9 * biz) * 0.11; q.a += dt * (0.8 + biz); q.b += dt * (0.6 + biz);",1),
      ("t * d[3] * 0.11 * fast","q.y * d[3]",1),("wd.x * drift + Math.sin(t * (0.8 + biz) + i)","q.x + Math.sin(q.a + i)",1),("wd.y * drift + Math.cos(t * (0.6 + biz) + i)","q.z + Math.cos(q.b + i)",1),
      ("function fallSnow(t, amt, biz = 0) {","const flown = { t: 0, x: 0, y: 0, z: 0, a: 0, b: 0 };      // how far the snow has blown so far\nfunction fallSnow(t, amt, biz = 0) {",1))
