// Codenames rooms on the official app (codenames.game), watched as a spectator, as the BGA Discord turn bot does
// (its docs/codenames-protocol.md). Socket.IO v4 over Node's own WebSocket, so no packages:
//   connect to the lobby, namespace /cno2 (classic; Duet answers wrongNamespace), emit sync("default", …) with the room id and
//   our credentials; the lobby answers updateServerURL (the room's game server), where the same sync gives createdMatch
//   (match id + our player id), then sync(match, {state, log, filteredMetadata}), patch (JSON Patch on the state), matchData (names).
// Joining doesn't put us on a team: the watcher is a spectator named "🤖 Boardgame Night" (the 🤖 tells players to leave it off
// the teams). Our credentials are kept per Codenames room (identity()), so a restart gets the same seat back.
// One watcher per Codenames room, shared by every room watching it. Info has the same shape as bga.js's, plus `cn`:
//   status loading|recruiting (picking teams)|playing|finished|gone, players [{id,name,order,team,role}], active [ids],
//   result [{id,name,rank,team}], match (the current game in the room: "Play again" starts a new one), turns, note, error,
//   cn {team, role, clue {word,number,team}, guessesLeft, remaining {red,blue}, board [{w,c,r}], winner, reason, starting, log [{team,word,number,by,g [{i,w,c}]}]}.
// Env (tests): CN_LOBBY (lobby origin + path), CN_POLL_SCALE (shortens the reconnect waits).
'use strict';
const crypto = require('crypto');
const LOBBY = (process.env.CN_LOBBY || 'https://server-discord.gke.codenames.game').replace(/\/+$/, '');
const NS = '/cno2', K = +process.env.CN_POLL_SCALE || 1;
const BOT_NAME = '🤖 Boardgame Night';

// https://codenames.game/r/juzaf-hitos (with or without https:// and www.)
function parseLink(text) {
  const m = String(text || '').match(/(?:^|[^\w.@-])(?:https?:\/\/)?(?:www\.)?codenames\.game\/r\/([a-z0-9]+(?:-[a-z0-9]+)*)(?![\w-])/i);
  return m ? m[1].toLowerCase() : '';
}
const roomUrl = id => 'https://codenames.game/r/' + id;
// three 8-letter pronounceable words, the shape the site itself uses
function credentials() {
  const C = 'bdfghjklmnprstvz', V = 'aeiou', pick = s => s[crypto.randomInt(s.length)];
  const word = () => Array.from({ length: 4 }, () => pick(C) + pick(V)).join('');
  return [word(), word(), word()].join('-');
}

// ---- minimal RFC 6902 JSON Patch, as boardgame.io sends. Spectators get a redacted state, so a path we never had is skipped
// (consistency is checked with _stateID instead).
function applyPatch(doc, ops) {
  const toks = p => p === '' ? [] : p.slice(1).split('/').map(t => t.replace(/~1/g, '/').replace(/~0/g, '~'));
  const parent = (d, t) => { let n = d; for (const k of t.slice(0, -1)) { n = Array.isArray(n) ? n[+k] : n && typeof n === 'object' ? n[k] : undefined; if (n === undefined) return null; } return n; };
  const get = (d, p) => { const t = toks(p); if (!t.length) return d; const n = parent(d, t), k = t[t.length - 1]; return n == null ? undefined : Array.isArray(n) ? n[+k] : n[k]; };
  const set = (d, p, v, insert) => {
    const t = toks(p); if (!t.length) return v;
    const n = parent(d, t), k = t[t.length - 1];
    if (Array.isArray(n)) { if (k === '-') n.push(v); else if (insert) n.splice(+k, 0, v); else n[+k] = v; }
    else if (n && typeof n === 'object') n[k] = v; else throw new Error('patch: no parent for ' + p);
    return d;
  };
  const del = (d, p) => { const t = toks(p), n = parent(d, t), k = t[t.length - 1]; if (Array.isArray(n)) { if (+k < n.length) n.splice(+k, 1); } else if (n && typeof n === 'object') delete n[k]; return d; };
  for (const o of ops || []) {
    if (o.op === 'add' || o.op === 'replace') doc = set(doc, o.path, structuredClone(o.value), o.op === 'add');
    else if (o.op === 'remove') doc = del(doc, o.path);
    else if (o.op === 'move' || o.op === 'copy') { const v = structuredClone(get(doc, o.from)); if (o.op === 'move') doc = del(doc, o.from); doc = set(doc, o.path, v, true); }
    else if (o.op !== 'test') throw new Error('patch: op ' + o.op);
  }
  return doc;
}

