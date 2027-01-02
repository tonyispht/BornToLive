// Sunglasses for the low sun (a player's wish, AT-36, 2027-01-01). Edits at build time; the card, the glasses and the rules are src/born-shades.js
export const shades = (swap) => ({
  'main.js': (t) => {
    t = swap(t, "import { makeTrailer } from './trailer.js';", "import { makeShades } from '@btl/born-shades.js';\nimport { makeNet } from '@btl/born-net.js';\nimport { join as joinTrail } from '@btl/born-person.js';\nimport { makeTrailer } from './trailer.js';");
    t = swap(t, "makeFps($('fpsSel'),", `const shades = makeShades({ after: $('umbCol'), sun: ATM.uSunDir.value, sky: () => ({ night: nightNow, rain: Math.max(rainA, snowA, blizA), fog: fogNow, rise: sunNow.rise, set: sunNow.set }), day: () => Math.floor(S.day) + (S.hour < 12 ? 'am' : 'pm'), toast, join: joinTrail,
  face: (turn) => { const d = ATM.uSunDir.value, y = Math.atan2(-d.x, -d.z) + turn; if (!roam) startRoam(y); if (roam) { roam.auto = false; roam.yaw = heading = y; yawOff = 0; } else yawOff = y - heading; pitchOff = 0; } });
const bugNet = makeNet({ S: () => S, toast });
function shadesTick(dt) {
  const own = started && !S.visit && !S.fest && !trailerOn && !reel && !beastNow() && !watchNow() && !flight.air, first = cfg.view === 'first';
  const st = { free: own && mode === 'hike' && !townWalk && !townScene && !bath && !fall && !rescue && !clean && !swimOn, box: !!document.querySelector('.modal:not(.hidden),#netAsk'), quiet: toastT <= 0, first: own && first && (mode === 'hike' || mode === 'event'), yaw: first ? heading + yawOff : heading, x: P.x, z: P.z, eye: groundH(P.x, P.z) + 1.6, groundH };
  shades.tick(dt, st); bugNet.tick(dt, { ...st, box: !!document.querySelector('.modal:not(.hidden)') });
}
makeFps($('fpsSel'),`);
    t = swap(t, 'miceTick(dt); breathe(dt, curSpeed > 0.2);', 'miceTick(dt); breathe(dt, curSpeed > 0.2); shadesTick(dt);');
    // the view through them: darker and a little amber, and the glow around bright things held back
    return swap(t, '  PU.clock.value = t;\n', '  if (shades.tint > 0) { const k = shades.tint; PU.tint.value.x *= 1 - 0.24 * k; PU.tint.value.y *= 1 - 0.31 * k; PU.tint.value.z *= 1 - 0.44 * k; PU.bloomAmt.value *= 1 - 0.6 * k; }\n  if (bugNet.tint > 0) { const k = 1 - 0.16 * bugNet.tint; PU.tint.value.x *= k; PU.tint.value.y *= k; PU.tint.value.z *= k; }\n  PU.clock.value = t;\n');
  },
  'post.js': (t) => swap(t, '* (1 - night) * (1 - ATM.uRain.value) : 0;', '* (1 - night) * (1 - ATM.uRain.value) * (1 - 0.7 * (window.__btl.shades?.tint || 0)) : 0;')
});
