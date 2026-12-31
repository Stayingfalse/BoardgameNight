// Helpers shared by the room page and the overlay for game page modules (assets/game-<kind>.js, window.GAME_UI[kind]).
// Load before the modules. Nothing here knows about a particular game. The second half (GAME_KIT.play) is for games played in the room.
(function () {
  const K = window.GAME_KIT = {};
  let css = false;
  const CSS = `.gcard{position:absolute;z-index:4;right:6px;top:6px;height:min(44cqh,40cqw);aspect-ratio:730/539;perspective:700px;pointer-events:none}
.cam:has(>.gcard:not([hidden])) :is(.playing,.pl){display:none!important}
.gcard[hidden]{display:none}.gcard.pop{animation:gcpop .45s cubic-bezier(.3,1.5,.6,1)}@keyframes gcpop{from{transform:scale(.3);opacity:0}}
.gcard>i{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.4,1.3,.6,1);transform:rotateY(180deg)}.gcard.up>i{transform:none}
.gcard img,.gcard b{position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6))}
.gcard img{object-fit:contain}
.gcard b{transform:rotateY(180deg);border-radius:9%/12%;background:var(--gcb,#3b2f27);box-shadow:inset 0 0 0 max(2px,.6cqh) rgba(0,0,0,.25),inset 0 0 0 max(3px,1.4cqh) var(--gcl,#e9dcc2);
 display:flex;align-items:center;justify-content:center;color:var(--gcl,#e9dcc2);font:800 max(9px,6cqh)/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}`;
  // a card in the corner of a camera tile. card = null (none), {back:true, label, color, ink} (face down), or {src, alt} (face up).
  // Going from face down to face up turns the card over; a new card pops in.
  K.card = function (tile, card) {
    if (!css) { css = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
    let el = tile.querySelector(':scope>.gcard');
    if (!card) { if (el) { el.hidden = true; el._k = ''; } return; }
    if (!el) { el = document.createElement('div'); el.className = 'gcard'; el.innerHTML = '<i><img alt=""><b></b></i>'; el.hidden = true; tile.append(el); }
    const k = card.back ? 'back:' + (card.label || '') : 'up:' + card.src;
    if (el._k === k) return;
    const fresh = el.hidden || !el._k, img = el.querySelector('img'), b = el.querySelector('b');
    if (card.back) { b.textContent = card.label || ''; el.style.setProperty('--gcb', card.color || ''); el.style.setProperty('--gcl', card.ink || ''); el.classList.remove('up'); }
    else { img.src = card.src; img.alt = card.alt || ''; el.classList.add('up'); }
    el.title = card.alt || card.label || '';
    if (fresh) { el.hidden = false; const i = el.firstChild; i.style.transition = 'none'; void i.offsetWidth; i.style.transition = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    el._k = k;
  };
  // ---- round a table: a game where the cameras are the seats (def.table, docs/GAMES.md). The same sums for the room page and the overlay.
  // K.seats(W, H, ids, {max: widest camera, a: shape, band: a name strip under it, gap, open: nobody in the middle of the top or the bottom, if it can be, so there's room for words}) → {W, H, u, cx, cy, tw, th, box (the table), at: {id: {x, y, cx, cy (camera), sx, sy (the place in front of it), a (degrees: which way that person faces), out (towards the camera)}}}
  // ids go round clockwise (to each one's left), the first at the bottom. u is the size of everything on the table (its em).
  K.seats = function (W, H, ids, o = {}) {
    const n = ids.length, a = o.a || 16 / 9, B = o.band || 0, G = o.gap || 10, tall = W < H * 1.2, u = Math.max(8, Math.min(W / (tall ? n > 6 ? 45 : 40 : 58), H / 34)), cx = W / 2, cy = H / 2;
    const spread = w => { const h = w / a + B, rx = (W - w) / 2, ry = (H - h) / 2; return { w, h, l: ids.map((id, i) => { const t = Math.PI / 2 + (i + (o.open && n % 2 === 0 ? .5 : 0)) * 2 * Math.PI / n, c = Math.cos(t), s = Math.sin(t), r = (Math.abs(c) ** 5 + Math.abs(s) ** 5) ** -.2; return [cx + rx * c * r, cy + ry * s * r]; }) }; };
    const fits = z => z.h < H * .27 && z.l.every(([x, y], i) => z.l.every(([X, Y], j) => j <= i || Math.abs(x - X) >= z.w + G || Math.abs(y - Y) >= z.h + G));
    let lo = 40, hi = Math.min(o.max || 1e9, W * (tall ? .32 : .22)); if (!fits(spread(hi))) { for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if (fits(spread(m))) lo = m; else hi = m; } hi = lo; }
    const z = spread(hi), s = 4.4 * u, at = {}; // s: room for what lies in front of someone
    ids.forEach((id, i) => { const [x, y] = z.l[i], dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d, k = Math.min((z.w / 2 + s * .5 + u * .4) / Math.max(1e-6, Math.abs(ux)), (z.h / 2 + s * .56 + u * .4) / Math.max(1e-6, Math.abs(uy)));
      at[id] = { x: x - z.w / 2, y: y - z.h / 2, cx: x, cy: y, sx: x + ux * k, sy: y + uy * k, ux, uy, a: Math.atan2(uy, ux) * 180 / Math.PI }; });
    // mid: where the thing in the middle goes, say: where the words go ({x, y above, y2 below, w}). Side by side on a wide table, over and under it on a tall one
    const mid = { x: tall ? cx : cx - 6.8 * u, y: cy }, say = tall ? { x: cx, y: cy - 9.8 * u, y2: cy + 9 * u, w: Math.min(22 * u, Math.max(14 * u, W - 2 * z.w - 2 * u)) } : { x: cx + 5 * u, y: cy - 2.8 * u, y2: cy + 2.8 * u, w: 14.500 * u };
    return { W, H, u, cx, cy, mid, say, small: u < 12, tall, tw: z.w, th: z.h, ids, at, box: { x: z.w * .5, y: z.h * .5, w: W - z.w, h: H - z.h } };
  };

  // room between the cameras and what lies in front of them. half: [width, height] of that, from its middle, in G.u. Returns place(w, h, y, [from, to]): the y nearest to y where a w × h box fits
  // in the middle of the table, clear of from–to; null when there's none
  K.gap = function (G, ids, [mw, mh]) {
    const u = G.u, seats = ids.map(id => G.at[id]).filter(Boolean), top = G.box.y + 1.6 * u, bottom = G.box.y + G.box.h - 1.6 * u, hits = (y, a, b, half) => y + half > a && y - half < b;
    const room = (a, b) => 2 * Math.max(0, Math.min(G.box.w / 2 - 2 * u, ...seats.flatMap(q => [hits(q.sy, a, b, mh * u) ? Math.abs(q.sx - G.cx) - mw * u : 1e4, hits(q.cy, a, b, G.th / 2) ? Math.abs(q.cx - G.cx) - G.tw / 2 : 1e4])));
    return (w, h, want, no) => { for (let k = 0; k <= (bottom - top) / u * 2; k++) for (const y of [want + k * u / 2, want - k * u / 2]) if (y - h / 2 >= top && y + h / 2 <= bottom && !(no && y + h / 2 > no[0] && y - h / 2 < no[1]) && room(y - h / 2, y + h / 2) >= w) return y; return null; };
  };

  // whether a game asks for more of the room page (module.wide: true, or a function of (S, table))
  K.wide = (g, S) => !!(g && g.wide && (typeof g.wide !== 'function' || g.wide(S, S.table)));

  // ================ games played in the room (play/<kind>.js on the server, assets/game-<kind>.js here): docs/GAMES.md is the guide
  const G = window.GAME_UI = window.GAME_UI || {};
  const esc = K.esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  // ---- the server's clock, and countdowns: K.clock(ts) in any html keeps itself up to date
  let off = 0; K.now = () => Date.now() + off; K.sync = S => { if (S && S.now) off = S.now - Date.now(); };
  const left = at => { const s = Math.max(0, Math.ceil((at - K.now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  K.clock = at => at ? `<span class="gkclock${at - K.now() < 10500 ? ' low' : ''}" data-clock="${+at}">${left(+at)}</span>` : '';
  setInterval(() => document.querySelectorAll('[data-clock]').forEach(el => { const at = +el.dataset.clock, t = left(at); if (el.textContent !== t) el.textContent = t; el.classList.toggle('low', at - K.now() < 10500); }), 250);
  // ---- K.patch(el, html): make el's content look like html, changing only what differs, so typed text, focus and running animations survive.
  // data-k="name" on siblings: matched by name, not by place. data-keep: made once, then left to the module's own code.
  K.patch = function (el, html) { if (el._html === html) return; el._html = html; const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); };
  const keyOf = n => n && n.dataset ? n.dataset.k || '' : '';
  function kids(a, b) {
    const keyed = new Map([...a.children].filter(keyOf).map(x => [keyOf(x), x])); let cur = a.firstChild;
    for (const n of [...b.childNodes]) {
      const k = keyOf(n), m = k ? keyed.get(k) : cur;
      if (m && m.nodeType === n.nodeType && m.nodeName === n.nodeName && keyOf(m) === k) { if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur); one(m, n); } else a.insertBefore(n, cur);
    }
    while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  }
  function one(m, n) {
    if (m.nodeType !== 1) { if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue; return; }
    if (n.hasAttribute('data-keep')) return;
    if (m._armed) { if (m.dataset.m === n.dataset.m && m.dataset.a === n.dataset.a) return; m._armed = 0; } // waiting for its second tap: leave it be
    for (const { name } of [...m.attributes]) if (!n.hasAttribute(name) && !(name === 'open' && m.nodeName === 'DETAILS') && !(name === 'disabled' && m._busy)) m.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (m.getAttribute(name) !== value) { m.setAttribute(name, value); if (name === 'value' && m !== document.activeElement) m.value = value; }
    if (m.nodeName === 'SELECT' && m !== document.activeElement) { kids(m, n); const o = n.querySelector('[selected]'); if (o) m.value = o.value; return; }
    if (m.nodeName !== 'TEXTAREA') kids(m, n);
  }
  // ---- buttons. A tap on [data-m="move"] sends that move with data-a (JSON); a <form data-m="move"> sends its fields. data-sure: asks for a second tap.
  K.btn = (label, move, args, cls = '', more = '') => `<button type=button class="btn ${cls}" data-m="${esc(move)}"${args ? ` data-a="${esc(JSON.stringify(args))}"` : ''} ${more}>${label}</button>`;
  // under the board of whoever gave the clue: correct it, or throw it out and get a new one (moves: reword {clue}, toss). A new clue closes the form
  K.fixClue = (clue, max) => `<div class=gkfix data-k=fix><details data-k="fx-${esc(clue)}"><summary class="btn sm">Fix the clue</summary><form data-m=reword><input class=field name=clue maxlength=${max} value="${esc(clue)}" aria-label="Your clue" autocomplete=off required><button class="btn pri">Change it</button></form></details>${K.btn('Throw it out', 'toss', null, 'sm ghost', 'data-sure="Sure? You start again"')}</div>`;
  K.fixed = d => d.fixed ? '<p class="gkh gkc" data-k=fxd>The clue was corrected. You can still change your mind.</p>' : '';
  // Every colour here comes from the game's own look (K.dress), so nothing below names one.
  const PCSS = `.gkp{display:flex;flex-direction:column;gap:14px}.gkfix{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;align-items:flex-start}.gkfix details[open]{flex-basis:100%}.gkfix summary{list-style:none;width:max-content;margin:0 auto}.gkfix summary::-webkit-details-marker{display:none}.gkfix form{margin-top:8px}.gkp h3{font:var(--dispw,700) 24px/1.1 var(--disp,inherit)}.gkp p{margin:0}.gkp form{display:flex;gap:8px}.gkp form .field{flex:1;min-width:0;font-size:16px}
.card.gkp{background:var(--gnd);color:var(--ink);border-color:var(--line)}.gkp .btn{background:var(--bg3);color:var(--ink)}.gkp .btn.pri{background:var(--amber);color:var(--on)}.gkp .btn.red{background:var(--red);color:#fff}.gkp .btn.green{background:var(--green);color:#fff}.gkp .btn.ghost{background:none;border:2px solid var(--line)}.gkp .btn.big{font:var(--dispw,700) 21px/1.1 var(--disp,inherit);white-space:normal}
.gkp .field{background:var(--bg2);color:var(--ink);border:2px solid var(--line)}.gkp .field::placeholder{color:var(--dim)}.gkp .field:focus{border-color:var(--amber)}
.gkp .pill{background:none;padding:0;font-size:14px;color:var(--dim)}.gkrow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gkc{text-align:center;justify-content:center}.gkbig{font:var(--dispw,700) clamp(22px,6cqw,36px)/1.1 var(--disp,inherit)}
.gkppl{display:flex;flex-wrap:wrap;gap:6px}.gkppl>span{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:5px;background:var(--bg3);font-weight:700}.gkppl>span.out{opacity:.5}.gkppl>span.me{box-shadow:inset 0 -3px 0 var(--amber)}
.gkppl button{border:0;background:none;color:var(--dim);cursor:pointer;padding:0 2px;font-size:16px;line-height:1}
.gkteams{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.gkteam{background:var(--bg2);padding:10px;display:flex;flex-direction:column;gap:8px}.gkteam>b{font:var(--dispw,700) 18px/1.1 var(--disp,inherit);background:var(--tc);color:#14181c;padding:.3em .5em;margin:-10px -10px 0}
.gkopt{display:flex;flex-direction:column;gap:6px}.gkopt small,.gkh{color:var(--dim);font-size:14px}.gkseg{display:flex;flex-wrap:wrap;gap:6px}.gkseg button{border:0;background:var(--bg3);color:var(--ink);border-radius:5px;padding:10px 13px;font-weight:700;cursor:pointer}.gkseg button.on{background:var(--amber);color:var(--on)}.gkseg button:disabled:not(.on){opacity:.55}.gkseg button:disabled{cursor:default}
.gkair{border-top:2px solid var(--line);padding-top:14px}.gkair>b{font:var(--dispw,700) 20px/1.1 var(--disp,inherit)}
.gkscore{display:flex;flex-direction:column}.gkscore>div{display:flex;gap:10px;align-items:baseline;padding:7px 2px;border-bottom:2px solid var(--line)}.gkscore>div.me b{text-decoration:underline;text-decoration-color:var(--amber);text-decoration-thickness:3px;text-underline-offset:3px}.gkscore>div.out{opacity:.5}.gkscore b{flex:none;max-width:60%;margin-right:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.gkscore .gkh{text-align:right}.gkscore i{font:var(--dispw,700) 1.15em/1 var(--disp,inherit);font-variant-numeric:tabular-nums}.gkscore .d{margin-right:.5em;color:var(--gain,var(--green))}
.gkhost{display:flex;gap:8px;flex-wrap:wrap;align-items:center;border-top:2px solid var(--line);padding-top:12px}.gkp>.gktourb{align-self:flex-start}.gkrules summary{cursor:pointer;color:var(--dim);font-weight:700}.gkrules ul{margin:8px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:5px}
.gkclock{font-variant-numeric:tabular-nums;font-weight:800}.gkclock.low{color:var(--low,var(--red))}.gkwin{font:var(--dispw,700) clamp(28px,8cqw,48px)/1.05 var(--disp,inherit);text-align:center;text-wrap:balance}.gkp .btn[data-armed]{background:var(--red);color:#fff}
#gmb{color:var(--ink);font-family:var(--font)}.gkb{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1em;text-align:center;line-height:1.2}.gkb h1{margin:0;font:var(--dispw,700) 4em/1 var(--disp,inherit);text-wrap:balance}.gkb .gkbig{font-size:2.4em}.gkb .gkppl{justify-content:center;font-size:1.35em}.gkb .gkh{font-size:1.25em}.gkb p{margin:0}
.gkb .gkscore{font-size:1.6em;width:min(24em,92%)}.gkb .gkscore.two{display:grid;grid-template-columns:1fr 1fr;gap:0 2.5em;width:min(34em,96%)}.gkb .gkscore>div{padding:.32em .1em;border-bottom-width:.08em}.gkb .gkwin{font-size:var(--ws,5.4em)}
#gmb:not(.tall) .gkover{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);align-content:center;gap:1em 3em;padding:0 1.5em}#gmb:not(.tall) .gkover>*{grid-column:1}#gmb:not(.tall) .gkover>.gkscore:last-child{grid-area:1/2/9/3;width:100%;align-self:center}
.gkpost{gap:1.3em}.gkpost h1{font-size:var(--ts)}.gkpost .pitch{font-size:1.75em;line-height:1.3;max-width:27em;text-wrap:balance;font-weight:600}.gkpost .who{font-size:1.75em;line-height:1.3;max-width:30em;text-wrap:balance}.gkpost .who b{font-weight:800}
.gkpost .gkteams{width:88%;gap:1em}.gkpost .gkteam{padding:.8em 1em 1em;gap:.6em}.gkpost .gkteam>b{font-size:2em;margin:-.4em -.5em 0}.gkpost .gkteam span{font-size:1.5em;font-weight:600;line-height:1.25}
.gkt{position:absolute;inset:0;font-family:var(--font);color:var(--ink);line-height:1.2}.gkt>*{position:absolute}.gkt .cap{transform:translate(-50%,-50%);text-align:center;font:var(--dispw,700) 2em/1.12 var(--disp,inherit);text-wrap:balance}
.cam.doze video,.cam.doze .face{filter:brightness(.28) saturate(.5)}.cam.doze{opacity:.75}
.cam.dark video,.cam.dark .face{visibility:hidden}.cam.dark{background:var(--bg2,#24407c) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Cpath d='M66 8A44 44 0 1 0 92 70 36 36 0 0 1 66 8Z' fill='%23ffe9a8'/%3E%3C/svg%3E") center 42%/auto 34% no-repeat}.cam.dark::after,.cam.dark .tag .eq{display:none!important}.cam.shh{opacity:.55}.cam.apart video,.cam.apart .face{filter:blur(22px) brightness(.45)}`;
  // ---- the look of a game (def.look): the colours, the lettering and the scene behind everything on stream. One set for the room page and the overlay.
  // {gnd, ink, dim, bg2 (a surface), bg3 (a small one), line, accent, on (text on the accent), green, red, gain (points won) and low (a clock running out) where green or red can't be read on gnd, font: [name, file in assets/fonts, weight], scene(portrait) → svg}
  // a scene covers the whole stream: draw(W, H) → svg shapes, 1920×1080 or 1080×1920. Keep the middle calm: the board is on top of it
  K.scene = draw => portrait => { const [W, H] = portrait ? [1080, 1920] : [1920, 1080]; return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden=true>${draw(W, H)}</svg>`; };
  K.dress = function (el, look) {
    const l = look || {}, v = { gnd: l.gnd, ink: l.ink, dim: l.dim, bg2: l.bg2, bg3: l.bg3, line: l.line, amber: l.accent, on: l.on, green: l.green, red: l.red, gain: l.gain, low: l.low, disp: l.font && `'${l.font[0]}',var(--font)`, dispw: l.font && (l.font[2] || 400) };
    if (l.font) style('gkf-' + l.font[1], `@font-face{font-family:'${l.font[0]}';src:url(/assets/fonts/${l.font[1]}.woff2) format('woff2');font-weight:${l.font[2] || 400};font-display:swap}`);
    for (const [k, x] of Object.entries(v)) if (x) el.style.setProperty('--' + k, x); else el.style.removeProperty('--' + k);
  };
  function style(id, text) { if (!text || document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.append(s); }

  // ---- sounds, made here (no files). K.sound(name, team number); a module's sound(c, was) says which one a change makes (K.hear, called for every new state).
  // Each device can turn them off (localStorage bgn.sfx = '0'); the overlay has the host's own setting (music.games).
  let AC = null, heardAt = null; const VOL = .3, wake = () => { try { AC = AC || new AudioContext(); return AC.state === 'running' ? Promise.resolve() : AC.resume(); } catch { return Promise.reject(); } };
  K.soundOn = () => { try { return localStorage.getItem('bgn.sfx') !== '0'; } catch { return true; } };
  K.soundSet = on => { try { localStorage.setItem('bgn.sfx', on ? '1' : '0'); } catch {} };
  for (const ev of ['pointerup', 'keydown']) addEventListener(ev, () => { if (!AC || AC.state !== 'running') wake().catch(() => {}); }, true); // phones only let a page make sound after a tap
  function tone(type, hz, at, len, vol, cut) {
    const o = AC.createOscillator(), g = AC.createGain(), t = AC.currentTime + .01 + at; o.type = type; o.frequency.value = hz; let out = o;
    if (cut) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = cut; o.connect(f); out = f; }
    out.connect(g).connect(AC.destination); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol * VOL, t + .008);
    if (cut) { g.gain.setValueAtTime(vol * VOL, t + len - .05); } g.gain.exponentialRampToValueAtTime(.0001, t + len); o.start(t); o.stop(t + len + .02);
  }
  const SOUNDS = {
    buzz: i => { const hz = [262, 392, 330, 494][i % 4] || 262; tone('sawtooth', hz, 0, .5, .5, 2400); tone('sawtooth', hz * 1.012, 0, .5, .5, 2400); }, // each team its own pitch
    yes: () => { tone('sine', 1175, 0, .25, .8); tone('sine', 1568, .1, .8, 1); tone('sine', 3136, .1, .4, .25); },
    chime: i => { for (let k = 0; k < Math.max(1, i); k++) { tone('sine', 523, k * .42, 1.1, .8); tone('sine', 1319, k * .42, .5, .22); } }, // a clock striking i
    knock: () => { for (const at of [0, .28]) { tone('triangle', 165, at, .16, 1); tone('sine', 98, at, .2, .9); } },
    morning: () => { [523, 659, 784, 1047].forEach((hz, k) => { tone('sine', hz, k * .16, .9, .8); tone('triangle', hz * 2, k * .16, .3, .15); }); },
    flip: () => { tone('triangle', 520, 0, .05, .7); tone('triangle', 260, .05, .09, .8); },
    skull: () => { tone('sine', 73, 0, 1.1, 1); tone('sawtooth', 110, 0, .7, .5, 700); tone('sawtooth', 116.5, 0, .7, .5, 700); tone('sawtooth', 78, .22, .9, .5, 600); },
    dice: () => { for (let k = 0; k < 9; k++) tone('triangle', 900 + (k * 397) % 700, k * .055, .035, .5); tone('triangle', 240, .56, .12, .9); },
    tally: i => { const n = i % 100, by = Math.floor(i / 100) / 1000; for (let k = 0; k < n; k++) tone('triangle', 392 * 2 ** (Math.min(k, 14) / 12), 1.5 + k * by, .14, .9); },
    slide: () => { for (let k = 0; k < 7; k++) tone('triangle', 300 + k * 55, k * .035, .06, .3); },
    grab: () => { tone('triangle', 220, 0, .1, .8); tone('triangle', 660, .1, .12, .7); tone('triangle', 990, .2, .25, .6); },
    no: () => { for (const at of [0, .17]) { tone('square', 131, at, .13, .6, 1100); tone('square', 139, at, .13, .6, 1100); } },
  };
  K.sound = (name, i) => { const t = Date.now(); if (SOUNDS[name]) wake().then(() => { if (Date.now() - t < 700) { SOUNDS[name](i || 0); K.sounded = (K.sounded || []).concat(name + (i || 0)).slice(-20); } }).catch(() => {}); }; // one that had to wait for a tap is too late
  K.hear = (S, on) => {
    const t = S && S.table, g = t && G[t.kind], was = heardAt; heardAt = t && t.play ? { id: t.t + '/' + t.match, d: t.play } : null;
    const same = !!heardAt && !!was && was.id === heardAt.id; if (!on || !same) hush(); else if (was.d.endsAt !== heardAt.d.endsAt) hush(true);
    if (on && g && g.say && heardAt) g.voice.forEach(clip); // fetched as soon as the game is open
    if (!on || !g || !g.sound || !same) return; const l = g.say && g.say(S, was.d) || [], ready = l.length > 0 && l.every(([n]) => CLIPS[n] && CLIPS[n].duration), s = g.sound(S, was.d, ready); if (s) K.sound(...s); if (ready) speak(l);
  };
  // ---- spoken lines (assets/voice/*.mp3). A module's voice: the files it uses; say(c, was) → [[file, ms from now]…]: what this change makes the narrator say.
  // Lines are booked on the sound clock, so a page in the background is on time too. One that hasn't begun is dropped when the game moves on (another endsAt).
  // sound() gets `true` as its third argument when they can be spoken, so it can do without them when they can't (not loaded).
  const CLIPS = {}; let booked = [];
  function clip(n) { if (CLIPS[n]) return; CLIPS[n] = 1; fetch('/assets/voice/' + n + '.mp3').then(r => { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(b => (AC = AC || new AudioContext()).decodeAudioData(b)).then(b => { CLIPS[n] = b; }).catch(() => { setTimeout(() => { delete CLIPS[n]; }, 5000); }); }
  function hush(later) { booked = booked.filter(b => { if (later && AC.currentTime >= b.at) return AC.currentTime < b.end; try { b.src.stop(); } catch {} b.log.cut = true; return false; }); }
  function speak(l) {
    const t = Date.now(), id = heardAt; wake().then(() => {
      if (Date.now() - t > 700 || heardAt.id !== id.id || heardAt.d.endsAt !== id.d.endsAt) return;
      for (const [n, ms] of l) { const src = AC.createBufferSource(), g = AC.createGain(), at = AC.currentTime + Math.max(0, ms) / 1000; src.buffer = CLIPS[n]; g.gain.value = .8; src.connect(g).connect(AC.destination); src.start(at); const log = { n, at: K.now() + Math.max(0, ms) }; booked.push({ src, at, end: at + CLIPS[n].duration, log }); K.said = (K.said || []).concat(log).slice(-30); }
    }).catch(() => {});
  }

  // ---- the quick tutorial: a few cards with a picture, then all the rules. Opens by itself the first time someone is in a game on this device
  // (localStorage bgn.tours {kind: 1}), and from "Quick tutorial" under the game any time.
  // x: {kind, name, look, steps: [[picture html, heading, text]…], rules: [html…]}. Everything in it is our own html: no names of people.
  const TOUR = { el: null, x: null, i: 0, note: '' }, tours = () => { try { return JSON.parse(localStorage.getItem('bgn.tours')) || {}; } catch { return {}; } };
  K.tourSeen = kind => !!tours()[kind];
  K.tourNote = (kind, text) => { if (TOUR.el && TOUR.x.kind === kind && TOUR.note !== text) { TOUR.note = text; tourDraw(); } }; // e.g. the game has started meanwhile
  K.tourClose = kind => { const { el, x, back } = TOUR; if (!el || kind && x.kind !== kind) return; el.remove(); removeEventListener('keydown', tourKey, true); TOUR.el = TOUR.x = null; if (back && back.isConnected) back.focus(); };
  const tourDone = () => { const k = TOUR.x.kind; try { localStorage.setItem('bgn.tours', JSON.stringify({ ...tours(), [k]: 1 })); } catch {} K.tourClose(); };
  const tourGo = i => { const n = TOUR.x.steps.length; if (i > n) return tourDone(); TOUR.i = Math.max(0, i); tourDraw(); TOUR.el.querySelector('.gtnext').focus({ preventScroll: true }); };
  function tourKey(e) { if (e.key === 'Escape') tourDone(); else if (e.key === 'ArrowRight' && TOUR.i < TOUR.x.steps.length) tourGo(TOUR.i + 1); else if (e.key === 'ArrowLeft') tourGo(TOUR.i - 1); else if (e.key === 'Tab') { const l = [...TOUR.el.querySelectorAll('button')].filter(b => b.offsetParent), i = l.indexOf(document.activeElement); l[(i + (e.shiftKey ? -1 : 1) + l.length) % l.length].focus(); } else return; e.preventDefault(); e.stopPropagation(); }
  function tourDraw() {
    const { x, i, el } = TOUR, n = x.steps.length, s = x.steps[i];
    el.innerHTML = `<div class=gtbox role=dialog aria-modal=true aria-label="How to play ${esc(x.name)}"><div class=gttop><b>${esc(x.name)}</b><button type=button class=gtskip data-t=skip>${i < n ? 'Skip' : 'Close'}</button></div>${TOUR.note ? `<p class=gtnote>${esc(TOUR.note)}</p>` : ''}
      <div class=gtmain>${s ? `<div class=gtpic>${s[0]}</div><h2>${s[1]}</h2><p>${s[2]}</p>` : `<h2>All the rules</h2><ul>${x.rules.map(r => `<li>${r}</li>`).join('')}</ul>`}</div>
      <div class=gtfoot><button type=button class=gtback data-t=back${i ? '' : ' style="visibility:hidden"'}>Back</button><span class=gtdots aria-label="Page ${i + 1} of ${n + 1}">${Array.from({ length: n + 1 }, (_, k) => `<i${k === i ? ' class=on' : ''}></i>`).join('')}</span><button type=button class=gtnext data-t=next>${i < n ? 'Next' : 'Got it'}</button></div></div>`;
  }
  K.tour = function (x) {
    K.tourClose(); style('gk-tour', TCSS); const el = document.createElement('div'); el.className = `gktour gk-${x.kind}`; K.dress(el, x.look); Object.assign(TOUR, { el, x, i: 0, note: '', back: document.activeElement });
    el.onclick = e => { const b = e.target.closest('[data-t]'); if (b) ({ skip: tourDone, back: () => tourGo(TOUR.i - 1), next: () => tourGo(TOUR.i + 1) })[b.dataset.t](); };
    let sx = null, sy = 0; el.addEventListener('touchstart', e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', e => { if (sx === null || !TOUR.el) return; const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null; if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx > 0) tourGo(TOUR.i - 1); else if (TOUR.i < TOUR.x.steps.length) tourGo(TOUR.i + 1); } }, { passive: true });
    addEventListener('keydown', tourKey, true); document.body.append(el); tourGo(0);
  };
  // the pictures: talk('…', ['…', 1]) speech bubbles (1: the answer), cards({t, s, c: colour, x: crossed out, on: picked}…), keys('Yes', ['No', colour]) buttons, pts(['Exact hit', 4]…) points
  K.demo = {
    talk: (...l) => `<div class=gttalk>${l.map(m => Array.isArray(m) ? `<p class=me>${m[0]}</p>` : `<p>${m}</p>`).join('')}</div>`,
    cards: (...l) => `<div class=gtcards>${l.map(o => `<div class="${o.x ? 'x' : ''}${o.on ? ' on' : ''}"${o.c ? ` style="background:${o.c};color:${o.i || '#fff'}"` : ''}>${o.p || ''}<b>${o.t || ''}</b>${o.s ? `<small>${o.s}</small>` : ''}</div>`).join('')}</div>`,
    keys: (...l) => `<div class=gtkeys>${l.map(k => Array.isArray(k) ? `<span style="background:${k[1]};color:#fff">${k[0]}</span>` : `<span>${k}</span>`).join('')}</div>`,
    pts: (...l) => `<div class=gtpts>${l.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`,
  };
  const TCSS = `.gktour{--gtc:color-mix(in srgb,var(--ink) 15%,var(--bg2));position:fixed;inset:0;z-index:97;display:flex;align-items:center;justify-content:center;background:rgba(8,9,12,.72);padding:16px}.gtbox{box-sizing:border-box;width:min(480px,100%);height:min(600px,100%);display:flex;flex-direction:column;background:var(--gnd);color:var(--ink);border-radius:10px;overflow:hidden}
.gttop{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 12px 10px 20px;border-bottom:2px solid var(--line)}.gttop b{font:var(--dispw,700) 20px/1.1 var(--disp,inherit)}.gtskip,.gtback{border:0;background:none;color:var(--ink);font:700 15px/1 inherit;font-family:inherit;padding:12px;min-height:44px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.gtnote{margin:0;background:var(--ink);color:var(--gnd);font-weight:700;padding:8px 20px;font-size:15px}.gtmain{flex:1;min-height:0;overflow-y:auto;padding:18px 20px;display:flex;flex-direction:column}.gtmain h2{margin:18px 0 6px;font:var(--dispw,700) 27px/1.12 var(--disp,inherit);text-wrap:balance}.gtmain p{margin:0;font-size:17px;line-height:1.42}.gtmain ul{margin:4px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:9px;font-size:15.500px;line-height:1.4}.gtmain>h2:first-child{margin-top:0}
.gtpic{flex:none;min-height:212px;background:var(--bg2);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:14px;box-sizing:border-box;border-radius:6px}.gtpic svg.big{display:block;width:100%;max-width:330px;height:auto}
.gtfoot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 14px calc(12px + env(safe-area-inset-bottom)) 8px;border-top:2px solid var(--line)}.gtnext{border:0;background:var(--amber);color:var(--on);font:var(--dispw,700) 19px/1 var(--disp,inherit);padding:0 24px;min-height:48px;min-width:104px;border-radius:7px;cursor:pointer}.gtdots{display:flex;gap:7px}.gtdots i{width:8px;height:8px;border-radius:50%;background:var(--ink);opacity:.28}.gtdots i.on{opacity:1}
.gttalk{display:flex;flex-direction:column;gap:8px;width:100%;max-width:330px}body:has(.gktour) #toast{display:none}.gtmain .gttalk p{align-self:flex-start;max-width:82%;background:var(--gtc);color:var(--ink);padding:8px 13px;border-radius:14px 14px 14px 3px;font-size:16px;line-height:1.25;font-weight:600}.gtmain .gttalk p.me{align-self:flex-end;background:var(--amber);color:var(--on);border-radius:14px 14px 3px 14px}
.gtcards{display:flex;flex-wrap:wrap;gap:9px;justify-content:center}.gtcards>div{position:relative;box-sizing:border-box;min-width:84px;min-height:74px;max-width:150px;padding:9px 11px;background:var(--gtc);color:var(--ink);border-radius:6px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;text-align:center}.gtcards b{font:var(--dispw,700) 18px/1.1 var(--disp,inherit)}.gtcards small{font-size:13px;line-height:1.2;font-weight:600}.gtcards svg{width:50px;height:50px;display:block}.gtcards img{height:92px;display:block}
.gtcards .x{opacity:.62}.gtcards .x b{text-decoration:line-through;text-decoration-thickness:3px}.gtcards .on{box-shadow:0 0 0 4px var(--amber)}.gtkeys{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.gtcards .bd{fill:currentColor}.gtkeys>span:not(.archip){background:var(--gtc);color:var(--ink);padding:9px 14px;border-radius:6px;font-weight:700;font-size:15px}.gtpts{width:100%;max-width:330px}.gtpts div{display:flex;justify-content:space-between;align-items:center;gap:12px;border-bottom:2px solid var(--line);padding:6px 2px;font-size:16px;font-weight:600}.gtpts b{font:var(--dispw,700) 22px/1 var(--disp,inherit)}
@media(max-width:820px){.gktour{padding:0}.gtbox{width:100%;height:100%;border-radius:0;padding-top:env(safe-area-inset-top)}}@media(max-height:560px){.gtpic{min-height:0}}`;

  // ---- K.play(def): registers a game (see docs/GAMES.md for def). It gets a setup screen, teams, settings, host buttons, scores, the
  // result and the overlay's title and winner screens from here, and draws only its own middle part.
  K.play = function (def) {
    const TE = def.teams || {}, T = { el: null, ctx: null, tall: false }; // tall: the overlay's board is about as high as it is wide (c.portrait)
    const SIT = 'data-sure="Tap again to sit out. You can come back in"';
    const inPlay = d => !!d && d.phase !== 'setup' && d.phase !== 'over';
    // what every drawing function gets. c.d: the game's public data (module.data + phase, opts, endsAt, out, teams…); c.my: this person's private part
    // (on the overlay: what viewers may know, from module.stream); c.id: this person ('' on the overlay)
    function ctx(S, x = {}) {
      const t = S.table, d = t.play || {}, seat = id => S.seats.find(s => s.bgaId === id), out = d.out || [];
      return { S, t, d, my: S.my || null, id: x.me ? x.me.id : '', host: !!x.host, room: !!x.me, portrait: !x.me && !!T.tall, esc, btn: K.btn, clock: K.clock, seats: S.seats,
        name: id => { const p = S.people.find(q => q.id === id), s = seat(id); return p ? p.name : s ? s.bgaName : '?'; }, n(id) { return esc(this.name(id)); }, names(ids) { const l = ids.map(i => this.n(i)); return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1); },
        playing: id => !!seat(id) && !out.includes(id), get inGame() { return !!this.id && this.playing(this.id); }, ids: S.seats.map(s => s.bgaId).filter(i => !out.includes(i)), active: S.active, get myTurn() { return S.active.includes(this.id); },
        team: id => { const s = seat(id); return s && s.team || null; }, teamName: k => (TE[k] || {}).name || k, teamColor: k => (TE[k] || {}).color || '#d8c7a3', send };
    }
    async function send(move, args, btn) {
      if (!T.ctx) return null; if (btn) { btn._busy = true; btn.disabled = true; }
      const r = await T.ctx.act('play', { ...args, move, match: T.ctx.S.table.match }); if (btn) { btn._busy = false; btn.disabled = false; } return r;
    }
    const person = (c, id, x = '') => `<span class="${id === c.id ? 'me' : ''}${c.playing(id) ? '' : ' out'}" data-k="p${esc(id)}">${c.n(id)}${x}</span>`;
    const people = (c, ids, kick) => `<div class=gkppl>${ids.map(id => person(c, id, kick && c.host && id !== c.id ? `<button type=button data-m=drop data-a="${esc(JSON.stringify({ id }))}" aria-label="Take ${c.n(id)} out">×</button>` : '')).join('')}</div>`;
    // points, best first: totals {id: n} (people or teams); gained {id: n} shows a +n; places {id: rank} = the order at the end (where the fewest or the last one left wins)
    K.scores = (c, totals, gained, places) => `<div class="gkscore${!c.room && Object.keys(totals || {}).length > 6 ? ' two' : ''}">${Object.entries(totals || {}).sort((a, b) => (places ? places[a[0]] - places[b[0]] : 0) || b[1] - a[1]).map(([id, n]) => { const tm = c.d.teams && c.d.teams.includes(id);
      return `<div class="${id === c.id ? 'me' : ''}${tm || c.playing(id) ? '' : ' out'}" data-k="s${esc(id)}"${tm ? ` style="border-color:${c.teamColor(id)}"` : ''}><b>${tm ? esc(c.teamName(id)) : c.n(id)}</b>${gained && gained[id] ? `<i class=d>+${gained[id]}</i>` : ''}<i>${n}</i></div>`; }).join('')}</div>`;
    function setup(c) {
      const d = c.d, T2 = d.teams, mine = c.team(c.id);
      const opts = [...(d.options || [])].sort((a, b) => !!a.stream - !!b.stream).map(o => `<div class="gkopt${o.stream ? ' gkair' : ''}" data-k="o-${o.key}"><b>${esc(o.label)}</b>${o.help ? `<small>${esc(o.help)}</small>` : ''}<div class=gkseg>${o.values.map(([v, l]) => `<button type=button data-m=opts data-a="${esc(JSON.stringify({ [o.key]: v }))}" class="${d.opts[o.key] === v ? 'on' : ''}"${c.host ? '' : ' disabled'}>${esc(l)}</button>`).join('')}</div></div>`).join('');
      const ppl = T2 ? `<div class=gkteams>${T2.map(k => `<div class=gkteam style="--tc:${c.teamColor(k)}" data-k="t-${k}"><b>${esc(c.teamName(k))}</b>${people(c, c.ids.filter(i => c.team(i) === k), true)}${c.inGame && mine !== k ? K.btn('Join this team', 'team', { team: k }, 'sm') : ''}</div>`).join('')}</div>${c.host ? `<div>${K.btn('Shuffle teams', 'shuffle', null, 'sm ghost')}</div>` : ''}`
        : people(c, c.ids, true);
      return `<div class=gkrow><h3>Who's playing? <span class=gkh>${c.ids.length} in · ${d.min}${d.max > d.min ? '–' + d.max : ''} players</span></h3></div>${ppl}
        ${c.inGame ? '' : K.btn('Join this game', 'join', null, 'pri big')}${opts}
        ${c.host ? K.btn('Start the game', 'start', null, 'pri big', d.short ? 'disabled' : '') : ''}<p class=gkh>${d.short ? esc(d.short) + '.' : c.host ? '' : 'Waiting for a host to start the game.'}</p>`;
    }
    function verdict(c, half) {
      const r = c.d.result; if (!r) return '<div class=gkwin>Game over</div><p class="gkh gkc">Ended before anything was scored.</p>';
      const w = r.filter(x => x.rank === 1);
      return `<div class=gkwin${c.room ? '' : ` style="--ws:${big(winner(c, w).replace(/&\w+;/g, '.'), half && T.tall ? 4.6 : 7.5, half)}em"`}>${winner(c, w)}</div>`;
    }
    // lettering that fits: two or three lines for a long text, and as large as its longest line allows (look.cw: how wide a letter is, in em)
    const big = (s, max, half) => { const n = s.length, w = Math.max(...s.split(' ').map(x => x.length)), line = n > 15 ? Math.max(w, Math.ceil(n / (n > 40 ? 3 : 2)) + 2) : n; return Math.min(max, (T.tall ? 40 : half ? 33 : 58) / (line * ((def.look || {}).cw || .62))).toFixed(2); };
    const winner = (c, w) => `${c.d.winner ? esc(def.winText ? def.winText(c.d.winner) : c.teamName(c.d.winner) + ' win') : w.length > 2 && w.length === c.d.result.length ? 'It\'s a draw' : w.length ? c.names(w.map(x => x.id)) + (w.length > 1 ? ' win' : ' wins') : 'Nobody wins'}`;
    const final = (c, r) => K.scores(c, Object.fromEntries(r.map(x => [x.id, x.score])), null, Object.fromEntries(r.map(x => [x.id, x.rank])));
    function over(c) {
      const r = c.d.result, pts = r && !c.d.teams && r.some(x => x.score !== '');
      return verdict(c) + (def.over ? def.over(c) : '') + (pts ? final(c, r) : '') + (c.host ? K.btn('Play again', 'again', null, 'pri big') : '<p class=gkh>A host can start another game.</p>');
    }
    const tour = c => K.tour({ kind: def.kind, name: def.name, look: def.look, steps: typeof def.tour === 'function' ? def.tour(c) : def.tour, rules: def.rules || [] });
    const rules = `${def.tour ? '<button type=button class="btn sm gktourb" data-gt=1>Quick tutorial</button>' : ''}${def.sound ? '<button type=button class="btn sm gktourb" data-gs=1></button>' : ''}<details class=gkrules><summary>How to play</summary><ul>${(def.rules || []).map(x => `<li>${x}</li>`).join('')}</ul></details>`;
    function draw() {
      const x = T.ctx; if (!T.el || !x) return; const c = T.c = ctx(x.S, x), d = c.d;
      let h = d.phase === 'setup' ? setup(c) : d.phase === 'over' ? over(c) : inPlay(d) ? def.main(c) : '<p class=muted>Loading…</p>';
      if (inPlay(d)) {
        if (!c.inGame) h += `<div class=gkrow>${K.btn('Join this game', 'join', null, 'pri')}<span class=gkh>${(d.out || []).includes(c.id) ? 'You\'re sitting out. Come back in whenever you like.' : 'You\'re watching.'}</span></div>`;
        h += c.host ? `<div class=gkhost><span class=gkh>Host</span>${def.hostTools ? def.hostTools(c) : ''}${K.btn('End game', 'end', null, 'sm ghost', 'data-sure="Tap again to end it for everyone"')}${c.inGame ? K.btn('Sit out', 'out', null, 'sm ghost', SIT) : ''}</div>`
          : c.inGame ? `<div class=gkhost>${K.btn('Sit out', 'out', null, 'sm ghost', SIT)}</div>` : '';
      } else if (d.phase === 'setup' && c.inGame) h += `<div class=gkhost>${K.btn('Not playing this one', 'out', null, 'sm ghost')}</div>`;
      K.patch(T.body, h);
      // somebody sits out or comes back in the middle of a game: said on everybody's page
      const run = inPlay(d) ? x.S.table.t + '/' + x.S.table.match : '', now = new Set(c.ids), back = run && T.run === run && c.inGame && !T.who.has(c.id);
      if (run && T.run === run && typeof toast === 'function') { const o = [...T.who].filter(i => !now.has(i) && i !== c.id && (d.out || []).includes(i)), n = c.ids.filter(i => !T.who.has(i) && i !== c.id), say = (l, w) => l.map(c.name, c).join(' and ') + (l.length > 1 ? ' are ' : ' is ') + w;
        if (o.length) toast(say(o, 'sitting out')); else if (n.length) toast(say(n, 'in the game')); }
      T.run = run; T.who = now;
      const step = T.phase !== d.phase, mine = c.myTurn && !T.mine; T.mine = c.myTurn;
      if (step || back || mine) { // a new step, your turn, or coming back in, starts at its top: a phone scrolled down for the last button would miss it
        const box = T.phase && T.body.closest('.pane'), up = box ? T.body.getBoundingClientRect().top - box.getBoundingClientRect().top - 12 : 0;
        if ((up < 0 || up > 0 && inPlay(d) && innerWidth <= 820) && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).nodeName)) box.scrollTop += up;
        // and takes no taps at first: the second half of a double tap mustn't land on whatever has just come under the finger
        if (T.phase && (step || mine)) { T.body.style.pointerEvents = 'none'; clearTimeout(T.wait); T.wait = setTimeout(() => { T.body.style.pointerEvents = ''; }, 400); }
        T.phase = d.phase;
      }
      if (inPlay(d) && def.after) def.after(T.body, c);
      if (def.tour && c.inGame && !T.tour && !K.tourSeen(def.kind)) { T.tour = true; tour(c); }
      if (T.was !== undefined && !T.was && inPlay(d)) K.tourNote(def.kind, 'The game has started.'); T.was = inPlay(d);
    }
    function panel(x) {
      style('gk-play', PCSS); style('css-' + def.kind, def.css); T.ctx = x;
      if (!T.el) {
        T.el = document.createElement('div'); T.el.className = `card gkp gk-${def.kind}`; T.el.innerHTML = `<div class=gkp></div>${rules}`; K.dress(T.el, def.look); T.body = T.el.firstChild; const sb = T.el.querySelector('[data-gs]'), sl = () => { if (sb) sb.textContent = K.soundOn() ? 'Sounds are on' : 'Sounds are off'; }; sl();
        T.el.onclick = e => {
          if (e.target.closest('[data-gt]')) return tour(T.c); if (sb && sb.contains(e.target)) { K.soundSet(!K.soundOn()); sl(); if (K.soundOn()) K.sound('yes'); return; } const b = e.target.closest('[data-m]'); if (!b || b.disabled || b.nodeName === 'FORM' || !T.el.contains(b)) return;
          if (b.dataset.sure && !b._armed) { const old = b.textContent, n = b._armed = Date.now(); b.dataset.armed = 1; b.textContent = b.dataset.sure; setTimeout(() => { if (b._armed !== n) return; b._armed = 0; delete b.dataset.armed; b.textContent = old; }, 7000); return; }
          b._armed = 0; if (b.dataset.armed) { delete b.dataset.armed; T.body._html = ''; draw(); }
          let a = {}; try { a = JSON.parse(b.dataset.a || '{}'); } catch {} send(b.dataset.m, a, b);
        };
        T.el.onsubmit = async e => { const f = e.target.closest('form[data-m]'); if (!f) return; e.preventDefault(); let a = {}; try { a = JSON.parse(f.dataset.a || '{}'); } catch {}
          for (const [k, v] of new FormData(f)) a[k] = v; if (await send(f.dataset.m, a, f.querySelector('button:not([type=button])')) && f.isConnected) f.reset(); };
      }
      draw(); return T.el;
    }
    // ---- the overlay's board: u (font size, so em) follows the hole; the module draws while a game is on
    function board(el, S, t, hole) {
      style('gk-play', PCSS); style('css-' + def.kind, def.css); T.tall = hole.w < hole.h * 1.35; el.classList.toggle('tall', T.tall); const c = T.c = ctx(S), d = c.d;
      if (hole.geo) return table(el, S, null, hole.geo);
      el.style.fontSize = Math.max(9, Math.min(hole.w / (T.tall ? 44 : 62), hole.h / 34)) + 'px';
      const pts = d.result && !d.teams && d.result.some(x => x.score !== '') ? final(c, d.result) : '';
      const h = d.phase === 'setup' ? `<div class="gkb gkpost" data-k=setup><h1 style="--ts:${big(def.name, 9)}em">${esc(def.name)}</h1>${def.pitch ? `<p class=pitch>${def.pitch}</p>` : ''}${d.teams ? `<div class=gkteams>${d.teams.map(k => `<div class=gkteam style="--tc:${c.teamColor(k)}"><b>${esc(c.teamName(k))}</b><span>${c.names(c.ids.filter(i => c.team(i) === k)) || 'Nobody yet'}</span></div>`).join('')}</div>`
        : c.ids.length ? `<p class=who><b>${c.names(c.ids)}</b> ${c.ids.length > 1 ? 'are' : 'is'} playing</p>` : ''}</div>`
        : d.phase === 'over' ? `<div class="gkb${pts ? ' gkover' : ''}" data-k=over>${verdict(c, pts)}${def.overBoard ? def.overBoard(c) : def.over ? def.over(c) : ''}${pts}</div>`
          : inPlay(d) ? `<div class=gkb data-k=play>${def.board(c)}</div>` : '';
      K.patch(el, h); if (inPlay(d) && def.after) def.after(el, c);
    }
    // ---- a game round a table (def.table): who sits where, and everything that lies on it. x: null on the overlay
    const seated = S => def.table && S.table && inPlay(S.table.play) ? def.seats(ctx(S)) : null;
    function table(el, S, x, geo) {
      style('gk-play', PCSS); style('css-' + def.kind, def.css); const c = ctx(S, x || {}); c.portrait = geo.tall; if (!x) T.c = c; else T.tb = [el, x, geo];
      el.style.fontSize = geo.u + 'px'; el.classList.toggle('tall', geo.tall); K.patch(el, `<div class="gkt gk-${def.kind}" data-k=table>${def.table(c, geo)}</div>`);
      if (x && !el._gk) { el._gk = 1; el.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b || b.disabled) return; let a = {}; try { a = JSON.parse(b.dataset.a || '{}'); } catch {} T.ctx && send(b.dataset.m, a, b); }); }
    }
    G[def.kind] = {
      seated, table, native: true, name: def.name, site: 'here', picking: 'Getting ready', inApp: true, go: 'Show me', wide: S => !seated(S), noSeats: '', label: def.name,
      teams: Object.entries(TE).map(([k, v]) => [k, v.name]), winText: w => def.winText ? def.winText(w) : (TE[w] || {}).name || w, winColor: w => (TE[w] || {}).color || 'var(--amber)', teamColor: k => (TE[k] || {}).color || '#d8c7a3',
      chip(S, t, m, act) { const c = ctx(S, { me: m }), d = c.d; if (!inPlay(d)) return null; const mine = c.myTurn; return [(mine ? def.turn && def.turn(c) || 'YOUR TURN' : def.status && def.status(c) || def.name), mine ? 'me' : '']; },
      banner: t => { const c = T.c; return c && c.t.t === t.t && inPlay(c.d) && def.turn && def.turn(c) || 'Your turn'; }, line: () => '',
      tile(S, t, seat) { const c = ctx(S), id = seat && seat.bgaId; if (!id) return { tags: [] }; if (!inPlay(c.d)) return { tags: [], team: c.team(id) }; if (!c.playing(id)) return { tags: ['Sitting out'] }; return { tags: [], team: c.team(id), ...(def.tile ? def.tile(c, id) : {}) }; },
      order: def.order ? (S, t) => p => def.order(ctx(S), p.id) : null,
      hears: def.hears ? (S, me, other) => !S.table || !inPlay(S.table.play) || def.hears(ctx(S, { me: { id: me } }), other) !== false : null,
      silent: def.silent ? (S, me, other) => !!S.table && inPlay(S.table.play) && !!def.silent(ctx(S, { me: { id: me } }), other) : null,
      onAir: def.onAir ? (S, id) => !inPlay(S.table.play) || def.onAir(ctx(S), id) !== false : null,
      sound: def.sound ? (S, was, spoken) => def.sound(ctx(S), was, spoken) : null, voice: def.voice || [], say: def.say ? (S, was) => def.say(ctx(S), was) : null,
      look: def.look, panel, board, redraw: S => { if (T.ctx) { T.ctx.S = S; draw(); if (T.tb && seated(S)) table(T.tb[0], S, T.tb[1], T.tb[2]); } }, live(S, o, boardEl) { const el = boardEl || T.el; if (el && def.live && inPlay(S.table && S.table.play)) def.live(el, o, T.c); },
      stop() { K.tourClose(def.kind); T.tour = false; T.was = undefined; if (def.stop) def.stop(); if (T.el) T.el.remove(); T.el = T.ctx = T.tb = null; },
    };
  };
})();
