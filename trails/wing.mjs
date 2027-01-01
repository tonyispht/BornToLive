// Flying as at home, on every trail, for the developer (owner, 2026-12-31): a button of his own, and src/born-wing.js for how it flies. Edits at build time, merged into build.mjs.
const ME = "F.kind === 'person'";
export const wing = (swap) => ({
  'flight.js': (t) => {
    t = swap(t, "import { clamp, lerp } from './util.js';", "import { clamp, lerp } from './util.js';\nimport { makeSelf } from '@btl/born-wing.js';");
    t = swap(t, '  const api = {\n', '  const self = makeSelf(F, floor, X);\n  const api = {\n');
    t = swap(t, "off() { F.mode = 'ground';", "off() { self.off(); F.mode = 'ground';");
    t = swap(t, '    boost(v) { ', `    boost(v) { if (${ME} && api.flying) return self.boost(v); `);
    t = swap(t, "launch(kind, x, z, yaw) { if (F.mode === 'fly') return; ", "launch(kind, x, z, yaw) { if (F.mode === 'fly') return; if (kind === 'person') { if (F.mode !== 'ground') { F.mode = 'ground'; x = F.x; z = F.z; yaw = F.yaw; } return self.up(x, z, yaw); } F.face = null; ");
    t = swap(t, 'hover(on = !F.hover) { ', `hover(on = !F.hover) { if (${ME} && api.flying) return self.hover(on); `);
    t = swap(t, 'turn() { F.about', `turn() { if (${ME} && api.flying) return self.turn(); F.about`);
    t = swap(t, 'goHome() { ', `goHome() { if (${ME} && api.flying) return self.goHome(); `);
    t = swap(t, 'land(p = api.branch()) { ', `land(p = ${ME} ? null : api.branch()) { if (${ME}) return false; `);
    t = swap(t, 'landGround() { if (!api.flying) return false; ', `landGround() { if (!api.flying) return false; if (${ME}) return self.land(); `);
    return swap(t, '    step(dt, inp) {\n', `    step(dt, inp) {\n      if (${ME} && F.mode !== 'ground') return self.step(dt, inp);\n`);
  },
  'hikers.js': (t) => {
    t = swap(t, "    bar.innerHTML = b('data-act=\"0\"', '🔊', 'Make a noise') + (up ?", `    bar.classList.toggle('self', !!q.me);
    if (q.me) { bar.innerHTML = up ? b('data-fly="hover"', f.F.hover ? '▶' : '⏸', f.F.hover ? 'Fly forward' : 'Stop and hover') + b('data-fly="climb"', '⬆', 'Climb. Hold') + b('data-fly="ground"', '⤵️', 'Land') + b('data-fly="dive"', '⬇', 'Dive. Hold') + b('data-fly="boost"', '⚡', 'Boost: hold for speed, tap to keep it on', f.F.boost) : b('data-fly="up"', '🪽', 'Fly') + P('rear', '🙆', 'Stretch') + P('sit', '😌', 'Rest'); return; }
    bar.innerHTML = b('data-act="0"', '🔊', 'Make a noise') + (up ?`);
    t = swap(t, '↩ Me</button>`', '↩ ${KINDS[v.beast].me ? \'My hike\' : \'Me\'}</button>`');
    t = swap(t, "bar.classList.toggle('hidden', !q); if (!q) return;", "bar.classList.toggle('hidden', !q); bar.classList.remove('self'); if (!q) return;");
    return swap(t, 'goBird, grounded:', "beSelf: () => { become('person'); return S().visit?.beast === 'person'; }, goBird, grounded:");
  },
  'main.js': (t) => {
    t = swap(t, 'flight.step(dt, { turn:', `flight.step(dt, { ...selfPush(), turn:`);
    t = swap(t, 'let boostSeen = 0;\n', `let boostSeen = 0;
// the developer's own flight: what the thumb and the keys say, unbent
const hold = { climb: null, dive: null };
function selfPush() {
  if (beastNow() !== 'person') return {}; const un = (v) => (v ? Math.sign(v) * (Math.pow(Math.min(1, Math.abs(v)), 1 / 1.45) * 0.93 + 0.07) : 0), kx = -steerIn(), ky = (keys.KeyW || keys.ArrowUp || upK ? 1 : 0) - (keys.KeyS || keys.ArrowDown || dnK ? 1 : 0), key = stick.id === null && !!(kx || ky), k = key && kx && ky ? 0.707 : 1;
  return { x: key ? kx * k : clamp(kx - un(stick.turn), -1, 1), y: key ? ky * k : un(stick.lift), keys: key, inv: flyInv, climb: hold.climb !== null || !!keys.Space, dive: hold.dive !== null || !!keys.KeyC, view: heading + yawOff, solid: footSolid };
}
$('beastBar').addEventListener('pointerdown', (e) => { const w = e.target.closest?.('[data-fly=climb],[data-fly=dive]')?.dataset.fly; if (!w) return; e.preventDefault(); hold[w] = e.pointerId; e.target.closest('button').classList.add('on'); });
for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => { for (const w in hold) if (hold[w] === e.pointerId) { hold[w] = null; document.querySelector('#beastBar [data-fly=' + w + ']')?.classList.remove('on'); } }, true);
addEventListener('blur', () => { hold.climb = hold.dive = null; });
// his button: up from wherever he stands, down again with the next tap. The hike waits meanwhile, and nothing counts for it
const selfBtn = document.createElement('button'); selfBtn.id = 'selfFly'; selfBtn.type = 'button'; selfBtn.className = 'hidden'; $('lastBeast').after(selfBtn); let selfLab = '';
selfBtn.onclick = () => { if (!isOwner() || mode !== 'hike' || !started) return; audio.start(); if (beastNow() === 'person') return flight.flying ? flyDo('ground') : takeOff(); if (beastNow()) return toast('You are an animal now', 'tap ↩ Me first', 4); if (hikers?.beSelf()) takeOff(); };
function paintSelf() { const on = isOwner() && started && mode === 'hike' && !watchNow(), up = beastNow() === 'person' && flight.flying, l = up ? '⤵️' : '🦸'; selfBtn.classList.toggle('hidden', !on); if (l !== selfLab) { selfLab = selfBtn.textContent = l; selfBtn.title = up ? 'Land' : 'Fly (developer)'; selfBtn.setAttribute('aria-label', selfBtn.title); } }
`);
    t = swap(t, "hikers?.paintQuick($('lastBeast'), mode === 'hike' && started);", "hikers?.paintQuick($('lastBeast'), mode === 'hike' && started); paintSelf();");
    t = swap(t, "toast('🪽 Airborne', 'the stick steers · hold ⚡ for speed · tap a tree to land', 6);", "beastNow() === 'person' ? toast('🦸 Up you go', matchMedia('(pointer:fine)').matches ? 'hold W to fly off · a tap drifts · Shift for speed · Space up, C down · H hovers' : 'a light push drifts · push all the way up to fly off', 6) : toast('🪽 Airborne', 'the stick steers · hold ⚡ for speed · tap a tree to land', 6);");
    t = swap(t, 'const by = roam ? roam.yaw + Math.PI : playerYaw;', "const by = roam ? (flight.air && flight.F.face != null ? flight.F.face : roam.yaw) + Math.PI : playerYaw;");
    t = swap(t, 'function tapBranch(cx, cy) {\n  if (!flight.air) return;', "function tapBranch(cx, cy) {\n  if (!flight.air || beastNow() === 'person') return;");
    return swap(t, "  if (flight.air && ['KeyW',", "  if (flight.air && beastNow() === 'person' && ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'Space', 'KeyC', 'KeyH'].includes(e.code)) { e.preventDefault(); if (e.code === 'KeyH' && !e.repeat) flight.hover(); return; }\n  if (flight.air && ['KeyW',");
  }
});
