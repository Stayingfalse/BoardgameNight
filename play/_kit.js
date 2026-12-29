// The part every game played in the room shares: who's in, teams, settings, start / end / play again, and what everyone may see.
// A game (play/<kind>.js) is module.exports = require('./_kit').game({...}). Files starting with _ or containing a - aren't games.
// The whole guide, with the page side: docs/GAMES.md. No networking, no timers, no files: the server does those.
'use strict';
const pick = l => l[Math.floor(Math.random() * l.length)];
const shuffle = l => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// typed text: one line, no control characters
const text = (s, max) => (typeof s === 'string' ? s : '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const playing = g => g.players.filter(p => !p.out);
const inIt = (g, id) => g.players.some(p => p.id === id && !p.out);
const player = (g, id) => g.players.find(p => p.id === id) || null;
const team = (g, t) => playing(g).filter(p => p.team === t);
// n items from a list, none again until all have been out; remembered in g.memo (kept for later games in this room). key: a name for the list
function draw(g, key, list, n = 1) {
  const id = x => typeof x === 'string' ? x : JSON.stringify(x), used = g.memo[key] = g.memo[key] || [], out = [];
  while (out.length < n && out.length < list.length) {
    let left = list.filter(x => !used.includes(id(x)));
    if (!left.length) { used.length = 0; used.push(...out.map(id)); left = list.filter(x => !used.includes(id(x))); }
    const x = pick(left); used.push(id(x)); out.push(x);
  }
  return out;
}
// final standings from points {id: n}: most points first place, ties share it
const rank = (g, pts) => { const l = g.players.filter(p => !p.out || Object.hasOwn(pts, p.id)); return l.map(p => ({ id: p.id, name: p.name, team: p.team || undefined, score: pts[p.id] || 0, rank: 1 + l.filter(q => (pts[q.id] || 0) > (pts[p.id] || 0)).length })); };
// final standings when people simply win or lose: winners = ids
const winners = (g, ids) => g.players.filter(p => !p.out || ids.includes(p.id)).map(p => ({ id: p.id, name: p.name, team: p.team || undefined, score: '', rank: ids.includes(p.id) ? 1 : 2 }));

function game(def) {
  const val = (v, g) => typeof v === 'function' ? v(g.opts) : v, teams = g => val(def.teams, g) || null, min = g => val(def.min, g), max = g => val(def.max, g) || 12;
  const smallest = g => teams(g).map(t => [t, team(g, t).length]).sort((a, b) => a[1] - b[1])[0][0];
  const seat = g => { const T = teams(g); for (const p of g.players) if (!T) p.team = null; else if (!T.includes(p.team)) { p.team = null; p.team = smallest(g); } };
  const options = g => (def.options || []).filter(o => !o.when || o.when(g.opts));
  // why the game can't start (or go on to another round) right now, or ''
  function short(g) {
    const n = playing(g).length, T = teams(g), m = min(g), tm = val(def.teamMin, g) || 1;
    if (n < m) return `${def.name} needs at least ${m} players`;
    return T && T.some(t => team(g, t).length < tm) ? `Each team needs at least ${tm} player${tm > 1 ? 's' : ''}` : '';
  }
  function create(prev, kept) {
    const g = { phase: 'setup', match: (prev ? prev.match : 0) + 1, opts: Object.fromEntries((def.options || []).map(o => [o.key, o.def])), memo: prev ? prev.memo : (kept && kept.memo) || {},
      players: prev ? playing(prev).map(p => ({ id: p.id, name: p.name, team: p.team, out: false })) : [], endsAt: null };
    const old = prev ? prev.opts : kept && kept.opts; // the last settings used, if they still exist
    for (const o of def.options || []) if (old && o.values.some(([v]) => v === old[o.key])) g.opts[o.key] = old[o.key];
    seat(g); return g;
  }
  function join(g, me, now) {
    let p = player(g, me.id); if (p && !p.out) { p.name = me.name; return null; }
    if (g.phase === 'over') return 'This game is over';
    if (playing(g).length >= max(g)) return `${def.name} is full (${max(g)} players)`;
    if (p) { p.out = false; p.name = me.name; } else g.players.push(p = { id: me.id, name: me.name, team: null, out: false });
    seat(g); if (g.phase !== 'setup' && def.joined) def.joined(g, p, now);
    return null;
  }
  // someone sits out, leaves the room or has been offline for a while
  function drop(g, id, now = Date.now()) {
    const p = player(g, id); if (!p || p.out) return 'Not in this game';
    if (g.phase === 'setup') { g.players = g.players.filter(x => x !== p); return null; }
    p.out = true; if (g.phase !== 'over' && def.left) def.left(g, p, now);
    return null;
  }
  const HOST = {
    opts(g, b) {
      if (g.phase !== 'setup') return 'The game has already started';
      for (const o of def.options || []) if (o.values.some(([v]) => v === b[o.key])) g.opts[o.key] = b[o.key];
      seat(g); return null;
    },
    drop: (g, b, now) => drop(g, b.id, now),
    setteam(g, b) { if (g.phase !== 'setup') return 'The game has already started'; const p = player(g, b.id); if (!p || !(teams(g) || []).includes(b.team)) return 'No such team'; p.team = b.team; return null; },
    shuffle(g) { if (g.phase !== 'setup') return 'The game has already started'; const T = teams(g); if (!T) return 'No teams'; shuffle(g.players).forEach((p, i) => { p.team = T[i % T.length]; }); return null; },
    start(g, b, now) { if (g.phase !== 'setup') return 'The game has already started'; const e = short(g); if (e) return e; def.start(g, now); return null; },
    end(g, b, now) { if (g.phase === 'over') return 'This game is over'; if (g.phase === 'setup') return 'The game hasn\'t started'; if (def.ending) def.ending(g, now); g.phase = 'over'; g.endsAt = null; return null; },
    again(g) { if (g.phase !== 'over') return 'This game isn\'t over yet'; const n = create(g); for (const k of Object.keys(g)) delete g[k]; Object.assign(g, n); return null; },
  };
  // a move: b = {move, …}. Returns an error to show, or null
  function act(g, me, b, host, now = Date.now()) {
    const m = String(b && b.move);
    if (m === 'join') return join(g, me, now);
    if (m === 'out') return drop(g, me.id, now);
    if (m === 'team') { if (g.phase !== 'setup') return 'The game has already started'; const p = player(g, me.id); if (!p) return 'Join the game first'; if (!(teams(g) || []).includes(b.team)) return 'No such team'; p.team = b.team; return null; }
    for (const [set, common] of [[HOST, true], [def.host || {}, false]]) if (Object.hasOwn(set, m)) {
      if (!host) return 'Only hosts can do that'; if (!common && (g.phase === 'setup' || g.phase === 'over')) return 'No game is being played';
      return set[m](g, b, now) || null;
    }
    if (!Object.hasOwn(def.moves, m)) return 'Unknown move';
    if (!inIt(g, me.id)) return 'Join the game first';
    if (g.phase === 'setup' || g.phase === 'over') return 'No game is being played';
    return def.moves[m](g, player(g, me.id), b, now) || null;
  }
  const due = g => g.phase === 'setup' || g.phase === 'over' ? null : def.due ? def.due(g) : g.endsAt;
  function tick(g, now = Date.now()) { const t = due(g); if (!t || t > now) return false; def.tick(g, now); return true; }
  const live = g => g.phase !== 'setup' && g.phase !== 'over';
  // what everyone may see (the public room state): never put a secret in def.data
  function view(g) {
    const over = g.phase === 'over', result = over ? def.result(g) || null : null, win = result && def.winner ? def.winner(g) || null : null;
    return { status: g.phase === 'setup' ? 'recruiting' : over ? 'finished' : 'playing', match: String(g.match), cancelled: over && !result,
      players: g.players.map((p, i) => ({ id: p.id, name: p.name, order: i + 1, team: p.team || null })), active: live(g) ? (def.active ? def.active(g) : []).filter(id => inIt(g, id)) : [], result,
      data: { phase: g.phase, opts: g.opts, options: g.phase === 'setup' ? options(g).map(({ key, label, help, values, stream }) => ({ key, label, help, values, stream })) : undefined, min: min(g), max: max(g), short: short(g), teams: teams(g),
        out: g.players.filter(p => p.out).map(p => p.id), endsAt: due(g) && g.endsAt, ...(g.phase === 'setup' ? {} : def.data(g)), result: result || undefined, winner: win } };
  }
  return { ...(def.extra || {}), kind: def.kind, name: def.name, hint: def.hint, sort: def.sort || 50, native: true, quiet: def.quiet || [], create, act, drop, due, tick, view, short,
    mine: (g, id) => (live(g) || g.phase === 'over') && def.mine ? def.mine(g, id) || null : null, // one person's own page only
    stream: g => live(g) && def.stream ? def.stream(g) || null : null, // the overlay only: what viewers may know (each game's 'Viewers see' setting)
    live: (g, me, b) => def.live && live(g) ? def.live(g, me, b) || null : null, // sent to everyone at once after a quiet move
    keep: g => ({ opts: g.opts, memo: g.memo }) }; // for the next game of this kind in the room
}
// a vote that ends when everyone's in stays open a few seconds, to change your mind; each change starts them again, never past the vote's own end (g.voteEnd)
const HOLD_MS = 5e3;
function hold(g, all, now) { const was = g.closing, end = g.voteEnd || g.endsAt; g.closing = all; if (all) g.endsAt = Math.min(end, now + HOLD_MS); else if (was) g.endsAt = end; }
module.exports = { hold, game, pick, shuffle, text, playing, inIt, player, team, draw, rank, winners };
