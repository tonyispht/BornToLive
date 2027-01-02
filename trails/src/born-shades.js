// SUNGLASSES (a player's wish, AT-36, 2027-01-01): when the low sun of morning or evening shines into the hiker's eyes, a small card offers a pair. Everybody has one; it weighs and costs nothing.
// Put on, they are on the character's face, and through the hiker's own eyes the glare is softer and the light a little amber, less and less as the evening gets dark. They come off by themselves when the sun is higher or gone.
// Asked once per sunrise and once per sunset. The choice (ask, by themselves, all day, never) is kept in `mfh-shades`, apart from hikes and characters: neither ever learns of them.
const KEY = 'mfh-shades', MODES = ['ask', 'auto', 'on', 'off'], PAIR = 'Shades', STAYS = 20, H = globalThis.__btl, { Char, Stage, S: C } = H.app;
const get = () => { try { const v = localStorage.getItem(KEY); return MODES.includes(v) ? v : 'ask'; } catch { return 'ask'; } };
export const CARD = `#shadeAsk{position:fixed;left:max(10px,env(safe-area-inset-left));top:calc(204px + env(safe-area-inset-top));z-index:5;box-sizing:border-box;width:min(232px,62vw);padding:9px 10px 10px;border-radius:14px;background:rgba(20,22,24,.86);border:1px solid rgba(255,196,110,.4);color:#fff;font:600 14px/1.3 Figtree,system-ui,sans-serif;pointer-events:auto;animation:shIn .35s}@keyframes shIn{from{opacity:0;transform:translateX(-10px)}}
#shadeAsk p{margin:0 0 8px}#shadeAsk div{display:flex;gap:7px}#shadeAsk button{flex:1;min-height:44px;padding:0 6px;border-radius:12px;border:1px solid #ffffff2e;background:#ffffff14;color:#fff;font:600 14px Figtree,system-ui,sans-serif}#shadeAsk small{display:inline-block;margin-left:5px;padding:1px 6px;border-radius:6px;background:#0003;font:700 11px Figtree,system-ui,sans-serif}#shadeAsk .yes{border:0;background:#ff7a5c;color:#2a120b}
@media (orientation:portrait){#shadeAsk{top:27%}}@media (orientation:landscape) and (max-height:520px){#shadeAsk{left:auto;right:calc(64px + env(safe-area-inset-right));top:calc(60px + env(safe-area-inset-top))}}
body.cmpOn #shadeAsk{margin-top:38px}body:has(.modal:not(.hidden)) #shadeAsk,body.clean #shadeAsk,body.uiedit #shadeAsk,body.catview #shadeAsk{display:none}body.shading #toast{translate:0 var(--shade)}`;
// a computer or a Steam Deck: G or the X button puts them on, Escape or B says no
const KEYHINT = () => { let pad = false; try { pad = [...navigator.getGamepads?.() || []].some(Boolean); } catch { /* not allowed here */ } return pad ? ' <small>X</small>' : matchMedia('(pointer:fine) and (hover:hover)').matches ? ' <small>G</small>' : ''; };
// what hides the whole face, and glasses that are dark already
const bare = () => !/^(Knight helm|Hood|Motocross helmet|Balaclava|Luchador mask)$/.test(C.hat || '') && C.outfit !== 'Cyborg suit' && (!C.mask || /^(Face mask|Bandana mask)$/.test(C.mask)), dark = () => C.glasses === 'Shades' || C.glasses === 'Aviator';

