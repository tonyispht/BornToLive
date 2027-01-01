// THE WOODS, as rich as the jungle at home (owner's wish, 2026-12-29). Every change to how the trail looks is here, one place, by file.
// What was wrong: in the woods the light of the sky was two thirds as strong as the sun, so there was no light and shade; the film curve turned greens to olive;
// crowns were thin; and sunbeams existed on Ultra only. Costs little: the beams are drawn at a quarter of the size, the rest is arithmetic already being done.
export const beauty = (swap) => ({
  'main.js': (t) => {
    // fireflies and the specks in the air: gone before they reach the lens (they grew into big bright lights there), and every firefly glows in its own time instead of all at once (owner, 2027-01-01)
    t = swap(t, 'const motes = new THREE.Points(moteGeo, moteMat);', `const moteU = { uMt: { value: 0 }, uMn: { value: 0 } }; moteMat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, moteU);
  sh.vertexShader = 'uniform float uMt, uMn; varying float vMo;\\n' + sh.vertexShader.replace('#include <worldpos_vertex>', \`#include <worldpos_vertex>
    { float md = -mvPosition.z, h = fract(sin(float(gl_VertexID)*12.9898 + 1.7)*43758.5453), p = fract(uMt*(0.20 + 0.17*h) + h*7.3); vMo = smoothstep(1.6, 4.2, md)*mix(1.0, smoothstep(0.0, 0.07, p)*(1.0 - smoothstep(0.18, 0.55, p)), uMn); gl_PointSize = min(gl_PointSize, scale*0.024); if (vMo < 0.004) gl_Position = vec4(0.0, 0.0, -9.0, 1.0); }\`);
  sh.fragmentShader = 'varying float vMo;\\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity*vMo );'); };
const motes = new THREE.Points(moteGeo, moteMat);`);
    t = swap(t, 'moteMat.size = night > 0.5 ? 0.12 : 0.035;', 'moteMat.size = night > 0.5 ? 0.125 : 0.035; moteU.uMt.value = t; moteU.uMn.value = night > 0.5 ? 1 : 0;'); t = swap(t, 'night > 0.5 ? 0.55 + 0.4 * Math.sin(t * 2.2) :', 'night > 0.5 ? 0.95 :');
    // where the see-through hole is on the screen, for the smoothing in post.js
    t = swap(t, '  camera.updateMatrixWorld(); speedLook(dt, third);', '  camera.updateMatrixWorld(); speedLook(dt, third); { const v = SEE.uScr.value, k = SEE.uSee.value, L = camera.position.distanceTo(SEE.uSeeP.value); v.copy(SEE.uSeeP.value).project(camera); v.set(v.x / 2 + 0.5, v.y / 2 + 0.5, k > 0.5 && v.z < 1 && L > 1 ? Math.min(1.6, 3.2 * k / (2 * L * Math.tan(camera.fov * Math.PI / 360))) : 0); }');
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
    t = swap(t, 'float mo = 0.0;\n', 'float mo = 0.0, see = 0.0; if(scr.z > 0.0 && length((vUv-scr.xy)*vec2(aspect,1.0)) < scr.z){ vec4 q = 0.25*(texture2D(t,uvL+px*vec2(-0.5,-0.5)) + texture2D(t,uvL+px*vec2(1.5,-0.5)) + texture2D(t,uvL+px*vec2(-0.5,1.5)) + texture2D(t,uvL+px*vec2(1.5,1.5))); if(q.a > 3.5){ c = sane(q.rgb); see = 1.0; } }\n');
    t = swap(t, "import { ATM } from './sky.js';", "import { ATM, SEE } from './sky.js';");
    t = swap(t, 'if(s0.a > 1.95) c = reflection', 'if(s0.a > 1.95 && see < 0.5 && s0.a < 3.5) c = reflection'); t = swap(t, 'if(sharp > 0.0 && mo < 0.5)', 'if(sharp > 0.0 && mo < 0.5 && see < 0.5)'); t = swap(t, 'ultra: { value: 0 }, expo:', 'scr: SEE.uScr, ultra: { value: 0 }, expo:'); t = swap(t, 'vec3 film(vec3 c, float punch', 'uniform vec3 scr;\n      vec3 film(vec3 c, float punch');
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
    // the hole is as wide as it was and then fades out slowly, no edge any more (owner, 2027-01-01). Close to the camera it stays narrow, or the whole screen would thin out
    t = swap(t, 'a = max(a, min(1.0, 0.85*uSee)*(1.0 - smoothstep(0.4*uSee, 0.85*uSee, dist)));', 'float R0 = 0.60*uSee, R1 = 0.75*uSee + 1.75*smoothstep(0.0, 0.8, t/L), k = 1.0 - clamp((dist - R0)/(R1 - R0), 0.0, 1.0); a = max(a, k*k*(0.55 + 0.45*k));');
    // what is left of a leaf or trunk in the fade is marked (alpha 64; water uses 2 to 3) and its dots repeat every 4 pixels: post.js averages exactly 4 by 4 of them there, and a smooth fade is left
    t = swap(t, "export const SEE = { uSeeP:", "export const SEE = { uScr: { value: new THREE.Vector3() }, uSeeP:");
    t = swap(t, "'uniform vec3 uSeeP; uniform float uSee;\\n'", "'uniform vec3 uSeeP; uniform float uSee; float seeA = 0.0;\\n'");
    t = swap(t, 'if (a > 0.01 && fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(0.06711056,0.00583715)))) < a) discard; }', 'seeA = a; vec2 b4 = floor(mod(gl_FragCoord.xy, 4.0)), b2 = floor(b4*0.5), b1 = mod(b4, 2.0); float by = (4.0*mod(2.0*b1.x + 3.0*b1.y, 4.0) + mod(2.0*b2.x + 3.0*b2.y, 4.0) + 0.5)/16.0; if (a > 0.01 && by < a) discard; }');
    t = swap(t, 'gl_FragColor.rgb = atmosphere(gl_FragColor.rgb, vW, cameraPosition);', "gl_FragColor.rgb = atmosphere(gl_FragColor.rgb, vW, cameraPosition);' + (seeThru && !mat.transparent ? ' if (seeA > 0.02) gl_FragColor.a = 64.0;' : '') + '");
    // a summer sky with blue in it
    t = swap(t, '[0.45, 0xc4daea, 0x4a82c8,', '[0.45, 0xb9d6ee, 0x3474c6,'); return swap(t, '[1.0, 0xb8d3ea, 0x3d76c2,', '[1.0, 0xa9cdee, 0x2a68c0,');
  },
  'materials.js': (t) => {
    // fuller crowns: near the hiker every spray of leaves is a third larger, around its own twig
    t = swap(t, 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.0, aGrow.w, g)', 'transformed = aGrow.xyz + (transformed - aGrow.xyz)*(aGrow.w > 0.0 ? mix(1.34, max(aGrow.w, 1.15), g)');
    // leaves between the camera and the hiker, or right at the lens, draw back into their twigs instead of being dotted away: sunlit dots looked like a pattern in the light
    t = swap(t, "LOD_V.replace('attribute', 'uniform float uTime, uWind, uGust, uLodK;", "LOD_V.replace('attribute', 'uniform vec3 uSeeP; uniform float uSee; varying float vSeen; uniform float uTime, uWind, uGust, uLodK;");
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

// THE JUNGLE'S OWN LOOK, on the trails (owner, 2026-12-30: "I want the entire game to look just as good as the jungle scenes"). What makes the jungle look that way
// is taken over from World.GL, leafM and Stage.outQ in src/app.js: its film curve, the green mist that thickens with every step into the woods and glows towards the sun,
// thickets that hold their own darkness, leaves that are never two of the same green, a wet sheen on them, and light that comes through. uJ = 1, with 0 the old look (tests).
const J = '(window.__jung ||= { value: 1 })';
// The west is dry and high: clearer air there, and less light let in, or the pale slopes wash out.
export const jungle = (swap, ID) => { const WEST = ID === 'pct' || ID === 'cdt'; return ({
  'sky.js': (t) => {
    t = swap(t, 'uUltra: { value: 0 }', 'uJ: ' + J + ', uUltra: { value: 0 }');
    t = swap(t, 'uniform float uWind, uFlash,', 'uniform float uJ; uniform float uWind, uFlash,');
    t = swap(t, 'vec3 atmosphere(vec3 col, vec3 wp, vec3 cam){', `vec3 jmist(vec3 d){ float s = max(dot(d, uSunDir), 0.0), L = dot(uHorizon, vec3(0.33)); return mix(vec3(0.20,0.33,0.23), vec3(0.58,0.82,0.64), smoothstep(-0.3,0.6,d.y))*L*0.80*(1.0-0.85*uNight) + uSunCol*(pow(s,4.0)*0.085 + pow(s,28.0)*0.20)*(1.0-uNight); }
float jthick(vec2 w){ return mix(0.50, 1.16, smoothstep(0.32,0.66, cs_n(w*0.13)*0.65 + cs_n(w*0.47+4.0)*0.35)); }
vec3 atmosphere(vec3 col, vec3 wp, vec3 cam){`);
    return swap(t, '  if (uInv > 0.001) {', `  { float jw = uJ*uForest*(1.0-uSnow)*(1.0-0.6*uBare), q = dist/42.0; if (jw > 0.01) col = mix(col, jmist(d), jw*${WEST ? '0.26' : '0.60'}*(1.0-exp(-q*sqrt(q)))*(1.0-0.8*smoothstep(160.0,700.0,dist))); }
  if (uInv > 0.001) {`);
  },
  'materials.js': (t) => {
    // every spray its own green, darkness inside the thickets
    t = swap(t, "'#include <color_fragment>' + SEASON(season)", "'#include <color_fragment>' + SEASON(season) + ` { float g1 = uJ*(1.0-uFall)*(1.0-uBare)*(1.0-uSnow)*step(diffuseColor.r, diffuseColor.g*1.12), h1 = cs_n(vRest.xz*1.9 + vRest.y*2.3), h2 = cs_n(vRest.zx*3.7 - vRest.y*3.1 + 40.0); diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.60,0.74,0.70), vec3(1.10,1.04,0.66), smoothstep(0.2,0.8,h1))*mix(0.70,1.16,h2), g1); }`");
    // the floor green nearly all over while things grow, as under the jungle; crowns fuller still
    if (t.includes('smoothstep(0.40,0.60, gn(w*0.23+4.0)')) { t = swap(t, 'smoothstep(0.40,0.60, gn(w*0.23+4.0)', 'smoothstep(0.30,0.50, gn(w*0.23+4.0)'); t = swap(t, 'moss*vec3(0.80,1.22,0.52)*(0.75+0.8*gn(w*5.1))', 'moss*vec3(0.66,1.02,0.50)*(0.45+1.05*gn(w*5.1))'); t = swap(t, 'mossN, gc*0.80);', 'mossN, gc*0.92);'); }
    t = swap(t, 'mix(1.34, max(aGrow.w, 1.15), g)', 'mix(1.52, max(aGrow.w, 1.24), g)');
    // shade that is really shade, a sheen of wet light, and sun through the leaf
    t = swap(t, "          ${FARSHADE('0.24 + 0.76*smoothstep(0.55, 0.98, vColor.g)')}`", "          { float jt = jthick(vW.xz), jw = uJ*uForest; reflectedLight.indirectDiffuse *= mix(1.0, jt*(0.42 + 0.58*vColor.g*vColor.g), jw); reflectedLight.directDiffuse *= mix(1.0, 1.22, jw);\n            vec3 jn = normalize((vec4(normal,0.0)*viewMatrix).xyz), jv = normalize(vW - cameraPosition); float jf = 0.035 + 0.42*pow(1.0 - max(dot(-jv, jn), 0.12), 5.0); reflectedLight.indirectSpecular += min(jmist(reflect(jv, jn)), vec3(0.5))*(jf + 0.045*max(jn.y,0.0))*0.75*uJ*jt; }\n          ${FARSHADE('0.24 + 0.76*smoothstep(0.55, 0.98, vColor.g)')}`");
    return t;
  },
  'main.js': (t) => swap(t, "(cfg.quality === 'ultra' ? 1 : 0.95) * (", "(cfg.quality === 'ultra' ? 1.35 : 1.45) * ("),
  'world.js': (t) => t.includes('if (r > dens * (0.45 + patch * 1.1)') ? swap(swap(t, 'if (r > dens * (0.45 + patch * 1.1)', 'const thickly = FOREST.has(bio) && d < 20 && !EM; if (r > dens * (thickly ? 0.86 + patch * 0.8 : 0.45 + patch * 1.1)'), "* (bio === 'bald' ? 1.15 : open ? 0.62 : 1);\n      add(n,", "* (bio === 'bald' ? 1.15 : open ? 0.62 : thickly && d > 1.8 ? 1.28 : 1);\n      add(n,") : t,      // undergrowth close by the trail
  'post.js': (t) => {
    t = swap(t, 'void main(){\n        float lm = 0.0;', `uniform float jung, jex, jfo;
      vec3 jfilm(vec3 c, float sa){ c *= 1.0/0.6; c = mat3(0.59719,0.076,0.0284, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777)*c; vec3 a = c*(c+0.0245786)-0.000090537, b = c*(0.983729*c+0.4329510)+0.238081; c = clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602)*(a/b), 0.0, 1.0);
        c = pow(c, vec3(1.0/2.2)); float l = dot(c, vec3(0.3,0.59,0.11)); c = mix(vec3(l), c, 1.10*sa); float y = clamp(l,0.0,1.0); c += mix(vec3(-0.008,0.004,0.010), vec3(0.012,0.004,-0.012), smoothstep(0.12,0.72,y)); c = clamp(c,0.0,1.0); return mix(c, c*c*(3.0-2.0*c), 0.32); }
      void main(){\n        float lm = 0.0;`);
    t = swap(t, /        c = film\(c, ([^\n]*)\n/, (m) => '        vec3 cj = jfilm(c*jex*(0.70 + 0.30*jfo), mix(1.0, 0.8, max(rain, night)));\n' + m + '        c = mix(c, cj, jung*(1.0-0.6*night));\n');
    t = swap(t, 'ultra: { value: 0 }, expo:', 'jung: ' + J + ', jex: (window.__jex ||= { value: ' + (WEST ? 0.52 : ID === 'ft' ? 0.86 : 0.80) + ' }), jfo: ATM.uForest, ultra: { value: 0 }, expo:');
    t = swap(t, 'c *= 1.0 - dot(vUv-0.5,vUv-0.5)*0.34;', 'c *= 1.0 - dot(vUv-0.5,vUv-0.5)*0.34*(1.0-jung); c *= 1.0 - 0.21*jung*smoothstep(0.28,0.95,length((vUv-0.5)*vec2(0.95,1.0))*1.35);');
    return t;
  }
}); };
