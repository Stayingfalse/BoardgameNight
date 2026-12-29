// Wavelength on the page (rules: play/wavelength.js, kit: assets/game-ui.js, guide: docs/GAMES.md). One dial drawing for the room and the overlay.
(function () {
  const K = GAME_KIT, esc = K.esc, CX = 220, CY = 220, R = 170;
  const at = (p, r) => { const a = Math.PI * (1 - p / 100); return [(CX + r * Math.cos(a)).toFixed(1), (CY - r * Math.sin(a)).toFixed(1)]; };
  const sector = (a, b, cls) => { a = Math.max(0, a); b = Math.min(100, b); const [x1, y1] = at(a, R), [x2, y2] = at(b, R); return `<path class="${cls}" d="M${CX} ${CY}L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z"/>`; };
  const deg = p => ((p - 50) * 1.8).toFixed(1);
  const COL = ['#ffd23f', '#5bd1c5', '#ff8fab', '#a6e36b', '#8fb6ff', '#ffa45c', '#d79bff', '#ffe27a', '#7ce0ff', '#ff7d6b', '#b8c4d6', '#7bf0a4'];
  const short = s => s.length > 9 ? s.slice(0, 8) + '…' : s;
  // Each name goes on its own plate round the rim, as near its needle as it fits, with a line to it: no two may overlap.
  // Placed from the middle of the crowd outwards, so the ones on the left move left and the ones on the right move right.
  const CROWD = 5 /* more names than this: the stream shows points on the plates instead of a list */, X0 = -72, X1 = 512, Y0 = -78;
  const cuts = (a, b) => { const s = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); return s(a[0], a[1], b[0]) * s(a[0], a[1], b[1]) < 0 && s(b[0], b[1], a[0]) * s(b[0], b[1], a[1]) < 0; };
  function plates(list, f) {
    const h = f * 1.5, l = [...list].sort((a, b) => a.pos - b.pos), mid = (l.length - 1) / 2, put = [];
    l.map((n, i) => [Math.abs(i - mid), n]).sort((a, b) => a[0] - b[0]).forEach(([, n]) => {
      const nw = (n.label.length * .62 + .9) * f, w = nw + (n.pts != null ? f * 1.9 : 0), rim = at(n.pos, R + 8).map(Number); let best = null;
      for (let x = X0; x <= X1 - w; x += 6) for (let y = Y0; y <= CY - h + 8; y += 6) {
        const end = [Math.max(x, Math.min(rim[0], x + w)), Math.max(y, Math.min(rim[1], y + h))], line = [rim, end]; let cost = Math.hypot(end[0] - rim[0], end[1] - rim[1]) + Math.abs(x + w / 2 - rim[0]) * .1;
        if (best && cost >= best.cost) continue;
        if (Math.hypot(Math.max(x, Math.min(CX, x + w)) - CX, Math.max(y, Math.min(CY, y + h)) - CY) < R + 13) cost += 4000;
        for (const k of [.3, .6]) if (Math.hypot(rim[0] + (end[0] - rim[0]) * k - CX, rim[1] + (end[1] - rim[1]) * k - CY) < R + 4) cost += 150; // the line would cross the dial
        for (const q of put) { if (x < q.x + q.w + 4 && q.x < x + w + 4 && y < q.y + h + 4 && q.y < y + h + 4) cost += 2000; if (cuts(line, q.line)) cost += 60; }
        if (!best || cost < best.cost) best = { cost, n, x, y, w, h, nw, line };
      }
      put.push(best);
    });
    return put;
  }
  // o: {target, teams, needles: [{id, pos, label, color, i, delay, pts, ptsAt}], cover: 'on'|'off'|seconds until it opens, mine (draggable), live (needles still moving), big (letters for a small screen)}
  function dial(o) {
    const tight = !(o.needles || []).some(n => n.label); // no names round the rim: no room kept for them
    const bands = o.target == null ? '' : (o.teams ? [[12, 'b2'], [7, 'b3'], [2, 'b4']] : [[20, 'b1'], [10, 'b2'], [5, 'b3'], [.6, 'b4']]).map(([w, c]) => sector(o.target - w, o.target + w, c)).join('');
    const nums = o.target == null || !o.teams ? '' : [[-9.5, 2], [-4.5, 3], [0, 4], [4.5, 3], [9.5, 2]].filter(([d]) => o.target + d >= 0 && o.target + d <= 100).map(([d, n]) => { const [x, y] = at(o.target + d, R - 16); return `<text class=wn x=${x} y=${y}>${n}</text>`; }).join('');
    const ticks = Array.from({ length: 21 }, (_, i) => { const [a, b] = at(i * 5, R), [c, d] = at(i * 5, R - (i % 5 ? 6 : 12)); return `<path class=tk d="M${a} ${b}L${c} ${d}"/>`; }).join('');
    const cov = o.cover === 'on' ? 'wlcov' : typeof o.cover === 'number' ? 'wlcov open' : 'wlcov off';
    const named = (o.needles || []).filter(n => n.label), crowd = named.length > 0, f = o.big ? 18 : 16, put = crowd ? plates(named, f) : [];
    const an = (n, s) => s == null ? '' : `animation:wlpop .35s ${s.toFixed(2)}s both`;
    const tags = !crowd ? '' : put.map(q => `<path class=wlld data-k="d-${q.n.id}" style="stroke:${q.n.color};${an(q.n, q.n.delay)}" d="M${q.line.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L')}"/>`).join('') + put.map(q => `<g class="wlpl ${q.n.cls || ''}" data-k="t-${q.n.id}" style="${an(q.n, q.n.delay)}"><rect x=${q.x.toFixed(1)} y=${q.y.toFixed(1)} width=${q.nw.toFixed(1)} height=${q.h} style="stroke:${q.n.color}"/><text x=${(q.x + q.nw / 2).toFixed(1)} y=${(q.y + q.h / 2).toFixed(1)} style="font-size:${f}px">${esc(q.n.label)}</text>${q.n.pts != null ? `<g class=wlpt style="${an(q.n, q.n.ptsAt)}"><rect x=${(q.x + q.nw).toFixed(1)} y=${q.y.toFixed(1)} width=${(q.w - q.nw).toFixed(1)} height=${q.h} /><text x=${(q.x + (q.nw + q.w) / 2).toFixed(1)} y=${(q.y + q.h / 2).toFixed(1)} style="font-size:${f}px">+${q.n.pts}</text></g>` : ''}</g>`).join('');
    const top = o.live ? (named.length > CROWD ? Y0 - 2 : -16) : Math.min(34, ...put.map(q => q.y - 3)), half = o.live ? CX - X0 : Math.max(R + 14, ...put.map(q => Math.max(CX - q.x, q.x + q.w - CX))), vb = crowd ? `${(CX - half - 2).toFixed(0)} ${top.toFixed(0)} ${(half * 2 + 4).toFixed(0)} ${(242 - top).toFixed(0)}` : `0 ${tight ? 34 : 0} 440 ${tight ? 208 : 242}`;
    const needles = (o.needles || []).map(n => `<g class="wlnd ${n.cls || ''}" data-k="n-${n.id}" style="--r:${deg(n.pos)}deg;--c:${n.color}${n.delay != null ? `;animation:wlland .5s ${n.delay.toFixed(2)}s both cubic-bezier(.3,1.5,.6,1)` : ''}"><path d="M${CX} ${CY}V${CY - (n.label ? R + 8 : R - 4)}"/></g>`).join('');
    return `<svg class="wldial${o.mine ? ' mine' : ''}" data-k=dial viewBox="${vb}" ${o.mine ? `data-dial tabindex=0 role=slider aria-label="Your guess" aria-valuemin=0 aria-valuemax=100 aria-valuenow=${o.pos}` : 'role=img aria-label="Dial"'}><defs><clipPath id=wlhalf><rect x=0 y=0 width=440 height=${CY} /></clipPath></defs>
      <path class=rim d="M${CX - R - 8} ${CY}A${R + 8} ${R + 8} 0 0 1 ${CX + R + 8} ${CY}Z"/>${sector(0, 100, 'face')}${bands}${nums}
      <g clip-path="url(#wlhalf)"><g class="${cov}"${typeof o.cover === 'number' ? ` style="animation-delay:${o.cover.toFixed(2)}s"` : ''}><path class=cv d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/><path class=cs d="M${CX - 120} ${CY}A120 120 0 0 1 ${CX + 120} ${CY}M${CX - 70} ${CY}A70 70 0 0 1 ${CX + 70} ${CY}"/></g></g>${ticks}${needles}<circle class=hub cx=${CX} cy=${CY} r=16 />${tags}</svg>`;
  }
  // o.told: the target as a number, o.toldAt seconds from now. o.fit: something to tap comes under the dial, so on a phone it leaves room for that
  const ends = (s, o) => s ? `<div class=wlends data-k=ends><span>${esc(s[0])}</span>${o.told != null ? `<b class=wltg style="animation:wlpop .4s ${o.toldAt.toFixed(2)}s both">Target ${o.told}</b>` : ''}<span>${esc(s[1])}</span></div>` : '';
  const face = (o, s) => `<div class="wlface${o.fit ? ' wlfit' : ''}" data-k=face>${dial(o)}${ends(s, o)}</div>`;

  // ---- this page's own dial
  const L = { key: '', pos: 50, drag: false, sent: 0, t: null, mineAt: 0, rkey: '', r0: 0 };
  const canAim = c => c.d.phase === 'guessing' && (c.d.opts.mode === 'teams' ? c.team(c.id) === c.d.turn && c.id !== c.d.giver && c.inGame : !!c.my && !c.my.giver && !c.my.locked);
  function sendPos() { clearTimeout(L.t); const go = () => { L.t = null; L.sent = Date.now(); if (L.c && canAim(L.c)) L.c.send('move', { pos: L.pos }); }, wait = 120 - (Date.now() - L.sent); if (wait <= 0) go(); else L.t = setTimeout(go, wait); }
  function setPos(p, now) { p = Math.max(0, Math.min(100, Math.round(p))); L.mineAt = Date.now(); if (p !== L.pos) { L.pos = p; GAME_UI.wavelength.redraw(L.c.S); sendPos(); } else if (now) sendPos(); }
  function wire(el, c) {
    L.c = c; const s = el.querySelector('[data-dial]'); if (!s || s._w) return; s._w = true;
    const pos = e => { const b = s.getBoundingClientRect(), k = 440 / b.width, x = (e.clientX - b.left) * k - CX, y = CY - s.viewBox.baseVal.y - (e.clientY - b.top) * k; return y <= 0 ? (x < 0 ? 0 : 100) : 100 * (1 - Math.atan2(y, x) / Math.PI); };
    const on = () => s.hasAttribute('data-dial');
    s.onpointerdown = e => { if (!on()) return; e.preventDefault(); s.focus({ preventScroll: true }); L.drag = true; try { s.setPointerCapture(e.pointerId); } catch {} setPos(pos(e), true); };
    s.onpointermove = e => { if (L.drag && on()) setPos(pos(e)); };
    s.onpointerup = s.onpointercancel = () => { L.drag = false; };
    s.onkeydown = e => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -10, PageUp: 10 }[e.key]; if (!on() || !d && e.key !== 'Home' && e.key !== 'End') return; e.preventDefault(); setPos(e.key === 'Home' ? 0 : e.key === 'End' ? 100 : L.pos + d); };
  }

  // ---- the reveal: needles land one by one, then the average, a pause, the cover swings off, and the points appear (about 8 s, the same moment on
  // every screen: timed from the server's clock). Worked out once per round, so a redraw doesn't start it again.
  function timing(c) {
    const r = c.d.found || c.d.last, k = [c.t.t, c.t.match, r.round].join();
    if (L.rkey !== k) { L.rkey = k; L.r0 = c.d.phase === 'reveal' && c.d.endsAt ? Math.max(0, 9 - (c.d.endsAt - K.now()) / 1000) : 99; }
    return { r, at: s => s - L.r0 };
  }
  const color = (c, id) => COL[Math.max(0, c.seats.findIndex(s => s.bgaId === id)) % COL.length];
  function revealDial(c) {
    const { r, at } = timing(c), needles = [];
    if (r.got) needles.push({ id: 'team', pos: r.dial, color: c.teamColor(r.team), cls: 'team', delay: at(.3) });
    else { const l = Object.entries(r.guesses).sort((a, b) => a[1] - b[1]), step = Math.min(.5, 2.6 / Math.max(1, l.length)); l.forEach(([id, pos], i) => needles.push({ id, pos, label: short(c.name(id)), color: color(c, id), i, delay: at(.3 + i * step), ...(c.room || l.length <= CROWD ? {} : { pts: r.scores.guessers[id].total, ptsAt: at(6.6) }) }));
      if (r.scores.avg != null) needles.push({ id: 'avg', pos: r.scores.avg, color: '#fff', cls: 'avg', delay: at(3.5) }); }
    return face({ target: r.target, teams: !!r.got, needles, cover: at(4.8), big: c.room, told: r.target, toldAt: at(6.2) }, r.spectrum);
  }
  const later = (s, html, k) => `<div class=wllate data-k="${k}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
  function points(c) {
    const { r, at } = timing(c), all = c.room && c.d.phase === 'scores' ? c.d.totals : null, row = (id, n, why) => `<div class="${id === c.id ? 'me' : ''}" data-k="r${esc(id)}"><b>${c.n(id)}</b>${c.room ? `<span class=gkh>${why}</span>` : ''}${n == null ? '' : `<i class=d>+${n}</i>`}${all ? `<i class=wltt>${all[id] || 0}</i>` : ''}</div>`;
    if (r.got) { const o = r.team === 'red' ? 'blue' : 'red'; return later(at(6.6), `<div class=gkscore><div><b class=wltm style="--c:${c.teamColor(r.team)}">${esc(c.teamName(r.team))}</b><span class=gkh>${r.got[r.team] === 4 ? 'Bullseye!' : r.got[r.team] ? 'On target' : 'Missed'}</span><i class=d>+${r.got[r.team]}</i></div>
      <div><b class=wltm style="--c:${c.teamColor(o)}">${esc(c.teamName(o))}</b><span class=gkh>${r.side ? 'said ' + r.side + (r.right ? ', and were right' : '') : 'made no call'}</span><i class=d>+${r.got[o]}</i></div></div>`, 'pts'); }
    const g = Object.entries(r.scores.guessers).sort((a, b) => b[1].total - a[1].total), s = r.scores.giver;
    if (!c.room && g.length > CROWD) return later(at(6.6), `<div class=wlgv>${c.n(r.giver)} gave the clue <b>+${s.total}</b></div>`, 'pts'); // the others' points are on their plates
    const rows = [...g.map(([id, x]) => [id, x.total, `guessed ${r.guesses[id]}${x.own === 4 ? ', bullseye' : ''}${x.bonus ? ` · ${x.own} + ${x.bonus} for the average` : ''}`]), [r.giver, s.total, `gave the clue${s.together ? ` · ${s.sum} + ${s.together} for close guesses` : ''}`]];
    if (all) { for (const id in all) if (!rows.some(x => x[0] === id)) rows.push([id, null, 'not in this round']); rows.sort((a, b) => (all[b[0]] || 0) - (all[a[0]] || 0)); } // between rounds one list does it: this round's points and the total
    return later(at(6.6), `<div class=gkscore>${rows.map(x => row(...x)).join('')}</div>${c.room && r.scores.avg != null ? `<p class=gkh>The dashed line is the average of all guesses: ${r.scores.avg}.</p>` : ''}`, 'pts');
  }
  const gained = c => { const r = c.d.last; if (!r) return {}; return r.got || { ...Object.fromEntries(Object.entries(r.scores.guessers).map(([id, x]) => [id, x.total])), [r.giver]: r.scores.giver.total }; };
  const revealHead = c => { const { r } = timing(c); return `<div class="gkc gkh" data-k=rh>${c.n(r.giver)}'s clue</div><div class="gkbig gkc" data-k=clue>“${esc(r.clue)}”</div>`; };

  // where the dial stands while people guess, for whoever is looking
  function guessDial(c) {
    const d = c.d, tm = d.opts.mode === 'teams', giver = c.my && c.my.giver, aim = c.room && canAim(c), needles = [];
    if (aim) {
      const k = [c.t.t, c.t.match, d.round].join(); if (L.key !== k) { L.key = k; L.pos = tm ? d.dial : c.my.pos; L.mineAt = 0; }
      if (tm && !L.drag && Date.now() - L.mineAt > 1000) L.pos = d.dial;
    }
    if (tm) needles.push({ id: 'team', pos: aim ? L.pos : d.dial, color: c.teamColor(d.turn), cls: 'team' });
    else if (giver) Object.entries(c.my.guesses || {}).forEach(([id, x], i) => needles.push({ id, pos: x.pos, label: short(c.name(id)) + (x.locked ? ' ✓' : ''), color: color(c, id), i, cls: x.moved || x.locked ? '' : 'idle' }));
    else if (c.room && c.my) needles.push({ id: 'me', pos: aim ? L.pos : c.my.pos, color: '#ffd23f', cls: 'team' });
    return face({ target: giver ? c.my.target : null, teams: tm, needles, cover: giver ? 'off' : 'on', mine: aim, fit: aim, pos: L.pos, live: true, big: c.room }, d.spectrum);
  }
  const giverLine = (c, x) => `<div class="gkc gkh" data-k=who>${x}</div>`;
  const lockedLine = c => `<div class="gkppl gkc" data-k=lk>${c.d.guessers.map(id => `<span class="${c.d.locked.includes(id) ? 'wlok' : ''}" data-k="l${esc(id)}">${c.d.locked.includes(id) ? '✓ ' : ''}${c.n(id)}</span>`).join('')}</div>`;
  const teamTag = (c, k) => `<b class=wltm style="--c:${c.teamColor(k)}">${esc(c.teamName(k))}</b>`;
  const sideLine = c => { const o = c.d.turn === 'red' ? 'blue' : 'red', v = Object.entries(c.d.sides); return `<div class="gkppl gkc" data-k=sv>${c.ids.filter(i => c.team(i) === o).map(i => { const x = v.find(y => y[0] === i); return `<span class="${x ? 'wlok' : ''}">${c.n(i)}${x ? x[1] === 'left' ? ' ◀' : ' ▶' : '…'}</span>`; }).join('')}</div>`; };

  // 'Round 2 of 8' when the end is known: this round and the clues still owed
  const roundOf = c => { const d = c.d, o = d.opts, left = o.mode === 'solo' && o.goal === 'clues' ? c.ids.reduce((n, id) => n + Math.max(0, o.clues - ((d.turns || {})[id] || 0)), 0) : null;
    return `Round ${d.round}${left != null ? ' of ' + (d.round + left) : ''}`; };
  // teams: one says 'here', a second one agrees. Turning the dial after that asks everyone again
  const agreed = c => c.d.agreed || [], asked = c => agreed(c).length > 0 && L.pos === c.d.dial;
  const lockBtn = c => { if (c.d.opts.mode !== 'teams') return c.btn('Lock in', 'lock', { pos: L.pos }, 'pri big');
    return asked(c) && agreed(c).includes(c.id) ? c.btn('Take it back', 'unlock', null, 'big') : c.btn(asked(c) ? 'Agree: lock it in' : c.d.need === 1 ? 'Lock in for the team' : 'Lock it here?', 'lock', { pos: L.pos }, 'big ' + (asked(c) ? 'green' : 'pri')); };
  const agreeLine = c => { const who = agreed(c).filter(id => id !== c.id); return `<p class="gkh gkc" data-k=ag>${!asked(c) ? c.d.need === 1 ? 'You\'re turning the dial for your team.' : 'Talk it over: your whole team moves the same dial. Two of you have to agree before it locks.' : agreed(c).includes(c.id) ? 'Waiting for a teammate to agree. Turning the dial starts again.' : `<b>${c.names(who)}</b> would lock it here. Agree, or turn the dial.`}</p>`; };
  const tossed = c => c.d.tossed ? `<p class="gkh gkc" data-k=ts>${c.d.tossed === c.id ? 'Your clue was thrown out. Here\'s a new one to try.' : `${c.n(c.d.tossed)}'s clue was thrown out. Nobody scores for it.`}</p>` : '';
  function main(c) {
    const d = c.d, tm = d.opts.mode === 'teams', giver = d.giver === c.id && c.inGame, clock = d.endsAt && d.phase !== 'reveal' ? c.clock(d.endsAt) : '';
    const says = d.phase === 'guessing' || d.phase === 'side' ? `<span class="gkh wlwho">${c.n(d.giver)}'s clue</span>` : '';
    const head = `<div class=gkrow data-k=hd><span class=pill>${roundOf(c)}</span>${tm ? '' : says}${tm ? teamTag(c, d.turn) + '<span class=gkh>' + (d.phase === 'scores' ? 'is up next' : 'has the dial') + '</span>' : ''}<span style="flex:1"></span>${clock && d.phase !== 'scores' ? clock : ''}</div>`;
    let h = head;
    if (d.phase === 'cluing') {
      h += tossed(c);
      if (giver && c.my && !c.my.spectrum) h += `<h3>You're the clue giver. Pick a spectrum:</h3>${c.my.options.map((s, i) => c.btn(`${esc(s[0])} ↔ ${esc(s[1])}`, 'pick', { i }, 'big')).join('')}`;
      else if (giver && c.my) h += `<p class="gkc">Only you see the target. Give a clue for it.</p>${face({ target: c.my.target, teams: tm, cover: 'off', fit: true }, c.my.spectrum)}<form class=wlact data-m=clue data-k=cf><input class=field name=clue maxlength=120 placeholder="Your clue" autocomplete=off required><button class="btn pri">Give the clue</button></form>`;
      else h += `<div class="gkbig gkc" data-k=think>${c.n(d.giver)} is thinking of a clue<span class=dots></span></div>${face({ cover: 'on' }, null)}`;
    } else if (d.phase === 'guessing') {
      const aim = canAim(c);
      h += (tm ? giverLine(c, `${c.n(d.giver)}'s clue`) : '') + `<div class="gkbig gkc" data-k=clue>“${esc(d.clue)}”</div>${guessDial(c)}`;
      if (aim) h += `<div class="gkrow gkc wlact" data-k=aim><button type=button class="btn" data-step=-1 aria-label="One left">−1</button><b class=wlnum>${L.pos}</b><button type=button class="btn" data-step=1 aria-label="One right">+1</button>${lockBtn(c)}</div>${tm ? agreeLine(c) : ''}`;
      else if (giver) h += `<p class="gkh gkc" data-k=gv>${tm ? 'You can see their dial move.' : 'You can see everyone\'s dial.'} Keep a straight face!</p>` + K.fixClue(d.clue, 120);
      else if (tm && c.inGame) h += `<p class="gkh gkc">${c.team(c.id) === d.turn ? '' : 'When they lock in, your team says if the target is left or right of the needle.'}</p>`;
      else if (!tm && c.my && c.my.locked) h += `<div class="gkrow gkc wlact" data-k=un><span>Locked in at <b>${c.my.pos}</b></span>${c.btn('Change it', 'unlock', null, 'sm')}</div>`;
      else if (!tm && c.inGame) h += '<p class="gkc" data-k=late><b>You\'re in from the next round.</b></p>';
      if (!giver) h += K.fixed(d);
      if (!tm) h += lockedLine(c);
    } else if (d.phase === 'side') {
      h += giverLine(c, `${c.n(d.giver)}'s clue`) + `<div class="gkbig gkc" data-k=clue>“${esc(d.clue)}”</div>${guessDial(c)}`;
      h += c.inGame && c.team(c.id) !== d.turn ? `<h3 class=gkc>Is the real target left or right of the needle?</h3><div class="gkrow gkc">${c.btn('◀ Left', 'side', { side: 'left' }, 'big ' + (d.sides[c.id] === 'left' ? 'pri' : ''))}${c.btn('Right ▶', 'side', { side: 'right' }, 'big ' + (d.sides[c.id] === 'right' ? 'pri' : ''))}</div>` : `<p class="gkc">The other team is calling left or right…</p>`;
      h += sideLine(c);
    } else if (d.phase === 'reveal') h += revealHead(c) + revealDial(c) + points(c);
    else {
      if (d.last) h += revealHead(c) + revealDial(c) + points(c) + (tm ? `<h3 data-k=sh>Scores</h3>${K.scores(c, d.totals, gained(c))}` : ''); else h += '<p>That round was dropped. Nobody scores.</p>';
      h += c.host ? `<div class="gkrow wlact" data-k=nx>${c.btn('Next round', 'next', null, 'pri big', d.short ? 'disabled' : '')}${d.endsAt ? `<span class=gkh>or by itself in ${c.clock(d.endsAt)}</span>` : ''}</div>` : `<p class=gkh>${d.endsAt ? 'Next round in ' + c.clock(d.endsAt) : 'Waiting for a host to start the next round.'}</p>`;
      if (d.short) h += `<p class=gkh>${esc(d.short)}.</p>`;
    }
    return h;
  }
  const tbar = c => { const d = c.d; if (!d.totals || !Object.keys(d.totals).length) return ''; if (d.opts.mode === 'teams') return `<div class=wltot data-k=tot>${['red', 'blue'].map(k => `<span style="--c:${c.teamColor(k)}">${esc(c.teamName(k))} <b>${d.totals[k]}</b></span>`).join('')}<small>First to ${d.opts.to}</small></div>`;
    return `<div class=wltot data-k=tot>${Object.entries(d.totals).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => `<span style="--c:${color(c, id)}">${c.n(id)} <b>${n}</b></span>`).join('')}</div>`; };
  function board(c) {
    const d = c.d, tm = d.opts.mode === 'teams', clock = d.endsAt && (d.phase === 'guessing' || d.phase === 'side') ? ` <span class=wlclk>${c.clock(d.endsAt)}</span>` : '';
    let h = '';
    if (d.phase === 'cluing') h = `<div class=wlhd data-k=hd>${c.n(d.giver)} is ${c.my ? 'thinking of a clue' : 'getting a clue ready'}<span class=dots></span></div>${face({ target: c.my ? c.my.target : null, teams: tm, cover: c.my ? 'off' : 'on' }, c.my && c.my.spectrum)}`;
    else if (d.phase === 'guessing' || d.phase === 'side') h = `<div class=wlhd data-k=hd>“${esc(d.clue)}”${clock}</div>${guessDial(c)}${d.phase === 'side' ? `<div class=gkh>Is the target left or right of that?</div>${sideLine(c)}` : tm ? '' : lockedLine(c)}`;
    else if (d.phase === 'reveal') h = `<div class=wlhd data-k=hd>“${esc(d.found.clue)}”</div><div class=wlrv data-k=rv>${revealDial(c)}${points(c)}</div>`;
    else h = d.last ? `<div class=wlhd data-k=hd>“${esc(d.last.clue)}”</div><div class=wlrv data-k=rv>${revealDial(c)}${points(c)}</div>` : `<div class=wlhd>Waiting for players…</div>`;
    return h + (tm ? tbar(c) : ''); // for themselves: everyone's points are on their camera
  }
  K.play({
    kind: 'wavelength', name: 'Wavelength', teams: { red: { name: 'Red team', color: '#e0463c' }, blue: { name: 'Blue team', color: '#3f7fe0' } },
    pitch: 'One player sees where the target is on the dial and gives a clue. Everyone else turns the dial to where they think it was.',
    look: { gnd: '#f07f5e', ink: '#2a1040', dim: '#6a2340', bg2: '#ffe3cf', bg3: '#f9b594', line: '#d9603f', frame: '#ffe3cf', accent: '#3a1a5e', on: '#ffe3cf', green: '#0f6b62', red: '#a3122d', font: ['Bowlby One', 'bowlby-one'], cw: .76,
      scene: K.scene((W, H) => { const y = H * (H > W ? .8 : .99), m = Math.max(W, H) * 1.1; return `<path fill="#f07f5e" d="M0 0H${W}V${H}H0z"/>` + [1, .86, .72, .58, .44].map((k, i) => `<circle cx=${W / 2} cy=${y} r=${m * k} fill="${['#ee7655', '#f1886a', '#ee7a5a', '#f39277', '#f07f5e'][i]}"/>`).join(''); }) },
    tour: c => {
      const D = K.demo, arc = (a, b, r, col) => { const p = v => { const t = Math.PI * (1 - v / 100); return `${(160 + r * Math.cos(t)).toFixed(1)} ${(150 - r * Math.sin(t)).toFixed(1)}`; }; return `<path fill="${col}" d="M160 150L${p(a)}A${r} ${r} 0 0 1 ${p(b)}Z"/>`; };
      const dial = (target, needles, l = 'Cold', r = 'Hot') => `<svg class=big viewBox="0 0 320 186" aria-hidden=true>${arc(0, 100, 138, '#2a1040')}${target ? arc(52, 92, 132, '#f9b594') + arc(62, 82, 132, '#ffd23f') + arc(67, 77, 132, '#fff') : ''}${needles.map(([v, col]) => { const t = Math.PI * (1 - v / 100); return `<path stroke="${col}" stroke-width=6 stroke-linecap=round d="M160 150L${160 + 122 * Math.cos(t)} ${150 - 122 * Math.sin(t)}"/>`; }).join('')}<circle cx=160 cy=150 r=15 fill="#f07f5e"/><g font-size=19 font-weight=800 fill="#2a1040"><text x=22 y=178>${l}</text><text x=298 y=178 text-anchor=end>${r}</text></g></svg>`;
      const teams = c.d.opts && c.d.opts.mode === 'teams';
      return [[dial(true, []), 'One player sees the target', 'The clue giver sees where the target is on a dial between two opposites, like Cold and Hot. Nobody else does.'],
        [D.talk('Which clue sits right there?', ['“A cup of coffee”', 1]), 'They give one clue', 'Something that belongs at exactly that spot: here fairly hot, but not the hottest thing there is.'],
        teams ? [dial(false, [[69, '#ffd23f']]), 'Their team turns one dial', 'The clue giver\'s team shares a dial. Talk it over, turn it to where the clue belongs. When two of you agree, it locks.'] : [dial(false, [[69, '#ffd23f']]), 'You turn your dial', 'Drag it to where you think the clue belongs, then tap Lock in. You can change it until everyone has locked in.'],
        teams ? [D.keys('◀ Left', 'Right ▶'), 'The other team: left or right?', 'They say on which side of the needle the target is. Right is worth 1 point.'] : null,
        teams ? [dial(true, [[69, '#d5341f']]), 'Closer is better', 'Your team gets 4, 3 or 2 points for landing in the target\'s wedges. First to the number set at the start wins.']
          : [D.pts(['Exact hit', 4], ['Within 5', 3], ['Within 10', 2], ['Within 20', 1]), 'Closer is better', 'The average of all guesses scores too, for every guesser. The clue giver gets what your own guesses scored, so a good clue pays off for everyone. Playing in two teams? See the rules on the next page.']].filter(Boolean);
    },
    rules: ['One player is the clue giver. They see a hidden target on a dial from 0 to 100 between two opposites, like Cold ↔ Hot, and give one clue that sits right there.', 'Everyone else turns their dial to where they think the clue belongs, and locks it in. You can change it until everyone has. A clue giver who made a typo can fix the clue, or throw it out and get a new one.',
      '<b>Everyone for themselves:</b> 4 points for an exact hit, 3 within 5, 2 within 10, 1 within 20. The average of all guesses scores the same way for every guesser. The clue giver gets everything the guessers scored with their own guesses (not the average), plus up to 5 when the guesses are close together.',
      '<b>Two teams:</b> the clue giver\'s team shares one dial, which locks when two of them agree (or one, if only one is guessing), and scores 4, 3 or 2 for landing in the target\'s wedges. The other team then says whether the target is left or right of the needle, for 1 point. First to 10 wins; the team that goes second starts with 1. A team that scores 4 and is still behind goes again.'],
    css: `.wlface{width:min(100%,620px);margin:0 auto}.wldial{display:block;width:100%;height:auto;overflow:visible}.wldial.mine{touch-action:none;cursor:grab;outline:0}.wldial.mine:focus-visible .rim{stroke:var(--amber)}
.wldial .rim{fill:#2a1040}.wldial .face{fill:#fff3df}.wldial .b1{fill:#ffe08a}.wldial .b2{fill:#ffc31f}.wldial .b3{fill:#ff7a3d}.wldial .b4{fill:#e0245e}.wldial .wn{fill:#2a1040;font:13px var(--disp);text-anchor:middle;dominant-baseline:middle}
.wldial .cv{fill:#4a2475}.wldial .cs{fill:none;stroke:#5c3190;stroke-width:14}.wldial .tk{stroke:#2a1040;stroke-width:1.5;opacity:.5}.wldial .hub{fill:#e0245e;stroke:#2a1040;stroke-width:5}
.wlcov{transform-origin:220px 220px;transition:transform .9s cubic-bezier(.5,0,.3,1)}.wlcov.off{transform:rotate(180deg)}.wlcov.open{animation:wlopen 1.6s both cubic-bezier(.7,0,.2,1)}@keyframes wlopen{from{transform:none}18%{transform:rotate(-3deg)}to{transform:rotate(180deg)}}
.wlnd{transform-origin:220px 220px;transform:rotate(var(--r));transition:transform .12s linear}.wlnd path{stroke:var(--c);stroke-width:4;stroke-linecap:round;filter:drop-shadow(0 1px 1px rgba(0,0,0,.7))}.wlnd.team path{stroke-width:7}.wlnd.avg path{stroke-dasharray:3 7}.wlnd.idle{opacity:.35}.wldial.mine .wlnd{transition:none}
@keyframes wlland{from{opacity:0;transform:rotate(calc(var(--r) - 40deg)) scaleY(.2)}to{opacity:1;transform:rotate(var(--r))}}
.wlld{fill:none;stroke-width:3;stroke-linecap:round}.wlpl rect{fill:#2a1040;stroke-width:2.5}.wlpl text{fill:#fff3df;font-weight:800;font-family:var(--font);text-anchor:middle;dominant-baseline:central}.wlpl.idle{opacity:.5}.wlpl .wlpt rect{fill:#ffc31f}.wlpl .wlpt text{fill:#2a1040}@keyframes wlpop{from{opacity:0}}.wlgv{font-size:1.9em;font-weight:700}.wlgv b{font:1.15em var(--disp);color:var(--gain,var(--green));margin-left:.3em}
.wlact{position:sticky;bottom:-8px;background:var(--gnd);padding:6px 0 8px;z-index:2}.wltg{flex:none;align-self:center;color:var(--accent,#3a1a5e);font:400 .85em/1.1 var(--disp);background:#ffc31f;padding:.25em .5em}.gkscore .wltt{min-width:1.6em;text-align:right}
#gmb .wltg{font-size:2em}#gmb.tall .wltg{font-size:1.4em}#gmb.tall .wlends{gap:.6em}#gmb.tall .wlends:has(.wltg) span{font-size:1.75em}
@media(max-width:820px){.gk-wavelength .gkp{gap:10px}.gkp .wlfit{width:max(190px,min(100%,(62dvh - 262px) * 2.1))}body.host .gkp .wlfit{width:max(190px,min(100%,(62dvh - 312px) * 2.1))}}
.wlends{display:flex;justify-content:space-between;gap:16px;font:clamp(16px,4cqw,24px)/1.05 var(--disp);margin-top:4px}.wlends span:last-child{text-align:right}.wlnum{font-size:34px;min-width:2.2em;text-align:center;font-variant-numeric:tabular-nums}.wlok{background:var(--green)!important;color:#fff}
.wltm{border-bottom:.22em solid var(--c)}.wllate{animation:wllate .6s both}@keyframes wllate{from{opacity:0;transform:translateY(12px)}}
#gmb .wlface{flex:1;min-height:0;width:100%;max-width:none;display:flex;flex-direction:column;align-items:center}#gmb .wldial{flex:1;min-height:0;width:100%;max-height:none}#gmb .wlends{flex:none;width:min(100%,46em);font-size:1em;align-items:baseline}#gmb .wlends span{font-size:2.5em;line-height:1.05}#gmb.tall .wlends span{font-size:2em}
.wlhd{font:3em/1.05 var(--disp);text-wrap:balance}.wlclk{margin-left:.5em;font:.9em var(--disp);color:var(--red)}.wlrv{flex:1;min-height:0;width:100%;display:flex;gap:1.5em;align-items:center}.wlrv .wllate{flex:0 0 26%}.tall .wlrv{flex-direction:column}.tall .wlrv .wllate{flex:none;width:100%}#gmb.tall .wlrv .gkscore{display:grid;grid-template-columns:1fr 1fr;gap:0 2em}#gmb .wlrv .gkscore .gkh{font-size:.8em}#gmb .wlrv .gkscore{font-size:1.55em}#gmb:not(.tall) .wlrv .wlface{height:100%}#gmb.tall .wlrv{gap:.8em}#gmb.tall .wlrv .gkscore{font-size:1.35em}#gmb.tall .wlrv .gkscore>div{padding:.2em 0}.wlrv .gkscore{min-width:0;width:100%;font-size:1.25em}
.wltot{display:flex;flex-wrap:wrap;gap:.6em 1.4em;justify-content:center;font-size:1.45em;font-weight:700;align-items:center}.wltot span::before{content:'';display:inline-block;width:.75em;height:.75em;background:var(--c);margin-right:.4em;border:.12em solid var(--ink)}.wltot b{font:1.15em var(--disp);margin-left:.15em}`,
    main, board,
    after(el, c) { if (c.room) { wire(el, c); el.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => setPos(L.pos + +b.dataset.step); }); } },
    live(el, o, c) { // a team's dial being turned
      const was = String(c.d.agreed || []); c.d.dial = o.dial; if (o.agreed) c.d.agreed = o.agreed; if (o.by === c.id) { if (was !== String(c.d.agreed || [])) GAME_UI.wavelength.redraw(c.S); return; }
      const n = el.querySelector('.wlnd.team'); if (n && !(c.room && canAim(c))) n.style.setProperty('--r', deg(o.dial) + 'deg'); else if (c.room) GAME_UI.wavelength.redraw(c.S);
    },
    hostTools: c => (c.d.phase === 'cluing' ? c.btn('Skip this clue giver', 'skip', null, 'sm ghost', 'data-sure="Skip?"') : ['guessing', 'side'].includes(c.d.phase) ? c.btn('Throw out this clue', 'scrap', null, 'sm ghost', 'data-sure="Sure? Nobody scores"') : '') + c.btn(c.d.opts.auto ? 'Next rounds: by themselves' : 'Next rounds: by hand', 'auto', { on: !c.d.opts.auto }, 'sm ghost'),
    status: c => ({ cluing: `${c.name(c.d.giver)} is thinking of a clue`, guessing: 'Guessing', side: 'Left or right?', reveal: 'The reveal…', scores: 'Scores' })[c.d.phase],
    turn: c => ({ cluing: 'Your turn: give a clue', guessing: 'Turn the dial and lock in', side: 'Left or right?' })[c.d.phase],
    tile: (c, id) => { const d = c.d, tot = d.totals && d.totals[id]; return { tags: [...(d.giver === id && d.phase !== 'scores' ? ['Clue giver'] : []), ...(d.opts.mode !== 'teams' && tot ? [tot + ' pts'] : [])], card: d.phase === 'guessing' && d.locked && d.locked.includes(id) ? { back: true, label: 'Locked', color: '#3a1a5e', ink: '#ffd23f' } : null }; },
    over: c => c.d.opts.mode === 'teams' && c.d.totals ? tbar(c) : '',
  });
})();
