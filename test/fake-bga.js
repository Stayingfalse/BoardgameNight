// A fake Board Game Arena for tests: tableview (token + cookie), tableinfos, a game page with the spectator bootstrap, and a tiny
// Centrifugo-like websocket. Control it with POST /_ctl {id, status?, players?, result?, active?, login?, account?}.
// Signing in: /account (requestToken) and POST /account/auth/loginUserWithPassword.html accept BOT.user / BOT.pass and set a session
// cookie; a table with {account:true} shows tableview, tableinfos and its game page only to that session (else: the sign-in page).
// POST /_acct {pass?, logout?} changes the password / ends every session; GET /_acct → {signins, tries}.
// Run: PORT=4100 node test/fake-bga.js, then start the app with BGA_BASE=BGA_INFO_BASE=http://127.0.0.1:4100 BGA_WS=ws://127.0.0.1:4100/ws
// Also a fake codenames.game (Socket.IO v4, namespace /cno2) at CN_LOBBY=http://127.0.0.1:4100/cn: the lobby sends updateServerURL to /cn/0,
// which answers createdMatch, sync, patch and matchData. Drive it with POST /_cn {room, players?, teams?, phase?, active?, clue?, by? (clue giver in the log), tip? {i,pid,on}, reveal?, logGuess? (log the reveal), noLog? (sync without the log), gameover?, next?, open?}.
const http = require('http'), crypto = require('crypto');
const PORT = +process.env.PORT || 4100;
const BOT = { user: 'botacct', pass: 'pw', sess: 'bot1', signins: 0, tries: 0 };
const signedIn = req => new RegExp('TournoiEnLigneid=' + BOT.sess + '(;|$)').test(req.headers.cookie || '');
const tables = {}; // id -> {status, game, server, players:[{id,name,order}], result, active:[], login}
const subs = new Map(); // channel -> Set(socket)
const T = id => tables[id] = tables[id] || { status: 'open', game: 'carcassonne', server: '8', players: [], result: null, active: [], login: false };
function info(id) {
  const t = tables[id]; if (!t) return { status: 1, data: { pma: false, thumbs: [] } };
  const players = {}; t.players.forEach(p => { players[p.id] = { id: p.id, fullname: p.name, table_order: String(p.order), avatar: '_def_1' }; });
  return { status: 1, data: { id, status: t.status, game_name: t.game, gameserver: t.server, players, cancelled: '0',
    result: t.result ? { player: t.result.map(r => ({ player_id: r.id, name: r.name, gamerank: String(r.rank), score: String(r.score) })) } : undefined } };
}
function push(id, events) {
  const msg = JSON.stringify({ push: { channel: '/table/t' + id, pub: { data: { data: events } } } }) + '\n';
  for (const s of subs.get('/table/t' + id) || []) wsSend(s, msg);
}
// ---- fake Codenames: room -> {match, n (state id), players [{id,name}], creds {creds: pid}, G, ctx, socks}
const cn = {};
const WORDS = 'APPLE BANK CASTLE DRAGON EAGLE FIRE GHOST HOTEL ICE JAM KING LEMON MOON NIGHT OCEAN PIANO QUEEN ROBOT SHARK TOWER UNICORN VAMPIRE WHALE YARD ZEBRA'.split(' ');
const KEY = ['red', 'blue', 'red', 'neutral', 'blue', 'red', 'black', 'blue', 'neutral', 'red', 'blue', 'red', 'neutral', 'blue', 'red', 'neutral', 'blue', 'red', 'neutral', 'blue', 'red', 'neutral', 'blue', 'red', 'neutral'];
const CNR = room => cn[room] = cn[room] || { match: 'm1', n: 0, players: [], creds: {}, G: { teams: { red: { spymasters: {}, operatives: {} }, blue: { spymasters: {}, operatives: {} } } }, ctx: { phase: 'lobby' }, socks: new Set() };
const cnState = r => ({ _stateID: r.n, G: r.G, ctx: r.ctx });
const cnSend = (sock, ev, ...a) => wsSend(sock, '42/cno2,' + JSON.stringify([ev, ...a]));
const cnMeta = r => r.players.map(p => ({ id: +p.id, name: p.name, isConnected: true }));
function cnPatch(r, logs) {
  const prev = r.n; r.n++;
  const ops = [{ op: 'replace', path: '/G', value: r.G }, { op: 'replace', path: '/ctx', value: r.ctx }, { op: 'replace', path: '/_stateID', value: r.n }];
  for (const s of r.socks) cnSend(s, 'patch', r.match, prev, r.n, ops, logs || [], Date.now());
}
async function cnCtl(o) {
  const r = CNR(o.room);
  if (o.open !== undefined) r.closed = !o.open;
  if (o.next) { // "Play again": a new match, teams kept as operatives, new board
    r.match = 'm' + (+r.match.slice(1) + 1); r.n = 0; r.ctx = { phase: 'lobby' };
    for (const t of ['red', 'blue']) { Object.assign(r.G.teams[t].operatives, r.G.teams[t].spymasters); r.G.teams[t].spymasters = {}; }
    r.log = []; delete r.G.gameover; r.G.cardsDealed = false; r.G.grid = []; r.G.coverCards = [];
    for (const s of r.socks) cnSend(s, 'playNextMatch', o.room); return;
  }
  if (o.noLog !== undefined) r.noLog = !!o.noLog; // a sync without the move log
  let names = false;
  if (o.players) { o.players.forEach(p => { if (!r.players.some(q => q.id === String(p.id))) r.players.push({ id: String(p.id), name: p.name }); }); names = true; }
  if (o.teams) for (const [pid, tr] of Object.entries(o.teams)) { // {pid: 'red/spymasters' | null}
    for (const t of ['red', 'blue']) for (const ro of ['spymasters', 'operatives']) delete r.G.teams[t][ro]['p#' + pid];
    if (tr) { const [t, ro] = tr.split('/'); r.G.teams[t][ro]['p#' + pid] = true; }
  }
  if (o.phase === 'game') { r.ctx = { phase: 'game' }; r.G.cardsDealed = true; r.G.startingTeam = 'red'; r.G.grid = WORDS.map(w => ({ word: w, color: null, revealed: false }));
    r.G.coverCards = KEY.filter(c => c === 'red' || c === 'blue').map(c => ({ color: c, location: c + 'Deck' })); }
  if (o.active) { const [t, ro] = o.active.split('/'); r.G.activeTeam = t; r.G.activeRole = ro; r.G.guessLimit = ro === 'operatives' ? 3 : -1; }
  if (o.tip) { const c = r.G.grid[o.tip.i], k = 'p#' + o.tip.pid; c.tips = c.tips || {}; if (o.tip.on === false) delete c.tips[k]; else c.tips[k] = true; }
  if (o.reveal !== undefined) { const c = r.G.grid[o.reveal]; c.revealed = true; c.tips = {}; c.color = KEY[o.reveal]; const cc = r.G.coverCards.find(x => x.color === c.color && x.location !== 'grid'); if (cc) cc.location = 'grid'; }
  if (o.gameover) { r.G.gameover = o.gameover; r.ctx = { phase: null, gameover: o.gameover }; r.G.grid.forEach((c, i) => { c.color = KEY[i]; }); }
  const logs = o.clue ? [{ action: { payload: { type: 'giveClue', args: [o.clue, { team: r.G.activeTeam }] } }, metadata: { playerName: o.by || 'Spy' } }] : [];
  if (o.reveal !== undefined && o.logGuess) logs.push({ action: { payload: { type: 'guessCard', args: [o.reveal] } }, metadata: {} });
  r.log = (r.log || []).concat(logs); // the whole move log, sent on sync (a spectator joining mid-game reads earlier clues from it)
  cnPatch(r, logs);
  if (names) for (const s of r.socks) cnSend(s, 'matchData', r.match, cnMeta(r));
}
const o2log = r => r.noLog ? [] : r.log || [];
function cnSocket(sock, path) {
  const shard = /\/cn\/0\//.test(path);
  wsSend(sock, '0' + JSON.stringify({ sid: 'e' + crypto.randomBytes(3).toString('hex'), upgrades: [], pingInterval: 10000, pingTimeout: 20000 }));
  let room = null;
  return msg => {
    if (msg === '3') return;
    if (msg.startsWith('40/cno2')) return wsSend(sock, '40/cno2,{"sid":"x"}');
    if (!msg.startsWith('42/cno2,')) return;
    const [ev, match, , creds, inf] = JSON.parse(msg.slice(8));
    if (ev !== 'sync') return;
    const r = cn[inf && inf.roomID];
    if (!r || r.closed) return cnSend(sock, 'sync-error', { error: 'match not found', matchID: match });
    if (!shard) return cnSend(sock, 'updateServerURL', 'http://127.0.0.1:' + PORT + '/cn/0');
    room = inf.roomID; r.socks.add(sock); sock.on('close', () => r.socks.delete(sock));
    if (!r.creds[creds]) { const pid = String(100 + Object.keys(r.creds).length); r.creds[creds] = pid; r.players.push({ id: pid, name: inf.playerName }); }
    if (match === 'default') return cnSend(sock, 'createdMatch', room, r.match, +r.creds[creds], creds, 'http://127.0.0.1:' + PORT + '/cn/0');
    if (match !== r.match) return cnSend(sock, 'sync-error', { error: 'match not found', matchID: match });
    cnSend(sock, 'sync', r.match, { state: cnState(r), log: o2log(r), filteredMetadata: cnMeta(r) });
    cnSend(sock, 'matchData', r.match, cnMeta(r));
  };
}
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (p === '/_cn' && req.method === 'POST') { let b = ''; for await (const c of req) b += c; await cnCtl(JSON.parse(b || '{}')); res.end('ok'); return; }
  if (p === '/_cn' && req.method === 'GET') { const r = cn[u.searchParams.get('room')]; res.end(JSON.stringify(r ? { players: r.players, match: r.match, watchers: r.socks.size } : null)); return; }
  if (p === '/_ctl' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c; const o = JSON.parse(b || '{}'), t = T(String(o.id));
    for (const k of ['status', 'players', 'result', 'login', 'game', 'server', 'tablepage', 'account']) if (o[k] !== undefined) t[k] = o[k];
    if (o.active) { t.active = o.active; push(String(o.id), [o.active.length > 1 ? { type: 'gameStateChange', args: { type: 'multipleactiveplayer', multiactive: o.active } } : { type: 'gameStateChange', args: { type: 'activeplayer', active_player: o.active[0] } }]); }
    if (o.status === 'finished') push(String(o.id), [{ type: 'tableInfosChanged', args: {} }]);
    res.end('ok'); return;
  }
  if (p === '/_acct' && req.method === 'POST') { let b = ''; for await (const c of req) b += c; const o = JSON.parse(b || '{}'); if (o.pass) BOT.pass = o.pass; if (o.logout) BOT.sess = 'bot' + crypto.randomBytes(3).toString('hex'); res.end('ok'); return; }
  if (p === '/_acct') { res.end(JSON.stringify({ signins: BOT.signins, tries: BOT.tries })); return; }
  if (p === '/account/auth/loginUserWithPassword.html' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c; const f = new URLSearchParams(b); BOT.tries++;
    if (req.headers['x-request-token'] !== 'feedc0de' || f.get('request_token') !== 'feedc0de') { res.writeHead(200); return res.end(JSON.stringify({ status: 0, error: 'Invalid session information' })); }
    if (f.get('username') !== BOT.user || f.get('password') !== BOT.pass) { res.writeHead(200); return res.end(JSON.stringify({ status: 1, data: { success: false, message: 'Wrong password' } })); }
    BOT.signins++; res.writeHead(200, { 'Set-Cookie': 'TournoiEnLigneid=' + BOT.sess + '; path=/', 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ status: 1, data: { success: true, username: 'BotAcct' } }));
  }
  { const id = u.searchParams.get('table') || u.searchParams.get('id'), t = id && tables[id];
    if (t && t.account && !signedIn(req) && (p === '/tableview' || /^\/\d+\/[a-z0-9_]+$/.test(p))) { res.writeHead(302, { Location: '/account?redirect=' + encodeURIComponent(p + u.search) }); return res.end(); }
    if (t && t.account && !signedIn(req) && p === '/table/table/tableinfos.html') { res.writeHead(200); return res.end(JSON.stringify({ status: 0, error: '!!!checkVersion' })); } }
  if (p === '/tableview') { res.writeHead(200, { 'Set-Cookie': 'PHPSESSID=fake' + crypto.randomBytes(4).toString('hex') + '; path=/' }); return res.end("<script>var x={requestToken: 'abcdef0123'}</script>"); }
  if (p === '/table/table/tableinfos.html') {
    if (req.headers['x-request-token'] !== 'abcdef0123' || !/PHPSESSID=fake/.test(req.headers.cookie || '')) { res.writeHead(200); return res.end(JSON.stringify({ status: 0, error: 'Invalid session information' })); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(info(u.searchParams.get('id'))));
  }
  const g = p.match(/^\/(\d+)\/([a-z0-9_]+)$/);
  if (g) {
    const id = u.searchParams.get('table'), t = tables[id];
    if (!t) { res.writeHead(404); return res.end(); }
    // like BGA as seen from a server: a page request with fetch()'s Sec-Fetch-Mode header goes to the login page (bga.js must not send it)
    if (t.login || req.headers['sec-fetch-mode']) { res.writeHead(302, { Location: '/account?warn&redirect=' + encodeURIComponent(p + u.search) }); return res.end(); }
    const a = t.active.length > 1 ? `"gamestate":{"id":"20","active_player":"${t.active[0]}","type":"multipleactiveplayer","multiactive":[${t.active.map(x => '"' + x + '"').join(',')}]}` : `"gamestate":{"id":"10","active_player":"${t.active[0] || '0'}"}`;
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<script>globalThis.gameui.completesetup("${t.game}","Game",${id},-12345,"${'a'.repeat(40)}");globalThis.gameui.current_player_name="Spectator123";
      var cfg={"transport":"websocket","endpoint":"wss:\\/\\/ws-x1.example\\/connection\\/websocket"};var gd={${a},"gamestates":{"10":{"name":"play","type":"activeplayer"},"20":{"name":"vote","type":"multipleactiveplayer"}},"notifications":{}};</script>`);
  }
  if (p === '/account') { res.writeHead(200, { 'Set-Cookie': 'PHPSESSID=fake' + crypto.randomBytes(4).toString('hex') + '; path=/' }); return res.end("login page <script>var x={requestToken: 'feedc0de'}</script>"); }
  // the table page: like BGA's, it carries the visitor's websocket credentials (user_infos, centrifuge_cred, endpoint), unless {tablepage:false}
  if (p === '/table') {
    const t = tables[u.searchParams.get('table')]; res.writeHead(200, { 'Content-Type': 'text/html' });
    if (!t || t.tablepage === false) return res.end('table page');
    return res.end(`<script>var g={"centrifuge_cred":"${'b'.repeat(32)}","centrifuge_username_cred":"${'c'.repeat(64)}","user_infos":{"id":-4242,"fullname":"Visitor-424","is_visitor":1}};
      var cfg={"transport":"websocket","endpoint":"wss:\\/\\/ws-x3.example\\/connection\\/websocket"};</script>`);
  }
  res.writeHead(404); res.end();
});
// ---- minimal websocket server (text frames only)
function wsSend(sock, text) {
  const b = Buffer.from(text), len = b.length;
  const head = len < 126 ? Buffer.from([0x81, len]) : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255]) : null;
  if (head) try { sock.write(Buffer.concat([head, b])); } catch {}
}
server.on('upgrade', (req, sock) => {
  const key = req.headers['sec-websocket-key'];
  const acc = crypto.createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  sock.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${acc}\r\n\r\n`);
  let buf = Buffer.alloc(0); const mine = new Set(), sio = req.url.includes('/socket.io/') ? cnSocket(sock, req.url) : null;
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    while (buf.length >= 2) {
      const op = buf[0] & 15; let len = buf[1] & 127, off = 2;
      if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); off = 4; }
      const masked = buf[1] & 128, need = off + (masked ? 4 : 0) + len; if (buf.length < need) return;
      const mask = masked ? buf.slice(off, off + 4) : null, data = buf.slice(off + (masked ? 4 : 0), need); buf = buf.slice(need);
      if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
      if (op === 8) { sock.end(); return; }
      if (op !== 1) continue;
      if (sio) { sio(data.toString()); continue; }
      for (const line of data.toString().split('\n')) {
        if (!line.trim()) continue; const o = JSON.parse(line);
        if (o.connect) { const c = (o.connect.data || {}).credentials; wsSend(sock, JSON.stringify(c === 'a'.repeat(40) || c === 'b'.repeat(32) ? { id: o.id, connect: { client: 'x' } } : { id: o.id, error: { code: 101, message: 'unauthorized' } }) + '\n'); }
        if (o.subscribe) { const c = o.subscribe.channel; if (!subs.has(c)) subs.set(c, new Set()); subs.get(c).add(sock); mine.add(c); wsSend(sock, JSON.stringify({ id: o.id, subscribe: {} }) + '\n'); }
      }
    }
  });
  const bye = () => mine.forEach(c => subs.get(c) && subs.get(c).delete(sock));
  sock.on('close', bye); sock.on('error', bye);
});
server.listen(PORT, '127.0.0.1', () => console.log('fake BGA on', PORT));