// X: after (the menu row it comes below), sun (the sun's direction), sky() → { night, rain, fog, rise, set }, day() → a name for this morning or evening, toast, join(material)
export function makeShades(X) {
  const css = document.createElement('style'); css.textContent = CARD; document.head.append(css);
  const row = document.createElement('div'); row.className = 'opt'; row.innerHTML = '<span>Sunglasses</span><select id="shadeSel"><option value="ask">Ask when the sun is low</option><option value="auto">On by themselves in low sun</option><option value="on">On all day</option><option value="off">Never</option></select>'; X.after?.closest('.opt')?.after(row);
  const sel = row.querySelector('select'); let mode = get(), worn = false, yes = '', said = '', seen = 0, gone = 0, left = 0, card = null, tint = 0, due = 0, low = false;
  sel.value = mode; sel.onchange = () => { mode = sel.value; try { localStorage.setItem(KEY, mode); } catch { /* private window: until the page closes */ } shut(); said = yes = ''; seen = gone = 0; if (mode === 'off') put(false); };
  addEventListener('keydown', (e) => { if (!card || e.repeat || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') || !card.offsetWidth) return; if (e.code === 'KeyG') card.querySelector('.yes').click(); else if (e.code === 'Escape') shut(); });
  const shut = () => { card?.remove(); card = null; document.body.classList.remove('shading'); };
  function ask() {
    said = X.day(); left = STAYS; card = document.createElement('div'); card.id = 'shadeAsk'; card.setAttribute('role', 'group'); card.setAttribute('aria-label', 'Sunglasses'); card.innerHTML = `<p>😎 The sun is in your eyes. Sunglasses?</p><div><button type="button" class="yes">Put on${KEYHINT()}</button><button type="button" class="no">Not now</button></div>`;
    for (const n of ['pointerdown', 'pointerup', 'pointermove', 'touchstart', 'wheel']) card.addEventListener(n, (e) => e.stopPropagation(), { passive: true });
    card.querySelector('.yes').onclick = () => { shut(); yes = X.day(); put(true); X.toast('😎 Sunglasses on', 'they come off when the sun is higher. More in ☰ under World', 5); }; card.querySelector('.no').onclick = shut;
    card.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation(); });      // the key presses the button, it does not start the walk
    document.body.append(card); document.body.style.setProperty('--shade', card.offsetHeight + 8 + 'px'); document.body.classList.add('shading');
  }
  /* ---------- on the face: a pair from the character's own wardrobe, laid over whatever is worn there. The character's settings are not touched ---------- */
  let show = false, job = Promise.resolve(); const wants = Char.wants; Char.wants = function (...a) { const w = wants.apply(this, a); if (show) w.glasses = PAIR; return w; };
  function dress() {
    job = job.then(async () => {
      const on = worn && bare() && !dark(); if (on === show) return; show = on; const ready = Stage.ready, was = Char.names.filter((c) => c !== 'glasses').flatMap((c) => (Char.slots[c]?.group || []).map((o) => [o, o.visible]));      // syncSlots shows everything worn: what the trail hides (the pack of home) stays hidden
      try { Stage.ready = async (L) => { for (const o of L) for (const m of [].concat(o.material)) X.join(m); }; await Char.syncSlots(); } catch (e) { console.warn('sunglasses', e); show = false; return; } finally { Stage.ready = ready; for (const [o, v] of was) o.visible = v; }      // no signal: no glasses to see, but the glare is softer all the same
      const g = Char.slots.glasses; if (!g) return; g.fit((C.glassesLoose || 0) * 0.6, Char.xf('glasses')); const u = g.mats[0].userData.u; u.uWeave.value = 0;
      if (show) { u.uTint.value.set('#17181a'); u.uAmt.value = 0.9; u.uRadd.value = -0.2; u.uLens.value = 1.45; u.uC2.value.set('#121316'); u.uPs.value = 1; }
      else { u.uTint.value.set(C.glassesTint); u.uAmt.value = C.glassesAmt; u.uRadd.value = C.glassesRough; u.uLens.value = C.lens; u.uC2.value.set(C.lensC); u.uPs.value = C.lensK; }
    });
  }
  function put(v) { if (v === worn) return; worn = v; dress(); }
  // Is the sun low and in the eyes? The game's light shines over hills and between trees, so they do not count as shade: at A.T. 123.81 (AT-36) a hillside stands 8 degrees above the sun, and the woods are full of glare. Only a steep wall close by does
  function lowSun(st) { const d = X.sun, k = X.sky(); return d.y > 0.02 && d.y < 0.34 && k.night < 0.6 && k.rain < 0.12 && k.fog < 0.45 && !wall(st); }
  function wall({ x, z, eye, groundH }) { const d = X.sun, l = Math.hypot(d.x, d.z), up = d.y / l + 0.3; for (let m = 6; m < 300; m *= 1.5) if (groundH(x + d.x / l * m, z + d.z / l * m) - eye > up * m) return true; return false; }
  const facing = (yaw) => { const d = X.sun; return (-Math.sin(yaw) * d.x - Math.cos(yaw) * d.z) / (Math.hypot(d.x, d.z) || 1); };
  return H.shades = {
    /** how much of the picture is seen through them, 0 to 1 */
    get tint() { return tint; }, sun: () => ({ ...X.sky(), y: X.sun.y, low }), face: X.face, state: () => ({ mode, worn, drawn: show && !!Char.slots.glasses?.group[0].visible, tint, low, said, asked: !!card }),
    /** st: free = nothing else is going on, box = a panel lies over everything, quiet = no message on the screen, first = through the hiker's own eyes, yaw = where they look, x, z, eye (height), groundH */
    tick(dt, st) {
      if ((due -= dt) <= 0) { due = 0.4; low = mode !== 'off' && lowSun(st); } const k = X.sky(), into = low && facing(st.yaw) > 0.77;
      seen = st.free && !st.box && into ? seen + dt : 0; gone = low ? 0 : gone + dt;
      if (mode === 'on') put(k.night < 0.5); else if (worn && gone > 4) put(false);
      if ((mode === 'auto' || mode === 'ask' && yes === X.day()) && seen > 1 && bare()) put(true);
      if (mode === 'ask' && !card && !worn && seen > 1.2 && st.quiet && said !== X.day() && bare() && !dark()) ask();
      if (card && (!st.free || !low)) { shut(); said = ''; } else if (card && !st.box && (left -= dt) <= 0) shut();      // broken off is not answered
      const t = worn && st.first ? (1 - k.night) * Math.min(1, Math.max(0, X.sun.y / 0.09)) : 0; tint += (t - tint) * Math.min(1, dt * 3); if (tint < 0.004 && !t) tint = 0;
    } };
}
