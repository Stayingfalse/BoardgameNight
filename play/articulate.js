// Articulate, with the Discord bot's rules: teams race round a track by describing words. The talking happens on the call; this deals the words,
// runs the clock, moves the pieces and settles fouls. Page: assets/game-articulate.js, words: play/articulate-words.js.
'use strict';
const { game, pick, shuffle, playing, inIt, player, team, draw, winners } = require('./_kit');
const WORDS = require('./articulate-words'), { GLOBAL } = require('./articulate-global');
const ALL = ['red', 'blue', 'green', 'yellow'], CATS = ['object', 'nature', 'action', 'world', 'person', 'random'], SPINS = 'ar', EVERY = 8;
const GRACE_MS = 1500, FOUL_MS = 20e3, SPIN_MS = 25e3, WHIRL_MS = 4500, BONUS_MS = 30e3, REVIEW_MS = 90e3, HOLD_MS = 3e3; // GRACE: "Got it" this soon after the clock still counts
const T = g => ALL.slice(0, g.opts.teams), able = g => T(g).filter(t => team(g, t).length >= 2);

// ---- the track, one letter a square: s start (describes objects), the six categories by first letter, # Control, f finish
const track = n => { let next = 1, s = 's'; for (let i = 1; i < n; i++) s += i % EVERY ? CATS[next++ % 6][0] : '#'; return s + 'f'; };
const square = (g, t) => track(g.opts.size)[g.pos[t]], catOf = l => l === 's' ? 'object' : CATS.find(c => c[0] === l) || null; // null: any category (a ♠ square)
const step = (g, t, n) => { g.pos[t] = Math.max(0, Math.min(g.opts.size, g.pos[t] + n)); };
// the spinner, clockwise from the top: degrees and squares
const WHEEL = [[65, 0], [45, 2], [60, 0], [20, 3], [65, 0], [45, 2], [60, 0]];
const whirl = () => { const i = pick([...WHEEL.keys()].flatMap(k => Array(WHEEL[k][0]).fill(k))), from = WHEEL.slice(0, i).reduce((a, x) => a + x[0], 0); return { angle: Math.round(from + 3 + Math.random() * (WHEEL[i][0] - 6)), steps: WHEEL[i][1], target: null }; };

