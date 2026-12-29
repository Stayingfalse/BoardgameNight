// Werewords: a hidden word, yes/no questions out loud, and Werewolves who'd rather you never got there. Rules only: docs/GAMES.md.
// Everyone gets a secret role (g.roles: wolf, seer or townsfolk); one of them is also the Mayor, who knows the word and answers with buttons.
// late: time or answers ran out; the Mayor says whether somebody just got it. found, once sure: a few seconds to take it back, before the word comes out.
// Phases: word (the Mayor picks) → look (everyone looks at their card) → ask (the clock) → found (the clock stops, the Mayor says who got it) → hunt (guessed: the Werewolves name the Seer) or
// vote (not guessed: who's a Werewolf?) → tally (who was named, not yet what they are) → reveal (the cards turn over) → over.
// Winner: 'town' (the Townsfolk) or 'werewolf' (the Werewolves).
'use strict';
const { game, pick, shuffle, text, playing, inIt, draw, winners, hold: keepOpen } = require('./_kit'), WORDS = require('./werewords-words');
const MIN = 3, SEC = 1000, TIME = { word: 90, look: 60, found: 20, late: 20, sure: 6, hunt: 45, vote: 60, tally: 6, reveal: 11 }; // sure: how long the Mayor can still take "found" back
const TOKENS = { yn: 36, maybe: 12, near: 2 }, USES = { yes: 'yn', no: 'yn', maybe: 'maybe', close: 'near', off: 'near' }; // which pile an answer is paid from
const dealt = g => Object.keys(g.roles), here = g => dealt(g).filter(id => inIt(g, id)), wolves = g => dealt(g).filter(id => g.roles[id] === 'werewolf');
const isIn = (g, id) => Object.hasOwn(g.roles, id), knows = (g, id) => id === g.mayor || g.roles[id] === 'werewolf' || g.roles[id] === 'seer';
const asker = (g, id) => typeof id === 'string' && id !== g.mayor && isIn(g, id) ? id : null; // who an answer was for, if the Mayor said so
const go = (g, phase, now, secs = TIME[phase]) => { g.phase = phase; g.endsAt = now + secs * SEC; };

