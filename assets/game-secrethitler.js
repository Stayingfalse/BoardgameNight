// Secret Hitler (our copy of the fan-made Secret Hitler Online): how the room page and the overlay show a game.
// window.GAME_UI[kind] is a page module for a game module on the server (games.js). Everything here comes from table.sh,
// which only ever holds what every player can see (no roles until the game is over, votes once the vote is over).
(function () {
  const G = window.GAME_UI = window.GAME_UI || {};
  const esc = s => String(s ?? '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const TEAM = { liberal: { name: 'Liberals', one: 'Liberal', c: '#3f7fe0' }, fascist: { name: 'Fascists', one: 'Fascist', c: '#e0463c' } };
  const REASON = { policy: 'policies', execution: 'Hitler was executed', election: 'Hitler was elected Chancellor' };
  // the name to show for a Secret Hitler player: the person who claimed that seat, else the name they typed there
  const who = (S, n) => { if (!n) return ''; const x = S.seats.find(y => y.bgaId === n), p = x && x.personId && S.people.find(q => q.id === x.personId); return p ? p.name : n; };
  // fascist track powers by player count (5-6, 7-8, 9-10); the last slot wins the game
  const POWERS = { 5: ['', '', 'peek', 'kill', 'kill', 'win'], 7: ['', 'look', 'pick', 'kill', 'kill', 'win'], 9: ['look', 'look', 'pick', 'kill', 'kill', 'win'] };
  const POWER_TXT = { peek: 'Peek at 3 cards', look: 'Investigate a player', pick: 'Pick next President', kill: 'Execution', win: 'Fascists win' };
  const powersFor = n => POWERS[n >= 9 ? 9 : n >= 7 ? 7 : 5];

  // what's happening, in one sentence (names as the room knows them)
  function doing(S, sh) {
    const P = '<b>' + esc(who(S, sh.president)) + '</b>', C = '<b>' + esc(who(S, sh.chancellor)) + '</b>';
    switch (sh.state) {
      case 'LOBBY': return 'Getting ready in the lobby' + (sh.count ? ' · ' + sh.count + ' joined' : '');
      case 'CHANCELLOR_NOMINATION': return 'President ' + P + ' is choosing a Chancellor';
      case 'CHANCELLOR_VOTING': return 'Vote: President ' + P + ' with Chancellor ' + C + (sh.voted ? ' · ' + sh.voted.length + ' of ' + (sh.count - (sh.dead || []).length) + ' voted' : '');
      case 'LEGISLATIVE_PRESIDENT': return 'President ' + P + ' is discarding a policy';
      case 'LEGISLATIVE_CHANCELLOR': return 'Chancellor ' + C + ' is enacting a policy';
      case 'LEGISLATIVE_PRESIDENT_VETO': return 'Chancellor ' + C + ' asked for a veto · President ' + P + ' decides';
      case 'PRESIDENTIAL_POWER_PEEK': return 'President ' + P + ' is peeking at the next 3 policies';
      case 'PRESIDENTIAL_POWER_INVESTIGATE': return 'President ' + P + ' is investigating a player';
      case 'PRESIDENTIAL_POWER_EXECUTION': return 'President ' + P + ' is choosing who to execute';
      case 'PRESIDENTIAL_POWER_ELECTION': return 'President ' + P + ' is picking the next President';
      case 'POST_LEGISLATIVE': return sh.last === 'CHANCELLOR_VOTING' ? 'The vote failed · President ' + P + ' ends the term' : 'President ' + P + ' is ending the term';
      default: return sh.winner ? '<b>' + TEAM[sh.winner].name + ' win</b> · ' + (REASON[sh.reason] || '') : '';
    }
  }
  const YOUR = { CHANCELLOR_NOMINATION: 'nominate a Chancellor', CHANCELLOR_VOTING: 'vote Ja or Nein', LEGISLATIVE_PRESIDENT: 'discard a policy',
    LEGISLATIVE_CHANCELLOR: 'enact a policy', LEGISLATIVE_PRESIDENT_VETO: 'allow the veto?', PRESIDENTIAL_POWER_PEEK: 'peek at the policies',
    PRESIDENTIAL_POWER_INVESTIGATE: 'investigate a player', PRESIDENTIAL_POWER_EXECUTION: 'execute a player', PRESIDENTIAL_POWER_ELECTION: 'pick the next President',
    POST_LEGISLATIVE: 'end your term' };
  // votes are shown from the end of a vote until the next nomination
  const showVotes = sh => !!(sh.votes && sh.state !== 'CHANCELLOR_NOMINATION' && sh.state !== 'CHANCELLOR_VOTING' && sh.state !== 'LOBBY');

  // ---- playing in the room page
  const PL = { el: null, ws: null, conn: null, want: false, lobby: null, game: null, inv: null, role: false, busy: false, err: '', tt: 0, retry: null, ping: null, ctx: null, iconSent: '', dup: 0 };
  const leftKey = t => 'bgn.shleft.' + t.t;
  function send(command, extra) { const c = PL.conn; if (PL.ws && PL.ws.readyState === 1) { PL.ws.send(JSON.stringify({ name: c.name, lobby: c.lobby, command, ...extra })); if (command !== 'ping' && command !== 'select-icon') { PL.busy = true; draw(); } } }
  function leave(reset) {
    PL.want = false; clearTimeout(PL.retry); clearInterval(PL.ping); const w = PL.ws; PL.ws = null; try { w && w.close(); } catch {}
    if (reset) Object.assign(PL, { conn: null, lobby: null, game: null, inv: null, role: false, busy: false, err: '' });
  }
  async function join() {
    const r = await PL.ctx.act('shJoin'); if (!r) return;
    PL.conn = r; PL.want = true; PL.err = ''; try { localStorage.removeItem(leftKey(PL.ctx.S.table)); } catch {} connect();
  }
  function connect() {
    clearTimeout(PL.retry); if (!PL.conn || !PL.want) return;
    const c = PL.conn, s = PL.ws = new WebSocket(c.base.replace(/^http/, 'ws') + '/game?name=' + encodeURIComponent(c.name) + '&lobby=' + encodeURIComponent(c.lobby));
    s.onopen = () => { PL.dup = 0; clearInterval(PL.ping); PL.ping = setInterval(() => send('ping'), 15e3); };
    s.onmessage = e => {
      if (PL.ws !== s) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'lobby') { PL.lobby = m; PL.game = null; PL.inv = null; PL.busy = false; pickIcon(m); }
      else if (m.type === 'game') { if (!PL.game || PL.game.state !== m.state || PL.game.president !== m.president) PL.busy = false; if (m.state === 'CHANCELLOR_NOMINATION') PL.inv = null; PL.game = m; PL.lobby = null; }
      else if (m.type === 'investigation') PL.inv = m;
      else return;
      draw();
    };
    s.onclose = e => {
      if (PL.ws !== s) return; PL.ws = null; clearInterval(PL.ping); PL.busy = false; const why = e.reason || '';
      if (/does not exist|timed out/i.test(why)) { PL.err = 'This game\'s lobby has closed. A host can start a new game.'; PL.want = false; }
      else if (/currently in a game/i.test(why)) { PL.err = 'A game is under way without you. You can join the next one.'; PL.want = false; }
      else if (/full/i.test(why)) { PL.err = 'The game is full (10 players).'; PL.want = false; }
      else if (/already in the lobby/i.test(why) && ++PL.dup > 4) { PL.err = 'You\'re already in this game on another page or device.'; PL.want = false; }
      else PL.retry = setTimeout(connect, 1500); // the network, or a move the server refused: back in a moment
      draw();
    };
  }
  // the game server only starts when everyone has a picture; we don't show them, so each player takes a free one
  function pickIcon(m) {
    const me = PL.conn.name, icons = m.icon || {}; if (icons[me] && icons[me] !== 'p_default') return;
    const used = new Set(Object.values(icons)); let i = 1; while (used.has('p' + i) || PL.iconSent === 'p' + i) i++;
    PL.iconSent = 'p' + i; send('select-icon', { icon: 'p' + i });
  }
  const card = (pol, i, what) => `<button class="shc ${pol === 'LIBERAL' ? 'lib' : 'fas'}" data-sh="${what}" data-i="${i}" ${PL.busy ? 'disabled' : ''}><span>${pol === 'LIBERAL' ? '🕊' : '🦅'}</span>${pol === 'LIBERAL' ? 'Liberal' : 'Fascist'}</button>`;
  const pickList = (S, names, what, label) => `<div class=shpk>${names.map(n => `<button class="btn" data-sh="${what}" data-t="${esc(n)}" ${PL.busy ? 'disabled' : ''}>${esc(who(S, n))}</button>`).join('')}</div>${label ? `<div class="small muted">${label}</div>` : ''}`;
  function actions(S, m) {
    const me = PL.conn.name, P = m.players, mine = P[me] || {}, alive = m.playerOrder.filter(n => P[n].alive), pres = m.president === me, ch = m.chancellor === me;
    if (VICTORY_RX.test(m.state)) return '';
    if (!mine.alive) return '<p class=muted>☠ You were executed. You can watch, but don\'t give anything away.</p>';
    const wait = '<p class=muted>' + doingP(S, m) + '</p>';
    switch (m.state) {
      case 'CHANCELLOR_NOMINATION': return pres ? '<b>You\'re President. Nominate a Chancellor:</b>' + pickList(S, alive.filter(n => n !== me && n !== m.lastChancellor && !(n === m.lastPresident && alive.length > 5)), 'nom', 'The last elected President and Chancellor can\'t be nominated.') : wait;
      case 'CHANCELLOR_VOTING': {
        const v = m.userVotes || {};
        if (me in v) return `<p>You voted <b>${v[me] ? 'Ja!' : 'Nein'}</b>. Waiting for the others…</p>`;
        return `<b>Vote: President ${esc(who(S, m.president))} with Chancellor ${esc(who(S, m.chancellor))}?</b><div class=shpk><button class="btn green big" data-sh=ja ${PL.busy ? 'disabled' : ''}>Ja!</button><button class="btn red big" data-sh=nein ${PL.busy ? 'disabled' : ''}>Nein</button></div>`;
      }
      case 'LEGISLATIVE_PRESIDENT': return pres && m.presidentChoices ? '<b>Tap the policy to discard</b> (the other two go to the Chancellor):<div class=shcs>' + m.presidentChoices.map((p, i) => card(p, i, 'disc')).join('') + '</div>' : wait;
      case 'LEGISLATIVE_CHANCELLOR': return ch && m.chancellorChoices ? '<b>Tap the policy to enact:</b><div class=shcs>' + m.chancellorChoices.map((p, i) => card(p, i, 'enact')).join('') + '</div>'
        + (m.fascistPolicies >= 5 && !m.vetoOccurred ? `<button class="btn ghost" data-sh=veto ${PL.busy ? 'disabled' : ''}>Ask the President for a veto</button>` : '') : wait;
      case 'LEGISLATIVE_PRESIDENT_VETO': return pres ? `<b>The Chancellor wants to veto this agenda.</b><div class=shpk><button class="btn green" data-sh=vyes ${PL.busy ? 'disabled' : ''}>Agree (both discarded)</button><button class="btn red" data-sh=vno ${PL.busy ? 'disabled' : ''}>Refuse</button></div>` : wait;
      case 'PRESIDENTIAL_POWER_PEEK': return pres && m.peek ? '<b>The next three policies (top first):</b><div class=shcs>' + m.peek.map((p, i) => card(p, i, 'none')).join('') + `</div><button class="btn pri" data-sh=peek ${PL.busy ? 'disabled' : ''}>Done</button>` : wait;
      case 'PRESIDENTIAL_POWER_INVESTIGATE': return pres ? '<b>Investigate a player\'s party:</b>' + pickList(S, alive.filter(n => n !== me && !P[n].investigated), 'inv') : wait;
      case 'PRESIDENTIAL_POWER_EXECUTION': return pres ? '<b>Execute a player</b> (tap twice):' + pickList(S, alive.filter(n => n !== me), 'kill', 'If you execute Hitler, the Liberals win.') : wait;
      case 'PRESIDENTIAL_POWER_ELECTION': return pres ? '<b>Pick the next President:</b>' + pickList(S, alive.filter(n => n !== me), 'pick') : wait;
      case 'POST_LEGISLATIVE': return pres ? (PL.inv ? `<p>🔎 <b>${esc(who(S, PL.inv.target))}</b> is a member of the <b>${PL.inv.investigation === 'FASCIST' ? 'Fascist' : 'Liberal'}</b> party. Only you know this.</p>` : '')
        + `<button class="btn pri big" data-sh=end ${PL.busy ? 'disabled' : ''}>End your term</button>` : wait;
      default: return wait;
    }
  }
  const VICTORY_RX = /VICTORY/;
  // doing() takes the public board; a player's packet has the same fields under the game server's names
  const doingP = (S, m) => doing(S, { state: m.state, last: m.lastState, president: m.president, chancellor: m.chancellor, voted: Object.keys(m.userVotes || {}), count: m.playerOrder.length,
    dead: m.playerOrder.filter(n => !m.players[n].alive) }).replace(/ · \d+ of \d+ voted/, '');
  function roleBox(S, m) {
    const me = PL.conn.name, P = m.players, id = (P[me] || {}).id; if (!id) return '';
    const mates = m.playerOrder.filter(n => n !== me && P[n].id && P[n].id !== 'LIBERAL');
    const team = id === 'LIBERAL' ? '' : mates.length ? `<div class=small>${id === 'HITLER' ? 'Your Fascists' : 'Your team'}: ${mates.map(n => esc(who(S, n)) + (P[n].id === 'HITLER' ? ' <b>(Hitler)</b>' : '')).join(', ')}</div>` : id === 'HITLER' ? '<div class="small muted">You don\'t know who the Fascists are.</div>' : '';
    return `<div class="shrole ${PL.role ? 'open ' + id.toLowerCase() : ''}" data-sh=role>${PL.role ? `<div><b>${id === 'HITLER' ? 'You are Hitler' : 'You are a ' + (id === 'LIBERAL' ? 'Liberal' : 'Fascist')}</b>${team}<div class="small muted">Tap to hide</div></div>` : '<div><b>🔒 Your secret role</b><div class="small muted">Tap to show. Mind your camera.</div></div>'}</div>`;
  }
  function draw() {
    const el = PL.el, c = PL.ctx; if (!el || !c) return;
    const S = c.S, t = S.table, sh = t.sh || {}, mineIn = !!(t.names && t.names[c.me.id]);
    let h = '';
    if (!PL.want) {
      if (PL.err) h += `<p class=err>${esc(PL.err)}</p>`;
      if (t.status === 'gone') h += c.host ? '<button class="btn pri" data-sh=new>Start a new Secret Hitler game</button>' : '<p class=muted>Waiting for a host to start a new game.</p>';
      else h += `<button class="btn pri big" data-sh=join>${t.status === 'playing' && mineIn ? 'Back to the game' : 'Join this game'}</button><div class="small muted" style="margin-top:6px">${t.status === 'playing' ? 'A game is under way: players who left can come back.' : 'You play right here. Join, then a host starts the game.'}</div>`;
    } else if (!PL.ws || (!PL.lobby && !PL.game)) h += '<p class=muted>Connecting to the game…</p>';
    else if (PL.lobby) {
      const n = (PL.lobby.usernames || []).length;
      h += `<p><b>In the lobby:</b> ${(PL.lobby.usernames || []).map(x => esc(who(S, x))).join(', ')}</p>`;
      h += c.host ? `<button class="btn pri big" data-sh=start ${PL.busy ? 'disabled' : ''}>Start the game</button><div class="small muted" style="margin-top:6px">${n < 5 ? `Secret Hitler needs 5 to 10 players: with ${n}, ${5 - n} computer player${5 - n > 1 ? 's' : ''} will fill in.` : n + ' players. Start when everyone is in.'}</div>` : '<p class=muted>Waiting for a host to start the game.</p>';
      h += '<button class="link small" data-sh=leave style="margin-top:8px">Leave the lobby</button>';
    } else {
      const m = PL.game;
      if (!VICTORY_RX.test(m.state)) h += roleBox(S, m); // at the end everyone's role is out
      if (VICTORY_RX.test(m.state)) h += `<p><b>${m.state.startsWith('LIBERAL') ? 'The Liberals win' : 'The Fascists win'}.</b> ${m.playerOrder.map(n => esc(who(S, n)) + ': ' + (m.players[n].id === 'HITLER' ? 'Hitler' : m.players[n].id === 'LIBERAL' ? 'Liberal' : 'Fascist')).join(' · ')}</p><button class="btn pri" data-sh=lobby>Back to the lobby</button><div class="small muted" style="margin-top:6px">${c.host ? 'Start another game from there.' : 'A host can start another game from there.'}</div>`;
      else h += `<div class=shact>${actions(S, m)}</div>`;
    }
    el.innerHTML = h;
  }
  function playPanel(ctx) {
    PL.ctx = ctx; const t = ctx.S.table;
    if (PL.tt !== t.t) { leave(true); PL.tt = t.t; let left = false; try { left = !!localStorage.getItem(leftKey(t)); } catch {}
      if (t.names && t.names[ctx.me.id] && !left && t.status !== 'gone') join(); } // back on the page: back in the game
    if (!PL.el) {
      PL.el = document.createElement('div'); PL.el.className = 'card shplay';
      PL.el.onclick = e => {
        const b = e.target.closest('[data-sh]'); if (!b || b.disabled) return; const k = b.dataset.sh, x = b.dataset.t;
        if (k === 'join') join(); else if (k === 'new') PL.ctx.hostCall && PL.ctx.hostCall('shNew', {}, b);
        else if (k === 'leave') { try { localStorage.setItem(leftKey(PL.ctx.S.table), 1); } catch {} leave(false); draw(); }
        else if (k === 'role') { PL.role = !PL.role; draw(); }
        else if (k === 'start') send('start-game');
        else if (k === 'lobby') send('get-state'); // after a game the server has the lobby ready; this asks for it
        else if (k === 'nom') send('nominate-chancellor', { target: x });
        else if (k === 'ja' || k === 'nein') send('register-vote', { vote: k === 'ja' });
        else if (k === 'disc') send('register-president-choice', { choice: +b.dataset.i });
        else if (k === 'enact') send('register-chancellor-choice', { choice: +b.dataset.i });
        else if (k === 'veto') send('chancellor-veto');
        else if (k === 'vyes' || k === 'vno') send('president-veto', { veto: k === 'vyes' });
        else if (k === 'peek') send('register-peek');
        else if (k === 'inv') send('get-investigation', { target: x });
        else if (k === 'pick') send('register-special-election', { target: x });
        else if (k === 'end') send('end-term');
        else if (k === 'kill') { if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Execute ' + b.textContent + '?'; b.classList.add('red'); return; } send('register-execution', { target: x }); }
      };
      const st = document.createElement('style'); st.textContent = PLAY_CSS; document.head.append(st);
    }
    draw(); return PL.el;
  }
  const PLAY_CSS = `.shplay p{margin:6px 0}.shplay .err{color:#ff8a80}
.shrole{border-radius:12px;padding:14px;margin-bottom:12px;background:var(--bg3);cursor:pointer;user-select:none}.shrole.open{color:#fff}.shrole.liberal{background:#2f66c4}.shrole.fascist{background:#c93c33}.shrole.hitler{background:#5a1410;box-shadow:inset 0 0 0 2px #e0463c}
.shrole.open .muted{color:rgba(255,255,255,.75)}
.shpk{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.shcs{display:flex;gap:10px;margin:10px 0}.shc{flex:1;max-width:120px;aspect-ratio:5/7;border:0;border-radius:10px;color:#fff;font-weight:800;font-size:14px;letter-spacing:.06em;text-transform:uppercase;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer}
.shc span{font-size:34px}.shc.lib{background:#2f66c4}.shc.fas{background:#c93c33}.shc:disabled{opacity:.5}.shc[data-sh=none]{cursor:default}`;

  G.secrethitler = {
    name: 'Secret Hitler', site: 'Secret Hitler', picking: 'In the game',
    noSeats: 'Names show up here once people join the game.',
    label: () => 'Secret Hitler',
    teams: [['liberal', '🕊 Liberals'], ['fascist', '🦅 Fascists']],
    winText: w => TEAM[w] ? TEAM[w].name : '', winColor: w => TEAM[w] ? TEAM[w].c : '',
    chip(S, t, mine, act) {
      const sh = t.sh; if (!sh || t.status !== 'playing') return null;
      if (mine && act.includes(mine.id) && YOUR[sh.state]) return ['YOUR TURN · ' + YOUR[sh.state], 'me'];
      return [doing(S, sh).replace(/<[^>]+>/g, ''), ''];
    },
    banner: t => '🗳 Your turn: ' + (YOUR[t.sh && t.sh.state] || 'play'),
    line(S, t) {
      const sh = t.sh; if (!sh) return '';
      if (sh.state === 'LOBBY' && !sh.winner) return `<div class=cnline><span>${doing(S, sh)}</span></div>`;
      const tr = `<b class=b>Liberal ${sh.liberal}/5</b><b class=r>Fascist ${sh.fascist}/6</b>${sh.tracker ? `<span class=pill>Failed votes ${sh.tracker}/3</span>` : ''}`;
      if (sh.winner) return `<div class=cnline><b class=${sh.winner === 'liberal' ? 'b' : 'r'}>${TEAM[sh.winner].name} won</b><span class=muted>${esc(REASON[sh.reason] || '')}. Go back to the lobby below to play again.</span></div>`;
      return `<div class=cnline>${tr}<span>${doing(S, sh)}</span></div>`;
    },
    // tags on a camera tile (room page and overlay); team colour once the roles are out
    tile(S, t, seat) {
      const sh = t.sh, tags = []; if (!sh || !seat) return { tags, team: null };
      const n = seat.bgaId, role = sh.roles && sh.roles[n];
      if (role) tags.push(role === 'hitler' ? 'Hitler' : TEAM[role === 'liberal' ? 'liberal' : 'fascist'].one);
      if ((sh.dead || []).includes(n)) tags.push('☠ Executed');
      else if (!sh.winner) {
        if (sh.president === n) tags.push('President'); if (sh.chancellor === n) tags.push(sh.state === 'CHANCELLOR_VOTING' ? 'Nominee' : 'Chancellor');
        if (showVotes(sh) && n in sh.votes) tags.push(sh.votes[n] ? 'Ja!' : 'Nein');
      }
      return { tags, team: role ? (role === 'liberal' ? 'liberal' : 'fascist') : null };
    },
    teamColor: team => TEAM[team] ? TEAM[team].c : '#d8c7a3',

    inApp: true, go: 'Play', // played right here, in the Game tab (playPanel below)
    // ---- the room page: playing. The phone talks to the game server itself (lobby + name from /act shJoin), so roles and policy
    // cards never pass through Boardgame Night. The server refuses (and disconnects) a move it won't take: we only offer legal ones.
    panel: ctx => playPanel(ctx),
    stop: () => leave(true),

    // ---- the overlay draws the board in the hole (OBS shows no browser source for it)
    board(el, S, t, hole) {
      const sh = t.sh, k = Math.max(.55, Math.min(1.25, Math.min(hole.w / 1500, hole.h / 760)));
      const sig = JSON.stringify([sh, t.status, hole.w, hole.h, S.seats.map(x => x.personId), S.people.map(p => p.name)]);
      if (el._sig === sig) return; const before = el._sh; el._sig = sig; el._sh = sh;
      el.style.setProperty('--k', k);
      if (!sh) { el.innerHTML = `<div class=shempty><b>Secret Hitler</b><span>Connecting to the lobby…</span></div>`; return; }
      if (sh.state === 'LOBBY' && !sh.winner) { el.innerHTML = `<div class=shempty><b>Secret Hitler</b><span>${doing(S, sh)}</span></div>`; return; }
      const pw = powersFor(sh.count), fresh = before && !before.winner ? { l: sh.liberal > before.liberal, f: sh.fascist > before.fascist } : {};
      const slot = (filled, cls, label, last) => `<div class="sl ${cls}${filled ? ' on' : ''}${last ? ' new' : ''}">${filled ? `<span>${cls === 'lib' ? '🕊' : '🦅'}</span><em>${cls === 'lib' ? 'Liberal' : 'Fascist'}</em>` : `<small>${label}</small>`}</div>`;
      const lib = [0, 1, 2, 3, 4].map(i => slot(i < sh.liberal, 'lib', i === 4 ? 'Liberals win' : '', fresh.l && i === sh.liberal - 1)).join('');
      const fas = pw.map((p, i) => slot(i < sh.fascist, 'fas', (POWER_TXT[p] || '') + (i === 4 ? ' · Veto' : ''), fresh.f && i === sh.fascist - 1)).join('');
      const track = [0, 1, 2].map(i => `<i class="${i < sh.tracker ? 'on' : ''}"></i>`).join('');
      let votes = '';
      if (showVotes(sh)) {
        const ja = Object.keys(sh.votes).filter(n => sh.votes[n]), nein = Object.keys(sh.votes).filter(n => !sh.votes[n]), ok = ja.length > nein.length;
        votes = `<div class=vt><b class="${ok ? 'ok' : 'no'}">${ok ? 'Elected' : 'Vote failed'}</b><span><em>Ja!</em> ${ja.map(n => esc(who(S, n))).join(', ') || '–'}</span><span><em>Nein</em> ${nein.map(n => esc(who(S, n))).join(', ') || '–'}</span></div>`;
      }
      const end = sh.winner ? `<div class="shwin ${sh.winner}"><b>${TEAM[sh.winner].name} win</b><span>${esc(REASON[sh.reason] || '')}</span>
        <div class=roles>${Object.entries(sh.roles || {}).map(([n, r]) => `<i class=${r}>${esc(who(S, n))} · ${r === 'hitler' ? 'Hitler' : TEAM[r].one}</i>`).join('')}</div></div>` : '';
      el.innerHTML = `<div class=shhd><span>${doing(S, sh)}</span></div>
        <div class=shtr><div class="row lib">${lib}</div><div class="row fas">${fas}</div></div>
        <div class=shft><div class=et><span>Failed votes</span>${track}<small>3 = the top policy is enacted</small></div>${votes}<div class=dk>Draw ${sh.draw} · Discard ${sh.discard}</div></div>${end}`;
    },
    css: `
#gmb .shhd{text-align:center;font-weight:700;color:var(--dim);font-size:calc(30px*var(--k))}#gmb .shhd b{color:var(--ink)}
#gmb .shtr{flex:1;display:flex;flex-direction:column;justify-content:center;gap:calc(18px*var(--k));min-height:0}
#gmb .row{display:flex;justify-content:center;gap:calc(14px*var(--k))}
#gmb .sl{width:calc(150px*var(--k));aspect-ratio:5/7;border-radius:calc(12px*var(--k));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:8px;
 border:3px dashed rgba(255,255,255,.16);color:var(--dim)}
#gmb .lib .sl{background:rgba(63,127,224,.12)}#gmb .fas .sl{background:rgba(224,70,60,.12)}
#gmb .sl small{font-size:calc(17px*var(--k));font-weight:700;line-height:1.2}
#gmb .sl.on{border:0;color:#fff;box-shadow:0 8px 24px rgba(0,0,0,.4)}#gmb .lib .sl.on{background:#2f66c4}#gmb .fas .sl.on{background:#c93c33}
#gmb .sl.on span{font-size:calc(54px*var(--k))}#gmb .sl.on em{font-style:normal;font-weight:800;letter-spacing:.08em;text-transform:uppercase;font-size:calc(16px*var(--k))}
#gmb .sl.new{animation:shnew 1.4s cubic-bezier(.3,1.5,.5,1)}@keyframes shnew{0%{transform:translateY(-60px) rotateY(90deg);opacity:0}60%{transform:translateY(6px) rotateY(0);opacity:1}100%{transform:none}}
#gmb .shft{display:flex;align-items:center;justify-content:space-between;gap:20px;font-size:calc(22px*var(--k));color:var(--dim);font-weight:600}
#gmb .et{display:flex;align-items:center;gap:10px}#gmb .et i{width:calc(26px*var(--k));height:calc(26px*var(--k));border-radius:50%;border:3px solid var(--dim)}#gmb .et i.on{background:var(--amber);border-color:var(--amber)}
#gmb .et small{font-size:.75em;opacity:.8}
#gmb .vt{display:flex;gap:16px;align-items:center;flex-wrap:wrap;justify-content:center}#gmb .vt b{padding:2px 14px;border-radius:8px;color:#fff}#gmb .vt .ok{background:#2e8b57}#gmb .vt .no{background:#8a3b33}
#gmb .vt em{font-style:normal;font-weight:800;color:var(--ink)}
#gmb .shempty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:var(--dim);font-size:34px;font-weight:700}#gmb .shempty b{font-size:80px;color:var(--ink)}
#gmb .shwin{position:absolute;inset:0;border-radius:10px;background:rgba(10,12,16,.86);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;animation:shfade .8s}
@keyframes shfade{from{opacity:0}}
#gmb .shwin b{font-size:calc(96px*var(--k));font-weight:900;color:#fff;padding:6px 40px;border-radius:16px}#gmb .shwin.liberal b{background:#2f66c4}#gmb .shwin.fascist b{background:#c93c33}
#gmb .shwin>span{font-size:calc(34px*var(--k));color:var(--ink);font-weight:700}
#gmb .roles{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;max-width:90%;margin-top:10px}#gmb .roles i{font-style:normal;font-size:calc(24px*var(--k));font-weight:700;padding:4px 14px;border-radius:99px;color:#fff}
#gmb .roles .liberal{background:#2f66c4}#gmb .roles .fascist{background:#c93c33}#gmb .roles .hitler{background:#5a1410;box-shadow:0 0 0 2px #e0463c}`,
  };
})();