// ---- a turn. phase: ready → describing (↔ foul) → control | spin → spinning → bonus → recap; wait: not enough people for two teams;
// review: somebody pressed Feels Bad, so a host checks the score
const blank = () => ({ describers: [], cat: null, card: null, n: 0, got: [], passed: [], passes: 1, undo: false, until: null, left: null, foul: null, called: [], spin: null, control: null, cut: null, skipped: false, next: null, endsAt: null, back: null, bad: null, review: null, scored: 0, was: null, buzz: null, hold: null });
function deal(g) { const cat = g.phase === 'control' || !g.cat ? pick(CATS) : g.cat; g.card = { word: draw(g, 'words-' + cat, (g.opts.deck === 'global' ? GLOBAL : WORDS)[cat])[0], cat }; g.back = null; g.n++; }
// Whoever has described least goes next (two at a time in a team of three or more). Keeps those already chosen who are still here.
function choose(g) {
  const l = team(g, g.at), want = g.opts.pair && l.length > 2 ? 2 : 1, keep = g.describers.filter(id => l.some(p => p.id === id)).slice(0, want);
  const rest = l.filter(p => !keep.includes(p.id)).sort((a, b) => g.turns[a.id] - g.turns[b.id] || g.seq.indexOf(a.id) - g.seq.indexOf(b.id)).slice(0, want - keep.length).map(p => p.id);
  for (const id of rest) g.turns[id]++;
  g.describers = [...keep, ...rest];
}
// the turn of team t, or of the next one after it with at least two people
function begin(g, t) {
  const l = able(g), all = T(g), i = all.indexOf(t); Object.assign(g, blank(), { at: t });
  if (l.length < 2) { g.phase = 'wait'; return; }
  g.at = [...all.slice(i), ...all.slice(0, i)].find(x => l.includes(x)); g.no++; g.from = g.pos[g.at]; g.cat = catOf(square(g, g.at)); choose(g);
  if (g.pos[g.at] >= g.opts.size) { keep(g); control(g, 'finish'); } else g.phase = 'ready';
}
const after = (g, t) => { const l = T(g); return l[(l.indexOf(t) + 1) % l.length]; };
// The clock has stopped: move a square a word, then see what the piece landed on. A foul or a skipped turn moves nobody.
function stop(g, now, bad) {
  const n = bad ? 0 : g.got.length; g.cut = g.card && g.card.word; g.card = null; g.until = g.left = null; g.undo = false; g.back = null; if (!g.skipped) g.played = true;
  keep(g); if (g.bad) review(g, g.bad.by, n, now); else land(g, n, now);
}
function land(g, n, now) {
  g.scored = n; step(g, g.at, n); const sq = square(g, g.at);
  if (n && sq === 'f') control(g, 'finish', now); else if (n && sq === '#') control(g, 'square', now);
  else if (n && SPINS.includes(sq) && team(g, g.at).length) { g.phase = 'spin'; g.endsAt = now + SPIN_MS; } else recap(g, now);
}
// ---- Feels Bad. The turn as it was when the clock stopped, before the piece moved (g.snap), so a host can score it again: up to the next team's start.
const KEEP = ['at', 'no', 'from', 'cat', 'describers', 'got', 'passed', 'passes', 'cut', 'foul', 'called', 'skipped', 'played', 'pos', 'turns'];
function keep(g) { g.snap = JSON.parse(JSON.stringify(Object.fromEntries(KEEP.map(k => [k, g[k]])))); }
const FIXABLE = ['control', 'spin', 'bonus', 'recap', 'ready'], lands = (g, n) => Math.min(g.opts.size, g.snap.from + n);
const contest = g => g.last && g.snap && g.last.no === g.snap.no && g.last.control && g.last.control.word ? g.last.control : null; // the Control round of that turn, if it's been won
// phase: what to go back to when nothing changes (null: the piece hasn't moved yet)
function review(g, by, was, now, phase = null) { const c = phase && contest(g); g.review = { by, was, n: was, wonBy: c ? c.winner : null, team: c ? c.winner : null, phase, left: phase && g.endsAt ? Math.max(3e3, g.endsAt - now) : null }; g.phase = 'review'; g.endsAt = now + REVIEW_MS; }
function complain(g, id, now) {
  if (g.phase === 'describing' || g.phase === 'foul') { if (!g.bad) g.bad = { by: id }; return; } // looked at when the clock stops
  if (!g.snap || !FIXABLE.includes(g.phase)) return 'There\'s no score to look at right now'; review(g, id, g.last && g.last.no === g.snap.no ? g.last.n : g.scored, now, g.phase);
}
function judge(g, now) {
  const r = g.review, s = g.snap, moved = lands(g, r.n) !== lands(g, r.was), c = contest(g); g.review = null; g.bad = null;
  if (r.phase && !moved && r.team === r.wonBy) { g.phase = r.phase; g.endsAt = r.left ? now + r.left : null; return settle(g, now); }
  const l = g.last, turns = { ...g.turns, ...JSON.parse(JSON.stringify(s.turns)) };
  if (r.phase) { Object.assign(g, blank(), JSON.parse(JSON.stringify(s)), { turns, win: null }); g.describers = g.describers.filter(id => inIt(g, id)); }
  if (r.phase && !moved) { // the same squares, but another team won the Control round
    step(g, g.at, r.n); Object.assign(g, { scored: r.n, was: l.was, control: { ...c, winner: r.team } }); if (c.why === 'finish' && r.team === g.at) g.win = r.team; return recap(g, now);
  }
  if (r.n !== r.was) { g.was = r.was; if (r.n) g.foul = null, g.skipped = false; } land(g, r.n, now);
}

