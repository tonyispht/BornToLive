// foods.mjs [at pct cdt ft]: AT-66, a player who cold soaks without a stove asked for food that is good that way and sold in any dollar store or
// gas station: instant mashed potatoes with Spam, and protein bars. With the game's own rules (food.js, supplies.js, gear.js), no browser.
import { cpSync, mkdtempSync, writeFileSync, existsSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const REPO = { at: 'AppalachianTrail', pct: 'PCT', cdt: 'CDT', ft: 'FloridaTrail' }, HOME = process.env.REPOS || '/home/claude';
const trails = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(REPO); let bad = 0, checks = 0;
const need = (name, ok, more = '') => { checks++; console.log((ok ? 'ok   ' : 'FAIL ') + name, ok ? '' : more); if (!ok) bad++; };
for (const t of trails) {
  const src = join(HOME, REPO[t], 'src'), dir = mkdtempSync(join(tmpdir(), 'foods-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const f of ['supplies', 'food', 'gear', 'ache', 'bodyweight']) if (existsSync(join(src, f + '.js'))) cpSync(join(src, f + '.js'), join(dir, f + '.js')); if (existsSync(join(src, 'trail'))) cpSync(join(src, 'trail'), join(dir, 'trail'), { recursive: true });
  const F = await import(join(dir, 'food.js')), P = F.FOODS.potatoes, B = F.FOODS.pbar;
  // a hiker on a Real Hike, with a canister stove or with none (then everything is cold soaked)
  const hiker = (stove, pantry) => { const S = { mode: 'challenge', energy: 20, hunger: 1.5, fuel: 100, water: 2, food: 0, pantry: { ...pantry }, gear: { stove: { on: stove, v: 'canister' }, pot: { on: true }, spoon: { on: true } } }; S.food = F.pantryLb(S); return S; };
  const eat = (stove, k) => { const S = hiker(stove, { [k]: 1 }), m = F.eatFood(S, k, { temp: 50 }); return { S, m, lift: S.energy - 20 }; };

  need(`${t}: instant mashed potatoes with Spam are a food`, !!P && /mashed potatoes/i.test(P.n) && /spam/i.test(P.n), JSON.stringify(P));
  need(`${t}: a protein bar is a food`, !!B && /protein bar/i.test(B.n), JSON.stringify(B));
  if (!P || !B) continue;
  need(`${t}: the potatoes are a dinner of a pouch of each (6 to 7 oz, 600 to 720 kcal), at dollar-store prices`, P.lb >= 0.36 && P.lb <= 0.45 && P.k >= 600 && P.k <= 720 && P.cost <= 4 && P.t.includes('d'), JSON.stringify(P));
  need(`${t}: the bar is a snack or a breakfast of about 2 oz (200 to 300 kcal)`, B.lb >= 0.1 && B.lb <= 0.17 && B.k >= 200 && B.k <= 300 && B.cost <= 3 && B.t.includes('s') && B.t.includes('b'), JSON.stringify(B));
  need(`${t}: neither needs a stove`, !P.fuel && !B.fuel);
  { const hot = eat(true, 'potatoes'), cold = eat(false, 'potatoes'), mh = eat(true, 'mac'), mc = eat(false, 'mac');
    need(`${t}: (check of the test) mac and cheese soaked cold lifts four fifths of a hot one`, Math.abs(mc.lift / mh.lift - 0.8) < 0.001 && mh.m.hot && !mc.m.hot, `${mc.lift} of ${mh.lift}`);
    need(`${t}: the potatoes lift a hiker without a stove as much as one who has a stove (${cold.lift.toFixed(1)} energy)`, cold.lift > 15 && Math.abs(cold.lift - hot.lift) < 1e-9, `${cold.lift} without, ${hot.lift} with`);
    need(`${t}: and as much as mac and cheese, which has more in it, does soaked cold`, cold.lift >= mc.lift, `${cold.lift} against ${mc.lift}`);
    need(`${t}: they burn no fuel, and the words are the same either way`, hot.S.fuel === 100 && hot.m.say === cold.m.say && !/^Cold/.test(cold.m.say) && !hot.m.hot, JSON.stringify([hot.S.fuel, hot.m.say, cold.m.say]));
    need(`${t}: ready in a quarter of an hour at most, and they count as a meal`, cold.m.hrs <= 0.25 && cold.m.meal && cold.m.gut === 'dinner', JSON.stringify(cold.m));
    need(`${t}: eaten means gone from the bag`, cold.S.food < 0.001 && !cold.S.pantry.potatoes, JSON.stringify(cold.S.pantry)); }
  { const b = eat(false, 'pbar'); need(`${t}: a protein bar is eaten in a few minutes and lifts about as its calories say`, b.m && b.m.hrs <= 0.1 && Math.abs(b.lift - B.k / 34) < 1e-9 && b.S.food < 0.001, JSON.stringify([b.m, b.lift])); }
  { const S = hiker(false, {}); S.food = 30; F.stock(S, 30); need(`${t}: both are in the ordinary mix that a resupply by the pound puts in the bag`, S.pantry.potatoes >= 1 && S.pantry.pbar >= 1, JSON.stringify(S.pantry)); }
  { const S = hiker(false, { potatoes: 1, mac: 1, ramen: 1, pbar: 1 }), L = F.table(S, 18), row = (k) => L.find((x) => x.k === k);
    need(`${t}: at dinner time the list offers the potatoes, without the mark for soaked or cooked food`, !!row('potatoes') && !/🧊|🔥/.test(row('potatoes').label) && / 🧊$/.test(row('mac').label), JSON.stringify(L.map((x) => x.label)));
    need(`${t}: and the bar too`, !!row('pbar') && !/🧊|🔥/.test(row('pbar').label)); }
  { const S = hiker(true, { potatoes: 2, pbar: 3 }), was = S.food; F.tidy(S); need(`${t}: the bag keeps them through a tidy-up`, S.pantry.potatoes === 2 && S.pantry.pbar === 3 && Math.abs(S.food - was) < 1e-9, JSON.stringify(S.pantry));
    F.buy(S, 'potatoes'); need(`${t}: buying one adds its weight`, S.pantry.potatoes === 3 && Math.abs(S.food - was - P.lb) < 1e-9); }
  need(`${t}: potatoes, like granola and couscous, are eaten out of a bowl, a bar out of the hand`, !!P.bowl && !!F.FOODS.granola.bowl && !!F.FOODS.couscous.bowl && !B.bowl && !F.FOODS.bar.bowl && !F.FOODS.tuna.bowl);
  need(`${t}: every food still has a name, a weight, calories, a price, a time and words`, Object.values(F.FOODS).every((f) => f.n && f.lb > 0 && f.k > 0 && f.cost > 0 && f.hrs > 0 && f.t && f.g && f.say && (!f.fuel || f.cold)));
}
console.log(bad ? `foods FAILED: ${bad} of ${checks} checks` : `foods all ok (${checks} checks)`); process.exit(bad ? 1 : 0);
