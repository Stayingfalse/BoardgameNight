// One Night Werewolf: one night, one vote. Everybody has a card and three lie in the middle. In the dark, some look at cards and some swap them, so in the
// morning nobody is quite sure who they are. Page: assets/game-onenight.js (round a table). A session of rounds with points.
// phase: cards (look at your card) | night (g.step -1 = getting ready, then one role after the other) | day | vote | tally (who points at whom) | turn (the cards turn over) | replay (the night again, g.beat: one of g.log at a time) | scores
// A card is a number: g.roles[card]. g.at says where each card lies now, g.first where it was dealt: {player id or c0/c1/c2: card}.
// Every role in the game is called for the same time, whether anybody has it or it lies in the middle. Until `turn`, cards and what people did are only in mine() and, for viewers, stream().
'use strict';
const { game, pick, shuffle, playing, inIt, rank, hold } = require('./_kit');
const MIN = 3, CARDS_MS = 40e3, LOOKED_MS = 3e3, DUSK_MS = 12e3, VOTE_MS = 45e3, TALLY_MS = 6e3, TURN_MS = 9e3, BEAT_MS = 3400, LAST_MS = 4500;
const ORDER = ['werewolf', 'minion', 'mason', 'seer', 'robber', 'troublemaker', 'drunk', 'insomniac']; // who is called, and when
const SECS = { werewolf: 12, minion: 9, mason: 9, seer: 15, robber: 13, troublemaker: 15, drunk: 11, insomniac: 9 }, EYES = 5; // eyes closed: that much longer, for the voice
const BASE = ['werewolf', 'werewolf', 'seer', 'robber', 'troublemaker'], MID = ['c0', 'c1', 'c2'], EXTRA = ['minion', 'mason', 'drunk', 'insomniac', 'hunter', 'tanner'];
const V = 'villager', MIX = { easy: [V, V, V, 'insomniac', 'minion', 'drunk', 'mason', 'hunter'], mix: ['insomniac', 'minion', 'drunk', 'mason', V, 'hunter', V, 'tanner'], wild: ['tanner', 'hunter', 'drunk', 'insomniac', 'minion', 'mason', V, V, V] };
const PTS = { village: 1, wolves: 2, tanner: 3 };

// the cards for n players: three more than there are people. Masons only come as a pair
function deck(n, o) {
  const out = BASE.slice(), want = n + 3; for (const r of o.deck === 'own' ? EXTRA.filter(k => o[k]) : MIX[o.deck] || MIX.mix) if (out.length + (r === 'mason' ? 2 : 1) <= want) out.push(r, ...(r === 'mason' ? [r] : []));
  while (out.length < want) out.push(V); return out;
}
const blank = () => ({ cast: [], roles: [], first: {}, at: {}, steps: [], step: -1, auto: null, looked: [], notes: {}, marks: [], swaps: [], log: [], claims: {}, ready: [], votes: {}, closing: false, voteEnd: 0, found: null, beat: 0, endsAt: null });
const here = g => g.cast.filter(id => inIt(g, id)), seat = (g, id) => typeof id === 'string' && g.cast.includes(id);
const dealt = (g, id) => g.roles[g.first[id]], holds = (g, at) => g.roles[g.at[at]]; // the card somebody was dealt: what they do at night | what lies there now: what counts in the end
const called = g => g.phase === 'night' && g.step >= 0 ? g.steps[g.step] : null;
const up = g => called(g) ? here(g).filter(id => dealt(g, id) === called(g)) : [];
const isUp = (g, id, role) => called(g) === role && up(g).includes(id), did = (g, id, k) => g.notes[id].filter(z => z.k === k);
function totals(g) { const t = {}; for (const r of g.history) for (const id of r.cast) t[id] = (t[id] || 0) + (r.got[id] || 0); return t; }
const done = g => g.opts.rounds > 0 && g.history.length >= g.opts.rounds;

