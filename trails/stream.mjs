// THE WOODS GROW A LITTLE IN EVERY PICTURE (owner, 2026-12-31: "occasional stutters while walking"). Edits at build time, merged into build.mjs like smooth.mjs.
// Every 24 metres a row of some eleven new patches of ground and plants comes into reach, 110 m ahead. Each used to be built whole within one picture, and when a shelter, a creek or a road
// came or went, all the patches it touches were built again in one go. Now a patch is a generator: a few milliseconds of it are done per picture (grow), finished patches wait until the row
// is complete and are then put in place together, so the lists of plants are drawn up once or twice for a row and not eleven times. What is needed at once (a jump, a new place, your own camp)
// is still built whole: update(..., 25) and patches missing close by. Patches near and far are swapped in one go, so nothing blinks.
const GROW = `  // build a patch whole
  whole(g) { const was = meshing; meshing = true; try { let r; while (!(r = g.next()).done); return r.value; } finally { meshing = was; } }
  setDown(c) { this.scene.add(c.mesh); if (c.water) this.scene.add(c.water); return c; }
  buildChunk(cx, cz) { return this.setDown(this.whole(this.growChunk(cx, cz))); }
  buildOuter(cx, cz, trees = false) { return this.whole(this.growOuter(cx, cz, trees)); }
  forget() { this.making = null; this.ready = new Map(); this.since = 0; }
  away(c) { const p = this.here; return !!p && Math.max(Math.abs((c.cx + 0.5) * CH - p[0]), Math.abs((c.cz + 0.5) * CH - p[1])) > 40; }
  // a few milliseconds of whatever is missing: worn-out patches first (nearest first), then new ones, then the ring of pictures. With nothing missing, the row that will be needed
  // next is grown ahead and kept (spare), so that it stands there in the very picture in which it comes into reach: nobody sees trees turn up
  grow(want, out, more) {
    if (this.growId !== D.frame.id || !this.ready) { this.growId = D.frame.id; this.forget(); }
    const R = this.ready, [px, pz] = this.here, old = []; for (const [id, c] of this.chunks) if (c.old && !R.has(id)) old.push([(c.cx * CH + CH / 2 - px) ** 2 + (c.cz * CH + CH / 2 - pz) ** 2, id, c.cx, c.cz]);
    if (want.length && want.every(([, id]) => R.has(id))) { this.settle(); want = []; }
    const pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH), k = Math.ceil(this.q.r / CH) + 1, spare = [];
    if (!this.making && !want.length && !out.length) for (let j = -k; j <= k; j++) for (let i = -k; i <= k; i++) { if (Math.max(Math.abs(i), Math.abs(j)) < k) continue; const cx = pcx + i, cz = pcz + j, id = cx + ',' + cz; if (!R.has(id) && !this.chunks.has(id)) { const x = (cx + 0.5) * CH - px, z = (cz + 0.5) * CH - pz; spare.push([Math.min(Math.abs(Math.abs(x) - k * CH), Math.abs(Math.abs(z) - k * CH)), id, cx, cz]); } }
    const lists = [[old, 'again'], [want, 'new'], [out, 'ring'], [spare, 'spare'], [more, 'strip']]; for (const [l] of lists) l.sort((a, b) => a[0] - b[0]);
    const far = (kind) => kind === 'ring' || kind === 'strip', next = () => { for (const [l, kind] of lists) for (const [, id0, cx, cz] of l) { const id = far(kind) ? 'o' + id0 : id0; if (!R.has(id)) return { id, kind, cx, cz, g: far(kind) ? this.growOuter(cx, cz, kind === 'strip') : this.growChunk(cx, cz) }; } return null; };
    const t0 = performance.now(), gap = Math.min(100, t0 - (this.last || t0)), ms = Math.max(want.length ? 5 : 3, Math.min(9, gap * 0.16)); this.last = t0; let idle = false;      // a slow device makes fewer pictures: more is done in each
    do {
      const m = this.making ||= next(); if (!m) { idle = true; break; } let r; const was = meshing; meshing = true; try { r = m.g.next(); } finally { meshing = was; }
      if (r.done) { this.making = null; if (m.kind !== 'spare' && !this.since) this.since = t0; R.set(m.id, { kind: m.kind, c: r.value }); }
    } while (performance.now() - t0 < ms);
    if (!this.since) return; const again = [...R.values()].some((q) => q.kind === 'again');
    if (idle || this.making?.kind === 'spare' || t0 - this.since > (again ? 1500 : 350)) this.settle();
  }
  settle() {
    const [px, pz] = this.here, k = Math.ceil(this.q.r / CH) + 1, pcx = Math.floor(px / CH), pcz = Math.floor(pz / CH); this.since = 0;
    for (const [id, { kind, c }] of this.ready) {
      const off = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz)); if (kind === 'spare' && off === k) continue;      // its time has not come
      this.ready.delete(id); if (kind === 'ring' || kind === 'strip') { const o = id.slice(1); if (!this.chunks.has(o)) { this.outer.set(o, c); this.outDirty = true; } continue; }
      const was = this.chunks.get(id); if (off > k || kind === 'again' && !was || kind !== 'again' && was) continue;
      if (was) this.drop(was); this.chunks.set(id, this.setDown(c)); if (this.outer.delete(id)) this.outDirty = true; if (this.away(c)) this.camKey = null; else this.dirty = true;
    }
  }
`;
export const stream = (swap) => ({
  'world.js': (t) => {
    // the patch, in steps
    t = swap(t, /  buildChunk\(cx, cz\) \{ meshing = true;[^\n]*\n/, () => GROW);
    t = swap(t, '  buildChunk0(cx, cz) {', '  *growChunk(cx, cz) {');
    t = swap(t, /for \(let j = 0; j < VN; j\+\+\) for \(let i = 0; i < VN; i\+\+\) \{/g, () => 'for (let j = 0; j < VN; j++) for (let i = 0; i < VN; i++) { if (!i && j % 3 === 2) yield;');
    t = swap(t, 'this.scene.add(fixed(mesh));', 'fixed(mesh);'); if (t.includes(' this.scene.add(c.water);\n    }\n')) t = swap(t, ' this.scene.add(c.water);\n    }\n', '\n    }\n');
    t = swap(t, /\n    this\.plant\(([^\n]*?)\); this\.pack\(c\);\n    return c;/, (m, a) => `\n    yield; yield* this.plant(${a}); yield; this.pack(c);\n    return c;`);
    // the ring of pictures
    { const all = [...t.matchAll(/\n  buildOuter\(cx, cz(, trees = false)?\) \{\n/g)]; if (all.length !== 1) throw Error('stream: buildOuter'); const a = all[0].index, b = t.indexOf('\n  }\n', a) + 5; let q = t.slice(a, b);
      q = swap(q, 'buildOuter(', '*growOuter('); q = swap(q, 'meshing = true; try {', '{'); q = swap(q, '} finally { meshing = false; }', '}'); q = swap(q, 'this.plant(', 'yield* this.plant('); q = swap(q, 'this.pack(c);', 'yield; this.pack(c);'); t = t.slice(0, a) + q + t.slice(b); }
    // the plants of a patch, three rows at a time
    { const a = t.indexOf('\n  plant(c, '), b = t.indexOf('\n  pack(c) {', a); if (a < 0 || b < 0) throw Error('stream: plant'); let q = t.slice(a, b); q = swap(q, '\n  plant(', '\n  *plant('); q = q.replace(/(?<![\w.*])scatter\(/g, 'yield* scatter(');
      q = swap(q, 'const scatter = (spacing, fn) => {', 'const scatter = function* (spacing, fn) {'); q = swap(q, /for \(let j = 0; j < n; j\+\+\) for \(let i = 0; i < n; i\+\+\) \{/, () => 'for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { if (!i && j % 3 === 2) yield;'); t = t.slice(0, a) + q + t.slice(b); }
    // what is missing is grown bit by bit, except when all of it is wanted at once or a patch close by is not there
    t = swap(t, "    this.playerMile = s / D.MI;\n", "    this.playerMile = s / D.MI; this.here = [px, pz]; if (budget >= 25) { this.forget(); for (const [id, c] of this.chunks) if (c.old) { this.drop(c); this.chunks.delete(id); this.dirty = true; } }\n");
    t = swap(t, 'want.slice(0, calm ? ((this.beat = !this.beat) ? 1 : 0) : budget)', 'want.slice(0, calm ? 0 : budget).filter((w) => all || w[0] <= 8)');
    t = swap(t, 'if (out.length && (all || (!want.length && (this.tick = !this.tick))))', 'if (out.length && all)');
    // at the start and after a jump the trees along the trail stand there at once (as many as can be made in 0.4 s, nearest first), instead of turning up one patch after the other
    if (t.includes('if (more.length && !out.length')) t = swap(t, /    if \(more\.length && !out\.length[^\n]*\n/, () => '    if (budget >= 200 && more.length && !out.length && !want.length) { more.sort((a, b) => a[0] - b[0]); const t0 = performance.now(); for (const [, id, cx, cz] of more) { if (performance.now() - t0 > 400) break; this.outer.set(id, this.buildOuter(cx, cz, true)); } this.outDirty = true; }\n');
    t = swap(t, '    if (this.outDirty) this.setOuter();', `    if (!all) this.grow(want.filter(([, id]) => !this.chunks.has(id)), out, ${t.includes('const more = []') ? 'out.length || want.length ? [] : more' : '[]'});\n    if (this.outDirty) this.setOuter();`);
    t = swap(t, 'this.drop(c); this.chunks.delete(id); this.dirty = true; }', 'this.drop(c); this.chunks.delete(id); this.camKey = null; }');
    // the ground changed: far patches are replaced when their new ones are ready, near ones at once
    t = swap(t, /(\n  refresh\(list\) \{\n    if \(!list\?\.length\) return;)/, (m) => m + ' this.forget();');
    t = swap(t, '{ this.drop(c); this.chunks.delete(id); } }\n    for (const [id, c] of this.outer)', '{ if (this.away(c)) c.old = true; else { this.drop(c); this.chunks.delete(id); } } }\n    for (const [id, c] of this.outer)');
    t = swap(t, '\n  reset() {\n', '\n  reset() {\n    this.forget();\n');
    t = swap(t, /for \(const \[id, c\] of pickd\) if \(this\.chunks\.get\(id\) === c && this\.stale\(c\)\) \{[^\n]*\n/, () => 'for (const [, c] of pickd) if (!c.old && this.stale(c)) { c.old = true; this.fixed = (this.fixed || 0) + 1; for (const [, c2] of close) if (!c2.old && this.stale(c2)) c2.old = true; break; }\n');
    return t;
  },
  // the elevation strip moves one point on the screen in some 25 metres: it was drawn four times a second
  'main.js': (t) => {
    t = swap(t, 'function drawProfile() {\n', `function drawProfile() {
  { const q = drawProfile, k = Math.round(S.s / 5) + '|' + dir() + metric(); q.n = (q.n || 0) + 1; if (!q.dirty && q.k === k && q.n % 8) return; q.k = k; q.dirty = false; }      // every 2 seconds anyway: its size may have been changed
`);
    // a shelter or a place that comes or goes: only what is missing close by is built at once, the rest bit by bit (warm() still builds everything after a jump)
    for (const f of ['ensureSites', 'ensureShelter']) { const a = t.indexOf(`\nfunction ${f}() {`), b = t.indexOf('\n}\n', a); if (a < 0) throw Error('stream: ' + f); t = t.slice(0, a) + t.slice(a, b).replaceAll('world.update(P.x, P.z, S.s, 25)', 'world.update(P.x, P.z, S.s, 24)') + t.slice(b); }
    return swap(t, '  if (!w) return;\n', '  if (!w) { drawProfile.k = 0; return; }\n');
  }
});
