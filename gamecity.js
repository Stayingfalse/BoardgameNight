// Game.City (https://game.city): TV party games with phones as controllers. Nothing can be read from it: the page is another site in a frame, so
// neither its address nor its scores reach us. One host signs in and opens a lobby in the frame on their page, and gives us the four-letter room
// code. Everyone else then sees that host's big screen through Game.City Connect (/connect?code=), and joins as a player with /join?qrCode=.
// Connect allows 8 screens: one is kept for the stream, so 7 people get one (the host looks at the real thing, which doesn't count).
// The stream's is OBS's "BGA table" source showing /r/CODE/bga (tv.html), shared by both overlays; tv in the public part says it's there.
// The code lets anybody join the game, so it stays out of the public state: people in the room get it, and the overlay once a host puts the game on stream.
// A game module (games.js) with no watcher; server.js hands it the actions that start with gc.
'use strict';
const SCREENS = 7;
const meta = { kind: 'gamecity', prefix: 'gc', data: 'gc', name: 'Game.City', site: 'Game.City', box: '/assets/logo-gamecity.png', teams: [], enabled: true, inApp: true, manual: true };
const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n);

// "X2JX", or a link from Game.City with the code in it
function codeIn(v) {
  const s = String(v || '').trim().slice(0, 500), m = /^[a-z0-9]{4}$/i.exec(s) || /[?&](?:code|qrCode|mirror)=([a-z0-9]{4})(?![a-z0-9])/i.exec(s);
  return m ? (m[1] || m[0]).toUpperCase() : '';
}
// scores that can't be read (Game.City, Jackbox): a host says what was played and who won
function addResult(mod, s, b) {
  const won = new Set(Array.isArray(b.winners) ? b.winners.map(String) : []);
  s.games.push({ tableId: mod.prefix + ':' + Date.now().toString(36), game: mod.kind, gameName: clean(b.name, 40) || mod.name, box: mod.box, ended: Date.now(), cancelled: false,
    standings: s.people.filter(p => !p.away || won.has(p.id)).map(p => ({ bgaId: p.id, name: p.name, rank: won.has(p.id) ? 1 : 0, score: '', personId: p.id })) });
  return null;
}
const fresh = host => ({ host, tab: false, code: '', air: false, screens: [] });

// {t: table, s: room state, me, isHost, on(id): page open?} -> an error, or null
function act({ t, s, me, isHost, on }, b) {
  const g = t.gc;
  if (b.action === 'gcScreen') { // a place among the Connect screens
    if (!b.on) { g.screens = g.screens.filter(x => x !== me.id); return null; }
    if (!g.code) return 'The host hasn\'t shared the game yet';
    if (g.screens.includes(me.id)) return null;
    if (g.screens.length >= SCREENS) g.screens = g.screens.filter(on); // people who closed the page give theirs up
    if (g.screens.length >= SCREENS) return `All ${SCREENS} screens are taken. You can still play on your phone.`;
    g.screens.push(me.id); return null;
  }
  if (!isHost) return 'Only hosts can do that';
  switch (b.action) {
    case 'gcCode': {
      const code = b.code ? codeIn(b.code) : ''; if (b.code && !code) return 'That isn\'t a Game.City room code. It\'s the four letters or numbers in the lobby.';
      if (code !== g.code) Object.assign(g, { code, air: false, screens: [] });
      t.status = code ? 'playing' : 'recruiting'; return null;
    }
    case 'gcAir': if (b.on && !g.code) return 'Share the room code first'; g.air = !!b.on; return null;
    case 'gcTab': g.tab = !!b.on; g.screens = g.screens.filter(x => x !== me.id); return null;
    case 'gcHost': t.gc = fresh(me.id); t.status = 'recruiting'; return null; // another host opens a lobby on their page instead
    case 'gcResult': return addResult(meta, s, b);
  }
  return 'Unknown action';
}
module.exports = { ...meta, SCREENS, codeIn, addResult, clean, fresh, act, parseLink: () => null, roomUrl: () => '', watch: () => () => {}, refresh() {},
  pub: (g, tv) => ({ tv: !!tv, host: g.host, tab: g.tab, shared: !!g.code, air: g.air, screens: g.screens, max: SCREENS }),
  mine: g => ({ code: g.code }), stream: g => ({ code: g.air ? g.code : '' }) };