function deal(g, now) {
  const cast = playing(g).map(p => p.id), roles = shuffle(deck(cast.length, g.opts)), at = Object.fromEntries([...cast, ...MID].map((p, i) => [p, i]));
  Object.assign(g, blank(), { phase: 'cards', cast, roles, first: at, at: { ...at }, steps: ORDER.filter(r => roles.includes(r)), notes: Object.fromEntries(cast.map(id => [id, []])), endsAt: now + CARDS_MS });
}
const round = (g, now) => { g.round++; g.dropped = g.why = ''; deal(g, now); };
function abandon(g, why) { Object.assign(g, blank(), { phase: 'scores', dropped: why, why: '' }); g.round--; }
const allLooked = (g, now) => { if (here(g).every(id => g.looked.includes(id))) g.endsAt = Math.min(g.endsAt, now + LOOKED_MS); };
// everything done with a card at night, in order, for the replay: {by, k, a, b} swapped, {by, k, at: [], roles: []} looked at. Secret until the cards turn over
const log = (g, z) => { (g.log = g.log || []).push(z); };
function swap(g, by, k, a, b) { [g.at[a], g.at[b]] = [g.at[b], g.at[a]]; g.swaps.push({ by, k, a, b }); log(g, { by, k, a, b }); }
function looked(g, by, k, at) { const role = holds(g, at), z = (g.log || []).at(-1); g.notes[by].push({ k, at, role }); if (k === 'seer' && z && z.by === by && z.k === k) { z.at.push(at); z.roles.push(role); } else log(g, { by, k, at: [at], roles: [role] }); }
// the next role is called
function call(g, now) {
  if (g.step + 1 >= g.steps.length) { Object.assign(g, { phase: 'day', ready: [], auto: null, marks: [], endsAt: g.opts.min ? now + g.opts.min * 60e3 : null }); return; }
  const eyes = g.opts.night === 'eyes'; g.step++; g.marks = []; const r = called(g), l = up(g); g.endsAt = now + (SECS[r] + (eyes ? EYES : 0)) * 1e3;
  for (const id of l) {
    if (r === 'werewolf' || r === 'mason') g.notes[id].push({ k: r, with: l.filter(x => x !== id) });
    if (r === 'minion') g.notes[id].push({ k: r, with: g.cast.filter(x => dealt(g, x) === 'werewolf') });
    if (r === 'insomniac') { g.notes[id].push({ k: r, role: holds(g, id) }); log(g, { by: id, k: r, at: [id], roles: [holds(g, id)] }); }
  }
  g.auto = r === 'drunk' && l.length ? g.endsAt - (eyes ? 6500 : 3500) : null; // the Drunk has to: a card is taken for them if they don't
}
function drink(g, id, c) { g.auto = null; swap(g, id, 'drunk', id, c); g.notes[id].push({ k: 'drunk', c }); }
function vote(g, now) { Object.assign(g, { phase: 'vote', votes: {}, closing: false, voteEnd: now + VOTE_MS, endsAt: now + VOTE_MS }); }
const allReady = (g, now) => { if (g.ready.length * 2 > here(g).length) vote(g, now); };
const allVoted = (g, now) => hold(g, here(g).every(id => Object.hasOwn(g.votes, id)), now);
// who dies, and who wins with the cards as they lie now
function judge(g) {
  const v = Object.values(g.votes), n = id => v.filter(x => x === id).length, most = Math.max(0, ...g.cast.map(n)), top = most > 1 ? g.cast.filter(id => n(id) === most) : []; // one vote each at most: nobody dies
  const is = r => id => holds(g, id) === r, hunter = top.find(is('hunter')), shot = hunter && g.votes[hunter] && !top.includes(g.votes[hunter]) ? g.votes[hunter] : null, dead = shot ? [...top, shot] : top;
  const wolves = g.cast.filter(is('werewolf')), minion = g.cast.filter(is('minion')), tanner = g.cast.filter(is('tanner')), village = g.cast.filter(id => !wolves.includes(id) && !minion.includes(id) && !tanner.includes(id));
  const T = dead.some(is('tanner')), W = dead.some(is('werewolf')), sides = T ? ['tanner'] : [];
  if (W || !wolves.length && (!dead.length || !T && dead.every(id => minion.includes(id)))) sides.push('village'); // no Werewolf about: nobody may die, except the Minion
  else if (!T && (wolves.length || minion.length)) sides.push('wolves'); // without Werewolves the Minion wins if somebody else dies
  const team = { village, wolves: [...wolves, ...minion], tanner }, got = {}; for (const s of sides) for (const id of team[s]) if (inIt(g, id)) got[id] = PTS[s];
  return { round: g.round, cast: g.cast, votes: g.votes, top, shot, dead, hunter: shot ? hunter : null, wolves: wolves.length, roles: g.roles, first: g.first, at: g.at, log: g.log || g.swaps, claims: g.claims, sides, got };
}
const beats = g => (g.found.log || g.found.swaps).length; // the replay: how it began, then a beat for everything done with a card
function settle(g) { const f = g.found; Object.assign(g, blank(), { phase: 'scores', dropped: '', why: '' }); g.history.push(f); if (done(g)) g.phase = 'over'; }
function step(g, now) { // the phase's time is up, or a host moves things along
  const p = g.phase;
  if (p === 'cards') Object.assign(g, { phase: 'night', step: -1, why: '', endsAt: now + DUSK_MS });
  else if (p === 'night') { if (g.auto) drink(g, up(g)[0], pick(MID)); else call(g, now); }
  else if (p === 'day') vote(g, now); else if (p === 'vote') { g.found = judge(g); g.phase = 'tally'; g.endsAt = now + TALLY_MS; } else if (p === 'tally') { g.phase = 'turn'; g.endsAt = now + TURN_MS; }
  else if (p === 'turn') { g.phase = 'replay'; g.beat = 0; g.endsAt = now + (beats(g) ? BEAT_MS : LAST_MS); }
  else if (p === 'replay') { if (g.beat >= beats(g)) settle(g); else { g.beat++; g.endsAt = now + (g.beat < beats(g) ? BEAT_MS : LAST_MS); } } else g.endsAt = null;
}
const toggle = [[true, 'In'], [false, 'Out']], own = (key, label, help) => ({ key, label, help, def: true, values: toggle, when: o => o.deck === 'own' });