// one word for every team, no clock; the describers say who shouted it first (with buzzers: whoever buzzes first may guess, and they say yes or no)
function control(g, why, now) { choose(g); g.buzz = g.hold = null; g.phase = 'control'; g.endsAt = null; g.control = { why, winner: null, word: null, cat: null }; if (g.describers.length) deal(g); else recap(g, now); }
function recap(g, now) {
  g.next = g.control && g.control.winner || after(g, g.at); g.card = null; g.phase = 'recap';
  g.last = { team: g.at, no: g.no, n: g.scored, was: g.was, cat: g.cat, got: g.got, passed: g.passed, cut: g.cut, foul: g.foul, skipped: g.skipped, from: g.from, to: g.pos[g.at], spin: g.spin, control: g.control };
  g.endsAt = now + (g.win ? 7e3 : g.got.length || g.control ? 10e3 : 6e3);
}
const turnTo = (g, id) => g.describers.includes(id), against = (g, me) => me.team !== g.at;
function resume(g, now) { g.foul = null; g.phase = 'describing'; g.until = now + g.left; g.left = null; g.endsAt = g.until + GRACE_MS; }
function rule(g, me, foul, now) { if (!foul) return resume(g, now); g.foul.agreed = me ? me.id : null; stop(g, now, true); }
function spinIt(g, now) { g.spin = whirl(); g.phase = 'spinning'; g.endsAt = now + WHIRL_MS; }
function bonus(g, t, now) { step(g, t, t === g.at ? g.spin.steps : -g.spin.steps); g.spin.target = t; recap(g, now); }
const NOT = 'You\'re not describing right now', SOON = 'The clock isn\'t running';
// after somebody has gone (or changed teams): carry on without them
function settle(g, now) {
  if (g.phase === 'review') return; // seen to when the host is done
  const l = team(g, g.at), was = g.describers.length; g.describers = g.describers.filter(id => l.some(p => p.id === id));
  if (g.phase === 'ready') { if (l.length < 2) { g.no--; begin(g, g.at); } else choose(g); }
  else if (g.phase === 'describing' || g.phase === 'foul') {
    if (g.phase === 'foul' && !inIt(g, g.foul.by)) resume(g, now);
    if (!g.describers.length || g.describers.length === l.length) { if (g.phase === 'foul') resume(g, now); stop(g, now); } // nobody left to describe, or to guess: what they have counts
  } else if (['spin', 'spinning', 'bonus'].includes(g.phase)) { if (!l.length) recap(g, now); }
  else if (g.phase === 'control') { if (g.buzz && !inIt(g, g.buzz.by)) g.buzz = null; if (!l.length || playing(g).length === g.describers.length) recap(g, now); else if (!g.describers.length && (was || g.card)) { choose(g); g.buzz = null; deal(g); } } // the new describer may have been guessing: a new word
  else if (g.phase === 'wait' && able(g).length > 1) begin(g, g.at);
}
const settleIn = (g, p) => { const l = team(g, p.team).filter(q => q !== p).map(q => g.turns[q.id] || 0); g.turns[p.id] = Math.max(g.turns[p.id] || 0, l.length ? Math.min(...l) : 0); if (!g.seq.includes(p.id)) g.seq.push(p.id); };
const best = g => { const m = Math.max(...T(g).map(t => g.pos[t])); return g.win ? [g.win] : m > 0 ? T(g).filter(t => g.pos[t] === m) : []; };

