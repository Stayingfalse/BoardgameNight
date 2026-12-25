// A Fake Artist Goes to New York: everyone draws one line at a time on the same paper, and one of them has no idea what it's a picture of.
// Page: assets/game-fakeartist.js. Lines are kept as text, 4 characters a point (see enc), as the whole picture goes out with every update.
'use strict';
const { game, pick, text, playing, inIt, draw, rank } = require('./_kit');
const WORDS = require('./fakeartist-words');
const W = 1000, H = 750, LIVE_MAX = 600, LINE_MAX = 150, TINY = 30, COLOURS = 10, PICS = 6, LAPS = 2;
const TOPIC_MS = 120e3, LOOK_MS = 25e3, VOTE_MS = 150e3, COUNT_MS = 7e3, UNMASK_MS = 8e3, GUESS_MS = 90e3, JUDGE_MS = 40e3, NEXT_MS = 15e3, LAST_MS = 14e3;

// ---- lines. A point is x (0-1000) and y (0-750) in two base-36 digits each
const enc = l => l.map(n => n.toString(36).padStart(2, '0')).join('');
const dec = s => (s.match(/../g) || []).map(x => parseInt(x, 36));
// what a page sent, as whole numbers [x, y, x, y…], or null when any of it is wrong
function points(l, max) {
  if (!Array.isArray(l) || l.length % 2 || l.length > max * 2) return null;
  for (let i = 0; i < l.length; i++) if (typeof l[i] !== 'number' || !(l[i] >= 0 && l[i] <= (i % 2 ? H : W))) return null;
  return l.map(Math.round);
}
function tiny(l) { const x = l.filter((_, i) => !(i % 2)), y = l.filter((_, i) => i % 2); return !l.length || Math.hypot(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) < TINY; }
// fewer points, same shape (Douglas-Peucker), as rough as it takes to get down to LINE_MAX
function thin(l, max = LINE_MAX) {
  for (let tol = 1; ; tol *= 1.4) {
    const n = l.length / 2, keep = new Set([0, n - 1]), todo = [[0, n - 1]];
    while (todo.length) {
      const [a, b] = todo.pop(), ax = l[a * 2], ay = l[a * 2 + 1], dx = l[b * 2] - ax, dy = l[b * 2 + 1] - ay, len = dx * dx + dy * dy; let far = tol, at = -1;
      for (let i = a + 1; i < b; i++) { const px = l[i * 2] - ax, py = l[i * 2 + 1] - ay, t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0, d = Math.hypot(px - t * dx, py - t * dy); if (d > far) { far = d; at = i; } }
      if (at > 0) { keep.add(at); todo.push([a, at], [at, b]); }
    }
    if (keep.size <= max) return [...keep].sort((a, b) => a - b).flatMap(i => [l[i * 2], l[i * 2 + 1]]);
  }
}

// ---- the fake artist's guess: capitals, accents, "a"/"the", plurals and spaces don't matter, nor one slip in a long word
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f'’]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(a|an|the|some)\s+(?=.)/, '')
  .split(' ').map(w => w.length > 4 && /ies$/.test(w) ? w.slice(0, -3) + 'y' : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w).map(w => w.length > 3 ? w.replace(/(x|s|z|ch|sh)e$/, '$1') : w).join('');
