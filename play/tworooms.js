// Two Rooms and a Boom: Blue Team (the President) against Red Team (the Bomber), split between two rooms that swap hostages three times.
// Same room at the end: boom, Red wins. The page really splits the call (hears). Page: assets/game-tworooms.js.
// Teams and roles are secret, so the kit's teams (public) aren't used: they're in g.card, and which room everyone is in (public) in g.where.
'use strict';
const { game, pick, shuffle, playing, inIt, winners } = require('./_kit');
const LENGTH = { short: [120e3, 80e3, 40e3], normal: [180e3, 120e3, 60e3], long: [300e3, 180e3, 120e3] }, ROUNDS = 3;
const DEAL_MS = 30e3, PICK_MS = 45e3, SWAP_MS = 7e3, BET_MS = 40e3, REVEAL_MS = 12e3, EAR_MS = 30e3;
const ROOMS = ['a', 'b'], other = r => r === 'a' ? 'b' : 'a', KEY = ['president', 'bomber'], KINDS = ['card', 'colour'];
const dealt = g => playing(g).filter(p => g.card[p.id]); // someone who joined too late has no card and waits for the next game
const isIn = (g, id) => inIt(g, id) && Object.hasOwn(g.card, id), inRoom = (g, r) => dealt(g).filter(p => g.where[p.id] === r).map(p => p.id);
const holder = (g, role) => (dealt(g).find(p => g.card[p.id].role === role) || {}).id || null;
// hostages each room sends: 1 a round up to 10 players, 2 in round one for 11 or 12. Leaders stay, so a room worn thin by people leaving sends fewer (and fills up again)
const quota = (g, r) => Math.max(0, Math.min(dealt(g).length > 10 && g.round === 1 ? 2 : 1, inRoom(g, r).length - 1));

