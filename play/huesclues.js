// Hues & Clues, by the Discord bot's rules: a one-word clue for one of 480 colours, everyone places a token, perhaps a second clue of up to two
// words and a second token, then 3 / 2 / 1 points by distance. Tokens are placed out of sight: the first ones are shown when all are in (a second
// token can't share a square with one), the second ones at the reveal. Page: assets/game-huesclues.js.
'use strict';
const { game, shuffle, text, playing, inIt, rank } = require('./_kit');
const ROWS = 16, COLS = 30, CELLS = ROWS * COLS, CARD = 4, SPREAD = 3; // a square is one number: row * 30 + column, from the top left
const AIM_MS = 120e3, SECOND_MS = 60e3, REVEAL_MS = 12e3, NEXT_MS = 12e3, FIX_MS = 30e3;
const rand = n => Math.floor(Math.random() * n), isCell = v => Number.isInteger(v) && v >= 0 && v < CELLS;
const far = (a, b) => Math.max(Math.abs(Math.floor(a / COLS) - Math.floor(b / COLS)), Math.abs(a % COLS - b % COLS)); // diagonals count as one
// four colours that don't look alike
function drawCard() { const l = []; while (l.length < CARD) { const c = rand(CELLS); if (l.every(x => far(x, c) >= SPREAD)) l.push(c); } return l; }

// ---- clues: 1 word, then up to 2. No basic colour names or forms of them (reddish, blues), no squares of the board (F12, 12F).
const WORDS = [1, 2];
const COLOUR = /^((red|orange|yellow|green|blue|purple|violet|indigo|pink|brown|black|white|grey|gray)(s|ish|y|ey|er|est|ness)?|redd(ish|er|est|y)|blu(ish|er|est|ey|y)|purpl(ish|y)|orang(ish|y)|whit(ish|er|est|ey|y))$/;
const SQUARE = /^([a-p]\d{1,2}|\d{1,2}[a-p])$/;
function badClue(clue, n) {
  if (!clue) return 'Type a clue';
  const words = clue.split(/[\s/_,+&]+/).filter(Boolean), flat = s => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (words.length > WORDS[n - 1]) return n === 1 ? 'Just one word for the first clue' : 'Two words at most';
  const parts = words.flatMap(w => w.split(/[-–—.]/)).map(flat), hit = parts.find(p => COLOUR.test(p));
  if (hit) return `No basic colour names: “${hit}” isn't allowed`;
  return [...parts, ...words.map(flat), flat(clue)].some(p => SQUARE.test(p)) ? 'No squares of the board in a clue' : '';
}

// ---- scoring: 3 on the colour, 2 in the frame of 3 × 3 round it, 1 touching that frame. The cue giver gets 1 for each token inside the frame.
const points = (c, target) => c === null ? 0 : [3, 2, 1][far(c, target)] || 0;
function score(tokens, target) { // tokens: {id: [square or null, …]}
  const guessers = {}; let inFrame = 0;
  for (const [id, l] of Object.entries(tokens)) { const pts = l.map(c => points(c, target)); inFrame += pts.filter(p => p >= 2).length; guessers[id] = { points: pts, total: pts.reduce((a, b) => a + b, 0) }; }
  return { guessers, giver: inFrame };
}
function totals(g) {
  if (!g.history.length) return {};
  const t = Object.fromEntries(playing(g).map(p => [p.id, 0])), add = (id, n) => { t[id] = (t[id] || 0) + n; };
  for (const r of g.history) { for (const [id, s] of Object.entries(r.scores.guessers)) add(id, s.total); add(r.giver, r.scores.giver); }
  return t;
}
// has the game reached its goal? People who dropped out don't hold it up.
function done(g) {
  if (!g.history.length) return false;
  if (g.opts.goal === 'clues') { const l = playing(g); return l.length > 0 && l.every(p => (g.turns[p.id] || 0) >= g.opts.clues); }
  return g.opts.goal === 'points' && Object.values(totals(g)).some(n => n >= g.opts.points);
}

