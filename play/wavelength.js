// Wavelength, in two versions (opts.mode). 'solo': everyone for themselves, the Discord bot's rules and scoring. 'teams': close to the
// original board game: two teams, a shared dial, and the other team calls left or right. Page: assets/game-wavelength.js; design: docs/WAVELENGTH-PLAN.md.
'use strict';
const { game, pick, text, playing, inIt, player, team, draw, rank, winners } = require('./_kit');
const SPECTRA = require('./wavelength-spectra');
const GUESS_MS = 180e3, SIDE_MS = 60e3, REVEAL_MS = 9e3, NEXT_MS = 12e3, FIX_MS = 30e3, MIN_SOLO = 3;
const TEAMS = ['red', 'blue'], other = t => t === 'red' ? 'blue' : 'red', isTeams = g => g.opts.mode === 'teams';

// ---- scoring
const tier = (pos, target) => { const d = Math.abs(pos - target); return d === 0 ? 4 : d <= 5 ? 3 : d <= 10 ? 2 : d <= 20 ? 1 : 0; };
// solo. guesses: {id: position}, only the ones that count
function score(guesses, target) {
  const pos = Object.values(guesses), n = pos.length, mean = n ? pos.reduce((a, b) => a + b, 0) / n : 0;
  const avg = n ? Math.round(mean) : null, bonus = n ? tier(avg, target) : 0;
  const dev = Math.sqrt(n ? pos.reduce((a, b) => a + (b - mean) ** 2, 0) / n : 0), together = !n ? 0 : dev <= 10 ? 5 : dev <= 15 ? 3 : 0;
  const guessers = {}; let sum = 0;
  for (const [id, p] of Object.entries(guesses)) { const own = tier(p, target); sum += own; guessers[id] = { own, bonus, total: own + bonus }; }
  return { guessers, giver: { sum, together, total: sum + together }, avg, dev: Math.round(dev * 10) / 10 };
}
// teams: five equal wedges, 2 3 4 3 2, as on the board game's dial
const wedge = (pos, target) => { const d = Math.abs(pos - target); return d <= 2 ? 4 : d <= 7 ? 3 : d <= 12 ? 2 : 0; };
function totals(g) {
  const t = {}, add = (id, n) => { t[id] = (t[id] || 0) + n; };
  if (isTeams(g)) { t.red = g.first === 'red' ? 0 : 1; t.blue = g.first === 'blue' ? 0 : 1; for (const r of g.history) for (const k of TEAMS) add(k, r.got[k]); return t; } // the team that goes second starts with 1
  for (const r of g.history) { for (const [id, s] of Object.entries(r.scores.guessers)) add(id, s.total); for (const id of r.missed) add(id, 0); add(r.giver, r.scores.giver.total); }
  return t;
}
// has the game reached its goal? People who dropped out don't hold it up.
function done(g) {
  if (!g.history.length) return false;
  if (isTeams(g)) { const t = totals(g); return Math.max(t.red, t.blue) >= g.opts.to && t.red !== t.blue; } // level at the top: play on
  if (g.opts.goal === 'clues') { const l = playing(g); return l.length > 0 && l.every(p => (g.turns[p.id] || 0) >= g.opts.clues); }
  return g.opts.goal === 'points' && Object.values(totals(g)).some(n => n >= g.opts.points);
}

