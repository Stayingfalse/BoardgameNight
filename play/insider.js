// Insider: find the Master's secret word with yes/no questions, then find the player who knew it all along. A session of rounds with points.
// Page: assets/game-insider.js, words: play/insider-words.js.
// phase: word (the Master takes a word) | look (everyone looks at their card) | ask | late (time's up: did anyone just get it?)
//   | found (the Master said who got it: a few seconds to take it back, before the word comes out) | talk
//   | accuse (is it whoever guessed the word?) | cleared (no: how people voted) | suspect (who, then?) | tie | reveal | scores
// g.insider is dealt when the word is settled. It's never in data() before the reveal; viewers may know (opts.air).
'use strict';
const { game, pick, playing, inIt, player, draw, rank, hold } = require('./_kit');
const WORDS = require('./insider-words'), { GLOBAL } = require('./insider-global');
const MIN = 4, SWAPS = 2, LOOK_MS = 45e3, LOOKED_MS = 4e3, LATE_MS = 20e3, FOUND_MS = 6e3, TALK_MIN = 60e3, VOTE_MS = 45e3, CLEARED_MS = 8e3, TIE_MS = 30e3, REVEAL_MS = 13e3;
const CAUGHT = 2, AWAY = 3; // points: each of the others for catching the Insider / the Insider for getting away

// cast: ids dealt into this round, the Master too. People who join later watch until the next one.
const blank = () => ({ master: null, insider: null, word: '', swaps: 0, cast: [], looked: [], ans: null, asked: 0, guesser: null, took: 0, votes: {}, first: null, tied: [], judge: null, found: null, was: '', left: 0, closing: false, voteEnd: 0, endsAt: null });
const here = g => playing(g).filter(p => g.cast.includes(p.id)).map(p => p.id);
const suspects = g => g.cast.filter(id => id !== g.master && id !== g.guesser);
const voters = g => here(g).filter(id => g.phase === 'suspect' || id !== g.guesser);
const mastered = (g, id) => g.history.filter(r => r.master === id).length;
function totals(g) { const t = {}; for (const r of g.history) for (const id of r.cast) t[id] = (t[id] || 0) + (r.got[id] || 0); return t; }
const done = g => g.history.length > 0 && (g.opts.rounds === 'lap' ? playing(g).length > 0 && playing(g).every(p => mastered(g, p.id)) : g.opts.rounds > 0 && g.history.length >= g.opts.rounds);

