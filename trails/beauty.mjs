// THE WOODS, as rich as the jungle at home (owner's wish, 2026-12-29). Every change to how the trail looks is here, one place, by file.
// What was wrong: in the woods the light of the sky was two thirds as strong as the sun, so there was no light and shade; the film curve turned greens to olive;
// crowns were thin; and sunbeams existed on Ultra only. Costs little: the beams are drawn at a quarter of the size, the rest is arithmetic already being done.
export const beauty = (swap) => ({
  'main.js': (t) => {
    // strong sun, deep cool shade. By night everything stays as it was
    t = swap(t, 'if (!open) lights.hemi.intensity *= 1 + 0.3 * (1 - night);', 'const lush = (1 - night) * (1 - fogNow * 0.6) * (1 - rainA * 0.7); if (!open) lights.hemi.intensity *= lerp(1 + 0.3 * (1 - night), 0.95, lush); else lights.hemi.intensity *= 1 - 0.18 * lush; lights.sun.intensity *= 1 + 0.42 * lush;');
    t = swap(t, 'sunK * (open ? 0.12 : 0.42);', 'sunK * (open ? 0.14 : 0.5);');
    t = swap(t, 'ex = lerp(1.35, 2.05, inWoods)', 'ex = lerp(1.35, 2.2, inWoods)');
    // beams between the trees on every level but Low
    t = swap(t, 'post.volOn = !!QUALITY[cfg.quality].ultra;', "post.volOn = cfg.quality !== 'low';");
    t = swap(t, 'V.dens.value = 0.7 * (', "V.dens.value = 0.7 * (cfg.quality === 'ultra' ? 1 : 0.95) * (");
    return swap(t, 'multiplyScalar(lights.sun.intensity * 0.24 * (1 - fogNow * 0.5));', 'multiplyScalar(lights.sun.intensity * 0.40 * (1 - fogNow * 0.5));');
  },
  'post.js': (t) => {
    t = swap(t, 'this.vl = ultra ? new THREE.WebGLRenderTarget(Math.max(1, w >> 1), Math.max(1, h >> 1)', 'this.volMat.uniforms.steps.value = ultra ? 30 : 11; this.vl = ao ? new THREE.WebGLRenderTarget(Math.max(1, w >> (ultra ? 1 : 2)), Math.max(1, h >> (ultra ? 1 : 2))');
    t = swap(t, 'maxD: { value: 64 }', 'maxD: { value: 64 }, steps: { value: 30 }');
    t = swap(t, 'uniform float shOn, dens,', 'uniform float steps, shOn, dens,');
    t = swap(t, 'float ds = dist/float(N), T = 1.0', 'float ds = dist/steps, T = 1.0'); t = swap(t, 'for(int i=0;i<N;i++){', 'for(int i=0;i<N;i++){ if(float(i) >= steps) break;');
    // the curve: more punch in the middle, greens that stay green, cool shade against warm sun
    t = swap(t, 'c *= mix(vec3(0.98,0.99,1.03), vec3(1.05,1.0,0.93), smoothstep(0.03,0.6,lum));', 'c *= mix(mix(vec3(0.90,1.0,1.08), vec3(0.98,0.99,1.03), night), vec3(1.07,1.01,0.88), smoothstep(0.03,0.6,lum));');
    return swap(t, '(contrast-1.0)*1.2 + 0.32 - 0.24*night, (1.26 - night*0.35 - rain*0.24)*sat)', '(contrast-1.0)*1.2 + 0.36 - 0.28*night, (1.36 - night*0.45 - rain*0.34)*sat)');
  },
  'sky.js': (t) => {
    // a summer sky with blue in it
    t = swap(t, '[0.45, 0xc4daea, 0x4a82c8,', '[0.45, 0xb9d6ee, 0x3474c6,'); return swap(t, '[1.0, 0xb8d3ea, 0x3d76c2,', '[1.0, 0xa9cdee, 0x2a68c0,');
  },
  'materials.js': (t) => {
    // fuller crowns: near the hiker every spray of leaves is a third larger, around its own twig
    t = swap(t, 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.0, aGrow.w, g)', 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.34, max(aGrow.w, 1.15), g)');
    // more sun through every leaf, and living greens while it is summer
    t = swap(t, '(0.055 + 0.10*wrap + (0.34 + 0.12*uUltra)*back*back*back)', '(0.10 + 0.16*wrap + (0.46 + 0.10*uUltra)*back*back*back)');
    t = swap(t, "'#include <color_fragment>' + SEASON(season))", "'#include <color_fragment>' + SEASON(season) + ' { float g0 = (1.0-uFall)*(1.0-uBare)*(1.0-uSnow); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86,1.16,0.74), 0.5*g0*step(diffuseColor.r, diffuseColor.g*1.12)); }')");
    // the forest floor: calmer, darker leaf litter, and green running through it while things grow
    t = swap(t, 'lit *= 0.74 + 0.5*gn(w*0.19+2.0);', 'float g0 = (1.0-uFall)*(1.0-uBare)*(1.0-uSnow); { float ll = dot(lit, vec3(0.3,0.59,0.11)); lit = mix(lit, mix(vec3(ll), lit, 0.62)*vec3(1.0,0.93,0.80), 0.85*g0); } lit *= 0.74 + 0.5*gn(w*0.19+2.0);');
    t = swap(t, 'lay(g, gNr, moss*(0.7+0.5*n2), mossN, wm*0.85);', 'lay(g, gNr, moss*(0.7+0.5*n2), mossN, wm*0.85); { float gc = g0*(1.0-em)*smoothstep(0.40,0.60, gn(w*0.23+4.0)*0.55 + gn(w*0.83+9.0)*0.30 + gn(w*3.7)*0.15); vec3 herb = moss*vec3(0.80,1.22,0.52)*(0.75+0.8*gn(w*5.1)); lay(g, gNr, herb, mossN, gc*0.80); }');
    return t;
  }
});
