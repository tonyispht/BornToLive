// The compass along the top (owner, 2026-12-31, after his picture): where you look, and an orange mark for the way your hike goes, so nobody walks back the way they came.
// Off the path the mark points back to the trail. Bearings in degrees, 0 = north, clockwise. Drawn only when something changed.
const KEY = 'trails-compass', get = () => { try { return localStorage.getItem(KEY) !== '0'; } catch { return true; } }, wrap = (d) => ((d + 540) % 360) - 180, mod = (d) => ((d % 360) + 360) % 360;
const NAMES = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }, CREAM = '#fff2d6', DIM = 'rgba(232,218,190,', TRAIL = '#ff9a5c', H = 40;
export function makeCompass(after) {
  const css = document.createElement('style'); css.textContent = `#compass{position:fixed;left:50%;transform:translateX(-50%);top:max(2px,env(safe-area-inset-top));width:min(96vw,560px);height:${H}px;z-index:4;pointer-events:none}#compass.hidden,body.catview #compass{display:none}body.cmpOn :is(#top,#devBar,#devBtn,#lastBeast,#selfFly,#fsBtn,#bugBtn,#lampBtn,#fps,#flyTag,#visitBar):not([style*="top:"]){margin-top:${H - 4}px}body.cmpOn #ownerChip:not([style*="top:"]){margin-top:${H - 2}px}@media (orientation:landscape){body.cmpOn #toast{margin-top:${H - 2}px}}`; document.head.append(css);
  const cv = document.createElement('canvas'); cv.id = 'compass'; cv.className = 'hidden'; cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', 'Compass'); document.body.append(cv); const g = cv.getContext('2d');
  const row = document.createElement('div'); row.className = 'opt'; row.innerHTML = '<span>Compass</span><select id="cmpSel"><option value="1">On</option><option value="0">Off</option></select>'; after?.closest('.opt')?.after(row); const sel = row.querySelector('select');
  let on = get(), last = '', w = 0, dpr = 0, pulse = 0; sel.value = on ? '1' : '0'; sel.onchange = () => { on = sel.value === '1'; try { localStorage.setItem(KEY, sel.value); } catch { /* private window */ } last = ''; };
  function paint(b, tb, off, wrong) {
    const W = cv.clientWidth || 380, D = Math.min(3, window.devicePixelRatio || 1); if (W !== w || D !== dpr) { w = W; dpr = D; cv.width = W * D; cv.height = H * D; }
    g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); const half = W > 460 ? 90 : 60, px = (W / 2 - 14) / half, y0 = 13, y1 = H - 3, mid = W / 2, fade = (x) => Math.min(1, Math.max(0, 1.12 - Math.abs(x - mid) / (W / 2)) * 2.2);
    const bg = g.createLinearGradient(0, 0, W, 0); for (const [s, a] of [[0, 0], [0.12, 0.5], [0.5, 0.62], [0.88, 0.5], [1, 0]]) bg.addColorStop(s, `rgba(20,17,12,${a})`); g.fillStyle = bg; g.fillRect(0, y0, W, y1 - y0);
    const ln = g.createLinearGradient(0, 0, W, 0); for (const [s, a] of [[0, 0], [0.25, 0.35], [0.5, 0.95], [0.75, 0.35], [1, 0]]) ln.addColorStop(s, `rgba(240,222,184,${a})`); g.fillStyle = ln; g.fillRect(0, y0, W, 1); g.fillRect(0, y1 - 1, W, 1);
    g.strokeStyle = DIM + '.6)'; g.lineWidth = 1; for (const [x, s] of [[8, 1], [W - 8, -1]]) for (const [y, v] of [[y0 - 2.5, 1], [y1 + 1.5, -1]]) { g.beginPath(); g.moveTo(x + s * 7, y); g.lineTo(x, y); g.lineTo(x, y + v * 5); g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    for (let d = Math.ceil((b - half) / 3) * 3; d <= b + half; d += 3) { const x = mid + (d - b) * px, m = mod(d), big = m % 15 === 0, n = NAMES[m], a = fade(x); g.fillStyle = DIM + (n ? 1 : big ? 0.85 : 0.45) * a + ')'; g.fillRect(x - 0.5, y0 + 2, n ? 1.6 : 1, big ? 7 : 4); if (!big) continue;
      if (n) { g.save(); g.globalAlpha = a; g.shadowColor = 'rgba(255,196,110,.9)'; g.shadowBlur = 6; g.fillStyle = CREAM; g.font = `700 ${n.length > 1 ? 12 : 14}px system-ui,sans-serif`; g.fillText(n, x, y1 - 3.5); g.restore(); } else if (W > 460 || m % 45 === 15 || m % 45 === 30) { g.fillStyle = DIM + 0.8 * a + ')'; g.font = '500 10px system-ui,sans-serif'; g.fillText(m, x, y1 - 4.5); } }
    // the way of the hike: on the scale, or an arrow at the edge that says which way to turn
    if (tb !== null) { const e = wrap(tb - b), lim = half - 9, side = Math.abs(e) > lim, x = mid + Math.max(-lim, Math.min(lim, e)) * px, col = wrong ? '#ff5a4a' : TRAIL; g.save(); g.fillStyle = col; g.shadowColor = '#000'; g.shadowBlur = 3; if (wrong) g.globalAlpha = 0.6 + 0.4 * Math.sin(pulse * 6); g.beginPath();
      if (side) { const s = Math.sign(e) || 1, yy = (y0 + y1) / 2; g.moveTo(x + s * 9, yy); g.lineTo(x - s * 1, yy - 6.5); g.lineTo(x - s * 1, yy + 6.5); g.fill(); g.font = '700 10px system-ui,sans-serif'; g.textAlign = s > 0 ? 'right' : 'left'; const t = off ? 'back to trail' : 'trail', tw = g.measureText(t).width; g.fillStyle = 'rgba(20,17,12,.86)'; g.shadowBlur = 0; g.fillRect(s > 0 ? x - 8 - tw : x + 4, yy - 7, tw + 4, 14); g.fillStyle = col; g.fillText(t, x - s * 6, yy + 3.5); }
      else { g.moveTo(x, y0 + 1); g.lineTo(x - 5.5, y0 - 8); g.lineTo(x + 5.5, y0 - 8); g.fill(); g.fillRect(x - 1, y0, 2, y1 - y0); } g.restore(); }
    const t = String(Math.round(mod(b)) % 360).padStart(3, '0') + '°'; g.fillStyle = 'rgba(38,32,22,.96)'; g.strokeStyle = 'rgba(240,222,184,.75)'; g.beginPath(); g.moveTo(mid - 17, 0.5); g.lineTo(mid + 17, 0.5); g.lineTo(mid + 17, y0 + 0.5); g.lineTo(mid + 5, y0 + 0.5); g.lineTo(mid, y0 + 6); g.lineTo(mid - 5, y0 + 0.5); g.lineTo(mid - 17, y0 + 0.5); g.closePath(); g.fill(); g.stroke(); g.fillStyle = CREAM; g.font = '700 11px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText(t, mid + 1, 11);
  }
  return { get on() { return on; },
    /** show; yaw of the view and of the way ahead as the game counts them; off = away from the path; wrong = walking the other way */
    tick(dt, show, yaw, way, off, wrong) {
      const v = on && show; cv.classList.toggle('hidden', !v); document.body.classList.toggle('cmpOn', !!v); if (!v) { last = ''; return; }
      const b = mod(-yaw * 180 / Math.PI), tb = way === null ? null : mod(-way * 180 / Math.PI); if (wrong) pulse += dt; const k = b.toFixed(1) + '|' + (tb === null ? '' : tb.toFixed(0)) + off + (wrong ? pulse.toFixed(1) : '') + innerWidth; if (k === last) return; last = k; paint(b, tb, off, wrong);
    } };
}
