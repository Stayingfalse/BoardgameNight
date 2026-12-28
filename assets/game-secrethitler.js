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

  // ---- art and fonts from Secret Hitler Online (CC BY-NC-SA 4.0, adapted from the board game by Goat, Wolf & Cabbage), in assets/sh
  const A = n => '/assets/sh/' + n + '.webp';
  const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h; };
  const roleArt = (id, name) => id === 'HITLER' ? 'role-hitler' : id === 'FASCIST' ? 'role-fascist-' + (1 + hash(name) % 3) : 'role-liberal-' + (1 + hash(name) % 6);
  const fasBoard = n => 'board-fascist-' + (n <= 6 ? '5-6' : n <= 8 ? '7-8' : '9-10');
  // the two boards with policy tiles, the election tracker and the piles; kept in the page between updates so only what changed moves
  function paintBoard(el, sh) {
    const sig = [sh.liberal, sh.fascist, sh.tracker, sh.count, sh.draw, sh.discard].join();
    if (el._bs === sig) return; const pv = el._bp; el._bs = sig; el._bp = { l: sh.liberal, f: sh.fascist, t: sh.tracker };
    const tiles = (n, tot, art, off, sp, fresh) => Array.from({ length: Math.min(n, tot) }, (_, i) =>
      `<img class="pol${fresh && i === n - 1 ? ' new' : ''}" src="${A(art)}" alt="" style="left:calc(${off} + ${i}*${sp})">`).join('');
    const tk = Math.min(3, sh.tracker || 0), moved = pv && pv.t !== tk;
    el.innerHTML = `<div class=bd><img class=bg src="${A('board-liberal')}" alt="${sh.liberal} of 5 Liberal policies enacted">${tiles(sh.liberal, 5, 'board-policy-liberal', '18.2%', '13.54%', pv && sh.liberal > pv.l)}
      <img class="trk${moved ? ' mv' : ''}" src="${A('board-tracker')}" alt="Election tracker at ${tk} of 3" style="left:calc(34.2% + ${tk}*9.16%)${moved ? `;--fl:calc(34.2% + ${pv.t}*9.16%)` : ''}"></div>
      <div class=bd><img class=bg src="${A(fasBoard(sh.count))}" alt="${sh.fascist} of 6 Fascist policies enacted">${tiles(sh.fascist, 6, 'board-policy-fascist', '11%', '13.6%', pv && sh.fascist > pv.f)}</div>
      <div class=piles><span><img src="${A('board-draw')}" alt="">Draw pile <b>${sh.draw}</b></span><span><img src="${A('board-discard')}" alt="">Discard <b>${sh.discard}</b></span></div>`;
  }
  const CREDIT = 'Art: <a href="https://github.com/ShrimpCryptid/Secret-Hitler-Online" target=_blank rel=noopener>Secret Hitler Online</a>, from <a href="https://www.secrethitler.com" target=_blank rel=noopener>Secret Hitler</a> by Goat, Wolf &amp; Cabbage · <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/" target=_blank rel=noopener>CC BY-NC-SA 4.0</a>';
  const FONT = `@font-face{font-family:'Germania One';src:url(/assets/sh/germania-one.woff2) format('woff2');font-display:swap}`;
  const BOARD_CSS = `.shboard{display:flex;flex-direction:column;gap:6px}.shboard .bd{position:relative;line-height:0}.shboard .bg{width:100%;height:auto;display:block}
.shboard .pol{position:absolute;width:10%;top:30%}.shboard .pol.new{animation:shap 1s,shdrop .35s 1s cubic-bezier(.3,1.4,.6,1)}
@keyframes shap{0%{opacity:0;top:10%}100%{opacity:1;top:10%}}@keyframes shdrop{0%{top:10%}100%{top:30%}}
.shboard .trk{position:absolute;top:74%;width:3.2%}.shboard .trk.mv{animation:shtrk 1s ease-in-out}@keyframes shtrk{from{left:var(--fl)}}
.shboard .piles{display:flex;justify-content:center;gap:24px;line-height:1.2;font-weight:700;color:var(--dim)}.shboard .piles span{display:flex;align-items:center;gap:8px}
.shboard .piles img{height:2.2em;width:auto}.shboard .piles b{color:var(--ink)}`;

  const inGame = sh => !!sh && (sh.state !== 'LOBBY' || !!sh.winner) && sh.count >= 5;
  // the turn order, President in bold, executed players struck through; seats nobody here has (computer players) by their game name
  const orderLine = (S, sh) => '<div class=shord><span>Turn order</span>' + S.seats.slice().sort((a, b) => a.order - b.order).map(x =>
    `<i class="${x.bgaId === sh.president ? 'p' : ''}${(sh.dead || []).includes(x.bgaId) ? ' d' : ''}"><em>${x.order}</em>${esc(who(S, x.bgaId))}</i>`).join('<b>→</b>') + '<b>↺</b></div>';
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
  const PL = { el: null, ws: null, conn: null, want: false, lobby: null, game: null, inv: null, role: false, busy: false, err: '', tt: 0, retry: null, ping: null, ctx: null, iconSent: '', dup: 0, modal: null, mh: '', found: [] };
  const leftKey = t => 'bgn.shleft.' + t.t;
  function send(command, extra) { const c = PL.conn; if (PL.ws && PL.ws.readyState === 1) { PL.ws.send(JSON.stringify({ name: c.name, lobby: c.lobby, command, ...extra })); if (command !== 'ping' && command !== 'select-icon') { PL.busy = true; draw(); } } }
  function leave(reset) {
    PL.want = false; clearTimeout(PL.retry); clearInterval(PL.ping); const w = PL.ws; PL.ws = null; try { w && w.close(); } catch {}
    if (reset) { Object.assign(PL, { conn: null, lobby: null, game: null, inv: null, role: false, busy: false, err: '', mh: '', found: [] }); if (PL.modal) PL.modal.hidden = true; }
  }
  function tour() {
    const K = GAME_KIT, D = K.demo, im = (n, t, s) => ({ p: `<img src="${A(n)}" alt="">`, t, s });
    if (!document.getElementById('shtour')) document.head.append(Object.assign(document.createElement('style'), { id: 'shtour', textContent: FONT + '.gk-secrethitler{--disp:"Germania One";--dispw:400}.gk-secrethitler .gtcards{gap:4px}.gk-secrethitler .gtcards>div:has(img){background:none;color:#fff;padding:4px 6px}.gk-secrethitler .gtcards img{max-width:112px;object-fit:contain}.gk-secrethitler .gtcards small{max-width:84px}' }));
    K.tour({ kind: 'secrethitler', name: 'Secret Hitler', look: { gnd: '#f7e1c3', ink: '#2b211d', dim: '#6b5648', bg2: '#5a4a42', bg3: '#ead0ab', line: '#d3b48c', accent: '#d8452e', on: '#fff', green: '#2f7f86', red: '#b32a1c' }, steps: [
      [D.cards(im('role-liberal-1', 'Liberals', 'Most of you'), im('role-fascist-1', 'Fascists', 'A few'), im('role-hitler', 'Hitler', 'One of the Fascists')), 'You get a secret role', 'Liberals don\'t know who anybody is. The Fascists know each other, and who Hitler is. With 5 or 6 players Hitler knows them too, with more players not.'],
      [D.cards(im('player-icon-ja', 'Yes'), im('player-icon-nein', 'No')), 'Elect a government', 'The President goes round the table, and names a Chancellor. Everyone votes. It takes more Ja! than Nein.'],
      [D.cards(im('policy-liberal', 'Liberal'), im('policy-fascist', 'Fascist'), im('policy-fascist', 'Fascist')), 'They enact a policy', 'The President draws three and throws one away. The Chancellor gets the other two and enacts one. Nobody else sees what they had, so they can lie about it.'],
      [D.cards({ t: 'Investigate', s: 'See their party', c: '#2b211d' }, { t: 'Execute', s: 'They\'re out', c: '#b32a1c' }, { t: 'Look', s: 'The next three policies', c: '#2b211d' }), 'Fascist policies give powers', 'After some of them the President gets a power, such as looking at someone\'s party or executing a player. Which ones depends on how many you are.'],
      [D.pts(['Liberals: Liberal policies', 5], ['or Hitler is executed', '✓'], ['Fascists: Fascist policies', 6], ['or Hitler is elected Chancellor after three of them', '✓']).replace('class=gtpts', 'class=gtpts style="color:#f7e1c3"'), 'How to win', 'Everything is said out loud on the call. Talk, accuse, and bluff!'],
    ], rules: ['For 5 to 10 players. With fewer, computer players fill in.', 'Fascists: one besides Hitler with 5 or 6 players, two with 7 or 8, three with 9 or 10.', 'The last elected President and Chancellor can\'t be named Chancellor straight away. With five players left, only the last Chancellor can\'t.',
      'Three governments voted down in a row, and the top policy of the pile is enacted by itself.', 'After five Fascist policies, the Chancellor can ask for a veto. If the President agrees, both policies are thrown away.', '<b>Liberals win</b> with five Liberal policies, or when Hitler is executed.', '<b>Fascists win</b> with six Fascist policies, or when Hitler is elected Chancellor after three Fascist policies are in.', 'Never show anybody your screen. You can say anything you like about your role.'] });
  }
  async function join() {
    const r = await PL.ctx.act('shJoin'); if (!r) return; if (!GAME_KIT.tourSeen('secrethitler')) tour();
    PL.conn = r; PL.want = true; PL.err = ''; try { localStorage.removeItem(leftKey(PL.ctx.S.table)); } catch {} connect();
  }
  function connect() {
    clearTimeout(PL.retry); if (!PL.conn || !PL.want) return;
    const c = PL.conn, s = PL.ws = new WebSocket(c.base.replace(/^http/, 'ws') + '/game?name=' + encodeURIComponent(c.name) + '&lobby=' + encodeURIComponent(c.lobby));
    s.onopen = () => { PL.dup = 0; clearInterval(PL.ping); PL.ping = setInterval(() => send('ping'), 15e3); };
    s.onmessage = e => {
      if (PL.ws !== s) return; let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.type === 'lobby') { PL.lobby = m; PL.game = null; PL.inv = null; PL.found = []; PL.busy = false; pickIcon(m); }
      else if (m.type === 'game') { if (!PL.game || PL.game.state !== m.state || PL.game.president !== m.president) PL.busy = false; if (m.state === 'CHANCELLOR_NOMINATION') PL.inv = null; PL.game = m; PL.lobby = null; }
      else if (m.type === 'investigation') { PL.inv = m; if (!PL.found.some(f => f.target === m.target)) PL.found.push({ target: m.target, party: m.investigation }); }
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
  const card = (pol, i, what) => `<button class=shc data-sh="${what}" data-i="${i}" ${PL.busy ? 'disabled' : ''}><img src="${A(pol === 'LIBERAL' ? 'policy-liberal' : 'policy-fascist')}" alt="${pol === 'LIBERAL' ? 'Liberal' : 'Fascist'} policy"></button>`;
  const pickList = (S, names, what, label) => `<div class=shpk>${names.map(n => `<button class="btn" data-sh="${what}" data-t="${esc(n)}" ${PL.busy ? 'disabled' : ''}>${esc(who(S, n))}</button>`).join('')}</div>${label ? `<div class="small muted">${label}</div>` : ''}`;
  function actions(S, m) {
    const me = PL.conn.name, P = m.players, mine = P[me] || {}, alive = m.playerOrder.filter(n => P[n].alive), pres = m.president === me, ch = m.chancellor === me;
    if (VICTORY_RX.test(m.state)) return '';
    if (!mine.alive) return '<p class=muted>☠ You were executed. You can watch, but don\'t give anything away.</p>';
    const wait = '<p class=muted>' + doingP(S, m) + '</p>';
    switch (m.state) {
      case 'CHANCELLOR_NOMINATION': return pres ? '<b class=hd>You\'re President. Nominate a Chancellor:</b>' + pickList(S, alive.filter(n => n !== me && n !== m.lastChancellor && !(n === m.lastPresident && alive.length > 5)), 'nom', 'The last elected President and Chancellor can\'t be nominated.') : wait;
      case 'CHANCELLOR_VOTING': {
        const v = m.userVotes || {};
        if (me in v) return `<div class=shvoted><img src="${A(v[me] ? 'player-icon-ja' : 'player-icon-nein')}" alt="${v[me] ? 'Ja!' : 'Nein'}"><span>Your vote is in. Waiting for the others…</span></div>`;
        return `<b class=hd>Vote: President ${esc(who(S, m.president))} with Chancellor ${esc(who(S, m.chancellor))}?</b><div class=shvt><button class=shvc data-sh=ja ${PL.busy ? 'disabled' : ''}><img src="${A('vote-yes')}" alt="Ja!"></button><button class=shvc data-sh=nein ${PL.busy ? 'disabled' : ''}><img src="${A('vote-no')}" alt="Nein"></button></div>`;
      }
      case 'LEGISLATIVE_PRESIDENT': return pres && m.presidentChoices ? '<b class=hd>Tap the policy to discard</b> (the other two go to the Chancellor):<div class=shcs>' + m.presidentChoices.map((p, i) => card(p, i, 'disc')).join('') + '</div>' : wait;
      case 'LEGISLATIVE_CHANCELLOR': return ch && m.chancellorChoices ? '<b class=hd>Tap the policy to enact:</b><div class=shcs>' + m.chancellorChoices.map((p, i) => card(p, i, 'enact')).join('') + '</div>'
        + (m.fascistPolicies >= 5 && !m.vetoOccurred ? `<button class="btn ghost" data-sh=veto ${PL.busy ? 'disabled' : ''}>Ask the President for a veto</button>` : '') : wait;
      case 'LEGISLATIVE_PRESIDENT_VETO': return pres ? `<b class=hd>The Chancellor wants to veto this agenda.</b><div class=shpk><button class="btn green" data-sh=vyes ${PL.busy ? 'disabled' : ''}>Agree (both discarded)</button><button class="btn red" data-sh=vno ${PL.busy ? 'disabled' : ''}>Refuse</button></div>` : wait;
      case 'PRESIDENTIAL_POWER_PEEK': return pres && m.peek ? '<b class=hd>The next three policies (top first):</b><div class=shcs>' + m.peek.map((p, i) => card(p, i, 'none')).join('') + `</div><button class="btn pri" data-sh=peek ${PL.busy ? 'disabled' : ''}>Done</button>` : wait;
      case 'PRESIDENTIAL_POWER_INVESTIGATE': return pres ? '<b class=hd>Investigate a player\'s party:</b>' + pickList(S, alive.filter(n => n !== me && !P[n].investigated), 'inv') : wait;
      case 'PRESIDENTIAL_POWER_EXECUTION': return pres ? '<b class=hd>Execute a player</b> (tap twice):' + pickList(S, alive.filter(n => n !== me), 'kill', 'If you execute Hitler, the Liberals win.') : wait;
      case 'PRESIDENTIAL_POWER_ELECTION': return pres ? '<b class=hd>Pick the next President:</b>' + pickList(S, alive.filter(n => n !== me), 'pick') : wait;
      case 'POST_LEGISLATIVE': return pres ? (PL.inv ? invCard(S, PL.inv) : '')
        + `<button class="btn pri big" data-sh=end ${PL.busy ? 'disabled' : ''}>End your term</button>` : wait;
      default: return wait;
    }
  }
  // an investigation's result: the party membership card, turned over
  const invCard = (S, v) => { const f = v.investigation === 'FASCIST';
    return `<div class="shinv ${f ? 'fascist' : 'liberal'}"><img src="${A('party-membership-' + (f ? 'fascist' : 'liberal'))}" alt="${f ? 'Fascist' : 'Liberal'} party membership">
      <div><div class="small muted">🔎 Investigation result · only you know this</div><b class=hd>${esc(who(S, v.target))}</b><div>is a member of the <b>${f ? 'Fascist' : 'Liberal'}</b> party.</div>
      <div class="small muted">What you tell the others is up to you.</div></div></div>`; };
  const VICTORY_RX = /VICTORY/;
  // doing() takes the public board; a player's packet has the same fields under the game server's names
  const doingP = (S, m) => doing(S, { state: m.state, last: m.lastState, president: m.president, chancellor: m.chancellor, voted: Object.keys(m.userVotes || {}), count: m.playerOrder.length,
    dead: m.playerOrder.filter(n => !m.players[n].alive) }).replace(/ · \d+ of \d+ voted/, '');
  function roleBox(S, m) {
    const me = PL.conn.name, P = m.players, id = (P[me] || {}).id; if (!id) return '';
    const mates = m.playerOrder.filter(n => n !== me && P[n].id && P[n].id !== 'LIBERAL');
    const team = id === 'LIBERAL' ? '<div class="small muted">Find and stop the Fascists. Hitler is one of them.</div>' : mates.length ? `<div class=small>${id === 'HITLER' ? 'Your Fascists' : 'Your team'}: ${mates.map(n => esc(who(S, n)) + (P[n].id === 'HITLER' ? ' <b>(Hitler)</b>' : '')).join(', ')}</div>` : id === 'HITLER' ? '<div class="small muted">You don\'t know who the Fascists are.</div>' : '';
    const title = id === 'HITLER' ? 'You are Hitler' : 'You are a ' + (id === 'LIBERAL' ? 'Liberal' : 'Fascist');
    return `<div class="shrole ${PL.role ? 'open ' + id.toLowerCase() : ''}" data-sh=role>${PL.role
      ? `<img src="${A(roleArt(id, me))}" alt="${title}"><div><b class=hd>${title}</b>${team}<div class="small muted">Tap to put it away</div></div>`
      : `<img src="${A('role-envelope-back')}" alt=""><div><b class=hd>Your secret role</b><div class="small muted">Tap to open. Mind your camera.</div></div>`}</div>`;
  }
  function draw() {
    const el = PL.body, c = PL.ctx; if (!el || !c) return;
    const S = c.S, t = S.table, sh = t.sh || {}, mineIn = !!(t.names && t.names[c.me.id]);
    const board = !!t.sh && (sh.state !== 'LOBBY' || !!sh.winner) && sh.count >= 5; // everyone sees the board, playing or not
    PL.board.hidden = !board; if (board) paintBoard(PL.board, sh);
    const ord = board && !sh.winner ? orderLine(S, sh) : ''; if (PL.ord.innerHTML !== ord) PL.ord.innerHTML = ord;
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
      if (VICTORY_RX.test(m.state)) { const w = m.state.startsWith('LIBERAL') ? 'liberal' : 'fascist'; h += `<div class=shwon><img src="${A('victory-' + w + '-header')}" alt="${TEAM[w].name} win"><div class=rl>${m.playerOrder.map(n => { const r = m.players[n].id; return `<i class=${r === 'HITLER' ? 'hitler' : r === 'LIBERAL' ? 'liberal' : 'fascist'}>${esc(who(S, n))} · ${r === 'HITLER' ? 'Hitler' : r === 'LIBERAL' ? 'Liberal' : 'Fascist'}</i>`; }).join('')}</div><img src="${A('victory-' + w + '-footer')}" alt=""></div>`; h += `<button class="btn pri" data-sh=lobby>Back to the lobby</button><div class="small muted" style="margin-top:6px">${c.host ? 'Start another game from there.' : 'A host can start another game from there.'}</div>`; }
      else {
        // your move goes in a window in the middle of the screen (it can be put aside to look at the board); waiting stays here
        const a = actions(S, m), mineNow = /data-sh=/.test(a), key = [m.state, m.president, m.chancellor, PL.inv ? PL.inv.target : ''].join('|');
        if (PL.found.length) h += '<div class=shfound>' + PL.found.map(f => `🔎 You investigated <b>${esc(who(S, f.target))}</b>: <b class=${f.party === 'FASCIST' ? 'r' : 'b'}>${f.party === 'FASCIST' ? 'Fascist' : 'Liberal'}</b>`).join('<br>') + '</div>';
        if (mineNow) { h += `<div class=shmine><b class=hd>It's your move</b><button class="btn pri" data-sh=mopen>${PL.mh === key ? 'Show' : 'Open'}</button></div>`; modal((PL.role ? roleBox(S, m) : '') + a, PL.mh === key); }
        else { h += `<div class=shact>${a}</div>`; modal(''); }
      }
    }
    if (!PL.game || VICTORY_RX.test(PL.game.state) || !PL.want) modal('');
    if (t.status !== 'gone') h += '<div style="margin-top:10px"><button class="btn sm ghost" data-sh=tour>Quick tutorial</button></div>';
    el.innerHTML = h;
  }
  // the window for your move: in the middle of the screen over everything, or a "Your move" button at the bottom while put aside
  function modal(html, aside) {
    const md = PL.modal; if (!md) return;
    if (!html) { md.hidden = true; md._h = ''; return; }
    md.hidden = false; md.classList.toggle('aside', !!aside);
    if (md._h !== html) { md._h = html; md.querySelector('.shmb').innerHTML = html; }
  }
  function playPanel(ctx) {
    PL.ctx = ctx; const t = ctx.S.table;
    if (PL.tt !== t.t) { leave(true); PL.tt = t.t; let left = false; try { left = !!localStorage.getItem(leftKey(t)); } catch {}
      if (t.names && t.names[ctx.me.id] && !left && t.status !== 'gone') join(); } // back on the page: back in the game
    if (!PL.el) {
      PL.el = document.createElement('div'); PL.el.className = 'card shplay';
      PL.el.innerHTML = '<div class=shboard hidden></div><div class=shordw></div><div class=shbody></div><div class=shcred>' + CREDIT + '</div>'; PL.board = PL.el.children[0]; PL.ord = PL.el.children[1]; PL.body = PL.el.children[2];
      PL.modal = document.createElement('div'); PL.modal.className = 'shmodal'; PL.modal.hidden = true;
      PL.modal.innerHTML = '<div class=shmw><div class=shmb></div><div class=shmf><button class="link small" data-sh=role>👁 My role</button><button class="link small" data-sh=mhide>Hide for now · see the board</button></div></div><button class="btn pri shmp" data-sh=mopen>🗳 Your move</button>';
      document.body.append(PL.modal);
      PL.el.onclick = PL.modal.onclick = e => {
        const b = e.target.closest('[data-sh]'); if (!b || b.disabled) return; const k = b.dataset.sh, x = b.dataset.t;
        if (k === 'mhide' || k === 'mopen') { const m = PL.game; PL.mh = k === 'mhide' && m ? [m.state, m.president, m.chancellor, PL.inv ? PL.inv.target : ''].join('|') : ''; draw(); return; }
        if (k === 'tour') tour(); else if (k === 'join') join(); else if (k === 'new') PL.ctx.hostCall && PL.ctx.hostCall('shNew', {}, b);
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
      const st = document.createElement('style'); st.textContent = FONT + BOARD_CSS + PLAY_CSS + WIDE_CSS; document.head.append(st);
    }
    draw(); return PL.el;
  }
  // with room to spare (the room page gives the game two thirds of a wide screen): the board on the left, your part on the right
  const WIDE_CSS = `@container (min-width:700px){.shplay:not(:has(>.shboard[hidden])){display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);grid-template-areas:"b o" "b x" "c c";gap:0 22px;align-items:start}
.shplay>.shboard{grid-area:b}.shplay>.shordw{grid-area:o}.shplay>.shbody{grid-area:x}.shplay>.shcred{grid-area:c}.shplay .shc{max-width:150px}}`;
  const PLAY_CSS = `.shmodal{position:fixed;inset:0;z-index:95;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(8,10,14,.62);backdrop-filter:blur(2px);animation:shmin .2s}
@keyframes shmin{from{opacity:0}}.shmodal[hidden]{display:none}
.shmw{width:min(560px,100%);max-height:calc(100% - 8px);overflow:auto;background:var(--bg2);border:1px solid var(--line);border-top:4px solid var(--amber);border-radius:16px;padding:18px;box-shadow:0 20px 60px rgba(0,0,0,.6);animation:shmup .3s cubic-bezier(.3,1.3,.6,1);text-align:center}
@keyframes shmup{from{transform:translateY(24px) scale(.97)}}
.shmw .shpk,.shmw .shcs,.shmw .shvt{justify-content:center}.shmw .shpk .btn{min-width:42%;padding:12px 14px;font-size:16px}.shmw .hd{display:block;margin-bottom:4px}
.shmf{display:flex;justify-content:center;gap:22px;margin-top:12px}.shmf .link{color:var(--dim)}.shmw .shrole{text-align:left}.shmp{display:none}
.shmodal.aside{inset:auto 0 calc(14px + env(safe-area-inset-bottom)) 0;background:none;backdrop-filter:none;padding:0;pointer-events:none}.shmodal.aside .shmw{display:none}
.shmodal.aside .shmp{display:block;pointer-events:auto;box-shadow:0 8px 28px rgba(0,0,0,.55);animation:shglow 1.4s infinite}@keyframes shglow{50%{box-shadow:0 8px 28px rgba(0,0,0,.55),0 0 0 6px rgba(242,184,75,.35)}}
.shmine{display:flex;align-items:center;justify-content:space-between;gap:10px;background:rgba(242,184,75,.12);border:1px solid var(--amber);border-radius:12px;padding:10px 12px}
.shfound{font-size:13px;margin:-4px 0 10px;line-height:1.6}.shfound .r{color:#ff7a70}.shfound .b{color:#7fb0ff}
.shinv{display:flex;align-items:center;gap:16px;text-align:left;border-radius:14px;padding:14px;margin:0 0 14px;color:#fff}
.shinv.liberal{background:linear-gradient(135deg,#2c5f8a,#1f4766)}.shinv.fascist{background:linear-gradient(135deg,#b23a2e,#7d221b)}
.shinv img{width:min(150px,36%);height:auto;flex:none;border-radius:6px;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5));animation:shrole .6s cubic-bezier(.3,1.4,.6,1)}
.shinv .hd{display:block;font-size:1.8em;margin:4px 0 0}.shinv .muted{color:rgba(255,255,255,.75)}
@media(max-width:520px){.shmodal{padding:10px}.shmw{padding:14px}.shinv{flex-direction:column;text-align:center}.shinv img{width:120px}}
.shplay p{margin:6px 0}.shord{display:flex;flex-wrap:wrap;align-items:center;gap:4px 6px;margin:0 0 12px;font-size:13px}.shord>span{font-weight:700;color:var(--dim);margin-right:4px}
.shord i{font-style:normal;display:inline-flex;align-items:center;gap:5px;background:var(--bg3);padding:2px 9px 2px 3px;border-radius:99px}.shord i em{font-style:normal;font-weight:800;font-size:11px;width:18px;height:18px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;background:var(--line)}
.shord i.p{background:var(--amber);color:#1b1404;font-weight:700}.shord i.p em{background:rgba(0,0,0,.2)}.shord i.d{text-decoration:line-through;opacity:.5}.shord b{color:var(--dim);font-weight:400}.shcred{margin-top:12px;font-size:11px;color:var(--dim);opacity:.8}.shcred a{color:inherit}.shplay .err{color:#ff8a80}.shplay .hd,.shmodal .hd{font-family:'Germania One',var(--font,system-ui);font-weight:400;font-size:1.3em;letter-spacing:.02em}
.shplay .shboard{margin:-4px -4px 12px}.shplay .shboard .piles{font-size:13px}
.shrole{display:flex;align-items:center;gap:14px;border-radius:12px;padding:10px 14px 10px 10px;margin-bottom:12px;background:var(--bg3);cursor:pointer;user-select:none}
.shrole img{width:84px;height:auto;flex:none;border-radius:6px;filter:drop-shadow(0 4px 10px rgba(0,0,0,.45));transition:transform .25s}.shrole:hover img{transform:rotate(-3deg) scale(1.04)}
.shrole.open{color:#fff}.shrole.open img{width:120px;animation:shrole .45s cubic-bezier(.3,1.4,.6,1)}@keyframes shrole{from{transform:rotateY(90deg)}}
.shrole.liberal{background:linear-gradient(135deg,#2c5f8a,#1f4766)}.shrole.fascist{background:linear-gradient(135deg,#b23a2e,#7d221b)}.shrole.hitler{background:linear-gradient(135deg,#6b1a14,#2e0b08);box-shadow:inset 0 0 0 2px #e0463c}
.shrole.open .muted{color:rgba(255,255,255,.75)}
.shpk{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}
.shcs{display:flex;gap:12px;margin:10px 0;justify-content:center}.shc{flex:1;max-width:130px;padding:0;border:0;background:none;cursor:pointer;transition:transform .15s}
.shc img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 12px rgba(0,0,0,.5))}.shc:not([data-sh=none]):not(:disabled):hover{transform:translateY(-6px) rotate(-2deg)}
.shc:disabled{opacity:.5}.shc[data-sh=none]{cursor:default}
.shvt{display:flex;gap:12px;margin:10px 0;justify-content:center}.shvc{flex:1;max-width:200px;padding:0;border:0;background:none;cursor:pointer;transition:transform .15s}
.shvc img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 14px rgba(0,0,0,.5))}.shvc:not(:disabled):hover{transform:translateY(-6px) scale(1.03)}.shvc:disabled{opacity:.5}
.shvoted{display:flex;align-items:center;gap:12px;margin:8px 0}.shvoted img{height:38px;width:auto}
.shwon{display:flex;flex-direction:column;align-items:center;gap:8px;margin-bottom:10px}.shwon>img{width:100%;max-width:420px;height:auto}
.shwon .rl{display:flex;flex-wrap:wrap;justify-content:center;gap:6px}.shwon .rl i{font-style:normal;font-size:13px;font-weight:700;padding:3px 10px;border-radius:99px;color:#fff}
.shwon .liberal{background:#2f66c4}.shwon .fascist{background:#c93c33}.shwon .hitler{background:#5a1410;box-shadow:0 0 0 2px #e0463c}`;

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
      const num = inGame(sh) ? seat.order : 0; // the seat in the game's turn order (shuffled by the game server at each start)
      const n = seat.bgaId, role = sh.roles && sh.roles[n];
      if (role) tags.push(role === 'hitler' ? 'Hitler' : TEAM[role === 'liberal' ? 'liberal' : 'fascist'].one);
      if ((sh.dead || []).includes(n)) tags.push('☠ Executed');
      else if (!sh.winner) {
        if (sh.president === n) tags.push('President'); if (sh.chancellor === n) tags.push(sh.state === 'CHANCELLOR_VOTING' ? 'Nominee' : 'Chancellor');
      }
      // the ballot in the tile's corner: face down once someone has voted, turned over when the vote is done
      let card = null;
      if (!(sh.dead || []).includes(n) && !sh.winner) {
        if (sh.state === 'CHANCELLOR_VOTING' && (sh.voted || []).includes(n)) card = { back: true, label: 'Voted', color: '#3b2f27', ink: '#efe3cb' };
        else if (showVotes(sh) && n in sh.votes) card = { src: A(sh.votes[n] ? 'vote-yes' : 'vote-no'), alt: sh.votes[n] ? 'Ja!' : 'Nein' };
      }
      return { tags, team: role ? (role === 'liberal' ? 'liberal' : 'fascist') : null, num, card };
    },
    // cameras go in the game's turn order (the Presidency passes along it), during a game only
    order: (S, t) => inGame(t.sh) ? x => { const i = S.seats.findIndex(y => y.personId === x.id); return i < 0 ? 99 : i; } : null,
    teamColor: team => TEAM[team] ? TEAM[team].c : '#d8c7a3',

    wide: true, // the room page gives the game two thirds of the screen and the cameras one third
    inApp: true, go: 'Play', // played right here, in the Game tab (playPanel below)
    // ---- the room page: playing. The phone talks to the game server itself (lobby + name from /act shJoin), so roles and policy
    // cards never pass through Boardgame Night. The server refuses (and disconnects) a move it won't take: we only offer legal ones.
    panel: ctx => playPanel(ctx),
    stop: () => { GAME_KIT.tourClose('secrethitler'); leave(true); },

    // ---- the overlay draws the board in the hole (OBS shows no browser source for it)
    board(el, S, t, hole) {
      const sh = t.sh, k = Math.max(.55, Math.min(1.25, Math.min(hole.w / 1500, hole.h / 760)));
      el.style.setProperty('--k', k);
      if (!sh || (sh.state === 'LOBBY' && !sh.winner) || !(sh.count >= 5)) {
        const sig = 'empty' + (sh ? doing(S, sh) : ''); if (el._sig === sig) return; el._sig = sig;
        el.innerHTML = `<div class=shempty><b>Secret Hitler</b><span>${sh ? doing(S, sh) : 'Connecting to the lobby…'}</span></div>`; return;
      }
      if (!el.querySelector('.shboard')) { el._sig = ''; el.innerHTML = '<div class=shhd></div><div class=shmid><div class=shboard></div></div><div class=shft></div><div class=shend></div><div class=shcred>' + CREDIT.replace(/<[^>]+>/g, '') + '</div>'; }
      // the boards as big as the hole allows: two boards of 1683×650 stacked, plus the piles line
      const bw = Math.max(200, Math.min(hole.w - 40, (hole.h - 36 - 150 * k) / (2 * 650 / 1683 + .06)));
      el.querySelector('.shboard').style.width = bw + 'px'; paintBoard(el.querySelector('.shboard'), sh);
      const sig = JSON.stringify([sh, S.seats.map(x => x.personId), S.people.map(p => p.name)]); if (el._sig === sig) return; el._sig = sig;
      el.querySelector('.shhd').innerHTML = doing(S, sh);
      let votes = '';
      if (showVotes(sh)) {
        const ja = Object.keys(sh.votes).filter(n => sh.votes[n]), nein = Object.keys(sh.votes).filter(n => !sh.votes[n]), ok = ja.length > nein.length;
        votes = `<div class=vt><b class="${ok ? 'ok' : 'no'}">${ok ? 'Elected' : 'Vote failed'}</b><span><img src="${A('player-icon-ja')}" alt="Ja!"> ${ja.map(n => esc(who(S, n))).join(', ') || '–'}</span><span><img src="${A('player-icon-nein')}" alt="Nein"> ${nein.map(n => esc(who(S, n))).join(', ') || '–'}</span></div>`;
      }
      el.querySelector('.shft').innerHTML = votes;
      const end = el.querySelector('.shend'), w = sh.winner;
      if (w && end.dataset.w !== w) {
        end.dataset.w = w; end.className = 'shend on ' + w;
        end.innerHTML = `<img src="${A('victory-' + w + '-header')}" alt="${TEAM[w].name} win"><span>${esc(REASON[sh.reason] || '')}</span>
          <div class=roles>${Object.entries(sh.roles || {}).map(([n, r]) => `<i class=${r}>${esc(who(S, n))} · ${r === 'hitler' ? 'Hitler' : TEAM[r].one}</i>`).join('')}</div><img src="${A('victory-' + w + '-footer')}" alt="">`;
      } else if (!w && end.dataset.w) { end.dataset.w = ''; end.className = 'shend'; end.innerHTML = ''; }
    },
    css: FONT + BOARD_CSS.replace(/\.shboard/g, '#gmb .shboard') + `
#gmb{background:radial-gradient(ellipse at 50% 40%,#4d4945,#2a241e)!important}
#gmb .shhd{text-align:center;font-weight:700;color:#cfc6bb;font-size:calc(30px*var(--k))}#gmb .shhd b{color:#fff;font-family:'Germania One',system-ui;font-weight:400;font-size:1.2em;letter-spacing:.02em}
#gmb .shmid{flex:1;display:flex;align-items:center;justify-content:center;min-height:0}
#gmb .shboard{gap:calc(10px*var(--k))}#gmb .shboard .piles{font-size:calc(20px*var(--k));color:#cfc6bb}#gmb .shboard .piles b{color:#fff}
#gmb .shboard .bd{filter:drop-shadow(0 10px 22px rgba(0,0,0,.5))}
#gmb .shcred{position:absolute;right:14px;bottom:8px;font-size:calc(13px*var(--k));color:rgba(255,255,255,.4)}
#gmb .shft{min-height:calc(44px*var(--k));display:flex;justify-content:center}
#gmb .vt{display:flex;gap:22px;align-items:center;flex-wrap:wrap;justify-content:center;font-size:calc(22px*var(--k));color:#cfc6bb;font-weight:600}#gmb .vt b{padding:2px 14px;border-radius:8px;color:#fff}#gmb .vt .ok{background:#2e8b57}#gmb .vt .no{background:#8a3b33}
#gmb .vt span{display:flex;align-items:center;gap:8px}#gmb .vt img{height:calc(34px*var(--k));width:auto}
#gmb .shempty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;color:#cfc6bb;font-size:34px;font-weight:700}#gmb .shempty b{font-size:96px;color:#fff;font-family:'Germania One',system-ui;font-weight:400}
#gmb .shend{display:none}#gmb .shend.on{position:absolute;inset:0;border-radius:10px;background:rgba(10,12,16,.88);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(14px*var(--k));animation:shfade .8s}
@keyframes shfade{from{opacity:0}}
#gmb .shend>img:first-child{width:min(70%,calc(825px*var(--k)));height:auto;animation:shwin 1s cubic-bezier(.3,1.4,.6,1)}@keyframes shwin{from{transform:scale(.6);opacity:0}}
#gmb .shend>img:last-child{width:min(70%,calc(825px*var(--k)));height:auto}
#gmb .shend>span{font-size:calc(34px*var(--k));color:#fff;font-weight:700}
#gmb .roles{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;max-width:90%}#gmb .roles i{font-style:normal;font-size:calc(24px*var(--k));font-weight:700;padding:4px 14px;border-radius:99px;color:#fff}
#gmb .roles .liberal{background:#2f66c4}#gmb .roles .fascist{background:#c93c33}#gmb .roles .hitler{background:#5a1410;box-shadow:0 0 0 2px #e0463c}`,
  };
})();