// ---- rounds. phase: cluing | guessing | side (teams: left or right?) | reveal | scores
const blank = () => ({ giver: null, options: [], spectrum: null, target: null, clue: '', fixed: false, tossed: null, guesses: {}, dial: 50, agreed: [], sides: {}, found: null, endsAt: null });
// The next clue giver. The order runs over everyone who has ever joined, so people dropping in and out don't shift it.
function nextGiver(g, not) {
  const n = g.players.length, all = playing(g).filter(p => p.id !== not); if (!all.length) return null;
  if (isTeams(g)) { // round the team, whoever has clued least
    const l = team(g, g.turn).filter(p => p.id !== not); return (l.sort((a, b) => (g.turns[a.id] || 0) - (g.turns[b.id] || 0))[0] || team(g, g.turn)[0]).id;
  }
  // "X clues each": only people who still owe a clue (someone who joined late catches up), unless nobody does
  const owing = g.opts.goal === 'clues' ? all.filter(p => (g.turns[p.id] || 0) < g.opts.clues) : all, pool = owing.length ? owing : all;
  const order = g.opts.goal === 'clues' ? 'round' : g.opts.goal === 'points' ? 'snake' : g.opts.order; // as in the bot: only endless has a choice
  if (order === 'random') return pick(pool).id;
  for (let i = 0; i < 2 * n + 2; i++) {
    const p = g.players[Math.min(g.seat, n - 1)];
    if (order === 'snake') { // 1 2 3 3 2 1 1 2 3 …
      g.seat = Math.min(g.seat, n - 1);
      if (g.dir === 1) { if (g.seat >= n - 1) g.dir = -1; else g.seat++; } else if (g.seat <= 0) g.dir = 1; else g.seat--;
    } else g.seat = (g.seat + 1) % n;
    if (pool.includes(p)) return p.id;
  }
  return pool[0].id;
}
function deal(g, not) {
  Object.assign(g, blank(), { phase: 'cluing', giver: nextGiver(g, not), options: draw(g, 'spectra', SPECTRA, 2), target: Math.floor(Math.random() * 101) });
  g.turns[g.giver] = (g.turns[g.giver] || 0) + 1;
}
// the clue is thrown out: nobody scores, and the same person gets a new target (someone else, if they've left)
function toss(g) {
  if (inIt(g, g.giver)) Object.assign(g, blank(), { phase: 'cluing', giver: g.giver, options: draw(g, 'spectra', SPECTRA, 2), target: Math.floor(Math.random() * 101), tossed: g.giver });
  else { const was = g.giver; deal(g, was); g.tossed = was; }
}
const round = g => { g.round++; deal(g); };
const short = g => isTeams(g) ? TEAMS.some(t => team(g, t).length < 2) : playing(g).length < MIN_SOLO;
// the round can't go on (too few people): nobody scores, and the host starts the next one when there are enough again
function abandon(g) { Object.assign(g, blank(), { phase: 'scores' }); g.round--; }
const autoNext = (g, now) => { g.endsAt = g.opts.auto && g.history.length && !short(g) ? now + NEXT_MS : null; };
function reveal(g, now) {
  const r = { round: g.round, giver: g.giver, spectrum: g.spectrum, clue: g.clue, target: g.target };
  if (isTeams(g)) {
    const pts = wedge(g.dial, g.target), votes = Object.values(g.sides), l = votes.filter(x => x === 'left').length, side = !votes.length ? null : l * 2 === votes.length ? votes[0] : l * 2 > votes.length ? 'left' : 'right'; // a tie: whoever called first
    const right = pts < 4 && !!side && (side === 'left' ? g.target < g.dial : g.target > g.dial); // no point for the others on a 4
    Object.assign(r, { team: g.turn, dial: g.dial, side, right, got: { [g.turn]: pts, [other(g.turn)]: right ? 1 : 0 } });
  } else {
    const counted = {}, missed = [];
    for (const [id, x] of Object.entries(g.guesses)) if (x.locked || x.moved) counted[id] = x.pos; else missed.push(id); // never touched: sits the round out
    Object.assign(r, { guesses: counted, missed, scores: score(counted, g.target) });
  }
  Object.assign(g, blank(), { phase: 'reveal', found: r, giver: r.giver, endsAt: now + REVEAL_MS }); // scores count once everyone has seen it
}
function settle(g, now) {
  const r = g.found; g.history.push(r); Object.assign(g, blank(), { phase: 'scores' });
  if (isTeams(g)) { const t = totals(g); if (!(r.got[r.team] === 4 && t[r.team] < t[other(r.team)])) g.turn = other(r.team); } // a 4 while still behind: the same team goes again
  if (done(g)) g.phase = 'over'; else autoNext(g, now);
}
const allIn = (g, now) => { const l = Object.values(g.guesses); if (!l.length) abandon(g); else if (l.every(x => x.locked)) reveal(g, now); };
const sidesIn = (g, now) => { if (team(g, other(g.turn)).every(p => g.sides[p.id])) reveal(g, now); };
function toSide(g, now) { if (!team(g, other(g.turn)).length) return reveal(g, now); g.phase = 'side'; g.sides = {}; g.endsAt = g.opts.timer ? now + SIDE_MS : null; }
// teams: the dial is locked when two of them agree on where it is (one is enough if there's nobody else)
const turning = g => team(g, g.turn).filter(p => p.id !== g.giver);
const agreedIn = (g, now) => { if (g.agreed && g.agreed.length && g.agreed.length >= Math.min(2, turning(g).length)) toSide(g, now); };
const position = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(100, Math.round(v))) : null;
const NO = 'You\'re not guessing right now', CG = 'Only the clue giver can do that';
const guesserOf = (g, me) => g.phase === 'guessing' && isTeams(g) && me.team === g.turn && me.id !== g.giver;

