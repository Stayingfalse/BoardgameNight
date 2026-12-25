// Just One: a co-op word game. One player guesses; the others each write a one-word clue in secret, clues that match cancel, the guesser sees the rest.
// The page: assets/game-justone.js; the guide: docs/GAMES.md. The guesser reads `data` too, so the word and the clues only go to `mine` and `stream`.
'use strict';
const { game, text, playing, inIt, draw, winners } = require('./_kit');
const WORDS = require('./justone-words');
const MIN = 3, TURN_MS = 60e3, CHECK_MS = 60e3, MORE_MS = 15e3, RESULT_MS = 3800, WIN = { 13: 8, 7: 4 }, CLUE = 24, GUESS = 40;

// ---- comparing words: case, accents, punctuation and simple plurals don't count
const norm = s => String(s).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const many = (a, b) => a.length > 2 && (b === a + 's' || /(s|x|z|ch|sh|o)$/.test(a) && b === a + 'es' || /y$/.test(a) && b === a.slice(0, -1) + 'ies' || /fe?$/.test(a) && b === a.replace(/fe?$/, 'ves')); // b is a's plural
const same = (x, y) => { const a = norm(x), b = norm(y); return !!a && (a === b || many(a, b) || many(b, a)); };
// the mystery word itself, or a clue with it inside. A very short word turns up in others by chance ("ant" in "giant"): only as a hyphenated part
const gives = (clue, word) => same(clue, word) || (norm(word).length > 3 ? norm(clue).includes(norm(word)) : clue.split(/[^\p{L}\p{N}]+/u).some(x => same(x, word)));
const bare = s => s.replace(/^\s*(the|an?)\s+/i, '');
const right = (guess, word) => same(guess, word) || same(bare(guess), word);
// typing slips between two words (a swapped pair counts as one)
function slips(x, y) {
  const a = norm(bare(x)), b = norm(y), d = [];
  for (let i = 0; i <= a.length; i++) { d[i] = [i]; for (let j = 1; j <= b.length; j++) d[i][j] = !i ? j : Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? d[i - 2][j - 2] + 1 : 99); }
  return d[a.length][b.length];
}
const near = (guess, word) => slips(guess, word) <= (norm(word).length > 7 ? 2 : 1);

// ---- the deck, worked out from what happened, so a guess accepted afterwards puts things right by itself
// right: a point. wrong: this card and the next one, or a won card if it was the last. pass / none (no clue left to show): just this card.
function tally(g) {
  let won = 0, lost = 0, left = g.total;
  for (const r of g.log) { left--; if (r.outcome === 'right') won++; else { lost++; if (r.outcome === 'wrong') { if (left) { left--; lost++; } else if (won) { won--; lost++; } } } }
  return { won, lost, left };
}

// what a wrong guess took besides its own card: the next one, a won one, or nothing
const also = g => { if (g.found.outcome !== 'wrong') return ''; const b = tally({ total: g.total, log: g.log.slice(0, -1) }); return b.left > 1 ? 'next' : b.won ? 'won' : ''; };

