// Spyfall: everyone but the spy knows the place. Questions out loud, one accusation each, a unanimous vote, or the spy names the place.
// Page: assets/game-spyfall.js. Places and jobs: play/spyfall-places.js.
'use strict';
const { game, pick, shuffle, playing, draw, rank, hold } = require('./_kit');
const PLACES = require('./spyfall-places'), GLOBAL = require('./spyfall-global');
const places = g => g.opts.deck === 'global' ? GLOBAL : PLACES, names = g => places(g).map(p => p.name);
const MIN = 3, VOTE_MS = 45e3, TURN_MS = 45e3, REVEAL_MS = 11e3, STEP = .7; // STEP: seconds between votes when they're shown
const tallyMs = n => 1000 * (1.2 + n * STEP + 2.2);

// ---- a round. phase: ask (the clock runs) | vote | tally (the votes come out one by one) | final (time's up: one accusation each) | reveal | scores
// dealt: who's in this round (someone who joins late waits). left: ms on the clock while it's stopped. used: who has stopped the clock this round.
const blank = () => ({ dealt: [], spies: [], place: null, jobs: {}, asker: null, from: null, last: null, prev: null, used: {}, acc: null, final: null, left: null, found: null, closing: false, voteEnd: 0, endsAt: null });
const after = (g, id, ids) => { const l = g.players.map(p => p.id), i = l.indexOf(id); for (let k = 1; k <= l.length; k++) { const x = l[(i + k) % l.length]; if (ids.includes(x)) return x; } return null; };
function round(g, now) {
  const ids = playing(g).map(p => p.id), n = g.opts.spies === 2 && ids.length >= 8 ? 2 : 1, dealer = !g.dealer ? pick(ids) : ids.includes(g.dealer) ? g.dealer : after(g, g.dealer, ids);
  const [name] = draw(g, 'places', names(g)), place = places(g).find(p => p.name === name), spies = shuffle(ids).slice(0, n), jobs = shuffle(place.jobs);
  Object.assign(g, blank(), { phase: 'ask', dealer, dealt: ids, spies, spyCount: n, place: place.name, jobs: Object.fromEntries(ids.filter(i => !spies.includes(i)).map((id, i) => [id, jobs[i % jobs.length]])), asker: dealer, endsAt: now + g.opts.clock * 60e3 });
  g.round++; g.deal++;
}
const spy = (g, id) => g.spies.includes(id);
const voters = g => g.dealt.filter(id => id !== g.acc.who);
const passed = g => g.acc.votes && g.acc.votes.every(v => v[1]);
const found = (g, why, x) => ({ why, round: g.round, place: g.place, spies: g.spies, jobs: g.jobs, got: {}, ...x });
// why: caught | wrong (a non-spy convicted) | guessed | missed (the spy's guess) | time. Two spies win and lose together: catching one is enough.
function finish(g, now, why, x) {
  const got = {}, spiesWin = { wrong: 4, guessed: 4, time: 2 }[why];
  for (const id of g.dealt) if (spiesWin) { if (spy(g, id)) got[id] = spiesWin; } else if (!spy(g, id)) got[id] = why === 'caught' && id === x.by ? 2 : 1;
  g.found = found(g, why, { ...x, got }); g.phase = 'reveal'; g.endsAt = now + REVEAL_MS;
}
const totals = g => { const t = Object.fromEntries(playing(g).map(p => [p.id, 0])); for (const r of g.history) for (const [id, n] of Object.entries(r.got)) t[id] = (t[id] || 0) + n; return t; };
const bank = g => { g.history.push({ got: g.found.got }); g.dealer = g.spies.find(id => playing(g).some(p => p.id === id)) || after(g, g.dealer, playing(g).map(p => p.id)); }; // the spy deals next
const done = g => g.opts.rounds > 0 && g.history.length >= g.opts.rounds;
function settle(g) { bank(g); g.phase = done(g) ? 'over' : 'scores'; g.endsAt = null; }
// the round can't go on (gone: no spy left, few: too few people) or a host scrapped it: nobody scores and it doesn't count
function drop(g, why) { g.found = found(g, why); g.phase = 'scores'; g.acc = g.final = g.endsAt = null; g.round--; }