// ---- what a spectator sees, turned into the watcher's info
const TEAMS = ['red', 'blue'], ROLES = ['spymasters', 'operatives'];
const idSort = (a, b) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? a - b : String(a).localeCompare(String(b)));
// operatives' marks on a card (`tipCard`): the shape of `tips` isn't documented, so accept a list of ids ("p#3", 3, {playerID}) or {"p#3": true}
function tipIds(x) {
  const one = v => v && typeof v === 'object' ? v.playerID ?? v.playerId ?? v.id ?? v.player : v;
  const list = Array.isArray(x) ? x.map(one) : x && typeof x === 'object' ? Object.keys(x).filter(k => x[k]) : [];
  return [...new Set(list.filter(v => v != null && v !== '' && v !== false).map(v => String(v).replace(/^p#/, '')))].slice(0, 12);
}
function view(m) {
  const g = (m.state && m.state.G) || {}, ctx = (m.state && m.state.ctx) || {};
  const team = {}, role = {};
  for (const t of TEAMS) for (const r of ROLES) for (const [k, on] of Object.entries(((g.teams || {})[t] || {})[r] || {})) if (on) { const id = k.replace(/^p#/, ''); team[id] = t; role[id] = r; }
  const over = g.gameover || ctx.gameover;
  const phase = over ? 'finished' : g.cardsDealed && ctx.phase === 'game' ? 'playing' : 'recruiting';
  const remaining = { red: 0, blue: 0 };
  for (const c of g.coverCards || []) if (c && remaining[c.color] !== undefined && c.location !== 'grid') remaining[c.color]++;
  const ids = Object.keys(m.names).filter(id => id !== m.me && m.names[id] !== BOT_NAME).sort(idSort); // also leaves out an older spectator of ours (credentials lost)
  const players = ids.map((id, i) => ({ id, name: m.names[id], order: i + 1, team: team[id] || null, role: role[id] || null }));
  const playing = phase === 'playing', aTeam = playing ? g.activeTeam || null : null, aRole = playing ? g.activeRole || null : null;
  const active = aTeam && aRole ? ids.filter(id => team[id] === aTeam && role[id] === aRole) : [];
  const winner = over && typeof over === 'object' ? over.team || null : null;
  const clueLive = playing && aRole === 'operatives' && m.clue;
  const grid = (g.grid || []).filter(c => c && typeof c === 'object');
  // the last card flipped: one that wasn't revealed at the previous update (not when we first see a game already under way)
  const rev = grid.map(c => !!c.revealed);
  if (m.rev && m.rev.length === rev.length) { const i = rev.findIndex((r, k) => r && !m.rev[k]); if (i >= 0) m.last = i; }
  // cards turned over since the last update were guessed for the latest clue (if the log didn't already say so)
  const hist = m.hist || (m.hist = []), cur = hist[hist.length - 1];
  if (cur && m.rev && m.rev.length === rev.length) rev.forEach((r, k) => { if (r && !m.rev[k] && !hist.some(x => x.g.some(y => y.i === k))) cur.g.push({ i: k }); });
  if (!rev.some(Boolean)) m.last = null;
  m.rev = rev;
  return {
    status: phase, active, players,
    result: phase === 'finished' ? players.filter(p => p.team).map(p => ({ id: p.id, name: p.name, rank: winner ? (p.team === winner ? 1 : 2) : 0, score: '', team: p.team })) : null,
    cn: {
      team: aTeam, role: aRole, clue: clueLive ? m.clue : null,
      guessesLeft: clueLive && Number.isInteger(g.guessLimit) && g.guessLimit >= 0 ? g.guessLimit : null,
      remaining, starting: g.startingTeam || null, winner, reason: over && typeof over === 'object' ? over.reason || '' : '',
      board: grid.map(c => { const o = { w: String(c.word || ''), c: c.color || null, r: !!c.revealed }; const t = c.revealed ? [] : tipIds(c.tips); if (t.length) o.t = t; return o; }),
      last: playing || phase === 'finished' ? m.last ?? null : null,
      // every clue this match, oldest first, with the cards guessed for it (word, colour once turned over)
      log: phase === 'recruiting' ? [] : hist.map(h => ({ team: h.team, word: h.word, number: h.number, by: h.by, g: h.g.map(y => ({ i: y.i, w: String((grid[y.i] || {}).word || ''), c: (grid[y.i] || {}).revealed ? (grid[y.i].color || null) : null })) })),
    },
  };
}
// The move log: clues (giveClue) and, if they say which card, guesses (guessCard). m.hist = this match's clues, oldest first:
// {team, word, number, by, g: [{i}]} (the cards guessed for it; their words and colours come from the grid). full = a sync's whole log:
// the history is rebuilt from it when it has clues (guesses we saw ourselves are kept), otherwise what we have stays.
const cardOf = v => { const x = v && typeof v === 'object' ? v.index ?? v.cardIndex ?? v.i ?? v.id : v; const n = Number(x); return Number.isInteger(n) && n >= 0 && n < 25 ? n : null; };
function readLog(m, entries, full) {
  const old = m.hist || [], hist = full ? [] : old;
  let clue = full ? null : m.clue;
  for (const e of entries || []) {
    const p = (e && e.action && e.action.payload) || {}, a = p.args || [], md = (e && e.metadata) || {};
    if (p.type === 'giveClue' && a[0] && typeof a[0] === 'object') {
      const gv = a[1] && typeof a[1] === 'object' ? a[1] : {};
      clue = { word: String(a[0].word || '').slice(0, 40), number: String(a[0].number ?? '').slice(0, 4), team: gv.team || md.playerTeam || null };
      hist.push({ ...clue, by: String(md.playerName || gv.name || '').slice(0, 40), g: [] });
    } else if (p.type === 'guessCard') { const i = cardOf(a[0]), h = hist[hist.length - 1]; if (h && i != null && !hist.some(x => x.g.some(y => y.i === i))) h.g.push({ i }); }
    else if (p.type === 'startMatch') { clue = null; hist.length = 0; }
  }
  if (!full) { m.clue = clue; return; }
  if (!hist.length) { m.hist = old; return; } // a log without clues: keep the history and the current clue
  m.clue = clue;
  for (const h of hist) { // guesses we saw ourselves stay, in the order they happened
    const o = old.find(x => x.word === h.word && x.team === h.team); if (!o) continue;
    const mine = o.g.filter(y => !hist.some(x => x !== h && x.g.some(z => z.i === y.i)));
    h.g = mine.concat(h.g.filter(y => !mine.some(z => z.i === y.i)));
  }
  m.hist = hist;
}
// Server side, after a restart (or a sync without the log): keep the clues stored for this match that the new list doesn't have.
function keep(prev, next) {
  if (!next || !prev || !Array.isArray(prev.log) || !prev.log.length) return next;
  const nl = next.log || [], same = (x, y) => x && y && x.word === y.word && x.team === y.team;
  if (!nl.length) return { ...next, log: prev.log };
  let k = -1; for (let i = prev.log.length - 1; i >= 0; i--) if (same(prev.log[i], nl[0])) { k = i; break; }
  return { ...next, log: (k >= 0 ? prev.log.slice(0, k) : prev.log).concat(nl) };
}

// ---- one watcher per Codenames room
const watchers = new Map();
let identity = () => ({ creds: credentials(), name: BOT_NAME }); // the server replaces this with one that remembers
const setIdentity = fn => { identity = fn; };
function watch(id, cb) {
  id = String(id); let w = watchers.get(id);
  if (!w) { w = start(id); watchers.set(id, w); }
  w.subs.add(cb); setTimeout(() => cb(w.info), 0);
  return () => { w.subs.delete(cb); if (!w.subs.size) { w.stop(); watchers.delete(id); } };
}
function start(id) {
  const info = { id, kind: 'codenames', status: 'loading', game: 'codenames', gameName: 'Codenames', players: [], result: null, active: [], match: '', turns: 'connecting', note: '', error: '', cn: null };
  const subs = new Set(), me = identity(id);
  const emit = () => subs.forEach(f => { try { f(info); } catch (e) { console.error(e); } });
  let stopped = false, ws = null, server = LOBBY, fails = 0, timer = null, m = null, joined = false, moving = false;
  const send = (ev, ...args) => { try { ws && ws.send('42' + NS + ',' + JSON.stringify([ev, ...args])); } catch {} };
  const sync = (match, pid) => send('sync', match, pid, me.creds, { playerName: me.name, playerImage: null, playerLocale: 'en', roomID: id, credentials: me.creds });
  const publish = () => { if (!m || !m.state) return; Object.assign(info, view(m), { match: m.id, turns: 'live', note: '', error: '' }); emit(); };
  function connect() {
    if (stopped) return;
    clearTimeout(timer); joined = false; moving = false;
    const u = new URL(server), url = (u.protocol === 'http:' ? 'ws:' : 'wss:') + '//' + u.host + u.pathname.replace(/\/+$/, '') + '/socket.io/?EIO=4&transport=websocket';
    let sock; try { sock = ws = new WebSocket(url, { headers: { Origin: 'https://codenames.game' } }); } catch { return retry(); }
    const joinT = setTimeout(() => { if (ws === sock && !joined) try { sock.close(); } catch {} }, 30e3 * K);
    sock.onmessage = e => { if (ws === sock) try { onPacket(String(e.data)); } catch (err) { console.error('codenames', id, err); } };
    sock.onclose = () => {
      clearTimeout(joinT); if (ws !== sock) return; ws = null; if (stopped) return;
      if (moving) return connect(); // to the room's game server
      server = LOBBY; retry(joined);
    };
    sock.onerror = () => { try { sock.close(); } catch {} };
  }
  function retry(wasIn, wait) {
    if (stopped) return;
    fails = wasIn ? 0 : fails + 1;
    if (fails > 8) { info.turns = 'off'; info.note = "Couldn't reach the Codenames room."; info.active = []; emit(); timer = setTimeout(() => { fails = 0; connect(); }, 300e3 * K); return; }
    if (info.turns === 'live') { info.turns = 'retry'; emit(); }
    timer = setTimeout(connect, (wait || Math.min(120e3, 2000 * 2 ** fails) * (0.5 + Math.random())) * K);
  }
  function move(url) { // the lobby (or a stale server) sends us to the room's game server
    if (!url || String(url).replace(/\/+$/, '') === server) return false;
    server = String(url).replace(/\/+$/, ''); moving = true; try { ws.close(); } catch {} return true;
  }
  function onPacket(p) {
    if (p === '2') { try { ws.send('3'); } catch {} return; } // Engine.IO ping
    if (p[0] === '0') { try { ws.send('40' + NS + ','); } catch {} return; } // open: join our namespace
    if (p.startsWith('40' + NS)) { sync('default', null); return; }
    if (p.startsWith('44' + NS)) { info.turns = 'off'; info.error = 'Codenames refused the connection.'; emit(); return; }
    if (!p.startsWith('42' + NS + ',')) return;
    const body = p.slice(NS.length + 3).replace(/^\d+/, ''), [ev, ...a] = JSON.parse(body);
    if (ev === 'updateServerURL') move(a[0]);
    else if (ev === 'createdMatch') {
      const [, match, pid, , surl] = a; if (move(surl)) return;
      if (!m || m.id !== String(match)) m = { id: String(match), me: pid == null ? null : String(pid), state: null, names: {}, clue: null, hist: [] };
      else m.me = pid == null ? null : String(pid);
      sync(m.id, m.me);
    } else if (ev === 'sync') {
      const [match, pl] = a; if (!m || m.id !== match || !pl) return; if (move(pl.serverURL)) return;
      m.state = structuredClone(pl.state || {}); readLog(m, pl.log, true); names(pl.filteredMetadata);
      joined = true; fails = 0; publish();
    } else if (ev === 'patch') {
      const [match, prev, sid, ops, logs] = a; if (!m || m.id !== match) return;
      let next = null;
      if (m.state && m.state._stateID === prev) try { next = applyPatch(structuredClone(m.state), ops); } catch { next = null; }
      if (!next || next._stateID !== sid) return sync(m.id, m.me); // out of step: ask for the whole state again
      m.state = next; readLog(m, logs); publish();
    } else if (ev === 'update') { if (m && a[0] === m.id) sync(m.id, m.me); }
    else if (ev === 'matchData') { if (m && a[0] === m.id) { names(a[1]); publish(); } }
    else if (ev === 'playNextMatch') sync('default', null); // "Play again": a new match in the same room
    else if (ev === 'room-timeout') { joined = false; const s = ws; ws = null; try { s.close(); } catch {} server = LOBBY; retry(true, 60e3); } // an idle room sleeps; rejoining wakes it
    else if (ev === 'wrongNamespace') { info.status = 'gone'; info.turns = 'off'; info.error = "That's a Codenames Duet room. Only classic Codenames is supported."; emit(); stop(); }
    else if (ev === 'sync-error') {
      const err = a[0] && a[0].error || '';
      if (!m && /not found/i.test(err)) { info.status = 'gone'; info.turns = 'off'; info.error = "That Codenames room doesn't exist (or has closed)."; emit(); stop(); return; }
      try { ws.close(); } catch {}
    }
  }
  function names(list) {
    for (const p of list || []) if (p && p.id != null && p.name) m.names[String(p.id)] = String(p.name);
  }
  function stop() { stopped = true; clearTimeout(timer); const s = ws; ws = null; try { s && s.close(); } catch {} }
  connect();
  return { info, subs, refresh: () => { if (stopped) return; if (ws && m) sync(m.id, m.me); else { fails = 0; clearTimeout(timer); connect(); } }, stop };
}
const refresh = id => { const w = watchers.get(String(id)); if (w) w.refresh(); };

module.exports = { kind: 'codenames', prefix: 'cn', data: 'cn', name: 'Codenames', site: 'Codenames', box: '/assets/codenames.svg', teams: ['red', 'blue'], enabled: true, home: 'https://codenames.game',
  tipIds, parseLink, roomUrl, credentials, applyPatch, view, readLog, keep, watch, refresh, setIdentity, BOT_NAME };