// ---- a round. phase: pick (a number) | write | check | guess | result, or wait (too few people)
const blank = () => ({ card: null, gone: [], no: null, givers: [], need: 1, clues: {}, list: [], at: null, ready: false, found: null, endsAt: null });
const word = g => g.card[g.no - 1], few = g => playing(g).length < MIN;
const writes = g => g.givers.filter(id => inIt(g, id) && !g.clues[id]), giver = (g, me) => g.givers.includes(me.id); // writes: who still has to
function deal(g) { // a new card for the next guesser. The order runs over everyone who has ever joined, so people dropping in and out don't shift it
  Object.assign(g, blank()); if (few(g)) { g.phase = 'wait'; g.guesser = null; return; }
  const n = g.players.length; do g.seat = (g.seat + 1) % n; while (g.players[g.seat].out);
  Object.assign(g, { phase: 'pick', guesser: g.players[g.seat].id, card: draw(g, 'words', WORDS, 5) });
}
// everyone has written: strike the matches, and give the overlay time to turn the cards over before the guesser may look
function check(g, now) {
  const l = []; for (const id of g.givers) (g.clues[id] || []).forEach((w, k) => l.push({ k: id + '-' + k, by: id, w, on: true, why: '', to: null, hand: false }));
  if (!l.length) return deal(g); // nobody wrote anything: the card is dropped, no harm done
  l.forEach((c, i) => { if (gives(c.w, word(g))) Object.assign(c, { on: false, why: 'word' }); else { const j = l.findIndex((x, n) => n !== i && x.why !== 'word' && same(x.w, c.w)); if (j >= 0) Object.assign(c, { on: false, why: 'same', to: j < i && l[j].to !== null ? l[j].to : Math.min(i, j) }); } });
  const groups = new Set(l.filter(c => c.why === 'same').map(c => c.to)).size;
  Object.assign(g, { phase: 'check', list: l, at: now, showAt: now + 2000 + l.length * 550 + groups * 1000, ready: false, endsAt: now + CHECK_MS });
}
function show(g, now) {
  if (!g.list.some(c => c.on)) return settle(g, 'none', '', now); // nothing left to go on: the card is lost
  Object.assign(g, { phase: 'guess', at: now, endsAt: g.opts.timer ? now + TURN_MS : null });
}
function settle(g, outcome, guess, now) {
  const r = { word: word(g), guess, outcome, near: outcome === 'wrong' && near(guess, word(g)), guesser: g.guesser }; g.log.push(r);
  Object.assign(g, { phase: 'result', found: r, at: now, endsAt: null });
}
// showAt stays out of `data`: it gives away how many clues matched
const opened = g => g.phase === 'check' ? { word: word(g), list: g.list, showAt: g.showAt, ready: g.ready } : g.phase === 'guess' ? { word: word(g), list: g.list } : null;
const NOT = 'Only the clue givers can do that', LATE = 'Too late for that';
const step = (g, now) => { if (g.phase !== 'result') return 'The round isn\'t over yet'; if (now < g.at + RESULT_MS) return 'Hang on, the answer is still coming up'; if (!tally(g).left) { g.phase = 'over'; g.endsAt = null; } else deal(g); };
// one clue, one word: typed text, or a sentence saying what's wrong
const oneWord = s => { const c = text(s, 80); return !norm(c) ? ['', 'Type a word'] : /\s/.test(c) ? ['', 'One word only'] : c.length > CLUE ? ['', 'That word is too long'] : [c, '']; };