// ---- rounds. phase: picking | guessing (n: first or second token) | followup | reveal | scores
// tokens: {id: {cells: one per finished token (null = none placed), aim: the square being lined up, gone: left the game}}
const blank = () => ({ giver: null, card: [], pick: null, fixed: false, tossed: null, clues: [], n: 1, tokens: {}, found: null, dropped: false, endsAt: null });
const target = g => g.pick === null ? null : g.card[g.pick];
const few = g => playing(g).length < 2;
// in turn, in the order shuffled at the start. With "X clues each", only people who still owe one (someone who joined late catches up).
function nextGiver(g, not) {
  const all = playing(g).filter(p => p.id !== not).map(p => p.id), owing = g.opts.goal === 'clues' ? all.filter(id => (g.turns[id] || 0) < g.opts.clues) : all, pool = owing.length ? owing : all;
  for (let i = 0; i < g.order.length; i++) { const id = g.order[g.seat % g.order.length]; g.seat = (g.seat + 1) % g.order.length; if (pool.includes(id)) return id; }
  return pool[0];
}
function deal(g, not) { Object.assign(g, blank(), { phase: 'picking', giver: nextGiver(g, not), card: drawCard() }); g.turns[g.giver] = (g.turns[g.giver] || 0) + 1; }
// the clue is thrown out: nobody scores, and the same person gets four new colours (someone else, if they've left)
function toss(g) { const was = g.giver; if (inIt(g, was)) Object.assign(g, blank(), { phase: 'picking', giver: was, card: drawCard() }); else deal(g, was); g.tossed = was; }
const round = g => { g.round++; deal(g); };
// the round can't go on (too few people): nobody scores, and the host starts the next one when there are enough again
function abandon(g) { Object.assign(g, blank(), { phase: 'scores', dropped: true }); g.round--; }
const autoNext = (g, now) => { g.endsAt = g.opts.auto && g.history.length && !few(g) ? now + NEXT_MS : null; };

const waiting = g => g.phase === 'guessing' ? Object.keys(g.tokens).filter(id => !g.tokens[id].gone && g.tokens[id].cells.length < g.n) : [];
const taken = (g, c) => g.n === 2 && Object.values(g.tokens).some(t => t.cells[0] === c); // by anyone's first token, your own too
function openGuess(g, now) { g.phase = 'guessing'; g.fixed = false; for (const t of Object.values(g.tokens)) t.aim = null; g.endsAt = g.opts.timer ? now + AIM_MS : null; }
function second(g, clue, now) { g.clues.push(clue); g.n = 2; openGuess(g, now); } // clue null: nothing more to say
// this token is done for everyone. late: time's up or a host closed it, so a square that was lined up counts, and no square is no token
function close(g, now, late) {
  for (const t of Object.values(g.tokens)) while (t.cells.length < g.n) t.cells.push(late && !t.gone && t.cells.length === g.n - 1 && t.aim !== null && !taken(g, t.aim) ? t.aim : null);
  if (g.n === 2) return reveal(g, now);
  if (Object.values(g.tokens).every(t => t.gone)) return wrapUp(g, now);
  if (!inIt(g, g.giver)) return second(g, null, now); // the cue giver left: no second clue, but the round is played out
  g.phase = 'followup'; g.endsAt = g.opts.timer ? now + SECOND_MS : null;
}
// everybody who was guessing has left: what they placed still counts
function wrapUp(g, now) { if (Object.values(g.tokens).some(t => t.cells.some(c => c !== null))) reveal(g, now); else abandon(g); }
const allIn = (g, now) => { if (!waiting(g).length) close(g, now, false); };
function reveal(g, now) {
  const tokens = {}; for (const [id, t] of Object.entries(g.tokens)) if (!t.gone || t.cells.some(c => c !== null)) tokens[id] = [t.cells[0] ?? null, t.cells[1] ?? null];
  const r = { round: g.round, giver: g.giver, target: target(g), clues: g.clues, tokens, scores: score(tokens, target(g)) };
  Object.assign(g, blank(), { phase: 'reveal', found: r, giver: r.giver, endsAt: now + REVEAL_MS }); // scores count once everyone has seen it
}
function settle(g, now) { g.history.push(g.found); Object.assign(g, blank(), { phase: 'scores' }); if (done(g)) g.phase = 'over'; else autoNext(g, now); }
const CG = 'Only the cue giver can do that';