const word = g => draw(g, 'words', g.opts.deck === 'global' ? GLOBAL : WORDS)[0];
// a new round, or the same one again with another Master: someone who has been Master least
function deal(g, not) {
  const l = playing(g).filter(p => p.id !== not), least = Math.min(...l.map(p => mastered(g, p.id)));
  Object.assign(g, blank(), { phase: 'word', master: pick(l.filter(p => mastered(g, p.id) === least)).id, word: word(g), cast: playing(g).map(p => p.id) });
}
const round = g => { g.round++; deal(g); };
function abandon(g, why) { Object.assign(g, blank(), { phase: 'scores', dropped: why }); g.round--; } // nobody scores, and the host starts the round again
function cards(g, now) { Object.assign(g, { phase: 'look', insider: pick(g.cast.filter(id => id !== g.master)), looked: [], endsAt: now + LOOK_MS }); }
function ask(g, now) { Object.assign(g, { phase: 'ask', asked: now, ans: null, endsAt: now + g.opts.min * 60e3 }); }
const allLooked = (g, now) => { if (here(g).every(id => id === g.master || g.looked.includes(id))) g.endsAt = Math.min(g.endsAt, now + LOOKED_MS); };
function accuse(g, now) { Object.assign(g, { phase: 'accuse', votes: {}, closing: false, voteEnd: now + VOTE_MS, endsAt: now + VOTE_MS }); allVoted(g, now); }
function suspect(g, now) { Object.assign(g, { phase: 'suspect', votes: {}, closing: false, voteEnd: now + VOTE_MS, endsAt: now + VOTE_MS }); allVoted(g, now); }
const allVoted = (g, now) => voters(g).length ? hold(g, voters(g).every(id => Object.hasOwn(g.votes, id)), now) : count(g, now); // everyone has voted: a few seconds to change your mind
function talk(g, now) { g.phase = 'talk'; g.endsAt = now + Math.max(TALK_MIN, g.took); } // as with the sand timer turned over: as long as the guessing took
function count(g, now) {
  const v = Object.values(g.votes);
  if (g.phase === 'accuse') { // of the votes given, more yes than no
    g.first = { ...g.votes }; const yes = v.filter(x => x === 'yes').length;
    if (yes * 2 > v.length) reveal(g, now, 'accuse', g.guesser); else Object.assign(g, { phase: 'cleared', votes: {}, endsAt: now + CLEARED_MS });
    return;
  }
  const s = suspects(g), n = id => v.filter(x => x === id).length, most = Math.max(...s.map(n)), top = s.filter(id => n(id) === most);
  if (top.length === 1) return reveal(g, now, 'suspect', top[0]);
  Object.assign(g, { phase: 'tie', tied: top, judge: [g.guesser, g.master].find(id => inIt(g, id)) || null, endsAt: now + TIE_MS });
  if (!g.judge) reveal(g, now, 'tie', pick(top));
}
// how: accuse | suspect | tie | time (nobody guessed the word: everybody loses)
function reveal(g, now, how, accused) {
  const caught = accused === g.insider, won = how === 'time' ? [] : caught ? here(g).filter(id => id !== g.insider) : [g.insider];
  g.found = { round: g.round, how, master: g.master, insider: g.insider, word: g.word, guesser: g.guesser, took: g.took, accused: accused || null, caught, first: g.first, votes: how === 'suspect' || how === 'tie' ? g.votes : null,
    cast: g.cast, got: Object.fromEntries(won.map(id => [id, caught ? CAUGHT : AWAY])) };
  g.phase = 'reveal'; g.endsAt = now + REVEAL_MS;
}
function settle(g) { const f = g.found; Object.assign(g, blank(), { phase: 'scores', dropped: '' }); g.history.push(f); if (done(g)) g.phase = 'over'; }
function step(g, now) { // the phase's time is up, or a host moves things along
  const p = g.phase;
  if (p === 'word') cards(g, now); else if (p === 'look') ask(g, now); else if (p === 'ask') { g.phase = 'late'; g.endsAt = now + LATE_MS; } else if (p === 'late') reveal(g, now, 'time');
  else if (p === 'found') talk(g, now); else if (p === 'talk') accuse(g, now); else if (p === 'accuse' || p === 'suspect') count(g, now); else if (p === 'cleared') suspect(g, now); else if (p === 'reveal') settle(g);
  else if (p === 'tie') { if (g.judge !== g.master && inIt(g, g.master)) { g.judge = g.master; g.endsAt = now + TIE_MS; } else reveal(g, now, 'tie', pick(g.tied)); }
  else g.endsAt = null;
}
const MASTER = 'Only the Master can do that';

