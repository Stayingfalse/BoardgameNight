// Hues & Clues on the page (rules: play/huesclues.js, kit: assets/game-ui.js, guide: docs/GAMES.md). One board for the room and the overlay: the 480
// colours are a single background picture made once; the tokens and frames are a small SVG on top, ten units to a square.
(function () {
  const K = GAME_KIT, esc = K.esc, ROWS = 16, COLS = 30, ref = c => 'ABCDEFGHIJKLMNOP'[Math.floor(c / COLS)] + (c % COLS + 1);
  const row = c => Math.floor(c / COLS), col = c => c % COLS, X = c => col(c) * 10 + 5, Y = c => row(c) * 10 + 5;
  // the same colours as the Discord bot's board: hue across, dark towards the bottom
  const hsl = c => [col(c) / COLS * 360, 90 - Math.abs(row(c) - (ROWS - 1) / 2) * 2, 80 - row(c) * (62 / (ROWS - 1))];
  function color(c) { let [h, s, l] = hsl(c); s /= 100; l /= 100; const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12; return Math.round((l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255).toString(16).padStart(2, '0'); }; return '#' + f(0) + f(8) + f(4); }
  const ink = c => { const x = parseInt(color(c).slice(1), 16); return .299 * (x >> 16) + .587 * (x >> 8 & 255) + .114 * (x & 255) > 140 ? '#12141a' : '#fff'; };
  const PIC = 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 300 160"><path fill="#fff" d="M0 0h300v160H0z"/>${Array.from({ length: ROWS * COLS }, (_, c) => `<path fill="${color(c)}" d="M${col(c) * 10 + .3} ${row(c) * 10 + .3}h9.4v9.4h-9.4z"/>`).join('')}</svg>`) + '")';
  // for screen readers only
  const say = c => { const [h, , l] = hsl(c); return `${ref(c)}, ${l > 68 ? 'pale ' : l < 34 ? 'dark ' : ''}${['red', 'orange', 'yellow', 'lime', 'green', 'green', 'turquoise', 'sky blue', 'blue', 'violet', 'magenta', 'pink'][Math.round(h / 30) % 12]}`; };

  // ---- people: a colour and initials each, the same on the board and in the list
  const COL = ['#ffd34d', '#5bd1c5', '#ff8fab', '#a6e36b', '#8fb6ff', '#ffa45c', '#d79bff', '#ffffff', '#7ce0ff', '#ff7d6b', '#b8c4d6', '#e8c9a0'];
  const seat = (c, id) => Math.max(0, c.seats.findIndex(s => s.bgaId === id)), tint = (c, id) => COL[seat(c, id) % COL.length];
  function initials(c, id) {
    const first = i => [...(c.name(i).trim() || '?')][0].toUpperCase(), a = first(id), same = c.seats.map(s => s.bgaId).filter(i => first(i) === a); if (same.length < 2) return a;
    const two = i => { const w = c.name(i).trim().split(/\s+/); return a + ([...(w[1] || [...w[0]].slice(1).join(''))][0] || '').toLowerCase(); }, b = two(id); return b !== a && same.filter(i => two(i) === b).length < 2 ? b : a + (same.indexOf(id) + 1);
  }
  const badge = (c, id) => `<i class=huini style="background:${tint(c, id)}">${esc(initials(c, id))}</i>`;

  // ---- the board. o: {tokens: [{id, k: 0|1, cell, delay?, faint?, me?}], target, frames: [seconds, seconds]|true, dim, marks: [cells], picked, aim, on (this person may tap it), extra: html over the board}
  const spot = n => n < 2 ? [[0, 0, 1]] : n < 5 ? [[-2.3, -2.3], [2.3, 2.3], [2.3, -2.3], [-2.3, 2.3]].slice(0, n).map(p => [...p, .66]) : Array.from({ length: n }, (_, i) => [3.2 * Math.cos(i * 2 * Math.PI / n), 3.2 * Math.sin(i * 2 * Math.PI / n), .5]);
  const wait = (name, s, t = .5, ease = 'ease-out') => s == null ? '' : `animation:${name} ${t}s ${s.toFixed(2)}s both ${ease}`;
  const frame = (t, d) => { const x0 = Math.max(0, col(t) - d), x1 = Math.min(COLS, col(t) + d + 1), y0 = Math.max(0, row(t) - d), y1 = Math.min(ROWS, row(t) + d + 1); return [x0 * 10, y0 * 10, (x1 - x0) * 10, (y1 - y0) * 10]; };
  function tokens(c, list) {
    const by = {}; for (const t of list) (by[t.cell] = by[t.cell] || []).push(t);
    return list.map(t => { const l = by[t.cell], [dx, dy, s] = spot(l.length)[l.indexOf(t)], name = initials(c, t.id);
      return `<g transform="translate(${(X(t.cell) + dx).toFixed(1)} ${(Y(t.cell) + dy).toFixed(1)}) scale(${s})" data-k="t${t.k}-${esc(t.id)}"><g class="hutk${t.faint ? ' faint' : ''}" style="${wait('huland', t.delay, .55, 'cubic-bezier(.3,1.5,.6,1)')}">${t.k ? `<rect x=-4.6 y=-4.6 width=9.200 height=9.200 rx=1.8 fill="${tint(c, t.id)}"/>` : `<circle r=4.9 fill="${tint(c, t.id)}"/>`}<text y=.3 style="font-size:${name.length > 1 ? 5.2 : 7}px">${esc(name)}</text></g></g>`; }).join('');
  }
  const LABELS = Array.from({ length: COLS }, (_, i) => `<text class="${i % 5 === 4 || !i ? '' : 'odd'}" x=${i * 10 + 5} y=-4>${i + 1}</text>`).join('') + Array.from({ length: ROWS }, (_, i) => `<text x=-5 y=${i * 10 + 5.5}>${'ABCDEFGHIJKLMNOP'[i]}</text>`).join('');
  function grid(c, o = {}) {
    const f = o.frames, t = o.target, at = i => f === true ? null : f[i]; let s = '';
    if (t != null && f) { const [x, y, w, h] = frame(t, 2); s += `<path class=hudim style="${wait('hufade', at(0), .7)}" fill-rule=evenodd d="M0 0H300V160H0ZM${x} ${y}h${w}v${h}h${-w}Z"/>`; }
    (o.marks || []).forEach((m, i) => { const p = o.picked === i; s += `<g data-k="m${i}" class="humk${p ? ' on' : o.picked != null ? ' off' : ''}"><rect x=${col(m) * 10 - 1} y=${row(m) * 10 - 1} width=12 height=12 rx=2 /><g transform="translate(${X(m)} ${row(m) ? row(m) * 10 - 6 : 17})"><circle r=5 /><text y=.4>${i + 1}</text></g></g>`; });
    if (t != null && !f) s += `<rect class=hutg data-k=tg x=${col(t) * 10 - 1} y=${row(t) * 10 - 1} width=12 height=12 rx=2 />`;
    s += `<g data-k=tks>${tokens(c, o.tokens || [])}</g>`;
    if (t != null && f) [2, 1, 0].forEach(d => { const [x, y, w, h] = frame(t, d); s += `<g data-k="f${d}" class="hufr f${d}" style="${wait('huframe', at(d + 1), .6, 'cubic-bezier(.3,1.4,.6,1)')};transform-origin:${X(t)}px ${Y(t)}px"><rect class=u x=${x} y=${y} width=${w} height=${h} rx=2 /><rect x=${x} y=${y} width=${w} height=${h} rx=2 /></g>`; });
    if (o.aim != null) s += `<g data-k=aim class=huaim transform="translate(${X(o.aim)} ${Y(o.aim)})"><path d="M-9-4V-9H-4M4-9H9V-4M9 4V9H4M-4 9H-9V4"/><path class=in d="M-9-4V-9H-4M4-9H9V-4M9 4V9H4M-4 9H-9V4"/></g>`;
    const label = o.on ? `role=application tabindex=0 data-hu aria-describedby=husay aria-label="Colour board: rows A to P, columns 1 to 30. The arrow keys move your token, Enter locks it in."` : 'role=img aria-label="Colour board"';
    return `<div class=hufit data-k=board><div class="hubd${o.on ? ' on' : ''}" ${label}><svg viewBox="0 0 300 160"><g class=hulb>${LABELS}</g>${s}</svg>${o.extra || ''}</div></div>`;
  }

  // ---- placing a token on this page: tap or drag on the board (under a finger, a magnifier shows the exact square), nudge with the arrows, lock in
  const L = { key: '', cell: null, t: null, sent: 0, drag: false, c: null, glass: null };
  const canAim = c => c.room && c.d.phase === 'guessing' && !!c.my && !c.my.giver && !c.my.locked;
  const owner = (c, cell) => c.d.n === 2 ? Object.keys(c.d.first).find(id => c.d.first[id] === cell) : undefined;
  function sendAim() { clearTimeout(L.t); const go = () => { L.t = null; L.sent = Date.now(); if (L.c && canAim(L.c) && L.cell != null) L.c.send('aim', { cell: L.cell }); }, w = 200 - (Date.now() - L.sent); if (w <= 0) go(); else L.t = setTimeout(go, w); }
  function setCell(cell) { if (cell === L.cell) return; L.cell = cell; GAME_UI.huesclues.redraw(L.c.S); sendAim(); }
  function nudge(dx, dy) { const c = L.cell; setCell(c == null ? (L.c.my.cells[0] ?? 224) : Math.max(0, Math.min(ROWS - 1, row(c) + dy)) * COLS + Math.max(0, Math.min(COLS - 1, col(c) + dx))); }
  function hideGlass() { if (L.glass) L.glass.hidden = true; }
  // the magnifier: 7 × 5 squares, above the finger (beside it when there's no room). In the page's body, so the panel can't cut it off.
  function showGlass(e, bd) {
    const q = 34, w = q * 7, h = q * 5; if (!L.glass) { L.glass = document.createElement('div'); L.glass.className = 'hulp'; L.glass.setAttribute('aria-hidden', 'true'); document.body.append(L.glass); }
    const g = L.glass, c = L.c, who = owner(c, L.cell), b = bd.getBoundingClientRect(), side = e.clientY - h - 70 < 4;
    g.hidden = false; g.style.width = w + 'px'; g.style.left = Math.max(6, Math.min(innerWidth - w - 6, side ? (e.clientX > innerWidth / 2 ? e.clientX - w - 50 : e.clientX + 50) : e.clientX - w / 2)) + 'px'; g.style.top = (side ? Math.max(4, e.clientY - h / 2) : Math.min(e.clientY - h - 70, b.bottom)) + 'px';
    g.innerHTML = `<div style="height:${h}px;background-size:${q * COLS}px ${q * ROWS}px;background-position:${w / 2 - (col(L.cell) + .5) * q}px ${h / 2 - (row(L.cell) + .5) * q}px"><svg viewBox="${X(L.cell) - 35} ${Y(L.cell) - 25} 70 50">${tokens(c, firsts(c))}<rect class=u x=${X(L.cell) - 5} y=${Y(L.cell) - 5} width=10 height=10 rx=1 /><rect x=${X(L.cell) - 5} y=${Y(L.cell) - 5} width=10 height=10 rx=1 /></svg></div><b>${ref(L.cell)}${who ? ' · taken' : ''}</b>`;
  }
  function wire(el, c) {
    L.c = c; const s = el.querySelector('[data-hu]'); if (!canAim(c)) { hideGlass(); L.drag = false; } if (!s || s._w) return; s._w = true;
    const on = () => s.hasAttribute('data-hu') && canAim(L.c), at = e => { const b = s.getBoundingClientRect(), f = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n))); return f((e.clientY - b.top) / b.height, ROWS) * COLS + f((e.clientX - b.left) / b.width, COLS); };
    const go = e => { setCell(at(e)); if (e.pointerType !== 'mouse' || s.clientWidth < 540) showGlass(e, s); };
    s.addEventListener('pointerdown', e => { if (!on() || e.button) return; e.preventDefault(); s.focus({ preventScroll: true }); L.drag = true; try { s.setPointerCapture(e.pointerId); } catch {} go(e); });
    s.addEventListener('pointermove', e => { if (L.drag && on()) go(e); });
    for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(n, () => { L.drag = false; hideGlass(); });
    s.addEventListener('keydown', e => { if (!on()) return; const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); nudge(k[0] * (e.shiftKey ? 5 : 1), k[1] * (e.shiftKey ? 5 : 1)); } else if (e.key === 'Enter' && !e.repeat && L.cell != null && !owner(L.c, L.cell)) { e.preventDefault(); L.c.send('lock', { cell: L.cell }); } });
  }

  // ---- the reveal: the second tokens land one by one, then the colour, the frame of 3 × 3 and the ring round it, and the points pop up (about 11 s, the
  // same moment on every screen: timed from the server's clock). Worked out once per round, so a redraw doesn't start it again.
  const R = { key: '', r0: 0 };
  function timing(c) {
    const r = c.d.found || c.d.last, k = [c.t.t, c.t.match, r.round].join();
    if (R.key !== k) { R.key = k; R.r0 = c.d.phase === 'reveal' && c.d.endsAt ? Math.max(0, 12 - (c.d.endsAt - K.now()) / 1000) : 99; }
    return { r, at: s => s - R.r0 };
  }
  const T_COL = 5, T_PTS = 7.6, T_SUM = 9.2;
  function revealGrid(c) {
    const { r, at } = timing(c), list = [], two = Object.entries(r.tokens).filter(([, l]) => l[1] !== null), step = Math.min(.7, 3.6 / Math.max(1, two.length));
    for (const [id, l] of Object.entries(r.tokens)) if (l[0] !== null) list.push({ id, k: 0, cell: l[0] });
    two.forEach(([id, l], i) => list.push({ id, k: 1, cell: l[1], delay: at(.5 + i * step) }));
    return grid(c, { tokens: list, target: r.target, frames: [at(T_COL), at(T_COL), at(T_COL + 1), at(T_COL + 1.8)], extra: closeup(c, list, r, at) });
  }
  // the 7 × 7 squares round the colour, large, with what each token scored: over the darkened board, on the half away from the colour
  function closeup(c, list, r, at) {
    const t = r.target, x = X(t) - 35, y = Y(t) - 35, near = list.filter(k => Math.abs(col(k.cell) - col(t)) < 4 && Math.abs(row(k.cell) - row(t)) < 4).map(({ delay, ...k }) => k), hits = {};
    for (const k of near) { const n = r.scores.guessers[k.id].points[k.k]; if (n) hits[k.cell] = n; }
    const fr = [2, 1, 0].map(d => { const [a, b, w, h] = frame(t, d); return `<g class="hufr f${d}" style="${wait('hufade', at(T_COL + [0, 1, 1.8][d]), .5)}"><rect class=u x=${a} y=${b} width=${w} height=${h} rx=1.5 /><rect x=${a} y=${b} width=${w} height=${h} rx=1.5 /></g>`; }).join('');
    const pts = Object.entries(hits).sort((a, b) => a[1] - b[1]).map(([cell, n], i) => `<g transform="translate(${X(+cell) + 3.6} ${Y(+cell) - 3.8})"><g class=hupop style="${wait('hupop', at(T_PTS + i * .15), .6, 'cubic-bezier(.3,1.6,.6,1)')}"><rect x=-4 y=-2.6 width=8 height=5.200 rx=2.6 /><text y=.2>+${n}</text></g></g>`).join('');
    return `<div class="hucl ${col(t) < 15 ? 'r' : 'l'}" data-k=close role=img aria-label="Close-up of ${ref(t)}" style="${wait('huframe', at(T_COL + .2), .7, 'cubic-bezier(.3,1.3,.6,1)')}"><div style="background-position:calc(100cqw * ${3 - col(t)} / 7) calc(100cqw * ${3 - row(t)} / 7)"><svg viewBox="${x} ${y} 70 70">${tokens(c, near)}${fr}${pts}</svg></div></div>`;
  }
  const later = (s, html, k, tag = 'span') => `<${tag} class=hulate data-k="${k}" style="animation-delay:${s.toFixed(2)}s">${html}</${tag}>`;
  const swatch = (cell, x = '') => `<span class=husw style="background:${color(cell)};color:${ink(cell)}">${x}${ref(cell)}</span>`;
  const clueHtml = l => l.filter(x => x !== null).map((x, i) => `<span data-k="c${i}">${i ? '<small class=huplus>+</small> ' : ''}“${esc(x)}”</span>`).join('');
  const revealClue = c => { const { r, at } = timing(c); return clueHtml(r.clues) + later(at(T_COL), swatch(r.target), 'sw'); };
  const gained = r => { const t = Object.fromEntries(Object.entries(r.scores.guessers).map(([id, x]) => [id, x.total])); t[r.giver] = (t[r.giver] || 0) + r.scores.giver; return t; };
  const firsts = c => Object.entries(c.d.first || {}).map(([id, cell]) => ({ id, k: 0, cell }));

  // everyone in one strip: their token colour, points, who has locked in, who gives the clue, and what they won at the reveal
  function strip(c) {
    const d = c.d, rv = d.phase === 'reveal' || d.phase === 'scores' && d.last && !d.dropped, x = rv ? timing(c) : null, got = rv ? gained(x.r) : {};
    const ids = c.seats.map(s => s.bgaId).filter(id => c.playing(id) || got[id]);
    return `<div class=hustrip data-k=strip>${ids.map(id => { const lock = d.locked.includes(id), giver = d.giver === id || rv && x.r.giver === id;
      return `<span data-k="s${esc(id)}" class="${lock ? 'lock' : ''}${id === c.id ? ' me' : ''}">${badge(c, id)}<em>${c.n(id)}</em>${giver ? '<small>cue giver</small>' : ''}<b>${d.totals[id] || 0}</b>${rv ? later(x.at(T_SUM), '+' + (got[id] || 0), 'g', 'u') : d.phase === 'guessing' && d.guessers.includes(id) ? `<s data-k=l>${lock ? '✓' : '…'}</s>` : ''}</span>`; }).join('')}</div>`;
  }
  const watching = my => Object.entries(my.tokens || {}).flatMap(([id, t]) => [...t.cells.map((cell, k) => ({ id, k, cell })).filter(x => x.cell !== null), ...(t.aim != null ? [{ id, k: t.cells.length, cell: t.aim, faint: true }] : [])]);

  function main(c) {
    const d = c.d, my = c.my || {}, giver = d.giver === c.id && c.inGame, clock = d.endsAt && (d.phase === 'guessing' || d.phase === 'followup') ? c.clock(d.endsAt) : '';
    const top = x => `<div class=hutop data-k=hd><span class=pill>Round ${d.round}</span><div class="gkbig huclue">${x}</div><span class=huck>${clock}</span></div>`;
    let h = '';
    const ts = d.phase === 'picking' && d.tossed ? `<p class="gkh gkc" data-k=ts>${d.tossed === c.id ? 'Your clue was thrown out. Here are four new colours.' : `${c.n(d.tossed)}'s clue was thrown out. Nobody scores for it.`}</p>` : '';
    if (d.phase === 'picking') {
      if (giver && my.card) {
        h += top(my.pick == null ? 'Pick a colour' : 'Describe it') + `<div class=hucard data-k=card role=group aria-label="Your four colours">${my.card.map((x, i) => `<button type=button data-m=pick data-a='{"i":${i}}' data-k="b${i}" class="${my.pick === i ? 'on' : my.pick != null ? 'off' : ''}" aria-pressed=${my.pick === i} aria-label="Colour ${i + 1}: ${say(x)}" style="background:${color(x)};color:${ink(x)}">${ref(x)}</button>`).join('')}</div>`;
        if (my.pick != null) h += `<form data-m=clue data-k=cf1><input class=field name=clue maxlength=40 aria-label="Your clue, one word" placeholder="One word" autocomplete=off required><button class="btn pri">Give the clue</button></form><p class="gkh" data-k=no>No basic colour names (red, blue, pink…) and no squares like F12. Don't say it out loud, and mind who can see your screen.</p>`;
        h += ts + grid(c, { marks: my.card, picked: my.pick });
      } else h += top(`${c.n(d.giver)} is choosing a colour<span class=dots></span>`) + ts + grid(c);
    } else if (d.phase === 'guessing') {
      h += top(clueHtml(d.clues));
      if (canAim(c)) {
        const k = [c.t.t, c.t.match, d.round, d.n].join(); if (L.key !== k) { L.key = k; clearTimeout(L.t); L.t = null; L.cell = my.aim; }
        const cell = L.cell, who = cell == null ? null : owner(c, cell), mv = (dx, dy, t, l) => `<button type=button class=btn data-mv="${dx},${dy}" aria-label="${l}">${t}</button>`;
        h += grid(c, { on: true, aim: cell, tokens: firsts(c) });
        h += `<div class=hupad data-k=pad>${mv(-1, 0, '◀', 'One left')}${mv(0, -1, '▲', 'One up')}${mv(0, 1, '▼', 'One down')}${mv(1, 0, '▶', 'One right')}
          ${c.btn(cell == null ? 'Tap the board' : who ? `${ref(cell)} is taken` : `${swatch(cell)} Lock in`, 'lock', { cell }, 'pri', `data-k=lock${cell == null || who ? ' disabled' : ''}`)}</div>
          <span id=husay class=husay aria-live=polite data-k=say>${cell == null ? '' : say(cell) + (who ? ', taken' : '')}</span>`;
        if (d.n === 2) h += '<p class="gkh gkc" data-k=tip>These are everyone\'s first tokens. Your second goes on a free square.</p>';
      } else if (giver) h += grid(c, { target: my.target, tokens: my.tokens ? watching(my) : firsts(c) }) + '<p class="gkh gkc" data-k=tip>Only you can see where they\'re heading. Keep a straight face!</p>' + (d.clues[d.n - 1] != null ? K.fixClue(d.clues[d.n - 1], 40) : '');
      else h += grid(c, { tokens: [...firsts(c), ...(my.locked && my.cells[d.n - 1] != null ? [{ id: c.id, k: d.n - 1, cell: my.cells[d.n - 1] }] : [])] }) + (my.locked ? `<p class=gkc data-k=tip>${my.cells[d.n - 1] == null ? 'No token from you this time' : 'You\'re on ' + ref(my.cells[d.n - 1])}. Waiting for ${c.names(d.guessers.filter(i => !d.locked.includes(i)))}.</p>${my.cells[d.n - 1] == null ? '' : `<div class=gkc data-k=un>${c.btn('Move it', 'unlock', null, 'sm')}</div>`}` : '');
      if (!giver) h += K.fixed(d);
    } else if (d.phase === 'followup') {
      h += top(clueHtml(d.clues));
      if (giver) h += `<form data-m=clue data-k=cf2><input class=field name=clue maxlength=40 aria-label="A second clue, up to two words" placeholder="Second clue: 1 or 2 words" autocomplete=off required><button class="btn pri">Give it</button></form>${c.btn('No second clue', 'nomore', null, 'sm ghost', 'data-k=nm')}`;
      else h += `<p class=gkc data-k=wt>Everyone's first tokens are down. ${c.n(d.giver)} may add a second clue<span class=dots></span></p>`;
      h += grid(c, { target: giver ? my.target : null, tokens: firsts(c) });
    } else if (d.phase === 'reveal') h += top(revealClue(c)) + `<div class=hurv data-k=rv>${revealGrid(c)}</div>`;
    else {
      if (d.last && !d.dropped) h += top(revealClue(c)) + `<div class=hurv data-k=rv>${revealGrid(c)}</div>`; else h += '<p>That round was dropped. Nobody scores.</p>';
      h += c.host ? `<div class=gkrow data-k=nx>${c.btn('Next round', 'next', null, 'pri big', d.short ? 'disabled' : '')}${d.endsAt ? `<span class=gkh>or by itself in ${c.clock(d.endsAt)}</span>` : ''}</div>` : `<p class=gkh data-k=nx>${d.endsAt ? 'Next round in ' + c.clock(d.endsAt) : 'Waiting for a host to start the next round.'}</p>`;
      if (d.short) h += `<p class=gkh>${esc(d.short)}.</p>`;
    }
    return h + strip(c);
  }
  const rest = (c, o) => `<div class=hurv data-k=board>${grid(c, o)}</div>`;
  function board(c) {
    const d = c.d, my = c.my, clock = d.endsAt && (d.phase === 'guessing' || d.phase === 'followup') ? `<span class=huclk data-k=clk>${c.clock(d.endsAt)}</span>` : ''; let head, sub = '', g;
    if (d.phase === 'picking') {
      const p = my && my.pick != null ? my.card[my.pick] : null; head = `<span data-k=w>${c.n(d.giver)} ${p != null ? 'is describing' : 'is choosing a colour'}${p != null ? '' : '<span class=dots></span>'}</span>${p != null ? swatch(p) : ''}`;
      sub = p != null ? 'One word. No colour names. Only you can see this!' : 'A one-word clue is on its way'; g = rest(c, my && my.card ? { marks: my.card, picked: my.pick } : {});
    } else if (d.phase === 'guessing') { head = clueHtml(d.clues) + clock; sub = d.n === 1 ? 'Where is that colour? First tokens, placed in secret' : 'Second tokens, placed in secret'; g = rest(c, { tokens: firsts(c) }); }
    else if (d.phase === 'followup') { head = clueHtml(d.clues) + clock; sub = `The first tokens are down. ${c.n(d.giver)} may add a second clue`; g = rest(c, { target: my ? my.target : null, tokens: firsts(c) }); }
    else if (d.found || d.last && !d.dropped) { head = revealClue(c); sub = `${c.n((d.found || d.last).giver)}'s clue`; g = `<div class=hurv data-k=board>${revealGrid(c)}</div>`; }
    else { head = 'Waiting for players…'; g = rest(c); }
    return `<div class=huhd data-k=hd>${head}</div><div class=husub data-k=sub>${sub}</div>${g}${strip(c)}`;
  }

  K.play({
    kind: 'huesclues', name: 'Hues & Clues', color, ref,
    pitch: 'One player describes a secret colour in a word. Everyone else finds it on the board.',
    look: { gnd: '#f0f0ee', ink: '#141414', dim: '#55555a', bg2: '#fff', bg3: '#dcdcda', line: '#b9b9b6', frame: '#fff', accent: '#141414', on: '#fff', green: '#08704a', red: '#c8102e', font: ['Archivo Black', 'archivo-black'], cw: .66,
      scene: K.scene((W, H) => { // a printer's proof: the control strip along the edge, and registration marks
        const n = H > W ? 18 : 32, w = W / n, reg = (x, y) => `<g transform="translate(${x} ${y})" fill=none stroke="#141414" stroke-width=2><circle r=13 /><path d="M-24 0H24M0-24V24"/></g>`;
        return `<path fill="#f0f0ee" d="M0 0H${W}V${H}H0z"/>${Array.from({ length: n }, (_, i) => `<path fill="${color(Math.floor(i / n * COLS) + 30 * 6)}" d="M${i * w} 0h${w + 1}v14h${-w - 1}zM${i * w} ${H - 14}h${w + 1}v14h${-w - 1}z"/>`).join('')}${H > W ? reg(40, H - 50) + reg(W - 40, H - 50) : ''}`; }) },
    tour: () => {
      const D = K.demo, grid = (mark, n = 7, m = 5) => `<svg class=big viewBox="0 0 280 200" aria-hidden=true>${Array.from({ length: n * m }, (_, i) => { const x = i % n, y = Math.floor(i / n); return `<rect x=${x * 40 + 1} y=${y * 40 + 1} width=38 height=38 fill="hsl(${165 + x * 13} ${48 + y * 6}% ${74 - y * 11}%)"/>`; }).join('')}${mark}</svg>`;
      const at = (x, y, col = '#ffd34d') => `<circle cx=${x * 40 + 20} cy=${y * 40 + 20} r=12 fill="${col}" stroke="#141414" stroke-width=3 />`, box = '<rect x=121 y=41 width=118 height=118 fill=none stroke="#fff" stroke-width=5 /><rect x=161 y=81 width=38 height=38 fill=none stroke="#141414" stroke-width=5 />';
      return [[grid('<rect x=161 y=81 width=38 height=38 fill=none stroke="#141414" stroke-width=5 />'), 'One colour is secret', 'The cue giver picks one colour on the board. Only they know which.'],
        [D.talk(['“Jeans”', 1], 'Hmm, what kind of blue?'), 'They give a one-word clue', 'No basic colour names, and no squares like F12.'],
        [grid(at(3, 1) + at(4, 3, '#ff8fab')), 'You place a token', 'Tap the colour you think it is. Nobody sees the others\' tokens until everyone has placed theirs.'],
        [D.talk(['“Faded jeans”', 1]), 'Perhaps a second clue', 'The cue giver may add one more clue, of up to two words. Then you place a second token.'],
        [grid(box + at(3, 1) + at(5, 0, '#ff8fab')), 'Closer is better', '3 points for the exact colour, 2 in the frame round it, 1 just outside. The cue giver gets 1 for every token inside the frame.']];
    },
    rules: ['One player is the cue giver. They get four colours, pick one in secret, and give a <b>one-word</b> clue for it. Basic colour names and squares like F12 aren\'t allowed.',
      'Everyone else puts a token on the colour they think it is. Nobody sees the tokens until all are in, and until then you can still move yours. A cue giver who made a typo can fix the clue, or throw it out and get new colours.', 'The cue giver may then add a second clue of up to two words, and everyone places a second token, on a square without a first token.',
      '<b>Each token scores</b> 3 on the exact colour, 2 in the frame of 3 × 3 squares round it, and 1 just outside that frame.', '<b>The cue giver scores</b> 1 for every token inside the frame, the exact colour included.'],
    css: `.hufit{width:100%;display:flex;justify-content:center;padding:4% 0 0 3.6%}.hubd{position:relative;width:min(100%,max(300px,96cqh));max-width:100%;aspect-ratio:300/160;background:${PIC} 0 0/100% 100%;outline:0;-webkit-user-select:none;user-select:none}
.hubd.on{touch-action:none;cursor:crosshair;-webkit-touch-callout:none}.hubd.on:focus-visible{box-shadow:0 0 0 3px var(--amber)}.hubd svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.hubd text,.hulp text{font-family:var(--font);font-weight:800;text-anchor:middle;dominant-baseline:central}.hulb text{fill:var(--dim);font-size:5.4px}@container (max-width:640px){.hulb text{font-size:7.5px}.hulb .odd{display:none}}
.hutk rect,.hutk circle{stroke:#12141a;stroke-width:1.3;paint-order:stroke}.hutk text{fill:#12141a}.hutk.faint{opacity:.55}@container (max-width:640px){.hubd .hutk{scale:1.45}}
.hudim{fill:#f0f0ee;opacity:.8}.hufr rect,.hutg{fill:none;stroke:#fff;stroke-width:1.5}.hufr .u{stroke:#0b0c11;stroke-width:3.2}.hufr.f2 rect:not(.u){stroke-dasharray:4 2.4}.hufr.f0 rect:not(.u){stroke:#fff;stroke-width:2.4}.hutg{stroke:#fff;stroke-width:2;paint-order:stroke;filter:drop-shadow(0 0 1.5px #000) drop-shadow(0 0 1px #000)}
.humk rect{fill:none;stroke:#fff;stroke-width:1.8;filter:drop-shadow(0 0 1px #000) drop-shadow(0 0 1px #000)}.humk circle{fill:#fff;stroke:#12141a;stroke-width:1}.humk text{font-size:7px;fill:#12141a}.humk.on rect{stroke-width:2.8}.humk.off{opacity:.45}
.huaim path{fill:none;stroke:#0b0c11;stroke-width:4;stroke-linejoin:round;stroke-linecap:round}.huaim .in{stroke:#fff;stroke-width:1.9}
.hupop rect{fill:#0b0c11;stroke:#fff;stroke-width:.5}.hupop text{fill:#fff;font-size:4.6px}
.hurv{display:flex;flex-direction:column;align-items:center;gap:10px;width:100%}.hucl{container-type:inline-size;position:absolute;z-index:2;top:10%;width:41.5%;border:3px solid #141414;overflow:hidden;background:#fff}.hucl.l{left:1%}.hucl.r{right:1%}.hubd .hucl .hutk{scale:1}.hucl div{position:relative;aspect-ratio:1;background-image:${PIC};background-size:calc(100cqw * 30 / 7) calc(100cqw * 16 / 7);background-repeat:no-repeat}.hucl svg{display:block;width:100%;height:100%}.hucl text{font-family:var(--font);font-weight:800;text-anchor:middle;dominant-baseline:central}.hucl .hufr rect{stroke-width:.8}.hucl .hufr .u{stroke-width:1.9}.hucl .hufr.f0 rect:not(.u){stroke-width:1.3}
@keyframes huland{from{opacity:0;transform:translateY(-34px) scale(2.6)}60%{opacity:1}to{opacity:1;transform:none}}@keyframes hufade{from{opacity:0}}@keyframes huframe{from{opacity:0;transform:scale(2.4)}}@keyframes hupop{from{opacity:0;transform:translateY(9px) scale(.2)}}
.hulate{display:inline-block;animation:hulate .6s both cubic-bezier(.3,1.5,.6,1)}@keyframes hulate{from{opacity:0;transform:scale(.4)}}
.huclue{display:flex;flex-wrap:wrap;gap:.1em .45em;align-items:center;justify-content:center;overflow-wrap:anywhere}.huplus{opacity:.5}.husw{display:inline-flex;align-items:center;justify-content:center;min-width:3.4em;padding:.25em .5em;font-family:var(--disp);font-weight:400;line-height:1.1}
.hucard{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.hucard button{border:0;min-height:72px;font-weight:800;font-size:17px;cursor:pointer;transition:transform .15s,opacity .15s}.hucard .on{box-shadow:0 0 0 3px var(--bg2),0 0 0 6px var(--amber)}.hucard .off{opacity:.45}
.gk-huesclues .gkp{gap:10px}.hutop{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;align-items:center;scroll-margin-top:6px}.hutop .pill{justify-self:start}.huck{justify-self:end;font-size:17px}@container (max-width:640px){.hutop{grid-template-columns:1fr auto}.hutop .pill{display:none}.hutop .huclue{justify-content:flex-start;font-size:19px}}
.hupad{display:flex;gap:6px;justify-content:center}.hupad .btn{height:48px;padding:0}.hupad [data-mv]{flex:0 0 44px;font-size:16px}.hupad [data-m]{flex:0 1 260px;font-size:17px}.hupad .husw{font-size:16px;min-width:3em;box-shadow:0 0 0 2px #1b1404}.husay{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.hustrip{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.hustrip>span{display:inline-flex;align-items:center;gap:.4em;padding:.25em .7em .25em .3em;font-weight:700}.hustrip>.lock s{color:var(--green)}.hustrip em{font-style:normal;max-width:8em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.hustrip small{color:var(--dim);font-size:.72em}.hustrip s,.hustrip u{text-decoration:none}.hustrip s{min-width:1.3em;text-align:center}.hustrip u{color:var(--green);font-weight:800}.hustrip b{font-variant-numeric:tabular-nums}
.huini{display:inline-grid;place-items:center;width:1.75em;height:1.75em;border-radius:50%;box-shadow:0 0 0 2px #141414;color:#12141a;font-style:normal;font-weight:800;font-size:.95em}
.hulp{position:fixed;z-index:90;pointer-events:none;border:4px solid #141414;overflow:hidden;background:#fff;color:#141414;box-sizing:content-box}.hulp div{background-image:${PIC};background-repeat:no-repeat}.hulp svg{display:block;width:100%;height:100%}.hulp rect{fill:none;stroke:#fff;stroke-width:1}.hulp .u{stroke:#0b0c11;stroke-width:2.4}.hulp .hutk rect{fill:inherit}.hulp b{display:block;text-align:center;padding:3px;font-size:17px}
#gmb .gkb:has(.hufit){gap:.3em;justify-content:flex-start}#gmb .hurv{flex:1;min-height:0;flex-direction:row;gap:1em}#gmb .hufit{flex:1;height:100%;min-width:0;container-type:size;padding:0;align-items:center}#gmb .hubd{width:min(95cqw,172cqh);max-width:none;margin:1.6cqw 0 0 2cqw}
.huhd{font:2.9em/1.1 var(--disp);display:flex;flex-wrap:wrap;gap:0 .45em;align-items:center;justify-content:center;}.tall .huhd{font-size:2.4em}.huhd .husw{font-size:.8em}.huclk{font-size:.7em}.husub{font-size:1.5em;color:var(--dim);line-height:1.3}#gmb .hustrip{font-size:1.5em;gap:.3em}
#gmb:not(.tall) .gkb:has(.hufit){display:grid;grid-template:auto auto minmax(0,1fr)/16em minmax(0,1fr);gap:.7em 1em;height:100%;text-align:left;justify-items:start;align-items:start;padding:.4em 0 0 .6em}#gmb:not(.tall) .huhd{justify-content:flex-start;font-size:2.35em;max-width:100%;overflow-wrap:anywhere}#gmb:not(.tall) .hurv{grid-area:1/2/4/3;height:100%;width:100%}#gmb:not(.tall) .hustrip{flex-flow:column;font-size:1.3em;width:100%;gap:0;align-self:end;flex-wrap:nowrap}#gmb:not(.tall) .hustrip>span{border-bottom:2px solid var(--line);padding:.24em 0;width:100%;box-sizing:border-box}#gmb:not(.tall) .hustrip em{max-width:7em}#gmb:not(.tall) .hustrip b{margin-left:auto}#gmb .hustrip small{display:none}`,
    main, board,
    after(el, c) { if (c.room) { wire(el, c); const k = [c.t.t, c.t.match, c.d.round, c.d.phase === 'scores' ? 'reveal' : c.d.phase, c.d.n].join(); // each new step starts at the top: on a phone the last button was further down
      if (L.step !== k) { L.step = k; const h = el.querySelector('.hutop'); if (h && document.activeElement?.nodeName !== 'INPUT') h.scrollIntoView({ block: 'start' }); } el.querySelectorAll('[data-mv]').forEach(b => { b.onclick = () => nudge(...b.dataset.mv.split(',').map(Number)); }); } },
    hostTools: c => (c.d.phase === 'picking' ? c.btn('Skip this cue giver', 'skip', null, 'sm ghost', 'data-k=h1 data-sure="Skip?"') : c.d.phase === 'followup' ? c.btn('Go on without a second clue', 'skip', null, 'sm ghost', 'data-k=h2 data-sure="Go on?"') : c.d.phase === 'guessing' ? c.btn('Don\'t wait any longer', 'close', null, 'sm ghost', 'data-k=h3 data-sure="Close this guess?"') : '')
      + (c.d.phase === 'guessing' || c.d.phase === 'followup' ? c.btn('Throw out this clue', 'scrap', null, 'sm ghost', 'data-k=h5 data-sure="Sure? Nobody scores"') : '')
      + c.btn(c.d.opts.auto ? 'Next rounds: by themselves' : 'Next rounds: by hand', 'auto', { on: !c.d.opts.auto }, 'sm ghost', 'data-k=h4'),
    status: c => ({ picking: `${c.name(c.d.giver)} is choosing a colour`, guessing: c.d.n === 2 ? 'Second tokens' : 'First tokens', followup: `A second clue from ${c.name(c.d.giver)}?`, reveal: 'The reveal…', scores: 'Scores' })[c.d.phase],
    turn: c => ({ picking: 'Your turn: pick a colour', guessing: c.d.n === 2 ? 'Place your second token' : 'Place your token', followup: 'A second clue?' })[c.d.phase],
    tile: (c, id) => { const d = c.d, n = d.totals && d.totals[id]; return { tags: [...(d.giver === id && d.phase !== 'scores' ? ['Cue giver'] : []), ...(n ? [n + (n === 1 ? ' pt' : ' pts')] : [])], card: d.phase === 'guessing' && d.locked.includes(id) ? { back: true, label: 'Locked', color: '#1b1e2a', ink: '#fff' } : null }; },
    stop() { clearTimeout(L.t); if (L.glass) L.glass.remove(); L.glass = null; L.c = null; },
  });
})();