// the cards for n people: two Werewolves from six up; from five up there's a Seer half of the time, and nobody is told
function deck(n, seer = Math.random() < .5) { const f = n >= 6 ? 2 : 1, o = n >= 5 && seer ? 1 : 0; return [...Array(f).fill('werewolf'), ...Array(o).fill('seer'), ...Array(n - f - o).fill('townsfolk')]; }
function clear(g) { Object.assign(g, { roles: {}, mayor: null, word: null, choices: [], ready: [], tokens: { ...TOKENS }, log: [], logN: 0, by: null, hunt: {}, lastHunt: null, votes: {}, named: [], how: null, side: null, auto: false, undone: null, news: null, end: '', left: 0, closing: false, voteEnd: 0, sure: false, was: '' }); }
// everyone is Mayor once before anyone is again (g.memo.mayors, also over later games in this room), and never twice in a row
function mayor(g, ids) {
  const m = g.memo; let l = ids.filter(id => !(m.mayors || []).includes(id));
  if (!l.length) { m.mayors = []; l = ids; }
  const o = l.filter(id => id !== m.lastMayor); return pick(o.length ? o : l); // also when the first deal after everyone's had a turn is dealt again
}
function deal(g, now, why = '') {
  clear(g); const ids = shuffle(playing(g).map(p => p.id)); if (ids.length < MIN) return stop(g);
  const cards = deck(ids.length); ids.forEach((id, i) => { g.roles[id] = cards[i]; });
  g.mayor = mayor(g, ids); g.choices = draw(g, 'words', WORDS, 3); g.deal = (g.deal || 0) + 1; g.why = why; go(g, 'word', now);
}
function stop(g) { g.side = null; g.phase = 'over'; g.endsAt = null; } // nobody wins
function choose(g, word, now) { g.word = word; go(g, 'look', now); }
function allReady(g, now) { if (here(g).every(id => g.ready.includes(id))) startAsking(g, now); }
function startAsking(g, now) { g.memo.mayors = [...(g.memo.mayors || []), g.mayor]; g.memo.lastMayor = g.mayor; go(g, 'ask', now, g.opts.mins * 60); }
function win(g, side, how, now) { g.side = side; g.how = how; g.memo.rounds = g.round; go(g, 'reveal', now); }
// the word was guessed: with a Seer about, the Werewolves get their chance
function guessed(g, now) { if (dealt(g).some(id => g.roles[id] === 'seer')) go(g, 'hunt', now); else win(g, 'town', 'word', now); }
function endHunt(g, now) { if (!g.lastHunt) return win(g, 'town', 'word', now); g.named = [g.lastHunt]; g.how = 'hunt'; go(g, 'tally', now); }
function endVote(g, now) {
  const n = {}; for (const id of Object.values(g.votes)) n[id] = (n[id] || 0) + 1; const top = Math.max(0, ...Object.values(n));
  g.named = Object.keys(n).filter(id => n[id] === top); g.how = 'vote'; go(g, 'tally', now); // nobody named, or a tie: the Werewolves get away
}
function judge(g, now) {
  const role = g.named.length === 1 ? g.roles[g.named[0]] : null;
  if (g.how === 'hunt') win(g, role === 'seer' ? 'werewolf' : 'town', role === 'seer' ? 'seer' : 'miss', now);
  else win(g, role === 'werewolf' ? 'town' : 'werewolf', role === 'werewolf' ? 'caught' : g.named.length === 1 ? 'wrong' : g.named.length ? 'tie' : 'none', now);
}
function huntDone(g) { const f = wolves(g).filter(id => inIt(g, id)), n = f.map(id => g.hunt[id]); return n.length > 0 && !!n[0] && n.every(x => x === n[0]); }
function startVote(g, now, end) { g.end = end; go(g, 'vote', now); g.voteEnd = g.endsAt; }
// once everyone has voted there are a few seconds left to change your mind; each change starts them again, never past the vote's own end
const hold = (g, now) => keepOpen(g, voteDone(g), now);
function late(g, now, end) { g.end = end; if (!inIt(g, g.mayor)) return startVote(g, now, end); g.left = Math.max(SEC, g.endsAt - now); go(g, 'late', now); }
function voteDone(g) { return here(g).length > 0 && here(g).every(id => Object.hasOwn(g.votes, id)); }
// what happens when a phase's time is up, or a host moves things along
function next(g, now) {
  if (g.phase === 'word') { g.auto = true; choose(g, pick(g.choices), now); }
  else if (g.phase === 'look') startAsking(g, now);
  else if (g.phase === 'ask') late(g, now, 'time');
  else if (g.phase === 'late') startVote(g, now, g.end);
  else if (g.phase === 'found') guessed(g, now);
  else if (g.phase === 'hunt') endHunt(g, now);
  else if (g.phase === 'vote') endVote(g, now);
  else if (g.phase === 'tally') judge(g, now);
  else { g.phase = 'over'; g.endsAt = null; }
}

