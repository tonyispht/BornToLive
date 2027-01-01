// INTO A TREE (owner, 2027-01-01): flying into a trunk faster than a slow drift, or sprinting into one, knocks the hiker out. Down to the ground, two seconds flat, and up again. It costs nothing.
// It uses the trail's own `fall` (so nobody walks, steers or opens anything meanwhile) with a mark of its own, `bonk`: no search and rescue comes for it. Edits at build time, merged into build.mjs. At home: src/hometree.js.
export const bonk = (swap) => ({
  'world.js': (t) => swap(t, 'L.push({ x: X, z: Z, r: k.tr * p.w[i * WS + 4] });', 'L.push({ x: X, z: Z, r: k.tr * p.w[i * WS + 4], y: p.m[i * 16 + 13], h: k.h * p.w[i * WS + 5] });'),
  'main.js': (t) => {
    t = swap(t, '  const f = fall; f.t += dt;\n', '  const f = fall; f.t += dt; if (f.bonk) return bonkTick(f, dt);\n');
    t = swap(t, 'function fallTick(dt) {\n', `// the trunk in the way of a step (dx, dz), met more or less head on; y = how high you are
function treeHit(x, z, dx, dz, pad, y) {
  const l = Math.hypot(dx, dz); if (l < 1e-4) return null; const ux = dx / l, uz = dz / l;
  for (const q of world.standing(x + dx / 2, z + dz / 2, l / 2 + 2)) { const up = y === undefined ? 0 : (y - q.y) / Math.max(1, q.h); if (up > 0.88 || q.r < 0.05) continue; const r = Math.min(q.r, 0.9) * (1 - Math.max(0, up) * 0.8), R = r + pad, ex = q.x - x, ez = q.z - z, f = ex * ux + ez * uz; if (f <= 0 || f > l + R + 0.06) continue; if (Math.abs(ex * uz - ez * ux) < R * 0.75) return q; }
  return null;
}
function bonkStart(v, y) {
  const fly = y !== undefined; if (fly) { flight.off(); roam.x = v.x; roam.z = v.z; } setWalking(false); foot.off(); foot.mine = false; running = !!foot.keepRun; foot.m = foot.r = foot.s = 0; curSpeed = 0;
  fall = window.__btl.bonk = { bonk: 1, t: 0, x: roam.x, z: roam.z, y: fly ? y : groundH(roam.x, roam.z), vx: fly ? v.vx * -0.16 : v.vx, vz: fly ? v.vz * -0.16 : v.vz, vy: fly ? Math.min(0, v.vy * 0.3) : 0, yaw: heading, roll: 0, rest: 0, landed: !fly };
  audio.thud?.(fly ? 1 : 0.7); navigator.vibrate?.(70); toast('💫 Ouch! That was a tree', '', 2);
}
function bonkTick(f, dt) {
  const k = Math.min(dt, 0.1), end = () => { fall = window.__btl.bonk = null; if (roam) { roam.x = f.x; roam.z = f.z; roam.free = true; roam.auto = false; } lastInput = t; };
  if (!f.landed) { f.vy = Math.max(-40, f.vy - 9.8 * k); const [x, z] = footSolid(f.x + f.vx * k, f.z + f.vz * k), g = groundH(x, z); f.x = x; f.z = z; f.y += f.vy * k; if (f.y <= g) { f.y = g; if (waterAt(x, z).depth > 0.8) { waves?.splash(x, z, 0.3); return end(); } f.landed = true; audio.thud?.(1); } return; }
  if (f.rest < 0.25) { [f.x, f.z] = footSolid(f.x + f.vx * k, f.z + f.vz * k); } f.y = groundH(f.x, f.z); if ((f.rest += dt) > 2) end();
}
function fallTick(dt) {
`);
    // sprinting: with the thumb, keys or a controller
    t = swap(t, '  const step = curSpeed * dt, [nx, nz] = birdNow()', "  if (foot.mine && foot.s > 0.5 && sprintK > 0.5 && !beastNow() && !swimOn && treeHit(x, z, fx * curSpeed * dt, fz * curSpeed * dt, 0.26)) return bonkStart({ vx: -fx * 1.4, vz: -fz * 1.4 });\n  const step = curSpeed * dt, [nx, nz] = birdNow()");
    // flying as yourself
    t = swap(t, 'view: heading + yawOff, solid: footSolid };', 'view: heading + yawOff, solid: footSolid, hit: (x, y, z, dx, dz) => treeHit(x, z, dx, dz, 0.35, y) };');
    t = swap(t, " if (F.boost !== boostSeen) {", ' if (F.bonk) { const b = F.bonk, y = F.y; F.bonk = null; return bonkStart(b, y); } if (F.boost !== boostSeen) {');
    // his body and the camera go down with him
    t = swap(t, 'self.fly = flight.air ? { y: F.y, air: F.air } : null;', 'self.fly = flight.air ? { y: F.y, air: F.air } : fall?.bonk ? { y: fall.y, air: null } : null;');
    t = swap(t, 'lerp(groundH(P.x, P.z) + jumpY * 0.55', 'lerp((fall?.bonk ? fall.y : groundH(P.x, P.z)) + jumpY * 0.55');
    return swap(t, 'camY = flight.air && self ? ty', 'camY = (flight.air || fall?.bonk) && self ? ty');
  }
});
