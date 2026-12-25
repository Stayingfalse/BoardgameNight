// Helpers shared by the room page and the overlay for game page modules (assets/game-<kind>.js, window.GAME_UI[kind]).
// Load before the modules. Nothing here knows about a particular game. The second half (GAME_KIT.play) is for games played in the room.
(function () {
  const K = window.GAME_KIT = {};
  let css = false;
  const CSS = `.gcard{position:absolute;z-index:4;right:6px;top:6px;height:min(44cqh,40cqw);aspect-ratio:730/539;perspective:700px;pointer-events:none}
.cam:has(>.gcard:not([hidden])) :is(.playing,.pl){display:none!important}
.gcard[hidden]{display:none}.gcard.pop{animation:gcpop .45s cubic-bezier(.3,1.5,.6,1)}@keyframes gcpop{from{transform:scale(.3);opacity:0}}
.gcard>i{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .7s cubic-bezier(.4,1.3,.6,1);transform:rotateY(180deg)}.gcard.up>i{transform:none}
.gcard img,.gcard b{position:absolute;inset:0;width:100%;height:100%;backface-visibility:hidden;-webkit-backface-visibility:hidden;filter:drop-shadow(0 3px 8px rgba(0,0,0,.6))}
.gcard img{object-fit:contain}
.gcard b{transform:rotateY(180deg);border-radius:9%/12%;background:var(--gcb,#3b2f27);box-shadow:inset 0 0 0 max(2px,.6cqh) rgba(0,0,0,.25),inset 0 0 0 max(3px,1.4cqh) var(--gcl,#e9dcc2);
 display:flex;align-items:center;justify-content:center;color:var(--gcl,#e9dcc2);font:800 max(9px,6cqh)/1 system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase}`;
  // a card in the corner of a camera tile. card = null (none), {back:true, label, color, ink} (face down), or {src, alt} (face up).
  // Going from face down to face up turns the card over; a new card pops in.
  K.card = function (tile, card) {
    if (!css) { css = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }
    let el = tile.querySelector(':scope>.gcard');
    if (!card) { if (el) { el.hidden = true; el._k = ''; } return; }
    if (!el) { el = document.createElement('div'); el.className = 'gcard'; el.innerHTML = '<i><img alt=""><b></b></i>'; el.hidden = true; tile.append(el); }
    const k = card.back ? 'back:' + (card.label || '') : 'up:' + card.src;
    if (el._k === k) return;
    const fresh = el.hidden || !el._k, img = el.querySelector('img'), b = el.querySelector('b');
    if (card.back) { b.textContent = card.label || ''; el.style.setProperty('--gcb', card.color || ''); el.style.setProperty('--gcl', card.ink || ''); el.classList.remove('up'); }
    else { img.src = card.src; img.alt = card.alt || ''; el.classList.add('up'); }
    el.title = card.alt || card.label || '';
    if (fresh) { el.hidden = false; const i = el.firstChild; i.style.transition = 'none'; void i.offsetWidth; i.style.transition = ''; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
    el._k = k;
  };
  // whether a game asks for more of the room page (module.wide: true, or a function of (S, table))
  K.wide = (g, S) => !!(g && g.wide && (typeof g.wide !== 'function' || g.wide(S, S.table)));

  // ================ games played in the room (play/<kind>.js on the server, assets/game-<kind>.js here): docs/GAMES.md is the guide
  const G = window.GAME_UI = window.GAME_UI || {};
  const esc = K.esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  // ---- the server's clock, and countdowns: K.clock(ts) in any html keeps itself up to date
  let off = 0; K.now = () => Date.now() + off; K.sync = S => { if (S && S.now) off = S.now - Date.now(); };
  const left = at => { const s = Math.max(0, Math.ceil((at - K.now()) / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  K.clock = at => at ? `<span class="gkclock${at - K.now() < 10500 ? ' low' : ''}" data-clock="${+at}">${left(+at)}</span>` : '';
  setInterval(() => document.querySelectorAll('[data-clock]').forEach(el => { const at = +el.dataset.clock, t = left(at); if (el.textContent !== t) el.textContent = t; el.classList.toggle('low', at - K.now() < 10500); }), 250);
  // ---- K.patch(el, html): make el's content look like html, changing only what differs, so typed text, focus and running animations survive.
  // data-k="name" on siblings: matched by name, not by place. data-keep: made once, then left to the module's own code.
  K.patch = function (el, html) { if (el._html === html) return; el._html = html; const t = document.createElement('template'); t.innerHTML = html; kids(el, t.content); };
  const keyOf = n => n && n.dataset ? n.dataset.k || '' : '';
  function kids(a, b) {
    const keyed = new Map([...a.children].filter(keyOf).map(x => [keyOf(x), x])); let cur = a.firstChild;
    for (const n of [...b.childNodes]) {
      const k = keyOf(n), m = k ? keyed.get(k) : cur;
      if (m && m.nodeType === n.nodeType && m.nodeName === n.nodeName && keyOf(m) === k) { if (m === cur) cur = cur.nextSibling; else a.insertBefore(m, cur); one(m, n); } else a.insertBefore(n, cur);
    }
    while (cur) { const x = cur.nextSibling; cur.remove(); cur = x; }
  }
  function one(m, n) {
    if (m.nodeType !== 1) { if (m.nodeValue !== n.nodeValue) m.nodeValue = n.nodeValue; return; }
    if (n.hasAttribute('data-keep')) return;
    for (const { name } of [...m.attributes]) if (!n.hasAttribute(name) && !(name === 'open' && m.nodeName === 'DETAILS') && !(name === 'disabled' && m._busy)) m.removeAttribute(name);
    for (const { name, value } of [...n.attributes]) if (m.getAttribute(name) !== value) { m.setAttribute(name, value); if (name === 'value' && m !== document.activeElement) m.value = value; }
    if (m.nodeName === 'SELECT' && m !== document.activeElement) { kids(m, n); const o = n.querySelector('[selected]'); if (o) m.value = o.value; return; }
    if (m.nodeName !== 'TEXTAREA') kids(m, n);
  }
  // ---- buttons. A tap on [data-m="move"] sends that move with data-a (JSON); a <form data-m="move"> sends its fields. data-sure: asks for a second tap.
  K.btn = (label, move, args, cls = '', more = '') => `<button type=button class="btn ${cls}" data-m="${esc(move)}"${args ? ` data-a="${esc(JSON.stringify(args))}"` : ''} ${more}>${label}</button>`;
  const PCSS = `#gmb{--bg3:#232733;--dim:#9aa0ab;--line:#2e3340;--green:#46b37a;--red:#e5534b}#gmb .gkh{font-size:1.15em}#gmb .gkppl{font-size:1.2em}.gkp{display:flex;flex-direction:column;gap:14px}.gkp h3{font-size:20px}.gkp p{margin:0}.gkp form{display:flex;gap:8px}.gkp form .field{flex:1;min-width:0;font-size:16px}
.gkrow{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gkc{text-align:center;justify-content:center}.gkbig{font-size:clamp(20px,5cqw,32px);font-weight:800;line-height:1.15}
.gkppl{display:flex;flex-wrap:wrap;gap:6px}.gkppl>span{display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--bg3);font-weight:700}.gkppl>span.out{opacity:.5}.gkppl>span.me{box-shadow:inset 0 0 0 2px var(--amber)}
.gkppl button{border:0;background:none;color:var(--dim);cursor:pointer;padding:0 2px;font-size:16px;line-height:1}
.gkteams{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.gkteam{border:2px solid var(--tc);border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px}.gkteam>b{color:var(--tc)}
.gkopt{display:flex;flex-direction:column;gap:6px}.gkopt small,.gkh{color:var(--dim);font-size:13px}.gkseg{display:flex;flex-wrap:wrap;gap:6px}.gkseg button{border:1px solid var(--line);background:var(--bg3);border-radius:9px;padding:8px 13px;font-weight:700;cursor:pointer}.gkseg button.on{background:var(--amber);border-color:var(--amber);color:#1b1404}.gkseg button:disabled:not(.on){opacity:.55}.gkseg button:disabled{cursor:default}
.gkscore{display:flex;flex-direction:column;gap:4px}.gkscore>div{display:flex;gap:10px;align-items:center;padding:6px 10px;border-radius:9px;background:var(--bg3)}.gkscore>div.me{box-shadow:inset 3px 0 0 var(--amber)}.gkscore>div.out{opacity:.5}.gkscore b{flex:none;max-width:60%;margin-right:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}.gkscore .gkh{text-align:right}.gkscore i{font-style:normal;font-weight:800;font-variant-numeric:tabular-nums}.gkscore .d{color:var(--green)}
.gkhost{display:flex;gap:8px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);padding-top:12px}.gkrules summary{cursor:pointer;color:var(--dim);font-weight:700}.gkrules ul{margin:8px 0 0;padding-left:20px;display:flex;flex-direction:column;gap:5px}
.gkclock{font-variant-numeric:tabular-nums;font-weight:800}.gkclock.low{color:var(--red)}.gkwin{font-size:clamp(24px,6cqw,40px);font-weight:800;text-align:center;color:var(--amber)}.btn[data-armed]{background:var(--red);color:#fff}
.gkb{flex:1;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1em;text-align:center;line-height:1.2}.gkb>h1{font-size:3.2em}.gkb .gkppl{justify-content:center;font-size:1.3em}.gkb .gkscore{font-size:1.5em;min-width:min(26em,90%)}.gkb .gkwin{font-size:3.4em}.gkb .gkh{font-size:1.2em}
.cam.apart video,.cam.apart .face{filter:blur(22px) brightness(.45)}`;
  function style(id, text) { if (!text || document.getElementById(id)) return; const s = document.createElement('style'); s.id = id; s.textContent = text; document.head.append(s); }

  // ---- K.play(def): registers a game (see docs/GAMES.md for def). It gets a setup screen, teams, settings, host buttons, scores, the
  // result and the overlay's title and winner screens from here, and draws only its own middle part.
  K.play = function (def) {
    const TE = def.teams || {}, T = { el: null, ctx: null };
    const inPlay = d => !!d && d.phase !== 'setup' && d.phase !== 'over';
    // what every drawing function gets. c.d: the game's public data (module.data + phase, opts, endsAt, out, teams…); c.my: this person's private part
    // (on the overlay: what module.stream gives, only with the stream key); c.id: this person ('' on the overlay)
    function ctx(S, x = {}) {
      const t = S.table, d = t.play || {}, seat = id => S.seats.find(s => s.bgaId === id), out = d.out || [];
      return { S, t, d, my: S.my || null, id: x.me ? x.me.id : '', host: !!x.host, room: !!x.me, portrait: document.documentElement.classList.contains('portrait'), esc, btn: K.btn, clock: K.clock, seats: S.seats,
        name: id => { const p = S.people.find(q => q.id === id), s = seat(id); return p ? p.name : s ? s.bgaName : '?'; }, n(id) { return esc(this.name(id)); }, names(ids) { const l = ids.map(i => this.n(i)); return l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l.at(-1); },
        playing: id => !!seat(id) && !out.includes(id), get inGame() { return !!this.id && this.playing(this.id); }, ids: S.seats.map(s => s.bgaId).filter(i => !out.includes(i)), active: S.active, get myTurn() { return S.active.includes(this.id); },
        team: id => { const s = seat(id); return s && s.team || null; }, teamName: k => (TE[k] || {}).name || k, teamColor: k => (TE[k] || {}).color || '#d8c7a3', send };
    }
    async function send(move, args, btn) {
      if (!T.ctx) return null; if (btn) { btn._busy = true; btn.disabled = true; }
      const r = await T.ctx.act('play', { ...args, move, match: T.ctx.S.table.match }); if (btn) { btn._busy = false; btn.disabled = false; } return r;
    }
    const person = (c, id, x = '') => `<span class="${id === c.id ? 'me' : ''}${c.playing(id) ? '' : ' out'}" data-k="p${esc(id)}">${c.n(id)}${x}</span>`;
    const people = (c, ids, kick) => `<div class=gkppl>${ids.map(id => person(c, id, kick && c.host && id !== c.id ? `<button type=button data-m=drop data-a="${esc(JSON.stringify({ id }))}" aria-label="Take ${c.n(id)} out">×</button>` : '')).join('')}</div>`;
    // points, best first: totals {id: n} (people or teams); gained {id: n} shows a +n
    K.scores = (c, totals, gained) => `<div class=gkscore>${Object.entries(totals || {}).sort((a, b) => b[1] - a[1]).map(([id, n]) => { const tm = c.d.teams && c.d.teams.includes(id);
      return `<div class="${id === c.id ? 'me' : ''}${tm || c.playing(id) ? '' : ' out'}" data-k="s${esc(id)}"${tm ? ` style="box-shadow:inset 4px 0 0 ${c.teamColor(id)}"` : ''}><b>${tm ? esc(c.teamName(id)) : c.n(id)}</b>${gained && gained[id] ? `<i class=d>+${gained[id]}</i>` : ''}<i>${n}</i></div>`; }).join('')}</div>`;
    function setup(c) {
      const d = c.d, T2 = d.teams, mine = c.team(c.id);
      const opts = (d.options || []).map(o => `<div class=gkopt data-k="o-${o.key}"><b>${esc(o.label)}</b>${o.help ? `<small>${esc(o.help)}</small>` : ''}<div class=gkseg>${o.values.map(([v, l]) => `<button type=button data-m=opts data-a="${esc(JSON.stringify({ [o.key]: v }))}" class="${d.opts[o.key] === v ? 'on' : ''}"${c.host ? '' : ' disabled'}>${esc(l)}</button>`).join('')}</div></div>`).join('');
      const ppl = T2 ? `<div class=gkteams>${T2.map(k => `<div class=gkteam style="--tc:${c.teamColor(k)}" data-k="t-${k}"><b>${esc(c.teamName(k))}</b>${people(c, c.ids.filter(i => c.team(i) === k), true)}${c.inGame && mine !== k ? K.btn('Join this team', 'team', { team: k }, 'sm') : ''}</div>`).join('')}</div>${c.host ? `<div>${K.btn('🔀 Shuffle teams', 'shuffle', null, 'sm ghost')}</div>` : ''}`
        : people(c, c.ids, true);
      return `<div class=gkrow><h3>Who's playing? <span class=gkh>${c.ids.length} in · ${d.min}${d.max > d.min ? '–' + d.max : ''} players</span></h3></div>${ppl}
        ${c.inGame ? '' : K.btn('Join this game', 'join', null, 'pri big')}${opts}
        ${def.warn && c.host ? `<p class=gkh>⚠️ ${def.warn}</p>` : ''}
        ${c.host ? K.btn('Start the game', 'start', null, 'pri big', d.short ? 'disabled' : '') : ''}<p class=gkh>${d.short ? esc(d.short) + '.' : c.host ? '' : 'Waiting for a host to start the game.'}</p>`;
    }
    function verdict(c) {
      const r = c.d.result; if (!r) return '<div class=gkwin>Game over</div><p class="gkh gkc">Ended before anything was scored.</p>';
      const w = r.filter(x => x.rank === 1);
      return `<div class=gkwin>${w.length ? '🏆 ' : ''}${c.d.winner ? esc(def.winText ? def.winText(c.d.winner) : c.teamName(c.d.winner) + ' win') : w.length ? c.names(w.map(x => x.id)) + (w.length > 1 ? ' win' : ' wins') : 'Nobody wins'}</div>`;
    }
    function over(c) {
      const r = c.d.result, pts = r && !c.d.teams && r.some(x => x.score !== '');
      return verdict(c) + (def.over ? def.over(c) : '') + (pts ? K.scores(c, Object.fromEntries(r.map(x => [x.id, x.score]))) : '') + (c.host ? K.btn('Play again', 'again', null, 'pri big') : '<p class=gkh>A host can start another game.</p>');
    }
    const rules = `<details class=gkrules><summary>How to play</summary><ul>${(def.rules || []).map(x => `<li>${x}</li>`).join('')}</ul></details>`;
    function draw() {
      const x = T.ctx; if (!T.el || !x) return; const c = T.c = ctx(x.S, x), d = c.d;
      let h = d.phase === 'setup' ? setup(c) : d.phase === 'over' ? over(c) : inPlay(d) ? def.main(c) : '<p class=muted>Loading…</p>';
      if (inPlay(d)) {
        if (!c.inGame) h += `<div class=gkrow>${K.btn('Join this game', 'join', null, 'pri')}<span class=gkh>You're watching.</span></div>`;
        h += c.host ? `<div class=gkhost><span class=gkh>Host</span>${def.hostTools ? def.hostTools(c) : ''}${K.btn('End game', 'end', null, 'sm ghost', 'data-sure="End for everyone?"')}${c.inGame ? K.btn('Sit out', 'out', null, 'sm ghost', 'data-sure="Sit out?"') : ''}</div>`
          : c.inGame ? `<div class=gkhost>${K.btn('Sit out', 'out', null, 'sm ghost', 'data-sure="Sit out?"')}</div>` : '';
      } else if (d.phase === 'setup' && c.inGame) h += `<div class=gkhost>${K.btn('Not playing this one', 'out', null, 'sm ghost')}</div>`;
      K.patch(T.body, h);
      if (T.phase !== d.phase) { // a new step starts at its top: a phone scrolled down for the last button would miss it
        const box = T.phase && T.body.closest('.pane'), up = box ? T.body.getBoundingClientRect().top - box.getBoundingClientRect().top - 12 : 0;
        if (up < 0 && !/^(INPUT|TEXTAREA)$/.test((document.activeElement || {}).nodeName)) box.scrollTop += up;
        T.phase = d.phase;
      }
      if (inPlay(d) && def.after) def.after(T.body, c);
    }
    function panel(x) {
      style('gk-play', PCSS); style('css-' + def.kind, def.css); T.ctx = x;
      if (!T.el) {
        T.el = document.createElement('div'); T.el.className = `card gkp gk-${def.kind}`; T.el.innerHTML = `<div class=gkp></div>${rules}`; T.body = T.el.firstChild;
        T.el.onclick = e => {
          const b = e.target.closest('[data-m]'); if (!b || b.disabled || b.nodeName === 'FORM' || !T.el.contains(b)) return;
          if (b.dataset.sure && !b._armed) { const old = b.textContent; b._armed = true; b.dataset.armed = 1; b.textContent = b.dataset.sure; setTimeout(() => { b._armed = false; delete b.dataset.armed; b.textContent = old; }, 3000); return; }
          let a = {}; try { a = JSON.parse(b.dataset.a || '{}'); } catch {} send(b.dataset.m, a, b);
        };
        T.el.onsubmit = async e => { const f = e.target.closest('form[data-m]'); if (!f) return; e.preventDefault(); let a = {}; try { a = JSON.parse(f.dataset.a || '{}'); } catch {}
          for (const [k, v] of new FormData(f)) a[k] = v; if (await send(f.dataset.m, a, f.querySelector('button:not([type=button])')) && f.isConnected) f.reset(); };
      }
      draw(); return T.el;
    }
    // ---- the overlay's board: u (font size, so em) follows the hole; the module draws while a game is on
    function board(el, S, t, hole) {
      style('gk-play', PCSS); style('css-' + def.kind, def.css); const c = T.c = ctx(S), d = c.d;
      el.style.fontSize = Math.max(9, Math.min(hole.w / (c.portrait ? 44 : 62), hole.h / 34)) + 'px';
      const h = d.phase === 'setup' ? `<div class=gkb data-k=setup><h1>${esc(def.name)}</h1>${d.teams ? `<div class=gkteams style="min-width:70%">${d.teams.map(k => `<div class=gkteam style="--tc:${c.teamColor(k)}"><b>${esc(c.teamName(k))}</b>${people(c, c.ids.filter(i => c.team(i) === k))}</div>`).join('')}</div>` : people(c, c.ids)}<div class=gkh>Getting ready…</div></div>`
        : d.phase === 'over' ? `<div class=gkb data-k=over>${verdict(c)}${def.overBoard ? def.overBoard(c) : def.over ? def.over(c) : ''}${d.result && !d.teams && d.result.some(x => x.score !== '') ? K.scores(c, Object.fromEntries(d.result.map(x => [x.id, x.score]))) : ''}</div>`
          : inPlay(d) ? `<div class=gkb data-k=play>${def.board(c)}</div>` : '';
      K.patch(el, h); if (inPlay(d) && def.after) def.after(el, c);
    }
    G[def.kind] = {
      native: true, name: def.name, site: 'here', picking: 'Getting ready', inApp: true, go: 'Show me', wide: true, warn: def.warn, noSeats: '', label: def.name,
      teams: Object.entries(TE).map(([k, v]) => [k, v.name]), winText: w => def.winText ? def.winText(w) : (TE[w] || {}).name || w, winColor: w => (TE[w] || {}).color || 'var(--amber)', teamColor: k => (TE[k] || {}).color || '#d8c7a3',
      chip(S, t, m, act) { const c = ctx(S, { me: m }), d = c.d; if (!inPlay(d)) return null; const mine = c.myTurn; return [(mine ? def.turn && def.turn(c) || 'YOUR TURN' : def.status && def.status(c) || def.name), mine ? 'me' : '']; },
      banner: t => { const c = T.c; return c && c.t.t === t.t && inPlay(c.d) && def.turn && def.turn(c) || 'Your turn'; }, line: () => '',
      tile(S, t, seat) { const c = ctx(S), id = seat && seat.bgaId; if (!id) return { tags: [] }; if (!inPlay(c.d)) return { tags: [], team: c.team(id) }; if (!c.playing(id)) return { tags: ['Sitting out'] }; return { tags: [], team: c.team(id), ...(def.tile ? def.tile(c, id) : {}) }; },
      order: def.order ? (S, t) => p => def.order(ctx(S), p.id) : null,
      hears: def.hears ? (S, me, other) => !S.table || !inPlay(S.table.play) || def.hears(ctx(S, { me: { id: me } }), other) !== false : null,
      onAir: def.onAir ? (S, id) => !inPlay(S.table.play) || def.onAir(ctx(S), id) !== false : null,
      panel, board, redraw: S => { if (T.ctx) { T.ctx.S = S; draw(); } }, live(S, o, boardEl) { const el = boardEl || T.el; if (el && def.live && inPlay(S.table && S.table.play)) def.live(el, o, T.c); },
      stop() { if (def.stop) def.stop(); if (T.el) T.el.remove(); T.el = T.ctx = null; },
    };
  };
})();
