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
    // smooth light (owner, 2026-12-29: the sunlight looked textured). Both light passes are sampled in a pattern that repeats every 4 pixels, then averaged over exactly 4 by 4: nothing of the pattern is left
    const BAY = 'float bay2(vec2 a){ a = floor(a); return fract(a.x*0.5 + a.y*a.y*0.75); } float bay(vec2 a){ return bay2(0.5*a)*0.25 + bay2(a) + 0.03125; }';
    t = swap(t, 'uniform sampler2D tNoise; float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return textureLod(tNoise,(i+f+0.5)/256.0,0.0).r; }\n      float fogAt', BAY + ' uniform sampler2D tNoise; float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return textureLod(tNoise,(i+f+0.5)/256.0,0.0).r; }\n      float fogAt');
    t = swap(t, 'T = 1.0, jit = ign(gl_FragCoord.xy);', 'T = 1.0, jit = bay(gl_FragCoord.xy);');
    t = swap(t, 'varying vec2 vUv; ${SANE} void main(){\n      vec2 d = (sun-vUv)/n, p = vUv + d*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));', 'varying vec2 vUv; ${SANE} ' + BAY + ' void main(){\n      vec2 d = (sun-vUv)/n, p = vUv + d*bay(gl_FragCoord.xy);');
    t = swap(t, 'this.sq = new FullScreenQuad(this.shaftMat);', 'this.evenMat = bw(0, `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main(){ gl_FragColor = 0.25*(texture2D(t, vUv+dir*vec2(-0.5,-0.5)) + texture2D(t, vUv+dir*vec2(1.5,-0.5)) + texture2D(t, vUv+dir*vec2(-0.5,1.5)) + texture2D(t, vUv+dir*vec2(1.5,1.5))); }`); this.eq = new FullScreenQuad(this.evenMat); this.even = (r, a, b) => { const U = this.evenMat.uniforms; U.t.value = a.texture; U.dir.value.set(1 / a.width, 1 / a.height); r.setRenderTarget(b); this.eq.render(r); return b.texture; };\n    this.sq = new FullScreenQuad(this.shaftMat);');
    t = swap(t, 'this.vq.render(r); u.tVol.value = this.vl.texture;', 'this.vq.render(r); u.tVol.value = this.even(r, this.vl, this.vl2);');
    t = swap(t, 'this.vl?.dispose();', 'this.vl?.dispose(); this.vl2?.dispose();');
    t = swap(t, 'const U = this.mat.uniforms; U.ultra.value', 'this.vl2 = this.vl && this.vl.clone(); const U = this.mat.uniforms; U.ultra.value');
    t = swap(t, 'const B = this.blurMat.uniforms; B.t.value = a.texture; B.dir.value.set(1 / a.width, 1 / a.height); r.setRenderTarget(b); this.blq.render(r); u.tShaft.value = b.texture;', 'u.tShaft.value = this.even(r, a, b);');
    t = swap(t, 'c += texture2D(tShaft,vUv).rgb*', 'c += texture2D(tShaft,vUv - 0.5/vec2(textureSize(tShaft,0))).rgb*');
    t = swap(t, /vec4 vv = texture2D\(tVol, vUv\)\*0\.36[^\n]*/, 'vec4 vv = texture2D(tVol, vUv - 0.5*vt);');
    // the curve: more punch in the middle, greens that stay green, cool shade against warm sun
    t = swap(t, 'c *= mix(vec3(0.98,0.99,1.03), vec3(1.05,1.0,0.93), smoothstep(0.03,0.6,lum));', 'c *= mix(mix(vec3(0.90,1.0,1.08), vec3(0.98,0.99,1.03), night), vec3(1.07,1.01,0.88), smoothstep(0.03,0.6,lum));');
    return swap(t, '(contrast-1.0)*1.2 + 0.32 - 0.24*night, (1.26 - night*0.35 - rain*0.24)*sat)', '(contrast-1.0)*1.2 + 0.36 - 0.28*night, (1.36 - night*0.45 - rain*0.34)*sat)');
  },
  'sky.js': (t) => {
    // trunks in the way: gone inside the hole, with only a thin edge of the old dots
    t = swap(t, 'float a = 1.0 - smoothstep(0.45, 0.8, length(vW - cameraPosition));', 'float a = 1.0 - smoothstep(0.50, 0.62, length(vW - cameraPosition));');
    t = swap(t, 'a = max(a, min(1.0, 0.85*uSee)*(1.0 - smoothstep(0.4*uSee, 0.85*uSee, dist)));', 'a = max(a, 1.0 - smoothstep(0.60*uSee, 0.70*uSee, dist));');
    // a summer sky with blue in it
    t = swap(t, '[0.45, 0xc4daea, 0x4a82c8,', '[0.45, 0xb9d6ee, 0x3474c6,'); return swap(t, '[1.0, 0xb8d3ea, 0x3d76c2,', '[1.0, 0xa9cdee, 0x2a68c0,');
  },
  'materials.js': (t) => {
    // fuller crowns: near the hiker every spray of leaves is a third larger, around its own twig
    t = swap(t, 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.0, aGrow.w, g)', 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.34, max(aGrow.w, 1.15), g)');
    // leaves between the camera and the hiker, or right at the lens, draw back into their twigs instead of being dotted away: sunlit dots looked like a pattern in the light
    t = swap(t, "LOD_V.replace('attribute', 'uniform float uTime, uWind, uLodK;", "LOD_V.replace('attribute', 'uniform vec3 uSeeP; uniform float uSee; varying float vSeen; uniform float uTime, uWind, uLodK;");
    t = swap(t, '      transformed *= vSize;\n      float sway', `      { bool spray = aGrow.w != 1.0; vec3 C = vec3(0.0); vSeen = spray ? 1.0 : 0.0;
        #ifdef USE_INSTANCING
          C = (modelMatrix*(instanceMatrix*vec4(spray ? aGrow.xyz : vec3(0.0),1.0))).xyz; vSeen = 1.0; if (!spray) C.y += 0.35;
        #else
          C = (modelMatrix*vec4(aGrow.xyz,1.0)).xyz;
        #endif
        if (vSeen > 0.5 && uSee > -0.5) { vec3 ab = uSeeP - cameraPosition, cv = C - cameraPosition; float L = length(ab); vec3 dn = ab/max(L,0.001); float tt = dot(cv, dn), a = 1.0 - smoothstep(0.75, 1.45, length(cv));
          if (uSee > 0.5 && L > 1.5 && tt > 0.0 && tt < L - 0.35*uSee) a = max(a, 1.0 - smoothstep(0.55*uSee, 1.10*uSee, length(cv - dn*tt)));
          vec3 at = spray ? aGrow.xyz : vec3(0.0); transformed = at + (transformed - at)*(1.0 - a); } }
      transformed *= vSize;
      float sway`);
    t = swap(t, "sh.fragmentShader = 'varying vec3 vRest; varying vec2 vLod;\\n' + sh.fragmentShader", "sh.fragmentShader = 'varying vec3 vRest; varying float vSeen; varying vec2 vLod;\\n' + sh.fragmentShader.replace('if (uSee < -0.5) a = 0.0;', 'if (vSeen > 0.5) a = 1.0 - step(0.28, length(vW - cameraPosition)); if (uSee < -0.5) a = 0.0;')");
    // more sun through every leaf, and living greens while it is summer
    t = swap(t, '(0.055 + 0.10*wrap + (0.34 + 0.12*uUltra)*back*back*back)', '(0.10 + 0.16*wrap + (0.46 + 0.10*uUltra)*back*back*back)');
    t = swap(t, "'#include <color_fragment>' + SEASON(season))", "'#include <color_fragment>' + SEASON(season) + ' { float g0 = (1.0-uFall)*(1.0-uBare)*(1.0-uSnow); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86,1.16,0.74), 0.5*g0*step(diffuseColor.r, diffuseColor.g*1.12)); }')");
    // the forest floor: calmer, darker leaf litter, and green running through it while things grow
    // (the western trails have a ground of their own, desert to alpine: that stays as it is)
    if (t.includes('lit *= 0.74 + 0.5*gn(w*0.19+2.0);')) { t = swap(t, 'lit *= 0.74 + 0.5*gn(w*0.19+2.0);', 'float g0 = (1.0-uFall)*(1.0-uBare)*(1.0-uSnow); { float ll = dot(lit, vec3(0.3,0.59,0.11)); lit = mix(lit, mix(vec3(ll), lit, 0.62)*vec3(1.0,0.93,0.80), 0.85*g0); } lit *= 0.74 + 0.5*gn(w*0.19+2.0);');
    t = swap(t, 'lay(g, gNr, moss*(0.7+0.5*n2), mossN, wm*0.85);', 'lay(g, gNr, moss*(0.7+0.5*n2), mossN, wm*0.85); { float gc = g0*(1.0-em)*smoothstep(0.40,0.60, gn(w*0.23+4.0)*0.55 + gn(w*0.83+9.0)*0.30 + gn(w*3.7)*0.15); vec3 herb = moss*vec3(0.80,1.22,0.52)*(0.75+0.8*gn(w*5.1)); lay(g, gNr, herb, mossN, gc*0.80); }'); }
    if (!/float em\b/.test(t)) t = t.replace('g0*(1.0-em)*smoothstep', 'g0*smoothstep');          // only the A.T. has the moss forest of the high Smokies
    return t;
  }
});