module.exports = game({
  kind: 'wavelength', name: 'Wavelength', hint: 'Played here · 3–12', sort: 10,
  min: o => o.mode === 'teams' ? 4 : MIN_SOLO, teams: o => o.mode === 'teams' ? TEAMS : null, teamMin: 2,
  options: [
    { key: 'mode', label: 'Version', def: 'solo', values: [['solo', 'Everyone for themselves'], ['teams', 'Two teams (original rules)']] },
    { key: 'to', label: 'First team to', def: 10, values: [[5, '5'], [10, '10'], [15, '15']], when: o => o.mode === 'teams' },
    { key: 'goal', label: 'The game ends', def: 'clues', values: [['clues', 'After X clues each'], ['points', 'First to X points'], ['endless', 'When a host ends it']], when: o => o.mode === 'solo' },
    { key: 'clues', label: 'Clues each', def: 2, values: [1, 2, 3, 4, 5].map(n => [n, String(n)]), when: o => o.mode === 'solo' && o.goal === 'clues' },
    { key: 'points', label: 'Points to win', def: 45, values: [30, 45, 60].map(n => [n, String(n)]), when: o => o.mode === 'solo' && o.goal === 'points' },
    { key: 'order', label: 'Clue givers', def: 'random', values: [['round', 'In turn'], ['snake', 'There and back'], ['random', 'Random']], when: o => o.mode === 'solo' && o.goal === 'endless' },
    { key: 'timer', label: 'Guessing timer', def: true, values: [[true, '3 minutes'], [false, 'No timer']] },
    { key: 'auto', label: 'Next round', def: false, values: [[false, 'A host starts it'], [true, 'Starts by itself']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Hidden again as soon as people start to guess.', def: 'target', values: [['target', 'The target during the clue'], ['none', 'No target until the reveal']] },
  ],
  start(g) { Object.assign(g, { turns: {}, seat: 0, dir: 1, round: 0, history: [], first: pick(TEAMS) }); g.turn = g.first; round(g); },
  moves: {
    pick(g, me, b) { if (g.phase !== 'cluing' || g.giver !== me.id) return CG; if (g.spectrum) return 'You\'ve already picked'; if (b.i !== 0 && b.i !== 1) return 'Pick one of the two'; g.spectrum = g.options[b.i]; },
    clue(g, me, b, now) {
      if (g.phase !== 'cluing' || g.giver !== me.id) return CG; if (!g.spectrum) return 'Pick a spectrum first';
      const c = text(b.clue, 120); if (!c) return 'Type a clue';
      g.clue = c; g.phase = 'guessing'; g.guesses = {}; g.dial = 50;
      if (!isTeams(g)) for (const p of playing(g)) if (p.id !== g.giver) g.guesses[p.id] = { pos: 50, moved: false, locked: false };
      g.endsAt = g.opts.timer ? now + GUESS_MS : null;
    },
    move: (g, me, b) => aim(g, me, b, false),
    lock: (g, me, b, now) => aim(g, me, b, true, now),
    unlock(g, me) { if (isTeams(g)) { if (!guesserOf(g, me)) return NO; g.agreed = (g.agreed || []).filter(id => id !== me.id); return; } const x = !isTeams(g) && g.phase === 'guessing' && Object.hasOwn(g.guesses, me.id) && g.guesses[me.id]; if (!x) return NO; x.locked = false; }, // changed their mind, while others are still guessing
    reword(g, me, b, now) {
      if (g.phase !== 'guessing' || g.giver !== me.id) return 'You can only fix a clue while people are guessing'; const c = text(b.clue, 120); if (!c) return 'Type a clue'; if (c === g.clue) return;
      g.clue = c; g.fixed = true; g.agreed = []; if (g.endsAt) g.endsAt = Math.max(g.endsAt, now + FIX_MS); // time to think again
    },
    toss(g, me) { if (g.phase !== 'guessing' || g.giver !== me.id) return 'You can only throw out a clue while people are guessing'; toss(g); },
    side(g, me, b, now) { if (g.phase !== 'side' || me.team === g.turn) return 'It\'s not your call'; if (b.side !== 'left' && b.side !== 'right') return 'Left or right?'; delete g.sides[me.id]; g.sides[me.id] = b.side; sidesIn(g, now); },
  },
  host: {
    next(g, b, now) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; if (done(g)) { g.phase = 'over'; return; } const e = module.exports.short(g); if (e) return e; round(g); }, // done: the last one who owed a clue dropped out
    skip(g) { if (g.phase !== 'cluing') return 'Nobody is giving a clue right now'; deal(g, g.giver); }, // nobody scores; the turn still counts
    scrap(g) { if (g.phase !== 'guessing' && g.phase !== 'side') return 'There\'s no clue to throw out'; toss(g); },
    auto(g, b, now) { g.opts.auto = !!b.on; if (g.phase === 'scores') autoNext(g, now); },
  },
  joined(g, p, now) { if (g.phase === 'scores' && !g.endsAt) autoNext(g, now); }, // once the clue is out, solo players start from the next round
  left(g, p, now) {
    if (g.phase === 'cluing') { if (short(g)) abandon(g); else if (g.giver === p.id) deal(g, p.id); }
    else if (g.phase === 'guessing' && isTeams(g)) { if (!turning(g).length) abandon(g); else { g.agreed = (g.agreed || []).filter(id => id !== p.id); agreedIn(g, now); } }
    else if (g.phase === 'side') { delete g.sides[p.id]; sidesIn(g, now); }
    else if (g.phase === 'guessing') { if (g.guesses[p.id] && !g.guesses[p.id].locked) { delete g.guesses[p.id]; allIn(g, now); } } // a locked guess stays; without its clue giver the round carries on
    else if (g.phase === 'scores' && short(g)) g.endsAt = null;
  },
  tick(g, now) {
    if (g.phase === 'guessing') { if (isTeams(g)) toSide(g, now); else reveal(g, now); } else if (g.phase === 'side') reveal(g, now); else if (g.phase === 'reveal') settle(g, now);
    else { g.endsAt = null; if (done(g)) g.phase = 'over'; else if (!short(g)) round(g); }
  },
  active: g => g.phase === 'cluing' ? [g.giver] : g.phase === 'side' ? team(g, other(g.turn)).filter(p => !g.sides[p.id]).map(p => p.id)
    : g.phase === 'guessing' ? (isTeams(g) ? team(g, g.turn).filter(p => p.id !== g.giver).map(p => p.id) : Object.keys(g.guesses).filter(id => !g.guesses[id].locked)) : [],
  data(g) {
    const open = g.phase === 'guessing' || g.phase === 'side', tm = isTeams(g);
    return { round: g.round, giver: g.giver, spectrum: open ? g.spectrum : null, clue: open ? g.clue : '', fixed: open && !!g.fixed, tossed: g.tossed || null, totals: totals(g), turns: g.turns, found: g.found, last: g.history.at(-1) || null,
      ...(tm ? { turn: g.turn, first: g.first, dial: open ? g.dial : null, sides: g.sides, agreed: g.agreed || [], need: Math.min(2, turning(g).length) } : { guessers: Object.keys(g.guesses), locked: Object.keys(g.guesses).filter(id => g.guesses[id].locked) }) };
  },
  stream: g => g.opts.air === 'target' && g.phase === 'cluing' && g.spectrum ? { spectrum: g.spectrum, target: g.target } : null,
  mine(g, id) {
    if (g.giver === id && inIt(g, id)) {
      if (g.phase === 'cluing') return { giver: true, options: g.options, spectrum: g.spectrum, target: g.spectrum ? g.target : null };
      if (g.phase === 'guessing' || g.phase === 'side') return { giver: true, target: g.target, guesses: g.guesses }; // watches the dials move
    }
    return g.phase === 'guessing' && Object.hasOwn(g.guesses, id) ? { giver: false, ...g.guesses[id] } : null;
  },
  quiet: ['move'], live: (g, me, b) => isTeams(g) && b.move === 'move' ? { dial: g.dial, by: me.id, agreed: g.agreed || [] } : null, // a team's dial is on the table for everyone
  result(g) { if (!g.history || !g.history.length) return null; const t = totals(g); return isTeams(g) ? winners(g, g.players.filter(p => t[p.team] >= t[other(p.team)]).map(p => p.id)).map(r => ({ ...r, score: t[r.team] })) : rank(g, t); },
  winner(g) { if (!isTeams(g)) return null; const t = totals(g); return t.red === t.blue ? null : t.red > t.blue ? 'red' : 'blue'; },
  extra: { score, wedge, totals },
});
function aim(g, me, b, lock, now) {
  const p = position(b.pos), bad = p === null && (!lock || b.pos !== undefined);
  if (isTeams(g)) { if (!guesserOf(g, me)) return NO; if (bad) return 'Bad position'; 
    if (p !== null && p !== g.dial) { g.dial = p; g.agreed = []; } // it moved: whoever had agreed to the old place is asked again
    if (lock) { g.agreed = [...(g.agreed || []).filter(id => id !== me.id), me.id]; agreedIn(g, now); } return;
  }
  const x = g.phase === 'guessing' && Object.hasOwn(g.guesses, me.id) && g.guesses[me.id]; if (!x) return NO;
  if (x.locked) return 'You\'re already locked in'; if (bad) return 'Bad position';
  if (p !== null) { x.pos = p; x.moved = true; }
  if (lock) { x.locked = true; allIn(g, now); }
}
