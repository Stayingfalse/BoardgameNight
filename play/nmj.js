// No More Jockeys, by the Discord bot's rules: name a person and ban something they are ("No more…"). Name somebody who breaks an
// earlier ban and you're out, if the others notice. The server never judges: the players do. Page: assets/game-nmj.js.
// Phases: turn → respond (⇄ another) → the ban is in, next turn; or respond → vote → verdict → out / back to respond.
'use strict';
const { game, shuffle, text, inIt } = require('./_kit');
const TOKENS = 3, VERDICT_MS = 9e3, NAME = 60, CAT = 90;

const alive = g => g.order.filter(id => !g.down.some(d => d.id === id)), isIn = (g, id) => alive(g).includes(id);
const others = g => alive(g).filter(id => id !== g.move.by), bans = g => g.moves.filter(m => !m.broke);
// who votes on a challenge: everyone still in and, once only two are left, the knocked out as well (not people who left the game), or the two would just cancel out
const voters = g => { const l = alive(g); return l.length === 2 ? g.order.filter(id => l.includes(id) || inIt(g, id) && g.down.some(d => d.id === id && d.why !== 'left')) : l; };
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const cleanCat = s => text(text(s, 200).replace(/^no\s+more\b[\s.…:,-]*/i, '').replace(/[\s.]+$/, ''), CAT); // "No more" is printed for them
// names said in this game, also the ones that got somebody out
const used = (g, name) => [...g.moves, ...(g.move ? [g.move] : [])].some(m => m.names.some(n => plain(n) === plain(name)));

// ---- which ban a challenger means: the closest one, if close enough (the bot's measure). Only for people who may see the bans
function distance(a, b) { let p = Array.from({ length: b.length + 1 }, (_, j) => j); for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = q; } return p[b.length]; }
function alike(a, b) { a = plain(a); b = plain(b); if (!a || !b) return 0; if (a === b) return 1; if (Math.min(a.length, b.length) > 2 && (a.includes(b) || b.includes(a))) return .9; return 1 - distance(a, b) / Math.max(a.length, b.length); }
function meant(claim, cats) { let best = -1, s = .55; cats.forEach((c, i) => { const x = alike(claim, c); if (x >= s && (best < 0 || x > s)) { best = i; s = x; } }); return best < 0 ? null : best; }

// ---- turns
const clock = (g, now) => { g.endsAt = g.opts.timer ? now + g.opts.timer * 1e3 : null; };
function begin(g, id, now) { g.phase = 'turn'; g.turn = id; g.move = g.vote = g.verdict = null; g.seq++; clock(g, now); }
function next(g, now) { // whoever comes after the current player and is still in; the last one standing has won
  if (alive(g).length < 2) { g.phase = 'over'; g.move = g.vote = g.verdict = null; g.endsAt = null; return; }
  let i = g.order.indexOf(g.turn); do i = (i + 1) % g.order.length; while (!isIn(g, g.order[i])); begin(g, g.order[i], now);
}
function respond(g) { g.phase = 'respond'; g.accepted = []; g.asked = g.vote = g.verdict = null; g.endsAt = null; }
function commit(g, now) { g.moves.push({ by: g.move.by, names: g.move.names, cat: g.move.cat }); g.note = { kind: 'ban', id: g.move.by }; next(g, now); }
const accepted = (g, now) => { if (others(g).every(id => g.accepted.includes(id))) commit(g, now); };
function count(g, now) { // more votes win; level: the challenged player's own vote decides, as in the bot
  const v = g.vote, l = Object.values(v.votes), yes = l.filter(x => x === 'out').length, no = l.length - yes, tie = yes === no;
  g.verdict = { by: v.by, target: g.move.by, claim: v.claim, votes: v.votes, yes, no, tie, out: tie ? v.votes[g.move.by] === 'out' : yes > no };
  g.phase = 'verdict'; g.endsAt = now + VERDICT_MS;
}
const counted = (g, now) => { if (voters(g).every(id => g.vote.votes[id])) count(g, now); };
function settle(g, now) { // the verdict has been shown: carry it out
  const v = g.verdict; if (!v.out) return isIn(g, v.target) ? respond(g) : next(g, now); // (left while the votes were being shown)
  g.tokens[v.by]++; g.moves.push({ ...g.move, broke: v.claim }); if (isIn(g, v.target)) g.down.push({ id: v.target, why: 'ban' });
  g.note = { kind: 'out', id: v.target }; next(g, now);
}
function late(g, now) { // out of time: it costs a token, and with none left you're out
  const id = g.turn; if (g.tokens[id] > 0) { g.tokens[id]--; g.note = { kind: 'time', id }; } else { g.down.push({ id, why: 'time' }); g.note = { kind: 'timeout', id }; }
  next(g, now);
}
const mayAnswer = (g, me) => g.phase !== 'respond' ? 'Nothing to answer right now' : !isIn(g, me.id) ? 'You\'re out of this game' : me.id === g.move.by ? 'That\'s your own move' : '';
const name = (g, s) => { const n = text(s, NAME); return !plain(n) ? { error: 'Type who you\'re naming' } : used(g, n) ? { error: `${n} has already been named` } : { n }; };

