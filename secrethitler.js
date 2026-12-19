// Secret Hitler: games on our own copy of the fan-made Secret Hitler Online (secret-hitler/, a separate service at SH_BASE).
// Players join a lobby there (SH_BASE/?lobby=ABCD); we follow it on that server's read-only spectator connection
// (/spectate?lobby=ABCD, added in our copy), which never carries anyone's hidden information: roles only once the game is over,
// votes only once the vote is over, no policy hands.
// A game module: see games.js for what a module provides.
'use strict';
const BASE = String(process.env.SH_BASE || '').replace(/\/+$/, ''); // e.g. https://secrethitler.example.com; empty = off
const K = +process.env.SH_POLL_SCALE || 1; // tests: shorter waits
const LOBBY_RE = /^[A-Z]{4}$/;

const meta = { kind: 'secrethitler', prefix: 'sh', data: 'sh', name: 'Secret Hitler', site: 'Secret Hitler', box: '/assets/secrethitler.svg',
  teams: ['liberal', 'fascist'], enabled: !!BASE, home: BASE,
  secret: true, inApp: true }; // secret: the lobby code stays out of the public state; inApp: played in the room page (assets/game-secrethitler.js)

// SH_BASE/?lobby=ABCD (any path on that host), or "sh:ABCD"
function parseLink(s) {
  if (!BASE) return null;
  s = String(s || '').trim();
  const bare = s.match(/^sh:([a-z]{4})$/i); if (bare) return bare[1].toUpperCase();
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch { return null; }
  if (u.host.toLowerCase() !== new URL(BASE).host.toLowerCase()) return null;
  const l = String(u.searchParams.get('lobby') || '').toUpperCase();
  return LOBBY_RE.test(l) ? l : null;
}
const roomUrl = lobby => BASE + '/?lobby=' + encodeURIComponent(lobby);

// whose move it is, from what a spectator can see
function activeOf(m, alive) {
  switch (m.state) {
    case 'CHANCELLOR_VOTING': return alive.filter(x => !(m.voted || []).includes(x));
    case 'LEGISLATIVE_CHANCELLOR': return m.chancellor ? [m.chancellor] : [];
    case 'CHANCELLOR_NOMINATION': case 'LEGISLATIVE_PRESIDENT': case 'LEGISLATIVE_PRESIDENT_VETO': case 'POST_LEGISLATIVE':
    case 'PRESIDENTIAL_POWER_PEEK': case 'PRESIDENTIAL_POWER_INVESTIGATE': case 'PRESIDENTIAL_POWER_EXECUTION': case 'PRESIDENTIAL_POWER_ELECTION':
      return m.president ? [m.president] : [];
    default: return [];
  }
}
const VICTORY = { LIBERAL_VICTORY_POLICY: ['liberal', 'policy'], LIBERAL_VICTORY_EXECUTION: ['liberal', 'execution'],
  FASCIST_VICTORY_POLICY: ['fascist', 'policy'], FASCIST_VICTORY_ELECTION: ['fascist', 'election'] };
const teamOf = id => id === 'LIBERAL' ? 'liberal' : id === 'FASCIST' || id === 'HITLER' ? 'fascist' : null;

// one spectator packet -> what the room needs (info.sh is shown on the overlay and the room page)
function view(m) {
  if (m.type === 'lobby') {
    const names = Array.isArray(m.usernames) ? m.usernames.map(String) : [];
    return { status: 'recruiting', match: m.game ? String(m.game) : '', players: names.map((n, i) => ({ id: n, name: n, order: i + 1 })), active: [],
      sh: { state: 'LOBBY', count: names.length } };
  }
  const order = (m.playerOrder || []).map(String), P = m.players || {}, alive = order.filter(x => P[x] && P[x].alive);
  const win = VICTORY[m.state], roles = {};
  for (const x of order) if (P[x] && P[x].id) roles[x] = String(P[x].id).toLowerCase(); // only filled in at the end
  const sh = {
    state: m.state, last: m.lastState, president: m.president || null, chancellor: m.chancellor || null,
    lastPresident: m.lastPresident || null, lastChancellor: m.lastChancellor || null, target: m.targetUser || null,
    liberal: +m.liberalPolicies || 0, fascist: +m.fascistPolicies || 0, tracker: +m.electionTracker || 0, trackerUp: !!m.electionTrackerAdvanced,
    draw: +m.drawSize || 0, discard: +m.discardSize || 0, lastPolicy: m.lastPolicy || null, veto: !!m.vetoOccurred,
    votes: m.userVotes && Object.keys(m.userVotes).length ? m.userVotes : null, voted: m.voted || null,
    dead: order.filter(x => P[x] && !P[x].alive), investigated: order.filter(x => P[x] && P[x].investigated),
    count: order.length, winner: win ? win[0] : null, reason: win ? win[1] : null, roles: win ? roles : null,
  };
  const players = order.map((n, i) => ({ id: n, name: n, order: i + 1, team: win ? teamOf(P[n] && P[n].id) : null, role: win && P[n] && P[n].id === 'HITLER' ? 'hitler' : null }));
  const result = win ? players.map(p => ({ id: p.id, name: p.name, rank: p.team === win[0] ? 1 : 0, score: '', team: p.team })) : null;
  return { status: win ? 'finished' : 'playing', match: String(m.game || ''), players, active: win ? [] : activeOf(m, alive), result, sh };
}

