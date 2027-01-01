// A clock the film rig can hold still. While `follow` is on it runs with the real clock (loading, getting into place);
// when filming, the rig moves it one video frame at a time, so every picture is 1/30 s of game time however long it took to draw.
(() => {
  if (window.__vt) return;
  const P = performance, rNow = P.now.bind(P), rRAF = window.requestAnimationFrame.bind(window), rCAF = window.cancelAnimationFrame.bind(window),
    rSI = window.setInterval.bind(window), rCT = window.clearTimeout.bind(window), rCI = window.clearInterval.bind(window), RD = Date;
  const V = window.__vt = { now: rNow(), d0: RD.now() - rNow(), raf: [], tm: new Map(), id: 5e8, follow: true, frames: 0, errs: [] };
  P.now = () => V.now;
  function VD(...a) { if (!new.target) return new RD(V.d0 + V.now).toString(); return a.length ? new RD(...a) : new RD(V.d0 + V.now); }
  VD.prototype = RD.prototype; VD.now = () => V.d0 + V.now; VD.parse = RD.parse; VD.UTC = RD.UTC; window.Date = VD;
  const run = (f, a) => { try { typeof f === 'function' ? f(...a) : (0, eval)(String(f)); } catch (e) { V.errs.push(String(e && e.stack || e).slice(0, 300)); console.error('vt', e); } };
  window.setTimeout = (f, ms, ...a) => { const id = ++V.id; V.tm.set(id, { t: V.now + Math.max(0, +ms || 0), f, a }); return id; };
  window.setInterval = (f, ms, ...a) => { const id = ++V.id, e = Math.max(1, +ms || 0); V.tm.set(id, { t: V.now + e, f, a, e }); return id; };
  window.clearTimeout = window.clearInterval = (id) => { if (!V.tm.delete(id)) { rCT(id); rCI(id); } };
  window.requestAnimationFrame = (cb) => { const id = ++V.id; V.raf.push([id, cb]); return id; };
  window.cancelAnimationFrame = (id) => { const i = V.raf.findIndex((q) => q[0] === id); if (i >= 0) V.raf.splice(i, 1); else rCAF(id); };
  V.timers = () => { let n = 0; for (;;) { let best = null, bid = 0; for (const [id, q] of V.tm) if (q.t <= V.now && (!best || q.t < best.t)) { best = q; bid = id; } if (!best || ++n > 400) break; if (best.e) best.t = Math.max(best.t + best.e, V.now - best.e * 3); else V.tm.delete(bid); run(best.f, best.a); } };
  V.frame = () => { const q = V.raf; V.raf = []; V.frames++; for (const [, cb] of q) run(cb, [V.now]); };
  // CSS transitions and animations keep the same clock: held, and moved along by hand
  V.anim = (fresh) => { for (const a of document.getAnimations()) { try { if (a.__t0 === undefined) a.__t0 = fresh ? V.now - (a.currentTime || 0) : V.now; if (a.playState !== 'paused') a.pause(); const end = a.effect?.getComputedTiming().endTime, at = Math.max(0, V.now - a.__t0); if (Number.isFinite(end) && at >= end) a.finish(); else a.currentTime = at; } catch (e) { /* gone meanwhile */ } } };
  V.hold = () => { if (!V.follow) return; V.follow = false; V.anim(true); };
  V.free = () => { if (V.follow) return; for (const a of document.getAnimations()) { try { delete a.__t0; a.play(); } catch (e) { /* */ } } V.follow = true; };
  V.step = (ms) => { V.now += ms; V.timers(); V.frame(); V.timers(); V.anim(false); return V.now; };
  rSI(() => { if (V.follow) { V.now = rNow(); V.timers(); } }, 4);
  const pump = () => { if (V.follow) { V.now = rNow(); V.timers(); V.frame(); } rRAF(pump); }; rRAF(pump);
})();
