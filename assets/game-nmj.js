// No More Jockeys on the page (rules: play/nmj.js, kit: assets/game-ui.js, guide: docs/GAMES.md). The overlay's star is the wall of bans.
(function () {
  const K = GAME_KIT, esc = K.esc;
  // ---- the verdict, timed from the server's clock so every screen shows it together: the ballots turn over, then the numbers, a breath, the stamp.
  // Worked out once per vote, so a redraw doesn't start it again.
  const L = { key: '', r0: 0 };
  const at = c => { const k = [c.t.t, c.t.match, c.d.verdict.n].join(); if (L.key !== k) { L.key = k; L.r0 = c.d.endsAt ? Math.max(0, 9 - (c.d.endsAt - K.now()) / 1000) : 99; } return s => `animation-delay:${(s - L.r0).toFixed(2)}s`; };
  const ballot = v => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 146 108"><rect width="146" height="108" rx="12" fill="${v === 'out' ? '#c81e36' : '#1f7a3a'}"/><rect x="6" y="6" width="134" height="96" rx="8" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3"/><path d="${v === 'out' ? 'M51 32L95 76M95 32L51 76' : 'M46 56L66 76L102 34'}" fill="none" stroke="#fff" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
  const names = m => m.names.map(n => `<span>${esc(n)}</span>`).join(' <i>and</i> '), isIn = (c, id) => c.d.alive.includes(id), me = c => c.inGame && isIn(c, c.id);
  const coins = (n, per) => `<span class=nmco aria-label="${n} challenge${n === 1 ? '' : 's'} left">${Array.from({ length: Math.max(n, per) }, (_, i) => `<i class="${i < n ? '' : 'no'}"></i>`).join('')}</span>`;
  const next = c => { const o = c.d.order, i = o.indexOf(c.d.turn); for (let k = 1; k < o.length; k++) { const id = o[(i + k) % o.length]; if (isIn(c, id)) return id; } return null; };
  const bansN = n => `${n} ban${n === 1 ? '' : 's'}`;
  const note = c => { const n = c.d.note; if (!n) return ''; const w = c.n(n.id), t = { ban: `Ban ${c.d.bans} is in`, time: `${w} ran out of time: one challenge fewer`, timeout: `${w} ran out of time and is out`, skip: `${w}'s turn was skipped`, left: `${w} left the game`, out: `${w} is out` }[n.kind]; return `<div class="nmnote ${n.kind}" data-k="note${c.d.seq}">${t}</div>`; };
  const move = c => { const m = c.d.move; return `<div class=nmmove data-k="mv${c.d.seq}"><div class=nmname>${names(m)}</div><div class=nmcat data-k="c${esc(m.cat)}"><small>No more</small> ${esc(m.cat)}</div></div>`; };
  const answers = c => `<div class="gkppl gkc" data-k=ans>${c.d.alive.filter(i => i !== c.d.move.by).map(i => { const y = c.d.accepted.includes(i); return `<span class="${y ? 'nmok' : ''}" data-k="a${esc(i)}">${y ? '✓ ' : ''}${c.n(i)}${y ? '' : '…'}</span>`; }).join('')}</div>`;
  // everybody in turn order, with the challenges they have left
  const table = c => `<div class=nmppl data-k=tbl>${c.d.order.map(i => { const y = isIn(c, i); return `<span class="${y ? '' : 'out'}${i === c.d.turn && y ? ' on' : ''}${i === c.id ? ' me' : ''}" data-k="t${esc(i)}">${c.n(i)} ${y ? coins(c.d.tokens[i], c.d.per) : '<b>Out</b>'}</span>`; }).join('')}</div>`;

  // ---- a vote: ballots lie face down until all are in
  function ballots(c) {
    const v = c.d.vote, r = c.d.verdict, d = r ? at(c)(.8) : '', l = c.d.order.filter(i => r && r.votes[i] || (v ? v.voters.includes(i) : isIn(c, i)));
    return `<div class=nmbx data-k=bx><div class="nmbs${l.length > (c.portrait ? 4 : 7) ? ' many' : ''}" data-k=bs>${l.map(i => { const x = r && r.votes[i], done = r ? !!x : v.voted.includes(i);
      return `<div class="nmb${done ? ' in' : ''}${x ? ' up ' + x : ''}" data-k="b${esc(i)}"><i${x ? ` style="${d}"` : ''}><u></u><b>${x ? `<img src="${ballot(x)}" alt="${x === 'out' ? 'Out' : 'Safe'}">` : ''}</b></i><span>${c.n(i)}</span></div>`; }).join('')}</div></div>`;
  }
  const claim = (c, v) => `<div class=nmclaim data-k=cl><b>${c.n(v.by)}</b> says that breaks <em>“No more ${esc(v.claim)}”</em></div>`;
  function result(c) {
    const r = c.d.verdict, t = at(c), why = r.tie ? `<small>Level: ${c.n(r.target)}'s own vote decides</small>` : '';
    return `<div class=nmres data-k=res><div class=nmtally style="${t(1.9)}"><b class=o>${r.yes} out</b><b class=s>${r.no} safe</b>${why}</div><div class="nmstamp ${r.out ? 'out' : 'safe'}" data-k=st style="${t(3.6)}">${r.out ? 'Out!' : 'Safe'}</div><p class=nmthen style="${t(4.4)}">${r.out ? `${c.n(r.target)} is out. ${c.n(r.by)} gets the token back.` : `${c.n(r.target)} plays on. ${c.n(r.by)}'s token is gone.`}</p></div>`;
  }

  // ---- the bans, for those who may see them
  const card = (c, m, i, cls) => `<div class="nmcard ${cls}" data-k="w${i}" style="--t:${[-1.6, 1.1, -.5, 1.8, -1.1, .6][i % 6]}deg"><small>${m.broke ? 'Out!' : 'No more'}</small><b>${esc(m.broke || m.cat)}</b><span>${m.names.map(esc).join(' / ')} · ${c.n(m.by)}</span></div>`;
  const list = (c, l, t) => l.length ? `<div data-k=list><h3>${t}</h3><ol class=nmlist>${l.map((m, i) => `<li class="${m.broke ? 'x' : ''}${c.my && c.my.match === i ? ' hit' : ''}"><b>${m.broke ? `Out: broke “No more ${esc(m.broke)}”` : `No more ${esc(m.cat)}`}</b><span>${m.names.map(esc).join(' / ')} · ${c.n(m.by)}</span></li>`).join('')}</ol></div>` : '';

  function main(c) {
    const d = c.d, mine = c.id === (d.move ? d.move.by : d.turn) && me(c), m = me(c), tok = d.tokens[c.id] || 0;
    let h = `<div class=gkrow data-k=hd><span class="pill nmcount">${bansN(d.bans)}</span>${m ? `<span class=gkh>Challenges</span>${coins(tok, d.per)}` : `<span class=gkh>${d.order.includes(c.id) ? 'You\'re out: enjoy the show' : 'You\'re watching this one'}</span>`}<span style="flex:1"></span>${d.endsAt && d.phase !== 'verdict' ? c.clock(d.endsAt) : ''}</div>`;
    if (d.phase === 'turn') {
      h += note(c);
      if (mine) h += `<h3 data-k=yt>${d.bans ? `Your turn: get past ${d.bans === 1 ? 'the ban' : `all ${d.bans} bans`}` : 'Your turn: name somebody'}</h3><form class=nmf data-m=say data-k="say${d.seq}"><input class=field name=name maxlength=60 placeholder="Who? Anyone well known" aria-label="Who you're naming" autocomplete=off autocapitalize=words enterkeyhint=next required><label><span>No more</span><input class=field name=cat maxlength=90 placeholder="something they are" aria-label="No more…" autocomplete=off autocapitalize=off enterkeyhint=send required></label><button class="btn pri big">Say it</button></form>`;
      else { const n = next(c); h += `<div class="gkbig gkc" data-k=who>${c.n(d.turn)} is thinking<span class=dots></span></div><p class="gkh gkc">${m && n === c.id ? '<b class=nmnx>You\'re next.</b> ' : ''}${d.bans ? m ? 'The bans aren\'t listed. Remember them!' : '' : 'The first ban is on its way.'}</p>`; }
    } else if (d.phase === 'respond') {
      const yes = d.accepted.includes(c.id);
      h += `<div class="gkc gkh" data-k=by>${mine ? 'You said' : c.n(d.move.by) + ' says'}</div>${move(c)}`;
      if (m && !mine) {
        h += `<div class=nmbtn data-k=btn>${yes ? '<span class="btn big nmdone">✓ Accepted</span>' : c.btn('Accept', 'accept', null, 'green big')}${c.btn('Name another', 'another', null, 'big')}</div>`;
        if (d.bans && tok) h += `<details class=nmch data-k="ch${d.seq}"><summary class="btn big">Challenge <i class=nmc1></i></summary><p class=gkh>Which earlier ban does it break? It costs a token; you get it back if the vote goes your way.</p><form class=nmf data-m=challenge><label><span>No more</span><input class=field name=claim maxlength=90 placeholder="the ban, as you remember it" aria-label="The ban it breaks" autocomplete=off autocapitalize=off enterkeyhint=send required></label><button class="btn red big">Challenge!</button></form></details>`;
        else if (d.bans) h += '<p class="gkh gkc">No challenges left.</p>';
      } else if (mine) h += '<p class="gkh gkc">Do the others accept it?</p>';
      h += answers(c);
    } else if (d.phase === 'another') {
      h += `<div class="gkc gkh" data-k=by>${c.n(d.asked)} asks for another</div>${move(c)}`;
      if (mine) h += `<form class="nmf nmone" data-m=more data-k="more${d.seq}-${d.move.names.length}"><input class=field name=name maxlength=60 placeholder="Another one who fits" aria-label="Another person" autocomplete=off autocapitalize=words enterkeyhint=send required><button class="btn pri">Say it</button></form><details class=nmch data-k="re${d.seq}"><summary class="btn">Can't? Change the ban</summary><form class=nmf data-m=recat><label><span>No more</span><input class=field name=cat maxlength=90 placeholder="something else ${esc(d.move.names[0])} is" aria-label="A new ban" autocomplete=off autocapitalize=off enterkeyhint=send required></label><button class="btn pri">Change it</button></form></details>`;
      else h += `<p class=gkc>${c.n(d.move.by)} names somebody else who fits, or changes the ban<span class=dots></span></p>`;
    } else if (d.phase === 'vote') {
      const v = d.vote, my = c.my && c.my.vote;
      h += `${move(c)}${claim(c, v)}`;
      if (c.inGame && v.voters.includes(c.id)) h += `${m ? '' : '<p class="gkc nmnx" data-k=jury>Only two left, so you get a vote too.</p>'}<div class=nmbtn data-k=vb>${c.btn('Out', 'vote', { v: 'out' }, 'big nmo' + (my === 'out' ? ' on' : ''))}${c.btn('Safe', 'vote', { v: 'safe' }, 'big nms' + (my === 'safe' ? ' on' : ''))}</div><p class="gkh gkc">${my ? 'You can still change your mind. ' : ''}If it's level, ${mine ? 'your own vote decides' : `${c.n(d.move.by)}'s own vote decides`}.</p>`;
      h += ballots(c);
    } else if (d.phase === 'verdict') h += `<div class="gkc gkh" data-k=vh>${names(d.move)} · “No more ${esc(d.verdict.claim)}”</div>${ballots(c)}${result(c)}`;
    if (d.phase !== 'verdict') h += table(c);
    if (c.my && c.my.list) h += list(c, c.my.list, 'The bans so far <span class=gkh>shh!</span>');
    return h;
  }

  // ---- overlay
  function wall(c) {
    const l = c.my && c.my.list, fresh = c.d.note && c.d.note.kind === 'ban' ? c.d.bans - 1 : -1;
    if (!c.d.bans) return ''; if (l) return `<div class=nmwall data-k=wall>${l.map((m, i) => card(c, m, i, i === fresh ? 'new' : c.my.match === i ? 'hit' : '')).join('')}</div>`;
    // viewers see no bans: how many, and nothing about which
    return `<div class=nmnum data-k=num><b data-k="n${c.d.bans}">${c.d.bans}</b><span>${c.d.bans === 1 ? 'thing is' : 'things are'} banned</span></div><div class=nmwall data-k=wall>${Array.from({ length: c.d.bans }, (_, i) => `<div class="nmcard blank${i === fresh ? ' new' : ''}" data-k="w${i}" style="--t:${[-1.6, 1.1, -.5, 1.8][i % 4]}deg"><small>No more</small><b>▇▇▇▇▇▇</b></div>`).join('')}</div>`;
  }
  function board(c) {
    const d = c.d, clock = d.endsAt && d.phase !== 'verdict' ? ` <span class=nmclk>${c.clock(d.endsAt)}</span>` : '';
    if (d.phase === 'vote' || d.phase === 'verdict') return `<div class=nmdrama data-k=dr><div class=nmbang>Challenge!</div><div class=nmwho><b>${names(d.move)}</b><span>named by ${c.n(d.move.by)}</span></div>${claim(c, d.vote || d.verdict)}${ballots(c)}${d.phase === 'verdict' ? result(c) : `<div class=nmres data-k=res><p class=gkh>Out or safe? The players are voting<span class=dots></span></p></div>`}</div>`;
    let h;
    if (d.phase === 'turn') h = `<div class=nmtop data-k="t${d.seq}"><div class=nmname>${c.n(d.turn)}${clock}</div><p>${d.bans ? `Name somebody who gets past ${d.bans === 1 ? 'the ban' : `all ${d.bans} bans`}<span class=dots></span>` : 'Name somebody, and ban something they are<span class=dots></span>'}</p>${note(c)}</div>`;
    else h = `<div class=nmtop data-k="m${d.seq}"><p>${d.phase === 'another' ? `<b>${c.n(d.asked)}</b> wants another one from <b>${c.n(d.move.by)}</b>${clock}` : `<b>${c.n(d.move.by)}</b> says`}</p>${move(c)}${d.phase === 'respond' ? answers(c) : ''}</div>`;
    return h + wall(c) + table(c);
  }
  // the wall's cards as large as fits; when even small ones don't, the oldest go
  function fit(w) {
    const kids = [...w.children]; kids.forEach(k => { k.hidden = false; }); let z = 2; const full = () => { const l = kids.filter(k => !k.hidden); return l.length > 0 && Math.max(...l.map(k => k.offsetTop + k.offsetHeight)) - Math.min(...l.map(k => k.offsetTop)) > w.clientHeight * .94; }; // offsets: the stamp's animation and the tilt don't count
    w.style.fontSize = z + 'em'; while (full() && z > .85) { z -= .08; w.style.fontSize = z.toFixed(2) + 'em'; } for (const k of kids) { if (!full()) break; k.hidden = true; }
  }
  const fitAll = () => document.querySelectorAll('#gmb .nmwall').forEach(fit);

  K.play({
    kind: 'nmj', name: 'No More Jockeys',
    pitch: 'Name somebody famous, then ban something about them. Break a ban, and you\'re out.',
    look: { gnd: '#a6d9f0', ink: '#13233c', dim: '#2f5068', bg2: '#fff', bg3: '#d8eff9', line: '#5fa9cc', frame: '#fff', accent: '#c81e36', on: '#fff', green: '#1f7a3a', red: '#c81e36', font: ['Alfa Slab One', 'alfa-slab-one'], cw: .68,
      scene: K.scene((W, H) => { // race day: the course, a white rail, a stand on the far side
        const h = H * (H > W ? .8 : .87), rail = h + (H - h) * .3, P = Math.round(W / 6), stand = (x, w) => `<path fill="#8ec6e2" d="M${x} ${h}v-120l${w * .12}-60h${w * .8}l${w * .08} 60v120z"/><path fill="#7ab7d6" d="M${x} ${h - 74}h${w}v16h${-w}zM${x} ${h - 34}h${w}v14h${-w}z"/>`;
        return `<path fill="#a6d9f0" d="M0 0H${W}V${H}H0z"/><g fill="#c5e8f7"><ellipse cx=${W * .16} cy=${H * .42} rx=${W * .19} ry=46 /><ellipse cx=${W * .86} cy=${H * .3} rx=${W * .2} ry=54 /></g>${stand(W * .04, W * .3)}${stand(W * .7, W * .24)}<path fill="#3f933f" d="M0 ${h}H${W}V${H}H0z"/><path fill="#368337" d="M0 ${h + (H - h) * .62}H${W}V${H}H0z"/><g fill="#fff"><path d="M0 ${rail}H${W}v15H0z"/>${Array.from({ length: 7 }, (_, i) => `<path d="M${i * P - 6} ${rail}h12v${(H - rail) * .7}h-12z"/>`).join('')}</g>`; }) },
    tour: () => { const D = K.demo; return [
      [D.talk(['“Judi Dench. No more people called Judi.”', 1]), 'Name somebody, ban something', 'On your turn, name a well-known person. Then ban something they are.'],
      [D.cards({ t: 'Judi', s: 'No more people called' }, { t: 'actors', s: 'No more' }, { t: 'with a beard', s: 'No more people' }), 'Nobody may break a ban', 'From then on you can\'t name anybody that any of the bans fits. And nobody can be named twice.'],
      [D.cards({ t: '?' }, { t: '?' }, { t: '?' }), 'You have to remember them', 'The bans aren\'t listed for you. That\'s the game!'],
      [D.keys(['Accept', '#1f7a3a'], 'Name another', ['Challenge', '#c81e36']), 'When somebody else has a turn', 'Accept it, ask for another person who fits their ban, or challenge if they broke an earlier one.'],
      [D.cards({ t: 'Out!', c: '#c81e36' }, { t: '3', s: 'challenge tokens each' }), 'Challenge and vote', 'A challenge costs a token, and everyone still in votes. If the vote says out, they\'re out and you get your token back. The last one standing wins.']]; },
    rules: ['On your turn, name a well-known person and ban something they are: “Judi Dench. No more people called Judi.” From then on nobody may name anyone it fits.',
      'The others <b>Accept</b> it, ask you to <b>Name another</b> person who fits (if you can\'t, change the ban), or <b>Challenge</b> it.',
      'Challenge when the person breaks an earlier ban. It costs one of your 3 tokens and everyone still in votes. Once only two are left, the knocked out vote too. If the vote says out, the player is out and you get the token back. If it\'s level, the challenged player\'s own vote decides, so be honest.',
      'Nobody can be named twice. The bans aren\'t listed: remembering them is the game. Once you\'re out, you can see them all.', 'Last one standing wins. Leave, and you\'re out of this game.'],
    css: `.nmf{flex-direction:column}.nmf.nmone{flex-direction:row}.nmf label{display:flex;align-items:center;gap:10px;font-weight:800;color:var(--red);white-space:nowrap}.nmcount{font-weight:800}.nmnx{color:var(--amber)}
.nmco{display:inline-flex;gap:3px;vertical-align:middle}.nmco i,.nmc1{width:.8em;height:.8em;border-radius:50%;background:var(--amber);display:inline-block}.nmco i.no{background:none;box-shadow:inset 0 0 0 .1em var(--line)}
.nmmove{text-align:center}.nmname{font:clamp(24px,7cqw,38px)/1.1 var(--disp);overflow-wrap:anywhere}.nmname i{font-style:normal;font-weight:600;opacity:.6;font-size:.6em}.nmname span{display:inline-block}.nmcat{font-size:clamp(17px,4.6cqw,24px);font-weight:700;margin-top:6px;overflow-wrap:anywhere}.nmcat small{color:var(--red);font-weight:800;font-size:1em}
.nmbtn{display:grid;grid-template-columns:1fr 1fr;gap:8px}.nmbtn .btn{padding-left:8px;padding-right:8px}.nmdone{background:transparent;box-shadow:inset 0 0 0 2px var(--green);color:var(--green);cursor:default}.nmch summary{list-style:none;display:flex;width:100%;box-shadow:inset 0 0 0 2px var(--red)}.nmch summary::-webkit-details-marker{display:none}.nmch summary.btn:not(.big){box-shadow:none}.nmch[open]>*+*{margin-top:8px}.nmch[open] summary{opacity:.6}
.nmo,.nms{color:#fff;opacity:.8}.nmo{background:#c81e36}.nms{background:#1f7a3a}.nmo.on,.nms.on{opacity:1;box-shadow:0 0 0 3px var(--ink)}.nmbtn:has(.on) .btn:not(.on){opacity:.4}.nmok{background:var(--green)!important;color:#fff}
.nmppl{display:flex;flex-wrap:wrap;gap:5px;justify-content:center;font-size:13px}.nmppl>span{padding:4px 10px;border-radius:4px;background:var(--bg2);font-weight:700;display:inline-flex;gap:7px;align-items:center}.nmppl .on{box-shadow:inset 0 0 0 2px var(--amber)}.nmppl .me{text-decoration:underline}.nmppl .out{opacity:.5}.nmppl .out b{color:var(--red);font-size:.85em}
.nmnote{text-align:center;font-weight:700;color:var(--dim)}.nmnote.ban{color:var(--green)}.nmnote.time,.nmnote.timeout,.nmnote.out{color:var(--red)}
.nmclaim{text-align:center;font-size:1.1em}.nmclaim em{font-style:normal;font-weight:800;color:var(--red)}
.nmbs{display:flex;flex-wrap:wrap;gap:8px 6px;justify-content:center;font-size:12px}.nmb{width:4.4em;text-align:center;font-weight:700;perspective:30em}.nmb span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:.3em}.nmb>i{display:block;position:relative;aspect-ratio:146/108;transform-style:preserve-3d}
.nmb u,.nmb i>b{position:absolute;inset:0;border-radius:.6em;backface-visibility:hidden;-webkit-backface-visibility:hidden}.nmb u{border:.15em dashed var(--line)}.nmb.in u{border:0;background:#13233c;box-shadow:inset 0 0 0 .25em #fff,inset 0 0 0 .4em #13233c;animation:nmdrop .35s cubic-bezier(.3,1.5,.6,1)}.nmb i>b{transform:rotateY(180deg)}.nmb img{width:100%;height:100%;display:block}
.nmb.up>i{transform:rotateY(180deg);animation:nmturn .8s both cubic-bezier(.4,1.3,.6,1)}@keyframes nmturn{from{transform:none}}@keyframes nmdrop{from{transform:translateY(-1em) scale(1.3);opacity:0}}
.nmres{text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}.nmtally{display:flex;gap:.8em;font-size:1.3em;align-items:center;flex-wrap:wrap;justify-content:center;animation:nmin .4s both}.nmtally .o{color:var(--red)}.nmtally .s{color:var(--green)}.nmtally small{flex-basis:100%;font-size:.65em;color:var(--dim)}.nmthen{animation:nmin .5s both;font-weight:700}@keyframes nmin{from{opacity:0;transform:translateY(.6em)}}
.nmbx{position:relative}.nmstamp{color:#fff;font:44px/1 var(--disp);padding:.14em .4em .18em;transform:rotate(-6deg);animation:nmslam .45s both cubic-bezier(.5,0,.8,.5)}.nmstamp.out{background:var(--red)}.nmstamp.safe{background:var(--green)}@keyframes nmslam{0%{opacity:0;transform:rotate(-14deg) scale(4)}75%{opacity:1;transform:rotate(-6deg) scale(.92)}}
.nmlist{margin:8px 0 0;padding:0;list-style:none;display:flex;flex-direction:column;gap:5px}.nmlist li{background:var(--bg2);border-radius:4px;padding:7px 11px;overflow-wrap:anywhere}.nmlist li.x b{color:var(--red)}.nmlist li.hit{box-shadow:inset 0 0 0 2px var(--red)}.nmlist span{display:block;color:var(--dim);font-size:13px}
#gmb .nmtop{flex:none;width:100%;display:flex;flex-direction:column;gap:.5em;align-items:center}#gmb .nmtop p{margin:0;font-size:1.8em}#gmb .nmname{font-size:4em}#gmb .nmcat{font-size:2.3em;margin-top:.15em}#gmb .nmmove{animation:nmin .4s both}#gmb .nmnote{font-size:1.25em}.nmclk{font-size:.7em;margin-left:.3em}
#gmb .nmwall{flex:1;min-height:0;width:100%;overflow:hidden;display:flex;flex-wrap:wrap;gap:.6em;justify-content:center;align-content:center;padding:.5em}.nmcard{background:#fff;color:#13233c;padding:.45em .8em .5em;max-width:17em;display:flex;flex-direction:column;justify-content:center;transform:rotate(var(--t));border-top:.22em solid var(--red);line-height:1.12;text-align:center;overflow-wrap:anywhere}
.nmcard small{color:var(--red);font-weight:800;font-size:.68em}.nmcard b{font:1.05em/1.1 var(--disp)}.nmcard span{font-size:.6em;color:var(--dim);font-weight:700;margin-top:.25em}.nmcard.new{background:#c81e36;color:#fff;z-index:1;animation:nmslamc .6s .25s both cubic-bezier(.5,0,.8,.5)}.nmcard.new :is(small,span){color:#ffd9d2}.nmcard.hit{box-shadow:0 0 0 .22em var(--red)}.nmcard.blank b{letter-spacing:-.05em}.nmcard.x{background:#13233c;color:#fff}.nmcard.x :is(small,span){color:#ffb4ac}
@keyframes nmslamc{0%{opacity:0;transform:rotate(-12deg) scale(5)}70%{opacity:1;transform:rotate(var(--t)) scale(.88)}85%{transform:rotate(var(--t)) scale(1.06)}}
#gmb .nmnum{flex:none;display:flex;align-items:center;gap:.6em}.nmnum b{font:5.5em/1 var(--disp);color:var(--red);animation:nmslam .45s both}.nmnum span{font:2.2em var(--disp)}#gmb .nmppl{font-size:1.4em;flex:none}
#gmb .nmdrama{flex:1;min-height:0;width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.65em}#gmb .nmbang{font:3em/1.1 var(--disp);background:#c81e36;color:#fff;padding:.1em .6em .16em;transform:rotate(-2deg);animation:nmslam .4s both}#gmb .nmwho b{display:block;font:3.6em/1.1 var(--disp)}#gmb .nmwho i{font-style:normal;opacity:.6;font-size:.6em}#gmb .nmwho span{font-size:1.2em}#gmb .nmwho b span{font-size:1em}#gmb .nmclaim{font-size:1.9em}
#gmb .nmbs{font-size:1.5em;gap:.7em}#gmb .nmb{width:5.4em}#gmb .many .nmb{width:4.5em}#gmb.tall .many{font-size:1.25em}#gmb.tall .nmwho b{font-size:2.7em}#gmb.tall .nmclaim{font-size:1.6em}#gmb .nmstamp{font-size:4.6em}#gmb .nmres{min-height:6.4em;flex-flow:row wrap;justify-content:center;gap:.6em 2em}#gmb .nmthen{max-width:none}#gmb .nmres::after{content:'';flex-basis:100%;order:1}#gmb .nmthen{order:2}#gmb .nmres>:not(.nmstamp){background:#fff;padding:.25em .7em}#gmb .nmtally{font-size:2em}#gmb .nmthen{font-size:1.5em;margin:0}`,
    main, board, after(el, c) { if (!c.room) fitAll(); },
    hostTools: c => ({ turn: c.btn('Skip this turn', 'skip', null, 'sm ghost', 'data-sure="Skip?"'), another: c.btn('Skip this turn', 'skip', null, 'sm ghost', 'data-sure="Skip?"'), respond: c.btn('Accept for everyone', 'go', null, 'sm ghost', 'data-sure="Move on?"'), vote: c.btn('Count the votes now', 'go', null, 'sm ghost', 'data-sure="Count now?"') })[c.d.phase] || '',
    status: c => ({ turn: `${c.name(c.d.turn)} is thinking`, respond: 'Accept or challenge?', another: `${c.name(c.d.turn)}: name another`, vote: 'Challenge! Voting', verdict: 'The votes are in…' })[c.d.phase],
    turn: c => ({ turn: 'Your turn: name somebody', respond: 'Accept it, or challenge?', another: 'Name another', vote: 'Vote: out or safe?' })[c.d.phase],
    tile(c, id) {
      const d = c.d, i = d.order.indexOf(id), v = d.verdict; if (i < 0) return { tags: ['Watching'] };
      return { tags: isIn(c, id) ? (d.phase === 'vote' || v) && id === d.move.by ? ['Challenged'] : [] : ['Out'], num: isIn(c, id) ? i + 1 : '', card: d.phase === 'vote' && d.vote.voted.includes(id) ? { back: true, label: 'Voted', color: '#16243a', ink: '#fff' } : v && v.votes[id] ? { src: ballot(v.votes[id]), alt: v.votes[id] === 'out' ? 'Out' : 'Safe' } : null };
    },
    order: (c, id) => { const i = (c.d.order || []).indexOf(id); return i < 0 ? 99 : i; },
    over: c => list(c, c.d.list || [], 'Everything that was said'),
    overBoard(c) { const l = c.d.list || []; setTimeout(fitAll); return l.length ? `<div class=nmwall data-k=wall>${l.map((m, i) => card(c, m, i, m.broke ? 'x' : '')).join('')}</div>` : ''; },
  });
})();