const watchers = new Map();
function watch(id, cb) {
  id = String(id); let w = watchers.get(id);
  if (!w) { w = start(id); watchers.set(id, w); }
  w.subs.add(cb); setTimeout(() => cb(w.info), 0);
  return () => { w.subs.delete(cb); if (!w.subs.size) { w.stop(); watchers.delete(id); } };
}
function start(id) {
  const info = { id, kind: meta.kind, status: 'loading', game: 'secrethitler', gameName: meta.name, players: [], result: null, active: [], match: '', turns: 'connecting', note: '', error: '', sh: null };
  const subs = new Set(), emit = () => subs.forEach(f => { try { f(info); } catch (e) { console.error(e); } });
  let stopped = false, ws = null, fails = 0, timer = null, ping = null, final = null;
  function connect() {
    if (stopped) return;
    clearTimeout(timer);
    if (!BASE) { Object.assign(info, { status: 'gone', turns: 'off', error: 'Secret Hitler isn\'t set up on this server (SH_BASE).' }); return emit(); }
    const u = new URL(BASE), url = (u.protocol === 'http:' ? 'ws:' : 'wss:') + '//' + u.host + '/spectate?lobby=' + encodeURIComponent(id);
    let sock; try { sock = ws = new WebSocket(url); } catch { return retry(); }
    sock.onopen = () => { if (ws !== sock) return; fails = 0; clearInterval(ping); ping = setInterval(() => { try { sock.send('{"command":"ping"}'); } catch {} }, 15e3); };
    sock.onmessage = e => {
      if (ws !== sock) return;
      let m; try { m = JSON.parse(String(e.data)); } catch { return; }
      if (m.type !== 'lobby' && m.type !== 'game') return;
      let v = view(m);
      // the server goes back to the lobby as soon as anything changes after a game: keep the result up until the next game starts
      if (v.status === 'finished') final = v;
      else if (m.type === 'lobby' && final && v.match === final.match) v = { ...final, lobby: v.players.length };
      Object.assign(info, v, { turns: 'live', note: '', error: '' }); emit();
    };
    sock.onclose = e => {
      if (ws !== sock) return; ws = null; clearInterval(ping); if (stopped) return;
      if (e.code === 4404 || /timed out/i.test(e.reason || '')) { // the lobby doesn't exist (any more): lobbies close after 10 minutes with nobody in them
        Object.assign(info, { status: info.status === 'finished' ? 'finished' : 'gone', active: [], turns: 'off',
          error: info.status === 'finished' ? '' : 'That Secret Hitler lobby isn\'t open. Create one and paste its link again.' });
        emit(); timer = setTimeout(connect, 60e3 * K); return; // checked now and then, in case it comes back
      }
      retry();
    };
  }
  function retry() { if (stopped) return; fails++; info.turns = 'retry'; emit(); timer = setTimeout(connect, Math.min(30e3, 1e3 * 2 ** fails) * K); }
  const stop = () => { stopped = true; clearTimeout(timer); clearInterval(ping); try { ws && ws.close(); } catch {} ws = null; };
  connect();
  return { info, subs, refresh: () => { if (stopped) return; fails = 0; clearTimeout(timer); try { ws && ws.close(); } catch {} ws = null; connect(); }, stop };
}
// a new lobby on the game server (it closes itself after 10 minutes with nobody in it)
async function newLobby() {
  const r = await fetch(BASE + '/new-lobby', { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error('new-lobby ' + r.status);
  const l = (await r.text()).trim(); if (!LOBBY_RE.test(l)) throw new Error('bad lobby'); return l;
}
const refresh = id => { const w = watchers.get(String(id)); if (w) w.refresh(); };

module.exports = { ...meta, parseLink, roomUrl, view, watch, refresh, newLobby, BASE };
