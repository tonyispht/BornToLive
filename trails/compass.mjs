// The compass along the top of the screen on every trail (owner, 2026-12-31). Edits at build time; the drawing is src/born-compass.js
export const compass = (swap) => ({
  'main.js': (t) => {
    t = swap(t, "import { makeTrailer } from './trailer.js';", "import { makeCompass } from '@btl/born-compass.js';\nimport { makeTrailer } from './trailer.js';");
    t = swap(t, "makeFps($('fpsSel'),", `const compass = makeCompass($('viewSel')); let cmpT = 9, cmpWay = null, cmpOff = false, cmpBack = 0;
// which way the hike goes from here; away from the path, the way back to it. Looked up three times a second
function compassTick(dt) {
  const show = started && mode === 'hike' && !townWalk && !reel;
  if (show && (cmpT += dt) > 0.33) { cmpT = 0; const n = roam ? nearest(roam.x, roam.z, 400) : null; cmpOff = !!n && n.d > 25; cmpWay = watchNow() ? null : cmpOff ? Math.atan2(-(n.x - roam.x), -(n.z - roam.z)) : dirAt(S.s); }
  const go = roam && !flight.air && !cmpOff && cmpWay !== null && curSpeed > 0.5 && Math.cos(roam.yaw - cmpWay) < -0.5; cmpBack = go ? cmpBack + dt : 0;
  compass.tick(dt, show, heading + yawOff, cmpWay, cmpOff, cmpBack > 4);
}
makeFps($('fpsSel'),`);
    return swap(t, 'miceTick(dt); breathe(dt, curSpeed > 0.2);', 'miceTick(dt); breathe(dt, curSpeed > 0.2); compassTick(dt);');
  }
});
