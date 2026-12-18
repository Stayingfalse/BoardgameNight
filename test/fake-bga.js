// A fake Board Game Arena for tests: tableview (token + cookie), tableinfos, a game page with the spectator bootstrap, and a tiny
// Centrifugo-like websocket. Control it with POST /_ctl {id, status?, players?, result?, active?, login?}.
// Run: PORT=4100 node test/fake-bga.js, then start the app with BGA_BASE=BGA_INFO_BASE=http://127.0.0.1:4100 BGA_WS=ws://127.0.0.1:4100/ws
const http = require('http'), crypto = require('crypto');
const PORT = +process.env.PORT || 4100;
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
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname;
  if (p === '/_ctl' && req.method === 'POST') {
    let b = ''; for await (const c of req) b += c; const o = JSON.parse(b || '{}'), t = T(String(o.id));
    for (const k of ['status', 'players', 'result', 'login', 'game', 'server']) if (o[k] !== undefined) t[k] = o[k];
    if (o.active) { t.active = o.active; push(String(o.id), [o.active.length > 1 ? { type: 'gameStateChange', args: { type: 'multipleactiveplayer', multiactive: o.active } } : { type: 'gameStateChange', args: { type: 'activeplayer', active_player: o.active[0] } }]); }
    if (o.status === 'finished') push(String(o.id), [{ type: 'tableInfosChanged', args: {} }]);
    res.end('ok'); return;
  }
  if (p === '/tableview') { res.writeHead(200, { 'Set-Cookie': 'PHPSESSID=fake' + crypto.randomBytes(4).toString('hex') + '; path=/' }); return res.end("<script>var x={requestToken: 'abcdef0123'}</script>"); }
  if (p === '/table/table/tableinfos.html') {
    if (req.headers['x-request-token'] !== 'abcdef0123' || !/PHPSESSID=fake/.test(req.headers.cookie || '')) { res.writeHead(200); return res.end(JSON.stringify({ status: 0, error: 'Invalid session information' })); }
    res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify(info(u.searchParams.get('id'))));
  }
  const g = p.match(/^\/(\d+)\/([a-z0-9_]+)$/);
  if (g) {
    const id = u.searchParams.get('table'), t = tables[id];
    if (!t) { res.writeHead(404); return res.end(); }
    if (t.login) { res.writeHead(302, { Location: '/account?warn&redirect=' + encodeURIComponent(p + u.search) }); return res.end(); }
    const a = t.active.length > 1 ? `"gamestate":{"id":"20","active_player":"${t.active[0]}","type":"multipleactiveplayer","multiactive":[${t.active.map(x => '"' + x + '"').join(',')}]}` : `"gamestate":{"id":"10","active_player":"${t.active[0] || '0'}"}`;
    res.writeHead(200, { 'Content-Type': 'text/html' });
    return res.end(`<script>globalThis.gameui.completesetup("${t.game}","Game",${id},-12345,"${'a'.repeat(40)}");globalThis.gameui.current_player_name="Spectator123";
      var cfg={"transport":"websocket","endpoint":"wss:\\/\\/ws-x1.example\\/connection\\/websocket"};var gd={${a},"gamestates":{"10":{"name":"play","type":"activeplayer"},"20":{"name":"vote","type":"multipleactiveplayer"}},"notifications":{}};</script>`);
  }
  if (p === '/account') { res.writeHead(200); return res.end('login page'); }
  if (p === '/table') { res.writeHead(200); return res.end('table page'); }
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
  let buf = Buffer.alloc(0); const mine = new Set();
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
      for (const line of data.toString().split('\n')) {
        if (!line.trim()) continue; const o = JSON.parse(line);
        if (o.connect) wsSend(sock, JSON.stringify({ id: o.id, connect: { client: 'x' } }) + '\n');
        if (o.subscribe) { const c = o.subscribe.channel; if (!subs.has(c)) subs.set(c, new Set()); subs.get(c).add(sock); mine.add(c); wsSend(sock, JSON.stringify({ id: o.id, subscribe: {} }) + '\n'); }
      }
    }
  });
  const bye = () => mine.forEach(c => subs.get(c) && subs.get(c).delete(sock));
  sock.on('close', bye); sock.on('error', bye);
});
server.listen(PORT, '127.0.0.1', () => console.log('fake BGA on', PORT));
