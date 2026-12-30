// Jackbox games: they run on one host's computer, so that host shares the game's window (and its sound) with the room, over the same video layer as
// the cameras, as a second stream with its own id (assets/vdo.js, "Sharing a screen"). Players join on jackbox.tv with the code on that screen: we never
// see the code or the scores. The stream's id is the only secret: with it anybody can watch the screen (and read the code in the lobby), so people in the
// room get it, and the overlay once a host puts the game on stream.
// A game module (games.js) with no watcher; server.js hands it the actions that start with jb.
'use strict';
const { addResult } = require('./gamecity');
const meta = { kind: 'jackbox', prefix: 'jb', data: 'jb', name: 'Jackbox', site: 'Jackbox', box: '/assets/jackbox.svg', teams: [], enabled: true, inApp: true, manual: true };
const fresh = host => ({ host, sid: '', sound: false, air: false, vol: 50 });

// {t: table, s: room state, me, isHost} -> an error, or null
function act({ t, s, me, isHost }, b) {
  const g = t.jb;
  if (!isHost) return 'Only hosts can do that';
  switch (b.action) {
    case 'jbShare': { // on: this host's page is sending the screen as sid; off: only the one who shares
      if (!b.on) { if (g.host === me.id && (!b.sid || b.sid === g.sid)) { g.sid = ''; g.sound = false; } return null; }
      if (!/^bgs[A-Za-z0-9]{16,32}$/.test(b.sid || '')) return 'Bad stream id';
      if (g.host !== me.id) g.air = false; // somebody else's screen: look at it before viewers do
      Object.assign(g, { host: me.id, sid: b.sid, sound: !!b.sound }); t.status = 'playing'; return null;
    }
    case 'jbAir': if (b.on && !g.sid) return 'Share the game first'; g.air = !!b.on; return null;
    case 'jbVol': g.vol = Math.max(0, Math.min(100, Math.round(+b.vol) || 0)); return null; // on the stream
    case 'jbResult': return addResult(meta, s, b);
  }
  return 'Unknown action';
}
module.exports = { ...meta, fresh, act, parseLink: () => null, roomUrl: () => '', watch: () => () => {}, refresh() {},
  pub: g => ({ host: g.host, shared: !!g.sid, sound: g.sound, air: g.air, vol: g.vol }),
  mine: g => ({ sid: g.sid }), stream: g => ({ sid: g.air ? g.sid : '' }) };
