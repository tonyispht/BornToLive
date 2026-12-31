// Who sets out: the character made in Born To Live. Its trail version (for other players, share cards and the body the pack is fitted to) is made from the same sliders.
import * as Gear from '@at/gear.js';
import { bedLike } from '@at/bed.js';
import { importBuild, modernise } from '@at/people/looks.js';
const H = globalThis.__btl; let made = null;
// the trail's reader knows only some of this game's shoes and made the rest barefoot
export const shod = (look, c) => { if (c?.shoes && look.shoes && look.shoes.kind === 'none') look.shoes = { ...look.shoes, kind: /trainer|sneak|run/i.test(c.shoes) ? 'runners' : 'boots' }; return look; };
export function bornLook(old) {
  if (!made) { try { const r = importBuild(JSON.stringify(H.code)); made = modernise(shod(r.look || r, H.code)); } catch (e) { console.warn('born look', e); return old; } }
  const l = JSON.parse(JSON.stringify(made)); l.pack = { ...(old?.pack || {}) }; l.tattoos ||= []; return l;
}
// what was packed at home (home.js) goes onto the hiker. From scratch it is all there is; on another hike it joins what the hike already has
function wear(S, c) {
  const all = c.style === 'scratch';
  if (all) { Object.assign(S, { scratch: 1, custom: [], type: 'hiker', gearFx: true }); if (!c.cont) Object.assign(S, { cash: 0, food: 0, kits: 0 }); }
  Gear.ensure(S);
  for (const it of Gear.ITEMS) { const v = c.items[it.id]; if (v) S.gear[it.id] = { on: true, v }; else if (all) S.gear[it.id] = { on: false, v: S.gear[it.id].v }; }
  if (c.items.shelter) bedLike(S, c.items.shelter);
  if (all) S.waterCap = c.cap; else S.waterCap = Math.max(S.waterCap, c.cap);
  S.water = all ? Math.min(S.waterCap, Gear.packless(S) ? Gear.PACKLESS_WATER : 99) : S.water; S.food = (S.food || 0) + c.food; S.kits = Math.min(6, (S.kits || 0) + c.kits); S.cash = (S.cash || 0) + c.cash; if (all && !c.cont) S.cash0 = c.cash;
  Gear.charged(S);
}
// the weight in the creator is the weight on the trail (a player's 130 lb hiker weighed 193, 2026-12-31). Changed at home during a hike, it changes there too, and what was lost or won on the way stays
const pounds = () => { const { S: C, Char } = H.app; return Math.round((C.wtSep ? +C.wtOwn : Char.lbs) || 0); };
export const bornWeight = (S, guess) => { const w = pounds(); return w >= 60 ? (S.bwC = w) : guess; };
function weigh(S) { const w = pounds(); if (!(w >= 60) || !S.bw || Math.abs((S.bwC || 0) - w) < 2) return; const d = w - S.bw0; for (const k of ['bw', 'bw0', 'bwLo', 'bwHi', 'bwShown', 'bwMark']) if (S[k]) S[k] += d; for (const x of S.bwLog || []) x[1] = Math.round((x[1] + d) * 10) / 10; S.bwC = w; }
export function bornStart(S) {
  weigh(S);
  if (!S.name && H.name) S.name = H.name;
  const c = H.carried?.(); if (H.start === 'continue' && c?.cont) { wear(S, c); H.applied = 1; }
  H.outfit = (t) => { const k = H.carried?.(); if (H.start === 'scratch' && k && !k.cont) { wear(t, k); } else delete t.scratch; H.onTrail?.(); };
}
// on the plan sheet: what is in the pack was decided at home
export function bornPacked() { const c = H.start === 'scratch' && H.carried?.(); if (!c) return ''; const n = Object.keys(c.items).length; return `<p class="note">🎒 You carry ${n ? n + ` thing${n > 1 ? 's' : ''}` : 'no gear at all'}, ${c.food.toFixed(1)} lb of food and $${Math.round(c.cash).toLocaleString()}. Everything else you find, buy or do without.</p>`; }
// the pack of somebody who started from scratch: what you carry, and nothing you do not own
export function bornPack(S, open, o = {}) {
  const L = Gear.ITEMS.filter((it) => Gear.has(S, it.id)), t = Gear.totals(S);
  const acts = open(`<h2>🎒 Your pack</h2>${o.msg ? `<p class="good">${o.msg}</p>` : ''}<p><b>${t.lb.toFixed(1)} lb</b> of gear. What you do not have, you can buy in a town, trade for, or fetch from home.</p>${L.map((it) => `<div class="gear"><b>${Gear.variantName(S, it.id)}</b><small>${it.name} · ${(Gear.ozOf(S, it.id) / 16).toFixed(1)} lb${it.effect ? '. ' + it.effect : ''}</small>${it.id === 'backpack' ? '' : `<button data-s="home_${it.id}">Mail it home</button>`}</div>`).join('') || '<p>Nothing but the clothes you walk in.</p>'}<div class="choices"><button data-s="close" class="primary">Done</button></div>`);
  for (const it of L) acts['home_' + it.id] = () => { const g = S.gear[it.id]; H.toHome(it.id, g.v); g.on = false; bornPack(S, open, { ...o, msg: `${Gear.variantName(S, it.id)} is on its way home.` }); };
  acts.close = () => o.onClose?.();
}
