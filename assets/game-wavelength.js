// Wavelength on the page (rules: play/wavelength.js, kit: assets/game-ui.js, guide: docs/GAMES.md). One dial drawing for the room and the overlay.
(function () {
  const K = GAME_KIT, esc = K.esc, CX = 220, CY = 220, R = 170;
  const at = (p, r) => { const a = Math.PI * (1 - p / 100); return [(CX + r * Math.cos(a)).toFixed(1), (CY - r * Math.sin(a)).toFixed(1)]; };
  const sector = (a, b, cls) => { a = Math.max(0, a); b = Math.min(100, b); const [x1, y1] = at(a, R), [x2, y2] = at(b, R); return `<path class="${cls}" d="M${CX} ${CY}L${x1} ${y1}A${R} ${R} 0 0 1 ${x2} ${y2}Z"/>`; };
  const deg = p => ((p - 50) * 1.8).toFixed(1);
  const COL = ['#f2b84b', '#5bd1c5', '#ff8fab', '#a6e36b', '#8fb6ff', '#ffa45c', '#d79bff', '#ffe27a', '#7ce0ff', '#ff7d6b', '#b8c4d6', '#7bf0a4'];
  const short = s => s.length > 9 ? s.slice(0, 8) + '…' : s;
  // o: {target, teams, needles: [{id, pos, label, color, i, delay}], cover: 'on'|'off'|seconds until it opens, mine (draggable)}
  function dial(o) {
    const tight = !(o.needles || []).some(n => n.label); // no names round the rim: no room kept for them
    const bands = o.target == null ? '' : (o.teams ? [[12, 'b2'], [7, 'b3'], [2, 'b4']] : [[20, 'b1'], [10, 'b2'], [5, 'b3'], [.6, 'b4']]).map(([w, c]) => sector(o.target - w, o.target + w, c)).join('');
    const nums = o.target == null || !o.teams ? '' : [[-9.5, 2], [-4.5, 3], [0, 4], [4.5, 3], [9.5, 2]].filter(([d]) => o.target + d >= 0 && o.target + d <= 100).map(([d, n]) => { const [x, y] = at(o.target + d, R - 16); return `<text class=wn x=${x} y=${y}>${n}</text>`; }).join('');
    const ticks = Array.from({ length: 21 }, (_, i) => { const [a, b] = at(i * 5, R), [c, d] = at(i * 5, R - (i % 5 ? 6 : 12)); return `<path class=tk d="M${a} ${b}L${c} ${d}"/>`; }).join('');
    const cov = o.cover === 'on' ? 'wlcov' : typeof o.cover === 'number' ? 'wlcov open' : 'wlcov off';
    const needles = (o.needles || []).map(n => { const tip = R + 12 + (n.i || 0) % 3 * 14;
      return `<g class="wlnd ${n.cls || ''}" data-k="n-${n.id}" style="--r:${deg(n.pos)}deg;--c:${n.color}${n.delay != null ? `;animation:wlland .5s ${n.delay.toFixed(2)}s both cubic-bezier(.3,1.5,.6,1)` : ''}"><path d="M${CX} ${CY}V${CY - (n.label ? tip - 6 : R - 4)}"/>${n.label ? `<text x=${CX} y=${CY - tip} style="transform:rotate(${-deg(n.pos)}deg);transform-origin:${CX}px ${CY - tip}px">${esc(n.label)}</text>` : ''}</g>`; }).join('');
    return `<svg class="wldial${o.mine ? ' mine' : ''}" data-k=dial viewBox="0 ${tight ? 34 : 0} 440 ${tight ? 208 : 242}" ${o.mine ? `data-dial tabindex=0 role=slider aria-label="Your guess" aria-valuemin=0 aria-valuemax=100 aria-valuenow=${o.pos}` : 'role=img aria-label="Dial"'}><defs><clipPath id=wlhalf><rect x=0 y=0 width=440 height=${CY} /></clipPath></defs>
      <path class=rim d="M${CX - R - 8} ${CY}A${R + 8} ${R + 8} 0 0 1 ${CX + R + 8} ${CY}Z"/>${sector(0, 100, 'face')}${bands}${nums}
      <g clip-path="url(#wlhalf)"><g class="${cov}"${typeof o.cover === 'number' ? ` style="animation-delay:${o.cover.toFixed(2)}s"` : ''}><path class=cv d="M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}Z"/><path class=cs d="M${CX - 120} ${CY}A120 120 0 0 1 ${CX + 120} ${CY}M${CX - 70} ${CY}A70 70 0 0 1 ${CX + 70} ${CY}"/></g></g>${ticks}${needles}<circle class=hub cx=${CX} cy=${CY} r=16 /></svg>`;
  }
  const ends = s => s ? `<div class=wlends data-k=ends><span>← ${esc(s[0])}</span><span>${esc(s[1])} →</span></div>` : '';
  const face = (o, s) => `<div class=wlface data-k=face>${dial(o)}${ends(s)}</div>`;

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
    else { const l = Object.entries(r.guesses).sort((a, b) => a[1] - b[1]), step = Math.min(.5, 2.6 / Math.max(1, l.length)); l.forEach(([id, pos], i) => needles.push({ id, pos, label: short(c.name(id)), color: color(c, id), i, delay: at(.3 + i * step) }));
      if (r.scores.avg != null) needles.push({ id: 'avg', pos: r.scores.avg, color: '#fff', cls: 'avg', delay: at(3.5) }); }
    return face({ target: r.target, teams: !!r.got, needles, cover: at(4.8) }, r.spectrum);
  }
  const later = (s, html, k) => `<div class=wllate data-k="${k}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
  function points(c) {
    const { r, at } = timing(c), row = (id, n, why) => `<div class="${id === c.id ? 'me' : ''}"><b>${c.n(id)}</b><span class=gkh>${why}</span><i class=d>+${n}</i></div>`;
    if (r.got) { const o = r.team === 'red' ? 'blue' : 'red'; return later(at(6.6), `<div class=gkscore><div><b style="color:${c.teamColor(r.team)}">${esc(c.teamName(r.team))}</b><span class=gkh>${r.got[r.team] === 4 ? 'Bullseye!' : r.got[r.team] ? 'On target' : 'Missed'}</span><i class=d>+${r.got[r.team]}</i></div>
      <div><b style="color:${c.teamColor(o)}">${esc(c.teamName(o))}</b><span class=gkh>${r.side ? 'said ' + r.side + (r.right ? ', and were right' : '') : 'made no call'}</span><i class=d>+${r.got[o]}</i></div></div>`, 'pts'); }
    const g = Object.entries(r.scores.guessers).sort((a, b) => b[1].total - a[1].total), s = r.scores.giver;
    return later(at(6.6), `<div class=gkscore>${g.map(([id, x]) => row(id, x.total, `${r.guesses[id]} · ${x.own === 4 ? 'bullseye' : x.own + ' own'}${x.bonus ? ' + ' + x.bonus + ' group' : ''}`)).join('')}${row(r.giver, s.total, `clue giver${s.together ? ' · +' + s.together + ' for guesses close together' : ''}`)}</div>`, 'pts');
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
    else if (c.room && c.my) needles.push({ id: 'me', pos: aim ? L.pos : c.my.pos, color: '#f2b84b', cls: 'team' });
    return face({ target: giver ? c.my.target : null, teams: tm, needles, cover: giver ? 'off' : 'on', mine: aim, pos: L.pos }, d.spectrum);
  }
  const giverLine = (c, x) => `<div class="gkc gkh" data-k=who>${x}</div>`;
  const lockedLine = c => `<div class="gkppl gkc" data-k=lk>${c.d.guessers.map(id => `<span class="${c.d.locked.includes(id) ? 'wlok' : ''}" data-k="l${esc(id)}">${c.d.locked.includes(id) ? '🔒 ' : ''}${c.n(id)}</span>`).join('')}</div>`;
  const teamTag = (c, k) => `<b style="color:${c.teamColor(k)}">${esc(c.teamName(k))}</b>`;
  const sideLine = c => { const o = c.d.turn === 'red' ? 'blue' : 'red', v = Object.entries(c.d.sides); return `<div class="gkppl gkc" data-k=sv>${c.ids.filter(i => c.team(i) === o).map(i => { const x = v.find(y => y[0] === i); return `<span class="${x ? 'wlok' : ''}">${c.n(i)}${x ? x[1] === 'left' ? ' ◀' : ' ▶' : '…'}</span>`; }).join('')}</div>`; };

  function main(c) {
    const d = c.d, tm = d.opts.mode === 'teams', giver = d.giver === c.id && c.inGame, clock = d.endsAt && d.phase !== 'reveal' ? c.clock(d.endsAt) : '';
    const head = `<div class=gkrow data-k=hd><span class=pill>Round ${d.round}</span>${tm ? teamTag(c, d.turn) + '<span class=gkh>' + (d.phase === 'scores' ? 'is up next' : 'has the dial') + '</span>' : ''}<span style="flex:1"></span>${clock && d.phase !== 'scores' ? '⏱ ' + clock : ''}</div>`;
    let h = head;
    if (d.phase === 'cluing') {
      if (giver && c.my && !c.my.spectrum) h += `<h3>You're the clue giver. Pick a spectrum:</h3>${c.my.options.map((s, i) => c.btn(`${esc(s[0])} ↔ ${esc(s[1])}`, 'pick', { i }, 'big')).join('')}`;
      else if (giver && c.my) h += `<p class="gkc">Only you can see the target. Give a clue that sits right there.</p>${face({ target: c.my.target, teams: tm, cover: 'off' }, c.my.spectrum)}<form data-m=clue data-k=cf><input class=field name=clue maxlength=120 placeholder="Your clue" autocomplete=off required><button class="btn pri">Give the clue</button></form>`;
      else h += `<div class="gkbig gkc" data-k=think>${c.n(d.giver)} is thinking of a clue<span class=dots></span></div>${face({ cover: 'on' }, null)}`;
    } else if (d.phase === 'guessing') {
      const aim = canAim(c);
      h += giverLine(c, `${c.n(d.giver)}'s clue`) + `<div class="gkbig gkc" data-k=clue>“${esc(d.clue)}”</div>${guessDial(c)}`;
      if (aim) h += `<div class="gkrow gkc" data-k=aim><button type=button class="btn" data-step=-1 aria-label="One left">−1</button><b class=wlnum>${L.pos}</b><button type=button class="btn" data-step=1 aria-label="One right">+1</button>${c.btn(tm ? 'Lock in for the team' : 'Lock in', 'lock', { pos: L.pos }, 'pri big')}</div>${tm ? '<p class="gkh gkc">Talk it over: your whole team moves the same dial.</p>' : ''}`;
      else if (giver) h += '<p class="gkh gkc">You can see everyone\'s dial. Keep a straight face!</p>';
      else if (tm && c.inGame) h += `<p class="gkh gkc">${c.team(c.id) === d.turn ? '' : 'When they lock in, your team says if the target is left or right of the needle.'}</p>`;
      if (!tm) h += lockedLine(c);
    } else if (d.phase === 'side') {
      h += giverLine(c, `${c.n(d.giver)}'s clue`) + `<div class="gkbig gkc" data-k=clue>“${esc(d.clue)}”</div>${guessDial(c)}`;
      h += c.inGame && c.team(c.id) !== d.turn ? `<h3 class=gkc>Is the real target left or right of the needle?</h3><div class="gkrow gkc">${c.btn('◀ Left', 'side', { side: 'left' }, 'big ' + (d.sides[c.id] === 'left' ? 'pri' : ''))}${c.btn('Right ▶', 'side', { side: 'right' }, 'big ' + (d.sides[c.id] === 'right' ? 'pri' : ''))}</div>` : `<p class="gkc">The other team is calling left or right…</p>`;
      h += sideLine(c);
    } else if (d.phase === 'reveal') h += revealHead(c) + revealDial(c) + points(c);
    else {
      if (d.last) h += revealHead(c) + revealDial(c) + points(c) + `<h3 data-k=sh>Scores</h3>${K.scores(c, d.totals, gained(c))}`; else h += '<p>That round was dropped. Nobody scores.</p>';
      h += c.host ? `<div class=gkrow data-k=nx>${c.btn('Next round', 'next', null, 'pri big', d.short ? 'disabled' : '')}${d.endsAt ? `<span class=gkh>or by itself in ${c.clock(d.endsAt)}</span>` : ''}</div>` : `<p class=gkh>${d.endsAt ? 'Next round in ' + c.clock(d.endsAt) : 'Waiting for a host to start the next round.'}</p>`;
      if (d.short) h += `<p class=gkh>${esc(d.short)}.</p>`;
    }
    return h;
  }
  const tbar = c => { const d = c.d; if (!d.totals || !Object.keys(d.totals).length) return ''; if (d.opts.mode === 'teams') return `<div class=wltot data-k=tot>${['red', 'blue'].map(k => `<span style="--c:${c.teamColor(k)}">${esc(c.teamName(k))} <b>${d.totals[k]}</b></span>`).join('')}<small>first to ${d.opts.to}</small></div>`;
    return `<div class=wltot data-k=tot>${Object.entries(d.totals).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([id, n]) => `<span style="--c:${color(c, id)}">${c.n(id)} <b>${n}</b></span>`).join('')}</div>`; };
  function board(c) {
    const d = c.d, tm = d.opts.mode === 'teams', clock = d.endsAt && (d.phase === 'guessing' || d.phase === 'side') ? ` <span class=wlclk>${c.clock(d.endsAt)}</span>` : '';
    let h = '';
    if (d.phase === 'cluing') h = `<div class=wlhd data-k=hd>${c.n(d.giver)} is ${c.my ? 'thinking of a clue' : 'getting a clue ready'}<span class=dots></span></div>${face({ target: c.my ? c.my.target : null, teams: tm, cover: c.my ? 'off' : 'on' }, c.my && c.my.spectrum)}`;
    else if (d.phase === 'guessing' || d.phase === 'side') h = `<div class=wlhd data-k=hd>“${esc(d.clue)}”${clock}</div>${guessDial(c)}${d.phase === 'side' ? `<div class=gkh>Is the target left or right of that?</div>${sideLine(c)}` : tm ? '' : lockedLine(c)}`;
    else if (d.phase === 'reveal') h = `<div class=wlhd data-k=hd>“${esc(d.found.clue)}”</div><div class=wlrv data-k=rv>${revealDial(c)}${points(c)}</div>`;
    else h = d.last ? `<div class=wlhd data-k=hd>“${esc(d.last.clue)}”</div><div class=wlrv data-k=rv>${revealDial(c)}${points(c)}</div>` : `<div class=wlhd>Waiting for players…</div>`;
    return h + tbar(c);
  }
  K.play({
    kind: 'wavelength', name: 'Wavelength', teams: { red: { name: 'Red team', color: '#e0463c' }, blue: { name: 'Blue team', color: '#3f7fe0' } },
    warn: 'With the private overlay link, the stream shows the target while the clue is being thought up. No peeking at the stream!',
    rules: ['One player is the clue giver. They see a hidden target on a dial between two opposites, like Cold ↔ Hot, and give one clue that sits right there.', 'Everyone else turns their dial to where they think the clue belongs, and locks it in.',
      '<b>Everyone for themselves:</b> 4 points for an exact hit, 3 within 5, 2 within 10, 1 within 20. The average of all guesses scores the same way for every guesser. The clue giver gets what the guessers got, plus up to 5 when the guesses are close together.',
      '<b>Two teams:</b> the clue giver\'s team shares one dial and scores 4, 3 or 2 for landing in the target\'s wedges. The other team then says whether the target is left or right of the needle, for 1 point. First to 10 wins; the team that goes second starts with 1. A team that scores 4 and is still behind goes again.'],
    css: `.wlface{width:min(100%,620px);margin:0 auto}.wldial{display:block;width:100%;height:auto;overflow:visible}.wldial.mine{touch-action:none;cursor:grab;outline:0}.wldial.mine:focus-visible .rim{stroke:var(--amber)}
.wldial .rim{fill:#17123a;stroke:#4b3f9a;stroke-width:3}.wldial .face{fill:#f3ead6}.wldial .b1{fill:#f6d58e}.wldial .b2{fill:#f2b84b}.wldial .b3{fill:#ee7f4b}.wldial .b4{fill:#2d9c95}.wldial .wn{fill:#1b1404;font:800 13px var(--font);text-anchor:middle;dominant-baseline:middle}
.wldial .cv{fill:#3b2f86}.wldial .cs{fill:none;stroke:#5a4bb8;stroke-width:3}.wldial .tk{stroke:#17123a;stroke-width:1.5;opacity:.45}.wldial .hub{fill:#d8343f;stroke:#17123a;stroke-width:4}
.wlcov{transform-origin:220px 220px;transition:transform .9s cubic-bezier(.5,0,.3,1)}.wlcov.off{transform:rotate(180deg)}.wlcov.open{animation:wlopen 1.6s both cubic-bezier(.7,0,.2,1)}@keyframes wlopen{from{transform:none}18%{transform:rotate(-3deg)}to{transform:rotate(180deg)}}
.wlnd{transform-origin:220px 220px;transform:rotate(var(--r));transition:transform .12s linear}.wlnd path{stroke:var(--c);stroke-width:4;stroke-linecap:round;filter:drop-shadow(0 1px 1px rgba(0,0,0,.7))}.wlnd.team path{stroke-width:7}.wlnd.avg path{stroke-dasharray:3 7}.wlnd.idle{opacity:.35}.wldial.mine .wlnd{transition:none}
.wlnd text{fill:var(--c);font:800 12px var(--font);text-anchor:middle;paint-order:stroke;stroke:#12141a;stroke-width:4px}@keyframes wlland{from{opacity:0;transform:rotate(calc(var(--r) - 40deg)) scaleY(.2)}to{opacity:1;transform:rotate(var(--r))}}
.wlends{display:flex;justify-content:space-between;gap:16px;font-weight:800;font-size:clamp(15px,3cqw,22px);margin-top:2px}.wlends span:last-child{text-align:right}.wlnum{font-size:34px;min-width:2.2em;text-align:center;font-variant-numeric:tabular-nums}.wlok{background:var(--green)!important;color:#fff}
.wllate{animation:wllate .6s both}@keyframes wllate{from{opacity:0;transform:translateY(12px)}}
#gmb .wlface{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center}#gmb .wldial{flex:1;min-height:0;width:auto;max-width:100%}#gmb .wlends{font-size:1.9em;width:min(100%,32em);flex:none}
.wlhd{font-size:2.4em;font-weight:800}.wlclk{margin-left:.5em;font-size:.8em}.wlrv{flex:1;min-height:0;width:100%;display:flex;gap:1.5em;align-items:center}.wlrv .wllate{flex:0 0 38%}.portrait .wlrv{flex-direction:column}.portrait .wlrv .wllate{flex:none;width:100%}.wlrv .gkscore{min-width:0;width:100%;font-size:1.25em}
.wltot{display:flex;flex-wrap:wrap;gap:.6em 1.4em;justify-content:center;font-size:1.25em;font-weight:700;align-items:center}.wltot b{color:var(--c)}`,
    main, board,
    after(el, c) { if (c.room) { wire(el, c); el.querySelectorAll('[data-step]').forEach(b => { b.onclick = () => setPos(L.pos + +b.dataset.step); }); } },
    live(el, o, c) { // a team's dial being turned
      c.d.dial = o.dial; if (o.by === c.id) return;
      const n = el.querySelector('.wlnd.team'); if (n && !(c.room && canAim(c))) n.style.setProperty('--r', deg(o.dial) + 'deg'); else if (c.room) GAME_UI.wavelength.redraw(c.S);
    },
    hostTools: c => (c.d.phase === 'cluing' ? c.btn('Skip this clue giver', 'skip', null, 'sm ghost', 'data-sure="Skip?"') : '') + c.btn(c.d.opts.auto ? 'Next rounds: by themselves' : 'Next rounds: by hand', 'auto', { on: !c.d.opts.auto }, 'sm ghost'),
    status: c => ({ cluing: `${c.name(c.d.giver)} is thinking of a clue`, guessing: 'Guessing', side: 'Left or right?', reveal: 'The reveal…', scores: 'Scores' })[c.d.phase],
    turn: c => ({ cluing: 'Your turn: give a clue', guessing: 'Turn the dial and lock in', side: 'Left or right?' })[c.d.phase],
    tile: (c, id) => { const d = c.d, tot = d.totals && d.totals[id]; return { tags: [...(d.giver === id && d.phase !== 'scores' ? ['Clue giver'] : []), ...(d.opts.mode !== 'teams' && tot ? [tot + ' pts'] : [])], card: d.phase === 'guessing' && d.locked && d.locked.includes(id) ? { back: true, label: 'Locked', color: '#3b2f86', ink: '#f2b84b' } : null }; },
    over: c => c.d.opts.mode === 'teams' && c.d.totals ? tbar(c) : '',
  });
})();
