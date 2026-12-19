// Test helper: plays a whole game on a Secret Hitler Online server (our copy in secret-hitler/) with N scripted players.
// node test/sh-players.mjs [server=http://127.0.0.1:4040] [players=5] [pace ms=150] [lobby (new if empty)]
// Also used as a module by the tests: play({ base, n, pace, lobby, names, onLobby }) → resolves with the final state.
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pick = a => a[Math.floor(Math.random() * a.length)];
const ICONS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9', 'p10'];

// gate(state, name, command): awaited before each move, so a test can hold the game at a moment it wants to look at
export async function play({ base = 'http://127.0.0.1:4040', n = 5, pace = 150, lobby = '', names, onLobby, waitStart, gate, start = true } = {}) {
  if (!lobby) lobby = (await (await fetch(base + '/new-lobby')).text()).trim();
  if (onLobby) await onLobby(lobby);
  names = names || Array.from({ length: n }, (_, i) => 'Tester' + (i + 1));
  const ws = base.replace(/^http/, 'ws');
  let final = null, started = false;
  const done = new Promise(ok => {
    names.forEach((name, i) => {
      const s = new WebSocket(`${ws}/game?name=${encodeURIComponent(name)}&lobby=${lobby}`);
      const cmd = (command, extra = {}) => s.send(JSON.stringify({ name, lobby, command, ...extra }));
      // the server disconnects a player for any move it refuses (their page reconnects), so each player acts once per situation
      const seen = new Set();
      let tried = ''; // each takes a free picture (people on the room page take theirs the same way)
      const ping = setInterval(() => s.readyState === 1 && cmd('ping'), 10e3); // the server drops idle connections
      s.onmessage = async e => {
        const m = JSON.parse(e.data);
        if (m.type === 'lobby') {
          if (!m.icon[name] || m.icon[name] === 'p_default') {
            const used = new Set(Object.values(m.icon)), free = ICONS.find(x => !used.has(x) && x !== tried);
            if (free) setTimeout(() => { tried = free; cmd('select-icon', { icon: free }); }, 50 + i * 60);
          }
          // the first player starts the game once everyone is in with an icon
          if (start && i === 0 && !started && m.usernames.length === names.length && names.every(x => m.icon[x] && m.icon[x] !== 'p_default')) {
            started = true; if (waitStart) await waitStart(); cmd('start-game');
          }
          return;
        }
        if (m.type !== 'game') return;
        const k = [m.state, m.president, m.chancellor, m.electionTracker, m.liberalPolicies, m.fascistPolicies, m.playerOrder.filter(x => m.players[x].alive).length].join('|');
        if (seen.has(k)) return;
        if (!/VOTING/.test(m.state) || name in (m.userVotes || {})) seen.add(k); // a vote is sent once; other updates during the vote are ignored below
        decide(m, k);
      };
      const decide = (m, k) => {
        if (/VICTORY/.test(m.state)) { if (i === 0) { final = m; setTimeout(() => names.length && ok(final), 50); } return; }
        const me = m.players[name], alive = m.playerOrder.filter(x => m.players[x].alive), others = alive.filter(x => x !== name);
        if (!me || !me.alive) return;
        const pres = m.president === name, act = async (c, x) => { await sleep(pace); if (gate) await gate(m, name, c); cmd(c, x); };
        switch (m.state) {
          case 'CHANCELLOR_NOMINATION':
            if (pres) act('nominate-chancellor', { target: pick(others.filter(x => x !== m.lastChancellor && (alive.length <= 5 || x !== m.lastPresident))) }); break;
          case 'CHANCELLOR_VOTING':
            if (!(name in (m.userVotes || {})) && !seen.has('vote' + k)) { seen.add('vote' + k); act('register-vote', { vote: Math.random() < 0.75 }); } break;
          case 'LEGISLATIVE_PRESIDENT': if (pres) act('register-president-choice', { choice: 0 }); break;
          case 'LEGISLATIVE_CHANCELLOR': if (m.chancellor === name) act('register-chancellor-choice', { choice: 0 }); break;
          case 'LEGISLATIVE_PRESIDENT_VETO': if (pres) act('president-veto', { veto: false }); break;
          case 'PRESIDENTIAL_POWER_PEEK': if (pres) act('register-peek'); break;
          case 'PRESIDENTIAL_POWER_INVESTIGATE': if (pres) act('get-investigation', { target: pick(others.filter(x => !m.players[x].investigated)) }); break;
          case 'PRESIDENTIAL_POWER_EXECUTION': if (pres) act('register-execution', { target: pick(others) }); break;
          case 'PRESIDENTIAL_POWER_ELECTION': if (pres) act('register-special-election', { target: pick(others) }); break;
          case 'POST_LEGISLATIVE': if (pres) act('end-term'); break;
        }
      };
      s.onclose = e => { clearInterval(ping); if (!final) console.error('sh-players: ' + name + ' was disconnected: ' + e.reason); };
    });
  });
  return { lobby, done };
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const [base, n, pace, lobby] = process.argv.slice(2);
  const g = await play({ base: base || undefined, n: +n || 5, pace: +pace || 150, lobby: lobby || '' });
  console.log('lobby', g.lobby);
  const f = await g.done;
  console.log('finished:', f.state, Object.entries(f.players).map(([k, v]) => k + '=' + v.id).join(' '));
  process.exit(0);
}
