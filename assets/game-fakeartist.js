// A Fake Artist Goes to New York on the page (rules: play/fakeartist.js, kit: assets/game-ui.js, guide: docs/GAMES.md). One paper for the room and the overlay.
(function () {
  const K = GAME_KIT, esc = K.esc, W = 1000, H = 750;
  const COL = ['#d8262c', '#1f63d6', '#1d8a3c', '#e8730c', '#8436c9', '#e0409a', '#0d93a0', '#8a5a2b', '#5d6f82', '#a58a00']; // read as ink on the paper and as names on the dark page
  const tint = c => COL[c % COL.length], color = (c, id) => tint((c.d.col || {})[id] || 0);
  const dec = s => (s.match(/../g) || []).map(x => parseInt(x, 36)); // see enc in the rules
  // a smooth line through every point; the bends are kept short, so corners stay corners
  function path(l) {
    const n = l.length / 2; if (!n) return ''; if (n === 1) return `M${l[0]} ${l[1]}l.1 0`;
    const P = i => [l[i * 2], l[i * 2 + 1]], dir = i => { if (!i || i === n - 1) return [0, 0]; const [a, b] = P(i - 1), [x, y] = P(i), [c, d] = P(i + 1), dot = (x - a) * (c - x) + (y - b) * (d - y); if (dot <= .3 * Math.hypot(x - a, y - b) * Math.hypot(c - x, d - y)) return [0, 0]; const k = Math.hypot(c - a, d - b) || 1; return [(c - a) / k, (d - b) / k]; };
    let s = `M${l[0]} ${l[1]}`, u = dir(0);
    for (let i = 1; i < n; i++) { const [a, b] = P(i - 1), [x, y] = P(i), v = dir(i), h = Math.hypot(x - a, y - b) / 3; s += `C${[a + u[0] * h, b + u[1] * h, x - v[0] * h, y - v[1] * h].map(q => Math.round(q)).join(' ')} ${x} ${y}`; u = v; }
    return s;
  }
  const memo = new Map(), drawn = p => { let s = memo.get(p); if (!s) { if (memo.size > 400) memo.clear(); memo.set(p, s = path(dec(p))); } return s; }; // finished lines don't change
  const pen = l => l.length ? `translate(${l.at(-2)} ${l.at(-1)})` : 'translate(-999 -999)';
  // o: {strokes, cur: [x, y…], c: its colour, mine: draw here, only: show just this person's lines, label}
  const paper = o => `<svg class="facv${o.mine ? ' mine' : ''}" viewBox="-18 -18 1036 786" ${o.mine ? 'data-draw=1' : ''} role=img aria-label="${esc(o.label || 'The picture so far')}"><rect class=fafr x=-18 y=-18 width=1036 height=786 /><rect class=fapp width=1000 height=750 />
    <g class=fain>${o.strokes.map((s, i) => `<path data-k="s${i}" stroke="${tint(s.c)}"${o.only && s.by !== o.only ? ' opacity=.1' : ''} d="${drawn(s.p)}"/>`).join('')}${o.cur ? `<path data-k=cur class=facur stroke="${o.c}" d="${path(o.cur)}"/><g data-k=pen class=fapen transform="${pen(o.cur)}"><path d="M0 0L10 -30L62 -82L82 -62L30 -10Z" fill="${o.c}"/><path d="M0 0L10 -30L30 -10Z" fill="#f3d9b0"/><path d="M0 0L4 -12L12 -4Z" fill="#222"/></g>` : ''}</g></svg>`;

  // ---- this page's own line. It's sent as it's drawn, one message at a time, about ten a second; Done sends all of it
  const L = { key: '', pts: [], up: false, on: null, sent: 0, dirty: false, gen: 0, busy: false, t: null, hint: '', c: null, pk: '', open: false, seen: false, hide: null, pick: '', scrolled: '' };
  const again = () => { if (L.c) GAME_UI.fakeartist.redraw(L.c.S); };
  const mine = c => !!c && c.room && c.d.phase === 'draw' && c.d.queue[0] === c.id && c.inGame;
  const lineKey = c => [c.t.t, c.t.match, c.d.turn].join();
  function sync(c) { const k = lineKey(c); if (L.key === k) return; Object.assign(L, { key: k, pts: dec(c.d.pen.p), on: null, hint: '', dirty: false }); L.gen++; L.up = L.pts.length > 0; L.sent = L.pts.length / 2; } // reloaded half-way: what's there is there
  const MAX = 598, small = l => { const x = l.filter((_, i) => !(i % 2)), y = l.filter((_, i) => i % 2); return !l.length || Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) < 30; };
  function ink(el, l) { const p = el && el.querySelector('.facur'); if (p) { p.setAttribute('d', path(l)); el.querySelector('.fapen').setAttribute('transform', pen(l)); } }
  function pump() {
    if (L.busy || L.t) return; if (!L.dirty && L.sent >= L.pts.length / 2 || !mine(L.c)) return;
    const gen = L.gen, at = L.dirty ? 0 : L.sent, n = L.pts.length / 2; L.busy = true; L.dirty = false;
    L.t = setTimeout(() => { L.t = null; pump(); }, 100);
    L.c.send('ink', { turn: L.c.d.turn, at, pts: L.pts.slice(at * 2) }).then(r => { L.busy = false; if (gen === L.gen) { if (r) L.sent = n; else { L.dirty = true; clearTimeout(L.t); L.t = null; return; } } // didn't arrive: all of it again with the next point
      pump(); });
  }
  function wipe(hint) { L.pts = []; L.up = false; L.on = null; L.sent = 0; L.dirty = true; L.gen++; L.hint = hint || ''; ink(L.el, []); again(); pump(); }
  async function finish(b) { if (!L.up || b.disabled) return; const k = L.key; b.disabled = true; const r = await L.c.send('line', { turn: L.c.d.turn, pts: L.pts }); if (!r && L.key === k) b.disabled = false; }
  function peek() { clearTimeout(L.hide); L.open = !L.open; L.seen = true; if (L.open && L.c.d.phase !== 'look') L.hide = setTimeout(() => { L.open = false; again(); }, 8000); again(); }
  // a phone has room for one thing: what's new comes into view, once
  function show(k, x) { if (L.scrolled === k) return; L.scrolled = k; if (innerWidth <= 820 && x) setTimeout(() => x.scrollIntoView({ block: 'start', behavior: 'smooth' }), 60); }
  function wire(el, c) {
    L.c = c; L.el = el;
    const on = (k, f) => { const b = el.querySelector(`[data-k="${k}"]`); if (b) b.onclick = f; };
    on('undo', () => wipe()); on('done', e => finish(e.currentTarget)); on('peek', peek);
    el.querySelectorAll('[data-who]').forEach(b => { b.onclick = () => { L.pick = L.pick === b.dataset.who ? '' : b.dataset.who; again(); }; });
    show([c.t.t, c.t.match, c.d.round, c.d.phase, mine(c) && L.key].join(), ['draw', 'vote', 'count', 'unmask', 'guess', 'judge', 'scores'].includes(c.d.phase) && el.querySelector('.fast,.famask,[data-k=jg],[data-k=sc]') || el);
    const s = el.querySelector('.facv'); if (!s) return;
    if (s._w) return; s._w = true;
    const can = () => s.hasAttribute('data-draw') && mine(L.c) && L.key === lineKey(L.c);
    const at = e => { const m = s.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [Math.round(Math.max(0, Math.min(W, p.x))), Math.round(Math.max(0, Math.min(H, p.y)))]; };
    const add = e => { const [x, y] = at(e), n = L.pts.length; if (n >= MAX * 2 || Math.hypot(x - L.pts[n - 2], y - L.pts[n - 1]) < (n < 600 ? 5 : 11)) return; L.pts.push(x, y); };
    s.onpointerdown = e => {
      if (!can() || L.on !== null || e.button > 0) return; e.preventDefault();
      if (L.up) { L.hint = 'One line only: Done, or Undo?'; return again(); }
      L.on = e.pointerId; try { s.setPointerCapture(e.pointerId); } catch {} L.pts = at(e); L.sent = 0; L.dirty = true; L.gen++; L.hint = ''; ink(el, L.pts); pump();
    };
    s.onpointermove = e => { if (e.pointerId !== L.on || !can()) return; const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (l.length ? l : [e]).forEach(add); ink(el, L.pts); pump(); };
    s.onpointerup = s.onpointercancel = s.onlostpointercapture = e => { if (e.pointerId !== L.on) return; L.on = null; if (!can()) return; if (small(L.pts)) return wipe('Draw a line, not just a dot.'); L.up = true; again(); pump(); };
  }

  // ---- pieces
  const tag = (c, id) => `<b class=fan style="--c:${color(c, id)}">${c.n(id)}</b>`;
  const lap = d => d.queue.filter(x => x === d.queue[0]).length > 1 ? 'first' : 'second';
  const picture = (c, o = {}) => { const d = c.d, m = mine(c); return paper({ strokes: d.strokes, only: c.room && d.phase === 'vote' ? L.pick : '', mine: m, ...(d.phase === 'draw' ? { cur: m ? L.pts : dec(d.pen.p), c: color(c, d.queue[0]) } : {}), ...o }); };
  // the word, covered until tapped: what's on the cover is the same for the fake artist
  function card(c, big) {
    const m = c.my; if (!m || c.d.phase === 'topic') return ''; const k = [c.t.t, c.t.match, c.d.round, c.d.art.join()].join(); if (L.pk !== k) { L.pk = k; L.open = L.seen = false; } if (big) L.big = true; else if (L.big) L.big = L.open = false; // everyone has looked: covered again
    return `<button type=button class="facard${L.open ? m.fake ? ' open fake' : ' open' : ''}${big ? ' big' : ''}" data-k=peek>${!L.open ? 'Tap to see your card' : m.fake ? '<i>✗</i> You\'re the fake!' : esc(m.word)}</button>`;
  }
  const mask = '<path d="M52 104C64 92 90 94 100 104C110 94 136 92 148 104C150 124 136 136 122 134C112 133 106 126 100 126C94 126 88 133 78 134C64 136 50 124 52 104Z" fill="#1c1420"/><ellipse cx="78" cy="113" rx="11" ry="7" fill="#f7f1e2"/><ellipse cx="122" cy="113" rx="11" ry="7" fill="#f7f1e2"/>';
  // a portrait in a gold frame. st: 'real' | 'fake' | '' ; at: when its stamp comes down (seconds)
  const portrait = (c, id, st, at) => `<div class="fapt" data-k="pt${esc(id)}${st}"><svg viewBox="0 0 200 220"><rect width="200" height="220" rx="6" fill="#2c1a24"/><rect x="7" y="7" width="186" height="206" rx="3" fill="#4a2f3d"/><rect x="14" y="14" width="172" height="192" fill="#fffdf8"/><path d="M34 206C36 172 66 164 100 164S164 172 166 206Z" fill="${color(c, id)}"/><path d="M84 146H116V172Q100 184 84 172Z" fill="#d9a77f"/><ellipse cx="100" cy="112" rx="42" ry="48" fill="#ecc19c"/>
    <path d="M50 88C40 60 74 36 108 42C146 46 162 72 148 88C120 76 82 76 50 88Z" fill="${color(c, id)}"/><path d="M104 44L110 32" stroke="${color(c, id)}" stroke-width="7" stroke-linecap="round"/><circle cx="82" cy="112" r="5" fill="#2a1a20"/><circle cx="118" cy="112" r="5" fill="#2a1a20"/><path d="M84 138Q100 ${st === 'fake' ? 154 : 148} 116 ${st === 'fake' ? 134 : 138}" fill="none" stroke="#2a1a20" stroke-width="4" stroke-linecap="round"/>${st === 'fake' ? `<g class=famk style="animation-delay:${at}s">${mask}</g>` : ''}</svg>
    <b style="--c:${color(c, id)}">${c.n(id)}</b>${st ? `<em class="${st}" style="animation-delay:${at}s">${st === 'fake' ? 'Fake!' : 'Real'}</em>` : ''}</div>`;
  const later = (s, html, k) => `<div class=falate data-k="${k}" style="animation-delay:${s}s">${html}</div>`;
  function unmask(c) {
    const d = c.d, a = d.tally.accused, right = a === d.fake;
    return `<div class=famask data-k=mask><div class=fah>${a ? `Most votes: ${tag(c, a)}` : 'The votes don\'t agree on anyone…'}</div>
      <div class=fapts>${a ? portrait(c, a, right ? 'fake' : 'real', 2.4) : ''}${right ? '' : later(a ? 4 : 1.6, portrait(c, d.fake, 'fake', a ? 5 : 2.8), 'l2')}</div>
      ${later(right ? 3.2 : a ? 5.4 : 3.2, `<div class=fah>${right ? 'You caught the fake artist!' : `${tag(c, d.fake)} was the fake all along`}</div>`, 'l3')}</div>`;
  }
  const headline = c => { const l = c.d.last; if (!l) return ''; if (l.none) return l.none === 'fake' ? `${tag(c, l.who)} was the fake artist, and left` : 'Too few players to go on'; return !l.caught ? `${tag(c, l.fake)} got away with it!` : l.right ? `Caught, but ${tag(c, l.fake)} knew the word!` : 'Caught! The real artists win'; };
  const subline = c => { const l = c.d.last; if (!l) return ''; if (l.none) return 'Nobody scores this round.'; return `${l.caught ? l.guess ? `Their guess: “${esc(l.guess)}”. ` : 'They had no guess. ' : ''}${l.caught && !l.right ? 'A point for every real artist.' : `Two points for ${c.names([l.fake, ...(l.qm && l.got[l.qm] ? [l.qm] : [])])}.`}`; };
  const totals = c => ({ ...Object.fromEntries(c.ids.map(i => [i, 0])), ...c.d.totals });
  // the artists in drawing order. Tap one: only their lines
  const legend = c => `<div class=faleg data-k=leg>${c.d.art.map((id, i) => `<span class="${c.d.phase === 'draw' && c.d.queue[0] === id ? 'on' : ''}" style="--c:${color(c, id)}" data-k="a${esc(id)}"><i>${i + 1}</i>${c.n(id)}${id === c.id ? ' (you)' : ''}</span>`).join('')}</div>`;
  const qmLine = c => c.d.qm && c.d.phase !== 'topic' ? `<p class=gkh data-k=qml>${c.d.qm === c.id ? 'You\'re the Question Master: you score if the fake artist gets away with it. You don\'t know who it is either.' : `${c.n(c.d.qm)} is the Question Master, and on the fake artist's side.`}</p>` : '';

  function main(c) {
    const d = c.d, m = c.my, me = c.id, inRound = c.inGame && d.art && (d.art.includes(me) || d.qm === me), ph = d.phase;
    if (mine(c)) sync(c); if (ph !== 'vote') L.pick = '';
    const top = `<div class=fatop data-k=top><span class=pill>Round ${d.round}</span>${d.cat ? `<span class=facat>${esc(d.cat)}</span>` : ''}<span style="flex:1"></span>${d.endsAt && ph !== 'scores' && ph !== 'count' && ph !== 'unmask' ? '<span data-k=ck>' + c.clock(d.endsAt) + '</span>' : ''}</div>`;
    const status = (x, cls = '') => `<div class="fast ${cls}" data-k=st>${x}</div>`;
    const two = (a, b) => `<div class="fa2${ph === 'draw' || ph === 'scores' ? '' : ' big2'}" data-k=two><div class=faa data-k=a>${a}</div><div class=fab data-k=b>${b}</div></div>`;
    const late = !inRound ? `<p class=gkh data-k=late>${c.inGame ? 'You\'re in from the next round.' : 'Watching: the word stays a secret.'}</p>` : '';
    if (ph === 'topic') {
      if (m && m.qm) return top + `<div data-k=qmh><h3>You're the Question Master</h3><p class=gkh>Pick a category everyone may see, and a word only the real artists get. You win if the fake artist does.</p></div>
        <form class=faqm data-m=topic data-k=tf><label>Category (everyone sees it)<input class=field name=cat maxlength=30 placeholder="e.g. Animals" autocomplete=off required></label><label>The word (the fake artist won't see it)<input class=field name=word maxlength=30 placeholder="Something you can draw" autocomplete=off required></label><button class="btn pri big">Deal the cards</button></form>
        <div class=gkrow data-k=idea>${c.btn('Give me an idea', 'idea', null, 'sm ghost')}${m.idea ? `<span><b>${esc(m.idea[1])}</b> <span class=gkh>(${esc(m.idea[0])})</span></span>${`<button type=button class="btn sm" data-k=use data-use="${esc(JSON.stringify(m.idea))}">Use it</button>`}` : ''}</div>`;
      return top + `<div class="gkbig gkc" data-k=think>${c.n(d.qm)} is thinking of a word<span class=dots></span></div><p class="gkh gkc" data-k=tn>The Question Master sets the word this round, and doesn't draw.</p>`;
    }
    if (ph === 'look') {
      const ready = d.ready.includes(me), artist = d.art.includes(me);
      return top + `${inRound ? card(c, true) : ''}
        ${artist ? ready ? '<p class=gkc data-k=rd>Starting when everyone has looked…</p>' : L.seen ? `<p class="gkc gkh" data-k=tip>${L.open ? m.fake ? 'Everyone else knows the word. Blend in, and work out what it is.' : 'One person doesn\'t know this. Draw enough to prove you do, but don\'t give it away.' : '&nbsp;'}</p>${c.btn('Got it', 'ready', null, 'pri big')}` : '<p class="gkc gkh" data-k=tip>Careful: keep your screen to yourself.</p>' : ''}${late}${qmLine(c)}
        <div class="gkppl gkc" data-k=rl>${d.art.map(id => `<span data-k="r${esc(id)}" class="${d.ready.includes(id) ? 'faok' : ''}">${d.ready.includes(id) ? '✓ ' : ''}${c.n(id)}</span>`).join('')}</div>`;
    }
    const word = inRound && m ? card(c) : '';
    if (ph === 'draw') {
      const my = mine(c), who = d.queue[0], next = d.queue[1];
      return top + two(status(my ? L.hint ? esc(L.hint) : L.up ? 'Happy with it?' : 'Your turn: draw one line' : `${tag(c, who)} is drawing${next ? `<small>${next === me ? 'You\'re next' : 'then ' + c.n(next)}</small>` : ''}`, my ? 'me' : '') + picture(c)
        + (my && L.up ? `<div class="gkrow fabtn" data-k=db><button type=button class="btn big" data-k=undo>Undo</button><button type=button class="btn pri big" data-k=done>Done</button></div>` : ''),
      word + legend(c) + `<p class=gkh data-k=lap>Everyone draws two lines. This is the ${lap(d)} time round. ${my ? 'The line ends when you lift your finger.' : ''}</p>` + qmLine(c) + late);
    }
    if (ph === 'vote') {
      const artist = d.art.includes(me) && c.inGame, my = m && m.vote, p = d.art.includes(L.pick) ? L.pick : '';
      return top + two(status(artist ? my ? `You voted for ${tag(c, my)}` : 'Who is the fake artist?' : 'The artists are voting') + (artist ? '' : late) + `<div class=favt data-k=vt>${d.art.map(id => `<button type=button data-who="${esc(id)}" data-k="v${esc(id)}" class="${p === id ? 'on' : ''}${my === id ? ' my' : ''}" style="--c:${color(c, id)}">${c.n(id)}${id === me ? ' (you)' : ''}${d.voted.includes(id) ? '<small>voted</small>' : ''}</button>`).join('')}</div>`
        + (artist && p && p !== me && p !== my ? c.btn(`Vote for ${c.n(p)}`, 'vote', { id: p }, 'pri big favb', 'data-k=vb') : `<p class=gkh data-k=vh>${artist && my ? 'You can still change it. The votes show when everyone\'s in.' : 'Tap a name to see only their lines' + (artist ? ', then vote.' : '.') + ' Talk it over!'}</p>`), picture(c) + word + qmLine(c));
    }
    if (ph === 'count') return top + two(status('The votes are in…') + tallyRows(c), picture(c));
    if (ph === 'unmask') return top + unmask(c);
    if (ph === 'guess') {
      const f = d.fake === me && c.inGame;
      return top + two(f ? status('Caught! Name the word and you still win') + `<form data-m=guess data-k=gf><input class=field name=guess maxlength=40 placeholder="${esc(d.cat)}: what is it?" autocomplete=off required><button class="btn pri">That's it</button></form><p class=gkh data-k=gh>One guess. Spelling doesn't have to be perfect.</p>` : status(`${tag(c, d.fake)} gets one guess at the word`) + '<p class=gkh data-k=gh>Right, and they still win. Not a word from you!</p>' + word, picture(c));
    }
    if (ph === 'judge') {
      const j = d.judges.includes(me) && c.inGame, o = d.oks[me];
      return top + two(`<div class=gkc data-k=jg><div class=gkh>${c.n(d.fake)}'s guess</div><div class=gkbig>“${esc(d.guess)}”</div><div class=gkh>The word was</div><div class=gkbig>${esc(d.word)}</div></div>${j ? `<h3 class=gkc data-k=jh>Is that close enough?</h3><div class="gkrow gkc" data-k=jb>${c.btn('Yes, count it', 'judge', { ok: true }, 'big' + (o === true ? ' pri' : ''))}${c.btn('No', 'judge', { ok: false }, 'big' + (o === false ? ' pri' : ''))}</div>` : `<p class=gkc data-k=jw>${d.judges.length === 1 ? c.n(d.judges[0]) + ' decides' : 'The other artists decide'} if that's close enough…</p>`}`, picture(c));
    }
    const l = d.last || {};
    return top + two(`<div class=gkc data-k=sc><div class=gkbig>${headline(c)}</div><p>${subline(c)}</p></div>` + (d.strokes.length || l.word ? picture(c, l.word ? { label: l.word } : {}) : '') + (l.word ? `<div class=faplq data-k=plq>${esc(l.word)}</div>` : ''),
      (c.host ? `<div class=gkrow data-k=nx>${c.btn(d.final ? 'Final result' : 'Next round', 'next', null, 'pri big', d.short && !d.final ? 'disabled' : '')}${d.endsAt ? `<span class=gkh>or by itself in ${c.clock(d.endsAt)}</span>` : ''}</div>` : `<p class=gkh data-k=nx>${d.endsAt ? (d.final ? 'Final result in ' : 'Next round in ') + c.clock(d.endsAt) : 'Waiting for a host to start the next round.'}</p>`)
      + (d.short && !d.final ? `<p class=gkh data-k=sh>${esc(d.short)}.</p>` : '') + K.scores(c, totals(c), l.got));
  }
  // (room pages leave out the artists nobody voted for: a phone hasn't the height)
  // who got which votes, popping in one after the other; then the one with the most lights up
  function tallyRows(c) {
    const d = c.d, v = Object.entries(d.tally.votes), wait = Math.min(.5, 4 / Math.max(1, v.length));
    return `<div class="farows favt" style="--n:${d.art.length}" data-k=rows>${!v.length ? '<p>Nobody voted.</p>' : ''}${d.art.map((id, i) => c.room && !v.some(x => x[1] === id) ? '' : `<div class="${d.tally.accused === id ? 'acc' : ''}" style="--c:${color(c, id)}" data-k="t${esc(id)}"><i>${i + 1}</i><b>${c.n(id)}</b><span>${v.map(([from, to], k) => to === id ? `<em style="--c:${color(c, from)};animation-delay:${(.4 + k * wait).toFixed(2)}s">${c.n(from)}</em>` : '').join('')}</span></div>`).join('')}</div>`;
  }

  // ---- the overlay
  function rows(c) {
    const d = c.d, ph = d.phase; if (ph === 'count') return tallyRows(c);
    if (ph === 'scores') { const t = totals(c), got = d.last && d.last.got || {}; return `<div class=farows style="--n:${Math.min(10, c.ids.length)}" data-k=rows>${Object.keys(t).sort((a, b) => t[b] - t[a]).slice(0, 10).map(id => `<div style="--c:${color(c, id)}" data-k="t${esc(id)}"><i></i><b>${c.n(id)}</b><span>${got[id] ? `<u>+${got[id]}</u>` : ''}<s>${t[id]}</s></span></div>`).join('')}</div>`; }
    return `<div class=farows style="--n:${d.art.length}" data-k=rows>${d.art.map((id, i) => { const n = d.strokes.filter(s => s.by === id).length, now = ph === 'draw' && d.queue[0] === id;
      return `<div class="${now ? 'now' : ''}" style="--c:${color(c, id)}" data-k="t${esc(id)}"><i>${i + 1}</i><b>${c.n(id)}</b><span>${ph === 'look' ? d.ready.includes(id) ? '✓' : '' : ph === 'vote' ? d.voted.includes(id) ? '<u>voted</u>' : '<span class=dots></span>' : now ? '<u>drawing</u>' : ph === 'guess' || ph === 'judge' ? id === d.fake ? '<u>fake</u>' : '' : '<q></q>'.repeat(n)}</span></div>`; }).join('')}</div>`;
  }
  function board(c) {
    const d = c.d, ph = d.phase, w = c.my && c.my.word, fk = c.my && c.my.fake, l = d.last || {}, ck = d.endsAt && ['draw', 'vote', 'guess', 'judge'].includes(ph) ? `<span class=fack>${c.clock(d.endsAt)}</span>` : '';
    if (ph === 'topic') return `<div class=fah data-k=h>${c.n(d.qm)} is thinking of a word<span class=dots></span></div><div class=fawall data-k=w>${paper({ strokes: [], label: 'An empty canvas' })}</div><div class=fai data-k=hs>Question Master this round</div>`;
    if (ph === 'look') return `<div class=falook data-k=look><small>${esc(d.cat)}</small>${w ? `<h1>${esc(w)}</h1><p>One of these artists has no idea. Can you tell who?</p>${fk ? `<div class=fafk>${c.n(fk)} is the fake</div>` : ''}` : '<h1>?</h1><p>Everyone knows the word but one</p>'}<div class=gkppl>${d.art.map(id => `<span class=fachip style="--c:${color(c, id)}" data-k="r${esc(id)}">${c.n(id)}${d.ready.includes(id) ? ' ✓' : ''}</span>`).join('')}</div></div>`;
    if (ph === 'unmask') return unmask(c);
    const head = { draw: () => `${tag(c, d.queue[0])} is drawing`, vote: () => 'Who is the fake artist?', count: () => 'The votes are in…', guess: () => `${tag(c, d.fake)} gets one guess at the word`, judge: () => `“${esc(d.guess)}”`, scores: () => headline(c) }[ph]();
    const info = ph === 'scores' ? subline(c) : ph === 'judge' ? `The word was <b>${esc(d.word)}</b>. Close enough?` : `${esc(d.cat)}${w ? `: <b>${esc(w)}</b>` : ''}${fk && ph !== 'scores' ? `<span class=fafk>${c.n(fk)} is the fake</span>` : ''}`;
    return `<div class=fahd data-k=hd><div class=fah>${head}${ck}</div><div class=fai>${info}</div></div>
      <div class=fabd data-k=bd><div class=fawall data-k=w>${picture(c)}${ph === 'scores' && l.word ? `<div class=faplq data-k=plq>${esc(l.word)}</div>` : ''}</div>${rows(c)}</div>`;
  }
  const gallery = c => (c.d.pics || []).length ? `<div class=fagal>${c.d.pics.map((p, i) => `<figure data-k="g${i}">${paper({ strokes: p.strokes, label: p.word })}<figcaption><b>${esc(p.word)}</b><span>${c.n(p.fake)} ${p.win ? 'got away with it' : 'was caught'}</span></figcaption></figure>`).join('')}</div>` : '';

  // a vote turned over on its owner's camera: a slip with the name on it
  function slip(c, id) { const n = c.name(id), s = n.length > 10 ? n.slice(0, 9) + '…' : n; return { alt: 'Voted for ' + n, src: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 730 539"><rect width="730" height="539" rx="50" fill="#f7f1e2"/><rect y="150" width="730" height="240" fill="${color(c, id)}"/><text x="365" y="272" text-anchor="middle" dominant-baseline="central" font-family="system-ui,sans-serif" font-weight="800" font-size="${Math.min(170, Math.round(1120 / Math.max(5, s.length)))}" fill="#fff">${esc(s)}</text></svg>`) }; }

  K.play({
    kind: 'fakeartist', name: 'A Fake Artist Goes to New York',
    pitch: 'Draw one picture together, a line each. One of you has no idea what it\'s meant to be.',
    look: { gnd: '#f2b8a9', ink: '#2c1a24', dim: '#6d4650', bg2: '#fff4ee', bg3: '#fbdcd0', line: '#cf8d80', frame: '#fff4ee', accent: '#2c1a24', on: '#fff4ee', green: '#1d7a46', red: '#c1121f', font: ['Londrina Solid', 'londrina-solid'], cw: .46,
      scene: K.scene((W, H) => { // a gallery: a plain wall, a skirting board, floorboards
        const y = H * (H > W ? .88 : .93); return `<path fill="#f2b8a9" d="M0 0H${W}V${H}H0z"/><path fill="#fff4ee" d="M0 ${y - 24}H${W}v24H0z"/><path fill="#b0693f" d="M0 ${y}H${W}V${H}H0z"/><path stroke="#8f5230" stroke-width=5 fill=none d="M0 ${y + (H - y) * .4}H${W}M${W * .2} ${y}v${(H - y) * .4}M${W * .66} ${y}v${(H - y) * .4}M${W * .42} ${y + (H - y) * .4}V${H}M${W * .87} ${y + (H - y) * .4}V${H}"/>`; }) },
    tour: () => {
      const D = K.demo, line = (d, i) => `<path d="${d}" fill=none stroke="${COL[i]}" stroke-width=7 stroke-linecap=round stroke-linejoin=round />`, L = ['M70 150Q60 70 150 66Q240 60 250 150', 'M52 152L268 152', 'M112 150V112H146V150', 'M196 96h26v24h-26z', 'M150 66Q152 30 182 22'];
      const paper = n => `<svg class=big viewBox="0 0 320 180" aria-hidden=true><path fill="#fff" d="M0 0h320v180H0z"/>${L.slice(0, n).map(line).join('')}</svg>`;
      return [[D.cards({ t: 'Igloo', s: 'Buildings' }, { t: 'Igloo', s: 'Buildings' }, { t: '???', s: 'Buildings', c: '#c1121f' }), 'Everyone gets the same word', 'Except one: the fake artist only sees the category, and has to pretend.'],
        [paper(2), 'One line each', 'You take turns on the same picture. Draw one line without lifting. You\'ll go round twice.'],
        [paper(5), 'Not too clear, not too vague', 'Show that you know the word. But if it\'s obvious what it is, the fake artist finds out too.'],
        [D.cards({ t: 'Ada', s: '1 vote' }, { t: 'Ben', s: '3 votes', on: 1 }, { t: 'Cleo', s: 'No votes' }), 'Who was faking?', 'Everyone votes at the same time. Most votes is caught. In a tie, the fake artist gets away.'],
        [D.talk('You got me! But is it…', ['“An igloo?”', 1]), 'One last chance', 'A caught fake artist may guess the word, and wins after all if it\'s right. That\'s 2 points for them. If they lose, it\'s 1 for everyone else.']];
    },
    rules: ['Everyone gets the same word to draw, except one fake artist, who only knows the category.', 'In turn, everyone adds <b>one line</b> to the same picture, without lifting. Twice round.', 'Draw enough to show you know the word, but not so much that the fake artist works it out.', 'Then everyone votes at the same time. If the fake artist gets the most votes, they\'re caught. A tie, and they get away.',
      'Caught? They have one guess at the word. If it\'s right, they win anyway.', 'The fake artist wins: 2 points. The fake artist loses: 1 point for everyone else.', 'With a Question Master, one player each round sets the word and doesn\'t draw. They score 2 points when the fake artist does.'],
    css: `.facv{display:block;width:100%;height:auto;border-radius:4px;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;overflow:hidden}.facv.mine{touch-action:none;cursor:crosshair}.fafr{fill:#2c1a24}.facv.mine .fafr{fill:#1f63d6}.falook .fafk{font-size:2em;margin:0}.fafk{display:inline-block;background:var(--red);color:#fff;font-weight:700;padding:0 .5em;margin-left:.6em}.gk-fakeartist .gkp{scroll-margin-top:12px}.gk-fakeartist .gkc,.famask{scroll-margin-top:10px}.fapp{fill:#fffdf8}.fain{pointer-events:none}.fain>path{fill:none;stroke-width:9;stroke-linecap:round;stroke-linejoin:round}.facv.mine .fapen{display:none}
.fan{display:inline-block;background:var(--c);color:#fff;padding:0 .35em;max-width:100%}
.fatop{display:flex;gap:8px;align-items:center}.facat{font:23px/1 var(--disp)}.fast{font:25px/1.1 var(--disp);min-height:27px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;scroll-margin-top:8px}.fast small{font:600 13px var(--font);color:var(--dim)}.fast.me{color:var(--amber)}
.fa2,.faa,.fab{display:flex;flex-direction:column;gap:10px;min-width:0}.fabtn{flex-wrap:nowrap;position:sticky;bottom:0;z-index:2}.favb{position:sticky;bottom:0;z-index:2;box-shadow:0 0 0 6px var(--bg2)}.fabtn .btn:not(.pri){box-shadow:0 2px 10px rgba(0,0,0,.5)}.fabtn .btn{flex:1}.fabtn .btn.pri{flex:2}
.facard{border:0;background:#2c1a24;color:#fff4ee;border-radius:4px;padding:11px 14px;font:23px/1.1 var(--disp);cursor:pointer;min-height:48px;width:100%}.facard.big{padding:18px 14px;font-size:22px}.facard.open{background:#fffdf8;color:#2c1a24;font-size:26px}.facard.open.big{font-size:32px}.facard.open.fake{background:var(--red);color:#fff}.facard i{font-style:normal}
.faleg{display:flex;flex-wrap:wrap;gap:6px}.faleg span{display:inline-flex;align-items:center;gap:6px;background:var(--bg2);padding:3px 9px 3px 3px;font-weight:700;font-size:14px}.faleg i,.farows i{font-style:normal;background:var(--c);color:#fff;min-width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px;font-weight:800}.faleg .on{box-shadow:0 0 0 2px var(--amber)}
.favt{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px}.favt button{border:2px solid transparent;border-left:12px solid var(--c);background:var(--bg2);border-radius:3px;min-height:46px;padding:6px 10px;font-weight:800;font-size:16px;text-align:left;cursor:pointer;display:flex;align-items:center;gap:8px;overflow:hidden}.favt button small{margin-left:auto;color:var(--dim);font-weight:600}.favt .on{border-color:var(--amber);border-left-color:var(--c)}.favt .my{background:var(--c);color:#fff}.favt .my small{color:#fff}
.faok{background:var(--green)!important;color:#fff}.faqm{flex-direction:column}.faqm label{display:flex;flex-direction:column;gap:5px;font-weight:700;font-size:14px}.faplq{align-self:center;background:#fffdf8;color:#2c1a24;padding:3px 18px;font:24px/1.15 var(--disp);text-align:center}
.farows{display:flex;flex-direction:column;gap:5px}.farows>div{display:flex;align-items:center;gap:8px;background:var(--bg2);padding:6px 10px;min-height:38px}.farows b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:none;max-width:45%}.farows>div>span{margin-left:auto;display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}
.farows em{font-style:normal;font-size:.85em;font-weight:800;background:var(--c);color:#fff;padding:1px 7px;animation:fapop .4s both cubic-bezier(.3,1.7,.6,1)}@keyframes fapop{from{transform:scale(0);opacity:0}}.farows .acc{animation:faacc .5s 5.2s both}@keyframes faacc{to{background:var(--red);color:#fff}}
.favt b{min-width:3.6em;text-align:left}.favt>div>span{flex:1 1 0;min-width:0}
.farows u{text-decoration:none;color:var(--amber);font-weight:800}.farows s{text-decoration:none;font-weight:800;min-width:1.4em;text-align:right}.farows q{quotes:none;width:1em;height:.34em;border-radius:1em;background:var(--c);align-self:center}
.famask{display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center;padding:14px 6px}.fah{font:26px/1.15 var(--disp)}.fapts{display:flex;justify-content:center;gap:24px}
.fapt{position:relative;width:min(38cqw,190px);display:flex;flex-direction:column;align-items:center;gap:6px}.fapt svg{width:100%;height:auto;display:block}.fapt b{background:var(--c);color:#fff;padding:1px 10px;max-width:130%;overflow-wrap:anywhere}
.fapt em{position:absolute;left:50%;top:69%;font:40px/1 var(--disp);padding:.1em .35em;color:#fff!important;animation:fastamp .45s both cubic-bezier(.5,0,.9,.4)}.fapt em.fake{background:var(--red)}.fapt em.real{background:var(--green)}@keyframes fastamp{from{transform:translate(-50%,-50%) rotate(8deg) scale(4);opacity:0}to{transform:translate(-50%,-50%) rotate(-12deg);opacity:1}}.fapt em{transform:translate(-50%,-50%) rotate(-12deg)}
.famk{animation:falate .3s both}.falate{animation:falate .6s both}@keyframes falate{from{opacity:0}}
.fagal{display:flex;flex-wrap:wrap;justify-content:center;gap:12px}.fagal figure{margin:0;flex:1 1 140px;max-width:300px}.fagal figcaption{display:flex;flex-direction:column;text-align:center;font-size:13px;margin-top:4px}.fagal figcaption b{font-size:15px}.fagal figcaption span{color:var(--dim)}
@container(min-width:680px){.fa2{flex-direction:row;align-items:flex-start;gap:16px}.faa{flex:1 1 0}.fab{flex:0 0 38%}.big2 .faa{flex:0 0 40%}.big2 .fab{flex:1 1 0}.gk-fakeartist .facv{max-width:calc((100dvh - 330px)*1.32);margin:0 auto}.fah{font-size:28px}.fapt em{font-size:44px}}
#gmb .fan{line-height:1.25}#gmb .fahd{display:flex;flex-direction:column;gap:.35em;width:100%}#gmb .fah{font-size:3.6em;line-height:1.1}#gmb .fai{font-size:1.9em;color:var(--ink)}.fack{margin-left:.6em;font-size:.8em}
#gmb .fabd{flex:1;min-height:0;width:100%;display:flex;gap:1.6em;align-items:stretch}#gmb .fawall{flex:1;min-width:0;min-height:0;display:flex;flex-direction:column;gap:.5em;align-items:center}#gmb .gkb>.fawall{width:100%}#gmb .facv{flex:1;min-height:0;width:auto;max-width:100%}#gmb .farows{flex:0 0 21em;justify-content:center;gap:.4em}#gmb .farows>div{font-size:min(1.5em,calc((26em / var(--n) - .4em) / 2.1));padding:.28em .6em;min-height:2.1em;gap:.5em;flex:none}#gmb .farows b{text-align:left;flex:1 1 auto;max-width:none}#gmb .favt b{flex:none;max-width:45%}#gmb .farows .now{background:var(--c);color:#fff}#gmb .farows .now u{color:#fff}#gmb .farows i{min-width:1.6em;height:1.6em;font-size:.85em}#gmb .faplq{font-size:2.8em}#gmb .farows em{font-size:.72em}
#gmb .famask{flex:1;align-self:stretch;justify-content:center;gap:1.6em}#gmb .fapts{gap:5em}#gmb .fapt{width:15em;gap:.7em}#gmb .fapt b{font-size:2.2em;padding:0 .5em}#gmb .fapt em{font-size:4em;top:67%}
.falook{display:flex;flex-direction:column;gap:1.2em;align-items:center}.falook small{font-size:2em;color:var(--dim);font-weight:700}.falook h1{font-size:9em}.falook p{font-size:1.9em}.fachip{background:var(--c)!important;color:#fff}
#gmb.tall .fabd{flex-direction:column}#gmb.tall .farows{flex:none;display:grid;grid-template-columns:1fr 1fr}#gmb.tall .farows>div{font-size:1.2em}#gmb.tall .fapts{gap:2.5em}
#gmb .fagal{width:100%;display:flex;justify-content:center;gap:1.2em}#gmb .fagal figure{flex:0 1 15em;max-width:none}#gmb .fagal .facv{width:100%;height:auto}#gmb .fagal figcaption{font-size:1em}#gmb .fagal figcaption b{font-size:1.2em}#gmb.tall .fagal{flex-wrap:wrap}#gmb.tall .fagal figure{flex-basis:11em}#gmb.tall .gkb:has(.fagal){gap:.8em}#gmb.tall .gkb:has(.fagal) .gkscore{font-size:1.35em}`,
    main, board, over(c) { if (c.room) show('over' + c.t.t + c.t.match, L.el); return gallery(c); }, overBoard: gallery,
    after(el, c) { if (!c.room) return; wire(el, c); const u = el.querySelector('[data-use]'); if (u) u.onclick = () => { const [a, b] = JSON.parse(u.dataset.use), f = el.querySelector('.faqm'); f.cat.value = a; f.word.value = b; }; },
    live(el, o, c) { // somebody's line growing
      const d = c.d; if (d.phase !== 'draw' || o.turn !== d.turn || c.room && o.by === c.id || o.at * 4 > d.pen.p.length) return;
      d.pen.p = d.pen.p.slice(0, o.at * 4) + o.p; ink(el, dec(d.pen.p));
    },
    stop() { clearTimeout(L.hide); clearTimeout(L.t); Object.assign(L, { t: null, key: '', pk: '', open: false, on: null, c: null, el: null }); },
    hostTools(c) {
      const d = c.d, skip = { topic: 'Let the site pick a word', look: 'Start drawing', draw: 'Skip this turn', vote: 'Close the vote', count: 'Move on', unmask: 'Move on', guess: 'No guess', judge: 'Doesn\'t count' }[d.phase];
      return (skip ? c.btn(skip, 'skip', { was: d.phase + d.turn }, 'sm ghost', 'data-k=hs data-sure="Sure?"') : '') + (['look', 'draw', 'vote'].includes(d.phase) ? c.btn('New word', 'redeal', null, 'sm ghost', 'data-k=hr data-sure="Start the round again?"') : '') + c.btn(d.opts.auto ? 'Next rounds: by themselves' : 'Next rounds: by hand', 'auto', { on: !d.opts.auto }, 'sm ghost', 'data-k=ha');
    },
    status: c => ({ topic: `${c.name(c.d.qm)} is thinking of a word`, look: 'Looking at the cards', draw: `${c.name(c.d.queue && c.d.queue[0])} is drawing`, vote: 'Voting', count: 'The votes…', unmask: 'Who is it?', guess: 'One guess', judge: 'Close enough?', scores: 'Scores' })[c.d.phase],
    turn: c => ({ topic: 'Set the word', look: 'Look at your card', draw: 'Your turn: draw one line', vote: 'Vote for the fake', guess: 'Guess the word', judge: 'Close enough?' })[c.d.phase],
    tile(c, id) {
      const d = c.d, i = (d.art || []).indexOf(id), fake = ['guess', 'judge'].includes(d.phase) ? d.fake : d.phase === 'scores' && d.last ? d.last.fake : c.my && !c.room && c.my.fake || null, pts = d.totals && d.totals[id], v = d.tally && d.tally.votes[id];
      return { team: i >= 0 ? 'c' + d.col[id] : null, num: i >= 0 && d.phase !== 'scores' ? i + 1 : '', tags: [...(d.qm === id ? ['Question Master'] : []), ...(fake === id ? ['Fake'] : []), ...(pts ? [pts + (pts === 1 ? ' pt' : ' pts')] : [])],
        card: d.phase === 'vote' && d.voted.includes(id) ? { back: true, label: 'Voted', color: '#2c1a24', ink: '#fff4ee' } : (d.phase === 'count' || d.phase === 'unmask') && v ? slip(c, v) : null };
    },
  });
  GAME_UI.fakeartist.teamColor = k => /^c\d+$/.test(k) ? tint(+k.slice(1)) : '#d8c7a3'; // a camera's frame is its artist's colour
})();
