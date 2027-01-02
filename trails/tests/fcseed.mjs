// fcseed.mjs <at|pct|cdt|ft> <latitude> <metres> <start YYYY-MM-DD> <day> <hour> [mix|snow|storm|seed=N]: for forecast.py. <day> is the day on the hiker's clock (S.day);
// CAL=<n> in the environment is the day the calendar shows, when that is another one (days.js: an older hike, or many miles a day).
// Looks for a hike (weather seed) whose next three days at that spot have something to tell (dry and wet parts; snow or thunder when asked for),
// and prints what the forecast must then say, worked out here from the trail's own weather.js, journey.js and forecast.js, without the game.
import { cpSync, mkdtempSync, writeFileSync, existsSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const REPO = { at: 'AppalachianTrail', pct: 'PCT', cdt: 'CDT', ft: 'FloridaTrail' }, HOME = process.env.REPOS || '/home/claude';
const [t, lat, ele, start, day, hour, want = 'mix'] = process.argv.slice(2).map((v, i) => (i && i !== 3 && i !== 6 ? +v : v));
const src = join(HOME, REPO[t], 'src'), dir = mkdtempSync(join(tmpdir(), 'fcseed-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
for (const f of ['forecast.js', 'weather.js', 'journey.js', 'days.js', 'section.js']) if (existsSync(join(src, f))) cpSync(join(src, f), join(dir, f)); if (existsSync(join(src, 'trail'))) cpSync(join(src, 'trail'), join(dir, 'trail'), { recursive: true });
const F = await import(join(dir, 'forecast.js')), W = await import(join(dir, 'weather.js')), J = await import(join(dir, 'journey.js'));
const DRY = ['Clear', 'Some clouds', 'Cloudy'], SNOWY = ['Light snow', 'Snow', 'Sleet', 'Blizzard', 'Snow showers'];
const cal = +process.env.CAL || day, at = (h) => { const x = hour + h, dd = Math.floor(x / 24); return [(day - 1) * 24 + x, J.dateFor(start, cal + dd), x % 24]; };
function table(seed, m = ele) {
  const look = (h) => { const [T, d, c] = at(h); return W.weatherAt(seed, T, d, lat, m, J.temperature(d, lat, m, c, 0)); }, temp = (h, w) => { const [, d, c] = at(h); return J.temperature(d, lat, m, c, w.rain) + w.air; };
  const w0 = look(0); return { rows: F.days(hour, look, temp), now: { word: W.nameOf(w0)[1], temp: temp(0, w0) }, outlook: W.outlook(look, hour) };
}
const fits = (r) => { const P = r.rows.flatMap((x) => x.parts).filter(Boolean), wet = P.filter((p) => !DRY.includes(p.word)), words = new Set(P.map((p) => p.word));
  return wet.length >= 2 && P.length - wet.length >= 3 && words.size >= 4 && (want !== 'snow' || P.some((p) => SNOWY.includes(p.word))) && (want !== 'storm' || P.some((p) => p.word === 'Thunderstorm')); };
let seed = 0, r = null;
if (want.startsWith('seed=')) { seed = +want.slice(5); r = table(seed); } else for (seed = 1; seed < 200000; seed++) { r = table(seed); if (fits(r)) break; r = null; }
if (!r) { console.log(JSON.stringify({ error: 'no hike found with such weather' })); process.exit(1); }
const high = +process.env.HIGH || 0;      // metres of the high ground ahead: the same three days up there
console.log(JSON.stringify({ seed, ...r, dates: [0, 1, 2].map((n) => J.fmtDate(J.dateFor(start, cal + n))), high: high ? table(seed, high).rows : null }));