function oneSlip(a, b) { // one letter missing, extra, different, or two swapped
  if (Math.abs(a.length - b.length) > 1) return false; let i = 0; while (i < a.length && a[i] === b[i]) i++; const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x === y.slice(1) || x.slice(1) === y || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const same = (guess, words) => { const q = plain(guess); return !!q && words.some(w => { const p = plain(w); return p === q || (p.length > 6 && oneSlip(p, q)); }); };

// ---- rounds. phase: topic (the Question Master writes) | look (at the word) | draw | vote | count (the votes) | unmask | guess | judge (close enough?) | scores
const blank = () => ({ qm: null, idea: null, cat: '', words: [], art: [], fake: null, ready: [], queue: [], turn: 0, strokes: [], pen: { p: '' }, votes: {}, tally: null, caught: false, guess: '', oks: {}, endsAt: null });
const limit = (g, now, ms) => g.opts.timer ? now + ms : null;
const wait = 'It\'s not your turn to do that';
function paint(g) { for (const id of Object.keys(g.col)) if (!inIt(g, id)) delete g.col[id]; // everyone keeps their colour for as long as they play
  for (const p of playing(g)) if (g.col[p.id] === undefined) { const used = Object.values(g.col); let i = 0; while (used.includes(i) && i < COLOURS) i++; g.col[p.id] = i % COLOURS; } }
function round(g, now) {
  Object.assign(g, blank()); g.last = null; g.round++; paint(g);
  const n = g.players.length; do g.seat = (g.seat + 1) % n; while (g.players[g.seat].out); // the seat after last time's: Question Master, or first to draw
  if (g.opts.words !== 'qm') return deal(g, now, draw(g, 'words', WORDS)[0]);
  g.qm = g.players[g.seat].id; g.phase = 'topic'; g.endsAt = limit(g, now, TOPIC_MS);
}
function deal(g, now, [cat, ...words]) {
  const l = [...g.players.slice(g.seat), ...g.players.slice(0, g.seat)].filter(p => !p.out && p.id !== g.qm).map(p => p.id);
  Object.assign(g, { phase: 'look', cat, words, art: l, fake: pick(l), queue: Array.from({ length: LAPS }, () => l).flat(), endsAt: now + LOOK_MS, idea: null });
}
function turn(g, now) { g.pen.p = ''; g.turn++; if (!g.queue.length) { g.phase = 'vote'; g.votes = {}; g.endsAt = limit(g, now, VOTE_MS); return; } g.phase = 'draw'; g.endsAt = g.opts.timer ? now + g.opts.timer * 1e3 : null; }
function line(g, l, now) { const by = g.queue.shift(); if (!tiny(l)) g.strokes.push({ by, c: g.col[by], p: enc(thin(l)) }); turn(g, now); }
function count(g, now) {
  const n = {}; for (const id of Object.values(g.votes)) n[id] = (n[id] || 0) + 1;
  const top = Math.max(0, ...Object.values(n)), most = Object.keys(n).filter(id => n[id] === top);
  g.tally = { votes: g.votes, accused: most.length === 1 ? most[0] : null }; g.caught = g.tally.accused === g.fake; // level at the top: the fake gets away
  g.phase = 'count'; g.endsAt = now + COUNT_MS;
}
const judges = g => g.qm && inIt(g, g.qm) ? [g.qm] : g.art.filter(id => id !== g.fake && inIt(g, id));
function verdict(g, now, end) { // enough said to decide? A tie doesn't count
  const l = judges(g), yes = l.filter(id => g.oks[id] === true).length, no = l.filter(id => g.oks[id] === false).length;
  if (yes * 2 > l.length) settle(g, now, true); else if (end || no * 2 >= l.length) settle(g, now, false);
}
function settle(g, now, right) { // right: the fake artist knew the word. Two points for the fake (and the Question Master), or one for each real artist
  const win = !g.caught || right, got = {};
  if (win) { got[g.fake] = 2; if (g.qm && inIt(g, g.qm)) got[g.qm] = 2; } else for (const id of g.art) if (id !== g.fake && inIt(g, id)) got[id] = 1;
  for (const [id, n] of Object.entries(got)) g.pts[id] = (g.pts[id] || 0) + n;
  g.played++; g.last = { round: g.round, cat: g.cat, word: g.words[0], fake: g.fake, qm: g.qm, caught: g.caught, guess: g.guess, right, got };
  g.pics.push({ cat: g.cat, word: g.words[0], fake: g.fake, win, strokes: g.strokes.map(({ c, p }) => ({ c, p })) }); if (g.pics.length > PICS) g.pics.shift();
  g.phase = 'scores'; g.endsAt = done(g) ? now + LAST_MS : autoNext(g, now);
}
const done = g => g.played > 0 && (g.opts.goal === 'points' ? Object.values(g.pts).some(n => n >= 5) : g.opts.goal === 'rounds' && g.played >= g.opts.rounds);
const autoNext = (g, now) => g.opts.auto && g.played && !module.exports.short(g) ? now + NEXT_MS : null;
// the round can't go on: nobody scores. A host starts the next one when there are enough people again
function drop(g, now, why, who) { const { strokes, art, cat } = g; Object.assign(g, blank(), { phase: 'scores', strokes, art, cat, last: { none: why, who } }); g.round--; g.endsAt = autoNext(g, now); }
// time's up, or a host moves things along
function onward(g, now) {
  if (g.phase === 'topic') deal(g, now, draw(g, 'words', WORDS)[0]); // the site finds a word
  else if (g.phase === 'look') turn(g, now);
  else if (g.phase === 'draw') line(g, dec(g.pen.p), now); // what's there counts
  else if (g.phase === 'vote') count(g, now);
  else if (g.phase === 'count') { g.phase = 'unmask'; g.endsAt = now + UNMASK_MS; }
  else if (g.phase === 'unmask') { if (g.caught && inIt(g, g.fake)) { g.phase = 'guess'; g.endsAt = limit(g, now, GUESS_MS); } else settle(g, now, false); }
  else if (g.phase === 'guess') settle(g, now, false);
  else if (g.phase === 'judge') verdict(g, now, true);
  else if (done(g)) { g.phase = 'over'; g.endsAt = null; } else if (!module.exports.short(g)) round(g, now); else g.endsAt = null;
}
const voteIn = (g, now) => { if (g.art.every(id => g.votes[id])) count(g, now); };
const myInk = (g, me, b) => g.phase === 'draw' && g.queue[0] === me.id && b.turn === g.turn;
const SECRET = ['look', 'draw', 'vote', 'count', 'unmask', 'guess']; // the word is on people's own pages, and for viewers

module.exports = game({
  kind: 'fakeartist', name: 'A Fake Artist Goes to New York', hint: 'Played here · 4–10', sort: 38, min: 4, max: 10,
  options: [
    { key: 'words', label: 'The word', help: 'With a Question Master, one player each round sets it instead of drawing, and is on the fake artist\'s side.', def: 'site', values: [['site', 'The site sets it'], ['qm', 'A Question Master sets it']] },
    { key: 'goal', label: 'The game ends', def: 'points', values: [['points', 'At 5 points'], ['rounds', 'After X rounds'], ['endless', 'When a host ends it']] },
    { key: 'rounds', label: 'Rounds', def: 5, values: [1, 3, 5, 8, 10].map(n => [n, String(n)]), when: o => o.goal === 'rounds' },
    { key: 'timer', label: 'Time for each line', def: 60, values: [[0, 'No timer'], [30, '30 seconds'], [60, '60 seconds']] },
    { key: 'auto', label: 'Next round', def: false, values: [[false, 'A host starts it'], [true, 'Starts by itself']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'The fake artist comes out after the vote either way.', def: 'word', values: [['word', 'The word'], ['all', 'The word and the fake'], ['none', 'Neither']] },
  ],
  start(g, now) { Object.assign(g, { round: 0, played: 0, pts: {}, pics: [], col: {}, seat: Math.floor(Math.random() * g.players.length), last: null }); round(g, now); },
  moves: {
    idea(g, me) { if (g.phase !== 'topic' || g.qm !== me.id) return wait; g.idea = draw(g, 'words', WORDS)[0].slice(0, 2); },
    topic(g, me, b, now) {
      if (g.phase !== 'topic' || g.qm !== me.id) return wait; const cat = text(b.cat, 30), word = text(b.word, 30); if (!cat || !word) return 'Type a category and a word';
      if (!plain(word)) return 'Type a word with letters in it'; if (plain(cat).includes(plain(word))) return 'That category gives the word away';
      deal(g, now, WORDS.find(w => w[1] === word) ? [cat, ...WORDS.find(w => w[1] === word).slice(1)] : [cat, word]);
    },
    ready(g, me, b, now) { if (g.phase !== 'look' || !g.art.includes(me.id)) return wait; if (!g.ready.includes(me.id)) g.ready.push(me.id); if (g.art.every(id => g.ready.includes(id))) turn(g, now); },
    // pen.p is the line while it's being drawn. The server only asks for data after ordinary moves, so data hands out this very object, and it's changed
    // in place: a page that loads half-way through a line gets what's there. ink: points from place `at` on (0 with none: undone). One that comes too late is dropped without a fuss
    ink(g, me, b) {
      if (!myInk(g, me, b)) return; const l = points(b.pts, LIVE_MAX), n = g.pen.p.length / 4; if (!l || !Number.isInteger(b.at) || b.at < 0 || b.at + l.length / 2 > LIVE_MAX) return 'That line didn\'t work';
      if (b.at <= n) g.pen.p = g.pen.p.slice(0, b.at * 4) + enc(l);
    },
    line(g, me, b, now) { if (!myInk(g, me, b)) return 'It\'s not your turn to draw'; const l = points(b.pts, LIVE_MAX); if (!l) return 'That line didn\'t work'; if (tiny(l)) return 'Draw a line, not just a dot'; line(g, l, now); },
    vote(g, me, b, now) { if (g.phase !== 'vote' || !g.art.includes(me.id)) return wait; if (typeof b.id !== 'string' || !g.art.includes(b.id)) return 'Pick one of the artists'; if (b.id === me.id) return 'You can\'t vote for yourself'; g.votes[me.id] = b.id; voteIn(g, now); },
    guess(g, me, b, now) { if (g.phase !== 'guess' || g.fake !== me.id) return wait; const s = text(b.guess, 40); if (!s) return 'Type your guess'; g.guess = s; if (same(s, g.words)) return settle(g, now, true); g.phase = 'judge'; g.oks = {}; g.endsAt = now + JUDGE_MS; },
    judge(g, me, b, now) { if (g.phase !== 'judge' || !judges(g).includes(me.id)) return wait; if (typeof b.ok !== 'boolean') return 'Yes or no?'; g.oks[me.id] = b.ok; verdict(g, now); },
  },
  host: {
    next(g, b, now) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; const e = !done(g) && module.exports.short(g); if (e) return e; onward(g, now); },
    skip(g, b, now) { if (g.phase === 'scores') return 'The round is over'; if (b.was !== undefined && b.was !== g.phase + g.turn) return 'That has moved on already'; onward(g, now); },
    redeal(g, b, now) { if (!['topic', 'look', 'draw', 'vote'].includes(g.phase)) return 'It\'s too late for that'; const e = module.exports.short(g); if (e) return e; g.round--; g.seat = (g.seat + g.players.length - 1) % g.players.length; round(g, now); }, // the same Question Master
    auto(g, b, now) { g.opts.auto = !!b.on; if (g.phase === 'scores' && !done(g)) g.endsAt = autoNext(g, now); },
  },
  tick: onward,
  joined(g, p, now) { if (g.phase === 'scores' && !g.endsAt) g.endsAt = autoNext(g, now); }, // everyone else waits for the next round
  left(g, p, now) {
    const id = p.id;
    if (g.phase === 'scores') { if (!done(g) && module.exports.short(g)) g.endsAt = null; return; }
    if (g.phase === 'topic') { if (module.exports.short(g)) drop(g, now, 'few'); else if (g.qm === id) { g.round--; round(g, now); } return; }
    if (g.phase === 'judge') { if (id === g.fake) return; delete g.oks[id]; return verdict(g, now); }
    if (g.phase === 'guess') { if (id === g.fake) settle(g, now, false); return; } // caught, and gone without a guess
    if (g.phase === 'count' || g.phase === 'unmask' || !g.art.includes(id)) return; // the votes are in: it plays out
    if (id === g.fake) return drop(g, now, 'fake', id);
    const mine = g.queue[0] === id; for (const k of ['art', 'ready', 'queue']) g[k] = g[k].filter(x => x !== id);
    if (g.art.length < 3) return drop(g, now, 'few');
    if (g.phase === 'look') { if (g.art.every(x => g.ready.includes(x))) turn(g, now); }
    else if (g.phase === 'draw') { if (mine) turn(g, now); }
    else { delete g.votes[id]; for (const v of Object.keys(g.votes)) if (g.votes[v] === id) delete g.votes[v]; voteIn(g, now); } // whoever voted for them votes again
  },
  active: g => ({ topic: [g.qm], look: g.art.filter(id => !g.ready.includes(id)), draw: g.queue.slice(0, 1), vote: g.art.filter(id => !g.votes[id]), guess: [g.fake], judge: judges(g).filter(id => g.oks[id] === undefined) })[g.phase] || [],
  data(g) {
    const over = g.phase === 'over', shown = ['unmask', 'guess', 'judge'].includes(g.phase);
    return { round: g.round, totals: g.pts, col: g.col, last: g.last, ...(over ? { pics: g.pics } : {
      cat: g.cat, qm: g.qm, art: g.art, queue: g.queue, turn: g.turn, strokes: g.strokes, pen: g.pen, final: g.phase === 'scores' && done(g), ready: g.ready, voted: g.phase === 'vote' ? Object.keys(g.votes) : [],
      tally: g.tally, ...(shown ? { fake: g.fake, caught: g.caught } : {}), ...(g.phase === 'judge' ? { guess: g.guess, word: g.words[0], oks: g.oks, judges: judges(g) } : {}) }) };
  },
  // what viewers know (opts.air)
  stream: g => g.opts.air !== 'none' && SECRET.includes(g.phase) ? { word: g.words[0], ...(g.opts.air === 'all' ? { fake: g.fake } : {}) } : null,
  mine(g, id) {
    if (g.phase === 'topic') return g.qm === id && inIt(g, id) ? { qm: true, idea: g.idea } : null;
    if (!SECRET.includes(g.phase) || !inIt(g, id) || (id !== g.qm && !g.art.includes(id))) return null;
    return { ...(id === g.fake ? { fake: true } : { word: g.words[0] }), ...(id === g.qm ? { qm: true } : {}), ...(g.phase === 'vote' && g.votes[id] ? { vote: g.votes[id] } : {}) };
  },
  quiet: ['ink'], live: (g, me, b) => b.move === 'ink' && myInk(g, me, b) && b.at <= g.pen.p.length / 4 ? { by: me.id, turn: g.turn, at: b.at, p: g.pen.p.slice(b.at * 4) } : null,
  result: g => g.played ? rank(g, g.pts) : null,
  extra: { thin, enc, dec, same, points },
});