function accuse(g, me, id, now) {
  if (!g.dealt.includes(id)) return 'They\'re not in this round'; if (id === me.id) return 'You can\'t accuse yourself';
  g.acc = { by: me.id, who: id, cast: { [me.id]: true }, votes: null }; g.phase = 'vote'; g.closing = false; g.voteEnd = g.endsAt = now + VOTE_MS;
}
// all in, or out of time (no vote is a no). Yes first, so a single no comes as late as possible
function tally(g, now) { const v = voters(g).map(id => [id, g.acc.cast[id] === true]); g.acc.votes = [...shuffle(v.filter(x => x[1])), ...shuffle(v.filter(x => !x[1]))]; g.phase = 'tally'; g.endsAt = now + tallyMs(v.length); }
const allIn = (g, now) => hold(g, voters(g).every(id => Object.hasOwn(g.acc.cast, id)), now); // then a few seconds to change your mind
const convict = (g, now) => finish(g, now, spy(g, g.acc.who) ? 'caught' : 'wrong', { by: g.acc.by, who: g.acc.who });
function resume(g, now, again) { // the accusation is over: back to the questions, or on to the next last word
  g.acc = null; if (g.final) { if (!again) g.final.i++; return turn(g, now); }
  g.phase = 'ask'; g.endsAt = now + Math.max(3000, g.left || 0); g.left = null;
}
function turn(g, now) {
  const f = g.final; while (f.i < f.order.length && !g.dealt.includes(f.order[f.i])) f.i++;
  if (f.i >= f.order.length) return finish(g, now, 'time', {});
  g.phase = 'final'; g.endsAt = now + TURN_MS;
}
const last = (g, now) => { const l = g.players.map(p => p.id).filter(id => g.dealt.includes(id)), i = Math.max(0, l.indexOf(g.dealt.includes(g.dealer) ? g.dealer : after(g, g.dealer, l))); g.final = { order: [...l.slice(i), ...l.slice(0, i)], i: 0 }; g.left = 0; turn(g, now); };
const OUT = 'You\'re in from the next round', LATER = 'Not right now';