module.exports = game({
  kind: 'insider', name: 'Insider', hint: 'Played here · 4–10', sort: 25, min: MIN, max: 10,
  options: [
    { key: 'min', label: 'Time to find the word', def: 5, values: [3, 4, 5].map(n => [n, n + ' minutes']) },
    { key: 'rounds', label: 'Rounds', help: 'Someone else is the Master each round.', def: 5, values: [[3, '3'], [5, '5'], [8, '8'], ['lap', 'Everyone is Master once'], [0, 'Until a host stops']] },
    { key: 'deck', label: 'Words', help: 'Global shows both names where they differ (torch / flashlight: either one counts), and swaps very British things for ones known everywhere.', def: 'base', values: [['base', 'Original'], ['global', 'Global']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'The Insider comes out at the reveal either way.', def: 'word', values: [['word', 'The secret word'], ['all', 'The word and the Insider'], ['none', 'Neither']] },
  ],
  start(g) { Object.assign(g, blank(), { round: 0, history: [], dropped: '' }); round(g); },
  moves: {
    swap(g, me) { if (g.phase !== 'word' || g.master !== me.id) return MASTER; if (g.swaps >= SWAPS) return 'No more swaps: this is your word'; g.swaps++; g.word = word(g); },
    use(g, me, b, now) { if (g.phase !== 'word' || g.master !== me.id) return MASTER; cards(g, now); },
    look(g, me, b, now) { if (g.phase !== 'look' || !g.cast.includes(me.id) || me.id === g.master) return 'Nothing to look at right now'; if (!g.looked.includes(me.id)) { g.looked.push(me.id); allLooked(g, now); } },
    answer(g, me, b) { if (g.phase !== 'ask' || g.master !== me.id) return MASTER; if (!['yes', 'no', 'dunno'].includes(b.a)) return 'Yes, no or I don\'t know?'; g.ans = { a: b.a, n: (g.ans ? g.ans.n : 0) + 1 }; },
    got(g, me, b, now) { // also just after, and during the talk, to put a slip right
      if (!['ask', 'late', 'found', 'talk'].includes(g.phase) || g.master !== me.id) return MASTER;
      if (!g.cast.includes(b.id) || b.id === g.master) return 'Who guessed it?';
      const same = g.guesser === b.id; g.guesser = b.id; if (g.phase === 'talk' || g.phase === 'found' && same) return;
      if (g.phase !== 'found') { const all = g.opts.min * 60e3; g.took = Math.max(0, Math.min(all, now - g.asked)); g.was = g.phase; g.left = g.endsAt - now; g.phase = 'found'; }
      g.endsAt = now + FOUND_MS;
    },
    back(g, me, b, now) { // misheard: the questions go on with the time that was left
      if (g.phase !== 'found' || g.master !== me.id) return MASTER;
      g.phase = g.was; g.guesser = null; g.asked = now - g.took; g.took = 0; g.endsAt = now + (g.was === 'late' ? LATE_MS : Math.max(3e3, g.left));
    },
    nobody(g, me, b, now) { if (g.phase !== 'late' || g.master !== me.id) return MASTER; reveal(g, now, 'time'); },
    go(g, me, b, now) { if (g.phase !== 'talk' || g.master !== me.id) return MASTER; accuse(g, now); },
    vote(g, me, b, now) {
      if (g.phase !== 'accuse' && g.phase !== 'suspect' || !voters(g).includes(me.id)) return 'You\'re not voting right now';
      if (g.phase === 'accuse') { if (b.v !== 'yes' && b.v !== 'no') return 'Yes or no?'; } else if (!suspects(g).includes(b.v)) return 'Pick one of the suspects'; else if (b.v === me.id) return 'You can\'t vote for yourself';
      if (g.votes[me.id] === b.v) return; g.votes[me.id] = b.v; allVoted(g, now);
    },
    decide(g, me, b, now) { if (g.phase !== 'tie' || g.judge !== me.id) return 'It\'s not your call'; if (!g.tied.includes(b.id)) return 'Pick one of them'; reveal(g, now, 'tie', b.id); },
  },
  host: {
    next(g) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; if (done(g)) { g.phase = 'over'; return; } const e = module.exports.short(g); if (e) return e; round(g); },
    master(g) { if (g.phase !== 'word') return 'The round has already started'; deal(g, g.master); },
    skip(g, b, now) { if (b.from !== g.phase) return 'That has already moved on'; if (['word', 'reveal', 'scores'].includes(g.phase)) return 'Nothing to skip'; step(g, now); },
  },
  joined(g, p) { if (g.phase === 'word' && !g.cast.includes(p.id)) g.cast.push(p.id); }, // no cards dealt yet: in at once
  left(g, p, now) {
    if (!g.cast.includes(p.id)) return;
    if (['word', 'look', 'ask', 'late'].includes(g.phase)) {
      if (g.phase === 'word' || g.phase === 'look') g.cast = g.cast.filter(id => id !== p.id); // back in the next round
      if (here(g).length < MIN) return abandon(g, 'Too few players were left.');
      if (g.phase === 'word') { if (g.master === p.id) deal(g); }
      else if (g.phase === 'look') { if (g.master === p.id) deal(g); else if (g.insider === p.id) cards(g, now); else { g.looked = g.looked.filter(id => id !== p.id); allLooked(g, now); } }
      else if (g.master === p.id) abandon(g, 'The Master left.'); else if (g.insider === p.id) abandon(g, 'The Insider left.'); // the others carry on; they can come back to the same card
    } else if (g.phase === 'accuse' || g.phase === 'suspect') { delete g.votes[p.id]; allVoted(g, now); } // from the talk on everyone stays a suspect, gone or not
    else if (g.phase === 'tie' && g.judge === p.id) { if (p.id !== g.master && inIt(g, g.master)) { g.judge = g.master; g.endsAt = now + TIE_MS; } else reveal(g, now, 'tie', pick(g.tied)); }
  },
  tick: step,
  ending(g) { if (g.phase === 'reveal') settle(g); else Object.assign(g, blank()); }, // a round under way isn't scored
  active: g => ({ word: [g.master], look: here(g).filter(id => id !== g.master && !g.looked.includes(id)), ask: [g.master], late: [g.master], tie: [g.judge] })[g.phase] || (g.phase === 'accuse' || g.phase === 'suspect' ? voters(g).filter(id => !Object.hasOwn(g.votes, id)) : []),
  data(g) {
    const after = ['talk', 'accuse', 'cleared', 'suspect', 'tie'].includes(g.phase); // the word is out
    return { round: g.round, master: g.master, cast: g.cast, looked: g.looked, ans: g.phase === 'ask' ? g.ans : null, word: after ? g.word : '', guesser: g.guesser, took: g.took, closing: !!g.closing, voted: Object.keys(g.votes),
      suspects: g.phase === 'suspect' ? suspects(g) : [], first: g.phase === 'cleared' ? g.first : null, votes: g.phase === 'tie' ? g.votes : null, tied: g.tied, judge: g.judge,
      found: g.found, last: g.phase === 'scores' && !g.dropped ? g.history.at(-1) || null : null, dropped: g.dropped, totals: totals(g),
      rounds: g.phase === 'over' ? g.history.map(({ word, insider, how, caught }) => ({ word, insider, how, caught })) : null };
  },
  // what viewers know (opts.air)
  stream(g) {
    const word = ['word', 'look', 'ask', 'late', 'found'].includes(g.phase), all = g.opts.air === 'all' && !!g.insider && !['reveal', 'scores'].includes(g.phase);
    return g.opts.air === 'none' || !word && !all ? null : { ...(word ? { word: g.word } : {}), ...(all ? { insider: g.insider } : {}) };
  },
  mine(g, id) {
    if (!inIt(g, id) || !g.cast.includes(id)) return null;
    if (id === g.master && ['word', 'look', 'ask', 'late', 'found'].includes(g.phase)) return { role: 'master', word: g.word, swaps: SWAPS - g.swaps };
    if (g.phase === 'word' || g.phase === 'reveal' || g.phase === 'scores' || g.phase === 'over') return null;
    const role = id === g.master ? 'master' : id === g.insider ? 'insider' : 'common', vote = g.votes[id];
    return { role, ...(role === 'insider' ? { word: g.word } : {}), ...(vote ? { vote } : {}) };
  },
  result: g => g.history && g.history.length ? rank(g, totals(g)).map(r => r.score ? r : { ...r, rank: 2 }) : null, // no points, no win
  extra: { totals },
});
