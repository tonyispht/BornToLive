// The hiker costs no more than what can be seen of him. Called before every picture of the trail (smooth.mjs), so selfies, the hiker card and the journal photos always get everything.
// 1. From far enough the body and the clothes are drawn without the rounding between their points (SubMesh.lite in the game, a quarter of the triangles); shadows always are.
// 2. Eyes, lashes, brows and tongue are left out while the camera looks at the back of the head, or is too far away to tell.
// 3. On Low the soft second coat of hair is left out from a few steps away.
import * as THREE from 'three';
const H = globalThis.__btl, { Char, Stage, Idle } = H.app, V = THREE.Vector3, head = new V(), to = new V(), fw = new V(), q = new THREE.Quaternion(), m = new THREE.Matrix4();
const off = (o, no) => { if (!o) return; if (no) { if (o.layers.mask) { o.userData.seen = o.layers.mask; o.layers.mask = 0; } } else if (!o.layers.mask && o.userData.seen) o.layers.mask = o.userData.seen; };
H.lean = (camera, quality) => {
  const g = Stage.char, M = Idle.M?.[2]; if (!g.parent || !M || !Idle.P?.head) { H.far = 0; return; }
  g.updateWorldMatrix(true, false); head.fromArray(Idle.P.head.isVector3 ? Idle.P.head.toArray() : Idle.P.head).applyMatrix4(M); m.copy(g.matrixWorld); head.applyMatrix4(m);
  fw.set(0, 0, 1).transformDirection(M).transformDirection(m); to.setFromMatrixPosition(camera.matrixWorld).sub(head); const d = H.far = to.length(), back = d > 0.8 && to.dot(fw) / d < -0.3;
  H.liteAt = quality === 'low' ? 2.2 : quality === 'ultra' ? 7 : 3.2;
  const face = back || d > 16; for (const e of Char.eyes) off(e, face); off(Char.tongMesh, face); for (const k of ['brow', 'teeth']) for (const o of Char.slots[k]?.group || []) off(o, face); for (const o of Char.slots.lash?.group || []) off(o, back || d > 7);
  const thin = quality === 'low' && d > 2.6; for (const k of ['hair', 'beard']) { const L = Char.slots[k]?.group || []; if (L[1]) off(L[1], thin); }
};