module.exports = game({
  kind: 'spyfall', name: 'Spyfall', hint: 'Played here · 3–10', sort: 35, min: MIN, max: 10,
  options: [
    { key: 'rounds', label: 'Rounds', def: 3, values: [[3, '3'], [5, '5'], [0, 'Until a host stops']] },
    { key: 'clock', label: 'Clock', def: 8, values: [[5, '5 minutes'], [6, '6 minutes'], [8, '8 minutes']] },
    { key: 'spies', label: 'Spies', def: 1, help: 'Two spies don\'t know each other, and win or lose together.', values: [[1, 'One'], [2, 'Two, from 8 players']] },
    { key: 'deck', label: 'Places', help: 'Global shows both names where they differ (Launderette / Laundromat), and swaps very British places for ones known everywhere.', def: 'base', values: [['base', 'Original'], ['global', 'Global']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Both come out when the round ends.', def: 'place', values: [['place', 'The place'], ['all', 'The place and the spy'], ['none', 'Neither']] },
  ],
  start(g, now) { Object.assign(g, blank(), { round: 0, deal: 0, history: [], dealer: null, spyCount: 1 }); round(g, now); },
  moves: {
    ask(g, me, b) { // asked out loud; whoever is asked answers and asks next
      if (g.phase !== 'ask') return LATER; if (g.asker !== me.id) return 'It\'s not your question';
      if (b.id === me.id || !g.dealt.includes(b.id)) return 'Pick someone in this round'; if (b.id === g.from) return 'They\'ve just asked you: pick someone else';
      g.prev = { asker: g.asker, from: g.from, last: g.last }; g.last = [me.id, b.id]; g.from = me.id; g.asker = b.id;
    },
    undo(g, me) { if (g.phase !== 'ask' || !g.prev || g.prev.asker !== me.id) return LATER; Object.assign(g, g.prev, { prev: null }); }, // tapped the wrong name
    accuse(g, me, b, now) {
      if (g.phase !== 'ask' && g.phase !== 'final') return LATER; if (!g.dealt.includes(me.id)) return OUT;
      if (g.phase === 'final') return g.final.order[g.final.i] === me.id ? accuse(g, me, b.id, now) : 'It\'s not your turn to accuse';
      if (g.used[me.id]) return 'You\'ve already stopped the clock this round';
      const left = g.endsAt - now, e = accuse(g, me, b.id, now); if (e) return e; g.left = left; g.used[me.id] = true;
    },
    pass(g, me, b, now) { if (g.phase !== 'final' || g.final.order[g.final.i] !== me.id) return LATER; g.final.i++; turn(g, now); },
    vote(g, me, b, now) {
      if (g.phase !== 'vote') return LATER; if (!g.dealt.includes(me.id)) return OUT; if (g.acc.who === me.id) return 'You\'re the one accused';
      if (g.acc.by === me.id) return 'Your accusation counts as a yes'; if (typeof b.yes !== 'boolean') return 'Yes or no?';
      if (g.acc.cast[me.id] === b.yes) return; g.acc.cast[me.id] = b.yes; allIn(g, now);
    },
    guess(g, me, b, now) { // only while the clock runs
      if (!g.dealt.includes(me.id) || !spy(g, me.id)) return 'Only a spy can guess the place'; if (g.phase !== 'ask') return 'You can only guess while the clock is running';
      if (!names(g).includes(b.place)) return 'Pick a place from the list'; finish(g, now, b.place === g.place ? 'guessed' : 'missed', { by: me.id, guess: b.place });
    },
  },
  host: {
    next(g, b, now) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; if (done(g)) { g.phase = 'over'; return; } const e = module.exports.short(g); if (e) return e; round(g, now); },
    scrap(g) { if (g.phase === 'reveal' || g.phase === 'scores') return 'The round is already over'; drop(g, 'scrapped'); },
  },
  left(g, p, now) {
    if (g.phase === 'reveal' || g.phase === 'scores' || !g.dealt.includes(p.id)) return;
    g.dealt = g.dealt.filter(id => id !== p.id); if (g.phase === 'tally' && passed(g)) return; // already convicted
    if (!g.dealt.some(id => spy(g, id))) return drop(g, 'gone');
    if (g.dealt.length < MIN || g.dealt.filter(id => !spy(g, id)).length < 2) return drop(g, 'few');
    if (g.prev && g.prev.asker === p.id) g.prev = null;
    if (g.asker === p.id) { g.asker = after(g, p.id, g.dealt); g.from = g.last = g.prev = null; } else if (g.from === p.id) g.from = null;
    if (g.phase === 'final') turn(g, now);
    else if (g.phase === 'vote') {
      const a = g.acc; if (a.who === p.id) { if (!g.final) delete g.used[a.by]; resume(g, now, true); } // they get their accusation back
      else if (a.by === p.id) resume(g, now); else { delete a.cast[p.id]; allIn(g, now); }
    }
  },
  tick(g, now) {
    if (g.phase === 'ask') last(g, now); else if (g.phase === 'vote') tally(g, now); else if (g.phase === 'tally') { if (passed(g)) convict(g, now); else resume(g, now); }
    else if (g.phase === 'final') { g.final.i++; turn(g, now); } else if (g.phase === 'reveal') settle(g); else g.endsAt = null;
  },
  ending(g, now) { if (g.phase === 'tally' && passed(g)) convict(g, now); if (g.phase === 'reveal') bank(g); else if (g.phase !== 'scores') g.found = found(g, 'stopped'); },
  active: g => g.phase === 'ask' ? [g.asker] : g.phase === 'final' ? [g.final.order[g.final.i]] : g.phase === 'vote' ? voters(g).filter(id => !Object.hasOwn(g.acc.cast, id)) : [],
  data: g => ({ round: g.round, deal: g.deal, dealer: g.dealer, dealt: g.dealt, spies: g.spyCount, asker: g.asker, from: g.from, last: g.last, undo: g.prev ? g.prev.asker : null, used: Object.keys(g.used), left: g.left, final: g.final, places: names(g), closing: !!g.closing, totals: totals(g),
    acc: g.acc && { by: g.acc.by, who: g.acc.who, voted: Object.keys(g.acc.cast), votes: g.acc.votes }, found: g.found }), // how people vote stays hidden until everyone has
  stream: g => g.found || g.opts.air === 'none' ? null : { place: g.place, ...(g.opts.air === 'all' ? { spies: g.spies } : {}) },
  mine: (g, id) => g.found || !g.dealt.includes(id) ? null : { spy: spy(g, id), place: spy(g, id) ? null : g.place, job: g.jobs[id] || null, vote: g.acc && Object.hasOwn(g.acc.cast, id) ? g.acc.cast[id] : null },
  result: g => g.history && g.history.length ? rank(g, totals(g)) : null,
  extra: { PLACES, GLOBAL, totals, tallyMs },
});
