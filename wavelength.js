// Wavelength, played in the room itself: the rules, with no networking, timers or files. Rules and scoring are the Discord bot's
// (Stayingfalse/potato-game-bot, src/games/wavelength); the design is docs/WAVELENGTH-PLAN.md. Not hooked up to server.js yet.
// The game is one plain object (saved as JSON). Who may see what:
//   view(g)      everyone, the public state included: never the target or anyone's guess before the scores
//   stream(g)    the private overlay link only: the spectrum and target while the clue giver is thinking, nothing while people guess
//   mine(g, id)  one player's own page: the clue giver's target and everyone's live dials, or a guesser's own dial
// act(g, me, b, host) makes a move (b.move) and returns an error to show, or null. due(g) = when tick(g) has something to do.
'use strict';
const SPECTRA = require('./wavelength-spectra');
const MIN = 3, GUESS_MS = 180e3, NEXT_MS = 12e3, CLUE_LEN = 120;
const defaults = () => ({ goal: 'endless', clues: 2, points: 45, order: 'random', timer: true, auto: false });

// prev: the game before in this room (same people and settings, and no spectrum again until all have been shown)
function create(prev) {
  return { phase: 'setup', match: (prev ? prev.match : 0) + 1, opts: prev ? { ...prev.opts } : defaults(), used: prev ? prev.used : [],
    players: prev ? prev.players.filter(p => !p.out) : [], turns: {}, seat: 0, dir: 1, round: 0, history: [], ...blank() };
}
// phase: setup | cluing | guessing | scores (between rounds) | over
const blank = () => ({ giver: null, options: [], spectrum: null, target: null, clue: '', guesses: {}, endsAt: null, nextAt: null });

const playing = g => g.players.filter(p => !p.out);
const has = (g, id) => g.players.some(p => p.id === id && !p.out);

// ---- scoring
const tier = (pos, target) => { const d = Math.abs(pos - target); return d === 0 ? 4 : d <= 5 ? 3 : d <= 10 ? 2 : d <= 20 ? 1 : 0; };
// guesses: {id: position}, only the ones that count
function score(guesses, target) {
  const pos = Object.values(guesses), n = pos.length, mean = n ? pos.reduce((a, b) => a + b, 0) / n : 0;
  const avg = n ? Math.round(mean) : null, bonus = n ? tier(avg, target) : 0;
  const dev = Math.sqrt(n ? pos.reduce((a, b) => a + (b - mean) ** 2, 0) / n : 0), together = !n ? 0 : dev <= 10 ? 5 : dev <= 15 ? 3 : 0;
  const guessers = {}; let sum = 0;
  for (const [id, p] of Object.entries(guesses)) { const own = tier(p, target); sum += own; guessers[id] = { own, bonus, total: own + bonus }; }
  return { guessers, giver: { sum, together, total: sum + together }, avg, dev: Math.round(dev * 10) / 10 };
}
function totals(g) {
  const t = {}, add = (id, n) => { t[id] = (t[id] || 0) + n; };
  for (const r of g.history) { for (const [id, s] of Object.entries(r.scores.guessers)) add(id, s.total); for (const id of r.missed) add(id, 0); add(r.giver, r.scores.giver.total); }
  return t;
}
// has the game reached its goal? People who dropped out don't hold it up.
function done(g) {
  if (!g.history.length) return false;
  if (g.opts.goal === 'clues') { const l = playing(g); return l.length > 0 && l.every(p => (g.turns[p.id] || 0) >= g.opts.clues); }
  return g.opts.goal === 'points' && Object.values(totals(g)).some(n => n >= g.opts.points);
}