module.exports = game({
  kind: 'werewords', name: 'Werewords', hint: 'Played here · 3–10', sort: 20, min: MIN, max: 10,
  options: [
    { key: 'mins', label: 'Time to find the word', def: 4, values: [[3, '3 min'], [4, '4 min'], [5, '5 min']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'The roles come out at the end either way.', def: 'word', values: [['word', 'The secret word'], ['all', 'The word and the roles'], ['none', 'Neither']] },
  ],
  start(g, now) { g.round = (g.memo.rounds || 0) + 1; deal(g, now); },
  moves: {
    pick(g, me, b, now) { if (g.phase !== 'word' || me.id !== g.mayor) return 'Only the Mayor picks the word'; const w = Number.isInteger(b.i) ? g.choices[b.i] : null; if (!w) return 'Pick one of the three words'; choose(g, w, now); },
    own(g, me, b, now) { if (g.phase !== 'word' || me.id !== g.mayor) return 'Only the Mayor picks the word'; const w = text(b.word, 40); if (!w) return 'Type a word first'; choose(g, w, now); },
    ready(g, me, b, now) { if (g.phase !== 'look') return 'Not now'; if (!isIn(g, me.id)) return 'You\'re in from the next game'; if (!g.ready.includes(me.id)) g.ready.push(me.id); allReady(g, now); },
    answer(g, me, b, now) {
      if (!['ask', 'late', 'found'].includes(g.phase) || me.id !== g.mayor) return 'Only the Mayor answers';
      if (b.a === 'correct') {
        const by = asker(g, b.by); if (g.phase === 'found' && g.sure && g.by === by) return;
        if (g.phase !== 'found') { g.was = g.phase; if (g.phase === 'ask') g.left = Math.max(SEC, g.endsAt - now); g.undone = null; g.log.push({ n: ++g.logN, a: 'correct', to: by }); }
        g.by = by; g.sure = true; go(g, 'found', now, TIME.sure); return;
      }
      if (g.phase !== 'ask') return g.phase === 'late' ? 'No more answers' : 'The word has been found';
      if (typeof b.a !== 'string' || !Object.hasOwn(USES, b.a)) return 'No such answer';
      const pile = USES[b.a]; if (g.tokens[pile] < 1) return 'None of those left';
      g.tokens[pile]--; g.undone = null; g.log.push({ n: ++g.logN, a: b.a, to: asker(g, b.to) }); if (!g.tokens.yn) late(g, now, 'answers'); // out of Yes / No: out of questions
    },
    // said out loud: the clock stops and everyone hears about it, then the Mayor says who got it (answer {a: 'correct', by}) or takes it back
    correct(g, me, b, now) { if (g.phase !== 'ask' || me.id !== g.mayor) return 'Only the Mayor answers'; g.left = Math.max(SEC, g.endsAt - now); g.undone = null; g.was = 'ask'; g.sure = false; g.by = null; g.log.push({ n: ++g.logN, a: 'correct', to: asker(g, b.to) }); go(g, 'found', now); },
    nobody(g, me, b, now) { if (g.phase !== 'late' || me.id !== g.mayor) return 'Only the Mayor answers'; startVote(g, now, g.end); },
    back(g, me, b, now) { if (g.phase !== 'found' || me.id !== g.mayor) return 'Only the Mayor answers'; g.log.pop(); g.by = null; g.sure = false; if (g.was === 'late') go(g, 'late', now); else { g.phase = 'ask'; g.endsAt = now + g.left; } g.news = { k: 'false', at: now, n: g.logN }; },
    undo(g, me, b, now) { // also the answer that used up the last Yes or No: the clock runs on
      const end = g.phase === 'late' && g.end === 'answers'; if (g.phase !== 'ask' && !end || me.id !== g.mayor) return 'Only the Mayor answers'; const l = g.log.pop(); if (!l) return 'Nothing to take back';
      if (end) { g.phase = 'ask'; g.end = ''; g.endsAt = now + g.left; }
      g.tokens[USES[l.a]]++; g.undone = { ...l, i: g.log.length + 1 }; g.news = { ...g.undone, k: 'undo', at: now, n: g.logN }; },
    name(g, me, b, now) { // a Werewolf names the Seer. Two Werewolves: done when they agree; when time runs out the last name counts
      if (g.phase !== 'hunt' || g.roles[me.id] !== 'werewolf') return 'Not now'; if (typeof b.id !== 'string' || !isIn(g, b.id) || g.roles[b.id] === 'werewolf') return 'Pick somebody else';
      g.hunt[me.id] = g.lastHunt = b.id; if (huntDone(g)) endHunt(g, now);
    },
    vote(g, me, b, now) {
      if (g.phase !== 'vote') return 'Not now'; if (!isIn(g, me.id)) return 'You\'re in from the next game'; if (typeof b.id !== 'string' || !isIn(g, b.id)) return 'Pick one of the players'; if (b.id === me.id) return 'Pick somebody else';
      if (g.votes[me.id] === b.id) return; g.votes[me.id] = b.id; hold(g, now);
    },
  },
  host: {
    on(g, b, now) { if (b.at === g.phase) next(g, now); }, // at: the phase the host was looking at, so a double tap doesn't skip two
    redeal(g, b, now) { if (!['word', 'look', 'ask', 'late', 'found'].includes(g.phase)) return 'Too late for that'; deal(g, now, 'redeal'); },
  },
  tick: next,
  left(g, p, now) {
    if (!isIn(g, p.id)) return;
    if (g.phase === 'word' || g.phase === 'look') return deal(g, now, 'left');
    if (g.phase === 'ask') {
      if (!wolves(g).some(id => inIt(g, id))) return win(g, 'town', 'gone', now); // no Werewolves left to fool anyone
      if (here(g).length < MIN) return stop(g); if (p.id === g.mayor) return deal(g, now, 'mayor'); // nobody else may know the word: start again
    } else if (g.phase === 'hunt') { if (!wolves(g).some(id => inIt(g, id)) || huntDone(g)) endHunt(g, now); } else if (g.phase === 'vote') hold(g, now);
    else if (g.phase === 'late') { if (!wolves(g).some(id => inIt(g, id))) win(g, 'town', 'gone', now); else if (p.id === g.mayor) startVote(g, now, g.end); }
    else if (g.phase === 'found') { if (!wolves(g).some(id => inIt(g, id))) win(g, 'town', 'gone', now); else if (p.id === g.mayor) guessed(g, now); }
  },
  joined(g, p, now) { if (g.phase === 'word' || g.phase === 'look') deal(g, now, 'joined'); else if (g.phase === 'vote') hold(g, now); }, // later on: in from the next game, unless they were dealt in and came back
  active: g => ['word', 'ask', 'late'].includes(g.phase) || g.phase === 'found' && !g.sure ? [g.mayor] : g.phase === 'look' ? here(g).filter(id => !g.ready.includes(id)) : g.phase === 'vote' ? here(g).filter(id => !Object.hasOwn(g.votes, id)) : [], // the hunt singles nobody out
  data(g) {
    const open = g.phase === 'reveal' || g.phase === 'over', after = ['hunt', 'vote', 'tally'].includes(g.phase) || open;
    return { round: g.round, deal: g.deal, why: g.why, mayor: g.mayor, dealt: g.players.map(p => p.id).filter(id => isIn(g, id)), ready: g.ready, wolves: wolves(g).length, tokens: g.tokens, log: g.log, undone: g.undone, news: g.news, auto: g.auto, by: g.by, sure: !!g.sure, ...(g.phase === 'late' ? { end: g.end } : {}),
      ...(after ? { word: g.word, end: g.end } : {}), ...(g.phase === 'vote' ? { voted: Object.keys(g.votes), closing: g.closing } : {}), ...(g.phase === 'tally' || open ? { named: g.named, votes: g.votes, how: g.how } : {}), ...(open ? { roles: g.roles, side: g.side } : {}) };
  },
  mine(g, id) {
    if (!isIn(g, id) || !inIt(g, id)) return null; const role = g.roles[id];
    return { role, word: knows(g, id) ? g.word : null, pals: role === 'werewolf' ? wolves(g).filter(x => x !== id) : [], ...(g.phase === 'word' && id === g.mayor ? { choices: g.choices } : {}),
      ...(g.phase === 'vote' ? { vote: g.votes[id] || null } : {}), ...(g.phase === 'hunt' && role === 'werewolf' ? { hunt: g.hunt, prey: dealt(g).filter(x => g.roles[x] !== 'werewolf') } : {}) };
  },
  // what viewers know (opts.air)
  stream(g) {
    const word = ['look', 'ask', 'late', 'found'].includes(g.phase), all = g.opts.air === 'all' && (word || ['hunt', 'vote', 'tally'].includes(g.phase));
    return g.opts.air === 'none' || !word && !all ? null : { ...(word ? { word: g.word } : {}), ...(all ? { roles: g.roles } : {}) };
  },
  result: g => g.side ? winners(g, dealt(g).filter(id => (g.roles[id] === 'werewolf') === (g.side === 'werewolf'))).filter(p => isIn(g, p.id)) : null, // someone who came too late to be dealt in isn't listed
  winner: g => g.side,
  extra: { deck, WORDS, TIME, TOKENS },
});