module.exports = game({
  kind: 'huesclues', name: 'Hues & Clues', hint: 'Played here · 2–10', sort: 15, min: 2, max: 10,
  options: [
    { key: 'goal', label: 'The game ends', def: 'clues', values: [['clues', 'After X clues each'], ['points', 'First to X points'], ['endless', 'When a host ends it']] },
    { key: 'clues', label: 'Turns as cue giver', help: '2 suits up to 6 players, 1 is plenty for more', def: 2, values: [1, 2, 3].map(n => [n, String(n)]), when: o => o.goal === 'clues' },
    { key: 'points', label: 'Points to win', def: 40, values: [25, 40, 60].map(n => [n, String(n)]), when: o => o.goal === 'points' },
    { key: 'timer', label: 'Timer', def: true, values: [[true, '2 minutes a token'], [false, 'No timer']] },
    { key: 'auto', label: 'Next round', def: false, values: [[false, 'A host starts it'], [true, 'Starts by itself']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Hidden while people place their tokens.', def: 'target', values: [['target', 'The colour behind the clue'], ['none', 'No colour until the reveal']] },
  ],
  start(g) { Object.assign(g, { turns: {}, order: shuffle(playing(g).map(p => p.id)), seat: 0, round: 0, history: [] }); round(g); },
  moves: {
    pick(g, me, b) { if (g.phase !== 'picking' || g.giver !== me.id) return CG; if (!Number.isInteger(b.i) || b.i < 0 || b.i >= CARD) return 'Pick one of the four'; g.pick = b.i; }, // may change until the clue is out
    clue(g, me, b, now) {
      const n = g.phase === 'picking' ? 1 : g.phase === 'followup' ? 2 : 0; if (!n || g.giver !== me.id) return CG;
      if (g.pick === null) return 'Pick a colour first';
      const c = text(b.clue, 40), bad = badClue(c, n); if (bad) return bad;
      if (n === 2) return second(g, c, now);
      g.clues = [c]; g.n = 1; g.tokens = {}; for (const p of playing(g)) if (p.id !== g.giver) g.tokens[p.id] = { cells: [], aim: null, gone: false };
      openGuess(g, now);
    },
    nomore(g, me, b, now) { if (g.phase !== 'followup' || g.giver !== me.id) return CG; second(g, null, now); },
    reword(g, me, b, now) { // only the clue people are placing for right now
      if (g.phase !== 'guessing' || g.giver !== me.id || g.clues[g.n - 1] == null) return 'You can only fix a clue while people are placing for it';
      const c = text(b.clue, 40), bad = badClue(c, g.n); if (bad) return bad; if (c === g.clues[g.n - 1]) return;
      g.clues[g.n - 1] = c; g.fixed = true; if (g.endsAt) g.endsAt = Math.max(g.endsAt, now + FIX_MS);
    },
    toss(g, me) { if (g.phase !== 'guessing' || g.giver !== me.id) return 'You can only throw out a clue while people are placing tokens'; toss(g); },
    unlock(g, me) { const t = mineToPlace(g, me); if (typeof t === 'string') return t; if (t.cells.length < g.n) return; t.aim = t.cells.pop(); }, // changed their mind, while others are still placing
    aim(g, me, b) { const t = mineToPlace(g, me); if (typeof t === 'string') return t; if (!isCell(b.cell)) return 'That\'s not on the board'; if (t.cells.length < g.n) t.aim = b.cell; }, // one that arrives just after locking in changes nothing
    lock(g, me, b, now) {
      const t = mineToPlace(g, me); if (typeof t === 'string') return t; if (t.cells.length >= g.n) return 'You\'re already locked in';
      const c = b.cell === undefined ? t.aim : b.cell; if (!isCell(c)) return 'Pick a square first'; if (taken(g, c)) return 'There\'s already a first token on that square';
      t.cells.push(c); t.aim = null; allIn(g, now);
    },
  },
  host: {
    next(g) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; if (done(g)) { g.phase = 'over'; g.endsAt = null; return; } const e = module.exports.short(g); if (e) return e; round(g); }, // done: the last one who owed a clue dropped out
    skip(g, b, now) { // a cue giver who has gone quiet. Before the first clue the turn passes on (and still counts as theirs)
      if (g.phase === 'followup') return second(g, null, now); if (g.phase !== 'picking') return 'Nobody is giving a clue right now'; deal(g, g.giver); },
    scrap(g) { if (g.phase !== 'guessing' && g.phase !== 'followup') return 'There\'s no clue to throw out'; toss(g); },
    close(g, b, now) { if (g.phase !== 'guessing') return 'Nobody is placing a token right now'; close(g, now, true); },
    auto(g, b, now) { g.opts.auto = !!b.on; if (g.phase === 'scores') autoNext(g, now); },
  },
  joined(g, p, now) {
    if (!g.order.includes(p.id)) g.order.push(p.id);
    if (g.phase === 'scores') { if (!g.endsAt) autoNext(g, now); return; }
    if (g.phase !== 'guessing' && g.phase !== 'followup' || p.id === g.giver) return; // joining halfway: they place the tokens still to come
    if (Object.hasOwn(g.tokens, p.id)) g.tokens[p.id].gone = false; else g.tokens[p.id] = { cells: g.n === 2 || g.phase === 'followup' ? [null] : [], aim: null, gone: false };
  },
  left(g, p, now) {
    if (g.phase === 'picking') { if (few(g)) abandon(g); else if (g.giver === p.id) deal(g, p.id); }
    else if (g.phase === 'guessing' || g.phase === 'followup') { // tokens already placed stay
      if (Object.hasOwn(g.tokens, p.id)) { g.tokens[p.id].gone = true; g.tokens[p.id].aim = null; }
      if (Object.values(g.tokens).every(t => t.gone)) wrapUp(g, now);
      else if (g.phase === 'guessing') allIn(g, now); else if (g.giver === p.id) second(g, null, now);
    } else if (g.phase === 'scores' && few(g)) g.endsAt = null;
  },
  tick(g, now) {
    if (g.phase === 'guessing') close(g, now, true); else if (g.phase === 'followup') second(g, null, now); else if (g.phase === 'reveal') settle(g, now);
    else { g.endsAt = null; if (done(g)) g.phase = 'over'; else if (!few(g)) round(g); }
  },
  active: g => g.phase === 'picking' || g.phase === 'followup' ? [g.giver] : waiting(g),
  data(g) {
    const open = g.phase === 'guessing' || g.phase === 'followup', shown = g.phase === 'followup' || open && g.n === 2;
    return { round: g.round, giver: g.giver, clues: open ? g.clues : [], fixed: g.phase === 'guessing' && !!g.fixed, tossed: g.tossed || null, n: g.n, guessers: Object.keys(g.tokens).filter(id => !g.tokens[id].gone), locked: g.phase === 'guessing' ? Object.keys(g.tokens).filter(id => !g.tokens[id].gone && g.tokens[id].cells.length >= g.n) : [],
      first: shown ? Object.fromEntries(Object.entries(g.tokens).filter(([, t]) => t.cells[0] !== null).map(([id, t]) => [id, t.cells[0]])) : {}, // everyone's first tokens, once all are in
      totals: totals(g), turns: g.turns, found: g.found, last: g.history.at(-1) || null, dropped: g.dropped };
  },
  stream: g => g.opts.air === 'none' ? null : g.phase === 'picking' ? { card: g.card, pick: g.pick } : g.phase === 'followup' ? { target: target(g) } : null,
  mine(g, id) {
    if (!inIt(g, id)) return null;
    if (g.giver === id) return g.phase === 'picking' ? { giver: true, card: g.card, pick: g.pick }
      : g.phase === 'guessing' || g.phase === 'followup' ? { giver: true, target: target(g), tokens: Object.fromEntries(Object.entries(g.tokens).map(([i, t]) => [i, { cells: t.cells, aim: t.aim }])) } : null; // watches the tokens move
    return g.phase === 'guessing' && Object.hasOwn(g.tokens, id) ? { giver: false, cells: g.tokens[id].cells, aim: g.tokens[id].aim, locked: g.tokens[id].cells.length >= g.n } : null;
  },
  quiet: ['aim'],
  result: g => g.history && g.history.length ? rank(g, totals(g)) : null,
  extra: { score, points, totals, badClue, drawCard, far },
});
function mineToPlace(g, me) { return g.phase === 'guessing' && Object.hasOwn(g.tokens, me.id) ? g.tokens[me.id] : 'You\'re not placing a token right now'; }