module.exports = game({
  kind: 'articulate', name: 'Articulate', hint: 'Played here · 4–12', sort: 40, min: o => o.teams * 2, max: 12, teams: o => ALL.slice(0, o.teams), teamMin: 2,
  options: [
    { key: 'teams', label: 'Teams', def: 2, values: [2, 3, 4].map(n => [n, String(n)]) },
    { key: 'secs', label: 'Clock', def: 30, values: [30, 45, 60].map(n => [n, n + ' seconds']) },
    { key: 'size', label: 'Track', def: 48, values: [[24, 'Short (24 squares)'], [48, 'Full (48 squares)']] },
    { key: 'pair', label: 'Describers', help: 'Two describers see the same word and share the talking.', def: true, values: [[true, 'Two in teams of 3 or more'], [false, 'Always one']] },
    { key: 'see', label: 'Other teams can see the word', help: 'So they can call fouls. The team that\'s guessing never sees it.', def: true, values: [[true, 'Yes'], [false, 'No']] },
    { key: 'deck', label: 'Words', help: 'Global shows both names where they differ (Nappy / Diaper: either one counts), swaps very British words for ones known everywhere, and mixes in American and European ones.', def: 'base', values: [['base', 'Original'], ['global', 'Global']] },
    { key: 'zoo', label: 'Zoo Keeper mode', help: 'While a team is describing. Between turns everyone can talk.', def: 'off', values: [['off', 'Off'], ['all', 'Everyone else is muted'], ['team', 'The team only hear each other']] },
    { key: 'buzz', label: 'Buzzers', help: 'For words every team guesses. Only the describer is heard; buzz to get one guess.', def: false, values: [[false, 'Off'], [true, 'On']] },
    { key: 'air', stream: true, label: 'Viewers see', help: 'Or they can guess along.', def: 'word', values: [['word', 'The word being described'], ['none', 'Only the category']] },
  ],
  start(g) {
    const l = playing(g); Object.assign(g, { pos: Object.fromEntries(T(g).map(t => [t, 0])), turns: Object.fromEntries(l.map(p => [p.id, 0])), seq: shuffle(l.map(p => p.id)), no: 0, from: 0, last: null, win: null, played: false, snap: null, felt: {} });
    begin(g, pick(T(g)));
  },
  moves: {
    go(g, me, b, now) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'ready') return 'The clock has already been started'; g.phase = 'describing'; g.until = now + g.opts.secs * 1000; g.endsAt = g.until + GRACE_MS; deal(g); },
    // n: the word that was on the screen, so two describers tapping at once count it once
    got(g, me, b, now) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'describing') return SOON; if (b.n !== g.n) return; g.got.push(g.card.word); g.undo = true; if (g.from + g.got.length >= g.opts.size) { g.card = null; stop(g, now); } else deal(g); },
    pass(g, me, b) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'describing') return SOON; if (b.n !== g.n) return; if (!g.passes) return 'You\'ve used your pass'; g.passes--; g.passed.push(g.card.word); g.undo = false; const was = g.card; deal(g); g.back = was; },
    // the new word is worse: back to the one they passed. The pass stays used, and the new word counts as the passed one
    back(g, me, b) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'describing') return SOON; if (b.n !== g.n) return; if (!g.back) return 'There\'s no passed word to go back to'; g.passed.pop(); g.passed.push(g.card.word); g.card = g.back; g.back = null; g.n++; },
    undo(g, me, b) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'describing') return SOON; if (b.n !== g.n) return; if (!g.undo) return 'Nothing to take back'; g.got.pop(); g.undo = false; }, // a slip of the thumb: that word doesn't count
    // Calling a foul stops the clock. It stands when somebody else agrees; the caller, another opponent or a host can wave play on.
    foul(g, me, b, now) {
      if (g.phase !== 'describing') return SOON; if (!against(g, me)) return 'Only the other teams can call a foul'; if (g.called.includes(me.id)) return 'You\'ve already called one this turn';
      g.called.push(me.id); g.foul = { by: me.id, agreed: null }; g.left = Math.max(0, g.until - now); g.until = null; g.phase = 'foul'; g.endsAt = now + FOUL_MS;
    },
    agree(g, me, b, now) { if (g.phase !== 'foul') return 'Nobody has called a foul'; if (g.foul.by === me.id) return 'Somebody else has to agree'; rule(g, me, true, now); }, // own team: owning up
    playon(g, me, b, now) { if (g.phase !== 'foul') return 'Nobody has called a foul'; if (!against(g, me)) return 'That\'s for the other teams to say'; rule(g, me, false, now); },
    spin(g, me, b, now) { if (g.phase !== 'spin') return 'There\'s nothing to spin'; if (against(g, me)) return 'It\'s not your spin'; spinIt(g, now); },
    bonus(g, me, b, now) { if (g.phase !== 'bonus') return 'There\'s no bonus to use'; if (against(g, me)) return 'It\'s not your bonus'; if (!T(g).includes(b.team)) return 'No such team'; if (b.team !== g.at && !g.pos[b.team]) return 'They\'re still at the start'; bonus(g, b.team, now); },
    won(g, me, b, now) {
      if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'control') return 'There\'s no Control round now'; if (b.n !== g.n) return; if (!T(g).includes(b.team) || !team(g, b.team).length) return 'No such team';
      if (g.opts.buzz && (!g.buzz || g.buzz.team !== b.team)) return 'They have to buzz first'; Object.assign(g.control, { winner: b.team, ...g.card }); if (g.control.why === 'finish' && b.team === g.at) g.win = b.team; recap(g, now);
    },
    tie(g, me, b) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'control') return 'There\'s no Control round now'; if (b.n === g.n) { g.buzz = g.hold = g.endsAt = null; deal(g); } },
    buzz(g, me, b, now) {
      if (g.phase !== 'control' || !g.opts.buzz) return 'The buzzers aren\'t on'; if (turnTo(g, me.id)) return 'You\'re describing'; if (g.buzz) return g.buzz.by === me.id ? null : 'Somebody buzzed before you';
      if (g.hold && g.hold.team === me.team) return 'Your team has just guessed: give the others a moment'; g.buzz = { by: me.id, team: me.team }; g.hold = g.endsAt = null;
    },
    wrong(g, me, b, now) { if (!turnTo(g, me.id)) return NOT; if (g.phase !== 'control' || !g.buzz) return 'Nobody has buzzed'; if (b.by !== g.buzz.by) return; g.hold = { team: g.buzz.team }; g.buzz = null; g.endsAt = now + HOLD_MS; }, // the others get a head start
    // the score isn't right: a slip of the thumb, a rule nobody called. Once a turn for each person
    bad(g, me, b, now) { const no = g.phase === 'describing' || g.phase === 'foul' ? g.no : g.snap && g.snap.no; g.felt = g.felt || {}; if (g.felt[me.id] === no) return 'You\'ve already pressed it for this turn'; const e = complain(g, me.id, now); if (!e) g.felt[me.id] = no; return e; },
    next(g, me) { if (g.phase !== 'recap' || g.win) return 'The turn isn\'t over yet'; if (me.team !== g.next) return 'It\'s not your turn next'; begin(g, g.next); },
  },
  host: {
    skip(g, b, now) { // whatever is holding things up
      if (g.phase === 'wait' || g.win) return 'Nothing to skip';
      if (g.phase === 'review') { Object.assign(g.review, { n: g.review.was, team: g.review.wonBy }); judge(g, now); } else if (g.phase === 'recap') begin(g, g.next); else if (g.phase === 'ready') begin(g, after(g, g.at)); else if (g.phase === 'describing' || g.phase === 'foul') { g.foul = null; g.skipped = true; stop(g, now, true); } else recap(g, now);
    },
    check: (g, b, now) => complain(g, null, now), // a host who isn't playing
    // while checking: words that count for the turn, and who won its Control round. done: play on
    count(g, b) { const r = g.review; if (g.phase !== 'review') return 'Nobody is checking the score'; if (Number.isInteger(b.n) && b.n >= 0 && b.n <= g.opts.size) r.n = b.n; if (r.wonBy && T(g).includes(b.team)) r.team = b.team; },
    done(g, b, now) { if (g.phase !== 'review') return 'Nobody is checking the score'; judge(g, now); },
    rule(g, b, now) { if (g.phase !== 'foul') return 'Nobody has called a foul'; rule(g, null, !!b.foul, now); },
    shift(g, b, now) { // evens the teams out when people have left
      if (!['wait', 'ready', 'recap'].includes(g.phase)) return 'Wait until this turn is over'; const p = player(g, b.id); if (!p || p.out || !T(g).includes(b.team)) return 'No such player or team';
      p.team = b.team; settleIn(g, p); settle(g, now);
    },
  },
  joined(g, p, now) { settleIn(g, p); if (g.phase === 'wait') settle(g, now); },
  left: (g, p, now) => settle(g, now),
  tick(g, now) {
    if (g.phase === 'review') judge(g, now); else if (g.phase === 'control') g.hold = g.endsAt = null; else if (g.phase === 'describing') stop(g, now); else if (g.phase === 'foul') resume(g, now); else if (g.phase === 'spin') spinIt(g, now); // nobody agreed: play on
    else if (g.phase === 'spinning') { if (g.spin.steps) { g.phase = 'bonus'; g.endsAt = now + BONUS_MS; } else recap(g, now); } else if (g.phase === 'bonus') bonus(g, g.at, now);
    else if (g.win) { g.phase = 'over'; g.endsAt = null; } else begin(g, g.next);
  },
  active: g => g.phase === 'ready' ? g.describers : ['describing', 'spin', 'bonus'].includes(g.phase) ? team(g, g.at).map(p => p.id) : g.phase === 'foul' ? playing(g).filter(p => against(g, p) && p.id !== g.foul.by).map(p => p.id) : g.phase === 'control' ? g.buzz ? [...g.describers, g.buzz.by] : playing(g).map(p => p.id) : [],
  // the word under way is only in mine and stream; words guessed are public, words passed or cut off come out at the end of the turn
  data(g) {
    const live = g.phase === 'describing' || g.phase === 'foul', pos = { ...g.pos }; if (live) pos[g.at] = Math.min(g.opts.size, g.from + g.got.length);
    const r = g.phase === 'review' ? g.review : null; if (r && (!r.phase || r.n !== r.was)) Object.assign(pos, g.snap.pos, { [g.snap.at]: lands(g, r.n) });
    return { no: g.no, at: g.at, describers: g.describers, cat: g.cat, track: track(g.opts.size), pos, from: g.from, until: g.until, left: g.left, got: g.got, passes: g.passes, foul: g.foul, called: g.called, spin: g.spin, control: g.control, last: g.last, next: g.next, win: g.win, buzz: g.buzz, hold: g.hold, bad: g.bad, felt: Object.keys(g.felt || {}).filter(id => g.felt[id] === (live ? g.no : g.snap && g.snap.no)),
      fix: live || !!g.snap && FIXABLE.includes(g.phase), review: r && { by: r.by, was: r.was, n: r.n, wonBy: r.wonBy, team: r.team, at: g.snap.at, got: g.snap.got, stuck: g.snap.from >= g.opts.size } };
  },
  mine(g, id) {
    const p = player(g, id); if (!p || p.out || !g.card) return null; const w = { word: g.card.word, cat: g.card.cat };
    if (turnTo(g, id)) return { role: 'describer', ...w, n: g.n, undo: g.undo && g.got.at(-1) || null, back: g.back && g.back.word };
    return against(g, p) && (g.phase === 'foul' || g.phase === 'describing' && g.opts.see) ? { role: 'referee', ...w } : null; // everyone who judges a foul may see what it was about
  },
  stream: g => g.card && g.opts.air === 'word' ? { word: g.card.word, cat: g.card.cat } : null,
  result(g) { const l = g.pos && g.played ? best(g) : []; return l.length ? winners(g, g.players.filter(p => l.includes(p.team)).map(p => p.id)).map(r => ({ ...r, score: g.pos[r.team] })) : null; }, // ended early: whoever is ahead
  winner(g) { const l = best(g); return l.length === 1 ? l[0] : null; },
  extra: { track, WHEEL, WORDS, GLOBAL },
});
