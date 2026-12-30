// Game modules: games Boardgame Night follows live in a room (besides BGA tables, which bga.js reads).
// To add a game, write a module like codenames.js or secrethitler.js and list it here. A module exports:
//   kind      'secrethitler' (table.kind), prefix 'sh' (table.id = prefix + ':' + room id), data 'sh' (table[data] = info[data]: the game's own board data)
//   name      shown as the game's name; box: picture for tonight's list; teams: ['liberal','fascist'] (a team wins: the host's "Record result" menu)
//   enabled   false when the server isn't set up for it (its links are then not accepted)
//   parseLink(text) -> room id | null; roomUrl(id) -> the link players open
//   watch(id, cb) -> unwatch: one shared watcher per room id; cb(info) with info = { status: loading|recruiting|playing|finished|gone, turns, note, error,
//             match (a new value = a new game in the same room), players [{id,name,order,team?,role?}], active [ids], result? [{id,name,rank,score,team}], [data] }
//   refresh(id): read the room again now
// Games played in the room itself (Wavelength…) are play/<kind>.js, made with play/_kit.js and found by themselves: see docs/GAMES.md.
// Here they get the same fields as the others, plus native: true and rules (the game). server.js keeps their state and calls rules.act / tick.
// The pages draw a module's board from assets/game-<kind>.js (window.GAME_UI[kind]); Codenames' drawing is still built into room.html/overlay.html.
'use strict';
const fs = require('fs'), path = require('path');
const native = fs.readdirSync(path.join(__dirname, 'play')).filter(f => /^[a-z0-9]+\.js$/.test(f)).map(f => {
  try { const g = require('./play/' + f); if (g.kind !== f.slice(0, -3)) throw new Error('kind is ' + g.kind); return g; } catch (e) { console.error('!! play/' + f + ' left out:', e.message); return null; } // one broken game doesn't stop the rest
}).filter(Boolean).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name))
  .map(g => ({ kind: g.kind, prefix: g.kind, data: 'play', name: g.name, hint: g.hint, box: `/assets/${g.kind}.svg`, teams: [], enabled: true, inApp: true, native: true, rules: g, parseLink: () => null, roomUrl: () => '', refresh() {} }));
const list = [require('./codenames'), require('./secrethitler'), require('./gamecity'), ...require('./party').list, ...native];
const byKind = k => list.find(g => g.kind === k) || null;
const of = t => (t && t.kind && byKind(t.kind)) || null;
module.exports = { list, byKind, of };
