// Flying as yourself, on the trails: for the developer only (the owner key). One day perhaps for bigger donors: see `may` in the build's edits.
// It joins the trail's own animal mode as one more "bird": the hike waits, nothing counts for it, and it flies as at home (born-wing.js) with the body of home (born-air.js).
import * as THREE from 'three';
import { KINDS } from '@at/menagerie.js';
import { Person } from '@at/people/person.js';
import { wearer, wear } from './born-person.js';
import { flier } from './born-air.js';
const { Stage, Char } = globalThis.__btl.app;
function make() {
  const group = new THREE.Group(), body = new THREE.Group(), lean = new THREE.Group(); group.add(body); body.add(lean); let held = null; const fly = flier();
  const me = {
    group, body, bird: true, tip: null,
    update(dt, o) {
      const P = wearer(); if (!P) return; if (held !== P) { held = P; P.lent = me; } if (Stage.char.parent !== lean) lean.add(Stage.char);
      const K = globalThis.__btl.bonk, a = o.air, up = !K && !!a && !a.perch, h = !K && !up && o.pose === 'sit' ? 1 : 0; fly.feed(dt, { up, hv: up ? a.hv || 0 : 0, sp: up ? a.sp || 0 : 0, pitch: up ? a.pitch : 0, roll: up ? a.roll : 0, lean: up ? a.lean || 0 : 0 });
      Person.prototype.update.call(P, dt, { speed: up ? 0 : (o.speed || 0), run: (o.speed || 0) > 2.6, sit: h });
      lean.position.set(0, 0, 0); lean.rotation.set(0, 0, 0); body.position.y = 0; group.rotation.z = 0; Stage.char.updateMatrix(); lean.children[0].position.y = Char.off;
      wear(P, dt, { fall: K || null, speed: up ? 1.5 : o.speed || 0, air: fly.w > 0.02 && !K ? 1 : 0, sit: h, over: (M) => fly.wear(M, dt) });
    },
    dispose() { const P = held; group.removeFromParent(); if (P) { P.lent = null; P.group.add(Stage.char); Stage.char.position.y = Char.off; } held = null; }
  };
  return me;
}
KINDS.person = { n: 'Yourself (developer)', e: '🦸', g: 'bird', me: 1, make, h: 1.25, far: 1.3, poses: ['sit', 'eat', 'rear'], snd: ['arustle', 0.8, 0.5], howl: 1, say: { rear: ['🙆', 'Stretch'], sit: ['😌', 'Rest'] } };