module.exports = game({
  kind: 'nmj', name: 'No More Jockeys', hint: 'Played here · 3–12', sort: 50, min: 3, max: 12,
  options: [
    { key: 'timer', label: 'Time to think', help: 'Running out costs a challenge token. With none left, you\'re out.', def: 0, values: [[0, 'No limit'], [60, '60 seconds'], [90, '90 seconds']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Players have to remember them. Viewers can check up on them.', def: 'bans', values: [['bans', 'Every ban so far'], ['none', 'Only how many there are']] },
  ],
  start(g, now) {
    g.order = shuffle(g.players.filter(p => !p.out).map(p => p.id)); g.down = []; g.tokens = Object.fromEntries(g.order.map(id => [id, TOKENS]));
    g.moves = []; g.accepted = []; g.asked = null; g.note = null; g.seq = 0; g.nvote = 0; begin(g, g.order[0], now);
  },
  moves: {
    say(g, me, b) {
      if (g.phase !== 'turn' || g.turn !== me.id) return 'It isn\'t your turn'; const x = name(g, b.name), cat = cleanCat(b.cat); if (x.error) return x.error; if (!plain(cat)) return 'Type what there\'s no more of';
      g.move = { by: me.id, names: [x.n], cat }; g.note = null; respond(g);
    },
    accept(g, me, b, now) { const e = mayAnswer(g, me); if (e) return e; if (!g.accepted.includes(me.id)) g.accepted.push(me.id); accepted(g, now); },
    another(g, me, b, now) { const e = mayAnswer(g, me); if (e) return e; g.phase = 'another'; g.asked = me.id; clock(g, now); },
    challenge(g, me, b) {
      const e = mayAnswer(g, me); if (e) return e; if (!bans(g).length) return 'Nothing is banned yet'; if (!(g.tokens[me.id] > 0)) return 'You have no challenges left';
      const claim = cleanCat(b.claim); if (!plain(claim)) return 'Type which ban it breaks';
      g.tokens[me.id]--; g.nvote++; g.vote = { by: me.id, claim, match: meant(claim, bans(g).map(m => m.cat)), votes: {} }; g.phase = 'vote'; g.endsAt = null;
    },
    more(g, me, b) { if (g.phase !== 'another' || g.move.by !== me.id) return 'Nobody asked you for another'; const x = name(g, b.name); if (x.error) return x.error; g.move.names.push(x.n); respond(g); },
    recat(g, me, b) { if (g.phase !== 'another' || g.move.by !== me.id) return 'Nobody asked you for another'; const cat = cleanCat(b.cat); if (!plain(cat)) return 'Type what there\'s no more of'; if (plain(cat) === plain(g.move.cat)) return 'That\'s the same one: pick a different ban'; g.move.cat = cat; respond(g); },
    vote(g, me, b, now) { if (g.phase !== 'vote') return 'There\'s no vote right now'; if (!voters(g).includes(me.id)) return 'You\'re out of this game'; if (b.v !== 'out' && b.v !== 'safe') return 'Vote out or safe'; g.vote.votes[me.id] = b.v; counted(g, now); },
  },
  host: {
    skip(g, b, now) { if (g.phase !== 'turn' && g.phase !== 'another') return 'There\'s no turn to skip'; g.note = { kind: 'skip', id: g.turn }; next(g, now); },
    go(g, b, now) { if (g.phase === 'respond') commit(g, now); else if (g.phase === 'vote') count(g, now); else return 'Nobody to wait for'; }, // someone has wandered off: no answer = accepted, no vote = not counted
  },
  tick(g, now) { if (g.phase === 'verdict') settle(g, now); else if (g.phase === 'turn' || g.phase === 'another') late(g, now); else g.endsAt = null; },
  // leaving = out of this game, also when they come back (they may watch, and see the bans)
  left(g, p, now) {
    if (!isIn(g, p.id)) { if (g.phase === 'vote') { delete g.vote.votes[p.id]; counted(g, now); } return; } // knocked out before: only their vote goes
    if (g.phase === 'verdict' && alive(g).length === 2) { settle(g, now); if (g.phase === 'over' || !isIn(g, p.id)) return; } // the verdict came first: it decides who has won
    g.down.push({ id: p.id, why: 'left' });
    if (alive(g).length < 2) { g.note = { kind: 'left', id: p.id }; return next(g, now); }
    if (g.phase === 'verdict') return;
    if (g.turn === p.id) { if (g.phase === 'vote') g.tokens[g.vote.by]++; g.note = { kind: 'left', id: p.id }; return next(g, now); } // their move goes with them; a challenge to it costs nothing
    if (g.phase === 'respond') accepted(g, now); else if (g.phase === 'vote') { delete g.vote.votes[p.id]; counted(g, now); }
  },
  ending(g, now) { if (g.phase === 'verdict') settle(g, now); },
  active: g => g.phase === 'turn' || g.phase === 'another' ? [g.turn] : g.phase === 'respond' ? others(g).filter(id => !g.accepted.includes(id)) : g.phase === 'vote' ? voters(g).filter(id => !g.vote.votes[id]) : [],
  data(g) { // players still in read this too: how many bans, never which
    const d = { order: g.order, alive: alive(g), down: g.down, tokens: g.tokens, per: TOKENS, turn: g.turn, bans: bans(g).length, seq: g.seq, note: g.note, move: g.phase === 'over' ? null : g.move };
    if (g.phase === 'respond') d.accepted = g.accepted; if (g.phase === 'another') d.asked = g.asked;
    if (g.phase === 'vote') d.vote = { n: g.nvote, by: g.vote.by, claim: g.vote.claim, voters: voters(g), voted: Object.keys(g.vote.votes) };
    if (g.phase === 'verdict') d.verdict = { n: g.nvote, ...g.verdict };
    if (g.phase === 'over') d.list = g.moves;
    return d;
  },
  mine: (g, id) => g.phase === 'over' ? null : isIn(g, id) ? g.phase === 'vote' ? { vote: g.vote.votes[id] || null } : null : g.phase === 'vote' && voters(g).includes(id) ? { ...seen(g), vote: g.vote.votes[id] || null } : seen(g),
  stream: g => g.opts.air === 'bans' ? seen(g) : null,
  // the last one standing, or (ended by a host after somebody was knocked out) everyone still in. Then by how long people lasted
  result(g) {
    const l = alive(g), fell = g.down.some(d => d.why !== 'left'); if (!l.length || !(fell || l.length === 1 && g.moves.length)) return null;
    return [...l, ...g.down.map(d => d.id).reverse()].map((id, i) => ({ id, name: g.players.find(p => p.id === id).name, score: '', rank: i < l.length ? 1 : i + 1 }));
  },
  extra: { alike, meant, VERDICT_MS, TOKENS },
});
// the bans, for the knocked out, for people watching and (opts.air) for viewers
function seen(g) { return { list: bans(g), match: g.vote ? g.vote.match : null }; }
