// Party games that run on one host's computer (Jackbox, Big Potato, and any other with a page where players join): that host shares the game's window or
// tab (and its sound) with the room, over the same video layer as the cameras, as a second stream with its own id (assets/vdo.js, "Sharing a screen").
// Players join on the game's own page with the code on that screen: we never see the code or the scores. What stays out of the public state: the stream's
// id (with it anybody can watch the screen, and read the code in the lobby) and a join link a host pasted (it may hold the code). People in the room get
// both, and the overlay the stream once a host puts the game on stream.
// Three game modules (games.js) with no watcher; server.js hands them the actions that start with ps. What the pages show for each: assets/game-party.js.
'use strict';
const { addResult, clean } = require('./gamecity');
const fresh = host => ({ host, sid: '', sound: false, air: false, vol: 50, join: '' });

// a web address to join at: https, a real host name (never an IP or a name inside our network), rebuilt from its parts
function joinLink(v) {
  const s = String(v || '').trim().slice(0, 300); if (!s) return '';
  try { const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d+(\/|$)/.test(s) ? s : 'https://' + s); if (u.protocol === 'http:') u.protocol = 'https:';
    return u.protocol === 'https:' && !u.username && !u.password && !u.port && /^([a-z0-9-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/i.test(u.hostname) && !/\.(local|localhost|internal|lan|home|arpa)$/i.test(u.hostname) ? u.href : null; } catch { return null; }
}
// {t: table, s: room state, me, isHost} -> an error, or null
function act(meta, { t, s, me, isHost }, b) {
  const g = t.ps;
  if (!isHost) return 'Only hosts can do that';
  switch (b.action) {
    case 'psShare': { // on: this host's page is sending the screen as sid; off: only the one who shares
      if (!b.on) { if (g.host === me.id && (!b.sid || b.sid === g.sid)) { g.sid = ''; g.sound = false; } return null; }
      if (!/^bgs[A-Za-z0-9]{16,32}$/.test(b.sid || '')) return 'Bad stream id';
      if (g.host !== me.id) g.air = false; // somebody else's screen: look at it before viewers do
      Object.assign(g, { host: me.id, sid: b.sid, sound: !!b.sound }); t.status = 'playing'; return null;
    }
    case 'psInfo': { // any other game: what it's called and where players join
      if (meta.kind !== 'party') return 'This game has its own join page';
      const u = joinLink(b.url); if (u === null) return 'That join link doesn\'t look right. It\'s the address players open, like example.com or example.com/ABCD.';
      g.join = u; t.gameName = clean(b.name, 40) || meta.name; return null;
    }
    case 'psAir': if (b.on && !g.sid) return 'Share the game first'; g.air = !!b.on; return null;
    case 'psVol': g.vol = Math.max(0, Math.min(100, Math.round(+b.vol) || 0)); return null; // on the stream
    case 'psResult': return addResult({ ...meta, name: t.gameName || meta.name }, s, b);
  }
  return 'Unknown action';
}
const game = (kind, name, box) => {
  const meta = { kind, prefix: 'ps', data: 'ps', name, site: name, box, teams: [], enabled: true, inApp: true, manual: true };
  return { ...meta, fresh, act: (x, b) => act(meta, x, b), parseLink: () => null, roomUrl: () => '', watch: () => () => {}, refresh() {},
    pub: g => ({ host: g.host, shared: !!g.sid, sound: g.sound, air: g.air, vol: g.vol }),
    mine: g => ({ sid: g.sid, join: g.join }), stream: g => ({ sid: g.air ? g.sid : '' }) };
};
module.exports = { joinLink, list: [game('jackbox', 'Jackbox', '/assets/logo-jackbox.png'), game('bigpotato', 'Big Potato', '/assets/logo-bigpotato.png'), game('party', 'Party game', '/assets/party.svg')] };
