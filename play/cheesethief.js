// Cheese Thief: everybody is asleep round a table with a cheese on it. Each wakes at the hour on their own die, and one of them takes the cheese.
// In the morning: who was it? A session of rounds with points. Page: assets/game-cheesethief.js (the table: GAME_KIT.seats).
// phase: cards (look at your card and die) | night (g.hour 0 to 6) | hands (6 or more: the thief picks helpers) | day | vote | reveal | scores
// Who is awake, the dice, the roles and the theft are only in mine() and, for viewers, stream() until the reveal. data() at night says nothing but the hour.
'use strict';
const { game, pick, shuffle, playing, inIt, rank, hold } = require('./_kit');
const MIN = 4, FEW = 3, CARDS_MS = 40e3, LOOKED_MS = 3e3, DUSK_MS = 12e3 /* time to read what's about to happen */, HOUR_MS = 9e3, PAW_MS = 3500, HANDS_MS = 15e3, EYES = { hour: 16e3, paw: 6500, hands: 20e3 } /* eyes closed: room for the voice to call the hour and send everyone back to sleep */, VOTE_MS = 45e3, REVEAL_MS = 21e3;
const SLEEPY = 1, THIEF = 2, MOUSE = 3; // points: each sleepyhead when the thief is caught / the thief and each helper / the Fall Mouse

// cast: ids dealt into this round, in the order they sit. People who join later watch until the next one.
const blank = () => ({ cast: [], size: 0, thief: null, mouse: null, helpers: [], dice: {}, wake: {}, looked: [], hour: 0, stolen: 0, auto: null, peeks: {}, notes: {}, ready: [], votes: {}, claims: {}, closing: false, voteEnd: 0, found: null, endsAt: null }); // claims: the hour each says they woke at, true or not
const here = g => g.cast.filter(id => inIt(g, id));
const wakes = g => here(g).filter(id => g.wake[id].includes(g.hour)); // when the clock strikes
const awake = g => g.phase === 'night' && g.hour ? here(g).filter(id => (g.notes[id].at(-1) || {}).h === g.hour) : []; // now: somebody who comes back in the middle of their hour sleeps through it
const alone = (g, id) => { const l = awake(g); return l.length === 1 && l[0] === id; };
const canPeek = (g, id) => g.size > 4 && id !== g.thief && alone(g, id) && !g.peeks[id]; // with 4 players nobody peeks
const helpersFor = g => g.size >= 7 ? 2 : g.size === 6 ? 1 : 0; // picked after the night; with 5 it's whoever saw the thief
const witnesses = g => awake(g).filter(id => id !== g.thief);
function totals(g) { const t = {}; for (const r of g.history) for (const id of r.cast) t[id] = (t[id] || 0) + (r.got[id] || 0); return t; }
const done = g => g.opts.rounds > 0 && g.history.length >= g.opts.rounds;

