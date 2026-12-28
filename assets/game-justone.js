// Just One on the page (rules: play/justone.js, kit: assets/game-ui.js, guide: docs/GAMES.md). The overlay's clue cards are the same elements
// from the first pen stroke to the result: they land face down, turn over, crash into their doubles, and line up for the guesser.
(function () {
  const K = GAME_KIT, esc = K.esc;
  // ---- time since this step began, by the server's clock. Worked out once per step, so a redraw doesn't restart an animation
  const L = { key: '', r0: 0, round: '', up: {}, auto: '', autoT: null };
  const roundKey = c => [c.t.t, c.t.match, c.d.guesser, c.d.n].join('|');
  function timing(c) { const k = [c.t.t, c.t.match, c.d.phase, c.d.at].join(); if (L.key !== k) { L.key = k; L.r0 = Math.max(0, (K.now() - c.d.at) / 1000); } return s => +(s - L.r0).toFixed(2); }
  const late = (s, html, k, cls = '') => `<div class="jolate ${cls}" data-k="${k}" style="animation-delay:${s}s">${html}</div>`;
  const fit = (s, w, max) => Math.min(max, w / Math.max(1, String(s).length * .72)).toFixed(2); // em that lets s fill w at most

  // ---- the overlay's cards
  const W = 13.5, H = 4.7, GX = 1, GY = .9;
  const cols = (n, p) => p ? (n <= 4 ? Math.min(2, n) : 3) : n <= 3 ? n : n === 4 ? 2 : n <= 6 || n === 9 ? 3 : 4;
  function grid(n, co, s) { const rows = Math.ceil(n / co), w = W * s + GX * s, h = H * s + GY * s, out = []; for (let i = 0; i < n; i++) { const r = Math.floor(i / co), inRow = r < rows - 1 ? co : n - r * co; out.push([(i % co - (inRow - 1) / 2) * w, r * h]); } return { at: out, h: n ? rows * h : 0 }; } // centre x, top y
  function cards(c) {
    const d = c.d, p = d.phase, por = c.portrait, small = .56; let l;
    if (p === 'write') l = d.givers.flatMap(id => Array.from({ length: d.need }, (_, k) => ({ k: id + '-' + k, by: id, empty: !d.wrote.includes(id) })));
    else if (p === 'check') l = c.my ? c.my.list : d.slots;
    else l = p === 'guess' ? (c.my ? c.my.list : d.clues) : d.clues;
    const size = n => { const co = cols(n, por); return Math.ceil(n / co) > 2 ? 1 : +Math.min(1.35, (por ? 42 : 58) / (co * (W + GX))).toFixed(3); }; // few cards: bigger ones
    const place = {}, put = (items, co, s, y) => { const g = grid(items.length, co, s); items.forEach((x, i) => { place[x.k] = [g.at[i][0], g.at[i][1] + y, s]; }); return y + g.h; }; let h;
    if (p === 'guess') { const on = l.filter(x => x.on !== false), off = l.filter(x => x.on === false); h = put(on, cols(on.length, por), size(on.length), 0); h = put(off, por ? 4 : 7, small, h + (off.length ? .4 : 0)); }
    else if (p === 'result') h = put([...l].sort((a, b) => b.on - a.on), por ? 5 : 7, small, 0);
    else h = put(l, cols(l.length, por), size(l.length), 0);
    // when each card turns over, and when the doubles meet
    const at = timing(c), rk = roundKey(c); if (L.round !== rk) { L.round = rk; L.up = {}; }
    const t = {}, hit = {}; let burst = '';
    if (p === 'check' && c.my) {
      l.forEach((x, i) => { t[x.k] = .6 + i * .5; });
      const end = 1.3 + l.length * .5;
      [...new Set(l.filter(x => x.why === 'same').map(x => x.to))].forEach((g, gi) => {
        const m = l.filter(x => x.to === g), cx = m.reduce((a, x) => a + place[x.k][0], 0) / m.length, cy = m.reduce((a, x) => a + place[x.k][1], 0) / m.length, t0 = end + gi;
        m.forEach(x => { const dx = cx - place[x.k][0], dy = cy - place[x.k][1]; hit[x.k] = { dx: (dx * .72).toFixed(2), dy: (dy * .72).toFixed(2), t0: at(t0) }; });
        burst += `<i class=joburst data-k="b${g}" style="left:calc(50% + ${cx.toFixed(2)}em);top:${(cy + H / 2).toFixed(2)}em;animation-delay:${at(t0 + .42)}s"></i>`;
      });
      l.forEach(x => { if (!(x.k in L.up)) L.up[x.k] = { flip: at(t[x.k]), x: hit[x.k] ? at(end + [...new Set(l.filter(y => y.why === 'same').map(y => y.to))].indexOf(x.to) + .45) : at(t[x.k] + .6) }; });
    }
    else if (p !== 'write') l.forEach((x, i) => { L.up[x.k] = { flip: p === 'guess' && !c.my ? +(.4 + i * .35 + at(0)).toFixed(2) : -9, x: -9 }; }); // already open
    return `<div class=jocards data-k=cards style="height:${(h - GY * .5).toFixed(2)}em">${l.map(x => {
      const [px, py, s] = place[x.k], u = L.up[x.k], up = x.w != null, b = hit[x.k], off = up && x.on === false;
      return `<div class="joc${x.empty ? ' empty' : ''}${off ? ' off' : ''}" data-k="${esc(x.k)}" style="left:calc(50% + ${(px - W / 2).toFixed(2)}em);top:${py.toFixed(2)}em;--s:${s};--xd:${off && !x.hand && u ? u.x : 0}s">${x.empty ? `<div class=jowait>${c.n(x.by)}<span class=dots></span></div>`
        : `<div class=jos data-k=s${b ? ` style="--dx:${b.dx}em;--dy:${b.dy}em;animation:josmash .85s ${b.t0}s backwards cubic-bezier(.5,0,.4,1)"` : ''}><div class="jofl${up ? ' up' : ''}"${up && u ? ` style="animation-delay:${u.flip}s"` : ''}><b class=jof style="font-size:${fit(x.w || '', W - 1.2, 2.1)}em">${up ? esc(x.w) : ''}</b><b class=job style="font-size:${fit(c.name(x.by), W - 3, 1.35)}em">${c.n(x.by)}</b></div>${off ? '<i class=jox data-k=x></i>' : ''}</div>`}</div>`; }).join('')}${burst}</div>`;
  }

  // ---- shared bits
  const deck = (c, cls = '', dl = 0) => { const d = c.d; return `<div class="jodeck ${cls}" data-k=deck${cls ? ` style="animation-delay:${dl}s"` : ''}><span class=jopips>${'<i class=w></i>'.repeat(d.won)}${'<i></i>'.repeat(d.left)}${'<i class=l></i>'.repeat(d.lost)}</span><b>${d.won} won</b><span class=gkh>${d.left ? d.left + ' to go' : 'No cards left'}</span></div>`; };
  const mystery = (w, s, cls = '') => `<div class="joword ${cls}" data-k=word><b style="font-size:${fit(w, s, 1)}em">${esc(w)}</b></div>`;
  const STAMP = { right: 'Right!', wrong: 'Wrong', pass: 'Pass', none: 'No clues' };
  const says = c => { const r = c.d.found; return r.outcome === 'none' ? 'Every clue was cancelled' : c.n(r.guesser) + (r.guess ? ' says' : ' passes'); };
  const said = (c, at) => { const r = c.d.found; if (!r.guess) return '';
    let i = 0; const words = r.guess.split(' ').map(w => `<span class=joletw>${[...w].map(x => `<i style="animation-delay:${at(.9 + Math.min(1.1, i++ * .09))}s">${esc(x)}</i>`).join('')}</span>`).join(' ');
    return `<div class=joguess data-k=g style="font-size:${fit(r.guess, 24, 1)}em">${words}</div>`; };
  // what it did to the deck. A guess accepted afterwards shows at once
  const stamp = (c, at) => { const r = c.d.found, dl = r.by ? 0 : at(2.6); return `<div class="jostamp ${r.outcome}" data-k="st-${r.outcome}" style="animation-delay:${dl}s">${STAMP[r.outcome]}</div>${r.outcome === 'right' ? `<div class=joconf data-k=conf>${Array.from({ length: 22 }, (_, i) => `<i style="--a:${i * 47 % 360}deg;--r:${9 + i * 7 % 9}em;--c:${['#e8432e', '#fff', '#0d8a7a', '#1d2b33'][i % 4]};animation-delay:${dl + .1}s"></i>`).join('')}</div>` : ''}`; };
  const effect = c => { const r = c.d.found, d = c.d; return r.by ? `${c.n(r.by)} counted it as right: a card won.` : ({ right: 'A card won.', pass: 'Only this card is lost.', none: 'No clue left to show, so the card is lost.' })[r.outcome] || (r.near ? 'So close! ' : '') + 'This card is lost' + ({ next: ', and the next one with it.', won: ', and a won card with it.' }[d.also] || '.'); };

  // ---- the overlay
  function board(c) {
    const d = c.d, p = d.phase, at = timing(c), g = d.guesser ? c.n(d.guesser) : '', clock = d.endsAt && (p === 'write' || p === 'guess') ? ` <span class=joclk>${c.clock(d.endsAt)}</span>` : '';
    if (p === 'wait') return `<div class=johd>Waiting for players<span class=dots></span></div>${deck(c)}`;
    if (p === 'pick') return `<div class=johd data-k=hd>${g} picks a number</div><div class=jonums data-k=nums>${[1, 2, 3, 4, 5].map(n => `<b class="${d.gone.includes(n) ? 'gone' : ''}">${n}</b>`).join('')}</div>${d.gone.length ? '<div class=gkh>The others didn\'t know that one. Another!</div>' : ''}${deck(c)}`;
    if (p === 'result') return `${c.my ? mystery(d.found.word, 15) : late(d.found.by ? 0 : at(2.4), mystery(d.found.word, 15), 'wl')}<div class=joline data-k=ln>${says(c)}</div><div class="josaid${d.found.outcome === 'wrong' ? ' shake' : ''}" data-k=said style="--sd:${at(2.7)}s">${said(c, at)}${stamp(c, at)}</div>${late(d.found.by ? 0 : at(3.1), effect(c), 'ef-' + d.found.outcome, 'joeff')}${cards(c)}${deck(c, 'jolate', at(3.1))}`;
    const line = p === 'write' ? `Everyone but ${g} writes ${d.need > 1 ? 'two clues' : 'one clue'}${clock}` : p === 'check' ? 'Any two the same?' : `${g}, what's the word?${clock}`;
    return `${c.my ? mystery(c.my.word, 15) : ''}<div class=joline data-k=ln>${line}</div>${p === 'guess' && !c.my && !d.clues.length ? '' : cards(c)}${p === 'guess' && !c.my && d.hidden ? `<div class=gkh>${d.hidden} cancelled</div>` : ''}${deck(c)}`;
  }

  // ---- the room page
  const why = (c, x) => x.on ? (x.hand ? 'kept' : '') : x.hand || !x.why ? 'cancelled' : x.why === 'word' ? 'gives it away' : 'match';
  const paper = (c, x) => `<span class="jop${x.on === false ? ' off' : ''}" data-k="${esc(x.k)}"><b>${esc(x.w)}</b><small>${c.n(x.by)}</small></span>`;
  const pills = c => `<div class="gkppl gkc" data-k=pl>${c.d.givers.map(id => { const ok = c.d.wrote.includes(id); return `<span class="${ok ? 'jook' : ''}" data-k="l${esc(id)}">${ok ? '✓ ' : ''}${c.n(id)}${ok ? '' : '<span class=dots></span>'}</span>`; }).join('')}</div>`;
  const field = (n, ph) => `<input class=field name=${n} data-k=${n} maxlength=24 placeholder="${ph}" autocomplete=off autocapitalize=off required>`;
  function main(c) {
    const d = c.d, p = d.phase, my = c.my, me = d.guesser === c.id && c.inGame, g = d.guesser ? c.n(d.guesser) : '', at = timing(c);
    const head = `<div class=gkrow data-k=hd>${deck(c, p === 'result' ? 'jolate' : '', p === 'result' ? at(3.1) : 0)}<span style="flex:1"></span>${d.endsAt && (p === 'write' || p === 'guess') ? c.clock(d.endsAt) : ''}</div>`;
    const big = (t, sub) => `<div class="gkbig gkc" data-k=big>${t}</div>${sub ? `<p class="gkh gkc" data-k=sub>${sub}</p>` : ''}`;
    if (p === 'wait') return head + big('Waiting for players<span class=dots></span>', 'Just One needs at least three. The next card comes as soon as somebody joins.');
    if (p === 'pick') return head + (me ? big(d.gone.length ? 'They don\'t know that word. Pick another number' : 'You\'re guessing! Pick a number', d.gone.length ? '' : 'It chooses the word. Everyone but you will see it.') + `<div class=jopick data-k=pick>${[1, 2, 3, 4, 5].map(n => c.btn(String(n), 'number', { n }, 'big pri', d.gone.includes(n) ? 'disabled' : '')).join('')}</div>`
      : big(`${g} picks a number<span class=dots></span>`, c.inGame ? 'You\'ll see the word in a moment. Don\'t say it out loud!' : ''));
    if (p === 'write') {
      if (my) return head + mystery(my.word, 12) + (my.clues ? `<div class="gkc jorow" data-k=mine>${my.clues.map((w, i) => paper(c, { k: 'm' + i, w, by: c.id })).join('')}</div><div class="gkrow gkc" data-k=ch>${c.btn('Change my clue' + (my.clues.length > 1 ? 's' : ''), 'change', null, 'sm ghost')}</div>`
        : `<form data-m=clue data-k=cf class=${d.need > 1 ? 'jotwo' : ''}>${field('clue', d.need > 1 ? 'First clue' : 'One word')}${d.need > 1 ? field('clue2', 'Second clue') : ''}<button class="btn pri">Send</button></form><p class="gkh gkc" data-k=tip>${d.need > 1 ? 'Two different clues' : 'One word'} for ${g}. The same as somebody else's? Both are cancelled.</p>`) + pills(c)
        + `<div class="gkrow gkc" data-k=un>${c.btn('We don\'t know this word', 'unknown', null, 'sm ghost', 'data-sure="Swap it for another?"')}</div>`;
      return head + big(me ? 'They\'re writing your clues<span class=dots></span>' : 'Clues are being written<span class=dots></span>', me ? 'Keep your eyes off the stream: it shows the word.' : `For ${g}, who has to guess the word.`) + pills(c);
    }
    if (p === 'check') {
      if (!my) return head + big('They\'re comparing the clues<span class=dots></span>', me ? 'Matching clues are cancelled. You see what\'s left.' : '');
      const left = my.list.filter(x => x.on).length;
      return head + `<div class="gkc" data-k=wd>The word: <b class=joinl>${esc(my.word)}</b></div><div class=jolist data-k=list>${my.list.map(x => c.btn(`<b>${esc(x.w)}</b><small>${c.n(x.by)}${why(c, x) ? ' · ' + why(c, x) : ''}</small><i>${x.on ? '✓' : '✕'}</i>`, 'toggle', { k: x.k, on: !x.on }, 'jot' + (x.on ? '' : ' off'), `data-k="${esc(x.k)}" aria-pressed=${x.on}`)).join('')}</div>
        <p class="gkh gkc" data-k=tip>Same word family, or not a fair clue? Tap to cancel it. Tap again to bring it back.</p><div class="gkrow gkc" data-k=go>${my.ready ? '<span class=gkh>On its way…</span>' : c.btn(left ? `Show ${g} ${left === 1 ? 'the one clue left' : left + ' clues'}` : 'No clue left: lose this card', 'show', null, left ? 'pri big' : 'red big', left ? '' : 'data-sure="Sure?"')}${d.endsAt ? `<span class=gkh>${c.clock(d.endsAt)}</span>` : ''}</div>`;
    }
    if (p === 'guess') {
      if (me) return head + `<div class=gkc data-k=t><b class=gkbig>What's the word?</b></div><div class="gkc jorow big" data-k=cl>${d.clues.map(x => paper(c, x)).join('')}</div>${d.hidden ? `<p class="gkh gkc" data-k=hid>${d.hidden} cancelled</p>` : ''}
        <form data-m=guess data-k=gf><input class=field name=guess maxlength=40 placeholder="Your one guess" autocomplete=off required><button class="btn pri">Guess</button></form><div class="gkrow gkc" data-k=ps>${c.btn('Pass', 'pass', null, 'ghost', 'data-sure="Pass on this one?"')}<span class=gkh>A pass loses this card. A wrong guess loses the next one too.</span></div>`;
      return head + (my ? mystery(my.word, 12) : '') + big(`${g} is thinking<span class=dots></span>`, my ? 'Say nothing. Not even with your eyebrows.' : '') + `<div class="gkc jorow" data-k=cl>${(my ? my.list : d.clues).map(x => paper(c, x)).join('')}</div>`;
    }
    const r = d.found, giver = c.inGame && d.givers.includes(c.id), dl = r.by ? 0 : at(2.4);
    return head + `<div class="josaid${r.outcome === 'wrong' ? ' shake' : ''}" data-k=said style="--sd:${at(2.7)}s"><div class=josay data-k=say>${says(c)}</div>${said(c, at)}${stamp(c, at)}</div>${late(dl, `<div class=gkc>${r.outcome === 'right' ? 'It was' : 'The word was'} <b class=joinl>${esc(r.word)}</b><div class=gkh>${effect(c)}</div></div>`, 'wl')}
      ${late(at(3.9), `<div class="gkrow gkc">${c.inGame ? c.btn(d.left ? 'Next card' : 'See how we did', 'next', null, 'pri big') : ''}${giver && r.outcome === 'wrong' ? c.btn(r.near ? 'Just a typo: count it as right' : 'Count it as right', 'accept', null, r.near ? 'green' : 'sm ghost', 'data-sure="Everyone agrees?"') : ''}</div>`, 'nx')}
      ${late(dl, `<div class="gkc jorow">${d.clues.map(x => paper(c, x)).join('')}</div>`, 'cl')}`;
  }

  // ---- the end
  const VERDICT = [[1, 'Flawless. Are you sharing one brain?'], [.9, 'Spectacular. One slip, and we saw nothing.'], [.75, 'Superb. You clearly talk to each other.'], [.57, 'Good work. The cards are beaten.'], [.4, 'So nearly. One more go?'], [.2, 'Warming up nicely. Very slowly, but nicely.'], [0, 'Well, the company was good.']];
  function over(c) {
    const d = c.d; if (!d.log || !d.log.length) return '';
    return `<div class="gkc joend" data-k=end>${d.result ? '' : `<div class=jofinal><b>${d.won}</b><span>out of ${d.total}</span></div>`}<p>${d.left ? `Stopped with ${d.left} card${d.left > 1 ? 's' : ''} to go.` : VERDICT.find(([x]) => d.won / d.total >= x)[1]}</p>${d.won < d.winAt ? `<p class=gkh>${d.winAt} or more is a win.</p>` : ''}
      <div class="gkppl gkc">${d.log.map(r => `<span class="${r.outcome === 'right' ? 'jook' : 'jono'}">${r.outcome === 'right' ? '✓' : r.outcome === 'wrong' ? '✕' : '–'} ${esc(r.word)}</span>`).join('')}</div></div>`;
  }

  // the clock runs out while somebody is typing: send what's there
  function lastCall(el, c) {
    const f = el.querySelector('form[data-m=clue]'), k = f && c.d.endsAt ? c.t.t + '|' + c.d.endsAt : ''; if (k === L.auto) return; L.auto = k; clearTimeout(L.autoT); if (!k) return;
    L.autoT = setTimeout(() => { const q = el.querySelector('form[data-m=clue]'); if (!q) return; const v = n => q.elements[n] ? q.elements[n].value.trim() : ''; if (v('clue') || v('clue2')) c.send('clue', { clue: v('clue'), clue2: v('clue2'), part: true }); }, Math.max(0, c.d.endsAt - K.now() - 900));
  }
  K.play({
    kind: 'justone', name: 'Just One', wide: true, winText: k => { const [, w, n] = /^(\w+) (.*)$/.exec(k) || [0, '', k]; return (w === 'win' ? 'Everyone wins with ' : 'The cards win, ') + n.replace('/', ' of '); },
    pitch: 'One player has to guess a word. Everyone else writes a one-word clue, and clues that match are thrown out.',
    look: { gnd: '#ffcb1f', ink: '#1d2b33', dim: '#5a4700', bg2: '#fff', bg3: '#ffe58a', line: '#dfa300', frame: '#fff', accent: '#d5341f', on: '#fff', green: '#0b7366', red: '#c22a1c', font: ['Permanent Marker', 'permanent-marker'], cw: .68,
      scene: K.scene((W, H) => { const y = H * .8, pen = (x, y, r, col) => `<g transform="translate(${x} ${y}) rotate(${r})"><rect x=-150 y=-17 width=230 height=34 fill="#fff"/><rect x=-160 y=-17 width=26 height=34 fill="${col}"/><rect x=20 y=-20 width=130 height=40 fill="${col}"/><rect x=20 y=8 width=130 height=12 opacity=.18 /></g>`;
        return `<path fill="#ffcb1f" d="M0 0H${W}V${H}H0z"/><path fill="#ffd74d" d="M${W * .62} 0H${W * .86}L${W * .5} ${y}H${W * .2}z"/><path fill="#f3a712" d="M0 ${y}H${W}V${H}H0z"/><path fill="#e39500" d="M0 ${y}H${W}V${y + 14}H0z"/>${pen(170, H - 62, -14, '#d5341f')}${pen(W - 190, H - 58, 11, '#0d8a7a')}`; }) },
    tour: () => { const D = K.demo; return [
      [D.cards({ t: 'Beach', c: '#1d2b33' }), 'You all play together', 'One player has to guess a word. Everybody else can see it.'],
      [D.cards({ t: 'Sand' }, { t: 'Towel' }, { t: 'Waves' }), 'Write one clue, one word', 'In secret, and without talking about it. The word itself, or part of it, doesn\'t count.'],
      [D.cards({ t: 'Sand', x: 1 }, { t: 'Sand', x: 1 }, { t: 'Towel' }), 'Matching clues disappear', 'Two people wrote the same? Both are gone before the guesser looks. So think of something the others won\'t.'],
      [D.talk('Towel… Waves…', ['“Is it beach?”', 1]), 'One guess', 'The guesser sees the clues that are left. Right wins the card. Wrong loses this card and the next one. Pass loses only this one.'],
      [D.pts(['Full game, 13 cards', 'Win 8'], ['Short game, 7 cards', 'Win 4']), 'Win enough cards', 'Then everyone wins. Somebody else guesses each time.']]; },
    rules: ['You all play together. One player guesses; the others see the mystery word.', 'Everyone else secretly writes <b>one clue, one word</b>. No talking about it! With three players you write two clues each.', 'Clues that are the same, or from the same word family, cancel each other. So do clues that contain the word. Think a bit sideways.',
      'The guesser sees what\'s left and has one guess. Right: a card won. Wrong: this card and the next one are lost. Pass: only this card is lost.', 'Win 8 of the 13 cards (4 of 7 in the short game) and everyone wins.'],
    css: `.joword{align-self:center;display:flex;flex-direction:column;align-items:center;padding:.28em .9em .3em;background:var(--ink);color:#fff;font:38px/1.05 var(--disp);max-width:100%}.joword b{font-weight:400}.joinl{font:1.35em/1 var(--disp)}
.jodeck{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}.jopips{display:inline-flex;gap:3px}.jopips i{width:9px;height:14px;border-radius:2px;background:#fff}.jopips i.w{background:var(--green)}.jopips i.l{background:none;box-shadow:inset 0 0 0 2px var(--line)}
.jopick{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;width:min(100%,460px);margin:0 auto}.jopick .btn{padding:0;height:72px;font-size:30px}.jook{background:var(--green)!important;color:#fff}.jono{opacity:.65}.jotwo{flex-wrap:wrap}.jotwo .field{flex:1 1 130px!important}.jotwo .btn{flex:1 1 90px}
.jorow{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.jop{display:inline-flex;flex-direction:column;align-items:center;padding:7px 14px 5px;border-bottom:6px solid #c97b1a;background:#fff;color:var(--ink);max-width:100%}.jop b{font:18px/1.2 var(--disp);overflow-wrap:anywhere}.jop small{font-size:11px;opacity:.65}.jop.off{background:#f3e2ab;color:#6d5b22}.jop.off b{text-decoration:line-through;text-decoration-color:#e5534b;text-decoration-thickness:3px}.jorow.big .jop{padding:11px 18px 8px}.jorow.big .jop b{font-size:clamp(22px,6cqw,30px)}
.jolist{display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:7px}.btn.jot{display:grid;grid-template-columns:1fr auto;justify-items:start;text-align:left;padding:7px 12px;gap:0 10px;min-height:50px;background:#fff;color:var(--ink);white-space:normal}.jot b{font:18px/1.2 var(--disp);overflow-wrap:anywhere}.jot small{font-size:12px;opacity:.7;grid-column:1}.jot i{grid-column:2;grid-row:1/3;font-style:normal;font-size:20px;color:#2a8a5b}.jot.off{background:#f3e2ab;color:#6d5b22}.jot.off b{text-decoration:line-through;text-decoration-color:#e5534b;text-decoration-thickness:3px}.jot.off i{color:var(--red)}
.jolate{animation:jolate .5s both}@keyframes jolate{from{opacity:0;visibility:hidden;transform:translateY(10px)}}
.josaid{position:relative;text-align:center;padding:4px 0 8px;font-size:32px}.josay{font-size:17px;font-weight:700}.joguess{font-family:var(--disp);line-height:1.15}.joletw{display:inline-block;white-space:nowrap}.joguess i{display:inline-block;font-style:normal;animation:jolet .3s both cubic-bezier(.3,1.6,.6,1)}@keyframes jolet{from{opacity:0;transform:scale(.2) translateY(.6em)}}
.jostamp{display:inline-block;margin-top:.15em;padding:.05em .5em;background:var(--ink);font-family:var(--disp);line-height:1.15;transform:rotate(-7deg);animation:jostamp .42s both cubic-bezier(.3,1.3,.6,1);color:#fff}.jostamp.right{background:var(--green)}.jostamp.wrong{background:var(--red)}@keyframes jostamp{from{opacity:0;transform:rotate(12deg) scale(3.4)}60%{opacity:1}}
.shake{animation:joshake .45s var(--sd) backwards}@keyframes joshake{20%{transform:translateX(-10px)}40%{transform:translateX(9px)}60%{transform:translateX(-6px)}80%{transform:translateX(3px)}}
.joconf{position:absolute;left:50%;top:65%;pointer-events:none;font-size:14px}.joconf i{position:absolute;width:.7em;height:1em;background:var(--c);opacity:0;animation:joconf 1.3s cubic-bezier(.1,.8,.4,1)}@keyframes joconf{from{opacity:1;transform:rotate(var(--a)) translateY(0)}70%{opacity:1}to{opacity:0;transform:rotate(var(--a)) translateY(calc(-1*var(--r))) rotate(300deg)}}
.joend{display:flex;flex-direction:column;gap:10px;align-items:center}.jofinal{display:flex;align-items:baseline;gap:.25em;font-size:24px;font-weight:700}.jofinal b{font:3.6em/1 var(--disp)}.joend .gkppl>span{text-transform:capitalize;font-size:14px;padding:4px 10px}
#gmb .johd{font:3.4em/1.1 var(--disp)}#gmb .joline{font:2.3em/1.15 var(--disp);text-wrap:balance}#gmb .joclk{margin-left:.3em}#gmb .joword{font-size:4em}
#gmb .jonums{display:flex;gap:1em}#gmb .jonums b{display:grid;place-items:center;width:1.5em;height:1.9em;font:4.8em var(--disp);background:#fff;border-bottom:.14em solid #c97b1a}#gmb .jonums .gone{opacity:.25;text-decoration:line-through}
#gmb .jodeck{font-size:1.3em;gap:.8em}#gmb .jodeck .gkh{font-size:1em}#gmb .jopips{gap:.3em}#gmb .jopips i{width:.95em;height:1.4em;border-radius:.2em}
.jocards{position:relative;width:100%;flex:none}.joc{position:absolute;width:13.5em;height:4.7em;transform:scale(var(--s));transform-origin:50% 0;transition:left .7s cubic-bezier(.4,0,.2,1),top .7s cubic-bezier(.4,0,.2,1),transform .7s cubic-bezier(.4,0,.2,1)}
.jowait{height:100%;display:flex;align-items:center;justify-content:center;border:.16em dashed #b98500;color:var(--dim);font-weight:700;font-size:1em}.jos{position:relative;height:100%;perspective:40em}
.jofl{position:relative;height:100%;transform-style:preserve-3d;transform:rotateX(180deg);animation:jodrop .5s backwards cubic-bezier(.3,1.4,.6,1)}.jofl.up{transform:none;animation:joflip .55s both cubic-bezier(.4,1.2,.6,1)}@keyframes jodrop{from{opacity:0;transform:rotateX(180deg) translateY(7em) rotate(14deg)}}@keyframes joflip{from{transform:rotateX(180deg)}}
.jof,.job{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;backface-visibility:hidden;-webkit-backface-visibility:hidden;font-weight:800}.jof{background:#fff;color:var(--ink);font-family:var(--disp);font-weight:400}.jof::after,.job::after{content:'';position:absolute;left:-.4rem;right:-.4rem;bottom:-.5rem;height:.9rem;background:#c97b1a}.job{transform:rotateX(180deg);background:#0d8a7a;color:#fff}
.off .jof{animation:jooff .3s var(--xd) both}@keyframes jooff{to{background:#f3e2ab;color:#6d5b22}}.jox{position:absolute;left:-3%;right:-3%;top:calc(50% - .2em);height:.42em;background:#d5341f;transform:rotate(-9deg);animation:jox .25s var(--xd) backwards}@keyframes jox{from{transform:rotate(-9deg) scaleX(0)}}
@keyframes josmash{0%{transform:none;z-index:3}18%{transform:translate(calc(var(--dx)*-.18),calc(var(--dy)*-.18)) scale(1.06)}50%{transform:translate(var(--dx),var(--dy)) scale(1.1)}56%{transform:translate(calc(var(--dx)*.8),calc(var(--dy)*.8)) rotate(7deg)}100%{transform:none}}
.joburst{position:absolute;width:9em;height:9em;margin:-4.5em;opacity:0;pointer-events:none;background:radial-gradient(#fff 0 30%,#d5341f 31%);clip-path:polygon(50% 0,60% 30%,85% 10%,75% 38%,100% 45%,77% 58%,92% 85%,63% 73%,55% 100%,42% 74%,15% 92%,25% 62%,0 55%,24% 40%,8% 14%,39% 28%);animation:joburst .5s}@keyframes joburst{0%{opacity:0;transform:scale(.2)}25%{opacity:1}60%{opacity:1;transform:scale(1.15) rotate(12deg)}100%{opacity:0;transform:scale(1.4) rotate(18deg)}}
#gmb .josaid{font-size:4.4em;padding:0}#gmb .joconf{font-size:.28em}#gmb .joconf i{width:1.2em;height:1.8em}#gmb .joeff{font-size:1.5em;font-weight:700}#gmb .jofinal{font-size:2.4em}#gmb .joend p{font-size:1.7em}#gmb .joend p.gkh{font-size:1.2em}#gmb .joend .gkppl{max-width:46em}#gmb .joend .gkppl>span{font-size:1em}#gmb.tall .joword{font-size:3em}`,
    main, board, over,
    after(el, c) { if (c.room) lastCall(el, c); },
    hostTools: c => { const p = c.d.phase; return (p === 'write' ? c.btn('Enough clues, go on', 'close', null, 'sm ghost', c.d.wrote.length ? 'data-sure="Go on now?"' : 'disabled') : '') + (['pick', 'write', 'check', 'guess'].includes(p) ? c.btn('Skip this card', 'skip', null, 'sm ghost', 'data-sure="Skip? No card lost"') : '') + (p === 'result' && !c.inGame ? c.btn('Next card', 'go', null, 'sm') : ''); },
    status: c => { const g = c.d.guesser && c.name(c.d.guesser); return { wait: 'Waiting for players', pick: `${g} picks a number`, write: `Clues for ${g}`, check: 'Comparing clues', guess: `${g} is guessing`, result: 'The answer…' }[c.d.phase]; },
    turn: c => ({ pick: 'Pick a number', write: 'Write your clue', check: 'Compare the clues', guess: 'What\'s the word?' })[c.d.phase],
    tile: (c, id) => ({ tags: c.d.guesser === id ? ['Guesser'] : [], card: c.d.phase === 'write' && c.d.wrote.includes(id) || c.d.phase === 'check' && c.d.slots.some(x => x.by === id) ? { back: true, label: 'Clue', color: '#0d8a7a', ink: '#fff' } : null }),
    stop() { clearTimeout(L.autoT); L.auto = ''; },
  });
})();