// ---- rounds
// The next clue giver. The order runs over everyone who has ever joined, so people dropping in and out don't shift it.
function nextGiver(g, not) {
  const n = g.players.length, all = playing(g).filter(p => p.id !== not); if (!all.length) return null;
  // "X clues each": only people who still owe a clue (someone who joined late catches up), unless nobody does
  const owing = g.opts.goal === 'clues' ? all.filter(p => (g.turns[p.id] || 0) < g.opts.clues) : all, pool = owing.length ? owing : all;
  if (g.opts.order === 'random') return pool[Math.floor(Math.random() * pool.length)].id;
  for (let i = 0; i < 2 * n + 2; i++) {
    const p = g.players[Math.min(g.seat, n - 1)];
    if (g.opts.order === 'snake') { // 1 2 3 3 2 1 1 2 3 …
      g.seat = Math.min(g.seat, n - 1);
      if (g.dir === 1) { if (g.seat >= n - 1) g.dir = -1; else g.seat++; } else if (g.seat <= 0) g.dir = 1; else g.seat--;
    } else g.seat = (g.seat + 1) % n;
    if (pool.includes(p)) return p.id;
  }
  return pool[0].id;
}
function dealSpectra(g) {
  const key = s => s.join('|'), out = [];
  while (out.length < 2) {
    let left = SPECTRA.filter(s => !g.used.includes(key(s)));
    if (!left.length) { g.used = out.map(key); left = SPECTRA.filter(s => !g.used.includes(key(s))); } // all shown: start again
    const s = left[Math.floor(Math.random() * left.length)]; g.used.push(key(s)); out.push(s);
  }
  return out;
}
function deal(g, not) {
  Object.assign(g, blank(), { phase: 'cluing', giver: nextGiver(g, not), options: dealSpectra(g), target: Math.floor(Math.random() * 101) });
  g.turns[g.giver] = (g.turns[g.giver] || 0) + 1;
}
function start(g) { g.round++; deal(g); }
// the round can't go on (too few people): nobody scores, and the host starts the next one when there are enough again
function abandon(g) { Object.assign(g, blank(), { phase: 'scores' }); g.round--; }
function reveal(g, now) {
  const counted = {}, missed = [];
  for (const [id, x] of Object.entries(g.guesses)) if (x.locked || x.moved) counted[id] = x.pos; else missed.push(id); // never touched: sits the round out
  g.history.push({ round: g.round, giver: g.giver, spectrum: g.spectrum, clue: g.clue, target: g.target, guesses: counted, missed, scores: score(counted, g.target) });
  Object.assign(g, blank(), { phase: 'scores' });
  if (done(g)) g.phase = 'over'; else autoNext(g, now);
}
const autoNext = (g, now) => { g.nextAt = g.opts.auto && g.history.length && playing(g).length >= MIN ? now + NEXT_MS : null; };
const allIn = (g, now) => { const l = Object.values(g.guesses); if (!l.length) abandon(g); else if (l.every(x => x.locked)) reveal(g, now); };

// ---- dropping in and out
function join(g, me, now) {
  let p = g.players.find(x => x.id === me.id); if (p && !p.out) { p.name = me.name; return null; }
  if (p) { p.out = false; p.name = me.name; } else g.players.push(p = { id: me.id, name: me.name, out: false }); // back again: points kept
  if (g.phase === 'scores' && !g.nextAt) autoNext(g, now);
  return null; // once the clue is out, they play from the next round
}
function drop(g, id, now = Date.now()) {
  const p = g.players.find(x => x.id === id && !x.out); if (!p) return 'Not in this game';
  p.out = true;
  if (g.phase === 'setup') g.players = g.players.filter(x => x !== p);
  else if (g.phase === 'cluing') { if (playing(g).length < MIN) abandon(g); else if (g.giver === id) deal(g, id); }
  else if (g.phase === 'guessing') { if (g.guesses[id] && !g.guesses[id].locked) { delete g.guesses[id]; allIn(g, now); } } // a locked guess stays; without its clue giver the round carries on
  else if (g.phase === 'scores' && playing(g).length < MIN) g.nextAt = null;
  return null;
}

