// Game modules: games Boardgame Night follows live in a room (besides BGA tables, which bga.js reads).
// To add a game, write a module like codenames.js or secrethitler.js and list it here. A module exports:
//   kind      'secrethitler' (table.kind), prefix 'sh' (table.id = prefix + ':' + room id), data 'sh' (table[data] = info[data]: the game's own board data)
//   name      shown as the game's name; box: picture for tonight's list; teams: ['liberal','fascist'] (a team wins: the host's "Record result" menu)
//   enabled   false when the server isn't set up for it (its links are then not accepted)
//   parseLink(text) -> room id | null; roomUrl(id) -> the link players open
//   watch(id, cb) -> unwatch: one shared watcher per room id; cb(info) with info = { status: loading|recruiting|playing|finished|gone, turns, note, error,
//             match (a new value = a new game in the same room), players [{id,name,order,team?,role?}], active [ids], result? [{id,name,rank,score,team}], [data] }
//   refresh(id): read the room again now
// The pages draw a module's board from assets/games/<kind>.js (window.GAME_UI[kind]); Codenames' drawing is still built into room.html/overlay.html.
'use strict';
const list = [require('./codenames'), require('./secrethitler')];
const byKind = k => list.find(g => g.kind === k) || null;
const of = t => (t && t.kind && byKind(t.kind)) || null;
module.exports = { list, byKind, of };