module.exports = game({
  kind: 'onenight', name: 'One Night Werewolf', hint: 'Played here · 3–10', sort: 28, min: MIN, max: 10,
  options: [
    { key: 'deck', label: 'Cards', help: 'Always two Werewolves, the Seer, the Robber and the Troublemaker, and three cards more than there are players. The more players, the more of the others.', def: 'mix', values: [['easy', 'First game'], ['mix', 'Mixed'], ['wild', 'Tanner and Hunter too'], ['own', 'Choose']] },
    own('minion', 'Minion', 'Knows the Werewolves and is on their side.'), own('mason', 'Masons', 'Two who know each other.'), own('drunk', 'Drunk', 'Swaps their card for one in the middle, unseen.'),
    own('insomniac', 'Insomniac', 'Looks at their own card at the end of the night.'), own('hunter', 'Hunter', 'Takes somebody along when they die.'), own('tanner', 'Tanner', 'Wins alone, by dying. Cards that don\'t fit are left out from the bottom of this list; Villagers fill the gaps.'),
    { key: 'min', label: 'Time to talk', def: 5, values: [[3, '3 minutes'], [5, '5 minutes'], [8, '8 minutes'], [0, 'No limit']] },
    { key: 'night', label: 'At night', help: 'Eyes closed: everybody stays in view, really shuts their eyes, and a voice calls each role. Everyone needs their sound on.', def: 'dark', values: [['dark', 'Screens go dark'], ['eyes', 'Eyes closed']] },
    { key: 'rounds', label: 'Rounds', def: 3, values: [[1, '1'], [3, '3'], [5, '5'], [0, 'Until a host stops']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'The night is played back for everyone at the end of the round either way.', def: 'all', values: [['all', 'Every card, all night'], ['none', 'Only what everyone sees']] },
  ],
  start(g, now) { Object.assign(g, blank(), { round: 0, history: [], dropped: '', why: '' }); round(g, now); },
  moves: {
    look(g, me, b, now) { if (g.phase !== 'cards' || !seat(g, me.id)) return 'Nothing to look at right now'; if (!g.looked.includes(me.id)) { g.looked.push(me.id); allLooked(g, now); } },
    see(g, me, b) { // the only Werewolf: one card in the middle. The Seer: one player's card, or two in the middle. at = where it lies
      const at = b.at, mid = MID.includes(at);
      if (isUp(g, me.id, 'werewolf')) { if (up(g).length > 1 || did(g, me.id, 'peek').length) return 'You can\'t look at a card now'; if (!mid) return 'One of the three in the middle'; looked(g, me.id, 'peek', at); return; }
      if (!isUp(g, me.id, 'seer')) return 'You can\'t look at a card now'; const was = did(g, me.id, 'seer'); if (!mid && (at === me.id || !seat(g, at))) return 'Whose card?';
      if (was.length && (!mid || was.length > 1 || !MID.includes(was[0].at) || was[0].at === at)) return 'One player\'s card, or two in the middle'; looked(g, me.id, 'seer', at);
    },
    rob(g, me, b) { if (!isUp(g, me.id, 'robber') || did(g, me.id, 'robber').length) return 'You can\'t take a card now'; if (b.at === me.id || !seat(g, b.at)) return 'Whose card?'; swap(g, me.id, 'robber', me.id, b.at); g.notes[me.id].push({ k: 'robber', at: b.at, role: holds(g, me.id) }); },
    mix(g, me, b) { // the Troublemaker: two other players, the first can be taken back
      if (!isUp(g, me.id, 'troublemaker') || did(g, me.id, 'troublemaker').length) return 'You can\'t swap cards now'; if (b.at === me.id || !seat(g, b.at)) return 'Two other players';
      if (g.marks.includes(b.at)) { g.marks = []; return; } g.marks.push(b.at); if (g.marks.length < 2) return; const [x, y] = g.marks; swap(g, me.id, 'troublemaker', x, y); g.notes[me.id].push({ k: 'troublemaker', a: x, b: y }); g.marks = [];
    },
    drink(g, me, b) { if (!isUp(g, me.id, 'drunk') || did(g, me.id, 'drunk').length) return 'You can\'t take a card now'; if (!MID.includes(b.at)) return 'One of the three in the middle'; drink(g, me.id, b.at); },
    claim(g, me, b) { if (!['day', 'vote'].includes(g.phase) || !seat(g, me.id)) return 'Not right now'; if (!b.role) { delete g.claims[me.id]; return; } if (!g.roles.includes(b.role)) return 'That card isn\'t in the game'; g.claims[me.id] = b.role; },
    ready(g, me, b, now) { if (g.phase !== 'day' || !seat(g, me.id)) return 'Not right now'; const i = g.ready.indexOf(me.id); if (i < 0) { g.ready.push(me.id); allReady(g, now); } else g.ready.splice(i, 1); },
    vote(g, me, b, now) {
      if (g.phase !== 'vote' || !seat(g, me.id)) return 'You\'re not voting right now'; if (b.v === me.id) return 'You can\'t vote for yourself'; if (!seat(g, b.v)) return 'Pick somebody at the table';
      if (g.votes[me.id] === b.v) return; g.votes[me.id] = b.v; allVoted(g, now);
    },
  },
  host: {
    next(g, b, now) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; const e = module.exports.short(g); if (e) return e; round(g, now); },
    skip(g, b, now) { if (b.from !== g.phase || b.beat !== undefined && b.beat !== g.beat) return 'That has already moved on'; if (!['cards', 'day', 'vote', 'tally', 'turn', 'replay'].includes(g.phase)) return 'The night runs by itself'; if (g.phase === 'replay') g.beat = beats(g); step(g, now); },
  },
  left(g, p, now) { // before the morning the cards are dealt again; after it their card stays on the table
    if (!seat(g, p.id) || ['tally', 'turn', 'replay', 'scores'].includes(g.phase)) return;
    if (here(g).length < MIN && (playing(g).length < MIN || !['cards', 'night'].includes(g.phase))) return abandon(g, 'Too few players were left.');
    if (g.phase === 'cards' || g.phase === 'night') { deal(g, now); g.why = p.id; return; }
    g.ready = g.ready.filter(id => id !== p.id); if (g.phase === 'day') allReady(g, now); else { delete g.votes[p.id]; allVoted(g, now); }
  },
  due: g => g.auto || g.endsAt,
  tick: step,
  ending(g) { if (['tally', 'turn', 'replay'].includes(g.phase)) settle(g); else Object.assign(g, blank()); },
  active: g => g.phase === 'cards' ? here(g).filter(id => !g.looked.includes(id)) : g.phase === 'vote' ? here(g).filter(id => !Object.hasOwn(g.votes, id)) : [], // never at night
  data: g => ({ round: g.round, cast: g.cast, deck: ['werewolf', 'minion', 'mason', 'seer', 'robber', 'troublemaker', 'drunk', 'insomniac', 'hunter', 'tanner', V].map(r => [r, g.roles.filter(x => x === r).length]).filter(x => x[1]), // which cards are in the game, never where
    steps: g.steps, step: g.step, call: called(g), looked: g.looked, claims: g.claims, ready: g.ready, closing: !!g.closing, voted: Object.keys(g.votes), why: g.why, dropped: g.dropped, beat: g.beat, totals: totals(g),
    found: !g.found ? null : g.phase === 'tally' ? { cast: g.cast, votes: g.found.votes, top: g.found.top } : g.found, last: g.phase === 'scores' && !g.dropped ? g.history.at(-1) || null : null,
    recap: g.phase === 'over' && g.history.at(-1) || null, rounds: g.phase === 'over' ? g.history.map(({ sides, dead }) => ({ sides, dead })) : null }),
  stream(g) { // what viewers know (opts.air)
    if (g.opts.air !== 'all' || !g.roles.length || ['turn', 'replay'].includes(g.phase)) return null; const l = up(g), n = l.map(id => [id, g.notes[id].at(-1)]);
    return { roles: g.roles, at: g.at, first: g.first, up: l, marks: g.marks, does: n.flatMap(([by, z]) => !z ? [] : z.k === 'peek' || z.k === 'seer' ? did(g, by, z.k).map(y => ({ by, k: z.k, at: y.at, role: y.role })) : ['robber', 'troublemaker', 'drunk', 'insomniac'].includes(z.k) ? [{ by, ...z }] : []) };
  },
  mine(g, id) {
    if (!inIt(g, id) || !seat(g, id) || ['turn', 'replay', 'scores', 'over'].includes(g.phase)) return null;
    const o = { role: dealt(g, id), notes: g.notes[id] }, r = called(g);
    if (up(g).includes(id)) {
      const z = g.notes[id], l = k => did(g, id, k); o.up = r; o.with = (z.find(x => x.k === r && x.with) || {}).with || []; o.can = {};
      if (r === 'werewolf' && up(g).length === 1 && !l('peek').length) o.can = { move: 'see', mid: true };
      if (r === 'seer') { const s = l('seer'); if (!s.length) o.can = { move: 'see', mid: true, players: true }; else if (s.length === 1 && MID.includes(s[0].at)) o.can = { move: 'see', mid: true, not: s[0].at }; }
      if (r === 'robber' && !l(r).length) o.can = { move: 'rob', players: true }; if (r === 'troublemaker' && !l(r).length) o.can = { move: 'mix', players: true }; if (r === 'drunk' && !l(r).length) o.can = { move: 'drink', mid: true };
      if (r === 'troublemaker') o.marks = g.marks;
    }
    if (g.phase === 'vote' && g.votes[id]) o.vote = g.votes[id];
    return o;
  },
  result: g => g.history && g.history.length ? rank(g, totals(g)).map(r => r.score ? r : { ...r, rank: Math.max(2, r.rank) }) : null,
  extra: { totals, deck },
});