function start(g, now) {
  const ids = shuffle(playing(g).map(p => p.id)), half = Math.floor(ids.length / 2);
  g.card = {}; ids.forEach((id, i) => { g.card[id] = i < half ? { team: 'blue', role: i ? null : 'president' } : i < half * 2 ? { team: 'red', role: i === half ? 'bomber' : null } : { team: 'grey', role: 'gambler' }; });
  const first = pick(ROOMS); g.where = {}; shuffle(ids).forEach((id, i) => { g.where[id] = i % 2 ? other(first) : first; });
  Object.assign(g, { phase: 'deal', round: 0, endsAt: now + DEAL_MS, ready: [], leader: { a: null, b: null }, chance: [], votes: {}, offers: {}, no: {}, notes: {}, news: {}, picks: { a: [], b: [] }, sent: { a: false, b: false }, moved: null, bet: null, end: null, why: null, shown: null, listen: 'auto', ear: pick(ROOMS), hop: null, step: 0 });
}
// what the stream hears (g.listen: a room, 'both', or 'auto': g.ear, one room at a time). Auto shares each phase out evenly, in turns of about half a minute
const heard = g => g.listen === 'auto' ? g.ear : g.listen;
function ears(g, now, turn) { // turn: a new phase starts with the other room
  if (turn && g.listen === 'auto') g.ear = other(g.ear);
  g.hop = null; if (g.listen !== 'auto' || !['talk', 'pick'].includes(g.phase) || !(g.endsAt > now)) return;
  const len = g.endsAt - now; g.step = len / Math.max(2, 2 * Math.round(len / EAR_MS / 2)); g.hop = now + g.step;
}
function hop(g) { const o = other(g.ear); if (inRoom(g, o).length > 1 || inRoom(g, g.ear).length < 2) g.ear = o; g.hop += g.step; if (g.endsAt - g.hop < 3e3) g.hop = null; } // nobody talks in a room of one
function talk(g, now) { g.round++; Object.assign(g, { phase: 'talk', endsAt: now + LENGTH[g.opts.length][g.round - 1], votes: {}, moved: null, chance: [] }); ears(g, now, g.round > 1); }
function choose(g, now) { // time's up: the leaders pick hostages
  Object.assign(g, { phase: 'pick', endsAt: now + PICK_MS, votes: {}, offers: {}, no: {}, picks: { a: [], b: [] } }); ears(g, now, true); settle(g, now);
}
// after anything that changes the rooms while leaders pick: a leader for every room, no more picks than allowed, and on when both are done
function settle(g, now) {
  for (const r of ROOMS) {
    const l = inRoom(g, r); if (!l.includes(g.leader[r])) { g.leader[r] = l.length ? pick(l) : null; g.picks[r] = []; if (l.length) g.chance.push(r); }
    g.picks[r] = g.picks[r].filter(id => l.includes(id)).slice(0, quota(g, r)); g.sent[r] = g.picks[r].length === quota(g, r) && (g.sent[r] || !quota(g, r));
  }
  if (g.sent.a && g.sent.b) swap(g, now);
}
function swap(g, now) {
  for (const r of ROOMS) g.picks[r].push(...shuffle(inRoom(g, r).filter(id => id !== g.leader[r] && !g.picks[r].includes(id))).slice(0, quota(g, r) - g.picks[r].length));
  g.moved = { a: g.picks.a, b: g.picks.b }; for (const r of ROOMS) for (const id of g.moved[r]) g.where[id] = other(r); // moved.a: who left room a
  g.picks = { a: [], b: [] }; g.sent = { a: false, b: false }; g.chance = [];
  if (!g.moved.a.length && !g.moved.b.length) return onward(g, now);
  g.phase = 'swap'; g.endsAt = now + SWAP_MS;
}
function onward(g, now) {
  if (g.round < ROUNDS) return talk(g, now);
  g.moved = null; if (!holder(g, 'gambler')) return reveal(g, now);
  g.phase = 'bet'; g.endsAt = now + BET_MS;
}
function reveal(g, now) { // settled here: whoever leaves from now on changes nothing
  const pres = holder(g, 'president'), bomb = holder(g, 'bomber'), gam = holder(g, 'gambler'), boom = g.where[pres] === g.where[bomb], win = boom ? 'red' : 'blue';
  g.end = { pres, bomb, boom, win, gambler: gam, bet: g.bet, ids: dealt(g).filter(p => g.card[p.id].team === win || p.id === gam && g.bet === win).map(p => p.id), in: dealt(g).map(p => p.id) };
  g.phase = 'reveal'; g.endsAt = now + REVEAL_MS;
}
const NEXT = { deal: talk, talk: choose, pick: swap, swap: onward, bet: reveal, reveal(g) { g.phase = 'over'; g.endsAt = null; } }; // what follows each phase
function lead(g, r, id) { g.leader[r] = id; for (const v of Object.keys(g.votes)) if (g.where[v] === r) delete g.votes[v]; }
function count(g, r) { // more than half the room wants somebody else
  const l = inRoom(g, r); if (!g.leader[r]) return;
  for (const id of l) if (id !== g.leader[r] && l.filter(v => g.votes[v] === id).length * 2 > l.length) return lead(g, r, id);
}
// what b now knows about a, kept for the rest of the game; the full card beats the colour
function note(g, a, b, kind) {
  const l = g.notes[b] = g.notes[b] || [], i = l.findIndex(n => n.id === a), c = g.card[a]; if (i >= 0 && l[i].kind === 'card' && kind !== 'card') return;
  if (i >= 0) l.splice(i, 1); l.unshift({ id: a, kind, team: c.team, role: kind === 'card' ? c.role : null, round: g.round });
}
function share(g, a, b, kind, now) { note(g, a, b, kind); note(g, b, a, kind); delete g.offers[a]; delete g.offers[b]; delete g.no[a]; delete g.no[b]; g.shown = { a, b, kind, at: now }; }