function deal(g, now) {
  const cast = playing(g).map(p => p.id), l = shuffle(cast), n = cast.length, roll = () => 1 + Math.floor(Math.random() * 6);
  const dice = Object.fromEntries(cast.map(id => [id, n === 4 ? [roll(), roll()].sort((a, b) => a - b) : [roll()]]));
  Object.assign(g, blank(), { phase: 'cards', cast, size: n, thief: l[0], mouse: g.opts.mouse && n >= 6 ? l[1] : null, dice, notes: Object.fromEntries(cast.map(id => [id, []])), endsAt: now + CARDS_MS });
  for (const id of cast) g.wake[id] = id === g.thief ? [...new Set(dice[id])] : [dice[id][0]]; // 4 players: two dice. The thief wakes for both, the others choose
}
const round = (g, now) => { g.round++; g.dropped = ''; deal(g, now); };
function abandon(g, why) { Object.assign(g, blank(), { phase: 'scores', dropped: why }); g.round--; }
const allLooked = (g, now) => { if (here(g).every(id => g.looked.includes(id))) g.endsAt = Math.min(g.endsAt, now + LOOKED_MS); };
// an hour strikes: whoever wakes sees who else is up, and whether the cheese is still there
function strike(g, now) {
  const eyes = g.opts.night === 'eyes'; g.hour++; g.endsAt = now + (eyes ? EYES.hour : HOUR_MS); const l = wakes(g);
  g.auto = l.includes(g.thief) && !g.stolen && Math.max(...g.wake[g.thief]) === g.hour ? g.endsAt - (eyes ? EYES.paw : PAW_MS) : null; // if the thief doesn't reach for it, the paw goes out by itself. An hour never lasts longer for it: that would tell
  for (const id of l) g.notes[id].push({ h: g.hour, with: l.filter(x => x !== id), gone: !!g.stolen });
}
const note = (g, id) => g.notes[id].at(-1);
function steal(g) {
  g.auto = null;  g.stolen = g.hour; const w = witnesses(g); for (const id of w) note(g, id).thief = g.thief; note(g, g.thief).took = true;
  if (g.size === 5 && w.length === 1) g.helpers = w;
}
function strikeOver(g, now) {
  if (g.size === 5 && g.stolen === g.hour && !g.helpers.length && witnesses(g).length) g.helpers = [pick(witnesses(g))];
  if (g.hour < 6) return strike(g, now);
  if (helpersFor(g)) { g.phase = 'hands'; g.closing = false; g.voteEnd = g.endsAt = now + (g.opts.night === 'eyes' ? EYES.hands : HANDS_MS); } else day(g, now);
}
// all picked: a few seconds to think again, then morning. Eyes closed: the voice needs its time to send the thief back to sleep
const allPicked = (g, now) => { if (g.opts.night !== 'eyes') hold(g, g.helpers.length >= helpersFor(g), now); };
function dawn(g, now) { // the thief didn't pick them all: somebody else
  const n = helpersFor(g), l = shuffle(here(g).filter(id => id !== g.thief && !g.helpers.includes(id))); while (g.helpers.length < n && l.length) g.helpers.push(l.pop()); day(g, now);
}
function day(g, now) { g.phase = 'day'; g.ready = []; g.claims = {}; g.closing = false; g.endsAt = g.opts.min ? now + g.opts.min * 60e3 : null; }
function vote(g, now) { Object.assign(g, { phase: 'vote', votes: {}, closing: false, voteEnd: now + VOTE_MS, endsAt: now + VOTE_MS }); }
const allReady = (g, now) => { if (g.ready.length * 2 > here(g).length) vote(g, now); };
const allVoted = (g, now) => hold(g, here(g).every(id => Object.hasOwn(g.votes, id)), now);
function reveal(g, now) {
  const v = Object.values(g.votes), n = id => v.filter(x => x === id).length, most = Math.max(...g.cast.map(n)), top = most ? g.cast.filter(id => n(id) === most) : [];
  const mouse = !!g.mouse && top.includes(g.mouse), caught = !mouse && top.includes(g.thief), gang = [g.thief, ...g.helpers.filter(id => id !== g.mouse)]; // level on votes: everyone level is turned over
  const won = mouse ? [g.mouse] : caught ? g.cast.filter(id => !gang.includes(id) && id !== g.mouse) : gang, pts = mouse ? MOUSE : caught ? SLEEPY : THIEF;
  g.found = { round: g.round, cast: g.cast, size: g.size, thief: g.thief, mouse: g.mouse, helpers: g.helpers, dice: g.dice, wake: g.wake, stolen: g.stolen, peeks: g.peeks, votes: g.votes, claims: g.claims || {}, top, how: mouse ? 'mouse' : caught ? 'caught' : 'away', got: Object.fromEntries(won.filter(id => inIt(g, id)).map(id => [id, pts])) };
  g.phase = 'reveal'; g.endsAt = now + REVEAL_MS;
}
function settle(g) { const f = g.found; Object.assign(g, blank(), { phase: 'scores', dropped: '' }); g.history.push(f); if (done(g)) g.phase = 'over'; }
function step(g, now) { // the phase's time is up, or a host moves things along
  const p = g.phase;
  if (p === 'cards') { g.phase = 'night'; g.hour = 0; g.endsAt = now + DUSK_MS; } else if (p === 'night') g.auto ? steal(g) : g.hour ? strikeOver(g, now) : strike(g, now); else if (p === 'hands') dawn(g, now);
  else if (p === 'day') vote(g, now); else if (p === 'vote') reveal(g, now); else if (p === 'reveal') settle(g); else g.endsAt = null;
}

