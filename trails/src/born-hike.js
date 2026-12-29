// Who sets out: the character made in Born To Live. Its trail version (for other players, share cards and the body the pack is fitted to) is made from the same sliders.
import { importBuild, modernise } from '@at/people/looks.js';
const H = globalThis.__btl; let made = null;
export function bornLook(old) {
  if (!made) { try { const r = importBuild(JSON.stringify(H.code)); made = modernise(r.look || r); } catch (e) { console.warn('born look', e); return old; } }
  const l = JSON.parse(JSON.stringify(made)); l.pack = { ...(old?.pack || {}) }; l.tattoos ||= []; return l;
}
export function bornStart(S) { if (!S.name && H.name) S.name = H.name; }
