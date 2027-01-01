// The developer's own flight on the trails, with the rules of flying at home (Fly in src/app.js; owner's wish, 2026-12-31): two ways to be in the air.
// Hovering: a light push drifts, Climb and Dive go up and down. Flying (go): forward by itself, the stick steers. Let go and you hover right there, at that height (owner, 2027-01-01). A full push up for a moment, Go or Boost starts it; after Go it flies on by itself.
// Distances in metres, yaw as in flight.js: ahead is (-sin yaw, -cos yaw), a turn to the left is +. F.yaw is where the picture looks, F.face where the body looks.
// Not taken over from home: passing out in thin air (trails climb mountains; the ceiling is 3500 m above the ground), and the very highest speed near the ground, because the land has to keep up.
const ss = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); }, lerp = (a, b, k) => a + (b - a) * k, cl = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const CEIL = 3500;
export function makeSelf(F, floor, X) {
  let st = '', go = 0, vx = 0, vz = 0, V = 0, t = 0, held = 0, gt = 0, rise = 0, about = 0, edge = -20, path = false, lean = 0, home = false, cruise = false, loose = 0;
  const fall = () => { st = ''; go = 0; F.face = null; F.hover = false; F.boost = 0; F.v = F.speed = F.vy = F.pitch = F.roll = F.yv = F.yr = F.rush = F.boom = F.bang = F.burst = 0; vx = vz = V = 0; home = path = cruise = false; loose = 0; };
  const dash = (a = F.face) => { if (go) return; go = 1; cruise = false; loose = 0; F.hover = false; F.yaw = F.face = a; V = Math.max(6, Math.hypot(vx, vz)); F.yv = F.pt = 0; gt = 0; rise = F.alt < 24 ? 1 : 0; };
  const stop = () => { go = 0; F.hover = true; F.boost = 0; home = false; };
  const land = (p) => { if (X.waterAt(F.x, F.z).depth > 1 && !p) { X.toast('That is deep water', 'find dry ground to land', 3); return false; } st = 'land'; go = 0; F.boost = 0; F.hover = false; path = !!p; return true; };
  return {
    up(x, z, yaw) { if (F.mode === 'ground') { F.x = x; F.z = z; F.y = floor(x, z); F.yaw = yaw; } fall(); F.kind = 'person'; F.mode = 'fly'; F.face = F.yaw; F.hover = true; F.home = false; F.alt = 0; st = 'up'; t = 0; X.sound('arustle', 0.75, 0.5); },
    hover(on = go) { if (on) stop(); else { st = 'fly'; dash(); cruise = true; } }, boost(v) { F.boost = v ? 1 : 0; if (v) { st = 'fly'; home = false; dash(); } }, land, turn() { if (go) about = Math.PI; else F.yaw = F.face = wrap(F.face + Math.PI); },
    goHome() { st = 'fly'; home = true; dash(); }, off: fall,
    // inp: x right, y ahead (-1..1, as the thumb has it), climb, dive (held buttons), view (which way the picture looks), inv, keys (a keyboard drifts at a walk), solid(x, z) trunks and walls
    step(dt, inp) {
      if (!dt) return; t += dt; F.t += dt; F.bang = 0; const m = Math.min(1, Math.hypot(inp.x, inp.y)), push = m > 0.1, here = floor(F.x, F.z); F.alt = F.y - here;
      const top = Math.min(lerp(52, 110, ss(6, 240, F.alt)) + lerp(0, 190, ss(8, 190, F.alt)), lerp(75, 150, ss(60, 320, F.alt)));
      // the push of the stick, seen from the picture: ahead (-sin, -cos), right (cos, -sin)
      const sx = -Math.sin(inp.view) * inp.y + Math.cos(inp.view) * inp.x, sz = -Math.cos(inp.view) * inp.y - Math.sin(inp.view) * inp.x, a = push ? Math.atan2(-sx, -sz) : F.face; let tx = 0, ty = 0, tz = 0, resp = 2.8;
      // a full push ahead for a moment starts the flight. Keys and a direction pad a little longer: a tap still drifts (owner's Steam Deck, 2027-01-01)
      if (st === 'fly' && !go && m > 0.84 && inp.y > 0.55) { if ((held += dt) > (inp.keys ? 0.45 : 0.16)) dash(a); } else held = 0;
      if (st === 'up') { ty = 3.2; if (t > 1.1 || F.alt > 2.6) st = 'fly'; }
      if (go && !home && !about && !cruise && !F.boost && !push && !inp.climb && !inp.dive) { if ((loose += dt) > 0.25) stop(); } else loose = 0;
      if (go) {
        const sh = (u) => { const q = Math.abs(u); return q < 0.07 ? 0 : Math.sign(u) * Math.pow((q - 0.07) / 0.93, 1.45); }; let x = sh(cl(inp.x, -1, 1)), y = sh(cl(inp.y, -1, 1)); if (gt < 0.6 && y > 0 && inp.inv) y = 0; if (inp.inv) y = -y; if (inp.climb) y = 1; if (inp.dive) y = -1;
        if (x || y) { home = false; if (x) about = 0; }
        if (home) { const q = X.trail(), dx = q.x - F.x, dz = q.z - F.z, d = Math.hypot(dx, dz); if (d < 26 + V * 0.6) { stop(); F.x += 0; if (d < 9) land(true); else { home = true; go = 0; } } else { x = -cl(wrap(Math.atan2(-dx, -dz) - F.yaw) * 2, -1, 1); if (F.y > q.y + 30 + d * 0.35) y = -0.5; } }
        if (about) { x = -cl(about * 2.5, 0.25, 1); about -= F.yv * dt; if (about < 0.03) about = 0; }
        if (go) {
          const yw = -x * lerp(1.75, 1.25, ss(35, 130, V)); F.yv += (yw - F.yv) * (1 - Math.exp(-dt * (Math.abs(yw) > Math.abs(F.yv) ? 6.5 : 8.5))); F.yaw = F.face = F.yaw + F.yv * dt;
          if (rise && (F.alt > 27 || y < -0.15 || gt > 9)) rise = 0; const pw = rise && y < 0.5 ? 0.5 : y * (y > 0 ? 0.95 : 1.05); F.pt += (pw - F.pt) * (1 - Math.exp(-dt * (y ? 3.6 : 3)));
          const cruise = lerp(13, 30, ss(12, 240, F.alt)), sn = Math.sin(F.pt), want = Math.min(top, (F.boost ? top * (1 - 0.3 * Math.min(1, Math.abs(F.yv) / 1.25)) : cruise) * (1 - 0.16 * Math.max(0, sn)) + Math.max(0, -sn) * lerp(8, 34, ss(10, 150, F.alt)));
          V += want > V ? Math.min(want - V, (F.boost ? 32 + V * 0.95 : 9) * dt) : (want - V) * (1 - Math.exp(-dt * (F.boost ? 1.6 : 0.75))); ty = Math.sin(F.pt) * V;
          { const q = lerp(0.9, 0.65, ss(20, 90, V)), G = Math.max(floor(F.x + vx * q, F.z + vz * q), floor(F.x + vx * q * 0.5, F.z + vz * q * 0.5)) + lerp(1.5, 3.2, ss(12, 40, V)), need = (G - F.y) / (q * 0.8); if (ty < need) ty = need > 0 ? Math.min(V * 0.85, need) : need; }      // the ground is never flown into
          const hz = Math.sqrt(Math.max(V * V * 0.12, V * V - ty * ty)); tx = -Math.sin(F.yaw) * hz; tz = -Math.cos(F.yaw) * hz; resp = 7.5; gt += dt;
        }
      }
      if (!go && (st === 'fly' || st === 'up')) {
        F.yv *= Math.exp(-dt * 8); const drift = home && !push && !inp.climb && !inp.dive; if (!drift) home = false;
        if (drift) { const q = X.trail(), dx = q.x - F.x, dz = q.z - F.z, d = Math.hypot(dx, dz) || 1; if (d < 1.2) { home = false; land(true); } else { const v = Math.min(8.5, d + 0.8); tx = dx / d * v; tz = dz / d * v; } }
        else if (push) { const v = lerp(0.7, 8.5, Math.pow(cl((m - 0.1) / 0.86, 0, 1), 1.35)); tx = -Math.sin(a) * v; tz = -Math.cos(a) * v; F.face += wrap(a - F.face) * (1 - Math.exp(-dt * 7)); const w = wrap(F.face - F.yaw); if (Math.abs(w) < 2.6) F.yaw += Math.sin(w) * dt * 0.7 * m; }
        ty += ((inp.climb ? 1 : 0) - (inp.dive ? 1 : 0)) * lerp(4.5, 18, ss(6, 240, F.alt)); if (!push && !inp.climb && !inp.dive && st === 'fly') ty += Math.sin(t * 1.3) * 0.14; if (ty < -0.3 && F.alt < 9) ty *= lerp(0.25, 1, ss(0.3, 9, F.alt));
        if (st === 'fly' && F.alt < 0.14 && inp.dive && t > 1.6 && X.waterAt(F.x, F.z).depth < 0.9) return touch();
      }
      if (st === 'land') { ty = -Math.min(38, 1.1 + F.alt * 0.75); resp = 3; if (push && !path) { tx = -Math.sin(a) * m * 3; tz = -Math.cos(a) * m * 3; F.face += wrap(a - F.face) * (1 - Math.exp(-dt * 7)); } if (inp.climb) { st = 'fly'; F.hover = true; path = false; } else if (F.alt < 0.12) { if (X.waterAt(F.x, F.z).depth > 1) { st = 'fly'; F.hover = true; X.toast('That is deep water', 'find dry ground to land', 3); } else return touch(); } }
      const e = 1 - Math.exp(-dt * resp); vx += (tx - vx) * e; vz += (tz - vz) * e; F.vy += (ty - F.vy) * (st === 'fly' && !go && !push && !inp.climb && !inp.dive && !home ? 1 - Math.exp(-dt * 9) : e); let nx = F.x + vx * dt, nz = F.z + vz * dt;
      if (F.alt < 50 && inp.hit && Math.hypot(vx, vz) > 4 && inp.hit(F.x, F.y, F.z, vx * dt, vz * dt)) { F.bonk = { x: F.x, z: F.z, vx, vz, vy: F.vy }; return; }      // into a tree (bonk.mjs)
      if (F.alt < 12 && inp.solid) [nx, nz] = inp.solid(nx, nz);
      if (go && !X.known(nx - Math.sin(F.yaw) * 400, nz - Math.cos(F.yaw) * 400)) { if (t - edge > 14) { edge = t; X.toast('The edge of the map', 'nothing is mapped beyond here, so you turn back', 5); } home = false; about ||= Math.PI; }
      F.x = nx; F.z = nz; F.y += F.vy * dt; const g = floor(nx, nz); if (F.y < g + 0.05) { F.y = g + 0.05; if (F.vy < 0) F.vy = 0; } if (F.y > here + CEIL) F.y = here + CEIL; F.alt = F.y - g;
      // how the body answers: upright while it hovers, stretched out with speed, leaning into climbs and turns
      const hv = Math.hypot(vx, vz), sp = Math.hypot(hv, F.vy), k = (r) => 1 - Math.exp(-dt * r), fw = ss(1.2, 7, hv); F.speed = sp; F.v = go ? V : hv; F.pitch += ((sp > 1 ? Math.asin(cl(F.vy / sp, -1, 1)) * fw * 0.9 : 0) - F.pitch) * k(3);
      const u = go ? cl(F.yv / 1.15, -1, 1) : 0; F.yr += (u - F.yr) * k(2.3); lean += (cl(u * 0.6 + (u - F.yr) * 0.75, -1, 1) - lean) * k(8); F.roll += (-lean * lerp(0.7, 1, ss(16, 30, sp)) * fw - F.roll) * k(7);
      const r = ss(45, 115, sp); F.rush += (r - F.rush) * k(4); F.boom *= Math.exp(-dt * 3.2); if (sp > 88 && !F.burst) F.burst = F.boom = F.bang = 1; if (sp < 58) F.burst = 0;
      F.launch = 0; F.air = { perch: 0, flap: 0, soar: fw, dive: ss(16, 30, sp) * fw, brake: 0.42 * (1 - fw), launch: 0, roll: F.roll, pitch: F.pitch, lean, hv, sp }; F.mode = 'fly';
    }
  };
  function touch() { const p = path; F.yaw = F.face ?? F.yaw; F.y = floor(F.x, F.z); fall(); F.mode = 'ground'; F.air = { perch: 0, flap: 0, soar: 0, dive: 0, brake: 0, launch: 0, roll: 0, pitch: 0 }; F.landed = p ? { path: true } : null; X.sound('arustle', 1.1, 0.4); }
}
