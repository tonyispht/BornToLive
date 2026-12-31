// NO FREEZES, AND TODAY'S MILES (players' reports, 2026-12-30: "freezing up quite a bit since the new update, even with graphics set to low", "page goes unresponsive when making hiker card").
// Edits at build time, merged into build.mjs like beauty.mjs and walk.mjs. What was wrong, measured:
// - the player's body was drawn with every triangle on the trail (300,000 a frame, a third of the whole picture on Low): the light version was only used at home. See born-lean.js
// - the other hikers' drawing programs used to be ready because the player shared them. Now the first hikers met on the way had them built in the middle of a step, and after
//   2.5 seconds they were shown whether that was done or not: the page stood still until it was. They are now made ready ahead of time, and nobody is shown too early
// - every other hiker was put together in one go (0.2 s on a fast computer, a second or more on a phone), a dozen of them in the first minute. Now it is done in small steps
const YIELD = 'yield; ';
// fires and lamps without a light of their own, see src/steady.js. The names of the files that have some (not every trail has all of them)
export const LAMPS = ['build.js', 'depot.js', 'stores.js', 'damascus.js', 'townlife.js'];
const lamps = (t) => (/new THREE\.(Point|Spot)Light\(/.test(t) ? "import { PointLamp, SpotLamp } from '@btl/steady.js';\n" + t.replace(/new THREE\.(Point|Spot)Light\(/g, 'new $1Lamp(') : t);
export const smooth = (swap) => {
  const before = (t, line) => swap(t, line, YIELD + line);
  return {
    ...Object.fromEntries(LAMPS.map((f) => [f, lamps])),
    'people/person.js': (t) => {
      t = swap(t, '  build() {\n    const T0', '  // later: only begun here, and finished step by step by warm() in crowd.js\n  build() { if (this.opts.later) { this.opts.later = false; this.steps = this.making(); return; } for (const _ of this.making()); }\n  *making() {\n    const T0');
      for (const l of ['const young = (look.age ?? 30) < 18;', 'const N = bodyNormals(P);', 'let Nc = N;', 'let Pc = P;', 'const rig = this.rig = new THREE.Group();', 'if (barefoot) shoeTop = 9;', 'if (bib || tucked || early) dressTop();', 'if (tall) shoeG = LY.fit(', 'if (!bib && !tucked && !early) dressTop();', "sew(shoeG, 'shoes',", "sew(botG, 'bottom',", "sew(topG, 'top',", 'const cloth = { Q: LY.skin', 'if (use.hip) sew(', 'const TAILS = {', 'if (use.beard && !muffled)', "const hat = look.hat?.kind;\n", 'const pics = skinPictures(full,', 'const bg = new THREE.BufferGeometry(), NR', 'if (!shoeIt && !barefoot) for (const m of buildShoes', 'const lay = this.lay = pack', 'if (pack && pack.kind', 'this.gait = new Gait(this);']) t = before(t, l);
      return t;
    },
    'people/crowd.js': (t) => {
      t = swap(t, 'export const built = (id)', `// the same, a few milliseconds at a time, and with its drawing programs and pictures made ready before anybody meets it
function begin(id, done) {
  const spec = specOf(id), p = new Person(spec.look, { ...NPC, pack: spec.pack, later: true });
  const go = () => { if (cache.has(id)) return done(); const t0 = performance.now(); try { do { if (p.steps.next().done) { if (spec.look.overBraid) { overBraid(p, spec.look.overBraid); p.onbuild = () => overBraid(p, spec.look.overBraid); } p.id = id; cache.set(id, p); window.__btl.soon?.(p.group); return done(); } } while (performance.now() - t0 < 5); } catch (e) { console.warn(e); return done(); } setTimeout(go, 24); };
  go();
}
export const built = (id)`);
      return swap(t, 'try { if (!cache.has(id)) hiker(id); } catch (e) { console.warn(e); } setTimeout(next, 700);', 'const on = () => setTimeout(next, 700); if (cache.has(id)) on(); else begin(id, on);');
    },
    'ease.js': (t) => {
      t = swap(t, 'if (o.layers.mask === 0) o.layers.mask = mask; };', 'if (o.layers.mask === 0) o.layers.mask = mask; }, late = (e) => (e.mats.size || e.wait.length ? 9000 : LONGEST);      // shown too early, the page would stand still until its programs are done');
      t = swap(t, 't0 - e.t > LONGEST', 't0 - e.t > late(e)');
      t = swap(t, 'let gone = e.x !== scene;', 'let gone = e.x !== scene && !e.keep;');
      return swap(t, 'start() { on = true; meet(scene, false); }', 'start() { on = true; meet(scene, false); }, soon(x) { if (!on) return; const n = quiet.length; meet(x, false); if (quiet.length > n) quiet[quiet.length - 1].keep = true; }, get left() { return queue.length + quiet.length; }');
    },
    'main.js': (t) => {
      t = swap(t, 'farLights.sun.castShadow = false;', "farLights.sun.castShadow = false; window.__btl.soon = (x) => ease.soon(x);");
      t = swap(t, 'scene.add(camera);', 'scene.add(camera); steadyLights(scene);'); t = swap(t, 'import ', "import { steady, steadyLights } from '@btl/steady.js';\nimport ");
      t = t.replaceAll('post.render(scene, camera', "(steady(scene, camera), window.__btl.lean?.(camera, cfg.quality), post).render(scene, camera");
      // the card waits, with the page alive, until everything in its picture is ready to be drawn
      t = swap(t, 'const heroCopy = portrait();', 'for (const t0 = performance.now(); ease.left && performance.now() - t0 < 8000;) await new Promise((r) => setTimeout(r, 60)); await new Promise((r) => setTimeout(r, 60)); if ($(\'boardBox\').classList.contains(\'hidden\')) return;\n  const heroCopy = portrait();');
      // miles walked since the day began (a player's wish, 2026-12-30). days.js notes the miles at every new day: at midnight and at every night slept
      t = swap(t, "▼S'}</small>`;", "▼S'}</small>${S.visit || S.fest ? '' : `<span class=\"tdy\">👣 ${(Math.max(0, S.hiked - (S.dayMi ?? S.hiked)) / D.MI * per('mi')).toFixed(1)} ${unit('mi')} today</span>`}`;");
      // High or Medium chosen by hand is never changed behind the player's back, but whoever crawls along on it is told once a visit what helps (report AT-10: 18 pictures a second on High)
      t = swap(t, '!(auto || ultraFixed)', '!(auto || !cfg.autoQ && cfg.quality !== \'low\')');
      t = swap(t, '  climb(fps);\n', "  if (!auto && !ultraFixed) { perf.slow = fps < 24 ? perf.slow + 1 : 0; if (perf.slow >= 3 && !perf.warned) { perf.warned = true; toast(QNAME[cfg.quality] + ' is heavy for this device', 'for smoother play: Menu › Graphics › Auto', 7); } return; }\n  climb(fps);\n");
      return t;
    },
    // Leaves cover most of the screen several times over. Their shades of green and the darkness of the thickets are worked out at the corners of every spray now, not in every pixel,
    // and the snow pattern only while there is snow (the owner's phone: 34 to 41 pictures a second on High, 60 before the new look)
    'materials.js': (t) => {
      t = swap(t, "varying vec3 vRest;\\nattribute vec4 aGrow;", "varying vec3 vRest, vJ; uniform sampler2D tNoise; float jn1(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); i=mod(i,256.); return textureLod(tNoise, (i+f+0.5)/256.0, 0.0).r; }\\nattribute vec4 aGrow;");
      t = swap(t, '      ${INST}\n      if (vLod.x <= 0.0', '      vJ = vec3(jn1(vRest.xz*1.9 + vRest.y*2.3), jn1(vRest.zx*3.7 - vRest.y*3.1 + 40.0), mix(0.50, 1.16, smoothstep(0.32,0.66, jn1(vRest.xz*0.13)*0.65 + jn1(vRest.xz*0.47+4.0)*0.35)));\n      ${INST}\n      if (vLod.x <= 0.0');
      t = swap(t, 'h1 = cs_n(vRest.xz*1.9 + vRest.y*2.3), h2 = cs_n(vRest.zx*3.7 - vRest.y*3.1 + 40.0)', 'h1 = vJ.x, h2 = vJ.y');
      t = swap(t, 'float jt = jthick(vW.xz)', 'float jt = vJ.z');
      t = swap(t, "sh.fragmentShader = 'varying vec3 vRest; varying float vSeen;", "sh.fragmentShader = 'varying vec3 vRest, vJ; varying float vSeen;");
      return swap(t, 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6,0.66,0.74), uSnow*0.75', 'if (uSnow > 0.003) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6,0.66,0.74), uSnow*0.75');
    },
    'stats.js': (t) => swap(t, "row('Trail position',", "(S.visit || S.fest || S.dayMi === undefined ? '' : row('Walked today', `${(Math.max(0, S.hiked - S.dayMi) / 1609.344).toFixed(1)} mi`)) + row('Trail position',")
  };
};