module.exports = game({
  kind: 'cheesethief', name: 'Cheese Thief', hint: 'Played here · 4–8', sort: 27, min: MIN, max: 8,
  options: [
    { key: 'min', label: 'Time to talk', def: 5, values: [[3, '3 minutes'], [5, '5 minutes'], [8, '8 minutes'], [0, 'No limit']] },
    { key: 'mouse', label: 'Fall Mouse', help: 'With 6 or more players. One sleepyhead wins alone by getting the most votes.', def: false, values: [[false, 'Off'], [true, 'On']] },
    { key: 'night', label: 'At night', help: 'Eyes closed: everybody stays in view, really shuts their eyes, and a voice calls the hours. Everyone needs their sound on.', def: 'dark', values: [['dark', 'Screens go dark'], ['eyes', 'Eyes closed']] },
    { key: 'rounds', label: 'Rounds', def: 3, values: [[1, '1'], [3, '3'], [5, '5'], [0, 'Until a host stops']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'The night is played back for everyone at the end of the round either way.', def: 'all', values: [['all', 'The whole night, theft included'], ['none', 'Only what everyone sees']] },
  ],
  start(g, now) { Object.assign(g, blank(), { round: 0, history: [], dropped: '' }); round(g, now); },
  moves: {
    look(g, me, b, now) { // seen your card; with 4 players a sleepyhead also says which of the two hours to wake at
      if (g.phase !== 'cards' || !g.cast.includes(me.id)) return 'Nothing to look at right now';
      if (g.size === 4 && me.id !== g.thief) { if (!g.dice[me.id].includes(b.h)) return 'Which hour do you wake at?'; g.wake[me.id] = [b.h]; }
      if (!g.looked.includes(me.id)) { g.looked.push(me.id); allLooked(g, now); }
    },
    take(g, me) { if (me.id !== g.thief || !awake(g).includes(me.id) || g.stolen) return 'You can\'t take the cheese now'; steal(g); },
    peek(g, me, b) {
      if (!canPeek(g, me.id)) return 'You can only look when you\'re the only one awake, and only once'; if (b.id === me.id || !here(g).includes(b.id)) return 'Whose cup?';
      g.peeks[me.id] = { id: b.id, die: g.dice[b.id][0] }; Object.assign(note(g, me.id), { peek: b.id, die: g.dice[b.id][0] });
    },
    help(g, me, b, now) { // the thief picks a helper: one who saw it (5 players), or anybody after the night (6 or more)
      if (me.id !== g.thief) return 'Not right now';
      if (g.phase === 'night' && g.size === 5 && g.stolen === g.hour) { if (!witnesses(g).includes(b.id)) return 'Pick someone who saw you'; g.helpers = [b.id]; return; }
      if (g.phase !== 'hands') return 'Not right now'; if (b.id === me.id || !here(g).includes(b.id)) return 'Pick somebody at the table';
      if (g.helpers.includes(b.id)) { g.helpers = g.helpers.filter(x => x !== b.id); allPicked(g, now); return; } if (g.helpers.length >= helpersFor(g)) { if (helpersFor(g) > 1) return 'Take one back first'; g.helpers = []; } g.helpers.push(b.id); allPicked(g, now);
    },
    claim(g, me, b) { // put the hour you say you woke at in front of you: true or not, and it can be changed or taken back (h: 0)
      if (g.phase !== 'day' || !g.cast.includes(me.id)) return 'Not right now'; if (!Number.isInteger(b.h) || b.h < 0 || b.h > 6) return 'Which hour?';
      g.claims = g.claims || {}; if (b.h) g.claims[me.id] = b.h; else delete g.claims[me.id];
    },
    ready(g, me, b, now) { if (g.phase !== 'day' || !g.cast.includes(me.id)) return 'Not right now'; const i = g.ready.indexOf(me.id); if (i < 0) { g.ready.push(me.id); allReady(g, now); } else g.ready.splice(i, 1); },
    vote(g, me, b, now) {
      if (g.phase !== 'vote' || !g.cast.includes(me.id)) return 'You\'re not voting right now'; if (b.v === me.id) return 'You can\'t vote for yourself'; if (!here(g).includes(b.v)) return 'Pick somebody at the table';
      if (g.votes[me.id] === b.v) return; g.votes[me.id] = b.v; allVoted(g, now);
    },
  },
  host: {
    next(g, b, now) { if (g.phase !== 'scores') return 'The round isn\'t over yet'; if (done(g)) { g.phase = 'over'; return; } const e = module.exports.short(g); if (e) return e; round(g, now); },
    skip(g, b, now) { if (b.from !== g.phase) return 'That has already moved on'; if (!['cards', 'day', 'vote', 'reveal'].includes(g.phase)) return 'The night runs by itself'; step(g, now); },
  },
  left(g, p, now) {
    if (!g.cast.includes(p.id) || g.phase === 'scores' || g.phase === 'reveal') return;
    if (g.phase === 'cards') return playing(g).length >= MIN ? deal(g, now) : abandon(g, 'Too few players were left.');
    if (p.id === g.thief) return abandon(g, 'The thief left, and took the cheese along.'); if (here(g).length < FEW) return abandon(g, 'Too few players were left.');
    if (g.phase === 'hands') { g.helpers = g.helpers.filter(id => id !== p.id); allPicked(g, now); } if (g.claims) delete g.claims[p.id];
    if (g.phase === 'day') { g.ready = g.ready.filter(id => id !== p.id); allReady(g, now); }
    if (g.phase === 'vote') { delete g.votes[p.id]; for (const id in g.votes) if (g.votes[id] === p.id) delete g.votes[id]; allVoted(g, now); }
  },
  due: g => g.auto || g.endsAt,
  tick: step,
  ending(g) { if (g.phase === 'reveal') settle(g); else Object.assign(g, blank()); },
  active: g => g.phase === 'cards' ? here(g).filter(id => !g.looked.includes(id)) : g.phase === 'vote' ? here(g).filter(id => !Object.hasOwn(g.votes, id)) : [], // never at night: it would say who's awake
  data: g => ({ round: g.round, cast: g.cast, size: g.size, hour: g.hour, looked: g.looked, ready: g.ready, closing: !!g.closing, voted: Object.keys(g.votes), claims: g.claims || {}, found: g.found, last: g.phase === 'scores' && !g.dropped ? g.history.at(-1) || null : null, dropped: g.dropped, totals: totals(g),
    rounds: g.phase === 'over' ? g.history.map(({ thief, how }) => ({ thief, how })) : null }),
  stream(g) { // what viewers know (opts.air)
    if (g.opts.air !== 'all' || !g.thief || g.phase === 'reveal') return null; const l = awake(g), by = l.find(id => note(g, id).peek);
    return { thief: g.thief, mouse: g.mouse, helpers: g.helpers, dice: g.dice, wake: g.wake, awake: l, gone: !!g.stolen, took: g.phase === 'night' && g.stolen > 0 && g.stolen === g.hour, peek: by ? { by, of: note(g, by).peek, die: note(g, by).die } : null };
  },
  mine(g, id) {
    if (!inIt(g, id) || !g.cast.includes(id) || g.phase === 'reveal' || g.phase === 'scores') return null;
    const thief = id === g.thief, later = !['cards', 'night', 'hands'].includes(g.phase), up = awake(g).includes(id), helper = g.helpers.includes(id) && (later || g.size === 5 && !(g.phase === 'night' && g.stolen === g.hour && up && witnesses(g).length > 1));
    const o = { role: thief ? 'thief' : id === g.mouse ? 'mouse' : 'sleepy', dice: g.dice[id], wake: g.wake[id], notes: g.notes[id] };
    if (thief && (later || g.phase === 'hands' || g.size === 5)) o.helpers = g.helpers;
    if (helper) { o.helper = true; o.helpers = g.helpers.filter(x => x !== id); if (g.size !== 7) o.thief = g.thief; } // 7 players: the two helpers know each other, not the thief
    if (up) Object.assign(o, { awake: awake(g), gone: !!g.stolen, took: g.stolen === g.hour ? g.thief : null, canTake: thief && !g.stolen, auto: thief ? g.auto : null, canPeek: canPeek(g, id), pickFrom: thief && g.size === 5 && g.stolen === g.hour && witnesses(g).length > 1 ? witnesses(g) : [] });
    if (g.phase === 'hands' && thief) o.need = helpersFor(g);
    if (g.phase === 'vote' && g.votes[id]) o.vote = g.votes[id];
    return o;
  },
  result: g => g.history && g.history.length ? rank(g, totals(g)).map(r => r.score ? r : { ...r, rank: Math.max(2, r.rank) }) : null,
  extra: { totals },
});
