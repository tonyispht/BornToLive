// THE NUMBER OF LIGHTS NEVER CHANGES (owner, 2026-12-31: "occasional stutters while walking"). three.js builds the number of lights into every drawing program. Each campfire, shop lamp
// and helicopter used to bring a light of its own, so whenever a shelter came near or fell behind, the program of everything that is lit (some 40 of them) was built again within one
// picture, and the game stood still. Now a fire or a lamp only says where it is and how bright (PointLamp, SpotLamp: used like three's lights). A few real lights that are always there
// take the places of the nearest ones that are lit. A light that is off costs next to nothing: the shader steps over it, the headlamp by day too.
// Never put a new THREE.PointLight or SpotLight into the trail's scene: build.mjs stops when it finds one.
import * as THREE from 'three';
const POINTS = 3, all = new Set(), at = new THREE.Vector3(), to = new THREE.Vector3(), eye = new THREE.Vector3();
class Lamp extends THREE.Object3D {
  constructor(color, intensity, distance, decay) { super(); this.isLight = true; this.color = new THREE.Color(color); this.intensity = intensity ?? 1; this.distance = distance ?? 0; this.decay = decay ?? 2; all.add(new WeakRef(this)); }      // isLight without a kind: three.js passes over it
}
export class PointLamp extends Lamp {}
export class SpotLamp extends Lamp { constructor(color, intensity, distance, angle, penumbra, decay) { super(color, intensity, distance, decay); this.angle = angle ?? Math.PI / 3; this.penumbra = penumbra ?? 0; this.target = new THREE.Object3D(); } }
const points = Array.from({ length: POINTS }, () => new THREE.PointLight(0xffffff, 0, 10, 2)), spots = [new THREE.SpotLight(0xffffff, 0, 10, 0.5, 0.5, 1)];
export const steadyLights = (scene) => { for (const l of points) scene.add(l); for (const l of spots) scene.add(l, l.target); };
// before every picture
export function steady(scene, camera) {
  const P = [], S = []; eye.setFromMatrixPosition(camera.matrixWorld);
  for (const r of all) { const l = r.deref(); if (!l) { all.delete(r); continue; } if (!(l.intensity > 0)) continue; let o = l; while (o && o !== scene && o.visible) o = o.parent; if (o !== scene) continue; l.getWorldPosition(at); (l.target ? S : P).push([at.distanceToSquared(eye), l]); }
  for (const [L, pool] of [[P, points], [S, spots]]) { if (L.length > 1) L.sort((a, b) => a[0] - b[0]);
    pool.forEach((p, i) => { const l = L[i]?.[1]; if (!l) { p.intensity = 0; return; } l.getWorldPosition(p.position); p.color.copy(l.color); p.intensity = l.intensity; p.distance = l.distance; p.decay = l.decay; if (l.target) { p.angle = l.angle; p.penumbra = l.penumbra; l.target.getWorldPosition(to); p.target.position.copy(to); } }); }
}
{ const C = THREE.ShaderChunk; let t = C.lights_fragment_begin;
  for (const k of ['point', 'spot']) { const K = k[0].toUpperCase() + k.slice(1), i = t.indexOf(`get${K}LightInfo(`), call = `get${K}LightInfo( ${k}Light, geometryPosition, directLight );`, j = t.indexOf('RE_Direct(', i);
    if (i < 0 || j < 0 || !t.includes(call)) { console.warn('steady: the light loop reads differently'); continue; }
    t = t.slice(0, j) + 'if ( directLight.visible ) ' + t.slice(j); t = t.replace(call, `directLight.visible = false; directLight.color = vec3( 0.0 );\n\t\tif ( dot( ${k}Light.color, vec3( 1.0 ) ) > 0.0 ) ${call}`); }
  C.lights_fragment_begin = t; }