// ---- moves
const position = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null;
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const HOST = ['opts', 'auto', 'start', 'next', 'skip', 'drop', 'end', 'again'];
function act(g, me, b, host, now = Date.now()) {
  if (HOST.includes(b.move) && !host) return 'Only hosts can do that';
  const few = playing(g).length < MIN && `Wavelength needs at least ${MIN} players`;
  switch (b.move) {
    case 'join': return g.phase === 'over' ? 'This game is over' : join(g, me, now);
    case 'out': return drop(g, me.id, now);
    case 'drop': return drop(g, b.id, now);
    case 'opts': {
      if (g.phase !== 'setup') return 'The game has already started';
      const o = { ...g.opts };
      if (['clues', 'points', 'endless'].includes(b.goal)) o.goal = b.goal;
      if (whole(b.clues, 1, 20)) o.clues = b.clues;
      if ([30, 45, 60].includes(b.points)) o.points = b.points;
      if (['round', 'snake', 'random'].includes(b.order)) o.order = b.order;
      if (o.goal === 'clues') o.order = 'round'; else if (o.goal === 'points') o.order = 'snake'; // as in the bot: only endless has a choice
      if (b.timer !== undefined) o.timer = !!b.timer;
      if (b.auto !== undefined) o.auto = !!b.auto;
      g.opts = o; return null;
    }
    case 'auto': g.opts.auto = !!b.on; if (g.phase === 'scores') autoNext(g, now); return null;
    case 'start': if (g.phase !== 'setup') return 'The game has already started'; if (few) return few; start(g); return null;
    case 'next':
      if (g.phase !== 'scores') return 'The round isn\'t over yet';
      if (done(g)) { g.phase = 'over'; g.nextAt = null; return null; } // the last one who owed a clue dropped out
      if (few) return few; start(g); return null;
    case 'skip': if (g.phase !== 'cluing') return 'Nobody is giving a clue right now'; deal(g, g.giver); return null; // the turn still counts
    case 'end': if (g.phase === 'over') return 'This game is over'; Object.assign(g, blank(), { phase: 'over' }); return null; // a round under way isn't scored
    case 'again': if (g.phase !== 'over') return 'This game isn\'t over yet'; { const n = create(g); for (const k of Object.keys(g)) delete g[k]; Object.assign(g, n); } return null;
    case 'pick':
      if (g.phase !== 'cluing' || g.giver !== me.id) return 'Only the clue giver can do that';
      if (g.spectrum) return 'You\'ve already picked'; if (b.i !== 0 && b.i !== 1) return 'Pick one of the two';
      g.spectrum = g.options[b.i]; return null;
    case 'clue': {
      if (g.phase !== 'cluing' || g.giver !== me.id) return 'Only the clue giver can do that';
      if (!g.spectrum) return 'Pick a spectrum first';
      const c = String(b.clue || '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, CLUE_LEN); if (!c) return 'Type a clue';
      g.clue = c; g.phase = 'guessing'; g.guesses = {};
      for (const p of playing(g)) if (p.id !== g.giver) g.guesses[p.id] = { pos: 50, moved: false, locked: false };
      g.endsAt = g.opts.timer ? now + GUESS_MS : null; return null;
    }
    case 'move': case 'lock': {
      const x = g.phase === 'guessing' && has(g, me.id) && Object.hasOwn(g.guesses, me.id) && g.guesses[me.id]; if (!x) return 'You\'re not guessing right now';
      if (x.locked) return 'You\'re already locked in';
      const p = position(b.pos); if (p === null && (b.move === 'move' || b.pos !== undefined)) return 'Bad position';
      if (p !== null) { x.pos = p; x.moved = true; }
      if (b.move === 'lock') { x.locked = true; allIn(g, now); }
      return null;
    }
    default: return 'Unknown move';
  }
}
const due = g => g.phase === 'guessing' ? g.endsAt : g.phase === 'scores' ? g.nextAt : null;
// returns whether anything changed
function tick(g, now = Date.now()) {
  const t = due(g); if (!t || t > now) return false;
  if (g.phase === 'guessing') reveal(g, now); else { g.nextAt = null; if (done(g)) g.phase = 'over'; else if (playing(g).length >= MIN) start(g); }
  return true;
}

// ---- who sees what
function view(g) {
  const tot = totals(g), open = g.phase === 'guessing', last = g.history.at(-1) || null, over = g.phase === 'over';
  const inIt = g.players.filter(p => !p.out || Object.hasOwn(tot, p.id));
  return {
    status: g.phase === 'setup' ? 'recruiting' : over ? 'finished' : 'playing', match: String(g.match), cancelled: over && !g.history.length,
    players: inIt.map((p, i) => ({ id: p.id, name: p.name, order: i + 1 })),
    active: g.phase === 'cluing' ? [g.giver] : open ? Object.keys(g.guesses).filter(id => !g.guesses[id].locked) : [],
    result: over ? inIt.map(p => ({ id: p.id, name: p.name, score: tot[p.id] || 0, rank: 1 + inIt.filter(q => (tot[q.id] || 0) > (tot[p.id] || 0)).length })) : null,
    wl: { phase: g.phase, round: g.round, opts: g.opts, giver: g.giver, out: g.players.filter(p => p.out).map(p => p.id), min: MIN,
      spectrum: open ? g.spectrum : null, clue: open ? g.clue : '', guessers: Object.keys(g.guesses), locked: Object.keys(g.guesses).filter(id => g.guesses[id].locked),
      endsAt: g.endsAt, nextAt: g.nextAt, totals: tot, turns: g.turns, last },
  };
}
const stream = g => g.phase === 'cluing' && g.spectrum ? { spectrum: g.spectrum, target: g.target } : null;
function mine(g, id) {
  if (g.giver === id && has(g, id)) {
    if (g.phase === 'cluing') return { giver: true, options: g.options, spectrum: g.spectrum, target: g.spectrum ? g.target : null };
    if (g.phase === 'guessing') return { giver: true, target: g.target, guesses: g.guesses };
  }
  return g.phase === 'guessing' && Object.hasOwn(g.guesses, id) ? { giver: false, ...g.guesses[id] } : null;
}

module.exports = { MIN, GUESS_MS, NEXT_MS, create, act, drop, due, tick, view, stream, mine, score, totals };
