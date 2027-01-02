// Body weight over weeks of hiking, with the game's own rules: node weight.mjs <AppalachianTrail folder>
// 'hunger' eats only when hungry, 'both' also to get energy back (what players do). Busy days must end level or a few pounds lighter, lazy days with much food heavier (AT-58).
import { cpSync, mkdtempSync, writeFileSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const dir = mkdtempSync(join(tmpdir(), 'weight-')); for (const f of ['supplies', 'food', 'gear', 'ache', 'bodyweight']) cpSync(join(process.argv[2] || '../../../AppalachianTrail', 'src', f + '.js'), join(dir, f + '.js')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
const U = await import(join(dir, 'supplies.js')), F = await import(join(dir, 'food.js')), G = await import(join(dir, 'gear.js')), { balance, burned } = await import(join(dir, 'bodyweight.js'));
function run({ bw = 133, miles = 27, days = 28, upFt = 4500, policy = 'both', town = 5, hungerTo = 0, eatAt = 1, floor = 35, food = 10 }) {
  const S = { mode: 'challenge', bw, bw0: bw, hunger: 0, food, energy: 100, water: 2, waterCap: 3, hiked: 0, day: 1, hour: 7, blisters: 0, shoeMi: 0, gear: G.PRESETS ? {} : {}, custom: [{ n: 'x', oz: 288, lb: 18, on: true, w: 288 }], zeros: 0, gearFx: true }; S.gear = {}; try { G.ensure?.(S); } catch {}
  let eaten = 0, out = 0, lowE = 100, over = 0, eats = 0; const bite = () => { if (S.food < 1) S.food = 12; F.tidy(S); const t = F.table(S, S.hour).filter((q) => !['coffee', 'odds'].includes(q.k)); const k = t[0]?.k; if (!k) { S.food += 5; return; } const h = S.hunger; F.eatFood(S, k); eaten += F.FOODS[k].k; eats++; };
  for (let d = 0; d < days; d++) {
    const n = 400, h = 11.5; for (let i = 0; i < n; i++) { const mi = miles / n, g = (i % 2 ? 1 : -1) * (upFt * 0.3048 * 2 / (miles * 1609)); const dy = g * mi * 1609.34; S.hour = 7 + h * i / n; S.hiked += mi * 1609.344; out += burned(S, h / n, mi * 1609.344, dy); balance(S, h / n, mi * 1609.344, dy); U.walk(S, mi, g, 60, 0); S.water = 2;
      S.energy = Math.max(0, S.energy - (h / n * 10 + Math.max(0, dy) * 0.03) * U.drainFactor(S)); lowE = Math.min(lowE, S.energy);
      if ((policy !== 'energy' && S.hunger >= eatAt) ) { while (S.hunger > hungerTo) bite(); } if (policy !== 'hunger' && S.energy < floor) { while (S.energy < 75) bite(); } }
    S.hour = 19; while (S.hunger > hungerTo) bite();
    if (town && d % town === town - 1) { S.bonusKcal = (S.bonusKcal || 0) + 1400 + 3000; eaten += 4400; balance(S, 1, 0, 0); S.hunger = Math.min(S.hunger, 0); out += burned(S, 4, 0, 0); balance(S, 4, 0, 0); } else { out += burned(S, 12.5, 0, 0); balance(S, 12.5, 0, 0); }
    S.day++; S.energy = 100; S.hour = 7; while (S.hunger > hungerTo) bite();
  }
  return `${policy} ${miles}mi bw${bw}: ${(S.bw - bw).toFixed(1)} lb | eaten/day ${Math.round(eaten / days)} burned/day ${Math.round(out / days)} | lowest energy ${lowE.toFixed(0)} drain x${U.drainFactor(S).toFixed(2)} weight ${U.weight(S).toFixed(0)}`;
}
for (const a of [{ policy: 'hunger' }, { policy: 'both' }, { policy: 'both', town: 0 }, { policy: 'hunger', town: 0 }, { policy: 'both', hungerTo: -0.6, eatAt: .5 }, { policy: 'both', floor: 60 }, { policy: 'hunger', miles: 15 }, { policy: 'both', miles: 15 }, { policy: 'both', miles: 15, hungerTo: -0.7, eatAt: 0.3 }, { policy: 'both', bw: 175, days: 60, miles: 22 }, { policy: 'hunger', bw: 175, days: 120, miles: 20 }]) console.log(JSON.stringify(a), run(a));
console.log('--- more'); for (const a of [{policy:'both',days:120,miles:25},{policy:'both',days:120,miles:12,upFt:2500},{policy:'both',hungerTo:-.7,eatAt:.3,days:30,miles:4,upFt:600},{policy:'both',hungerTo:-.7,eatAt:.3,days:30,miles:0.5,upFt:50},{policy:'hunger',days:160,miles:18,bw:185},{policy:'both',hungerTo:-.7,eatAt:.3,days:90,miles:25,bw:185}]) console.log(JSON.stringify(a), run(a));
