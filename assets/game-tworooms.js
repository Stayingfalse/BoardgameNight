// Two Rooms and a Boom on the page (rules: play/tworooms.js, kit: assets/game-ui.js, guide: docs/GAMES.md). hears() splits the call between the rooms.
(function () {
  const K = GAME_KIT, esc = K.esc, A = '#f5c451', B = '#8fd6c4', RED = '#d92b20', BLUE = '#1f5fd0';
  const RM = { a: { name: 'The Library', short: 'Library', color: A }, b: { name: 'The Kitchen', short: 'Kitchen', color: B } }, other = r => r === 'a' ? 'b' : 'a';
  const TEAM = { blue: 'Blue Team', red: 'Red Team', grey: 'Nobody\'s team' }, CARD = { president: 'The President', bomber: 'The Bomber', gambler: 'The Gambler' };
  const SPLIT = ['talk', 'pick', 'swap'], split = c => SPLIT.includes(c.d.phase);
  const at = (c, id) => c.d.where && c.d.where[id], isIn = (c, id) => c.playing(id) && !!at(c, id), inRoom = (c, r) => c.ids.filter(id => at(c, id) === r);
  const rn = r => `<b class=trn style="--rc:${RM[r].color}">${RM[r].name}</b>`;
  let ME = ''; // this page's person, for order()

  // ---- drawings
  const svg = (vb, x, cls = '') => `<svg class="${cls}" viewBox="0 0 ${vb}"${cls === 'trsc' ? ' preserveAspectRatio="xMidYMid slice"' : ''} aria-hidden=true>${x}</svg>`;
  const ART = {
    pawn: svg('60 60', '<path class=bd d="M6 58q2-26 24-26t24 26Z"/><circle class=bd cx=30 cy=18 r=14 />'),
    crown: svg('40 26', '<path d="M3 24L1 5l10 7 9-11 9 11 10-7-2 19Z" fill="#ffd24a" stroke="#4a3205" stroke-width=2.5 stroke-linejoin=round />', 'trcr'),
    president: svg('60 60', `<circle cx=30 cy=30 r=28 fill="${BLUE}" stroke="#fff" stroke-width=3 /><path d="M30 10l5.6 12.6 13.7 1.4-10.300 9.200 2.900 13.500L30 39.800 18.100 46.700l2.900-13.500-10.300-9.200 13.700-1.400Z" fill="#fff"/>`),
    bomber: svg('60 60', `<circle cx=30 cy=30 r=28 fill="${RED}" stroke="#fff" stroke-width=3 /><circle cx=27 cy=35 r=14 fill="#15161b"/><path d="M36 24l5-6q4-4 8-1" stroke="#15161b" stroke-width=5 fill=none /><circle cx=49 cy=17 r=4.500 fill="#ffd24a"/><path d="M19 32q2-6 8-7" stroke="#fff" stroke-width=3 fill=none stroke-linecap=round />`),
    gambler: svg('60 60', '<circle cx=30 cy=30 r=28 fill="#7d8594" stroke="#fff" stroke-width=3 /><rect x=16 y=16 width=28 height=28 rx=6 fill="#fff"/><g fill="#2a2e38"><circle cx=23 cy=23 r=3.400 /><circle cx=37 cy=23 r=3.400 /><circle cx=30 cy=30 r=3.400 /><circle cx=23 cy=37 r=3.400 /><circle cx=37 cy=37 r=3.400 /></g>'),
    a: svg('300 40', '<g fill="#5b3a12"><path d="M0 34h300v6H0z"/></g>' + Array.from({ length: 33 }, (_, i) => { const h = [24, 30, 20, 27, 32, 22, 28][i * 5 % 7]; return i % 11 === 7 ? '' : `<rect x=${6 + i * 9} y=${34 - h} width=${i % 3 ? 7 : 6} height=${h} rx=1 fill="${['#c9603f', '#f0d9a6', '#6c8a4e', '#e3a03a', '#8a5a9c', '#d9c08a'][i * 7 % 6]}"/>`; }).join(''), 'trsc'),
    b: svg('300 40', '<path d="M0 5h300" stroke="#c9d6d4" stroke-width=3 />' + [[24, 12], [64, 9], [100, 14], [142, 10], [180, 12], [222, 9], [262, 13]].map(([x, r], i) => i % 3 === 2 ? `<path d="M${x} 5v18" stroke="#c9d6d4" stroke-width=3 /><ellipse cx=${x} cy=28 rx=5 ry=8 fill="#c9d6d4"/>` : `<path d="M${x} 5v10" stroke="#c9d6d4" stroke-width=3 /><circle cx=${x} cy=${14 + r} r=${r} fill="${['#c97b4a', '#2c3438', '#8fa7a4', '#d9925c'][i % 4]}"/><circle cx=${x} cy=${14 + r} r=${r * .62} fill="rgba(0,0,0,.22)"/>`).join(''), 'trsc'),
  };
  const BURST = 'M100 0l14 42 30-32-7 45 43-18-29 36 49 7-43 20 36 34-48-11 12 47-36-32-21 45-21-45-36 32 12-47-48 11 36-34-43-20 49-7-29-36 43 18-7-45 30 32Z';

  // ---- timing: seconds into a phase that plays by itself, worked out once so a redraw doesn't start it again (the same moment on every screen)
  const LEN = { swap: 7, reveal: 12 }, T = { key: '', r0: 0 };
  function delay(c, s) { const d = c.d, k = [c.t.t, c.t.match, d.round, d.phase].join(); if (T.key !== k) { T.key = k; T.r0 = LEN[d.phase] && d.endsAt ? Math.max(0, LEN[d.phase] - (d.endsAt - K.now()) / 1000) : 99; } return (s - T.r0).toFixed(2) + 's'; }

  // ---- the two rooms and who's in them. The overlay's board; the room page shows it for the hostage swap, the finale and people watching
  function person(c, id) {
    const d = c.d, r = at(c, id), fin = d.phase === 'reveal', over = d.phase === 'over', irony = !c.room && c.my && !fin && !over;
    const role = over ? d.cards[id].role : fin ? (id === d.end.pres ? 'president' : id === d.end.bomb ? 'bomber' : null) : irony ? (id === c.my.pres ? 'president' : id === c.my.bomb ? 'bomber' : null) : null;
    const moved = d.phase === 'swap' && d.moved[other(r)].includes(id), body = over ? { blue: BLUE, red: RED, grey: '#b9b0a8' }[d.cards[id].team] : '';
    const ok = d.phase === 'deal' && d.ready.includes(id) || d.phase === 'pick' && d.leader[r] === id && d.sent[r];
    return `<div class="trt${moved ? ' mv' : ''}${c.room && id === c.id ? ' me' : ''}${role && fin ? ' key' : ''}" data-k="t-${esc(id)}-${moved ? d.round : r}" style="${moved ? `--d:${delay(c, 1)};` : ''}${body ? `--bd:${body};` : ''}${role && fin ? `--d:${delay(c, role === 'president' ? 2.6 : 6)}` : ''}"><i>${ART.pawn}${d.leader[r] === id && !over ? ART.crown : ''}${role ? `<em class=trb1>${ART[role]}</em>` : ''}${ok ? '<em class=trok>✓</em>' : ''}</i><b>${c.n(id)}</b></div>`;
  }
  function rooms(c) {
    const d = c.d, fin = d.phase === 'reveal';
    const box = r => { const l = d.phase === 'over' && d.end ? d.end.in.filter(id => d.where[id] === r) : inRoom(c, r); // away from the split, everyone is heard again
      return `<div class="trr${l.length > (c.portrait ? 4 : 6) ? ' many' : l.length > 3 ? ' two' : ''}" data-k="r-${r}" style="--rc:${RM[r].color}"><div class=trh>${RM[r].name}${split(c) && !c.room ? `<span class=trear${d.listen === other(r) ? ' style="visibility:hidden"' : ''}>${d.listen === 'both' ? 'on air' : 'you hear this room'}</span>` : ''}</div>${ART[r]}<div class=trps>${l.map(id => person(c, id)).join('')}</div></div>`; };
    return `<div class="trb${fin ? ' fin' : ''}${fin && d.end.boom ? ' shake' : ''}${d.phase === 'swap' ? ' open' : ''}" data-k="rooms-${d.phase === 'swap' || fin ? d.phase + d.round : 'x'}" style="${fin ? `--sh:${delay(c, 8.6)}` : ''}">${box('a')}<div class=trdoor data-k=door><i></i></div>${box('b')}${fin ? finale(c) : ''}</div>`;
  }
  // President, Bomber, then boom or not (12 s)
  function finale(c) {
    const e = c.d.end, cap = (s, len, h) => `<div class=trcap style="animation-delay:${delay(c, s)};animation-duration:${len}s">${h}</div>`, win = e.boom ? 'Red Team wins' : 'Blue Team wins';
    return `<div class=trcaps data-k=caps>${cap(.4, 2.2, 'The President is in…')}${cap(2.6, 1.8, `${c.n(e.pres)}, in ${rn(c.d.where[e.pres])}`)}${cap(4.4, 1.700, 'And the Bomber is in…')}${cap(6.1, 2.5, `${c.n(e.bomb)}, in ${rn(c.d.where[e.bomb])}`)}</div>
      <div class="trfin ${e.boom ? 'boom' : 'safe'}" data-k=fin style="animation-delay:${delay(c, 8.6)}"><div class=trbig style="animation-delay:${delay(c, 8.6)}">${svg('200 200', e.boom ? `<path d="${BURST}" fill="#ffb02e"/><path d="${BURST}" fill="#fff6df" transform="translate(28 28) scale(.72)"/>` : `<circle cx=100 cy=100 r=96 fill="${BLUE}"/><circle cx=100 cy=100 r=84 fill=none stroke="#fff" stroke-width=5 stroke-dasharray="4 10" stroke-linecap=round />`)}<b>${e.boom ? 'BOOM!' : 'SAFE!'}</b></div><div class=trwin style="animation-delay:${delay(c, 9.3)}">${win}${e.gambler ? `<small>${gambled(c)}</small>` : ''}</div></div>`;
  }
  const gambled = c => { const e = c.d.end; return `The Gambler, ${c.n(e.gambler)}, ${e.bet ? `bet on ${TEAM[e.bet]}${e.bet === e.win ? ' and wins too!' : '. Wrong!'}` : 'made no bet.'}`; };

  // ---- this page's own bits: the card stays covered until it's tapped, and covers itself again
  const L = { open: false, t: null, sel: '', seen: '', c: null };
  const redraw = () => { if (L.c) GAME_UI.tworooms.redraw(L.c.S); };
  const sig = c => [c.t.t, c.t.match, ...(c.my.notes || []).map(n => n.id + n.kind + n.round)].join();
  const AIM = { president: 'Stay out of the Bomber\'s room. Apart at the end: Blue wins.', bomber: 'End up in the same room as the President. Then it\'s boom, and Red wins.', gambler: 'You\'re on nobody\'s side. At the very end you bet on who wins, Red or Blue. If you\'re right, you win.',
    blue: 'Help the President end up away from the Bomber.', red: 'Help the Bomber end up in the President\'s room.' };
  const what = n => n.team === 'grey' ? 'Grey: on nobody\'s team' + (n.role ? ' (the Gambler)' : '') : TEAM[n.team] + (n.role ? ', ' + CARD[n.role].toLowerCase() : '');
  function card(c) {
    const m = c.my; if (!m) return ''; const fresh = m.notes.length && L.seen !== sig(c);
    if (!L.open) return `<button type=button class="trc${m.news || fresh ? ' new' : ''}" data-k=card data-tr=card><span class=trq>?</span><span><b>${m.news ? 'Your card has changed!' : fresh ? `${c.n(m.notes[0].id)} showed you their ${m.notes[0].kind}` : 'Your card' + (m.notes.length ? ' and notes' : '')}</b><small>Tap to look. Keep it out of sight of your camera</small></span></button>`;
    return `<div class="trc open ${m.team}" data-k=cardo data-tr=card role=button tabindex=0><span class=trq>${m.role ? ART[m.role] : ART.pawn}</span><span><b>${m.role ? CARD[m.role] : 'You\'re on the ' + TEAM[m.team]}</b><small>${m.role && m.team !== 'grey' ? TEAM[m.team] + '. ' : ''}${AIM[m.role || m.team]}</small></span>
      ${m.news ? `<p>${m.news === 'plain' ? 'While you were away, a team mate took over your special card.' : `${CARD[m.news]} has left the game, so you\'re ${CARD[m.news].toLowerCase()} now.`} ${c.btn('Got it', 'ok', null, 'sm')}</p>` : ''}
      ${m.notes.length ? `<div class=trnt>${m.notes.map(n => `<div data-k="n${esc(n.id)}"><i class="${n.team}"></i><b>${c.n(n.id)}</b> <span>${what(n)}</span><small>${n.kind === 'colour' ? 'colour only, ' : ''}round ${n.round}</small></div>`).join('')}</div>` : ''}<em>Tap to cover it up</em></div>`;
  }
  function wire(el, c) {
    L.c = c; if (L.open && c.my) L.seen = sig(c); if (el._tr) return; el._tr = true;
    const go = e => {
      const b = e.target.closest('[data-tr]'); if (!b || e.target.closest('[data-m]')) return;
      if (b.dataset.tr === 'card') { L.open = !L.open; clearTimeout(L.t); if (L.open) { L.seen = sig(L.c); L.t = setTimeout(() => { L.open = false; redraw(); }, 20000); } } else L.sel = L.sel === b.dataset.id ? '' : b.dataset.id;
      redraw();
    };
    el.addEventListener('click', go); el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('div[data-tr]')) { e.preventDefault(); go(e); } });
  }

  const both = k => k === 'card' ? 'cards' : 'colours';
  function talking(c) {
    const d = c.d, m = c.my, r = at(c, c.id), l = inRoom(c, r).filter(id => id !== c.id), lead = d.leader[r], all = l.length + 1, need = Math.floor(all / 2) + 1, votes = id => Object.values(d.votes).filter(x => x === id).length;
    let h = m.asks.map(a => `<div class=trask data-k="ask-${esc(a.id)}-${a.kind}"><b>${c.n(a.id)} wants to show ${both(a.kind)}</b><small>You both see each other's ${a.kind === 'card' ? 'full card' : 'team colour, not the role'}.</small><div class=gkrow>${c.btn('Show each other', 'accept', { id: a.id, kind: a.kind }, 'pri')}${c.btn('Not now', 'decline', { id: a.id }, '')}</div></div>`).join('');
    if (!lead) h += l.length ? `<div class=trask data-k=lead><b>Who should lead ${RM[r].name}?</b><small>The leader picks who gets swapped. The first person anyone taps gets the job.</small><div class=gkrow>${l.map(id => c.btn(c.n(id), 'lead', { id }, '')).join('')}</div></div>` : '<p data-k=alone>You\'re on your own in here for now.</p>';
    h += card(c);
    if (m.offer) h += `<div class="gkrow trout" data-k=out><span>Waiting for <b>${c.n(m.offer.to)}</b> to show ${both(m.offer.kind)}<span class=dots></span></span>${c.btn('Take back', 'cancel', null, 'sm')}</div>`;
    else if (m.no) h += `<div class="gkrow trout" data-k=out><span><b>${c.n(m.no)}</b> said not now.</span>${c.btn('OK', 'cancel', null, 'sm')}</div>`;
    const row = id => { const open = L.sel === id, v = votes(id), me = id === c.id;
      return `<div class="trrow${open ? ' on' : ''}" data-k="w-${esc(id)}"><button type=button data-tr=sel data-id="${esc(id)}" aria-expanded=${open}><b>${c.n(id)}${me ? ' (you)' : ''}</b>${id === lead ? '<span class=trld>Leader</span>' : v ? `<span class=trv>${v} of ${need} votes to lead</span>` : ''}<i>${open ? '▴' : '▾'}</i></button>${open ? `<div class=gkrow>${me ? '' : c.btn('Show cards', 'offer', { id, kind: 'card' }, 'pri') + c.btn('Show colours', 'offer', { id, kind: 'colour' }, '')}${lead && id !== lead ? c.btn(d.votes[c.id] === id ? '✓ Your vote to lead' : 'Vote to lead', 'lead', { id }, '') : lead && d.votes[c.id] ? c.btn('Keep the leader', 'lead', { id }, '') : ''}${me && id === lead ? '<span class=gkh>You pick who gets swapped when the time is up.</span>' : ''}</div>` : ''}</div>`; };
    return h + `<div class=trlist data-k=list><h3>With you in ${RM[r].name}</h3>${l.length ? '<small class=gkh>Tap someone to show each other your cards, or to vote for a new leader.</small>' : ''}${[...l, c.id].map(row).join('')}</div>${elsewhere(c, r)}`;
  }
  const elsewhere = (c, r) => { const o = other(r); return `<p class=gkh data-k=else>${rn(o)}: ${inRoom(c, o).map(id => c.n(id) + (c.d.leader[o] === id ? ' (leader)' : '')).join(', ') || 'nobody'}</p>`; };
  const ppl = n => n === 1 ? '1 person' : n + ' people';
  function choosing(c) {
    const d = c.d, r = at(c, c.id), o = other(r), n = d.quota[r], name = x => !d.leader[x] ? 'Nobody' : c.n(d.leader[x]), chance = d.chance.includes(r) ? `<p class="gkh gkc" data-k=ch>${RM[r].name} had no leader, so ${c.n(d.leader[r])} was picked at random.</p>` : '';
    let h = '';
    if (d.leader[r] === c.id && !d.sent[r]) { const p = c.my.picks || [];
      h = `<div class="gkbig gkc" data-k=q>Who goes to ${rn(o)}?</div><p class=gkc data-k=q2>You lead this room. Pick ${ppl(n)}, not yourself.</p><div class=trpick data-k=pk>${inRoom(c, r).filter(id => id !== c.id).map(id => c.btn((p.includes(id) ? '✓ ' : '') + c.n(id), 'pick', { id }, 'big ' + (p.includes(id) ? 'pri' : ''), `data-k="k-${esc(id)}"`)).join('')}</div><div class="gkrow gkc" data-k=snd>${c.btn(p.length === n ? `Send ${c.names(p)}` : `Pick ${ppl(n)}`, 'send', null, 'big green', p.length === n ? '' : 'disabled')}</div>`;
    } else h = `<div class="gkbig gkc" data-k=q>${d.sent[r] ? n ? 'Decided. Waiting for the other room' : 'Nobody has to leave your room' : `${name(r)} is choosing who to send`}<span class=dots></span></div><p class=gkc data-k=q2>${n && d.leader[r] !== c.id ? `${n === 1 ? 'One of you' : 'Two of you'} will move to ${rn(o)}. You can still argue your case.` : `${name(o)} is choosing in ${rn(o)}.`}</p>`;
    return h + chance + card(c) + elsewhere(c, r);
  }
  function main(c) {
    const d = c.d, r = at(c, c.id), mine = isIn(c, c.id), clock = d.endsAt && !LEN[d.phase] ? `<span class=trclk>${c.clock(d.endsAt)}</span>` : ''; ME = c.id;
    let h = `<div class=gkrow data-k=hd>${mine ? `<span class=trat style="--rc:${RM[r].color}">${RM[r].name}</span>` : ''}${mine && split(c) && [r, 'both'].includes(d.listen) ? '<span class=tronair>On stream</span>' : ''}<span class=pill>${d.round ? `Round ${d.round} of ${d.rounds}` : 'Getting ready'}</span><span style="flex:1"></span>${clock}</div>`;
    if (d.phase === 'deal') {
      h += mine ? `<div class="gkbig gkc" data-k=q>You start in ${rn(r)}</div>${card(c)}${d.ready.includes(c.id) ? `<p class=gkc data-k=rd>Waiting for ${c.names(c.ids.filter(id => isIn(c, id) && !d.ready.includes(id)))}<span class=dots></span></p>` : `<div class="gkrow gkc" data-k=rd>${c.btn('I\'ve seen my card', 'ready', null, 'pri big')}</div>`}<p class="gkh gkc" data-k=info>When the doors close, you'll only hear the people in your own room.</p>${elsewhere(c, r)}` : `<div class="gkbig gkc" data-k=q>Everyone is looking at their card</div>`;
    } else if (d.phase === 'swap') { const m = mine && d.moved[other(r)].includes(c.id); h += `<div class="gkbig gkc" data-k=q>${m ? `You've been sent to ${rn(r)}!` : mine ? 'Hostages on the move' : 'The rooms swap hostages'}</div><p class=gkc data-k=mv>${walk(c)}</p>${rooms(c)}`; }
    else if (d.phase === 'bet') h += c.my && c.my.role === 'gambler' ? `<div class="gkbig gkc" data-k=q>You're the Gambler. Who wins?</div><p class=gkc data-k=q2>Red wins if the President and the Bomber are in the same room. Bet right and you win too.</p><div class=trpick data-k=bt>${c.btn('Red Team', 'bet', { team: 'red' }, 'big red')}${c.btn('Blue Team', 'bet', { team: 'blue' }, 'big trblue')}</div>` : `<div class="gkbig gkc" data-k=q>Everyone's back together</div><p class=gkc data-k=q2>The Gambler is placing a bet<span class=dots></span> Then all is revealed. No showing cards!</p>${rooms(c)}`;
    else if (d.phase === 'reveal') h += rooms(c);
    else if (!mine) h += d.phase === 'pick' ? `<div class="gkbig gkc" data-k=q>The leaders are choosing hostages<span class=dots></span></div>` : '';
    else h += d.phase === 'talk' ? talking(c) : choosing(c);
    if (!mine && ['deal', 'talk', 'pick'].includes(d.phase)) h += rooms(c) + (c.inGame ? '<p data-k=next><b>You\'re in from the next game.</b> This one has already been dealt.</p>' : '') + (split(c) && !r ? '<p class=gkh data-k=wat>You hear what the stream hears. The people in the rooms can\'t hear you.</p>' : '');
    return h;
  }
  const walk = c => { const m = c.d.moved, one = x => m[x].length ? `<span class=trgo><b>${c.names(m[x])}</b> → ${rn(other(x))}</span>` : ''; return [one('a'), one('b')].filter(Boolean).join(' '); };
  function board(c) {
    const d = c.d, my = c.my, say = { deal: 'Everyone is looking at their card', talk: `Round ${d.round} of ${d.rounds}`, pick: 'The leaders are choosing hostages', swap: d.moved && walk(c), bet: 'The Gambler is placing a bet', reveal: 'The moment of truth' }[d.phase];
    const same = my && my.pres && my.bomb && at(c, my.pres) === at(c, my.bomb), s = my && my.shown, ago = s ? (K.now() - s.at) / 1000 : 99;
    return `<div class=trtop data-k=top><span>${say}${['pick', 'bet', 'deal'].includes(d.phase) ? '<span class=dots></span>' : ''}</span>${d.endsAt && !LEN[d.phase] ? `<span class=trclk>${c.clock(d.endsAt)}</span>` : ''}</div>${rooms(c)}
      ${s && ago < 7 && d.phase === 'talk' ? '' : my && split(c) ? `<div class="trnow ${same ? 'boom' : 'safe'}" data-k="now${d.phase === 'swap' ? d.round : ''}"${d.phase === 'swap' ? ` style="animation:trcap2 .5s ${delay(c, 4.6)} both"` : ''}>If it ended now: <b data-k="${same}">${same ? 'boom!' : 'the President is safe'}</b></div>` : ''}
      ${s && ago < 7 && d.phase === 'talk' ? `<div class=trshown data-k="sh${s.at}"><b>${c.n(s.a)}</b> and <b>${c.n(s.b)}</b> just showed each other their ${both(s.kind)}</div>` : ''}`;
  }
  const over = c => { const d = c.d, e = d.end; return e ? `<div class=trover data-k=ov>${e.boom ? `The President (${c.n(e.pres)}) and the Bomber (${c.n(e.bomb)}) ended up in the same room.` : `The President (${c.n(e.pres)}) got away from the Bomber (${c.n(e.bomb)}).`}${e.gambler ? ' ' + gambled(c) : ''}</div>${rooms(c)}`
    : d.why ? `<div class=trover data-k=ov>${CARD[d.why]} left and there was nobody on the team to take over.</div>` : ''; };

  K.play({
    kind: 'tworooms', name: 'Two Rooms and a Boom', teams: { red: { name: 'Red Team', color: RED }, blue: { name: 'Blue Team', color: BLUE }, a: RM.a, b: RM.b }, winText: k => TEAM[k] + ' wins', // a and b: the camera frames' colours
    pitch: 'Keep the Bomber away from the President. You\'re split between two rooms, and nobody can hear the other one.',
    look: { gnd: '#8c3b2a', ink: '#fff6df', dim: '#f0c9b4', bg2: '#6e2a1d', bg3: '#74301f', line: '#b8644f', frame: '#4d1b12', accent: '#ffd24a', on: '#1c1210', green: '#1f7f4c', red: '#d92b20', gain: '#ffd24a', low: '#ffd24a', font: ['Bangers', 'bangers'], cw: .42,
      scene: K.scene((W, H) => { // the outside wall of the house the two rooms are in
        let s = ''; for (let y = 0, r = 0; y < H; y += 60, r++) for (let x = r % 2 ? -80 : 0; x < W; x += 160) if (((x / 80) * 3 + r * 7) % 11 < 2) s += `M${x + 6} ${y + 6}h148v48h-148z`;
        return `<path fill="#8c3b2a" d="M0 0H${W}V${H}H0z"/><path fill="#97432f" d="${s}"/>`; }) },
    tour: () => { const D = K.demo; return [
      [D.cards({ p: ART.president, t: 'President', s: 'Blue Team', c: BLUE }, { p: ART.bomber, t: 'Bomber', s: 'Red Team', c: RED }), 'Two secret teams', 'Your card says which team you\'re on. Blue protects the President. Red wants the Bomber next to the President.'],
      [`<div class=gtcards><div><b>One room</b>${ART.pawn}<small>Talk, bluff, trade</small></div><div><b>The other</b>${ART.pawn}<small>You can't hear them</small></div></div>`, 'Two rooms', 'You\'re split up, and you only see and hear the people in your own room.'],
      [D.keys('Show cards', 'Show colours'), 'Find out who\'s who', 'If you both agree, you see each other\'s card, or only its colour. That\'s always true. Anything you say may be a lie.'],
      [`<div class=gtcards><div>${ART.crown}<b>Leader</b><small>Picks who has to go</small></div></div>`, 'Leaders swap people', 'Each room chooses a leader. When the time is up, they send somebody to the other room. There are three rounds, each shorter than the last.'],
      [D.cards({ t: 'Boom!', s: 'Same room: Red wins', c: RED }, { t: 'Safe', s: 'Different rooms: Blue wins', c: BLUE }), 'Where do they end up?', 'After the last swap, it\'s all about where the President and the Bomber are.']]; },
    rules: ['Blue Team protects the <b>President</b>. Red Team has the <b>Bomber</b>. If those two are in the same room at the end, it goes boom and Red wins. If not, Blue wins.', 'Your card is secret. With an odd number of players, one of you is the <b>Gambler</b>, on nobody\'s side: they bet on the winner at the very end, and win if they\'re right.',
      'You\'re split between two rooms, and you only see and hear your own. There are three rounds, each shorter than the last.', 'Each room needs a <b>leader</b>. The first person somebody else taps gets the job. More than half the room can vote in a new one.',
      '<b>Show cards</b> or <b>show colours</b>: if you both agree, you each see the other\'s. You can lie about everything else.', 'When time is up, each leader picks who gets swapped to the other room (one person; two in round one with 11 or 12 players). Leaders can\'t send themselves.',
      'If the President or the Bomber drops out, a team mate secretly gets their card.'],
    css: `.trn{background:var(--rc);color:#1c1210;padding:0 .35em;white-space:nowrap}.trgo{display:inline-block;margin:0 .5em}.trat{background:var(--rc);color:#1c1210;font:21px/1.2 var(--disp);padding:4px 12px}.trclk{font:30px/1 var(--disp)}.trblue{background:${BLUE};color:#fff}
.trc{display:grid;grid-template-columns:auto 1fr;gap:4px 12px;align-items:center;width:100%;text-align:left;border:3px solid #1c1210;background:#fff6df;color:#1c1210;border-radius:4px;padding:9px 12px;cursor:pointer;font:inherit}.trc b{display:block;font:22px/1.1 var(--disp)}.trc small{display:block;color:#5b4540;font-size:13px;line-height:1.3}
.trc .trq{width:38px;height:48px;border-radius:3px;background:#1c1210;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:24px;color:var(--amber)}.trc .trq svg{width:32px}.trc.new{background:#ffd24a;animation:trnew 1.4s infinite alternate}@keyframes trnew{to{transform:translateY(-3px)}}
.trc.open{background:#4a4644;color:#fff}.trc.open.blue{background:#174aa3}.trc.open.red{background:#b32218}.trc.open small{color:#fff;font-size:14px}.trc.open>p,.trc.open>em,.trnt{grid-column:1/-1}.trc>em{font-style:normal;font-size:12px;opacity:.7;text-align:center}.trc.blue .bd{fill:${BLUE}}.trc.red .bd{fill:${RED}}
.trnt{border-top:1px solid rgba(255,255,255,.2);padding-top:6px;display:flex;flex-direction:column;gap:4px}.trnt>div{display:flex;flex-wrap:wrap;gap:0 7px;align-items:center;font-size:14px}.trnt b{font-size:14px}.trnt i{width:12px;height:12px;border-radius:50%;background:#98a0ae;border:1.5px solid #fff}.trnt i.blue{background:${BLUE}}.trnt i.red{background:${RED}}.trnt small{margin-left:auto;font-size:12px!important}
.trask{border:3px solid #1c1210;padding:10px 12px;display:flex;flex-direction:column;gap:7px;background:#ffd24a;color:#1c1210}.trask .btn{color:var(--ink)}.trask .btn.pri{background:#1c1210;color:#fff}.trask b{font-size:17px}.trask small{color:#4a3a14;line-height:1.3}.trask .btn{min-height:44px}.trout{background:var(--bg3);border-radius:10px;padding:6px 6px 6px 12px;justify-content:space-between}
.trlist{display:flex;flex-direction:column;gap:6px}.trlist h3{margin:0}.trrow{background:var(--bg3);border-radius:10px}.trrow.on{box-shadow:inset 0 0 0 2px var(--line)}.trrow>button{all:unset;box-sizing:border-box;width:100%;min-height:44px;padding:6px 14px;display:flex;align-items:center;gap:8px;cursor:pointer}.trrow>button:focus-visible{outline:2px solid var(--amber);border-radius:10px}.trrow>button b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.trrow i{margin-left:auto;font-style:normal;color:var(--dim)}.trrow>.gkrow{padding:2px 10px 10px}.trrow .btn{min-height:44px;padding:8px 13px}
.trld{color:var(--amber);font-size:13px;font-weight:700;white-space:nowrap}.trv{font-size:12px;font-weight:700;background:var(--amber);color:#1b1404;padding:2px 8px;white-space:nowrap}
.trpick{display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px}.trpick .btn{min-width:0;padding:11px 6px;overflow:hidden;font-size:17px}
.trb{position:relative;display:grid;grid-template:minmax(0,1fr)/1fr 1.6em 1fr;font-size:clamp(8.5px,2.3cqw,14px);width:100%;text-align:center;overflow:hidden;background:#1c1210;border:.4em solid #1c1210}#gmb .trb{flex:1;min-height:0;font-size:1em}
.trr{position:relative;min-width:0;min-height:0;display:flex;flex-direction:column;background:var(--rc);color:#1c1210;padding-bottom:.6em}.trh{color:#1c1210;font:2.6em/1.1 var(--disp);padding:.2em .4em 0;position:relative}.tronair{background:var(--red);color:#fff;font-weight:700;font-size:13px;padding:3px 8px}.trear{font:700 .5em/1.3 var(--font);background:#1c1210;color:#fff;padding:.1em .5em;display:block;width:max-content;margin:.15em auto;white-space:nowrap}@media(max-width:820px){.tronair+.pill{display:none}}
.trsc{display:block;width:100%;height:auto;margin-bottom:.6em}.trps{flex:1;display:flex;flex-wrap:wrap;gap:1.1em .2em;justify-content:center;align-content:center;padding:.6em .1em 0}
.trt{width:8.6em;display:flex;flex-direction:column;align-items:center;gap:.25em}.trt>i{position:relative;width:5em;height:5em}.trt .bd{fill:var(--bd,#efe3c8);stroke:#1c1210;stroke-width:2}.trt>b{font-size:1.45em;line-height:1.15;max-width:100%;overflow-wrap:anywhere}.trt.me>b{background:#1c1210;color:#fff;padding:0 .4em}.trt svg{display:block;width:100%}.trt .trcr{position:absolute;width:54%;left:23%;top:-.9em}
.trb1{position:absolute;right:-1.3em;bottom:-.1em;width:3.3em;}.trok{position:absolute;left:-.6em;bottom:0;width:1.6em;height:1.6em;border-radius:50%;background:var(--green);color:#fff;font-style:normal;font-weight:800;line-height:1.6em}
#gmb .trsc{height:3.2em;margin-bottom:0}#gmb .trt{width:8.9em}#gmb .trt>i{width:5.8em;height:5.8em}#gmb .two .trt>i{width:4.5em;height:4.5em}#gmb .many .trt{width:6.5em}#gmb .many .trt>i{width:4em;height:4em}#gmb .trt>b{font-size:1.5em}#gmb .many .trt>b{font-size:1.25em}#gmb .trr{container-type:size}@container (min-height:25em){#gmb .two .trt>i{width:6.4em;height:6.4em}#gmb .two .trps{gap:1.8em .2em}}
#gmb.tall .trt{width:9.4em}#gmb.tall .many .trt{width:6.6em}#gmb.tall .many .trps{gap:1.6em 0;padding-inline:0}#gmb.tall .many .trt>b{font-size:1.2em}#gmb.tall .trr .trt>i{width:4.3em;height:4.3em}
.trdoor{align-self:center;height:9em;background:#1c1210;position:relative;z-index:1}.trdoor i{position:absolute;inset:0;background:#fff6df;border:.2em solid #1c1210;transition:transform .8s;transform-origin:0 50%}.open .trdoor i{transform:perspective(20em) rotateY(-80deg)}
.trr{z-index:0}.trr:has(.mv){z-index:2}.mv{animation:trwalk 3.4s var(--d) both cubic-bezier(.45,.05,.4,1);z-index:3}.mv>i{animation:trbob .34s var(--d) 10 alternate both}.trr:first-child .mv{--from:110%}.trr:last-child .mv{--from:-110%}
@keyframes trwalk{from{transform:translateX(calc(var(--from)*2.2)) scale(1.15)}85%{transform:none}92%{transform:scale(1.18)}to{transform:none}}@keyframes trbob{from{transform:rotate(-7deg)}to{transform:translateY(-.5em) rotate(7deg)}}
.key .trb1{animation:trpop .6s var(--d) both cubic-bezier(.3,1.7,.6,1)}@keyframes trpop{from{opacity:0;transform:scale(4)}}.trb.fin{padding-bottom:4.6em}.trcaps{position:absolute;inset:0;z-index:5;pointer-events:none}.trcap{position:absolute;left:0;right:0;bottom:.35em;margin:0 auto;width:fit-content;max-width:94%;background:#fff6df;color:#1c1210;padding:.15em .7em .1em;font:3em/1.15 var(--disp);animation:trcap both}@keyframes trcap{0%{opacity:0;transform:translateY(.6em)}12%,90%{opacity:1;transform:none}to{opacity:0}}
.trfin{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4em;animation:trflash 1s both}.trfin.boom{background:#d92b20}.trfin.safe{background:#1f5fd0}@keyframes trflash{0%{opacity:0;filter:brightness(1)}8%{opacity:1;filter:brightness(6)}to{opacity:1;filter:none}}
.trbig{position:relative;width:min(23em,60%);flex:0 1 auto;animation:trblow .8s both cubic-bezier(.2,1.6,.5,1)}.trbig svg{display:block;width:100%}.trbig b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font:8em/1 var(--disp);color:#fff;-webkit-text-stroke:.09em #1c1210;paint-order:stroke fill;transform:rotate(-6deg)}@keyframes trblow{from{transform:scale(.05)}}
.trwin{font:5em/1.1 var(--disp);color:#fff;animation:trcap2 .6s both}.trwin small{display:block;font:700 .34em/1.3 var(--font);padding:0 .5em}@keyframes trcap2{from{opacity:0;transform:translateY(.5em)}}.shake>.trr{animation:trshake .09s var(--sh) 12 alternate}@keyframes trshake{from{transform:translate(-.6em,.3em)}to{transform:translate(.6em,-.4em)}}
.trtop{display:flex;gap:1.2em;align-items:center;justify-content:center;font:3.4em/1.05 var(--disp)}#gmb .trclk{font-size:1.4em}.trnow{font-size:1.8em;font-weight:700;padding:.15em .7em;background:${BLUE};color:#fff}.trnow.boom{background:${RED}}.trshown{max-width:100%;background:#fff6df;color:#1b1404;font-size:1.6em;padding:.15em .6em;animation:trshow 7s both}@keyframes trshow{0%,100%{opacity:0;transform:translateY(1em)}7%,92%{opacity:1;transform:none}}
.trover{text-align:center;font-weight:700}#gmb .trover{font-size:1.6em}#gmb .gkb:has(.trover){justify-content:flex-start}#gmb .gkb:has(.trover)>.trb{width:100%}`,
    main, board, over,
    after(el, c) { if (c.room) wire(el, c); },
    hostTools: c => { const d = c.d, seg = (r, l) => `<button type=button data-m=listen data-a="${esc(JSON.stringify({ room: r }))}" class="${(d.auto ? 'auto' : d.listen) === r ? 'on' : ''}">${l}${d.auto && split(c) && d.listen === r ? ' 🔊' : ''}</button>`, nx = { deal: 'Close the doors', talk: 'End the round now', pick: 'Swap now', bet: 'Reveal now' }[d.phase];
      return (split(c) || d.phase === 'deal' ? `<span class=gkh>Stream hears</span><span class=gkseg>${seg('a', 'Library')}${seg('b', 'Kitchen')}${seg('both', 'Both')}${seg('auto', 'Takes turns')}</span>` : '') + (nx ? c.btn(nx, 'next', { from: d.phase + d.round }, 'sm ghost', 'data-sure="Sure?"') : ''); },
    status: c => { const a = c.my && c.my.asks && c.my.asks[0], d = c.d; return a ? `${c.name(a.id)} wants to show ${both(a.kind)}` : { deal: 'Look at your card', talk: `Round ${d.round} of ${d.rounds}`, pick: 'Leaders are choosing hostages', swap: 'Hostage swap', bet: 'The Gambler is betting', reveal: 'The reveal…' }[d.phase]; },
    turn: () => 'Choose who to send',
    tile(c, id) { const d = c.d, r = at(c, id); if (!r) return { tags: ['Next game'] }; const l = d.leader[r] === id; return { team: r, tags: [RM[r].short + (l ? ' leader' : '')], card: d.phase === 'pick' && l && d.sent[r] ? { back: true, label: 'Decided', color: RM[r].color, ink: '#1c1210' } : null }; },
    order: (c, id) => { const r = at(c, id), m = at(c, ME) || 'a'; return !r || !c.playing(id) ? 2 : r === m ? 0 : 1; }, // your own room first
    // in the rooms: only your own room. Someone who left hears the room they were in; anyone else watching hears what the stream hears, and no room hears them
    hears(c, id) { if (!split(c)) return true; const from = isIn(c, id) ? at(c, id) : ''; if (isIn(c, c.id)) return from === at(c, c.id); const r = at(c, c.id); return !from || (r ? from === r : c.d.listen === 'both' || c.d.listen === from); },
    onAir: (c, id) => !split(c) || !isIn(c, id) || c.d.listen === 'both' || c.d.listen === at(c, id), // someone not playing can talk to the stream without the rooms hearing
    stop() { clearTimeout(L.t); L.open = false; L.sel = L.seen = ''; L.c = null; },
  });
  GAME_UI.tworooms.teams = [['red', 'Red Team'], ['blue', 'Blue Team']]; // the rooms can't win
})();
