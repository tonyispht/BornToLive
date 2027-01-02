// dreams.mjs [at pct cdt ft]: the owner's wish (2027-01-02): "a passing hiker mentioning the YouTube channel HikingDayDreams because he just made
// a review video of the game". With each trail's own passerby.js, no browser. Hikers pass about every third of a mile, so the rule is: everybody
// hears of it soon (about one passing hiker in seven brings it up), and then not again until some 90 other lines have been said (the game's own
// memory for lines). What is said, and that everything else is said as before. All that is known about the channel is its name and that video:
// the lines may say no more.
import { cpSync, mkdtempSync, writeFileSync, existsSync } from 'fs'; import { tmpdir } from 'os'; import { join } from 'path';
const REPO = { at: 'AppalachianTrail', pct: 'PCT', cdt: 'CDT', ft: 'FloridaTrail' }, HOME = process.env.REPOS || '/home/claude';
const trails = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(REPO); let bad = 0, checks = 0;
const need = (name, ok, more = '') => { checks++; console.log((ok ? 'ok   ' : 'FAIL ') + name, ok ? '' : more); if (!ok) bad++; };
const rng = (seed) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;      // the same dice every run
const CH = /HikingDayDreams/;
for (const t of trails) {
  const src = join(HOME, REPO[t], 'src'), dir = mkdtempSync(join(tmpdir(), 'dreams-')); writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  cpSync(join(src, 'passerby.js'), join(dir, 'passerby.js')); if (existsSync(join(src, 'trail'))) cpSync(join(src, 'trail'), join(dir, 'trail'), { recursive: true });
  const P = await import(join(dir, 'passerby.js'));
  const who = (o = {}) => ({ mi: 300, dir: 1, hour: 10, temp: 60, rain: 0, snow: 0, fog: 0, night: 0, bio: 'oak', season: 'summer', behind: false, name: 'Maple', pet: '', cat: false, done: 0.2, next: { name: 'Some Shelter', d: 3 }, town: { name: 'Sometown', d: 10 }, mark: { name: 'Some Peak', d: 12 }, ...o });
  const walk = (seed, o, n = 40000) => { const R = rng(seed), said = [], all = []; for (let i = 0; i < n; i++) all.push(P.passerLine(who({ hour: 6 + (i % 14), behind: i % 5 === 0, temp: 30 + (i % 60), rain: i % 9 === 0 ? 0.7 : 0, ...o }), said, R)); return all; };
  const all = walk(7), at = all.map((l, i) => (CH.test(l) ? i : -1)).filter((i) => i >= 0), ch = at.map((i) => all[i]), kinds = [...new Set(ch)], share = ch.length / all.length, hyp = all.filter((l) => /Hypno/.test(l)).length / all.length;

  // a new hike, or a hike that never heard of it: how many hikers pass before one brings it up (2,000 hikes)
  { const first = []; for (let h = 0; h < 2000; h++) { const R = rng(1000 + h), said = []; let n = 0; while (n < 400 && !CH.test(P.passerLine(who({ hour: 6 + (n % 14) }), said, R))) n++; first.push(n + 1); } first.sort((a, b) => a - b);
    need(`${t}: everybody hears of the HikingDayDreams channel soon: half of all hikes by hiker ${first[1000]}, 99 of 100 by hiker ${first[1980]}`, first[1000] >= 3 && first[1000] <= 7 && first[1980] <= 40, JSON.stringify([first[0], first[1000], first[1980], first[1999]])); }
  need(`${t}: after that it is rare, like Hypno: about one line in a hundred on a long walk (${(share * 100).toFixed(2)}% of ${all.length})`, share > 0.0085 && share < 0.012, `${ch.length} of ${all.length}`);
  need(`${t}: every one of those lines gives the name as the owner wrote it, and says that it is on YouTube`, ch.length > 0 && ch.every((l) => /\bHikingDayDreams\b/.test(l) && /\bYouTube\b/.test(l)), JSON.stringify(kinds));
  need(`${t}: they say what is known, that he made a video about this game`, kinds.length > 0 && kinds.every((l) => /video|reviewed/i.test(l) && /\bgame\b/i.test(l)), JSON.stringify(kinds));
  need(`${t}: they are a hiker's words and no longer than the longest line there was (98 letters)`, kinds.length > 0 && kinds.every((l) => /^“[^“”]+”$/.test(l) && l.length <= 98), JSON.stringify(kinds.map((l) => l.length)));
  { const gap = at.slice(1).map((p, k) => p - at[k]), least = Math.min(...gap);
    need(`${t}: there are at least three ways of saying it, and it never comes up again before 90 other lines were said (closest: ${least} apart)`, kinds.length >= 3 && least > 90, `${kinds.length} lines, closest ${least}`); }
  need(`${t}: Hypno is still mentioned by about one in a hundred (${(hyp * 100).toFixed(2)}%)`, hyp > 0.006 && hyp < 0.014, String(hyp));
  { const rest = all.filter((l) => !CH.test(l) && !/Hypno/.test(l));
    need(`${t}: everything else is still said: ${new Set(rest).size} different lines, none empty, none with both names`, new Set(rest).size > 120 && all.every((l) => typeof l === 'string' && l.length > 3) && !all.some((l) => CH.test(l) && /Hypno/.test(l)), String(new Set(rest).size)); }
  // a hiker who carries the channel's name himself is greeted, not told about himself
  for (const name of ['HikingDayDreams', 'hiking day dreams', 'Hiking DayDreams']) { const mine = walk(11, { name }, 12000).filter((l) => CH.test(l));
    need(`${t}: a hiker called "${name}" is greeted by name and thanked for the video (${mine.length} times in 12,000)`, mine.length > 90 && mine.every((l) => !kinds.includes(l) && /\byou(r)?\b/i.test(l) && !/\b(he|his|him)\b/i.test(l) && /\bYouTube\b/.test(l) && /video/i.test(l) && /^“[^“”]+”$/.test(l) && l.length <= 98), JSON.stringify([...new Set(mine)])); }
  { const other = walk(11, { name: 'Dreams' }, 12000).filter((l) => CH.test(l)); need(`${t}: a hiker called "Dreams" is not taken for him, and hears what everybody hears`, other.length > 90 && other.every((l) => kinds.includes(l)), JSON.stringify([...new Set(other)])); }
}
console.log(bad ? `dreams FAILED (${bad} of ${checks})` : `dreams all ok (${checks} checks)`); process.exit(bad ? 1 : 0);
