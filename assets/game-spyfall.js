// Spyfall on the page (rules: play/spyfall.js, kit: assets/game-ui.js, guide: docs/GAMES.md). The look is our own: every place is a holiday postcard.
(function () {
  const K = GAME_KIT, esc = K.esc, STEP = .7;
  // ---- this page's own state, for one round: card (opened), seen, pick ('accuse' | 'guess'), choice, x (places crossed out: never sent anywhere)
  const U = { key: '' }, SK = 'bgn.sf.x';
  function own(c) {
    const k = [c.t.t, c.t.match, c.d.deal].join(); if (U.key === k) return U;
    let x = []; try { const s = JSON.parse(sessionStorage.getItem(SK)); if (s && s.k === k) x = s.x; } catch {}
    clearTimeout(U.t); return Object.assign(U, { key: k, card: false, seen: false, pick: '', choice: '', told: false, x: new Set(x) });
  }
  const redraw = () => U.c && GAME_UI.spyfall.redraw(U.c.S);
  const cover = () => { clearTimeout(U.t); U.card = U.told = false; };
  const DO = {
    card() { if (U.card) cover(); else { U.card = U.seen = true; clearTimeout(U.t); U.t = setTimeout(() => { cover(); redraw(); }, 12e3); } }, // covers itself again
    guess(v, c) { if (c.my && c.my.spy) { cover(); U.pick = 'guess'; U.choice = ''; } else U.told = true; }, // the same button on everyone's card
    accuse() { U.pick = 'accuse'; U.choice = ''; }, stop() { U.pick = U.choice = ''; },
    place(v) { if (U.pick === 'guess') { U.choice = v; return; } if (!U.x.delete(v)) U.x.add(v); try { sessionStorage.setItem(SK, JSON.stringify({ k: U.key, x: [...U.x] })); } catch {} },
    clear() { U.x.clear(); try { sessionStorage.removeItem(SK); } catch {} },
  };
  const b = (label, k, v, cls = '', more = '') => `<button type=button class="btn ${cls}" data-sf="${k}" data-v="${esc(v)}" ${more}>${label}</button>`;

  // ---- shared pieces
  const later = (s, html, k, cls = '') => `<div class="sflate ${cls}" data-k="${k}" style="animation-delay:${s.toFixed(2)}s">${html}</div>`;
  const PIN = '<svg class=sfpin viewBox="0 0 24 30" aria-hidden=true><path d="M12 1a11 11 0 0 1 11 11c0 8-11 17-11 17S1 20 1 12A11 11 0 0 1 12 1Z"/><circle cx=12 cy=12 r=4.200 /></svg>';
  // a postcard that turns over at `at` seconds (null: face down)
  const flip = (front, sub, at, cls = '', back = '?') => `<div class="sfflip ${cls}" data-k=flip><i${at == null ? '' : ` class=go style="animation-delay:${at.toFixed(2)}s"`}><b class="sfpost bk"><span>${back}</span></b><b class="sfpost ft">${front ? `<span>${front}</span><small>${sub || '&nbsp;'}</small>` : ''}</b></i></div>`;
  const arrow = c => { const d = c.d, l = d.last; return l ? `<div class=sfask data-k="ask${esc(l.join())}"><b>${c.n(l[0])}</b><svg viewBox="0 0 60 20" aria-label="asks"><path d="M2 10H50M42 3L52 10L42 17"/></svg><b class=to>${c.n(l[1])}</b></div>` : `<div class=sfask data-k=ask0><b class=to>${c.n(d.asker)}</b><span>asks first</span></div>`; };
  const spiesAre = (c, l) => `${c.names(l)} ${l.length > 1 ? 'were the spies' : 'was the spy'}`;
  // seconds since a timed phase began, worked out once so a redraw doesn't start it again (len: how long the phase lasts)
  const Z = {};
  function clockOf(c, name, len) { const k = [c.t.t, c.t.match, c.d.deal, name, c.d.phase === name ? c.d.endsAt : 0].join(); if (Z.k !== k) { Z.k = k; Z.at = c.d.phase === name && c.d.endsAt ? Math.max(0, len - (c.d.endsAt - K.now()) / 1000) : 99; } return s => s - Z.at; }

  // the votes, one at a time: yes first, so the no that sinks it comes last
  function votes(c) {
    const a = c.d.acc, v = a.votes, n = v.length, at = clockOf(c, 'tally', 3.4 + n * STEP), ok = v.every(x => x[1]), no = v.filter(x => !x[1]).length;
    return `<div class="sfvotes${n > 6 ? ' many' : ''}" data-k=vs>${v.map(([id, y], i) => `<span class="${y ? 'y' : 'n'}" data-k="v${esc(id)}" style="animation-delay:${at(1 + i * STEP).toFixed(2)}s"><b>${c.n(id)}</b><i>${y ? 'Yes' : 'No'}</i></span>`).join('')}</div>
      ${later(at(1.5 + n * STEP), ok ? 'Everyone agrees. Turn the card…' : `${no === 1 ? 'One no' : no + ' noes'}: ${c.n(a.who)} is in the clear. ${c.d.final ? 'On to the next.' : 'The clock runs on.'}`, 'vr', 'sfvr gkc')}`;
  }
  const voting = c => { const a = c.d.acc; return `<div class="gkppl gkc" data-k=vd>${c.d.dealt.filter(id => id !== a.who).map(id => `<span class="${a.voted.includes(id) ? 'sfin' : ''}" data-k="w${esc(id)}">${a.voted.includes(id) ? '✓ ' : ''}${c.n(id)}</span>`).join('')}</div>`; };

  // ---- the end of a round, told in steps on the same clock everywhere (11 s), then left standing on the scores screen
  const PTS = 7.4;
  function ending(c) {
    const f = c.d.found, at = clockOf(c, 'reveal', 11), w = f.why, one = f.spies.length === 1; let h, end, good;
    if (w === 'caught' || w === 'wrong') { good = w === 'caught';
      h = `${c.d.phase === 'reveal' ? `<div class="gkbig gkc" data-k=h>${c.n(f.who)}, turn over your card…</div>` : ''}${flip(good ? 'The spy!' : 'Not the spy', good ? c.n(f.who) : `${c.n(f.who)} · ${esc(f.jobs[f.who])}`, at(1.8), good ? 'bad' : '')}`;
      end = good ? `Caught! ${one ? '' : spiesAre(c, f.spies) + '. '}` : `${spiesAre(c, f.spies)}!`;
    } else if (w === 'guessed' || w === 'missed') { good = w === 'missed';
      h = `<div class="gkbig gkc" data-k=h>${c.n(f.by)}: “I'm the spy!”</div>${later(at(1.6), `“And we're at: <b>${esc(f.guess)}</b>”`, 'g', 'sfsay gkc')}${flip(esc(f.place), good ? 'Wrong place' : 'Exactly right', at(4), good ? '' : 'bad')}`;
      end = good ? `Wrong place! ${one ? 'The spy loses.' : 'The spies lose.'}` : one ? 'The spy gets away with it!' : 'The spies get away with it!';
    } else { good = false;
      h = `<div class="gkbig gkc" data-k=h>Time's up, and nobody was convicted. The spy is…</div>${flip(c.names(f.spies), one ? 'The spy' : 'The spies', at(2.6), 'bad')}`;
      end = one ? 'The spy gets away with it!' : 'The spies get away with it!';
    }
    return h + later(at(5.2), `<div class="sfend ${good ? 'good' : ''}">${end}</div>${w === 'guessed' || w === 'missed' ? '' : `<div class=sfwas>${PIN} The place: <b>${esc(f.place)}</b></div>`}`, 'e', 'gkc');
  }
  const WHY = { gone: 'The spy left, so this round doesn\'t count.', few: 'Too many people left, so this round doesn\'t count.', scrapped: 'The host scrapped this round. Nobody scores.', stopped: 'The game ended in the middle of a round.' };
  const dropped = c => `<div class="gkbig gkc" data-k=h>${WHY[c.d.found.why]}</div><div class="sfwas gkc" data-k=e>${PIN} <b>${esc(c.d.found.place)}</b> · ${spiesAre(c, c.d.found.spies)}</div>`;
  const story = c => WHY[c.d.found.why] ? dropped(c) : ending(c);
  const who = c => { const f = c.d.found, l = Object.entries(f.jobs); return `<details class=gkrules data-k=jobs><summary>Who did what at the ${esc(f.place)}</summary><ul>${f.spies.map(id => `<li><b>${c.n(id)}</b>: the spy</li>`).join('')}${l.map(([id, j]) => `<li><b>${c.n(id)}</b>: ${esc(j)}</li>`).join('')}</ul></details>`; };

  // ---- the room page
  // Your card. The spy's and everyone else's are the same: same words' size, colours and buttons, so a glimpse gives nothing away.
  function card(c) {
    const my = c.my; if (!my) return '';
    if (!U.card) return `<div class="sfcard${U.seen ? '' : ' new'}" data-k=card><button type=button class="sfpost bk" data-sf=card><span>${U.seen ? 'Your card' : 'Your card: tap to look'}</span><small>${U.seen ? 'Tap to look again' : 'Keep your screen away from the camera'}</small></button></div>`;
    return `<div class=sfcard data-k=card><button type=button class="sfpost ft${!my.spy && my.place.length > 18 ? ' long' : ''}" data-sf=card><span>${my.spy ? 'You\'re the spy' : esc(my.place)}</span><small>${U.told ? 'You know the place. Only a spy guesses it.' : my.spy ? 'Work out where everyone is' : esc(my.job)}</small></button><div class=sfcb>${b('Cover it', 'card', '', 'sm')}${b('Spy? Name the place', 'guess', '', 'sm', c.d.phase === 'ask' ? '' : 'disabled')}</div></div>`;
  }
  function places(c) {
    const g = U.pick === 'guess' && c.d.phase === 'ask' && c.my && c.my.spy, last = c.d.found ? '' : `<span class=gkh>${g ? '' : 'Tap to cross out. Only you see it.'}</span>`;
    return `<div class=sfpl data-k=pl><div class=gkrow><h3>${g ? 'Where is everyone?' : 'Places'}</h3>${last}<span style="flex:1"></span>${g ? b('Not yet', 'stop', '', 'sm ghost') : U.x.size ? b('Clear', 'clear', '', 'sm ghost') : ''}</div>
      ${g && U.choice ? `<div class=sfgo data-k=go>${c.btn(`Reveal yourself: “${esc(U.choice)}”`, 'guess', { place: U.choice }, 'pri big', 'data-sure="Sure? This ends the round"')}</div>` : ''}
      <div class=sfgrid>${c.d.places.map(p => `<button type=button data-sf=place data-v="${esc(p)}" class="${U.x.has(p) ? 'x' : ''}${g && U.choice === p ? ' on' : ''}" aria-pressed=${U.x.has(p)}>${esc(p)}</button>`).join('')}</div></div>`;
  }
  const names = (c, ids, f) => `<div class=sfnames>${ids.map(f).join('')}</div>`;
  const others = c => c.d.dealt.filter(id => id !== c.id);
  const accuseWho = c => `<div class=sfbox data-k=acc><h3>Who's the spy?</h3><p class=gkh>Everyone but them votes. It has to be unanimous.</p>${names(c, others(c), id => c.btn(c.n(id), 'accuse', { id }, 'red', 'data-sure="Accuse?"'))}</div>`;
  function main(c) {
    const d = c.d, u = own(c), dealt = c.inGame && d.dealt.includes(c.id), p = d.phase, stopped = p === 'vote' || p === 'tally'; U.c = c;
    if (p !== 'ask') { if (U.pick) U.pick = U.choice = ''; } if (!c.my) cover();
    const head = `<div class="gkrow sfhd" data-k=hd><span class=pill>Round ${d.round || 1}${d.opts.rounds ? ' of ' + d.opts.rounds : ''}</span>${d.spies > 1 ? `<span class="pill red">${d.spies} spies</span>` : ''}<span style="flex:1"></span>${p === 'ask' ? `<span class=sfclk>${c.clock(d.endsAt)}</span>` : stopped ? `<span class=gkh>${d.final ? 'Time\'s up' : 'Clock stopped'}</span>${p === 'vote' ? c.clock(d.endsAt) : ''}` : p === 'final' ? `<span class=gkh>Time's up</span>${c.clock(d.endsAt)}` : ''}</div>`;
    if (p === 'reveal') return head + ending(c) + later(clockOf(c, 'reveal', 11)(PTS), K.scores(c, Object.fromEntries(Object.entries(d.found.got)), null), 'pts');
    if (p === 'scores') return head + story(c) + `<h3 data-k=sh>Scores</h3>${K.scores(c, d.totals, d.found.got)}` + who(c)
      + (c.host ? `<div data-k=nx>${c.btn('Next round', 'next', null, 'pri big', d.short ? 'disabled' : '')}</div>` : '<p class=gkh data-k=nx>Waiting for a host to start the next round.</p>') + (d.short ? `<p class=gkh>${esc(d.short)}.</p>` : '');
    let act = '';
    const my = c.active.includes(c.id);
    if (p === 'ask') {
      const from = d.from;
      if (dealt && d.asker === c.id) act = `<div class="sfbox me" data-k=ask><h3>${from ? `${c.n(from)} asked you. Answer out loud.` : 'You ask first.'}</h3><p>${from ? 'Then ask someone a question, and tap their name:' : 'Ask someone a question out loud, and tap their name:'}</p>${names(c, others(c), id => c.btn(c.n(id), 'ask', { id }, 'pri', id === from ? 'disabled title="They\'ve just asked you"' : ''))}</div>`;
      else act = `<div class=sfbox data-k=ask>${arrow(c)}<p class="gkh gkc">${d.last ? `${c.n(d.asker)} answers, then asks someone else.` : 'Listen closely to every answer.'}</p>${d.undo === c.id ? `<div class="gkrow gkc">${c.btn('Wrong name? Take it back', 'undo', null, 'sm ghost')}</div>` : ''}</div>`;
      if (dealt) act += u.pick === 'accuse' ? accuseWho(c) + `<div data-k=ab>${b('Never mind', 'stop', '', 'sm ghost')}</div>` : `<div data-k=ab>${d.used.includes(c.id) ? '<p class=gkh>You\'ve used your accusation this round.</p>' : b('Stop the clock and accuse someone', 'accuse', '', 'sfacc')}</div>`;
    } else if (p === 'vote') {
      const a = d.acc, can = dealt && a.who !== c.id && a.by !== c.id, mv = c.my && c.my.vote;
      act = `<div class="sfbox me" data-k=vote><div class="gkbig gkc">${c.n(a.by)} accuses ${a.who === c.id ? 'you' : c.n(a.who)}!</div>${a.who === c.id ? '<p class=gkc>Talk your way out of it. One no is enough to save you.</p>' : can ? `<p class=gkc>Is ${c.n(a.who)} the spy? One no and the ${d.final ? 'accusation falls' : 'clock runs on'}.</p><div class="gkrow sfyn">${c.btn(mv === true ? '✓ Yes' : 'Yes', 'vote', { yes: true }, 'big green' + (mv === false ? ' sfoff' : ''))}${c.btn(mv === false ? '✓ No' : 'No', 'vote', { yes: false }, 'big red' + (mv === true ? ' sfoff' : ''))}</div>${mv == null ? '' : `<p class="gkh gkc">${d.closing ? '<b>Everyone has voted. Last chance to change your mind!</b>' : 'You can still change your mind.'}</p>`}` : c.my && c.my.vote != null ? `<p class=gkc>${a.by === c.id ? 'Your accusation counts as a yes.' : 'You\'ve voted.'} Waiting for the others.</p>` : ''}${voting(c)}</div>`;
    } else if (p === 'tally') act = `<div class="gkbig gkc" data-k=th>Is ${c.n(d.acc.who)} the spy?</div>${votes(c)}`;
    else if (p === 'final') {
      const id = d.final.order[d.final.i];
      act = `<div class="sfbox me" data-k=fin><h3>${my ? 'Last chance: accuse someone' : `Last chance: ${c.n(id)} may accuse someone`}</h3><p class=gkh>Everyone gets one go. If nobody is convicted, the spy wins.</p>${my ? names(c, others(c), x => c.btn(c.n(x), 'accuse', { id: x }, 'red', 'data-sure="Accuse?"')) + c.btn('Accuse nobody', 'pass', null, 'ghost') : ''}</div>`;
    }
    if (c.inGame && !dealt) act = '<p data-k=late>You\'re in from the next round. Until then, watch and listen.</p>' + act;
    const first = p === 'vote' || p === 'tally' || p === 'final' || (u.seen && !u.card && d.asker === c.id) ? act + card(c) : card(c) + act; // what to do now comes first, once you've seen your card
    const g = u.pick === 'guess' && c.my && c.my.spy;
    return head + `<div class="sfcols${g ? ' g' : ''}" data-k=cols><div class=sfl data-k=l>${first}</div><div class=sfr data-k=r>${places(c)}</div></div>`;
  }

  // ---- the overlay
  const tot = c => { const l = Object.entries(c.d.totals || {}).filter(x => x[1]).sort((a, b) => b[1] - a[1]); return l.length ? `<div class=sftot data-k=tot>${l.slice(0, 6).map(([id, n]) => `<span>${c.n(id)} <b>${n}</b></span>`).join('')}</div>` : ''; };
  const secret = c => c.my ? `<div class=sfsec data-k=sec><small>Only you at home know</small><div>${PIN}<b>${esc(c.my.place)}</b></div>${c.my.spies ? `<em>${c.names(c.my.spies)}</em>` : ''}</div>` : '';
  const recap = c => { const f = c.d.found, w = f.why, good = w === 'caught' || w === 'missed', many = f.spies.length > 1;
    return WHY[w] ? dropped(c) : `<div class="sfend ${good ? 'good' : ''}">${{ caught: 'Caught!', missed: 'Wrong place!', wrong: 'Wrong person!', guessed: 'The place was named!', time: 'Time ran out!' }[w]}</div><div class=sfwas>${spiesAre(c, f.spies)}${good ? '' : many ? ', and they win' : ' and wins'}</div><div class=sfwas>${PIN} <b>${esc(f.place)}</b></div>`; };
  function board(c) {
    const d = c.d, p = d.phase, top = `<div class=sftop data-k=top>Round ${d.round || 1}${d.opts.rounds ? ' of ' + d.opts.rounds : ''} · ${d.spies > 1 ? d.spies + ' spies' : 'One spy'}</div>`;
    if (p === 'ask') return top + `<div class=sfbig data-k=ck>${c.clock(d.endsAt)}</div>${arrow(c)}${secret(c)}${tot(c)}`;
    if (p === 'vote') return top + `<div class=sfh data-k=vh><b>${c.n(d.acc.by)}</b> accuses <b class=to>${c.n(d.acc.who)}</b></div>${flip('', '', null)}${voting(c)}<div class=gkh data-k=vn>${d.closing ? 'Last chance to change your vote' : 'It has to be unanimous'} · ${c.clock(d.endsAt)}</div>`;
    if (p === 'tally') return top + `<div class=sfh data-k=vh>Is <b class=to>${c.n(d.acc.who)}</b> the spy?</div>${votes(c)}`;
    if (p === 'final') { const f = d.final; return top + `<div class=sfh data-k=fh>Time's up!</div><div class=sfsub data-k=fw>Last chance: does <b>${c.n(f.order[f.i])}</b> accuse anyone? ${c.clock(d.endsAt)}</div><div class="gkppl gkc" data-k=fo>${f.order.map((id, i) => `<span class="${i < f.i ? 'out' : i === f.i ? 'sfnow' : ''}" data-k="f${esc(id)}">${c.n(id)}</span>`).join('')}</div>${secret(c)}`; }
    if (p === 'reveal') return top + ending(c) + later(clockOf(c, 'reveal', 11)(PTS), `<div class=sftot>${Object.entries(d.found.got).sort((a, b) => b[1] - a[1]).map(([id, n]) => `<span>${c.n(id)} <b>+${n}</b></span>`).join('')}</div>`, 'pts');
    return top + `<div class="sfsc${c.ids.length > 6 ? ' many' : ''}" data-k=sc><div>${recap(c)}</div>${K.scores(c, d.totals, d.found && d.found.got)}</div>`;
  }

  K.play({
    kind: 'spyfall', name: 'Spyfall', main, board,
    pitch: 'Everyone knows where they are, except the spy. Ask each other questions until somebody slips up.',
    look: { gnd: '#0e6a73', ink: '#fff4dc', dim: '#b9dcd6', bg2: '#0a525a', bg3: '#0b5a62', line: '#3d9096', frame: '#0a4a52', accent: '#ffc93d', on: '#12343a', green: '#1f8a5b', red: '#d42a35', font: ['Josefin Sans', 'josefin-sans', 700], cw: .56, gain: '#ffc93d', low: '#ffc93d',
      scene: K.scene((W, H) => { // a travel poster: a low sun over flat bands of sea, and a liner on the horizon
        const y = H * (H > W ? .87 : .87), x = W * .5, R = Math.min(W, H) * .62, ship = `<g transform="translate(${W * (H > W ? .74 : .91)} ${y}) scale(.8)"><path fill="#062f36" d="M-190-34H200L150 6H-160z"/><path fill="#fff4dc" d="M-110-62H110L122-36H-120zM-80-84H80V-64H-80z"/><path fill="#d42a35" d="M-52-140h34v54h-34zM8-140h34v54H8z"/><path fill="#062f36" d="M-52-140h34v14h-34zM8-140h34v14H8z"/></g>`;
        return `<path fill="#0e6a73" d="M0 0H${W}V${H}H0z"/>${[1.5, 1.22, .96].map((k, i) => `<circle cx=${x} cy=${y} r=${(R * k).toFixed(0)} fill="${['#11727b', '#137b83', '#16858c'][i]}"/>`).join('')}${ship}<path fill="#0a525a" d="M0 ${y}H${W}V${H}H0z"/><path fill="#08464e" d="M0 ${y + (H - y) * .45}H${W}V${H}H0z"/>`; }) },
    tour: () => { const D = K.demo; return [
      [D.cards({ t: 'Beach', s: 'You\'re the lifeguard' }, { t: 'Beach', s: 'You sell ice cream' }, { t: 'You\'re the spy', s: 'Where are we?', c: '#d42a35' }), 'Everyone knows the place', 'You all get the same place and a job there. All but the spy, who only learns that they\'re the spy.'],
      [D.talk('Do you come here in winter?', ['Not if I can help it!', 1]), 'Ask each other questions', 'Out loud. Tap who you\'re asking. Whoever answers asks the next question, to somebody else. Show that you know the place, but don\'t give it away.'],
      [D.keys(['Yes', '#1f8a5b'], ['Yes', '#1f8a5b'], ['No', '#d42a35']), 'Think you\'ve found the spy?', 'Once a round you can stop the clock and accuse somebody. Everyone else has to agree: one No, and the game goes on.'],
      [D.cards({ t: 'Beach?', on: 1 }, { t: 'Hotel?' }, { t: 'Circus?' }), 'If you\'re the spy', 'Listen, bluff, and work out where you all are. While the clock runs you can open your card and name the place. If you\'re right, you win.'],
      [D.pts(['Spy: nobody was convicted', 2], ['Spy: somebody else was', 4], ['Spy named the place', 4], ['Spy caught: everyone else', 1], ['…and whoever accused them', 2]), 'Points', 'When time is up, everyone gets one last accusation. If nobody is convicted, the spy wins.']]; },
    rules: ['Everyone gets the same place and a job there, except the spy, who only learns they\'re the spy.', 'Take turns to ask each other questions out loud. Whoever is asked answers, then asks someone else (not straight back). Tap who you ask, so everyone can follow. Give enough away to show you know, but not so much that the spy works it out.',
      'Once a round, you can stop the clock and accuse someone. Everyone except them votes, and all of them have to say yes. You can change your vote until a few seconds after the last one is in. A no, or no vote in time, and the clock runs on.', 'The spy can reveal themselves and name the place whenever the clock is running: open your card and tap “Spy? Name the place”.',
      'When time\'s up, everyone gets one last accusation in turn, starting with the dealer. If nobody is convicted, the spy wins.', '<b>Spy wins:</b> 2 points when nobody is convicted, 4 when someone else is, 4 for naming the place. <b>Everyone else wins:</b> 1 point each, and 2 for whoever made the accusation that caught the spy.',
      'The spy deals the next round, and the dealer asks first. With two spies (8 or more players), catching either one is enough, and they share the win.'],
    css: `.sfpost{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;width:100%;border:0;padding:16px;text-align:center;font:inherit;cursor:pointer;color:#12343a;background:linear-gradient(#fff4dc,#fff4dc) padding-box,repeating-linear-gradient(115deg,#d42a35 0 12px,#fff4dc 12px 20px,#0e6a73 20px 32px,#fff4dc 32px 40px) border-box;border:7px solid transparent}
.sfpost.bk{color:#e9f3ee;background:linear-gradient(#062f36,#062f36) padding-box,repeating-linear-gradient(115deg,#d42a35 0 12px,#fff4dc 12px 20px,#0e6a73 20px 32px,#fff4dc 32px 40px) border-box}.sfpost span{font:700 25px/1.1 var(--disp)}.sfpost small{font-size:14px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.sfcard .sfpost{height:96px}.sfpost small{flex:none}.sfcard .long{padding:6px 12px;gap:2px}.sfcard .long span{font-size:20px}.sfcard.new .sfpost{animation:sfglow 1.6s infinite alternate}@keyframes sfglow{to{box-shadow:0 0 0 4px var(--amber)}}.sfcb{display:flex;gap:8px;margin-top:8px}.sfcb .btn{flex:1;min-height:40px}
.sfcols{display:flex;flex-direction:column;gap:16px}.sfl{display:flex;flex-direction:column;gap:12px;min-width:0}.sfcols.g .sfr{order:-1}@container (min-width:720px){.sfcols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);gap:22px;align-items:start}.sfcols.g .sfr{order:0}}
.sfclk{font:700 32px/1 var(--disp)}.sfbox{background:var(--bg2);border-radius:6px;padding:14px;display:flex;flex-direction:column;gap:10px}.sfbox.me{box-shadow:inset 0 0 0 2px var(--amber)}.sfbox h3{font-size:18px}
.sfnames{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px}.sfnames .btn{min-height:46px;padding:8px;overflow:hidden;text-overflow:ellipsis;display:block}.sfyn .btn{flex:1}.sfyn .sfoff{opacity:.5}.sfacc{width:100%;min-height:46px}
.sfgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(134px,1fr));gap:6px;margin-top:10px}.sfgrid button{min-height:42px;border:0;border-radius:4px;color:var(--ink);background:var(--bg3);padding:4px 8px;font-size:14px;font-weight:600;cursor:pointer}.sfgrid .x{opacity:.4;text-decoration:line-through}.sfgrid .on{background:var(--amber);color:var(--on);opacity:1;text-decoration:none}.sfgo{margin-top:10px}.sfgo .btn{width:100%;white-space:normal}
.sfask{display:flex;align-items:center;justify-content:center;gap:12px;font:700 22px/1.2 var(--disp);animation:sfin .4s}.sfask svg{width:46px;flex:none;fill:none;stroke:var(--amber);stroke-width:4;stroke-linecap:round;stroke-linejoin:round}.sfask b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sfask .to,.sfh .to{color:var(--amber)}.sfask span{color:var(--dim)}@keyframes sfin{from{opacity:0;transform:translateX(-14px)}}
.sfin{background:var(--green)!important;color:#fff}.sfvotes{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}.sfvotes>span{display:flex;flex-direction:column;align-items:center;min-width:92px;max-width:150px;padding:8px 12px;border-radius:3px;color:#fff;animation:sfpop .45s both cubic-bezier(.3,1.5,.6,1)}.sfvotes .y{background:#2f8f5f}.sfvotes .n{background:#c93b3f}.sfvotes b{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.95em}.sfvotes i{font-style:normal;font-weight:800;font-size:1.5em;line-height:1.1}@keyframes sfpop{from{opacity:0;transform:scale(.3) rotate(-12deg)}}
.sfflip{perspective:900px;width:min(100%,340px);height:130px;margin:0 auto}.sfflip>i{display:block;position:relative;width:100%;height:100%;font-style:normal;transform-style:preserve-3d}.sfflip .sfpost{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;cursor:default}.sfflip .ft{transform:rotateY(180deg)}.sfflip.bad .ft{color:#b3202b}.sfflip .bk span{font-size:52px}.sfflip>i.go{animation:sfturn 1s both cubic-bezier(.5,0,.2,1)}@keyframes sfturn{from{transform:none}25%{transform:rotateY(-14deg) scale(1.04)}65%{transform:rotateY(150deg) scale(1.12)}to{transform:rotateY(180deg)}}
.sfvr{font-size:18px;font-weight:800}.gkb .sfvr{font-size:2.3em}.sflate{animation:sflate .6s both}@keyframes sflate{from{opacity:0;transform:translateY(12px)}}.sfsay{font-size:18px}.sfsay b{color:var(--amber)}.sfend{font:700 24px/1.15 var(--disp);display:inline-block;background:var(--red);color:#fff;padding:.25em .6em .15em}.sfend.good{background:#fff4dc;color:#12343a}.sfwas{font-size:17px;margin-top:4px}.sfpin{width:.8em;height:1em;vertical-align:-.12em;fill:#d42a35}.sfpin circle{fill:#fff4dc}
.gkb>.sftop{font-size:1.6em;font-weight:700;color:var(--dim)}.gkb .sfbig{font:700 11.5em/.9 var(--disp)}.gkb .sfask{font-size:4.4em;gap:.5em;max-width:100%}.gkb .sfask svg{width:2.2em}.gkb .sfh{font:700 4.4em/1.1 var(--disp)}.gkb .sfsub{font-size:2.2em}.gkb .sfnow{background:var(--amber);color:var(--on)}
.sfsec{display:flex;flex-direction:column;align-items:center;gap:.1em;padding:.5em 1.8em .5em;color:#12343a;border:.4em solid transparent;background:linear-gradient(#fff4dc,#fff4dc) padding-box,repeating-linear-gradient(115deg,#d42a35 0 .8em,#fff4dc .8em 1.3em,#0e6a73 1.3em 2.1em,#fff4dc 2.1em 2.6em) border-box}.sfsec small{font-size:1.25em;opacity:.75}.sfsec div{font:700 3.3em/1.15 var(--disp)}.sfsec .sfpin{margin-right:.3em}.sfsec em{font-style:normal;font-weight:700;font-size:1.7em;color:#b3202b}
.sftot{display:flex;flex-wrap:wrap;gap:.4em 1.4em;justify-content:center;font-size:1.7em;font-weight:700}.sftot b{color:var(--amber)}.gkb .sfflip{width:29em;height:12em}.gkb .gkppl{font-size:1.7em}.gkb .sfpost{border-width:.7em}.gkb .sfpost span{font-size:2.8em}.gkb .sfpost small{font-size:1.4em}.gkb .sfflip .bk span{font-size:5em}
.gkb .sfvotes{gap:.8em;max-width:60em}.gkb .sfvotes>span{font-size:1.9em;min-width:6.5em;max-width:10em;padding:.5em .8em}.gkb .gkbig{font-size:3em}.gkb .sfsay{font-size:2em}.gkb .sfend{font-size:3.2em}.gkb .sfwas{font-size:2em}
.gkb .sfsc{display:flex;gap:2em;align-items:center;justify-content:center;width:100%}.gkb .sfsc>div:first-child{display:flex;flex-direction:column;gap:1em;align-items:center;flex:1.2}.gkb .sfsc .gkscore{flex:1;min-width:0;font-size:1.35em}.gkb .sfsc.many .gkscore{font-size:1.15em}.gkb .sfvotes.many>span{font-size:1.5em}.tall .gkb .sfask{font-size:3em}.gkb .sfsc .gkbig{font-size:1.9em}.tall .gkb .sfsc{flex-direction:column}.tall .gkb .sfsc>div:first-child{flex:none}.tall .gkb .sfsc .gkscore{width:80%;flex:none}`,
    after(el, c) {
      if (!c.room) return;
      const k = [c.d.deal, c.d.phase, c.d.phase === 'ask' && c.d.asker === c.id].join(); // something new to see or do: back to the top, unless the spy is choosing a place
      if (el._top !== k) { if (el._top && !U.pick && (c.d.phase !== 'ask' || c.d.asker === c.id)) { const box = el.closest('.pane'); if (box) box.scrollTop += el.getBoundingClientRect().top - box.getBoundingClientRect().top - 14; } el._top = k; }
      if (el._sf) return; el._sf = true;
      el.addEventListener('click', e => { const x = e.target.closest('[data-sf]'); if (!x || x.disabled || !U.c) return; DO[x.dataset.sf](x.dataset.v, U.c); redraw(); });
    },
    stop() { cover(); U.key = ''; U.c = null; },
    hostTools: c => c.d.phase === 'reveal' || c.d.phase === 'scores' ? '' : c.btn('Scrap this round', 'scrap', null, 'sm ghost', 'data-sure="Nobody scores?"'),
    status(c) { const d = c.d; return { ask: () => `${c.name(d.asker)} asks`, vote: () => `Is ${c.name(d.acc.who)} the spy?`, tally: () => 'Counting the votes…', final: () => `Last chance: ${c.name(d.final.order[d.final.i])}`, reveal: () => 'The reveal…', scores: () => 'Scores' }[d.phase](); },
    turn(c) { const d = c.d; return d.phase === 'vote' ? `Vote: is ${c.name(d.acc.who)} the spy?` : d.phase === 'final' ? 'Last chance to accuse' : d.last ? 'Answer, then ask someone' : 'You ask first'; },
    tile(c, id) {
      const d = c.d, p = d.phase, a = d.acc, tot = d.totals && d.totals[id], on = p === 'vote' || p === 'tally', tags = [];
      if (on && a.who === id) tags.push('Accused');
      if (p === 'scores' && d.found.spies.includes(id)) tags.push('Spy'); if (tot) tags.push(tot + (tot === 1 ? ' pt' : ' pts'));
      return { tags, card: p === 'vote' && a.voted.includes(id) ? { back: true, label: 'Voted', color: '#062f36', ink: '#fff4dc' } : null };
    },
    over: c => c.d.found ? `${WHY[c.d.found.why] ? dropped(c) : `<div class="sfwas gkc" data-k=e>Last round: ${PIN} <b>${esc(c.d.found.place)}</b> · ${spiesAre(c, c.d.found.spies)}</div>`}` : '',
  });
})();