module.exports = game({
  kind: 'tworooms', name: 'Two Rooms and a Boom', hint: 'Played here · 6–12', sort: 30, min: 6, max: 12,
  options: [
    { key: 'length', label: 'Rounds', help: 'Three rounds, each shorter than the last', def: 'normal', values: [['short', 'Short: 2, 1⅓, ⅔ min'], ['normal', 'Normal: 3, 2, 1 min'], ['long', 'Long: 5, 3, 2 min']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Which cards have been shown to whom is part of it.', def: 'all', values: [['all', 'Where the President and Bomber are'], ['none', 'No cards until the end']] },
  ],
  start,
  moves: {
    ready(g, me, b, now) { if (g.phase !== 'deal') return 'The game is already going'; if (!isIn(g, me.id)) return 'You\'re in from the next game'; if (!g.ready.includes(me.id)) g.ready.push(me.id); if (dealt(g).every(p => g.ready.includes(p.id))) talk(g, now); },
    // point at someone to lead your room: the first person anyone points at leads, after that it takes more than half the room
    lead(g, me, b) {
      const r = g.where[me.id]; if (g.phase !== 'talk' || !isIn(g, me.id)) return 'Not now';
      if (!isIn(g, b.id) || g.where[b.id] !== r) return 'They aren\'t in your room';
      if (!g.leader[r]) { if (b.id === me.id) return 'Somebody else has to choose you'; return lead(g, r, b.id); }
      if (b.id === g.leader[r] || g.votes[me.id] === b.id) delete g.votes[me.id]; else g.votes[me.id] = b.id; count(g, r);
    },
    offer(g, me, b, now) {
      if (g.phase !== 'talk' || !isIn(g, me.id)) return 'You can only show cards while the clock is running';
      if (!KINDS.includes(b.kind)) return 'Show what?'; if (!isIn(g, b.id) || b.id === me.id || g.where[b.id] !== g.where[me.id]) return 'They aren\'t in your room';
      delete g.no[me.id]; const o = g.offers[b.id]; if (o && o.to === me.id && o.kind === b.kind) return share(g, me.id, b.id, b.kind, now); // both asked for the same
      g.offers[me.id] = { to: b.id, kind: b.kind };
    },
    cancel(g, me) { delete g.offers[me.id]; delete g.no[me.id]; },
    // kind is what the page showed: an offer changed a moment before the tap is never accepted by mistake
    accept(g, me, b, now) { const o = isIn(g, b.id) && g.offers[b.id]; if (g.phase !== 'talk' || !o || o.to !== me.id || o.kind !== b.kind) return 'That offer is gone'; share(g, b.id, me.id, o.kind, now); },
    decline(g, me, b) { const o = isIn(g, b.id) && g.offers[b.id]; if (!o || o.to !== me.id) return 'That offer is gone'; delete g.offers[b.id]; g.no[b.id] = me.id; },
    pick(g, me, b) {
      const r = g.where[me.id]; if (g.phase !== 'pick' || g.leader[r] !== me.id) return 'Only the leaders choose, when the time is up'; if (g.sent[r]) return 'You\'ve already decided';
      if (b.id === me.id) return 'Leaders can\'t send themselves'; if (!isIn(g, b.id) || g.where[b.id] !== r) return 'They aren\'t in your room';
      const l = g.picks[r]; if (l.includes(b.id)) g.picks[r] = l.filter(x => x !== b.id); else { l.push(b.id); if (l.length > quota(g, r)) l.shift(); }
    },
    send(g, me, b, now) {
      const r = g.where[me.id], n = quota(g, r); if (g.phase !== 'pick' || g.leader[r] !== me.id) return 'Only the leaders choose, when the time is up';
      if (g.picks[r].length !== n) return `Choose ${n} ${n === 1 ? 'person' : 'people'} first`; g.sent[r] = true; settle(g, now);
    },
    bet(g, me, b, now) { if (g.phase !== 'bet' || !isIn(g, me.id) || g.card[me.id].role !== 'gambler') return 'Not now'; if (!['red', 'blue'].includes(b.team)) return 'Red or blue?'; g.bet = b.team; reveal(g, now); },
    ok(g, me) { delete g.news[me.id]; },
  },
  host: {
    next(g, b, now) { // move things along; from: the phase the button was for, so two hosts tapping at once skip only one
      if (b.from !== g.phase + g.round) return 'It already moved on'; if (g.phase === 'swap' || g.phase === 'reveal') return 'One moment';
      NEXT[g.phase](g, now);
    },
    listen(g, b, now) { if (![...ROOMS, 'both', 'auto'].includes(b.room)) return 'Which room?'; if (ROOMS.includes(b.room)) g.ear = b.room; g.listen = b.room; g.ear = g.ear || 'a'; ears(g, now); }, // auto carries on from the room chosen last
  },
  due: g => g.hop && ['talk', 'pick'].includes(g.phase) ? Math.min(g.endsAt, g.hop) : g.endsAt,
  tick(g, now) { if (g.endsAt > now) hop(g); else NEXT[g.phase](g, now); },
  left(g, p, now) {
    const c = g.card[p.id]; if (!c || g.phase === 'reveal') return;
    delete g.votes[p.id]; delete g.offers[p.id]; delete g.no[p.id]; g.ready = g.ready.filter(id => id !== p.id);
    for (const k of ['votes', 'no']) for (const [v, x] of Object.entries(g[k])) if (x === p.id) delete g[k][v];
    for (const [v, o] of Object.entries(g.offers)) if (o.to === p.id) delete g.offers[v];
    if (KEY.includes(c.role)) { // the President or the Bomber left: a team mate takes over, someone in the same room if there is one, so nothing moves
      const mates = dealt(g).filter(q => g.card[q.id].team === c.team), near = mates.filter(q => g.where[q.id] === g.where[p.id]);
      if (!mates.length) { g.phase = 'over'; g.endsAt = null; g.why = c.role; return; }
      const to = pick(near.length ? near : mates).id; g.card[to].role = g.news[to] = c.role; c.role = null; g.news[p.id] = 'plain';
    }
    for (const r of ROOMS) if (g.leader[r] === p.id) g.leader[r] = null; // while talking the room chooses again, like at the start
    if (g.phase === 'deal') { if (dealt(g).every(q => g.ready.includes(q.id))) talk(g, now); }
    else if (g.phase === 'talk') ROOMS.forEach(r => count(g, r));
    else if (g.phase === 'pick') settle(g, now);
    else if (g.phase === 'bet' && !holder(g, 'gambler')) reveal(g, now);
  },
  // back again: the same card and room as before (a plain card if theirs was passed on). New: a plain card until the end of round one, then they wait
  joined(g, p, now) {
    if (g.card[p.id] && g.phase === 'pick') return settle(g, now); // back in a room that had emptied: it needs a leader
    if (g.card[p.id] || !(g.phase === 'deal' || g.phase === 'talk' && g.round === 1)) return;
    const n = f => dealt(g).filter(f).length, less = (x, y, a, b) => a < b || a === b && Math.random() < .5 ? x : y;
    const team = less('blue', 'red', n(q => g.card[q.id].team === 'blue'), n(q => g.card[q.id].team === 'red')), room = less('a', 'b', inRoom(g, 'a').length, inRoom(g, 'b').length);
    g.card[p.id] = { team, role: null }; g.where[p.id] = room;
  },
  active: g => g.phase === 'pick' ? ROOMS.filter(r => !g.sent[r] && g.leader[r]).map(r => g.leader[r]) : [], // never the Gambler: that would give them away
  data: g => ({ round: g.round, rounds: ROUNDS, where: g.where, leader: g.leader, listen: heard(g), auto: g.listen === 'auto',
    ...(g.phase === 'deal' ? { ready: g.ready } : {}), ...(g.phase === 'talk' ? { votes: g.votes } : {}), ...(g.phase === 'pick' ? { sent: g.sent, quota: { a: quota(g, 'a'), b: quota(g, 'b') }, chance: g.chance } : {}), ...(g.phase === 'swap' ? { moved: g.moved } : {}),
    ...(g.phase === 'reveal' || g.phase === 'over' ? { cards: g.card, end: g.end, why: g.why } : {}) }),
  mine(g, id) {
    if (!isIn(g, id)) return null; const c = g.card[id], r = g.where[id];
    return { team: c.team, role: c.role, notes: g.notes[id] || [], news: g.news[id] || null, asks: Object.entries(g.offers).filter(([, o]) => o.to === id).map(([from, o]) => ({ id: from, kind: o.kind })), offer: g.offers[id] || null, no: g.no[id] || null,
      ...(g.phase === 'pick' && g.leader[r] === id ? { picks: g.picks[r] } : {}) };
  },
  stream: g => g.opts.air === 'none' ? null : ({ pres: holder(g, 'president'), bomb: holder(g, 'bomber'), shown: g.shown }),
  result: g => g.end ? winners(g, g.end.ids).filter(r => g.end.in.includes(r.id)) : null,
  winner: g => g.end && g.end.win,
  extra: { quota, inRoom, holder, dealt, LENGTH },
});
