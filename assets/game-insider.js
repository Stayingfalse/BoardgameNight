// Insider on the page (rules: play/insider.js, kit: assets/game-ui.js, guide: docs/GAMES.md)
(function () {
  const K = GAME_KIT, SEC = 13; // how long the reveal runs (REVEAL_MS in the rules)
  const RED = '#d4152f', GOLD = '#fff0e0', PLUM = '#4d0b30', CREAM = '#fff0e0';
  const SAY = { yes: 'Yes', no: 'No', dunno: 'I don\'t know' };
  const L = { key: '', open: false, t: null, got: '', rkey: '', r0: 0 }; // this page only: is my card face up, is the Master picking who guessed it, the reveal's clock
  const shut = '<svg class=ineye viewBox="0 0 100 60" aria-hidden=true><path d="M8 22Q50 62 92 22M22 38L14 48M50 43V56M78 38L86 48" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round"/></svg>';
  const open = '<svg class=ineye viewBox="0 0 100 60" aria-hidden=true><path d="M4 30Q50 -14 96 30Q50 74 4 30Z" fill="#fff"/><circle cx="50" cy="30" r="17" fill="#4d0b30"/><circle cx="56" cy="24" r="4.5" fill="#fff"/></svg>';
  const redraw = c => GAME_UI.insider.redraw(c.S);
  const min = ms => { const s = Math.round(ms / 1000), m = Math.floor(s / 60); return m ? `${m}:${String(s % 60).padStart(2, '0')}` : s + ' seconds'; };
  const cap = w => K.esc(w.charAt(0).toUpperCase() + w.slice(1));
  const roundKey = c => [c.t.t, c.t.match, c.d.round, c.d.master].join();

  // ---- your own card: covered until tapped, and it covers itself again. Every card is the same colour, so its glow on a face gives nothing away.
  function peek(c, always) {
    const slim = c.d.phase === 'ask' && c.d.master === c.id ? ' slim' : '';
    const m = c.my; if (!m || !m.role) return ''; if (L.key !== roundKey(c)) { L.key = roundKey(c); L.open = false; }
    const up = always || L.open;
    if (!up) return `<button type=button class="inpk${slim}" data-peek data-k=pk>${shut}<span><b>${m.role === 'master' ? 'The secret word' : 'Your secret card'}</b><small>Tap to look. Mind your camera!</small></span></button>`;
    const x = m.role === 'master' ? ['The word is', cap(m.word), 'Only you and the Insider know it.'] : m.role === 'insider' ? ['You are the Insider. The word is', cap(m.word || ''), 'Steer them to it, and don\'t get noticed.'] : ['You are', 'Not the Insider', 'Find the word. Watch who seems to know it.'];
    return `<button type=button class="inpk up${slim}" data-peek data-k=pk><span><small>${x[0]}</small><b class=inw>${x[1]}</b><small>${x[2]}</small>${always ? '' : '<small class=inhide>Tap to cover</small>'}</span></button>`;
  }
  const pills = (c, ids, ok) => `<div class="gkppl gkc" data-k=pl>${ids.map(id => `<span class="${ok.includes(id) ? 'inok' : ''}" data-k="v${K.esc(id)}">${ok.includes(id) ? '✓ ' : ''}${c.n(id)}</span>`).join('')}</div>`;
  const voting = c => c.d.cast.filter(id => c.playing(id) && (c.d.phase === 'suspect' || id !== c.d.guesser));
  const answer = c => { const a = c.d.ans; return a ? `<div class="inans ${a.a}" data-k="a${a.n}">${SAY[a.a]}</div>` : ''; };
  const word = (c, w, note) => `<div class=inword data-k=word><small>${note}</small><b>${cap(w)}</b></div>`;

  // ---- how people voted
  function tally(c, votes) {
    const yn = k => Object.keys(votes).filter(id => votes[id] === k), row = (k, l) => `<div class="${k}"><b>${l} <i>${yn(k).length}</i></b><span>${yn(k).map(id => c.n(id)).join(', ') || '–'}</span></div>`;
    return `<div class=intl data-k=tl>${row('yes', 'Yes')}${row('no', 'No')}</div>`;
  }
  function ranking(c, votes) {
    const l = [...new Set(Object.values(votes))].map(id => [id, Object.keys(votes).filter(v => votes[v] === id)]).sort((a, b) => b[1].length - a[1].length);
    return l.length ? `<div class="intl who" data-k=tl>${l.map(([id, by]) => `<div><b>${c.n(id)} <i>${by.length}</i></b><span>${by.map(v => c.n(v)).join(', ')}</span></div>`).join('')}</div>` : '<p class=gkh data-k=tl>Nobody voted.</p>';
  }

  // ---- the reveal: the votes, the accused, their card turns over, and if they were wrong the real Insider's card. The same moment on every screen:
  // timed from the server's clock, and worked out once per round so a redraw doesn't start it again.
  const verdict = (c, r) => r.how === 'time' ? 'Everybody loses!' : r.caught ? 'Caught! Everyone else wins' : `${c.n(r.insider)} fooled you all`;
  function reveal(c) {
    const still = c.d.phase !== 'reveal'; // afterwards, on the scores: the finished picture
    const r = c.d.found || c.d.last, k = [c.t.t, c.t.match, r.round].join();
    if (L.rkey !== k) { L.rkey = k; L.r0 = c.d.phase === 'reveal' && c.d.endsAt ? Math.max(0, SEC - (c.d.endsAt - K.now()) / 1000) : 99; }
    const at = s => `--d:${(s - L.r0).toFixed(2)}s`, late = (s, h, key, cls = '') => `<div class="inlate ${cls}" data-k="${key}" style="${at(s)}">${h}</div>`;
    const card = (id, s, turn, key) => { const bad = id === r.insider; return `<div class="incard${bad ? ' bad' : ''}${key === 'c2' ? ' two' : ''}" data-k="${key}" style="${at(s)};--t:${(turn - L.r0).toFixed(2)}s"><i><b class=bk>${shut}<span>${r.how === 'time' ? 'The Insider' : key === 'c1' ? c.n(id) : 'The real Insider'}</span></b><b class=fr>${bad ? open : shut}<span>${c.n(id)}</span><small>${bad ? 'The Insider' : 'Not the Insider'}</small></b></i></div>`; };
    const time = r.how === 'time', wrong = !time && !r.caught, end = time ? 6 : wrong ? 9.6 : 6.4;
    const head = time ? 'Nobody found the word' : r.how === 'accuse' ? `The room accuses ${c.n(r.accused)}` : r.how === 'tie' ? `The tie-break: ${c.n(r.accused)}` : `Most votes: ${c.n(r.accused)}`;
    return `<div class="inrv${still ? ' still' : ''}" data-k="${still ? 'rs' : 'rv'}">${late(.2, time ? 'Time\'s up!' : r.how === 'accuse' ? `Is ${c.n(r.guesser)} the Insider?` : 'Who is the Insider?', 'q', 'gkh')}
      ${still && !c.room ? '' : late(.4, time ? word(c, r.word, 'The word was') : r.how === 'accuse' ? tally(c, r.first || {}) : ranking(c, r.votes || {}), 'vt', 'inful')}
      ${late(2, head, 'hd', 'inhd')}
      <div class=incards data-k=cs>${time ? card(r.insider, 2.4, 4.4, 'c1') : card(r.accused, 2.2, 4.8, 'c1')}${wrong ? card(r.insider, 6.4, 8.2, 'c2') : ''}</div>
      ${late(end, verdict(c, r), 'vd', 'gkwin' + (r.caught ? ' good' : ' bad'))}
      ${!still && (r.caught || wrong) ? `<div class=inflash data-bleed data-k=fl style="--d:${((wrong ? 8.6 : 5.2) - L.r0).toFixed(2)}s"></div>` : ''}</div>`;
  }
  const recap = (c, max) => c.d.rounds && c.d.rounds.length && max > 0 ? `<div class=inre>${c.d.rounds.slice(-max).map(r => `<div><b>${cap(r.word)}</b><span>${r.how === 'time' ? `not found (Insider: ${c.n(r.insider)})` : r.caught ? `${c.n(r.insider)} was caught` : `${c.n(r.insider)} got away with it`}</span></div>`).join('')}</div>` : '';
  const scores = c => c.d.last && Object.keys(c.d.totals).length ? K.scores(c, c.d.totals, c.d.last.got) : '';
  const of = c => typeof c.d.opts.rounds === 'number' && c.d.opts.rounds ? ` of ${c.d.opts.rounds}` : '';

  function main(c) {
    const d = c.d, p = d.phase, role = c.my && c.my.role, boss = role === 'master' || c.inGame && d.master === c.id, dealt = c.inGame && d.cast.includes(c.id), M = d.master ? c.n(d.master) : '';
    const ticking = d.endsAt && !['reveal', 'scores', 'cleared'].includes(p), late = c.inGame && !dealt && p !== 'scores' && p !== 'reveal';
    const G = d.guesser ? c.n(d.guesser) : '', names = (move, ids, on) => `<div class=innames data-k="nm-${move}">${ids.map(id => c.btn(c.n(id), move, move === 'vote' ? { v: id } : { id }, 'big ' + (on === id ? 'pri' : ''))).join('')}</div>`;
    let h = `<div class=gkrow data-k=hd><span class=pill>Round ${d.round}${of(c)}</span>${M ? `<span class=gkh>${boss ? '<b class=ingold>You\'re the Master</b>' : `Master: <b>${M}</b>`}</span>` : ''}<span style="flex:1"></span>${ticking ? '' + c.clock(d.endsAt) : ''}</div>`;
    if (late) h += '<p class=gkh data-k=lt>You\'re in from the next round.</p>';
    const pickWho = d.cast.filter(id => id !== d.master);
    if (p === 'word') {
      if (role === 'master') h += `<h3 data-k=t>Everyone has to guess this word</h3>${peek(c, true)}${c.btn('Use this word', 'use', null, 'pri big')}${c.my.swaps ? c.btn(`Another word (${c.my.swaps} left)`, 'swap', null, 'ghost') : '<p class="gkh gkc">No more swaps.</p>'}`;
      else h += `<div class="gkbig gkc" data-k=t>${M} is picking the secret word<span class=dots></span></div><p class="gkh gkc" data-k=t2>Then everyone gets a card. One of you will be the Insider.</p>`;
    } else if (p === 'look') {
      if (boss) h += `<div class="gkbig gkc" data-k=t>Everyone is looking at their card</div>${peek(c)}`;
      else if (dealt) h += `<h3 class=gkc data-k=t>${d.looked.includes(c.id) ? 'Got it? The questions start in a moment' : 'Look at your card'}</h3>${peek(c)}`;
      else h += '<div class="gkbig gkc" data-k=t>Everyone is looking at their card</div>';
      h += pills(c, d.cast.filter(id => id !== d.master && c.playing(id)), d.looked);
    } else if (p === 'ask' && boss) {
      const who = L.got === roundKey(c) + c.d.phase;
      h += who ? `<h3 data-k=w>Who said the word?</h3>${names('got', pickWho)}<button type=button class="btn ghost" data-got=0 data-k=bk>Back to the questions</button>`
        : `<div class=inbtn data-k=ab>${c.btn('Yes', 'answer', { a: 'yes' }, 'big yes')}${c.btn('No', 'answer', { a: 'no' }, 'big no')}${c.btn('I don\'t know', 'answer', { a: 'dunno' }, 'big')}</div><button type=button class="btn pri big" data-got=1 data-k=gt>They got it!</button>${peek(c)}<p class="gkh gkc" data-k=ct>${d.ans ? `Last answer: <b>${SAY[d.ans.a]}</b> · ${d.ans.n} so far` : 'They ask out loud, you tap. Say it too, if you like.'}</p>`;
    } else if (p === 'ask') h += `<div class=inlast data-k=la>${answer(c) || `<div class="gkbig gkc" data-k=a0>Ask ${M} yes or no questions, out loud</div>`}</div>${d.ans ? `<p class="gkh gkc" data-k=ct>${M}'s answer to question ${d.ans.n}. Keep asking, and shout the word when you know it!</p>` : ''}${peek(c)}`;
    else if (p === 'late') {
      h += boss ? `<h3 data-k=w>Time's up! Did somebody just get it?</h3>${names('got', pickWho)}${c.btn('No, nobody got it', 'nobody', null, 'big red')}` : `<div class="gkbig gkc" data-k=t>Time's up!</div><p class=gkc data-k=t2>Did anyone get it in time? ${M} decides.</p>`;
    } else if (p === 'found') {
      L.got = '';
      h += `<div class="gkbig gkc" data-k=t>${d.guesser === c.id ? 'You' : G} got it!</div>` + (boss ? `<p class="gkh gkc" data-k=t2>The word comes out in a few seconds. Wrong name? Tap the right one.</p>${names('got', pickWho, d.guesser)}${c.btn('Back, it\'s not found yet', 'back', null, 'ghost', 'data-k=bk2')}` : `<p class="gkh gkc" data-k=t2>The word comes out in a moment<span class=dots></span></p>`);
    } else if (p === 'talk') {
      h += word(c, d.word, `${d.guesser === c.id ? 'You' : G} guessed it in ${min(d.took)}`) + `<div class="gkbig gkc" data-k=t>Who knew the word all along?</div><p class="gkh gkc" data-k=t2>Talk it over. Who asked the clever questions? First you vote on ${d.guesser === c.id ? 'yourself: well, the others do' : G}.</p>`;
      if (boss) h += c.btn('We\'re ready to vote', 'go', null, 'pri big') + (L.got === roundKey(c) + c.d.phase ? `<h3 data-k=w>Who said the word?</h3>${names('got', pickWho, d.guesser)}` : `<button type=button class=link data-got=1 data-k=fx>It wasn't ${G} who guessed it</button>`);
      if (dealt && !boss) h += peek(c);
    } else if (p === 'accuse') {
      h += `<div class="gkbig gkc" data-k=t>Is ${d.guesser === c.id ? 'it you' : G + ' the Insider'}?</div>`;
      if (dealt && d.guesser === c.id) h += '<p class=gkc data-k=t2>The others are voting on you. Look innocent!</p>';
      else if (dealt) h += `<div class="inbtn two" data-k=ab>${c.btn('Yes, it\'s them', 'vote', { v: 'yes' }, 'big ' + (c.my.vote === 'yes' ? 'pri' : ''))}${c.btn('No', 'vote', { v: 'no' }, 'big ' + (c.my.vote === 'no' ? 'pri' : ''))}</div><p class="gkh gkc" data-k=t2>${d.closing ? '<b>Everyone has voted. Last chance to change your mind!</b>' : c.my.vote ? 'You can still change your mind.' : `Secret until everyone has voted. If most say no, ${G} is in the clear for the next vote.`}</p>`;
      h += pills(c, voting(c), d.voted);
    } else if (p === 'cleared') h += `<div class="gkbig gkc" data-k=t>Is ${G} the Insider?</div>${tally(c, d.first || {})}<div class="gkbig gkc" data-k=t2>Not enough. So who is?</div>`;
    else if (p === 'suspect') {
      h += '<div class="gkbig gkc" data-k=t>Who is the Insider?</div>';
      if (dealt) h += names('vote', d.suspects.filter(id => id !== c.id), c.my.vote) + (c.my.vote ? `<p class="gkh gkc" data-k=t3>${d.closing ? '<b>Everyone has voted. Last chance to change your mind!</b>' : 'You can still change your mind.'}</p>` : '') + (d.suspects.includes(c.id) ? '<p class="gkh gkc" data-k=t2>You\'re a suspect too.</p>' : '');
      h += pills(c, voting(c), d.voted);
    } else if (p === 'tie') h += `<div class="gkbig gkc" data-k=t>${d.judge === c.id ? 'It\'s a tie. You decide!' : `It's a tie. ${c.n(d.judge)} decides`}</div>${d.judge === c.id && c.inGame ? names('decide', d.tied) : `<p class=gkc data-k=t2>${c.names(d.tied)}: one of them is about to be accused.</p>`}${ranking(c, d.votes || {})}`;
    else if (p === 'reveal') h += reveal(c);
    else {
      h += c.host ? `<div class=gkrow data-k=nx>${c.btn('Next round', 'next', null, 'pri big', d.short ? 'disabled' : '')}</div>` : '';
      h += d.last ? `<div class="gkbig gkc" data-k=sh>${verdict(c, d.last)}</div><p class="gkh gkc" data-k=sw>The word was <b>${cap(d.last.word)}</b>. The Insider was <b>${c.n(d.last.insider)}</b>.</p>${scores(c)}${reveal(c)}` : `<div class="gkbig gkc" data-k=t>That round was dropped</div><p class=gkc data-k=t2>${K.esc(d.dropped)} Nobody scores.</p>`;
      if (d.short) h += `<p class=gkh data-k=st>${K.esc(d.short)}.</p>`; else if (!c.host) h += '<p class=gkh data-k=st>Waiting for a host to start the next round.</p>';
    }
    return h;
  }

  // ---- the overlay
  const clk = c => c.d.endsAt ? `<div class=inclk data-k=ck>${c.clock(c.d.endsAt)}</div>` : '';
  const secret = c => c.my ? `<div class=insec data-k=isec>${word(c, c.my.word, 'The secret word')}${c.my.insider ? `<div class="inword who" data-k=who><small>The Insider</small><b>${c.n(c.my.insider)}</b></div>` : ''}</div>` : '<div class=inword data-k=word><small>The secret word</small><b>?</b></div>';
  function board(c) {
    const d = c.d, p = d.phase, M = d.master ? c.n(d.master) : '', G = d.guesser ? c.n(d.guesser) : '', big = (t, k = 't') => `<h1 data-k=${k}>${t}</h1>`, small = (t, k = 's') => `<div class=gkh data-k=${k}>${t}</div>`;
    const rd = `<div class=inrd data-k=rd>Round ${d.round}${of(c)}</div>`;
    if (p === 'word') return rd + big(`${M} is picking a word<span class=dots></span>`) + secret(c) + small('One player will secretly know it');
    if (p === 'look') return rd + big('Who is the Insider?') + secret(c) + pills(c, d.cast.filter(id => id !== d.master && c.playing(id)), d.looked) + small('Everyone is looking at their card');
    if (p === 'ask') return secret(c) + `<div class=inlast data-k=la>${answer(c) || `<h1 data-k=a0>Ask ${M} anything</h1>`}</div>` + small(d.ans ? `Question ${d.ans.n}` : 'Yes or no questions only') + clk(c);
    if (p === 'late') return secret(c) + big('Time\'s up!') + small(`Did anyone get it in time? ${M} decides`);
    if (p === 'found') return secret(c) + big(`${G} got it!`) + small('The word is out in a moment');
    if (p === 'talk') return word(c, d.word, `${G} guessed it in ${min(d.took)}`) + big('But who knew it all along?') + clk(c);
    if (p === 'accuse') return big(`Is ${G} the Insider?`) + pills(c, voting(c), d.voted) + small(d.closing ? 'Last chance to change your vote' : 'Voting in secret') + clk(c);
    if (p === 'cleared') return big(`Is ${G} the Insider?`) + tally(c, d.first || {}) + `<div class=inhd data-k=nb>Not enough. So who is?</div>`;
    if (p === 'suspect') return big('Who is the Insider?') + `<div class=insus data-k=su>${d.suspects.map(id => `<div data-k="x${K.esc(id)}">${shut}<b>${c.n(id)}</b></div>`).join('')}</div>` + `<div class=insv data-k=sv><span class=gkh>${d.closing ? 'Last chance to change your vote' : `${d.voted.length} of ${voting(c).length} have voted`}</span>${clk(c)}</div>`;
    if (p === 'tie') return big('It\'s a tie!') + ranking(c, d.votes || {}) + `<div class=inhd data-k=nb>${c.n(d.judge)} decides</div>` + clk(c);
    if (p === 'reveal') return reveal(c);
    return d.last ? `<div class=insplit data-k=sp>${reveal(c)}<div class=insc data-k=sc>${scores(c)}</div></div>` : big('Next round coming up') + small(K.esc(d.dropped));
  }

  // cards on the cameras: a ballot face down, then turned over
  const face = (label, bg, ink) => ({ src: 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 730 539"><rect x="8" y="8" width="714" height="523" rx="60" fill="${bg}" stroke="${ink}" stroke-width="16"/><text x="365" y="290" fill="${ink}" font-family="system-ui,sans-serif" font-weight="800" font-size="${Math.min(230, Math.round(1100 / Math.max(4, [...label].length)))}" text-anchor="middle" dominant-baseline="middle">${K.esc(label)}</text></svg>`), alt: label });
  function tile(c, id) {
    const d = c.d, r = d.found || d.last, tot = d.totals[id], tags = [], short = s => [...s].length > 9 ? [...s].slice(0, 8).join('') + '…' : s; let card = null;
    if (id === (d.master || r && r.master)) tags.push('Master'); if (id === (d.guesser || d.phase === 'reveal' && r.guesser)) tags.push('Guessed it');
    if (c.my && c.my.insider === id) tags.push('Insider'); if (tot) tags.push(tot + ' pts');
    const v = d.phase === 'cleared' ? d.first : d.phase === 'tie' ? d.votes : d.phase === 'reveal' ? (r.how === 'accuse' ? r.first : r.votes) : null;
    if (v && v[id]) card = v[id] === 'yes' ? face('YES', RED, '#fff') : v[id] === 'no' ? face('NO', '#e9e4da', '#26222b') : face(short(c.name(v[id])), CREAM, PLUM);
    else if ((d.phase === 'accuse' || d.phase === 'suspect') && d.voted.includes(id)) card = { back: true, label: 'Voted', color: PLUM, ink: GOLD };
    else if (d.phase === 'scores' && d.last && d.last.insider === id) card = face('INSIDER', RED, '#fff');
    return { tags, card };
  }
  const next = { look: 'Start the questions', ask: 'Stop the questions', late: 'Nobody got it', found: 'Show the word', talk: 'Vote now', accuse: 'Count the votes', cleared: 'Go on', suspect: 'Count the votes', tie: 'Stop waiting' };
  K.play({
    kind: 'insider', name: 'Insider', 
    pitch: 'Find the secret word with yes or no questions. One of you already knows it, and mustn\'t be noticed.',
    look: { gnd: '#a3195f', ink: '#fff0e0', dim: '#f5b9d0', bg2: '#7d1048', bg3: '#8a1350', line: '#cc5290', frame: '#5f0b38', accent: '#fff0e0', on: '#5f0b38', green: '#12795c', red: '#d4152f', font: ['Abril Fatface', 'abril-fatface'], cw: .54, gain: '#fff0e0', low: '#ffd23f',
      scene: K.scene((W, H) => { // somebody is watching: one enormous eye, half hidden behind the edge of the picture
        const x = W / 2, y = H * (H > W ? .62 : .6), w = W * (H > W ? .92 : .56), h = w * .5, f = n => n.toFixed(0); return `<path fill="#a3195f" d="M0 0H${W}V${H}H0z"/><path fill="#b02068" d="M${f(x - w)} ${y}Q${x} ${f(y - 2 * h)} ${f(x + w)} ${y}Q${x} ${f(y + 2 * h)} ${f(x - w)} ${y}Z"/><circle cx=${x} cy=${y} r=${f(h * .93)} fill="#97165a"/><g stroke="#8a1350" stroke-width=16 stroke-linecap=round>${[-3, -2, -1, 1, 2, 3].map(i => `<path d="M${f(x + i * w * .24)} ${f(y - h * (1.06 - Math.abs(i) * .13))}l${i * 16} -70"/>`).join('')}</g>`; }) },
    tour: () => { const D = K.demo; return [
      [D.cards({ t: 'Master', s: 'Knows the word' }, { t: 'Insider', s: 'Knows it too, in secret', c: '#d4152f' }, { t: 'Everyone else', s: 'Has to find it' }), 'You get a secret card', 'The Master knows a secret word, and everybody knows who the Master is. One of the others knows the word as well: the Insider.'],
      [D.talk('Can you eat it?', ['Yes', 1], 'Is it sweet?', ['No', 1]), 'Find the word together', 'Ask the Master yes or no questions, out loud, until somebody says the word. If time runs out, everybody loses, the Insider too.'],
      [D.talk('Is it… made of milk?', ['How did you get to that so fast?', 1]), 'If you\'re the Insider', 'Steer the others to the word without anyone noticing that you know it.'],
      [D.keys(['Yes, it\'s them', '#12795c'], ['No', '#d4152f']), 'Then find the Insider', 'Talk it over, then vote: was it whoever guessed the word? If most say no, everybody votes for someone else.'],
      [D.pts(['Insider caught: everyone else', 2], ['Insider got away', 3], ['Word not found', 0]), 'Points', 'Someone else is the Master each round.']]; },
    rules: ['One player is the Master and knows a secret word. Everyone asks them yes or no questions, out loud, until somebody says the word.', 'One of the others is the <b>Insider</b>: they know the word too, and nobody knows who they are, not even the Master. If the word isn\'t found in time, everybody loses, so the Insider has to help without being noticed.',
      'Word found? Talk about who seemed to know it, for as long as the guessing took. Then everyone else votes on whether the person who <b>guessed the word</b> is the Insider. If most say yes, they\'re accused.', 'If not, everyone votes for somebody else (the Master and the guesser are out of it). Most votes is accused; in a tie the guesser decides.',
      'Insider caught: 2 points for everyone else. Insider got away: 3 points for the Insider. Word not found: nothing for anybody.'],
    css: `.ingold{color:var(--amber)}.ineye{width:3em;height:1.8em;flex:none}.inpk{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;min-height:128px;padding:12px 16px;border-radius:8px;border:0;background:${PLUM};color:${CREAM};cursor:pointer;text-align:left}
.inpk span{display:flex;flex-direction:column;gap:3px}.inpk small{font-size:14px;opacity:.85}.inpk b{font-size:20px;line-height:1.15}.inpk.up{background:${CREAM};color:${PLUM};text-align:center}.inpk .inw{font:31px/1.1 var(--disp)}.inpk .inhide{opacity:.6;font-size:12px}
.inrv.still *{animation:none}.inpk.slim{min-height:58px;padding:6px 12px}.inpk.slim .inw{font-size:24px}
.inbtn{display:grid;grid-template-columns:1fr 1fr;gap:10px}.inbtn .btn{min-height:68px;font-size:22px;padding:10px}.inbtn:not(.two) .btn:last-child{grid-column:1/-1;min-height:52px;font-size:18px}.inbtn .yes{background:var(--green);color:#fff}.inbtn .no{background:var(--red);color:#fff}
.innames{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px}.innames .btn{min-width:0;padding:14px 8px;white-space:normal;overflow-wrap:anywhere}
.inok{background:var(--green)!important;color:#fff}.inlast{display:flex;align-items:center;justify-content:center;min-height:76px}
.inans{font-size:clamp(34px,9cqw,52px);line-height:1;font-family:var(--disp);padding:.25em .7em .32em;background:var(--bg2);color:#fff;animation:inpop .4s cubic-bezier(.3,1.7,.6,1)}.inans.yes{background:var(--green)}.inans.no{background:var(--red)}@keyframes inpop{from{transform:scale(.4);opacity:0}}
.inword{display:flex;flex-direction:column;align-items:center;gap:2px;padding:8px 18px;background:${CREAM};color:${PLUM};text-align:center;align-self:center}.inword small{font-size:13px;font-weight:700;opacity:.8}.inword b{font:27px/1.1 var(--disp)}.inword.who{background:${RED};color:#fff}.insec{display:flex;flex-wrap:wrap;gap:1em;justify-content:center;align-items:stretch}
.intl{display:grid;grid-template-columns:1fr 1fr;gap:8px;width:100%}.intl.who{grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}.intl>div{background:var(--bg2);border-radius:4px;padding:8px 12px;min-width:0;text-align:left}
.intl b{display:flex;justify-content:space-between;gap:8px;font-size:1.15em}.intl i{font-style:normal}.intl span{font-size:.9em;color:var(--dim);overflow-wrap:anywhere}
.inrv{position:relative;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center;isolation:isolate}.inlate{animation:inlate .5s var(--d) both}.inlate.inful{width:100%;display:flex;flex-direction:column}@keyframes inlate{from{opacity:0;transform:translateY(12px)}}.inhd{font:1.4em/1.15 var(--disp)}
.gkp .inrv>[data-k=vt]{order:5}.incards{--g:12px;display:flex;gap:var(--g);justify-content:center;align-items:center}.incard{width:138px;flex:none;aspect-ratio:1;perspective:900px;animation:inlate .5s var(--d) both}.incard>i{display:block;position:relative;width:100%;height:100%;font-style:normal;transform-style:preserve-3d;animation:inturn 1s var(--t) both cubic-bezier(.5,0,.3,1.2)}
@keyframes inturn{from{transform:rotateY(180deg)}30%{transform:rotateY(188deg) scale(1.06)}to{transform:none}}.incard b{position:absolute;inset:0;border-radius:6px;padding:10px 4px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;backface-visibility:hidden;-webkit-backface-visibility:hidden;line-height:1.1;overflow-wrap:anywhere;font-size:17px}
/* the second card makes its own room when it comes: a gap there from the start would give the first one away */.incard.two{animation-name:ingrow}@keyframes ingrow{from{width:0;margin-left:calc(-1*var(--g));opacity:0}}
.incard .bk{transform:rotateY(180deg);background:${PLUM};color:${CREAM};border:3px solid ${CREAM}}.incard .fr{background:#dcd8d0;color:#33303a;border:3px solid #fff}.incard.bad .fr{background:${RED};color:#fff}.incard small{font-size:.75em}
.inflash{position:absolute;inset:-20px;z-index:-1;background:${RED};opacity:0;animation:inflash 1.6s var(--d) both;pointer-events:none}@keyframes inflash{from{opacity:0}12%{opacity:.8}to{opacity:0}}
.inre{display:flex;flex-direction:column;gap:5px;font-size:14px}.inre>div{display:flex;gap:10px;align-items:baseline;text-align:left}.inre b{flex:none}.inre span{color:var(--dim);margin-left:auto;text-align:right}
#gmb .inrd{font-size:1.6em;font-weight:700;color:var(--dim)}#gmb .inword{padding:.6em 2.2em .8em}#gmb .inword small{font-size:1.3em}#gmb .inword b{font-size:4em}#gmb .inlast{min-height:8.5em}#gmb .inlast h1{font-size:4.8em}#gmb .inans{font-size:7em}
#gmb .inclk{font:3.6em/1 var(--disp)}#gmb .inrv h1,#gmb .gkb:not(.gkpost)>h1{font-size:4.8em}#gmb .gkb>.gkh{font-size:1.6em}#gmb .gkb>.gkppl{font-size:1.6em}#gmb .insplit .gkscore{font-size:1.5em}#gmb .intl{font-size:1.5em;gap:.6em;width:min(100%,30em)}#gmb .intl.who{display:flex;flex-wrap:wrap;justify-content:center;width:auto;max-width:34em}#gmb .intl.who span{display:none}#gmb .inhd{font-size:2.2em}
#gmb .insus{display:flex;flex-wrap:wrap;justify-content:center;gap:1em;max-width:58em}#gmb .insus>div{width:12em;padding:1em .4em;background:${PLUM};color:${CREAM};display:flex;flex-direction:column;align-items:center;gap:.6em}#gmb .insv{display:flex;gap:1.5em;align-items:center}#gmb .insv .gkh{font-size:1.6em}#gmb .insus b{font-size:1.5em;overflow-wrap:anywhere;max-width:100%}
#gmb .inrv{gap:.8em;width:100%}#gmb .incards{--g:2em}#gmb .incard{width:12.5em;aspect-ratio:5/6}#gmb .incard b{font-size:1.7em;border-radius:.3em;border-width:.15em}#gmb .inlate.inful{align-items:center}#gmb .inrv .inword{padding:.4em 1.6em}#gmb .inrv .inword b{font-size:2.6em}#gmb .inflash{inset:-60em}
#gmb .insplit{display:flex;align-items:center;gap:2.5em;width:100%}#gmb .insplit .inrv{flex:1.3;min-width:0}#gmb .insc{flex:1;min-width:0}#gmb .insc .gkscore{min-width:0;font-size:1.4em}#gmb .inrv .gkwin{font-size:3.6em}#gmb.tall .inrv .gkwin{font-size:3em}#gmb.tall .insec .inword{padding:.5em 1.4em .6em}#gmb.tall .insec .inword b{font-size:2.9em}#gmb .insplit .gkwin{font-size:2.6em}#gmb.tall .insplit{flex-direction:column}#gmb.tall .insc{width:80%}#gmb.tall .insplit{gap:1em}#gmb.tall .insplit :is(.incards,[data-k=q],[data-k=hd]){display:none}#gmb.tall .insplit .gkscore{font-size:1.4em}#gmb .inre{font-size:1.25em;width:min(100%,34em)}`,
    main, board, tile,
    after(el, c) {
      if (!c.room) return;
      const p = el.querySelector('[data-peek]'); if (p) p.onclick = () => {
        if (c.d.phase === 'word') return; L.open = !L.open; clearTimeout(L.t);
        if (L.open) { L.t = setTimeout(() => { L.open = false; redraw(L.c); }, c.d.phase === 'look' ? 9000 : 6000); if (c.d.phase === 'look' && c.my.role !== 'master' && !c.d.looked.includes(c.id)) c.send('look'); }
        redraw(c);
      };
      L.c = c; el.querySelectorAll('[data-got]').forEach(b => { b.onclick = () => { L.got = b.dataset.got === '1' ? roundKey(c) + c.d.phase : ''; redraw(c); }; });
    },
    hostTools: c => c.d.phase === 'word' ? c.btn('Another Master', 'master', null, 'sm ghost', 'data-sure="Someone else?"') : next[c.d.phase] ? c.btn(next[c.d.phase], 'skip', { from: c.d.phase }, 'sm ghost', 'data-sure="Sure?"') : '',
    status: c => ({ word: `${c.name(c.d.master)} is picking a word`, look: 'Look at your card', ask: 'Ask yes or no questions', late: 'Time\'s up!', found: 'Somebody got it!', talk: 'Who is the Insider?', accuse: 'Voting', cleared: 'Not them…', suspect: 'Voting', tie: `${c.name(c.d.judge)} decides`, reveal: 'The reveal…', scores: 'Scores' })[c.d.phase],
    turn: c => ({ word: 'You\'re the Master: pick the word', look: 'Look at your card', ask: 'You\'re the Master: answer', late: 'Did anyone get it?', accuse: 'Vote now', suspect: 'Vote now', tie: 'It\'s a tie: you decide' })[c.d.phase],
    over: c => recap(c, 8), overBoard: c => (c.d.rounds || []).length + (c.d.result || []).length > 12 ? '' : recap(c, 8), // only if it all fits above the scores
    stop() { clearTimeout(L.t); L.open = false; L.got = ''; L.key = L.rkey = ''; },
  });
})();