module.exports = game({
  kind: 'justone', name: 'Just One', hint: 'Played here · 3–10', sort: 12, min: MIN, max: 10,
  options: [
    { key: 'cards', label: 'Cards', def: 13, values: [[13, '13 (full game)'], [7, '7 (short)']] },
    { key: 'timer', label: 'Time to write and to guess', def: false, values: [[false, 'No timer'], [true, '60 seconds']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Or they can guess along with the guesser.', def: 'all', values: [['all', 'The word and every clue'], ['none', 'Only what the guesser sees']] },
  ],
  start(g) { Object.assign(g, { total: g.opts.cards, log: [], seat: Math.floor(Math.random() * g.players.length), guesser: null, showAt: null }); deal(g); },
  moves: {
    number(g, me, b, now) {
      if (g.phase !== 'pick' || g.guesser !== me.id) return 'Only the guesser picks the number'; if (![1, 2, 3, 4, 5].includes(b.n)) return 'Pick a number from 1 to 5'; if (g.gone.includes(b.n)) return 'They didn\'t know that one';
      const l = playing(g).map(p => p.id).filter(id => id !== me.id); // three players: two clues each
      Object.assign(g, { phase: 'write', no: b.n, givers: l, need: l.length < 3 ? 2 : 1, clues: {}, endsAt: g.opts.timer ? now + TURN_MS : null });
    },
    unknown(g, me) { // the clue givers don't know the word: back to the guesser for another number
      if (g.phase !== 'write' || !giver(g, me)) return NOT; const gone = [...g.gone, g.no]; if (gone.length > 4) { g.card = draw(g, 'words', WORDS, 5); gone.length = 0; }
      Object.assign(g, { phase: 'pick', gone, no: null, givers: [], clues: {}, endsAt: null });
    },
    clue(g, me, b, now) { // part: sent by the page as the time runs out, with whatever is there
      if (g.phase !== 'write' || !giver(g, me)) return NOT; const l = [];
      for (const x of [b.clue, b.clue2].slice(0, g.need)) { const [c, e] = oneWord(x); if (!e) l.push(c); else if (b.part !== true) return e; }
      if (!l.length) return 'Type a word'; if (l.length > 1 && same(l[0], l[1])) { if (b.part !== true) return 'Two different clues, please'; l.pop(); }
      g.clues[me.id] = l; if (!writes(g).length) check(g, now);
    },
    change(g, me) { if (g.phase !== 'write' || !Object.hasOwn(g.clues, me.id)) return LATE; delete g.clues[me.id]; },
    toggle(g, me, b, now) {
      if (g.phase !== 'check' || !giver(g, me)) return NOT; const c = g.list.find(x => x.k === b.k); if (!c) return 'No such clue'; if (typeof b.on !== 'boolean') return 'Cancel or keep?';
      c.on = b.on; c.hand = true; g.ready = false; g.endsAt = Math.max(g.endsAt, now + MORE_MS); // someone is still at it
    },
    show(g, me, b, now) { if (g.phase !== 'check' || !giver(g, me)) return NOT; if (now >= g.showAt) return show(g, now); g.ready = true; g.endsAt = g.showAt; },
    guess(g, me, b, now) { if (g.phase !== 'guess' || g.guesser !== me.id) return 'It\'s not your guess'; const w = text(b.guess, GUESS); if (!norm(w)) return 'Type your guess'; settle(g, right(w, word(g)) ? 'right' : 'wrong', w, now); },
    pass(g, me, b, now) { if (g.phase !== 'guess' || g.guesser !== me.id) return 'It\'s not your guess'; settle(g, 'pass', '', now); },
    accept(g, me) { if (g.phase !== 'result' || !giver(g, me)) return NOT; if (g.found.outcome !== 'wrong') return LATE; const r = g.log[g.log.length - 1]; r.outcome = 'right'; r.by = me.id; g.found = r; },
    next: (g, me, b, now) => step(g, now),
  },
  host: {
    skip(g) { if (!['pick', 'write', 'check', 'guess'].includes(g.phase)) return 'There\'s nothing to skip'; deal(g); }, // no card lost
    close(g, b, now) { if (g.phase !== 'write') return 'Nobody is writing'; if (!Object.keys(g.clues).length) return 'Nobody has written a clue yet'; check(g, now); },
    go: (g, b, now) => step(g, now), // a host who isn't playing
  },
  joined(g, p) { if (g.phase === 'wait') deal(g); else if (g.phase === 'write' && !g.givers.includes(p.id) && g.givers.length * g.need < 9) g.givers.push(p.id); }, // later than that: from the next card
  left(g, p, now) { // a clue already written stays
    if (g.phase === 'result' || g.phase === 'wait') return; if (g.guesser === p.id) return deal(g);
    if (g.phase === 'guess') return; if (few(g)) return deal(g);
    if (g.phase === 'write') { if (!g.clues[p.id]) g.givers = g.givers.filter(id => id !== p.id); if (!writes(g).length) check(g, now); }
  },
  tick(g, now) { if (g.phase === 'write') check(g, now); else if (g.phase === 'check') show(g, now); else if (g.phase === 'guess') settle(g, 'pass', '', now); else g.endsAt = null; },
  active: g => g.phase === 'pick' || g.phase === 'guess' ? [g.guesser] : g.phase === 'write' ? writes(g) : g.phase === 'check' ? g.givers : [],
  data(g) {
    const p = g.phase, l = g.list;
    return { ...tally(g), total: g.total, winAt: WIN[g.total], n: g.log.length + (p === 'result' || p === 'over' ? 0 : 1), guesser: g.guesser, gone: p === 'pick' ? g.gone : [], at: g.at, log: p === 'over' ? g.log : [],
      ...(p === 'write' ? { no: g.no, givers: g.givers, need: g.need, wrote: Object.keys(g.clues) } : {}),
      ...(p === 'check' ? { givers: g.givers, slots: l.map(c => ({ k: c.k, by: c.by })) } : {}),
      ...(p === 'guess' ? { givers: g.givers, clues: l.filter(c => c.on).map(({ k, by, w }) => ({ k, by, w })), hidden: l.filter(c => !c.on).length } : {}),
      ...(p === 'result' ? { givers: g.givers, found: g.found, also: also(g), clues: l } : {}) };
  },
  mine(g, id) {
    if (!inIt(g, id) || !g.givers.includes(id) || id === g.guesser) return null;
    return g.phase === 'write' ? { word: word(g), clues: g.clues[id] || null } : opened(g);
  },
  // viewers are in on the word; the clues themselves only once they're all in, so the cards can turn over
  stream: g => g.opts.air === 'none' ? null : g.phase === 'write' || g.phase === 'result' ? { word: word(g) } : opened(g),
  // everyone wins or nobody does. The score travels with it, so tonight's list shows it
  result: g => g.log && g.log.length ? winners(g, tally(g).won >= WIN[g.total] ? playing(g).map(p => p.id) : []) : null,
  winner: g => { const { won } = tally(g); return `${won >= WIN[g.total] ? 'win' : 'lose'} ${won}/${g.total}`; },
  extra: { norm, same, gives, right, near, tally, WORDS },
});
