// forecast.mjs [at pct cdt ft]: AT-65, the weather forecast (src/forecast.js, the same file in all four trails), without the game.
// What it promises must be what the game's own weather (weather.js, journey.js) then does at that spot: every part of every day is compared with the
// real thing in steps of six minutes, for many hikes, dates and hours. Also: which parts of which days are shown at every hour, and the high ground ahead.
import { cpSync, mkdtempSync, writeFileSync, existsSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const REPO = { at: 'AppalachianTrail', pct: 'PCT', cdt: 'CDT', ft: 'FloridaTrail' }, HOME = process.env.REPOS || '/home/claude';
const trails = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(REPO); let bad = 0, checks = 0;
const need = (name, ok, more = '') => { checks++; if (!ok) { bad++; console.log('FAIL ' + name, more); } };
const DRY = ['Clear', 'Some clouds', 'Cloudy'], RAINY = ['Light rain', 'Rain', 'Heavy rain', 'Thunderstorm', 'Showers'], SNOWY = ['Light snow', 'Snow', 'Sleet', 'Blizzard', 'Snow showers'];
// where to try it: [latitude, metres above the sea, start of the hike]
const PLACES = { at: [[35.1, 1100, '2026-02-17'], [35.6, 1900, '2026-03-20'], [38.5, 900, '2026-06-01'], [44.2, 1500, '2026-07-25'], [45.5, 400, '2026-09-20']], pct: [[32.9, 1200, '2026-04-15'], [36.6, 3300, '2026-06-10'], [41.0, 1900, '2026-07-20'], [47.5, 1700, '2026-09-05']],
  cdt: [[32.5, 1700, '2026-04-20'], [37.5, 3600, '2026-06-15'], [44.5, 2400, '2026-08-01'], [48.5, 1900, '2026-09-10']], ft: [[26.0, 3, '2027-01-05'], [28.5, 20, '2027-02-10'], [30.4, 30, '2026-07-10'], [27.5, 10, '2026-09-01']] };

for (const t of trails) {
  const src = join(HOME, REPO[t], 'src'), dir = mkdtempSync(join(tmpdir(), 'forecast-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const f of ['forecast.js', 'weather.js', 'journey.js', 'days.js', 'section.js']) if (existsSync(join(src, f))) cpSync(join(src, f), join(dir, f)); if (existsSync(join(src, 'trail'))) cpSync(join(src, 'trail'), join(dir, 'trail'), { recursive: true });
  let F; try { F = await import(join(dir, 'forecast.js')); } catch (e) { need(`${t}: src/forecast.js is there`, false, String(e.message).split('\n')[0]); continue; }
  const W = await import(join(dir, 'weather.js')), J = await import(join(dir, 'journey.js'));

  /* ---- which parts of which days, at every hour of the clock ---- */
  const calm = () => ({ rain: 0, snow: 0, blizzard: 0, sky: 0, air: 0, wind: 0, thunder: 0, mist: 0, inCloud: 0 }), t60 = () => 60, shape = (hour) => F.days(hour, calm, t60).map((r) => [r.day, r.parts.map((p) => (p ? [+p.a.toFixed(2), +p.b.toFixed(2)] : 0))]);
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), is = (name, got, want) => need(`${t}: ${name}`, same(got, want), `\n   got    ${JSON.stringify(got)}\n   wanted ${JSON.stringify(want)}`);
  is('2 pm: the rest of today, tomorrow, the day after', shape(14), [[0, [0, [0, 4], [4, 16]]], [1, [[16, 22], [22, 28], [28, 40]]], [2, [[40, 46], [46, 52], [52, 64]]]]);
  is('6 am sharp: the whole day is still ahead', shape(6), [[0, [[0, 6], [6, 12], [12, 24]]], [1, [[24, 30], [30, 36], [36, 48]]], [2, [[48, 54], [54, 60], [60, 72]]]]);
  is('2 am: the rest of the night first, then today and tomorrow', shape(2), [[-1, [0, 0, [0, 4]]], [0, [[4, 10], [10, 16], [16, 28]]], [1, [[28, 34], [34, 40], [40, 52]]]]);
  is('11.30 pm: tonight is what is left of today', shape(23.5), [[0, [0, 0, [0, 6.5]]], [1, [[6.5, 12.5], [12.5, 18.5], [18.5, 30.5]]], [2, [[30.5, 36.5], [36.5, 42.5], [42.5, 54.5]]]]);
  is('5.30 pm: half an hour of afternoon is not worth a line', shape(17.5), [[0, [0, 0, [0.5, 12.5]]], [1, [[12.5, 18.5], [18.5, 24.5], [24.5, 36.5]]], [2, [[36.5, 42.5], [42.5, 48.5], [48.5, 60.5]]]]);
  is('5.30 am: half an hour of night is not worth a line', shape(5.5), [[0, [[0.5, 6.5], [6.5, 12.5], [12.5, 24.5]]], [1, [[24.5, 30.5], [30.5, 36.5], [36.5, 48.5]]], [2, [[48.5, 54.5], [54.5, 60.5], [60.5, 72.5]]]]);
  { const d = F.days(14, calm, t60), n = d[0].parts[2], a = d[1].parts[1]; need(`${t}: a clear night has the moon, a clear afternoon the sun`, n.icon === '🌙' && a.icon === '☀️' && n.word === 'Clear' && a.word === 'Clear', JSON.stringify([n, a]));
    need(`${t}: a part gives its highest and its lowest temperature`, a.hi === 60 && a.lo === 60 && n.t === 60 && a.t === 60, JSON.stringify(a)); }
  { const snow = () => ({ ...calm(), snow: 0.6, sky: 1 }), d = F.days(9, snow, () => 24); need(`${t}: snow all day is called snow`, d.every((r) => r.parts.every((p) => !p || p.word === 'Snow')), JSON.stringify(d[0].parts.map((p) => p && p.word))); }
  { const burst = (h) => ({ ...calm(), rain: h > 5 && h < 6 ? 0.4 : 0, sky: 0.5 }), p = F.days(8, burst, t60)[0].parts[1]; need(`${t}: one wet hour in an afternoon is showers, not rain`, p.word === 'Showers' && p.icon === '🌦️', JSON.stringify(p)); }
  { const up = (h) => 40 + h, d = F.days(14, calm, up); need(`${t}: by day the number shown is the high, at night the low`, d[1].parts[1].t === d[1].parts[1].hi && d[0].parts[2].t === d[0].parts[2].lo && d[0].parts[2].lo < d[0].parts[2].hi, JSON.stringify(d[0].parts[2])); }

  /* ---- the high ground ahead ---- */
  const hill = (s) => 800 + 700 * Math.exp(-(((s - 9000) / 2500) ** 2)), flat = () => 800;
  { const h = F.highAhead(hill, 0, 1, 24000, 40000); need(`${t}: the top of a hill 9 km ahead is found`, h && Math.abs(h.s - 9000) < 150 && Math.abs(h.ele - 1500) < 5, JSON.stringify(h));
    need(`${t}: flat ground ahead has no high point`, F.highAhead(flat, 0, 1, 24000, 40000) === null); need(`${t}: a hill behind you does not count`, F.highAhead(hill, 12000, 1, 24000, 40000) === null, JSON.stringify(F.highAhead(hill, 12000, 1, 24000, 40000)));
    const back = F.highAhead(hill, 20000, -1, 24000, 40000); need(`${t}: southbound it looks the other way`, back && Math.abs(back.s - 9000) < 150, JSON.stringify(back));
    need(`${t}: a hill beyond a day's walk is left out`, F.highAhead(hill, 0, 1, 5000, 40000) === null || F.highAhead(hill, 0, 1, 5000, 40000).ele < 900, JSON.stringify(F.highAhead(hill, 0, 1, 5000, 40000)));
    need(`${t}: it never looks past the end of the trail`, F.highAhead((s) => (s > 10000 ? 9999 : 800), 0, 1, 24000, 10000) === null); }

  /* ---- the truth: the game's own weather, six minutes at a time ---- */
  let cells = 0, wetCells = 0, stormCells = 0, snowCells = 0, worstT = 0; const miss = {}, near = (a, b) => Object.keys(a).every((k) => Math.abs(a[k] - b[k]) < 1e-6);      // the same but for the last digits (the hours are added up in another order)
  const note = (k, s) => { (miss[k] ||= []).length < 3 && miss[k].push(s); need(`${t}: ${k}`, false, s); };
  for (const [lat, ele, start] of PLACES[t]) for (let hike = 0; hike < 40; hike++) {
    const seed = 1000 + hike * 7919 + Math.round(lat * 10), day = 3 + (hike * 5) % 60, hour = [6.2, 9.5, 13, 16.4, 20, 23.2, 2.5][hike % 7], date = (dd) => J.dateFor(start, day + dd);
    // as main.js does it: the hiker's clock runs on, and the calendar with it
    const at = (h) => { const x = hour + h, dd = Math.floor(x / 24); return [(day - 1) * 24 + x, date(dd), x % 24]; };
    const look = (h) => { const [T, d, c] = at(h); return W.weatherAt(seed, T, d, lat, ele, J.temperature(d, lat, ele, c, 0)); }, temp = (h, w) => { const [, d, c] = at(h); return J.temperature(d, lat, ele, c, w.rain) + w.air; };
    // the card's own way to the weather (skyOf) must be this very weather, here and on higher ground
    { const o = { seed, T: (day - 1) * 24 + hour, date: date(0), lat, ele, hour }, sky = F.skyOf?.(o, J.temperature), up = F.skyOf?.(o, J.temperature, ele + 600), lookUp = (h) => { const [T, d, c] = at(h); return W.weatherAt(seed, T, d, lat, ele + 600, J.temperature(d, lat, ele + 600, c, 0)); }; let off = !sky;
      for (let h = 0; sky && h < 72; h += 1.7) { const a = look(h), b = sky.look(h), c = lookUp(h), d = up.look(h), [, dt, cl] = at(h); if (!near(a, b) || !near(c, d) || Math.abs(temp(h, a) - sky.temp(h, b)) > 1e-6 || Math.abs(J.temperature(dt, lat, ele + 600, cl, c.rain) + c.air - up.temp(h, d)) > 1e-6) off = true; }
      if (off) note('skyOf gives the weather the game has at that spot and hour, and on higher ground', `${lat}° ${ele} m, hike ${hike}`); checks++; }
    for (const row of F.days(hour, look, temp)) for (const p of row.parts) {
      if (!p) continue; cells++; let hi = -99, lo = 999, wet = 0, storm = 0, snow = 0, n = 0;
      for (let h = p.a + 0.05; h < p.b; h += 0.1) { const w = look(h), v = temp(h, w), name = W.nameOf(w)[1]; n++; hi = Math.max(hi, v); lo = Math.min(lo, v); if (!DRY.includes(name)) wet++; if (name === 'Thunderstorm') storm++; if (SNOWY.includes(name)) snow++; }
      const share = wet / n, id = `${lat}° ${ele} m, hike ${hike}, day ${day} ${hour}h, part ${p.a.toFixed(1)}-${p.b.toFixed(1)} "${p.word}" (really wet ${(share * 100).toFixed(0)}%, storm ${(storm / 10).toFixed(1)} h, ${lo.toFixed(0)} to ${hi.toFixed(0)}°F; said ${p.lo.toFixed(0)} to ${p.hi.toFixed(0)})`;
      worstT = Math.max(worstT, Math.abs(p.hi - hi), Math.abs(p.lo - lo));
      if (Math.abs(p.hi - hi) > 2 || Math.abs(p.lo - lo) > 2) note('high and low are right to 2°F', id);
      if (share >= 0.5 && (DRY.includes(p.word) || /howers/.test(p.word))) note('a part that is wet half the time or more is called rain or snow', id);
      if (share === 0 && !DRY.includes(p.word)) note('a dry part is never called wet', id);
      if (DRY.includes(p.word) && share > 0.1) note('a part called dry is dry (a sprinkle of a tenth of it at most)', id);
      if (p.word === 'Thunderstorm' && !storm) note('a thunderstorm is only promised where there is one', id);
      if (storm >= 6 && !['Thunderstorm', 'Blizzard'].includes(p.word)) note('a thunderstorm of over half an hour is announced', id);
      if (SNOWY.includes(p.word) && !snow) note('snow is only promised where it snows', id);
      if (snow / n >= 0.5 && !SNOWY.includes(p.word)) note('a part that snows half the time is called snow', id);
      if (![...DRY, ...RAINY, ...SNOWY].includes(p.word)) note('every part has one of the known words', id);
      if (!DRY.includes(p.word)) wetCells++; if (p.word === 'Thunderstorm') stormCells++; if (SNOWY.includes(p.word)) snowCells++;
      checks += 8;
    }
  }
  console.log(`${t}: ${cells} parts of days compared with the real weather: ${wetCells} wet, ${stormCells} with thunder, ${snowCells} with snow; the worst temperature was ${worstT.toFixed(1)}°F off`);
  need(`${t}: the comparison saw wet and dry parts`, wetCells > 20 && cells - wetCells > 100, `${wetCells} of ${cells}`);
}
console.log(bad ? `forecast FAILED: ${bad} of ${checks} checks` : `forecast all ok (${checks} checks)`); process.exit(bad ? 1 : 0);
