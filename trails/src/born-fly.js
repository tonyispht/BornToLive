// Flying as yourself, on the trails: for the developer only (the owner key). One day perhaps for bigger donors: see `may` in the build's edits.
// It joins the trail's own animal mode as one more "bird": the hike waits, nothing counts for it, and the handling is that of the other birds.
import * as THREE from 'three';
import { KINDS } from '@at/menagerie.js';
import { Person } from '@at/people/person.js';
import { wearer, wear } from './born-person.js';
const { Stage, Move, Char } = globalThis.__btl.app, R = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const turn = (a, b = 0) => q1.setFromAxisAngle(X, a * R).multiply(q2.setFromAxisAngle(Z, b * R));
function make() {
  const group = new THREE.Group(), body = new THREE.Group(), lean = new THREE.Group(); group.add(body); body.add(lean); let k = 0, reach = 0, t = 0, held = null;
  const me = {
    group, body, bird: true, tip: null,
    update(dt, o) {
      const P = wearer(); if (!P) return; if (held !== P) { held = P; P.lent = me; } if (Stage.char.parent !== lean) lean.add(Stage.char); t += dt;
      const a = o.air, up = a && !a.perch, hov = up ? Math.min(1, a.brake * 2.4) : 0, go = (v, to, r) => v + (to - v) * Math.min(1, dt * r); k = go(k, up ? 1 - 0.8 * hov : 0, 3.2); reach = go(reach, up ? Math.min(1, a.dive + (a.launch ? 0.8 : 0)) : 0, 3);
      Person.prototype.update.call(P, dt, { speed: up ? 0 : (o.speed || 0), run: (o.speed || 0) > 2.6, sit: !up && o.pose === 'sit' ? 1 : 0 });
      const B = P.bones, w = k; if (w > 0.002 || up) {
        const f = up ? Math.max(w, 0.35) : w, sl = (n, q) => B[n].quaternion.slerp(q, f), sway = Math.sin(t * 2.1) * 2.5;
        for (const s of ['L', 'R']) { const sg = s === 'L' ? 1 : -1, A = P.gait.arm[s];
          sl('thigh.' + s, turn(4 + sg * sway, -sg * 3)); sl('shin.' + s, turn(9 + sg * sway)); sl('foot.' + s, turn(38 * k)); sl('toes.' + s, turn(6));
          // arms a little out and back while gliding, stretched ahead in a dive or on the way up
          const out = (1 - reach) * (14 + 26 * hov), ahead = reach * -172 + (1 - reach) * 12; q1.setFromAxisAngle(Z, sg * out * R); q2.setFromAxisAngle(X, ahead * R); sl('upperarm.' + s, q1.clone().multiply(q2).multiply(A.hang)); sl('forearm.' + s, q1.setFromAxisAngle(A.elbowAxis, -8 * R).multiply(A.foreFix)); }
        for (const n of ['spine1', 'spine2', 'spine3', 'chest', 'hips']) sl(n, turn(-2.5 * k)); sl('neck', turn(-26 * k)); sl('head', turn(-30 * k));
      }
      const h = P.piv.hips.y - P.footY, pitch = up ? a.pitch : 0; lean.position.set(0, k * 0.25, 0); lean.rotation.set(k * (80 * R) - pitch * k, 0, 0); Stage.char.updateMatrix(); lean.children[0].position.y = Char.off;
      body.position.y = 0; group.rotation.z = up ? -a.roll * 0.9 : 0; lean.position.y += h * (1 - Math.cos(lean.rotation.x)); lean.position.z = -h * Math.sin(lean.rotation.x);
      wear(P, dt, { speed: up ? 1.5 : o.speed || 0, air: up ? 1 : 0, sit: !up && o.pose === 'sit' ? 1 : 0 });
    },
    dispose() { const P = held; group.removeFromParent(); if (P) { P.lent = null; P.group.add(Stage.char); Stage.char.position.y = Char.off; } held = null; }
  };
  void Move; return me;
}
KINDS.person = { n: 'Yourself (developer)', e: '🦸', g: 'bird', me: 1, make, h: 1.25, far: 1.3, poses: ['sit', 'eat', 'rear'], snd: ['arustle', 0.8, 0.5], howl: 1, say: { rear: ['🙆', 'Stretch'], sit: ['😌', 'Rest'] } };
