// Articulate on the page (rules: play/articulate.js, kit: assets/game-ui.js, guide: docs/GAMES.md). One race track for the room and the overlay.
(function () {
  const K = GAME_KIT, esc = K.esc;
  const CATS = { object: ['Object', '#2f7fd8', 'things'], nature: ['Nature', '#2e9e55', 'animals, plants, the outdoors'], action: ['Action', '#e8792b', 'things people do'], world: ['World', '#e3b505', 'places and landmarks'], person: ['Person', '#8e4fb8', 'real or made up'], random: ['Random', '#d63a45', 'anything goes'] };
  const ANY = ['Any category', '#fff', 'a ♠ word: any of the six'], cat = k => CATS[k] || ANY, keyOf = l => l === 's' ? 'object' : Object.keys(CATS).find(k => k[0] === l);
  // our own icons, 24×24, one colour (so squares can be told apart without seeing colours)
  const ICON = { object: 'M12 2l9 4.5v11L12 22l-9-4.5v-11zM12 5L7 7.5l5 2.5 5-2.5zM5.5 9.5v6.5l5 2.5V12z', nature: 'M20 3C9 3 4 8 4 15c0 1 .2 2 .5 3L3 21l2 1 1.6-3C15 20 21 14 20 3zM8 15c2-4 5-6 8-7-3 2-6 5-7 8z', action: 'M13 1L4 14h6l-2 9 11-14h-7z',
    world: 'M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21zM11 4.2V11H7.5c.1-2.7 1.3-5.3 3.5-6.8zM13 4.2c2.2 1.5 3.4 4.1 3.5 6.8H13zM11 19.8C8.8 18.3 7.6 15.7 7.5 13H11zM13 19.8V13h3.5c-.1 2.7-1.3 5.3-3.5 6.8zM7 5.2C6 7 5.5 9 5.5 11H3.7C4 8.6 5.2 6.5 7 5.2zM17 5.2c1.8 1.3 3 3.4 3.3 5.8h-1.8c0-2-.5-4-1.5-5.8zM7 18.8C5.2 17.5 4 15.4 3.7 13h1.8c0 2 .5 4 1.5 5.8zM17 18.8c1-1.8 1.5-3.8 1.5-5.8h1.8c-.3 2.4-1.5 4.5-3.3 5.8z', person: 'M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM2 22c0-6 4-9 10-9s10 3 10 9z', random: 'M9 16h5c0-4 5-4 5-9 0-4-3-6-7-6-4 0-7 2-7 6h5c0-1 1-2 2-2s2 1 2 2c0 3-5 3-5 9zm0 2h5v5H9z',
    spade: 'M12 1C9 7 3 9 3 14c0 4 5 5 7.5 2.5L9 23h6l-1.5-6.5C16 19 21 18 21 14c0-5-6-7-9-13z' };
  const icon = (k, cls = '') => `<svg class="ari ${cls}" viewBox="0 0 24 24" aria-hidden=true><path fill-rule=evenodd d="${ICON[CATS[k] ? k : 'spade']}"/></svg>`;
  const chip = k => `<span class="archip${CATS[k] && k !== 'world' ? '' : ' dk'}" style="--c:${cat(k)[1]}">${icon(k)}${cat(k)[0]}</span>`;
  const tm = (c, t) => `<b class=arteam style="--c:${c.teamColor(t)}">${esc(c.teamName(t))}</b>`;

  // ---- the track: a circuit from the bottom centre, clockwise, cut into one tile a square; start and finish meet at the bottom
  const geo = {};
  function shape(W, H, w, n) {
    const id = [W, H, w, n].join(); if (geo[id]) return geo[id];
    const m = w / 2 + 9, x0 = m, y0 = m, x1 = W - m, y1 = H - m, r = Math.min(W, H) * .24, q = Math.PI * r / 2, cx = W / 2, a = cx - x0 - r, b = y1 - y0 - 2 * r, L = 4 * a + 2 * b + 4 * q;
    const arc = (ox, oy, from) => s => { const t = from + s / r; return [ox + r * Math.cos(t), oy + r * Math.sin(t), Math.cos(t), Math.sin(t)]; };
    const seg = [[a, s => [cx - s, y1, 0, 1]], [q, arc(x0 + r, y1 - r, Math.PI / 2)], [b, s => [x0, y1 - r - s, -1, 0]], [q, arc(x0 + r, y0 + r, Math.PI)], [2 * a, s => [x0 + r + s, y0, 0, -1]], [q, arc(x1 - r, y0 + r, -Math.PI / 2)], [b, s => [x1, y0 + r + s, 1, 0]], [q, arc(x1 - r, y1 - r, 0)], [a + 1, s => [x1 - r - s, y1, 0, 1]]];
    const P = s => { for (const [l, f] of seg) { if (s <= l) return f(s); s -= l; } return seg[8][1](a); }; // [x, y, outward normal]
    const gap = 8, len = (L - gap) / n, f = x => x.toFixed(1), at = i => P(gap / 2 + (i + .5) * len);
    const tile = i => { const s0 = gap / 2 + i * len + .9, s1 = s0 + len - 1.8, out = [], inn = []; for (let k = 0; k <= 4; k++) { const [x, y, nx, ny] = P(s0 + (s1 - s0) * k / 4); out.push(f(x + nx * w / 2) + ' ' + f(y + ny * w / 2)); inn.unshift(f(x - nx * w / 2) + ' ' + f(y - ny * w / 2)); } return 'M' + [...out, ...inn].join('L') + 'Z'; };
    return geo[id] = { at, tile, len, w, W, H, road: `M${cx} ${y1}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${y1 - r}V${y0 + r}A${r} ${r} 0 0 1 ${x0 + r} ${y0}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y0 + r}V${y1 - r}A${r} ${r} 0 0 1 ${x1 - r} ${y1}Z` };
  }
  function trackSvg(c, W, H, w) {
    const d = c.d, t = d.track, G = shape(W, H, w, t.length), z = Math.min(G.len * .62, w * .5) / 24;
    const tiles = [...t].map((l, i) => {
      const [x, y, nx, ny] = G.at(i), k = keyOf(l), p = G.tile(i), spin = l === 'a' || l === 'r', mark = (n, s) => `<path class="${l === 'w' || l === '#' ? 'dk' : 'lt'}" fill-rule=evenodd transform="translate(${(x - 12 * s).toFixed(1)} ${(y - 12 * s).toFixed(1)}) scale(${s.toFixed(3)})" d="${ICON[n]}"/>`;
      if (l === 'f') return `<path d="${p}" fill="url(#archeck)"/>`;
      if (l === 's') { const a = Math.atan2(ny, nx) * 180 / Math.PI + 90; return `<path d="${p}" fill="#0c0f15"/><path d="M-5 -8L5 0L-5 8" transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${a.toFixed(0)})" class=argo />`; }
      return `<path d="${p}" fill="${l === '#' ? '#fff' : CATS[k][1]}"/>${spin ? `<circle class=arspin cx=${x.toFixed(1)} cy=${y.toFixed(1)} r=${(19 * z).toFixed(1)} />` : ''}${mark(l === '#' ? 'spade' : k, l === '#' ? z * 1.15 : spin ? z * .85 : z)}`;
    }).join('');
    return `<svg class=artrack data-k=trk data-geo="${W},${H},${w}" viewBox="0 0 ${W} ${H}" role=img aria-label="The track"><defs><pattern id=archeck width=10 height=10 patternUnits=userSpaceOnUse><rect width=10 height=10 fill="#fff"/><path d="M0 0h5v5H0zM5 5h5v5H5z" fill="#0c0f15"/></pattern></defs>
      <path class=kerb d="${G.road}" stroke-width=${w + 14} /><path class="kerb k2" d="${G.road}" stroke-width=${w + 14} /><path class=road d="${G.road}" stroke-width=${w + 7} />${tiles}<g data-k=pcs data-keep></g></svg>`;
  }
  // The pieces (speech bubbles) walk to where they should be, a square at a time. They live in the page, not in the html.
  const NS = 'http://www.w3.org/2000/svg';
  function pieces(el, c) {
    const svg = el.querySelector('.artrack'); if (!svg) return; const g = svg.querySelector('[data-k=pcs]'), [W, H, w] = svg.dataset.geo.split(',').map(Number), G = shape(W, H, w, c.d.track.length), s = w / 40;
    // sharing a square: side by side; three or four, smaller and two by two
    const place = () => { const ps = [...g.children]; for (const p of ps) { const same = ps.filter(q => q._at === p._at), n = same.length, i = same.indexOf(p), [x, y, nx, ny] = G.at(p._at), z = n > 2 ? s * .66 : n > 1 ? s * .85 : s;
      const u = n < 2 ? 0 : (i % 2 ? 1 : -1) * Math.min(15, G.len * .3) * s, o = n < 2 ? 0 : n < 3 ? (i ? 1 : -1) * 6 * s : (i < 2 ? -1 : 1) * 10 * s; p.style.transform = `translate(${(x + nx * o + ny * u).toFixed(1)}px,${(y + ny * o - nx * u + 11 * z).toFixed(1)}px) scale(${z.toFixed(2)})`; } };
    for (const p of [...g.children]) if (!(p.dataset.t in c.d.pos)) p.remove();
    for (const t of c.d.teams) {
      let p = g.querySelector(`[data-t=${t}]`);
      if (!p) { p = document.createElementNS(NS, 'g'); p.dataset.t = t; p._at = c.d.pos[t]; p.innerHTML = `<g class=arpc><path d="M-11 -28h22a7 7 0 0 1 7 7v10a7 7 0 0 1 -7 7h-5l-6 9-6-9h-5a7 7 0 0 1 -7-7v-10a7 7 0 0 1 7-7z" fill="${c.teamColor(t)}"/><text y=-10>${esc(c.teamName(t)[0])}</text></g>`; g.append(p); }
      p.classList.toggle('on', c.d.at === t && c.d.phase !== 'wait'); p._to = c.d.pos[t];
      if (!p._t && p._to !== p._at) { const go = () => { if (!p.isConnected || p._at === p._to) { p._t = 0; return; } p._at += Math.sign(p._to - p._at); place(); const i = p.firstChild; i.classList.remove('hop'); void i.getBoundingClientRect(); i.classList.add('hop'); p._t = setTimeout(go, 270); }; go(); }
    }
    const on = g.querySelector('.on'); if (on && g.lastChild !== on && !on._t) g.append(on); place();
  }

  // ---- the clock: a ring that empties. Its delay is worked out once for each run, so redraws don't restart it.
  const RING = { k: '', d: 0 };
  function ring(c) {
    const d = c.d, all = d.opts.secs, held = d.phase === 'foul', left = held ? d.left / 1000 : d.until ? Math.max(0, (d.until - K.now()) / 1000) : all;
    const k = [c.t.t, d.no, d.until, d.left].join(); if (RING.k !== k) { RING.k = k; RING.d = left - all; }
    return `<div class="arring${held ? ' held' : ''}" data-k="ring${d.until || ''}"><svg viewBox="0 0 100 100"><circle cx=50 cy=50 r=44 /><circle class=run cx=50 cy=50 r=44 pathLength=100 style="${d.until ? `animation:arrun ${all}s linear ${RING.d.toFixed(2)}s both` : `stroke-dashoffset:${(100 - left / all * 100).toFixed(1)}`}"/></svg><b${d.until ? ` data-arend=${d.until}` : ''}>${Math.ceil(left)}</b></div>`;
  }
  setInterval(() => document.querySelectorAll('[data-arend]').forEach(b => { const s = Math.max(0, Math.ceil((b.dataset.arend - K.now()) / 1000)); if (b.textContent !== String(s)) b.textContent = s; b.parentNode.classList.toggle('low', s <= 5); }), 150);
  // ---- the spinner: the arrow goes round four times and stops where the server said
  const WHEEL = [[65, 0], [45, 2], [60, 0], [20, 3], [65, 0], [45, 2], [60, 0]]; // as in play/articulate.js
  function wheel(c) {
    const d = c.d, still = d.phase !== 'spinning', ago = still ? 9 : 4.5 - (d.endsAt - K.now()) / 1000, k = [c.t.t, d.no].join(); if (wheel.k !== k + d.phase) { wheel.k = k + d.phase; wheel.d = -Math.max(0, ago); }
    let a = 0; const pt = (x, r) => { const t = (x - 90) * Math.PI / 180; return (50 + r * Math.cos(t)).toFixed(1) + ' ' + (50 + r * Math.sin(t)).toFixed(1); };
    const secs = WHEEL.map(([w, n], i) => { const s = a; a += w; return `<path d="M50 50L${pt(s, 46)}A46 46 0 0 1 ${pt(a, 46)}Z" fill="${n === 3 ? '#1f9d63' : n ? '#46b37a' : i % 2 ? '#d63a45' : i % 4 ? '#e8792b' : '#b9303b'}"/>${n ? `<text x="${pt(s + w / 2, 36).replace(' ', '" y="')}">+${n}</text>` : ''}`; }).join('');
    return `<svg class=arwheel data-k=wheel viewBox="0 0 100 100" role=img aria-label="The spinner"><circle cx=50 cy=50 r=49 fill="#fff"/>${secs}<g class=arrow style="${d.spin ? `--a:${d.spin.angle + 1440}deg;animation:arspin 3.6s cubic-bezier(.15,.7,.2,1) ${wheel.d.toFixed(2)}s both` : ''}"><path d="M50 10l6 12h-4v36h-4V22h-4z"/></g><circle cx=50 cy=50 r=6 fill="#0c0f15" stroke="#fff" stroke-width=1.5 /></svg>`;
  }

  // ---- words
  // font size for a word in w units across: on one line if that's the larger way, else two smaller ones, so the buttons under it stay put
  const fit = (s, w, max) => { const one = Math.min(max, w / (.62 * s.length)), two = / /.test(s) ? Math.min(max * .62, w / (.62 * Math.max(...s.split(' ').map(x => x.length))), 2 * w * .75 / (.6 * s.length)) : 0; return Math.max(one, two); };
  // a word with several names (Nappy / Diaper): a line each when that's larger
  const names = (s, w, max) => { const l = s.split(' / '), one = fit(s, w, max), each = l.length > 1 ? Math.min(max * 1.24 / l.length, w / (.62 * Math.max(...l.map(x => x.length + 2)))) : 0; return each > one ? [each, l.map(esc).join(' /<br>')] : [one, esc(s)]; };
  const card = (word, k, cls = '', w = 78, unit = 'cqw', max = 17, [z, t] = names(word, w, max)) => `<div class="arcard ${cls}" data-k="w-${esc(word)}" style="--c:${cat(k)[1]}">${chip(k)}<b style="font-size:${unit === 'cqw' ? `min(100px,${z.toFixed(2)}cqw)` : z.toFixed(2) + 'em'}">${t}</b></div>`;
  const won = (l, max = 99) => l.length ? `<div class=arwords data-k=got>${l.length > max ? `<span data-k=more>+${l.length - max}</span>` : ''}${l.map((w, i) => `<span class=ok data-k="g${i}">✓ ${esc(w)}</span>`).slice(-max).join('')}</div>` : '';
  const who = (c, l = c.d.describers) => c.names(l);
  const squares = n => `${n} square${n === 1 ? '' : 's'}`, words = n => `${n} word${n === 1 ? '' : 's'}`;
  function spun(c, s, t) { return !s.steps ? 'The spinner gave nothing.' : s.target ? s.target === t ? `The spinner: ${squares(s.steps)} forward.` : `The spinner sent ${tm(c, s.target)} back ${squares(s.steps)}.` : ''; }
  function recap(c, l, big) {
    const n = l.n === undefined ? l.got.length : l.foul || l.skipped ? l.got.length : l.n, fixed = typeof l.was === 'number' && l.was !== l.n, cap = big ? c.portrait ? 5 : 10 : 99, all = [...l.passed.map(w => `<span class=no>↷ ${esc(w)}</span>`), ...(l.cut ? [`<span class=no>${esc(l.cut)}…</span>`] : [])].join(''), k = l.control;
    return `<div class=arrecap data-k="rc${l.no}"><div class="arhead gkc">${l.foul ? `Foul! ${tm(c, l.team)} ${l.from ? 'go back to where they were' : 'stay at the start'}` : l.skipped ? `${tm(c, l.team)}'s turn was skipped` : n ? `${tm(c, l.team)} got ${words(n)}` : k ? `${tm(c, l.team)} on the finish` : `${tm(c, l.team)} didn't get any`}</div>
      ${fixed ? `<div class="gkc arsub">A host changed the score from ${l.was} to ${l.n}</div>` : ''}${l.got.length || all ? `<div class="arwords${l.foul || l.skipped ? ' off' : ''}">${l.got.length > cap ? `<span>+${l.got.length - cap}</span>` : ''}${l.got.slice(-cap).map((w, i) => `<span class=ok style="animation-delay:${(i * .12).toFixed(2)}s">✓ ${esc(w)}</span>`).join('')}${all}</div>` : ''}
      ${l.spin ? `<div class="gkc arsub">${spun(c, l.spin, l.team)}</div>` : ''}${k ? `<div class="gkc arsub">${k.winner ? `<b>${esc(k.word)}</b>: ${tm(c, k.winner)} shouted it first` : 'Nobody won the Control round'}</div>` : ''}${big || !l.passed.length && !l.cut ? '' : '<div class="gkc gkh">↷ passed · … out of time</div>'}</div>`;
  }
  const race = c => `<div class=arrace data-k=race>${c.d.teams.map(t => `<span style="--c:${c.teamColor(t)}" class="${c.d.at === t ? 'on' : ''}">${esc(c.teamName(t).replace(/ team$/, ''))} <b>${c.d.pos[t]}</b></span>`).join('')}<small>of ${c.d.opts.size}</small></div>`;
  const inside = c => `<div class=arin>${race(c)}</div>`;

  // Zoo Keeper mode and buzzers: whether this person can't be heard now, by c.id ('' = the stream)
  function silent(c, id) {
    const d = c.d, o = d.opts; if (d.phase === 'control' && o.buzz) return !d.describers.includes(id) && !(d.buzz && d.buzz.by === id);
    if (d.phase !== 'describing' || c.team(id) === d.at && c.playing(id)) return false; return o.zoo === 'all' || o.zoo === 'team' && (!c.id || c.playing(c.id) && c.team(c.id) === d.at);
  }
  // Feels Bad: a host sets how many words count, and who won the Control round
  function checking(c, tell, sub) {
    const r = c.d.review, m = r.n - r.was; let h = tell('Checking the score') + sub(`${r.by ? `${r.by === c.id ? 'You' : c.n(r.by)} pressed Feels Bad. ` : ''}The clock is stopped, and everyone can talk.`);
    if (!r.stuck) h += `<div class=arfix data-k=fix><div>${tm(c, r.at)}</div>${c.host ? c.btn('−', 'count', { n: r.n - 1 }, 'big', `aria-label="One word fewer" ${r.n < 1 ? 'disabled' : ''}`) : ''}<div class=arcount><b data-k="n${r.n}">${r.n}</b><small>word${r.n === 1 ? '' : 's'} count${r.n === 1 ? 's' : ''}</small></div>${c.host ? c.btn('+', 'count', { n: r.n + 1 }, 'big', `aria-label="One word more" ${r.n >= c.d.opts.size ? 'disabled' : ''}`) : ''}</div>` + won(r.got);
    if (r.wonBy) h += sub('Who won the Control round?', 'wq') + (c.host ? `<div class=arbtns data-k=wb>${c.d.teams.map(t => c.btn(`${r.team === t ? '✓ ' : ''}${esc(c.teamName(t))}`, 'count', { team: t }, 'big arbt', `style="--c:${c.teamColor(t)}${r.team === t ? '' : ';opacity:.6'}"`)).join('')}</div>` : `<div class=gkc data-k=wt>${tm(c, r.team)}</div>`);
    return h + (c.host ? c.btn(m || r.team !== r.wonBy ? r.stuck || !m ? 'Change the winner' : `Change it from ${r.was} to ${r.n}` : 'It was right: play on', 'done', null, 'pri big', 'data-k=dn') : sub('A host is putting it right.', 'hw')) + sub(`Play goes on by itself in ${c.clock(c.d.endsAt)}`, 'fc');
  }
  // the button anyone can press when the score isn't right
  const feels = c => { const d = c.d; return !c.inGame || !d.fix || d.phase === 'foul' ? '' : d.bad ? `<p class="gkc arsub" data-k=bad>${d.bad.by === c.id ? 'You' : d.bad.by ? c.n(d.bad.by) : 'A host'} pressed Feels Bad. A host checks the score when the clock stops.</p>`
    : d.felt.includes(c.id) ? '' : `<div class="gkrow gkc" data-k=bad>${c.btn('Feels Bad', 'bad', null, 'sm')}<span class=gkh>Score not right? A host can change it.</span></div>`; };

  function main(c) {
    const d = c.d, my = c.my || {}, us = c.inGame && c.team(c.id) === d.at, desc = c.inGame && d.describers.includes(c.id), them = c.inGame && !us, dn = who(c), verb = d.describers.length > 1 ? 'are' : 'is';
    const live = d.phase === 'describing', head = live || d.phase === 'foul' ? `<div class=arbar data-k=bar>${ring(c)}<div><div>${tm(c, d.at)}</div><div class=gkh>${desc ? 'You\'re describing' : `${dn} describing`}</div></div><div class=arcount><b data-k="n${d.got.length}">${d.got.length}</b><small>word${d.got.length === 1 ? '' : 's'}</small></div></div>` : '';
    const tell = (s, k = 'say') => `<div class="gkbig gkc" data-k=${k}>${s}</div>`, sub = (s, k = 'sub') => `<p class="gkc arsub" data-k=${k}>${s}</p>`;
    const hush = c.inGame && !desc && (live && c.d.opts.zoo === 'all' && !us || d.phase === 'control' && d.opts.buzz && !(d.buzz && d.buzz.by === c.id)) ? `<p class="gkc arhush" data-k=hush>${live ? 'You\'re muted while they play' : 'You\'re muted until you buzz'}</p>` : live && us && d.opts.zoo === 'team' ? '<p class="gkc arhush" data-k=hush>You only hear your own team</p>' : '';
    let h = head + (live && !us ? hush : '');
    if (d.phase === 'wait') {
      const small = d.teams.filter(t => c.ids.filter(i => c.team(i) === t).length < 2), movers = d.teams.filter(t => !small.includes(t)).map(t => c.ids.filter(i => c.team(i) === t)).filter(l => l.length > 2).flat();
      h += tell('Waiting for players') + sub('Two teams need at least two people each. The pieces stay where they are.') + small.map(t => `<div class=gkrow data-k="sm${t}">${tm(c, t)}<div class=gkppl>${c.ids.filter(i => c.team(i) === t).map(i => `<span>${c.n(i)}</span>`).join('') || '<span class=out>nobody</span>'}</div>${c.host ? movers.map(i => c.btn(`Move ${c.n(i)} here`, 'shift', { id: i, team: t }, 'sm')).join('') : ''}</div>`).join('');
    } else if (d.phase === 'review') h += checking(c, tell, sub);
    else if (d.phase === 'ready') {
      h += desc ? tell(d.describers.length > 1 ? `You're describing with ${who(c, d.describers.filter(i => i !== c.id))}` : 'You\'re describing!') : tell(`${dn} ${verb} describing${us ? ' to you' : ''}`);
      h += `<div class="gkrow gkc" data-k=cat>${chip(d.cat)}<span class=gkh>${cat(d.cat)[2]}</span></div>`;
      h += desc ? c.btn(`Start the clock (${d.opts.secs} s)`, 'go', null, 'pri big argo2', 'data-k=go') + sub('Is your team listening? Don\'t say any part of the word, letters, or "rhymes with". Acting it out is fine.') : sub(us ? 'Get ready to shout out what they mean.' : `${tm(c, d.at)}'s turn. ${d.opts.see ? 'You\'ll see the word: listen for fouls.' : 'Listen for fouls.'}`);
      if (d.last) h += recap(c, d.last);
    } else if (live) {
      if (desc && my.word) h += card(my.word, my.cat) + `<div class=arbtns data-k=btns>${c.btn('✓ Got it', 'got', { n: my.n }, 'green big')}${c.btn(d.passes ? 'Pass' : 'Passed', 'pass', { n: my.n }, 'big', d.passes ? '' : 'disabled')}</div>${my.back ? `<div class="gkrow gkc" data-k=back>${c.btn(`Go back to “${esc(my.back)}”`, 'back', { n: my.n }, '')}<span class=gkh>Your pass stays used</span></div>` : ''}${my.undo ? `<div class="gkrow gkc" data-k=undo>${c.btn(`Take back “${esc(my.undo)}”`, 'undo', { n: my.n }, 'sm ghost')}</div>` : ''}`;
      else if (us) h += `<div class=arshout data-k=shout style="--c:${cat(d.cat)[1]}">${chip(d.cat)}<b>Shout it out!</b></div>` + won(d.got);
      else { h += my.word ? card(my.word, my.cat, 'ref') : `<div class="gkrow gkc" data-k=cat>${chip(d.cat)}</div>${sub(`${dn} ${verb} describing to ${tm(c, d.at)}.`)}`;
        if (them) h += `<div class=arbtns data-k=fbtn>${c.btn(d.called.includes(c.id) ? 'You\'ve called one' : 'Foul!', 'foul', null, 'red big', d.called.includes(c.id) ? 'disabled' : '')}</div>`; if (my.word) h += sub('Keep it to yourself. Did they say any part of it?'); h += won(d.got); }
    } else if (d.phase === 'foul') {
      const by = d.foul.by === c.id;
      h += tell(`${by ? 'You' : c.n(d.foul.by)} called a foul`) + (my.word ? sub(`The word is <b>${esc(my.word)}</b>.`, 'fw') : '') + sub('Did they say part of the word, a letter, or what it rhymes with? If it stands, the turn is over and they don\'t move.');
      const yes = c.btn(us ? 'Fair enough, it was' : 'Yes, it was', 'agree', null, 'red big'), no = c.btn(by ? 'Never mind, play on' : 'No, play on', 'playon', null, 'big');
      if (c.inGame) h += `<div class=arbtns data-k=vb>${by ? no : us ? yes : yes + no}</div>`;
      if (c.host && !by && (us || !c.inGame)) h += `<div class="gkrow gkc" data-k=hr><span class=gkh>As host:</span>${us ? '' : c.btn('It was a foul', 'rule', { foul: true }, 'sm')}${c.btn('Play on', 'rule', { foul: false }, 'sm')}</div>`;
      h += sub(`${by ? 'Somebody else has to agree. ' : ''}The clock is stopped. Without an answer, play goes on in ${c.clock(d.endsAt)}`, 'fc');
    } else if (d.phase === 'spin') h += tell(`${tm(c, d.at)} landed on a Spin square!`) + (us ? c.btn('Spin!', 'spin', null, 'pri big argo2', 'data-k=go') : '') + `<div class=arw data-k=arw>${wheel(c)}</div>`;
    else if (d.phase === 'spinning') h += tell(`${tm(c, d.at)} spin…`) + `<div class=arw data-k=arw>${wheel(c)}</div>`;
    else if (d.phase === 'bonus') h += tell(`${squares(d.spin.steps)}!`) + (us ? sub('Talk it over: go forward, or send another team back.') + `<div class=arbtns data-k=bb>${d.teams.map(t => c.btn(t === d.at ? `▲ Go forward ${d.spin.steps}` : `▼ ${esc(c.teamName(t))} back ${d.spin.steps}`, 'bonus', { team: t }, 'big arbt', `style="--c:${c.teamColor(t)}" ${t !== d.at && !d.pos[t] ? 'disabled' : ''}`)).join('')}</div>` : sub(`${tm(c, d.at)} can go forward, or send another team back.`)) + `<div class=arw data-k=arw>${wheel(c)}</div>`;
    else if (d.phase === 'control') {
      const fin = d.control.why === 'finish', stake = fin ? `If ${tm(c, d.at)} get it first, they win the game!` : 'Whoever gets it first plays next.';
      const bz = d.buzz, B = d.opts.buzz;
      if (B && desc && my.word) h += (bz ? `<div class="arbuzzed" data-k="bz${esc(bz.by)}" style="--c:${c.teamColor(bz.team)}"><b>${c.n(bz.by)}</b> buzzed for ${esc(c.teamName(bz.team))}</div>` : `<div class="gkc arsub" data-k=say>♠ Describe it to <b>every team</b>. ${d.hold ? 'Buzzers opening…' : 'The buzzers are open.'}</div>`) + card(my.word, my.cat, 'sp', 78, 'cqw', 14)
        + (bz ? `<div class=arbtns data-k=cb>${c.btn('✓ Yes, that\'s it', 'won', { n: my.n, team: bz.team }, 'green big')}${c.btn('✗ No', 'wrong', { by: bz.by }, 'red big')}</div>` + sub('One guess. No opens the buzzers again.', 'q') : `<div class="gkrow gkc" data-k=tie>${c.btn('New word', 'tie', { n: my.n }, 'sm')}</div>` + sub(stake));
      else if (B && !desc) h += (bz ? `<div class="arbuzzed" data-k="bz${esc(bz.by)}" style="--c:${c.teamColor(bz.team)}">${bz.by === c.id ? '<b>You\'re on!</b> Say your guess' : `<b>${c.n(bz.by)}</b> buzzed for ${esc(c.teamName(bz.team))}`}</div>`
        : c.inGame ? c.btn(d.hold && d.hold.team === c.team(c.id) ? 'Wait…' : 'Buzz!', 'buzz', null, 'arbuzz', `data-k=buzz ${d.hold && d.hold.team === c.team(c.id) ? 'disabled' : ''}`) : '') + sub(`${icon('spade')} ${dn} ${verb} describing to every team. ${bz ? '' : 'Buzz when you know it: you get one guess. '}${stake}`);
      else if (desc && my.word) h += `<div class="gkc arsub" data-k=say>♠ Describe it to <b>every team</b>. No clock.</div>` + card(my.word, my.cat, 'sp', 78, 'cqw', 14) + sub('Who shouted it first?', 'q') + `<div class=arbtns data-k=cb>${d.teams.filter(t => c.ids.some(i => c.team(i) === t)).map(t => c.btn(esc(c.teamName(t)), 'won', { n: my.n, team: t }, 'big arbt', `style="--c:${c.teamColor(t)}"`)).join('')}</div><div class="gkrow gkc" data-k=tie>${c.btn('Too close to call: new word', 'tie', { n: my.n }, 'sm')}</div>` + sub(stake);
      else h += `<div class="arshout sp" data-k=shout style="--c:#fff">${icon('spade')}<b>${fin ? 'Finish line!' : 'Control round!'}</b><span>Every team guesses. Shout it out!</span></div>` + sub(`${dn} ${verb} describing. ${stake}`);
      if (d.got.length) h += `<div class="gkc gkh" data-k=gt>${tm(c, d.at)} got ${words(d.got.length)}</div>`;
    } else if (d.phase === 'recap') {
      h += d.win ? `<div class="gkwin arwin" data-k=win>${esc(c.teamName(d.win))} win!</div>` + sub(`The last word was <b>${esc(d.last.control.word)}</b>`) : recap(c, d.last) + `<div class="gkrow gkc" data-k=nx>${c.inGame && c.team(c.id) === d.next ? c.btn('Our turn: go on', 'next', null, 'pri big') : `<span>Next: ${tm(c, d.next)}</span>`}<span class=gkh>in ${c.clock(d.endsAt)}</span></div>`;
    }
    return h + (live && !us ? '' : hush) + feels(c) + `<div class=arroom data-k=road>${trackSvg(c, 440, 250, 38)}${inside(c)}</div>` + (c.inGame && d.phase === 'ready' ? '<p class="gkh gkc" data-k=leg>Ringed squares: a spin for a bonus · ♠ every team guesses</p>' : '');
  }

  // ---- the overlay: the track all round, and in the middle what's going on
  function board(c) {
    const d = c.d, my = c.my || {}, P = c.portrait, dn = who(c), W = P ? 25 : 44, say = (s, k = 'h') => `<div class=arhd data-k=${k}>${s}</div>`; let h = '';
    const n = d.got.length;
    if (d.phase === 'wait') h = say('Waiting for players');
    else if (d.phase === 'ready') h = say(`${tm(c, d.at)} to play`) + `<div class=arbig data-k=b>${dn}</div>${say(d.describers.length > 1 ? 'are describing' : 'is describing', 'h2')}<div data-k=c class=archipb>${chip(d.cat)}</div>`;
    else if (d.phase === 'describing') h = say(P ? dn : `${tm(c, d.at)} ${dn} describing`) + `<div class=arlive data-k=l>${ring(c)}${my.word ? card(my.word, my.cat, '', W * .56, 'em', 4.6) : `<div class=archipb data-k=c>${chip(d.cat)}</div>`}<div class=arcount><b data-k="n${n}">${n}</b><small>word${n === 1 ? '' : 's'}</small></div></div>${won(d.got, P ? 2 : 5)}`;
    else if (d.phase === 'foul') h = `<div class=arfoul data-k=f><svg viewBox="0 0 60 60"><path d="M12 4v54" stroke="#fff" stroke-width=5 stroke-linecap=round /><path class=flag d="M14 6h40l-9 13 9 13H14z" fill="#e0463c"/></svg><b>Foul?</b></div>` + say(`${c.n(d.foul.by)} called it. The clock is stopped.`, 'h2') + (my.word ? say(`The word: <b>${esc(my.word)}</b>`, 'h3') : '');
    else if (['spin', 'spinning', 'bonus'].includes(d.phase)) h = `<div class=arlive data-k=s>${wheel(c)}<div class=arbig data-k=st>${d.phase === 'bonus' ? `<span class=arland>${squares(d.spin.steps)}!</span>` : tm(c, d.at) + (d.phase === 'spin' ? ' get a spin' : ' spin…')}${d.phase === 'bonus' ? '<small>Forward, or send another team back?</small>' : ''}</div></div>`;
    else if (d.phase === 'review') { const r = d.review; h = say('Checking the score') + (r.stuck ? '' : `<div class=arlive data-k=l>${tm(c, r.at)}<div class=arcount><b data-k="n${r.n}">${r.n}</b><small>word${r.n === 1 ? '' : 's'}</small></div></div>`.replace('<b class=arteam', '<b class="arteam arbig"')) + (r.by ? say(`${c.n(r.by)} pressed Feels Bad`, 'h2') : ''); }
    else if (d.phase === 'control' && d.buzz) h = `<div class=arbuzzed data-k="bz${esc(d.buzz.by)}" style="--c:${c.teamColor(d.buzz.team)}"><b>${c.n(d.buzz.by)}</b> buzzed!</div>` + (my.word ? card(my.word, my.cat, 'sp', W, 'em', 4) : '');
    else if (d.phase === 'control') h = `<div class=arsp data-k=sp>${icon('spade')}<b>${d.control.why === 'finish' ? 'Finish line' : 'Control round'}</b>${icon('spade')}</div>` + (my.word ? card(my.word, my.cat, 'sp', W, 'em', 5) : '<div class=arbig data-k=b>Every team guesses!</div>') + say(d.control.why === 'finish' ? `If ${tm(c, d.at)} get it first, they win` : d.opts.buzz ? 'Buzz to guess. Get it, and play next' : 'First to shout it plays next', 'h2');
    else if (d.phase === 'recap') h = d.win ? `<div class="arbig arwin" data-k=w>${tm(c, d.win)} win!</div>${card(d.last.control.word, d.last.control.cat, 'sp', W, 'em', 4.5)}<div class=arconf data-k=conf>${Array.from({ length: 36 }, (_, i) => `<i style="left:${i * 37 % 100}%;--c:${Object.values(CATS)[i % 6][1]};animation-delay:${(i * 53 % 200 / 100).toFixed(2)}s"></i>`).join('')}</div>`
      : recap(c, d.last, true) + say(`Next: ${tm(c, d.next)}`, 'nx');
    return `<div class="arb${P ? ' p' : ''}" data-k=arb>${P ? trackSvg(c, 440, 340, 38) : trackSvg(c, 760, 340, 38)}<div class=armid data-k="m-${d.phase}-${d.no}">${h}</div><div class=arfoot data-k=foot>${race(c)}</div></div>`;
  }

  K.play({
    kind: 'articulate', name: 'Articulate', teams: { red: { name: 'Red team', color: '#ff5a4d' }, blue: { name: 'Blue team', color: '#5aa2ff' }, green: { name: 'Green team', color: '#4fd08a' }, yellow: { name: 'Yellow team', color: '#ffd24a' } },
    pitch: 'One person describes, their team shouts out what it is, and every word moves them on a square.',
    look: { gnd: '#2c7a3a', ink: '#fff', dim: '#cfe8d0', bg2: '#1c5427', bg3: '#1f602c', line: '#58a463', frame: '#123f1c', accent: '#ffe04a', on: '#1a1a1a', green: '#0f4a21', red: '#cf2430', font: ['Lilita One', 'lilita-one'], cw: .52,
      scene: K.scene((W, H) => { // the infield, freshly mown
        const n = H > W ? 8 : 14, w = W / n; return `<path fill="#2c7a3a" d="M0 0H${W}V${H}H0z"/>${Array.from({ length: n }, (_, i) => i % 2 ? `<path fill="#348745" d="M${i * w} 0h${w}V${H}h${-w}z"/>` : '').join('')}`; }) },
    tour: () => { const D = K.demo; return [
      [D.talk(['“It\'s tall, it\'s in Paris, it\'s made of iron…”', 1], 'The Eiffel Tower!'), 'Describe it, shout it out', 'On your team\'s turn, one or two of you describe words. The rest shout out what they think it is. Get as many as you can before the clock runs out.'],
      [D.cards({ t: 'Eiffel', x: 1, s: 'Part of the word' }, { t: 'Rhymes with', x: 1 }, { t: 'Starts with E', x: 1 }), 'What you can\'t say', 'The word or any part of it, what it sounds like or rhymes with, or any letters. Acting it out is fine.'],
      [D.keys(['Got it', '#2f9e55'], 'Pass', ['Foul', '#cf2430']), 'The buttons', 'The describer taps Got it, or Pass (once a turn; if the new word is worse, go back). Heard another team break a rule? Tap Foul. If somebody else agrees, their turn is over.'],
      [`<div class=gtkeys>${Object.keys(CATS).map(chip).join('')}</div>`, 'Every word is a step', 'Your piece moves on a square for each word you got. The square you\'re on decides the category of your next words.'],
      [D.cards({ t: '♠', s: 'Every team guesses' }, { t: 'Spin', s: 'A bonus for a ringed square' }), 'Special squares', 'On a ♠ square every team guesses the same word, and whoever gets it first plays next. Win one of those at the finish to win the game.'],
      [D.keys('Feels Bad'), 'Score not right?', 'Wrong button, or a word that shouldn\'t count? Anyone can press Feels Bad, and a host puts the score right.']]; },
    rules: ['Teams race round the track. On your team\'s turn, one or two of you describe words from your square\'s category and the rest shout out what they think it is.', 'Every word they get moves your piece on a square. You can pass once a turn. If the new word is worse, you can go back to the one you passed, but the pass stays used.', '<b>Feels Bad</b>: if the score of a turn isn\'t right, for whatever reason, anyone can press it. A host then changes how many words count.',
      'Don\'t say the word or any part of it, "sounds like", "rhymes with", or any letters. Acting and miming are fine.', 'Heard them break a rule? Somebody on another team taps <b>Foul</b> and the clock stops. If somebody else agrees, the turn is over and they don\'t move.',
      'Land on a <b>ringed square</b> (Action or Random) by guessing: spin for a bonus. Go forward, or send another team back.', 'Land on a <b>♠ Control square</b>: one word is described to every team, with no clock. Whoever shouts it first plays next. With <b>buzzers</b> on, only the describer is heard: buzz, and you get one guess.', '<b>Zoo Keeper mode</b>, if a host turned it on: while a team is describing, either everyone else is muted, or that team only hear each other. The stream hears only them. Between turns everyone can talk.', 'Reach the finish, then win a Control round there to win the game. If you lose it, you try again on your next turn.'],
    css: `.arhush{margin:0;padding:7px 12px;background:#fff;color:#123f1c;font-weight:700;border-radius:4px}.arfix{display:flex;align-items:center;justify-content:center;gap:14px;flex-wrap:wrap}.arfix>div:first-child{flex:1 0 100%;text-align:center;font-size:19px}.arfix .arcount{margin:0;min-width:110px}.arfix .btn{min-width:64px;min-height:60px;font-size:28px;justify-content:center}
.arbuzz{min-height:132px;width:100%;justify-content:center;font:44px/1 var(--disp)!important;background:var(--red)!important;color:#fff!important;border:0;border-radius:12px!important;box-shadow:0 8px 0 #7f1119;touch-action:manipulation}.arbuzz:active{transform:translateY(6px);box-shadow:0 2px 0 #7f1119}.arbuzz:disabled{opacity:.5}
.arbuzzed{background:var(--c);color:#141414;text-align:center;padding:12px;border-radius:8px;font-size:18px;animation:arpop .25s}.arbuzzed b{font:26px/1.15 var(--disp);display:block}@keyframes arpop{from{transform:scale(1.2)}}.arb .arbuzzed{font-size:2.6em;padding:.25em .8em}.arb .arbuzzed b{font-size:1.4em;display:inline}
.gk-articulate .gkclock.low,#gmb .arb .gkclock.low{color:var(--amber)}.ari{width:1em;height:1em;fill:currentColor;flex:none}.archip{display:inline-flex;align-items:center;gap:.4em;padding:.3em .8em;border-radius:4px;background:var(--c);color:#fff;font:1.05em var(--disp);white-space:nowrap}.archip.dk{color:#1b1404}.arteam{background:var(--c);color:#141414;padding:.05em .4em .1em;border-radius:.15em;font-family:var(--disp);font-weight:400;white-space:nowrap}
.artrack{display:block;width:100%;height:auto}.artrack .kerb{fill:none;stroke:#fff}.artrack .k2{stroke:#d63a45;stroke-dasharray:13 13}.artrack .road{fill:none;stroke:#3a3c40}.artrack .lt{fill:#fff}.artrack .dk{fill:#1b2430}.artrack .arspin{fill:rgba(0,0,0,.22);stroke:#fff;stroke-width:1.6}.artrack .argo{fill:none;stroke:#fff;stroke-width:4;stroke-linecap:round;stroke-linejoin:round}
.artrack [data-t]{transition:transform .22s ease-in-out}.arpc path{stroke:#0c0f15;stroke-width:2.5;stroke-linejoin:round;filter:drop-shadow(0 2px 2px rgba(0,0,0,.6))}.arpc text{fill:#0c0f15;font:900 17px var(--font);text-anchor:middle}.artrack .on .arpc path{stroke:#fff;stroke-width:3}.arpc.hop{animation:arhop .24s ease-out}@keyframes arhop{50%{transform:translateY(-14px) scale(1.12)}}
.arring{position:relative;width:62px;aspect-ratio:1;flex:none}.arring svg{width:100%;height:100%;transform:rotate(-90deg);display:block}.arring circle{fill:none;stroke:var(--bg2);stroke-width:12}.arring .run{stroke:#fff;stroke-dasharray:100}.arring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:24px var(--disp);font-variant-numeric:tabular-nums}@keyframes arrun{from{stroke-dashoffset:0}to{stroke-dashoffset:100}}
.arring.low .run{stroke:var(--amber)}.arring.low b{color:var(--amber);animation:arbeat 1s infinite}.arring.held .run{stroke:var(--dim)}@keyframes arbeat{0%{transform:scale(1.25)}40%{transform:none}}
.arbar{display:flex;align-items:center;gap:12px;font-size:18px}.arcount{margin-left:auto;text-align:center;line-height:1}.arcount b{display:block;font:34px/1 var(--disp);animation:arpin .35s}.arcount small{color:var(--dim)}@keyframes arpin{from{transform:scale(1.7);color:var(--amber)}}
.arcard{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px 10px 14px;border-radius:8px;background:#fff;color:#141414;border-top:14px solid var(--c);text-align:center;animation:arcard .22s}.arcard b{line-height:1.05;font-family:var(--disp);font-weight:400;text-wrap:balance}.arcard .archip{font-size:15px}.arcard.ref{background:var(--bg2);color:#fff}@keyframes arcard{from{transform:translateX(24px);opacity:0}}
.gk-articulate .arcard{min-height:128px}.gk-articulate .arcard .archip{font-size:13px}.gk-articulate .arcard{gap:5px;padding:9px}.arbtns{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:10px}.arbtns .btn{min-height:60px;font-size:20px;justify-content:center;padding-left:6px;padding-right:6px;white-space:normal}.arbtns:has(>:nth-child(3)){grid-auto-flow:row;grid-template-columns:1fr 1fr}.arbtns .green{grid-column:span 2}.arbt{background:var(--c)!important;color:#0c0f15!important}.arbt:disabled{opacity:.35}.argo2{min-height:58px;font-size:20px;justify-content:center}
.arshout{display:flex;flex-direction:column;align-items:center;gap:8px;padding:16px;background:var(--bg2);text-align:center}.arshout b{font:clamp(30px,9.5cqw,56px)/1.05 var(--disp)}.arshout.sp{background:#fff;color:#12141a}.arshout>.ari{font-size:40px}.arsub{line-height:1.35}
.arwords{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}.arwords span{padding:.3em .7em;border-radius:4px;background:var(--bg2);font-weight:700;animation:arin .35s both}.arwords .ok{background:#fff;color:#14331b}.arwords .no{color:var(--dim)}.arwords.off .ok{background:var(--bg2);color:var(--dim);text-decoration:line-through}@keyframes arin{from{transform:scale(.4);opacity:0}}
.arrecap{display:flex;flex-direction:column;gap:9px}.arhead{font:21px/1.2 var(--disp)}.arw{max-width:240px;width:62%;margin:0 auto}.arwheel{display:block;width:100%}.arwheel text{fill:#fff;font:900 10px var(--font);text-anchor:middle;dominant-baseline:central}.arwheel .arrow{transform-origin:50px 50px;transform:rotate(var(--a,0deg))}.arwheel .arrow path{fill:#fff;stroke:#0c0f15;stroke-width:1.5;stroke-linejoin:round}@keyframes arspin{from{transform:rotate(0)}to{transform:rotate(var(--a))}}
.arroom{position:relative;width:100%;max-width:620px;margin:0 auto}.arin{position:absolute;inset:24%;display:flex;align-items:center;justify-content:center}.arrace{display:flex;flex-wrap:wrap;gap:4px 14px;justify-content:center;align-items:center;font-weight:700}.arrace span::before{content:'';display:inline-block;width:.8em;height:.8em;border-radius:50%;background:var(--c);margin-right:.35em;vertical-align:-.05em}.arrace span.on{text-decoration:underline;text-decoration-thickness:3px;text-underline-offset:4px}.arrace small{color:var(--dim)}.arrace b{font-variant-numeric:tabular-nums}
.arb{position:relative;width:76em;height:34em;flex:none}.arb.p{width:44em}.arb .artrack{position:absolute;inset:0;height:100%}.armid{position:absolute;inset:6.2em 6.8em 8.6em;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.9em;animation:arfade .4s;isolation:isolate}@keyframes arfade{from{opacity:0;transform:scale(.94)}}.arfoot{position:absolute;left:7em;right:7em;bottom:6em;font-size:1em}.arfoot .arrace{font-size:1.45em}
.arb .arhd{font:2.3em/1.2 var(--disp)}.arb .arbig{font:4.8em/1.05 var(--disp)}.arb .arbig small{display:block;font-size:.42em;font-weight:700;margin-top:.5em}.arb .archipb{font-size:3em}.arb .arlive{display:flex;align-items:center;justify-content:center;gap:2em;width:100%}.arb .arring{width:9.5em}.arb .arring b{font-size:4em}.arb .arcount{margin:0;min-width:5em}.arb .arcount b{font-size:5.4em}.arb .arcount small{font-size:1.4em}
.arb .arcard{border-top-width:1em;border-radius:.6em;padding:.8em 1.4em 1em;gap:.5em;min-width:17em;flex:0 1 auto}.arb .arcard .archip{font-size:1.4em}.arb .arwords{font-size:1.6em}.arb .arsub{font-size:1.6em}.arb .arhead{font-size:2.8em}.arb .arrecap{gap:.8em}.gkb>.arrace{font-size:1.8em}.tall .arb .arrecap{gap:.6em}.tall .arb .arrecap .arhead{font-size:2.2em}.tall .arb .arrecap :is(.arwords,.arsub){font-size:1.35em}.arb .arwheel{width:16em;flex:none}.arland{animation:arin .5s both;display:inline-block;color:var(--amber)}.arsp{display:flex;align-items:center;gap:.6em;font:3.4em var(--disp)}
.arfoul{display:flex;align-items:center;gap:1em}.arfoul svg{width:9em}.arfoul b{font:7em/1 var(--disp)}.arfoul .flag{transform-origin:14px 20px;animation:arflag .5s infinite alternate ease-in-out}@keyframes arflag{to{transform:skewY(7deg) scaleX(.93)}}.arwin{animation:arwin .8s cubic-bezier(.3,1.6,.5,1)}@keyframes arwin{from{transform:scale(.2) rotate(-8deg)}}
.arconf{position:absolute;z-index:-1;inset:-3em 0 -3em;overflow:hidden;pointer-events:none}.arconf i{position:absolute;top:-1.5em;width:.7em;height:1.2em;background:var(--c);animation:arfall 2.6s linear infinite}@keyframes arfall{to{transform:translateY(28em) rotate(540deg)}}
.tall .arb .armid{inset:6.2em 6.2em 8.6em}.tall .arb .arlive{gap:1.2em}.tall .arb .arring{width:7em}.tall .arb .arring b{font-size:3em}.tall .arb .arcount{min-width:3.5em}.tall .arb .arcount b{font-size:4em}.tall .arb .arcard{min-width:14em}.tall .arb .arbig{font-size:3.2em}.tall .arb .arlive+.arwords{font-size:1.35em}.tall .arb .arfoot{left:6em;right:6em}`,
    // buzzers: a buzz in the team's own pitch, then a ding for Yes or a low double buzz for No
    sound: (c, was) => { const d = c.d; if (!d.opts.buzz || was.phase !== 'control') return null; if (d.phase === 'control') return d.buzz && (!was.buzz || was.buzz.by !== d.buzz.by) ? ['buzz', d.teams.indexOf(d.buzz.team)] : was.buzz && !d.buzz && d.hold ? ['no'] : null; return was.buzz && d.phase !== 'review' && d.control && d.control.winner ? ['yes'] : null; },
    main, board, after: pieces, silent, onAir: (c, id) => !silent(c, id),
    hostTools: c => (!c.inGame && c.d.fix && !c.d.bad ? c.btn('Fix the score', 'check', null, 'sm ghost') : '') + (c.d.phase === 'wait' || c.d.win || c.d.phase === 'review' ? '' : c.btn(c.d.phase === 'recap' ? 'Next turn' : 'Skip this turn', 'skip', null, 'sm ghost', c.d.phase === 'recap' ? '' : 'data-sure="Skip it?"')),
    status: c => { const d = c.d, t = c.teamName(d.at); return ({ wait: 'Waiting for players', ready: `${t} to play`, describing: `${t}: ${words(d.got.length)}`, foul: 'Foul?', spin: 'Spin!', spinning: 'Spinning…', bonus: 'Spin bonus', control: d.buzz ? `${c.name(d.buzz.by)} buzzed` : '♠ Control round', review: 'Checking the score', recap: 'End of the turn' })[d.phase]; },
    turn: c => { const d = c.d, me = (d.describers || []).includes(c.id); return ({ ready: 'You\'re describing: start the clock', describing: me ? 'Describe it!' : 'Shout it out!', foul: 'Was it a foul?', spin: 'Spin for a bonus', bonus: 'Use your bonus', control: me ? d.buzz ? 'Was that it?' : 'Describe it to everyone' : d.opts.buzz ? d.buzz ? d.buzz.by === c.id ? 'You\'re on: say it!' : `${c.name(d.buzz.by)} buzzed` : 'Know it? Buzz!' : 'Every team guesses: shout!' })[d.phase]; },
    tile: (c, id) => ({ tags: c.d.describers.includes(id) && c.d.phase !== 'recap' ? ['Describing'] : [] }),
    order: (c, id) => (c.d.teams || []).indexOf(c.team(id)) * 100 + c.seats.findIndex(s => s.bgaId === id),
    overBoard: c => c.d.pos ? race(c) : '', over: c => c.d.pos ? race(c) : '',
  });
})();
