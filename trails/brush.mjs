// PLANTS MOVE WHEN YOU WALK THROUGH THEM (owner's wish, 2026-12-30: "like they do at home"). At home (brush() in src/app.js) every leaf swings about its own stem to clear the walker.
// The same for the trail's plants, edits at build time like smooth.mjs. A spray of a bush turns about its twig (aGrow), a fern or a tuft of grass about its foot; nothing gets longer.
// uBod = where the hiker stands (w = 1 on, 0 off), uBgo = which way and how fast (0..1), uBwk = the last five places passed: plants there swing back and tremble until they are still.
export const brush = (swap) => ({
  'materials.js': (t) => {
    t = swap(t, 'export function makeMaterials(T) {', `const BR = window.__brush ||= { uBod: { value: new THREE.Vector4() }, uBgo: { value: new THREE.Vector2() }, uBwk: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e7, 1e7, 0, 0)) } };
export function makeMaterials(T) {`);
    t = swap(t, "    sh.vertexShader = LOD_V.replace('attribute', 'uniform vec3 uSeeP;", "    Object.assign(sh.uniforms, BR); sh.vertexShader = LOD_V.replace('attribute', 'uniform vec4 uBod, uBwk[5]; uniform vec2 uBgo; uniform vec3 uSeeP;");
    // low plants right behind the hiker stay up, or nobody would see them move. Bushes still draw back there, or they would hide him
    t = swap(t, 'a = max(a, 1.0 - smoothstep(0.55*uSee, 1.10*uSee, length(cv - dn*tt)));', 'a = max(a, (1.0 - smoothstep(0.55*uSee, 1.10*uSee, length(cv - dn*tt)))*(spray ? 1.0 : smoothstep(L - 0.9*uSee, L - 1.9*uSee, tt)));');
    return swap(t, '* sway * W; }`);', `* sway * W;
      if (uBod.w > 0.0) { vec2 b0 = vRest.xz - uBod.xz; float hy = vRest.y - uBod.y;
        if (dot(b0,b0) < 30.0 && hy > -0.8 && hy < 2.4) {
          mat4 BM = modelMatrix;
          #ifdef USE_INSTANCING
            BM = modelMatrix*instanceMatrix;
          #endif
          bool tw = aGrow.w != 1.0; vec3 Pw = (BM*vec4(transformed,1.0)).xyz, Dw = Pw - (BM*vec4(tw ? aGrow.xyz : vec3(0.0),1.0)).xyz; float L = length(Dw), hk = smoothstep(2.1, 1.6, hy);
          vec2 q = Pw.xz - uBod.xz; float d = length(q); vec2 off = (q/(d + 0.12) + uBgo*0.7)*smoothstep(0.80, 0.10, d)*0.46;
          for (int i = 0; i < 5; i++) { vec4 k = uBwk[i]; vec2 e = Pw.xz - k.xy; off += k.zw*smoothstep(1.0, 0.15, length(e))*0.30*(1.0 + 0.35*sin(uTime*13.0 + position.x*9.0 + position.z*7.0)); }
          off *= hk*smoothstep(0.0, 0.30, L); float m = length(off);
          if (m > 0.002 && L > 0.01) { vec3 N1 = Dw + vec3(off.x, -0.22*m, off.y); N1 *= L/max(length(N1), 0.001); if (!tw) N1.y = max(N1.y, min(Dw.y, 0.04));
            vec3 mv = N1 - Dw; transformed += vec3(dot(BM[0].xyz,mv)/dot(BM[0].xyz,BM[0].xyz), dot(BM[1].xyz,mv)/dot(BM[1].xyz,BM[1].xyz), dot(BM[2].xyz,mv)/dot(BM[2].xyz,BM[2].xyz)); }
        } } }\`);`);
  },
  'main.js': (t) => swap(t, '  if (cc) { const o = campOrbit().c; SEE.uSeeP.value.set(', `  brushBy(dt, seeAt.x, seeAt.z, !flight.air && !cc && (mode === 'hike' || mode === 'event' || mode === 'fall'));
  if (cc) { const o = campOrbit().c; SEE.uSeeP.value.set(`).replace(/$/, `
// plants give way to the hiker and swing back behind him (trails/brush.mjs)
const wake = Array.from({ length: 5 }, () => ({ t: 9, x: 1e7, z: 1e7, a: 0, b: 0 })), step0 = { x: 1e7, z: 1e7, vx: 0, vz: 0, t: 0, i: 0 };
function brushBy(dt, x, z, on) {
  const B = window.__brush, q = step0; if (!B) return; const far = Math.hypot(x - q.x, z - q.z) > 4;
  if (far) { q.vx = q.vz = 0; for (const w of wake) w.t = 9; } else if (dt > 0) { const k = 1 - Math.exp(-dt * 9), vx = (x - q.x) / dt, vz = (z - q.z) / dt, v = Math.hypot(vx, vz), s = v > 0.05 ? Math.min(1, v / 2.2) / v : 0; q.vx += (vx * s - q.vx) * k; q.vz += (vz * s - q.vz) * k; }
  q.x = x; q.z = z; q.t += dt; const go = Math.hypot(q.vx, q.vz);
  if (on && go > 0.15 && q.t > 0.3) { q.t = 0; Object.assign(wake[q.i = (q.i + 1) % 5], { t: 0, x, z, a: q.vx, b: q.vz }); }
  for (let i = 0; i < 5; i++) { const w = wake[i]; w.t += dt; const a = w.t > 1.5 ? 0 : Math.exp(-w.t * 2.4) * Math.sin(w.t * 8.5) * Math.min(1, (1.5 - w.t) * 4); B.uBwk.value[i].set(w.x, w.z, w.a * a, w.b * a); }
  B.uBgo.value.set(q.vx, q.vz); B.uBod.value.set(x, groundH(x, z), z, on ? 1 : 0);
}
`)
});
