// Boardgame Night: one small server, no dependencies (Node 22 built-ins). Many rooms at once, each with its own state file.
// Env: PORT (3000), HOST (0.0.0.0), DATA_DIR (/data in Docker), HOST_CODE (optional: needed to host a room), ADMIN_PASSWORD (optional: /admin),
// MAX_ROOMS (50 open rooms), MAX_ROOMS_PER_IP (3 a day), ROOM_SIZE (12 people), BGA_COOKIE (optional, see bga.js),
// BGA_USERNAME + BGA_PASSWORD (the BGA account the server signs in with to follow turns; see bga.js).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const bga = require('./bga'), cn = require('./codenames'), games = require('./games');
const PORT = +process.env.PORT || 3000, HOST = process.env.HOST || '0.0.0.0', DATA = process.env.DATA_DIR || path.join(__dirname, 'data');
const HOST_CODE = process.env.HOST_CODE || '', ADMIN = process.env.ADMIN_PASSWORD || '';
const MAX_ROOMS = +process.env.MAX_ROOMS || 50, MAX_PER_IP = +process.env.MAX_ROOMS_PER_IP || 3, ROOM_SIZE = +process.env.ROOM_SIZE || 12;
const ROOMS = path.join(DATA, 'rooms'), BREAK_DELAY = (process.env.BREAK_DELAY ? +process.env.BREAK_DELAY : 20) * 1000;
const BOOT = Date.now(), PLAY_AWAY = (+process.env.PLAY_AWAY || 90) * 1000; // seconds a player's page may be closed before they sit out of a game played here
const rnd = n => crypto.randomBytes(n).toString('hex'), uid = () => rnd(5);
const clean = (s, n = 60) => String(s || '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, n);
const nameKey = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// ---- room codes: 6 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as XXX-XXX
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// Or a name the host picks (3-20 letters and digits, e.g. Benwell): the same room every week, so OBS links never change.
// The code (folder, keys) is always upper case; `slug` keeps the name as the host typed it, for links. Case and dashes are ignored when typed.
const normCode = s => { const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length >= 3 && c.length <= 20 ? c : ''; };
const showCode = c => c.slice(0, 3) + '-' + c.slice(3);
const disp = st => st.named ? st.slug : showCode(st.code), linkOf = st => st.named ? st.slug : st.code;
const NAME_RE = /^[A-Za-z0-9]{3,20}$/;
const NAMED_IDLE = (+process.env.NAMED_IDLE || 3 * 3600) * 1000; // a named room empty this long closes (its name is free: whoever opens /r/NAME next can create it again)
const newCode = () => { for (;;) { const b = crypto.randomBytes(6); const c = [...b].map(x => ALPHA[x % ALPHA.length]).join(''); if (!rooms.has(c)) return c; } };

// ---- persistence: one folder per room (room.json + pictures), written atomically (tmp + rename) with a rolling .bak,
// debounced, flushed on shutdown. A damaged file falls back to its .bak.
const store = { ok: true, err: '' };
try { fs.mkdirSync(ROOMS, { recursive: true }); fs.accessSync(ROOMS, fs.constants.W_OK); }
catch (e) { store.ok = false; store.err = 'Data folder not writable: ' + e.message; console.error('!! ' + store.err); }
try { // in Docker the data folder must be a mounted volume, or every room is lost when the container is recreated
  if (fs.existsSync('/.dockerenv') || fs.existsSync('/run/.containerenv')) {
    const real = fs.realpathSync(DATA), mounts = fs.readFileSync('/proc/self/mountinfo', 'utf8').split('\n').map(l => (l.split(' ')[4] || '').replace(/\\040/g, ' '));
    if (!mounts.includes(real)) { store.warn = `The data folder (${DATA}) is not a mounted volume: rooms are lost when the container is recreated.`; console.error('!! ' + store.warn); }
  }
} catch {}
function readJSON(f, valid) {
  for (const x of [f, f + '.bak']) { try { const v = JSON.parse(fs.readFileSync(x, 'utf8')); if (valid(v)) return v; } catch {} }
  return null;
}
const timers = {}, dirty = {};
function writeNow(f, val) {
  try {
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f + '.tmp', JSON.stringify(val));
    try { JSON.parse(fs.readFileSync(f, 'utf8')); fs.copyFileSync(f, f + '.bak'); } catch {}
    fs.renameSync(f + '.tmp', f); store.ok = true; store.err = '';
  } catch (e) { store.ok = false; store.err = e.message; console.error('!! could not save ' + f + ':', e.message); }
}
function saveSoon(f, get) { dirty[f] = get; clearTimeout(timers[f]); timers[f] = setTimeout(() => { const g = dirty[f]; delete dirty[f]; if (g) writeNow(f, g()); }, 400); }
function flushAll() { for (const f of Object.keys(dirty)) { clearTimeout(timers[f]); const g = dirty[f]; delete dirty[f]; writeNow(f, g()); } }
process.on('SIGTERM', () => { flushAll(); process.exit(0); });
process.on('SIGINT', () => { flushAll(); process.exit(0); });
const dirOf = c => path.join(ROOMS, c), fileOf = c => path.join(dirOf(c), 'room.json'), avDir = c => path.join(dirOf(c), 'av');

// ---- Codenames: the watcher's credentials per Codenames room, kept so a restart gets the same spectator seat back
const CN_FILE = path.join(DATA, 'codenames.json'), cnIds = readJSON(CN_FILE, v => v && typeof v === 'object') || {};
cn.setIdentity(room => {
  if (!cnIds[room]) cnIds[room] = { creds: cn.credentials(), name: cn.BOT_NAME };
  cnIds[room].t = Date.now(); saveSoon(CN_FILE, () => cnIds); // last used: rooms nobody has watched for 30 days are forgotten at startup
  return cnIds[room];
});
for (const [k, v] of Object.entries(cnIds)) if (!v || !v.creds || Date.now() - (v.t || 0) > 30 * 864e5) delete cnIds[k];
// a table is a BGA table, or a room of a game module (games.js: Codenames, Secret Hitler), id '<prefix>:<room>'
const modOf = t => games.of(t), roomOf = t => String(t.id).slice(String(t.id).indexOf(':') + 1);
const watcher = t => modOf(t) || bga, watchId = t => modOf(t) ? roomOf(t) : t.id;

// ---- rooms. rooms: code -> R = {s (saved state), lobby, clients, online, offSince, unwatch, timers}
const rooms = new Map();
const defaults = (code, name) => ({
  code, name, created: Date.now(), ownerId: '', lastSeen: Date.now(),
  vdo: { room: 'bgn_' + rnd(6), res: 720, kbps: 1500, mode: 'default', liteKbps: 350, mcBase: '' },
  people: [], table: null, seats: [], active: [], games: [], known: {},
  scene: 'starting', start: { at: null, auto: true, title: '', sub: '' }, end: { title: '', sub: '' },
  auto: { brk: true, game: true }, obs: { ok: false, msg: '', t: 0 },
  music: { src: '', url: '', credit: '', vol: 35, starting: true, hosts: true, brk: true, ending: true, shuffle: true, show: true, paused: false, games: true },
  bg: { mode: 'default', url: '', zoom: 1, x: 50, y: 50, dim: 0, blur: 0, game: false },
  priv: null, kept: {}, // a game played in the room: its whole state, secrets included, and what's kept for the next one. Never sent to a page (see pub)
});
function runtime(s) { return { s, lobby: new Map(), clients: new Set(), online: new Map(), offSince: new Map(), unwatch: null, brkT: null, playT: null }; }
for (const c of (() => { try { return fs.readdirSync(ROOMS); } catch { return []; } })()) {
  const code = normCode(c), s = code && readJSON(fileOf(code), v => v && v.code === code && Array.isArray(v.people));
  if (!s) continue;
  const d = defaults(code, s.name); for (const k of Object.keys(d)) if (s[k] === undefined) s[k] = d[k];
  for (const k of ['music', 'bg']) s[k] = Object.assign(d[k], s[k]);
  if (s.named && !NAME_RE.test(s.slug || '')) s.slug = code;
  const R = runtime(s); rooms.set(code, R);
  if (s.table && modOf(s.table) && modOf(s.table).native) setImmediate(() => watchTable(R)); // a game played here carries on where it was
  else if (s.table && (!s.table.ended || modOf(s.table))) watchTable(R); // a game module's room is followed after a game too (Play again)
}
console.log(`Data: ${DATA} - ${rooms.size} open rooms${store.ok ? '' : ' (NOT WRITABLE)'}`);

const isOn = (R, k) => (R.online.get(k) || 0) > 0;
const personBy = (R, k) => k && R.s.people.find(p => p.key === k);
const isHost = p => p && (p.role === 'owner' || p.role === 'host');
const GAMES_ON = games.list.filter(g => g.enabled).map(g => ({ kind: g.kind, name: g.name, home: g.home || '', ...(g.native ? { native: true, hint: g.hint } : {}) })); // which game modules the pages may offer
// a module with secret: true (Secret Hitler: knowing the lobby and a name lets anyone in as that player) keeps its room code out of the
// public state (the overlay and anyone with the room link read it); people in the room get it from /act shJoin
const pubTable = (t, tv) => { const m = t && modOf(t); return m && m.secret ? { ...t, id: m.prefix, url: '' } : m && m.pub ? { ...t, [m.data]: m.pub(t[m.data], tv) } : t; };
const pub = R => ({ ...R.s, priv: undefined, kept: undefined, now: Date.now(), table: pubTable(R.s.table, [...R.clients].some(r => r.tv)), gm: GAMES_ON, people: R.s.people.map(({ key, ...p }) => ({ ...p, on: isOn(R, key) })), store: store.ok ? (store.warn ? { warn: store.warn } : {}) : { err: store.err } });
const sse = (r, ev, data) => r.write(`event: ${ev}\ndata: ${JSON.stringify(data)}\n\n`);
const send = (R, ev, data) => R.clients.forEach(r => sse(r, ev, data));
const sendTo = (R, k, ev, data) => R.clients.forEach(r => { if (r.key === k) sse(r, ev, data); });
// The state goes to every page with its own part (my): the player's own page, or what the game shows viewers on the overlay (a setting of each game). In one message,
// so a page never shows a new state with an old secret. Nobody else gets anything, and /state never has it.
const native = R => { const m = R.s.table && modOf(R.s.table); return m && m.native && R.s.priv ? m.rules : null; };
function myPart(R, r) {
  const g = native(R), t = R.s.table, mod = t && modOf(t);
  if (mod && mod.manual) return r.stream ? mod.stream(t[mod.data]) : personBy(R, r.key) ? mod.mine(t[mod.data]) : null; // Game.City's room code, a shared screen
  if (!g) return null;
  if (r.stream) return g.stream(R.s.priv);
  const p = personBy(R, r.key); return p ? g.mine(R.s.priv, p.id) : null;
}
function stateFor(R, r, P) { const my = myPart(R, r); r.my = JSON.stringify(my); return my ? { ...P, my } : P; }
function sendState(R) { const P = pub(R); R.clients.forEach(r => sse(r, 'state', stateFor(R, r, P))); }
function commit(R, save = true) {
  if (save) saveSoon(fileOf(R.s.code), () => R.s);
  clearTimeout(R.pubT); R.pubT = setTimeout(() => { R.pubT = null; sendState(R); }, 30); // a burst of changes goes out as one update
}
// join requests go only to hosts' pages (names and camera previews of people waiting)
const lobbyList = R => [...R.lobby.values()].map(e => {
  const match = R.s.people.find(p => nameKey(p.name) === nameKey(e.name));
  return { id: e.id, name: e.name, sid: e.sid, avatar: e.avatar || '', camOff: !!e.camOff, micOff: !!e.micOff, t: e.t, on: isOn(R, e.key), match: match ? match.name : '' };
});
const pushLobby = R => { const l = lobbyList(R); R.clients.forEach(r => { if (isHost(personBy(R, r.key))) sse(r, 'lobby', l); }); };
setInterval(() => rooms.forEach(R => R.clients.forEach(r => r.write(': ping\n\n'))), 20e3);

// ---- the game table (a BGA table, or a Codenames room): one watcher per table id (shared between rooms); the room keeps a copy of what it needs
function watchTable(R) {
  if (R.unwatch) { R.unwatch(); R.unwatch = null; }
  const t = R.s.table; if (!t) return;
  if (modOf(t) && modOf(t).native) return playSync(R); // played here: nothing to watch, just its timer
  const id = t.id;
  R.unwatch = watcher(t).watch(watchId(t), info => { if (R.s.table && R.s.table.id === id && rooms.get(R.s.code) === R) onInfo(R, info); });
}
// ---- games played in the room (play/*.js): the state is s.priv, the rules are pure functions, and this is the only place they meet the clock
function playSync(R) { // after every move: the public view goes the same way as a watched game's
  const g = native(R), t = R.s.table; clearTimeout(R.playT); R.playT = null; if (!g) return;
  const v = g.view(R.s.priv), due = g.due(R.s.priv);
  R.s.kept[g.kind] = g.keep(R.s.priv); t.cancelled = v.cancelled;
  onInfo(R, { ...v, turns: 'live', [modOf(t).data]: v.data });
  if (due) R.playT = setTimeout(() => { if (native(R) !== g) return; try { g.tick(R.s.priv, Date.now()); } catch (e) { console.error('play', g.kind, e); return; } playSync(R); }, Math.max(20, Math.min(864e5, due - Date.now())));
}
function playMove(R, me, b) {
  const g = native(R); if (!g) return 'That game isn\'t open any more';
  if (b.match !== undefined && String(b.match) !== R.s.table.match) return 'That game is over';
  const was = JSON.stringify(R.s.priv); let e;
  try { e = g.act(R.s.priv, { id: me.id, name: me.name }, b, isHost(me), Date.now()); } catch (x) { console.error('play', g.kind, b.move, x); R.s.priv = JSON.parse(was); return 'That didn\'t work'; } // a bug in a game doesn't leave it half changed
  if (e) return e;
  if (b.move === 'join') me.away = false;
  if (!g.quiet.includes(b.move)) { playSync(R); return null; }
  // a quiet move (dragging a dial, several a second): only whoever may see it hears of it
  saveSoon(fileOf(R.s.code), () => R.s);
  R.s.table.play = g.view(R.s.priv).data; // for whoever loads the page before the next ordinary move
  const live = g.live(R.s.priv, { id: me.id }, b); if (live) send(R, 'live', live);
  if (!R.pubT) R.clients.forEach(r => { const my = myPart(R, r), j = JSON.stringify(my); if (j !== r.my) { r.my = j; sse(r, 'my', my); } });
  return null;
}
function playDrop(R, id) { const g = native(R); if (g && !g.drop(R.s.priv, id, Date.now())) { playSync(R); return true; } return false; } // left, removed, or gone for a while
function playNew(R, kind, me) {
  const mod = games.byKind(kind), s = R.s; if (!mod || !mod.native) return 'That game isn\'t on this server';
  clearTable(R); s.priv = mod.rules.create(null, s.kept[kind]); mod.rules.act(s.priv, { id: me.id, name: me.name }, { move: 'join' }, true, Date.now());
  moduleTable(R, mod, Date.now().toString(36)); return null;
}
function clearTable(R) { if (R.unwatch) { R.unwatch(); R.unwatch = null; } clearTimeout(R.playT); R.playT = null; R.s.priv = null; R.s.table = null; R.s.seats = []; R.s.active = []; }
const pretty = g => String(g || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
function onInfo(R, info) {
  const s = R.s, t = s.table, was = t.status, mod = modOf(t);
  if (mod) {
    // "Play again" in the same room is a new match: a new game for tonight's list, seats and claims carry over
    const prev = t[mod.data], same = !info.match || t.match === info.match; // the same match: a module may keep what the new info lacks (Codenames' clue log after a restart)
    if (info.match && t.match !== info.match) { if (t.match && info.status !== 'finished') { t.ended = false; clearTimeout(R.brkT); } t.match = info.match; }
    Object.assign(t, { status: info.status === 'loading' && t.status !== 'loading' ? t.status : info.status, turns: info.turns, note: info.note || '', error: info.error || '', [mod.data]: info[mod.data] || null });
    if (mod.keep && same) t[mod.data] = mod.keep(prev, t[mod.data]);
  } else Object.assign(t, { status: info.status, game: info.game || t.game, gameName: info.gameName || t.gameName || pretty(info.game), box: bga.box(info.game || t.game) || t.box,
    url: info.server ? bga.spectUrl(info) : t.url, turns: info.turns, note: info.note || '', error: info.error || '', cancelled: !!info.cancelled });
  if (info.players.length || (mod && mod.native)) {
    const old = new Map(s.seats.map(x => [x.bgaId, x]));
    const given = new Map(Object.entries(t.names || {}).map(([pid, n]) => [n, pid])); // Secret Hitler: people join under names we gave them
    s.seats = info.players.map(p => ({ bgaId: p.id, bgaName: p.name, order: p.order, personId: (mod && mod.native ? (s.people.some(q => q.id === p.id) ? p.id : null) : given.has(p.id) && s.people.some(q => q.id === given.get(p.id)) ? given.get(p.id) : null) || (old.get(p.id) || {}).personId || null, ...(mod ? { team: p.team || null, role: p.role || null } : {}) }));
  }
  s.active = (info.active || []).filter(id => s.seats.some(x => x.bgaId === id));
  if (info.status === 'playing' && was !== 'playing' && s.auto.game && s.scene === 'break') s.scene = 'game'; // the next game has started
  if (info.status === 'finished' && !t.ended) record(R, info.result);
  commit(R);
}
// a finished table goes into tonight's list, with BGA's final standings (no scoring of our own)
function record(R, result, winners) {
  const s = R.s, t = s.table; if (!t || t.ended) return;
  t.ended = true; t.status = 'finished'; s.active = [];
  const mod = modOf(t); if (mod && mod.native && t.cancelled) return; // ended before anything was scored: not a game to list
  const gid = mod ? (mod.secret ? mod.prefix + ':' + (t.t || 0) : t.id) + ':' + (t.match || Date.now()) : t.id, win = mod && t[mod.data] ? t[mod.data].winner || null : null;
  const who = id => (s.seats.find(x => x.bgaId === id) || {}).personId || null;
  const standings = (result && result.length ? result : s.seats.filter(x => !mod || x.team).map(x => ({ id: x.bgaId, name: x.bgaName, rank: winners && winners.includes(x.bgaId) ? 1 : 0, score: '', team: x.team || undefined })))
    .map(r => ({ bgaId: r.id, name: r.name || (s.seats.find(x => x.bgaId === r.id) || {}).bgaName || '', rank: r.rank, score: r.score, personId: who(r.id), ...(r.team ? { team: r.team } : {}) }));
  if (!s.games.some(g => g.tableId === gid)) s.games.push({ tableId: gid, game: t.game, gameName: t.gameName, box: t.box, ended: Date.now(), cancelled: !!t.cancelled, standings, ...(win ? { winner: win } : {}) });
  if (R.unwatch && !mod) { R.unwatch(); R.unwatch = null; } // a game module's room keeps being watched: "Play again" starts the next game there
  // show BGA's final scores for a moment, then the between-games scene
  if (s.auto.brk && s.scene === 'game') { clearTimeout(R.brkT); R.brkT = setTimeout(() => { if (R.s.scene === 'game' && R.s.table && R.s.table.id === t.id) { R.s.scene = 'break'; commit(R); } }, BREAK_DELAY); }
}

// ---- helpers
const body = (req, max = 4e4) => new Promise(ok => { let b = ''; req.on('data', c => { b += c; if (b.length > max) { req.destroy(); ok({}); } }); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });
const raw = (req, max) => new Promise(ok => { const ch = []; let n = 0; req.on('data', c => { n += c.length; if (n > max) { req.destroy(); ok(null); } else ch.push(c); }); req.on('end', () => ok(Buffer.concat(ch))); });
const json = (res, o, code = 200) => { res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
const fail = (res, error, code = 400) => json(res, { error }, code);
// ---- link previews (Discord, WhatsApp, social media): Open Graph tags written into the page for each room, so a posted link says who's in
const origin = req => { const h = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim(), pr = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return (pr || (/^(localhost|127\.|\[::1\])/.test(h) ? 'http' : 'https')) + '://' + h; };
// signing OBS in to BGA: the source shows BGA's sign-in page for at most 20 minutes after the host asks
const BGA_LOGIN = 'https://boardgamearena.com/account', obsLoginOn = s => !!s.obsLogin && Date.now() - s.obsLogin < 20 * 60e3;
const listNames = list => list.length <= 1 ? list.join('') : list.length <= 4 ? list.slice(0, -1).join(', ') + ' and ' + list.at(-1) : list.slice(0, 3).join(', ') + ' and ' + (list.length - 3) + ' more';
function preview(R, slug) {
  if (!R) return { title: slug + ' · Boardgame Night', desc: `${slug} isn't open right now. Open the link to start it, then send it to your friends.` };
  const s = R.s, ppl = s.people.filter(p => !p.away), on = ppl.filter(p => isOn(R, p.key)), t = s.table;
  const lines = [];
  if (on.length) lines.push(`🟢 ${listNames(on.map(p => p.name))} ${on.length === 1 ? 'is' : 'are'} here now.`);
  const off = ppl.filter(p => !on.includes(p));
  if (off.length) lines.push(`${on.length ? 'Also in' : 'In'} the room: ${listNames(off.map(p => p.name))}.`);
  if (!ppl.length) lines.push('Nobody here yet.');
  if (t && t.status !== 'gone') lines.push(`🎲 ${t.status === 'playing' ? 'Playing' : t.status === 'finished' ? 'Just played' : 'Up next'}: ${t.gameName || 'a game'}`);
  const won = s.games.filter(g => !g.cancelled);
  if (won.length) lines.push(`🏆 Tonight: ${won.slice(-3).map(g => g.gameName || g.game).join(', ')}${won.length > 3 ? ' and ' + (won.length - 3) + ' more' : ''}`);
  lines.push('Tap to join on camera.');
  return { title: `${s.name} · ${ppl.length} ${ppl.length === 1 ? 'person' : 'people'} in · Boardgame Night`, desc: lines.join(' ') };
}
// the pages ask for scripts and styles as /assets/x.js?v=<hash of them all>: a new version is a new address, so no browser or CDN in between can serve an old one
const ASSET_V = (() => { const h = crypto.createHash('sha1'), dir = path.join(__dirname, 'assets'); for (const f of fs.readdirSync(dir).filter(f => /\.(js|css)$/.test(f)).sort()) h.update(f).update(fs.readFileSync(path.join(dir, f))); return h.digest('hex').slice(0, 10); })();
const versioned = html => html.replace(/((?:src|href)=\/assets\/[\w-]+\.(?:js|css))(?=[\s>])/g, '$1?v=' + ASSET_V);
const htmlCache = {};
function roomPage(req, res, R, slug, file = 'room.html') {
  const go = b => {
    const o = origin(req), home = file === 'index.html', a = x => esc(x).replace(/\n/g, ' ');
    const v = home ? { title: 'Boardgame Night', desc: 'Host a game night room: everyone on camera, Board Game Arena, Codenames and party games played right in the room, and an OBS overlay to stream it.' } : preview(R, slug);
    const url = o + (home ? '/' : '/r/' + encodeURIComponent(R ? linkOf(R.s) : slug));
    const tags = `<meta property="og:type" content="website"><meta property="og:site_name" content="Boardgame Night"><meta property="og:title" content="${a(v.title)}">`
      + `<meta property="og:description" content="${a(v.desc)}"><meta name="description" content="${a(v.desc)}"><meta property="og:url" content="${a(url)}">`
      + `<meta property="og:image" content="${a(o)}/assets/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">`
      + `<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#f2b84b">`;
    const html = b.replace('<title>Boardgame Night</title>', `<title>${a(R ? R.s.name + ' · Boardgame Night' : 'Boardgame Night')}</title>` + tags);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(html);
  };
  if (htmlCache[file]) return go(htmlCache[file]);
  fs.readFile(path.join(__dirname, file), 'utf8', (e, b) => { if (e) { res.writeHead(500); return res.end(); } htmlCache[file] = versioned(b); go(htmlCache[file]); });
}
const page = (res, f) => fs.readFile(path.join(__dirname, f), 'utf8', (e, b) => { if (e) { res.writeHead(500); return res.end(); } res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' }); res.end(versioned(b)); });
const MIME = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.js': 'application/javascript', '.css': 'text/css', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg', '.txt': 'text/plain; charset=utf-8' };
const serveFile = (res, dir, name) => {
  const ext = path.extname(name).toLowerCase();
  if (!/^[\w.-]+$/.test(name) || name.startsWith('.') || !MIME[ext]) { res.writeHead(404); return res.end(); }
  fs.readFile(path.join(dir, name), (e, b) => {
    if (e) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': MIME[ext], 'Cache-Control': /\.(js|css)$/.test(name) ? 'no-cache' : 'public, max-age=3600' }); res.end(b);
  });
};
const ipOf = req => (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
// per-IP rate limits: name -> ip -> timestamps
const limits = {};
function limited(name, ip, n, ms) {
  const m = limits[name] = limits[name] || new Map(), now = Date.now(), l = (m.get(ip) || []).filter(t => now - t < ms);
  if (l.length >= n) { m.set(ip, l); return true; }
  l.push(now); m.set(ip, l); return false;
}
setInterval(() => { const now = Date.now(); for (const m of Object.values(limits)) for (const [ip, l] of m) if (!l.some(t => now - t < 864e5)) m.delete(ip); }, 36e5);
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const esc = s => String(s).replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const avUrl = (code, f) => `/r/${code}/av/${f}`;
const bgFile = (code, u) => { const m = typeof u === 'string' && u.match(/^\/r\/([A-Z0-9]{3,20})\/av\/(bg-\w+\.(?:jpg|png|webp))$/); return m && m[1] === code ? m[2] : ''; };
const dropBg = (code, u) => { const f = bgFile(code, u); if (f) fs.unlink(path.join(avDir(code), f), () => {}); };
const dropAvatar = (code, u) => { const m = typeof u === 'string' && u.match(/^\/r\/[A-Z0-9]{3,20}\/av\/(av-\w+\.(?:jpg|png|webp))$/); if (m) fs.unlink(path.join(avDir(code), m[1]), () => {}); };
const meOf = (p, status) => ({ status, id: p.id, sid: p.sid, name: p.name, role: p.role || 'player', avatar: p.avatar || '' });

function closeRoom(code, why) {
  const R = rooms.get(code); if (!R) return;
  rooms.delete(code); if (R.unwatch) R.unwatch(); clearTimeout(R.brkT); clearTimeout(R.playT); clearTimeout(R.pubT);
  R.clients.forEach(r => { try { sse(r, 'closed', { why: why || '' }); r.end(); } catch {} });
  delete dirty[fileOf(code)]; clearTimeout(timers[fileOf(code)]);
  fs.rm(dirOf(code), { recursive: true, force: true }, () => {});
  console.log('closed room', code, why || '');
}
// rooms close after 24 hours with nobody online (named rooms: after NAMED_IDLE, 3 hours); lobby entries go after 90 s with their page closed
setInterval(() => {
  const now = Date.now();
  for (const [code, R] of rooms) {
    const anyone = R.s.people.some(p => isOn(R, p.key));
    if (anyone) { R.s.lastSeen = now; saveSoon(fileOf(code), () => R.s); }
    else if (!R.s.named && now - (R.s.lastSeen || R.s.created) > 864e5) closeRoom(code, 'Nobody has been in this room for 24 hours');
    else if (R.s.named && now - (R.s.lastSeen || R.s.created) > NAMED_IDLE) closeRoom(code, 'Nobody has been in this room for a while');
  }
}, Math.min(5 * 60e3, NAMED_IDLE / 4));
setInterval(() => {
  const now = Date.now();
  for (const R of rooms.values()) {
    let ch = false;
    for (const e of R.lobby.values()) if (!isOn(R, e.key) && now - (R.offSince.get(e.key) || e.t) > 90e3) { dropAvatar(R.s.code, e.avatar); R.lobby.delete(e.id); ch = true; }
    if (ch) pushLobby(R);
    // a player whose page has been closed for 90 s sits out, so the others can play on
    const g = native(R); if (g && R.s.priv.phase !== 'over') for (const p of R.s.priv.players.filter(x => !x.out)) { const q = R.s.people.find(x => x.id === p.id); if (!q || (!isOn(R, q.key) && now - (R.offSince.get(q.key) || BOOT) > PLAY_AWAY)) playDrop(R, p.id); }
  }
}, Math.min(15e3, PLAY_AWAY / 4));
// countdown: with start.auto, the room goes live (scene game) when the time comes
setInterval(() => {
  const now = Date.now();
  for (const R of rooms.values()) { const st = R.s.start; if (R.s.scene === 'starting' && st.auto && st.at && st.at <= now) { R.s.scene = 'game'; st.at = null; commit(R); } }
}, 1000);

// ---- host actions: each is a small server-side change (no whole-state saves), checked against the caller's role
function hostAct(R, me, b) {
  const s = R.s, person = id => s.people.find(p => p.id === id);
  const release = pid => s.seats.forEach(x => { if (x.personId === pid) x.personId = null; });
  const remember = (pid, name) => { const k = s.known[pid] = s.known[pid] || []; if (name && !k.includes(name)) k.push(name); if (k.length > 10) k.shift(); };
  switch (b.action) {
    case 'admit': {
      const e = R.lobby.get(b.id); if (!e) return 'That person is no longer waiting';
      if (s.people.length >= ROOM_SIZE) return `The room is full (${ROOM_SIZE} people)`;
      R.lobby.delete(e.id);
      s.people.push({ id: e.id, name: e.name, sid: e.sid, key: e.key, avatar: e.avatar || '', camOff: !!e.camOff, micOff: !!e.micOff, joined: true, role: 'player', away: false, muted: false });
      pushLobby(R); break;
    }
    case 'deny': {
      const e = R.lobby.get(b.id); if (!e) return 'That person is no longer waiting';
      R.lobby.delete(e.id); dropAvatar(s.code, e.avatar); sendTo(R, e.key, 'me', { status: 'denied' }); pushLobby(R); return null;
    }
    case 'table': return 'async';
    case 'nextGame':
      clearTable(R); break;
    case 'refresh': if (s.table) watcher(s.table).refresh(watchId(s.table)); return null;
    case 'finish': { // record the table by hand (the watcher couldn't read the result, or the host wants it now)
      if (!s.table) return 'No table'; if (s.table.ended) return 'This game is already in tonight\'s list';
      if (native(R)) return playMove(R, me, { move: 'end' }); // its own scores
      if (modOf(s.table) && modOf(s.table).manual) return 'Add the result in the Game tab'; // several games in one lobby
      const mod = modOf(s.table), team = mod && mod.teams.includes(b.team) ? b.team : null;
      if (team) s.table[mod.data] = Object.assign({}, s.table[mod.data], { winner: team });
      record(R, null, team ? s.seats.filter(x => x.team === team).map(x => x.bgaId) : Array.isArray(b.winners) ? b.winners.map(String) : []); break;
    }
    case 'delGame': { const i = +b.i; if (!(i >= 0 && i < s.games.length)) return 'No such game'; s.games.splice(i, 1); break; }
    case 'winner': { // fix tonight's winner of a game: {i, bgaId}
      const g = s.games[+b.i]; if (!g) return 'No such game';
      g.standings.forEach(r => { r.rank = r.bgaId === String(b.bgaId) ? 1 : (r.rank === 1 ? 2 : r.rank); }); break;
    }
    case 'assign': {
      if (native(R)) return 'Nobody needs a seat in this game';
      const seat = s.seats.find(x => x.bgaId === String(b.bgaId)); if (!seat) return 'No such seat';
      if (b.personId) { const p = person(b.personId); if (!p) return 'No such person'; release(p.id); seat.personId = p.id; remember(p.id, seat.bgaName); }
      else seat.personId = null;
      break;
    }
    case 'role': {
      const p = person(b.id); if (!p) return 'No such person'; if (p.role === 'owner') return "The owner is always a host";
      p.role = b.role === 'host' ? 'host' : 'player'; pushLobbyTo(R, p); break;
    }
    case 'owner': {
      if (me.role !== 'owner') return 'Only the owner can hand the room over';
      const p = person(b.id); if (!p || p === me) return 'No such person';
      me.role = 'host'; p.role = 'owner'; s.ownerId = p.id; pushLobbyTo(R, p); break;
    }
    case 'remove': {
      const p = person(b.id); if (!p) return 'No such person'; if (p.role === 'owner') return "The owner can't be removed";
      if (p === me) return 'Use Leave room';
      release(p.id); dropAvatar(s.code, p.avatar); s.people = s.people.filter(x => x !== p); sendTo(R, p.key, 'me', { status: 'removed' }); playDrop(R, p.id); break;
    }
    case 'away': { const p = person(b.id); if (!p) return 'No such person'; p.away = !!b.away; if (p.away) { release(p.id); playDrop(R, p.id); } break; }
    case 'mute': { const p = person(b.id); if (!p) return 'No such person'; p.muted = !!b.muted; break; }
    case 'scene': {
      if (!['starting', 'hosts', 'game', 'break', 'ending'].includes(b.scene)) return 'Unknown scene';
      // Hosts: the hosts talk to the stream (only they're heard there, and they only hear each other); "back" returns to the scene before
      if (b.scene === 'hosts' && s.scene !== 'hosts') s.prevScene = s.scene;
      s.scene = b.scene; clearTimeout(R.brkT); if (b.scene !== 'starting' && b.scene !== 'hosts') s.start.at = null; break;
    }
    case 'countdown': {
      const st = s.start, now = Date.now();
      if (b.clear) st.at = null;
      else if (b.min !== undefined) st.at = now + Math.max(0, Math.min(600, +b.min || 0)) * 60e3;
      else if (b.add !== undefined) st.at = Math.max(now, st.at || now) + Math.max(-600, Math.min(600, +b.add || 0)) * 60e3;
      if (st.at && st.at <= now) st.at = null;
      if (b.auto !== undefined) st.auto = !!b.auto; break;
    }
    case 'room': { const n = clean(b.name, 40); if (!n) return 'Give the room a name'; s.name = n; break; }
    case 'stream': {
      if (b.title !== undefined) s.start.title = clean(b.title, 60);
      if (b.sub !== undefined) s.start.sub = clean(b.sub, 120);
      if (b.endTitle !== undefined) s.end.title = clean(b.endTitle, 60);
      if (b.endSub !== undefined) s.end.sub = clean(b.endSub, 120);
      if (b.brk !== undefined) s.auto.brk = !!b.brk;
      if (b.game !== undefined) s.auto.game = !!b.game;
      break;
    }
    case 'vdo': {
      const v = s.vdo;
      if (['default', 'lighter', 'meshcast'].includes(b.mode)) v.mode = b.mode;
      if ([360, 480, 540, 720, 1080].includes(+b.res)) v.res = +b.res;
      if (+b.kbps >= 200 && +b.kbps <= 6000) v.kbps = +b.kbps;
      if (+b.liteKbps >= 100 && +b.liteKbps <= 2000) v.liteKbps = +b.liteKbps;
      if (b.mcBase !== undefined) { const u = clean(b.mcBase, 200); v.mcBase = /^https:\/\/[\w.-]+(:\d+)?(\/[\w./-]*)?$/.test(u) ? u : ''; }
      break;
    }
    case 'obs':
      // BGA only shows tables to signed-in visitors: "login" puts BGA's sign-in page in OBS's BGA source (the host signs in with Interact; OBS keeps the cookie)
      if (b.cmd === 'login') { s.obsLogin = b.on ? Date.now() : 0; send(R, 'fx', { kind: 'obs', cmd: 'sync' }); break; }
      send(R, 'fx', { kind: 'obs', cmd: b.cmd === 'reload' ? 'reload' : 'sync' }); return null;
    case 'music': { // background music on the starting/break/ending scenes (assets/music.js plays it in the overlay)
      const m = s.music;
      if (b.src !== undefined) m.src = b.src === 'custom' || /^[a-z0-9]{1,20}$/.test(b.src) ? b.src : '';
      if (b.url !== undefined) { const u = clean(b.url, 300); m.url = /^https?:\/\//i.test(u) || /^UC[\w-]{22}$/.test(u) ? u : ''; }
      if (b.credit !== undefined) m.credit = clean(b.credit, 120);
      if (b.vol !== undefined) m.vol = Math.max(0, Math.min(100, Math.round(+b.vol) || 0));
      for (const k of ['starting', 'hosts', 'brk', 'ending', 'shuffle', 'show', 'paused', 'games']) if (b[k] !== undefined) m[k] = !!b[k];
      break;
    }
    case 'bg': { // background picture of the starting/break/ending scenes (and round the table in Game when bg.game)
      const g = s.bg, num = (v, lo, hi, d) => { const n = +v; return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
      if (b.url !== undefined) {
        const u = clean(b.url, 500), own = bgFile(s.code, u);
        if (u && !own && !/^https?:\/\/[^\s"'()\\]+$/i.test(u)) return 'Use an http(s) link to a picture';
        if (u !== g.url) dropBg(s.code, g.url);
        g.url = u; if (u && b.mode === undefined) g.mode = 'custom';
      }
      if (b.mode !== undefined) g.mode = ['default', 'gradient', 'custom'].includes(b.mode) ? b.mode : 'default';
      if (b.zoom !== undefined) g.zoom = num(b.zoom, 1, 2.5, 1);
      if (b.x !== undefined) g.x = Math.round(num(b.x, 0, 100, 50));
      if (b.y !== undefined) g.y = Math.round(num(b.y, 0, 100, 50));
      if (b.dim !== undefined) g.dim = num(b.dim, 0, 0.85, 0);
      if (b.blur !== undefined) g.blur = Math.round(num(b.blur, 0, 20, 0));
      if (b.game !== undefined) g.game = !!b.game;
      break;
    }
    case 'banner': { // a big message over the stream (and a toast on everyone's page) for a few seconds
      const title = clean(b.title, 60), sub = clean(b.sub, 120); if (!title && !sub) return 'Type a banner';
      const color = { amber: '#f2b84b', red: '#e5534b', green: '#2e8a52', blue: '#3a5a8c' }[b.color] || '#3a5a8c';
      send(R, 'fx', { kind: 'banner', title, sub, color, ms: Math.max(2, Math.min(60, +b.sec || 6)) * 1000 }); return null;
    }
    case 'close': if (me.role !== 'owner') return 'Only the owner can close the room'; closeRoom(s.code, 'The owner closed the room'); return 'closed';
    default: return 'Unknown action';
  }
  commit(R); return null;
}
// a person who became (or stopped being) a host gets (or loses) the join-request list straight away
function pushLobbyTo(R, p) { const l = isHost(p) ? lobbyList(R) : []; R.clients.forEach(r => { if (r.key === p.key) sse(r, 'lobby', l); }); }
function moduleTable(R, mod, room) {
  const s = R.s;
  s.table = { id: mod.prefix + ':' + room, kind: mod.kind, url: mod.roomUrl(room), game: mod.kind, gameName: mod.name, box: mod.box, status: 'loading', openedBy: [], turns: 'connecting',
    note: '', error: '', ended: false, match: '', [mod.data]: null, t: Date.now(), ...(mod.inApp ? { names: {} } : {}) };
  s.seats = []; s.active = []; clearTimeout(R.brkT); if (!mod.native) { clearTimeout(R.playT); s.priv = null; } watchTable(R); commit(R);
}
// Secret Hitler is played in the room page: a host starts a game, the server opens a lobby on the game server
async function newShGame(R) {
  const mod = games.byKind('secrethitler'); if (!mod.enabled) return 'Secret Hitler isn\'t set up on this server';
  let lobby; try { lobby = await mod.newLobby(); } catch (e) { return 'Couldn\'t reach the Secret Hitler server. Try again in a moment.'; }
  if (!rooms.has(R.s.code)) return 'Room closed';
  moduleTable(R, mod, lobby); return null;
}
// Game.City and the party games shared from a host's screen (gamecity.js, party.js): nothing to watch. Their actions start with their prefix (gc…, ps…)
const manualOf = (action, kind) => { const x = /^([a-z]{2})[A-Z]/.exec(action || ''); return x && games.list.find(g => g.manual && g.prefix === x[1] && (!kind || g.kind === kind)); };
function manualNew(R, me, mod) { moduleTable(R, mod, Date.now().toString(36)); Object.assign(R.s.table, { status: 'recruiting', turns: 'off', [mod.data]: mod.fresh(me.id) }); }
function manualAct(R, me, b) {
  const s = R.s, t = s.table, mod = t && manualOf(b.action, t.kind); if (!mod) return 'That game isn\'t open any more';
  const was = t.status, e = mod.act({ t, s, me, isHost: isHost(me), on: id => { const p = s.people.find(x => x.id === id); return !!p && isOn(R, p.key); } }, b); if (e) return e;
  if (t.status === 'playing' && was !== 'playing' && s.auto.game && s.scene === 'break') s.scene = 'game';
  commit(R); return null;
}
async function setTable(R, url) {
  const s = R.s;
  const links = bga.linksIn(url); // the pasted text and the links in it (BGA's share button adds "Play X for free with me:")
  for (const mod of games.list) { // a game module's room (Codenames, Secret Hitler): players join it there, we follow it as a spectator
    const room = mod.enabled && links.map(l => mod.parseLink(l)).find(Boolean); if (!room) continue;
    const id = mod.prefix + ':' + room;
    if (s.table && s.table.id === id) { mod.refresh(room); return null; }
    moduleTable(R, mod, room); return null;
  }
  let link = null; for (const l of links) if ((link = await bga.resolveLink(l)) && link.id) break;
  if (!link || !link.id) return "That isn't a Board Game Arena table" + games.list.filter(g => g.enabled && !g.inApp || g.kind === 'secrethitler' && g.enabled).map(g => ', ' + g.name).join('').replace(/, ([^,]+)$/, ' or $1') + " link. Copy the link from the table's page on BGA (it has table= and a number), or the room link from codenames.game" + (games.byKind('secrethitler').enabled ? ', or the lobby link from Secret Hitler (it has ?lobby=)' : '') + '.';
  if (!rooms.has(s.code)) return 'Room closed';
  if (s.table && s.table.id === link.id) { bga.refresh(link.id); return null; }
  const done = s.games.find(g => g.tableId === link.id);
  s.table = { id: link.id, url: link.server && link.game ? bga.spectUrl({ id: link.id, server: link.server, game: link.game }) : bga.tableUrl(link.id),
    game: link.game || '', gameName: pretty(link.game), box: bga.box(link.game), status: 'loading', openedBy: [], turns: 'waiting', note: '', error: '', ended: !!done, t: Date.now() };
  s.seats = []; s.active = []; s.priv = null; clearTimeout(R.playT); clearTimeout(R.brkT);
  if (!done) watchTable(R); else if (R.unwatch) { R.unwatch(); R.unwatch = null; }
  commit(R); return null;
}

// ---- player actions (any person in the room, by their key)
// the lobby code and the name this person plays under (unique, 12 letters at most: the game server's limit). Only for people in the room.
function shJoin(R, me) {
  const s = R.s, t = s.table, mod = modOf(t); if (!mod || !mod.inApp || mod.native || mod.manual) return 'No Secret Hitler game in this room';
  t.names = t.names || {};
  if (!t.names[me.id]) {
    const taken = new Set(Object.entries(t.names).filter(([id]) => id !== me.id).map(([, n]) => n.toLowerCase()));
    const base = String(me.name).replace(/\s+/g, ' ').trim().slice(0, 12) || 'Player'; let n = base, i = 2;
    while (taken.has(n.toLowerCase())) n = base.slice(0, 12 - String(i).length) + i++;
    t.names[me.id] = n; me.away = false; commit(R);
  }
  return { base: mod.BASE, lobby: roomOf(t), name: t.names[me.id] };
}
function playerAct(R, me, b) {
  const s = R.s;
  switch (b.action) {
    case 'opened': if (s.table && !s.table.openedBy.includes(me.id)) s.table.openedBy.push(me.id); break;
    case 'claim': {
      const seat = s.seats.find(x => x.bgaId === String(b.bgaId)); if (!seat) return 'No such seat';
      if (seat.personId && seat.personId !== me.id) { const o = s.people.find(p => p.id === seat.personId); return `${o ? o.name : 'Someone'} has that seat. Ask a host if it's wrong.`; }
      s.seats.forEach(x => { if (x.personId === me.id) x.personId = null; }); seat.personId = me.id; me.away = false;
      const k = s.known[me.id] = s.known[me.id] || []; if (!k.includes(seat.bgaName)) k.push(seat.bgaName); if (k.length > 10) k.shift();
      break;
    }
    case 'unclaim': s.seats.forEach(x => { if (x.personId === me.id) x.personId = null; }); break;
    case 'playing': me.away = false; break;
    case 'leave': {
      if (me.role === 'owner') return 'Hand the room to someone else first (tap their camera), or close the room';
      s.seats.forEach(x => { if (x.personId === me.id) x.personId = null; }); dropAvatar(s.code, me.avatar); s.people = s.people.filter(p => p !== me); playDrop(R, me.id); break;
    }
    default: return 'Unknown action';
  }
  commit(R); return null;
}

// ---- pages for the server operator (/admin, only with ADMIN_PASSWORD)
function adminAuth(req, res) {
  if (!ADMIN) { res.writeHead(404); res.end(); return false; }
  const given = Buffer.from((req.headers.authorization || '').replace(/^Basic /, ''), 'base64').toString().split(':').slice(1).join(':');
  if (same(given, ADMIN)) return true;
  res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Boardgame Night admin"' }); res.end('Auth required'); return false;
}
// the BGA account the server signs in with (BGA_USERNAME / BGA_PASSWORD): who, and whether it worked; never the password
function bgaAcct() {
  const a = bga.account(), t = x => new Date(x).toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
  if (!a.configured) return '<span style=color:#fb4>Not set.</span> BGA only shows games to signed-in visitors: set BGA_USERNAME and BGA_PASSWORD (a separate BGA account that never plays) and restart, or live turns stay off.';
  if (a.as) return `<span style=color:#6c6>Signed in as <b>${esc(a.as)}</b></span> since ${t(a.at)}.`;
  if (a.error) return `<span style=color:#f66>Signing in as <b>${esc(a.user)}</b> failed:</span> ${esc(a.error)}${a.retry ? ' · next try ' + t(a.retry) : ''}`;
  return `Signing in as <b>${esc(a.user)}</b>…`;
}
function adminPage() {
  const rows = [...rooms.values()].sort((a, b) => b.s.created - a.s.created).map(R => {
    const on = R.s.people.filter(p => isOn(R, p.key)).length, age = Math.round((Date.now() - R.s.created) / 36e5 * 10) / 10;
    return `<tr><td><b>${esc(disp(R.s))}</b></td><td>${esc(R.s.name)}</td><td>${R.s.people.length} (${on} online)</td><td>${R.s.games.length}</td><td>${age} h</td><td><button data-c="${R.s.code}">Close</button></td></tr>`;
  }).join('');
  return `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Boardgame Night admin</title>
<style>body{font:15px system-ui,sans-serif;background:#12141a;color:#e8e6e1;padding:20px}table{border-collapse:collapse}td,th{padding:6px 12px;border-bottom:1px solid #2a2e38;text-align:left}button{cursor:pointer}</style>
<h1>Open rooms (${rooms.size}/${MAX_ROOMS})</h1>${store.ok ? '' : '<p style=color:#f66>' + esc(store.err) + '</p>'}${store.warn ? '<p style=color:#fb4>' + esc(store.warn) + '</p>' : ''}
<table><tr><th>Code</th><th>Name</th><th>People</th><th>Games</th><th>Age</th><th></th></tr>${rows || '<tr><td colspan=6>No rooms</td></tr>'}</table>
<h2>BGA account</h2><p id=bga>${bgaAcct()}</p>
<script>document.onclick=async e=>{const c=e.target.dataset.c;if(!c||!confirm('Close room '+c+'? Everyone in it is sent back to the start page.'))return;await fetch('/admin/close',{method:'POST',body:JSON.stringify({code:c})});location.reload()}</script>`;
}

// ---- HTTP
// the page modules of the games played in the room, in one script (each in its own try: one broken game doesn't take the others along)
function playJs(res) {
  const src = games.list.filter(g => g.native).map(g => { try { return `try{\n${fs.readFileSync(path.join(__dirname, 'assets', `game-${g.kind}.js`), 'utf8')}\n}catch(e){console.error('game-${g.kind}.js',e)}`; } catch { return ''; } }).join('\n');
  res.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': 'no-cache' }); res.end(src);
}
const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname, M = req.method;
  try {
    if (p === '/' && M === 'GET') return roomPage(req, res, null, '', 'index.html');
    if (p === '/health') return json(res, { ok: true, rooms: rooms.size, store: store.ok });
    if (p === '/time') return json(res, { now: Date.now() });
    if (p.startsWith('/assets/cn/')) return serveFile(res, path.join(__dirname, 'assets', 'cn'), p.slice(11)); // Codenames board fonts (OFL / Apache 2.0)
    if (p.startsWith('/assets/fonts/')) return serveFile(res, path.join(__dirname, 'assets', 'fonts'), p.slice(14)); // the lettering of the games played in the room (OFL / Apache 2.0, licences beside them)
    if (p.startsWith('/assets/sh/')) return serveFile(res, path.join(__dirname, 'assets', 'sh'), p.slice(11)); // Secret Hitler Online's art (CC BY-NC-SA)
    if (p.startsWith('/assets/voice/')) return serveFile(res, path.join(__dirname, 'assets', 'voice'), p.slice(14)); // spoken lines (see README.txt there)
    if (p === '/assets/play.js') return playJs(res);
    if (p.startsWith('/assets/')) return serveFile(res, path.join(__dirname, 'assets'), p.slice(8));
    if (p === '/favicon.ico') { res.writeHead(204); return res.end(); }
    if (p === '/admin' && M === 'GET') { if (!adminAuth(req, res)) return; res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(adminPage()); }
    if (p === '/admin/close' && M === 'POST') { if (!adminAuth(req, res)) return; const b = await body(req); closeRoom(normCode(b.code), 'The server operator closed the room'); return json(res, { ok: true }); }

    // host a room
    if (p === '/rooms' && M === 'POST') {
      const b = await body(req), ip = ipOf(req);
      if (HOST_CODE && !same(String(b.hostCode || ''), HOST_CODE)) return fail(res, 'Wrong host code', 403);
      const name = clean(b.name, 40), host = clean(b.hostName, 30), slug = String(b.slug || '').trim().replace(/[\s-]+/g, '');
      if (slug) { // a named room: already yours (your key) → back into it; someone else's → taken
        if (!NAME_RE.test(slug)) return fail(res, 'A room link name is 3 to 20 letters and numbers, like Benwell.');
        const ex = rooms.get(slug.toUpperCase()), mine = ex && b.key && ex.s.people.find(q => q.key && same(q.key, String(b.key)));
        if (mine) return json(res, { code: ex.s.code, slug: linkOf(ex.s), show: disp(ex.s), key: mine.key, again: true, ...meOf(mine, 'in') });
        if (ex) return fail(res, 'There is already a room called ' + ex.s.slug + '. Pick another name, or join it from Join a room.', 409);
      }
      if (!name || !host) return fail(res, 'Give the room a name and enter your name');
      if (rooms.size >= MAX_ROOMS) return fail(res, 'This server has as many rooms open as it can take. Try again later.', 503);
      if (limited('host', ip, MAX_PER_IP, 864e5)) return fail(res, `You can host ${MAX_PER_IP} rooms a day from here. Rejoin one you already have from the start page.`, 429);
      const code = slug ? slug.toUpperCase() : newCode(), s = defaults(code, name), me = { id: uid(), name: host, sid: 'bgn' + rnd(5), key: rnd(16), avatar: '', joined: true, role: 'owner', away: false, muted: false };
      s.people.push(me); s.ownerId = me.id; if (slug) { s.named = true; s.slug = slug; }
      const R = runtime(s); rooms.set(code, R); writeNow(fileOf(code), s);
      console.log('new room', code);
      return json(res, { code, slug: linkOf(s), show: disp(s), key: me.key, ...meOf(me, 'in') });
    }
    // does a code exist? (rate-limited; an unknown code and a full room give different answers only after this limit)
    let m = p.match(/^\/rooms\/([A-Za-z0-9-]{3,24})$/);
    if (m && M === 'GET') {
      if (limited('lookup', ipOf(req), 20, 60e3)) return fail(res, 'Too many tries. Wait a minute and try again.', 429);
      const R = rooms.get(normCode(m[1])); if (!R) return fail(res, 'No open room with that code or name. Check it with your host.', 404);
      return json(res, { code: R.s.code, slug: linkOf(R.s), show: disp(R.s), name: R.s.name, full: R.s.people.length >= ROOM_SIZE });
    }

    m = p.match(/^\/r\/([A-Za-z0-9-]{3,24})(\/.*)?$/);
    if (!m) { res.writeHead(404, { 'Content-Type': 'text/plain' }); return res.end('Not found'); }
    const code = normCode(m[1]), rest = m[2] || '', R = rooms.get(code);
    const canon = R ? linkOf(R.s) : m[1].replace(/-/g, ''); // the address bar shows /r/KQ7M2X or /r/Benwell (an unknown room keeps its case: it may be hosted again)
    if (code && m[1] !== canon && M === 'GET' && !rest.startsWith('/av/')) {
      res.writeHead(302, { Location: '/r/' + canon + rest + u.search }); return res.end();
    }
    if (!R) {
      if (M === 'GET' && (rest === '' || rest === '/')) return roomPage(req, res, null, m[1].replace(/-/g, '')); // the page explains the room is gone
      if (M === 'GET' && /^\/overlay(\/portrait)?\/?$/.test(rest)) return page(res, 'overlay.html'); // OBS keeps it open: it waits for the room to open
      if (M === 'GET' && rest === '/bga') return page(res, 'tv.html'); // it waits too
      if (M === 'GET' && rest === '/state') { // 404, with a stand-in for the overlay: the Starting scene of an empty room named after the link
        const ph = defaults(code, m[1].replace(/-/g, '')); delete ph.vdo; delete ph.priv; delete ph.kept; ph.placeholder = true;
        res.writeHead(404, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify({ error: 'No open room with that code', placeholder: ph }));
      }
      return fail(res, 'No open room with that code', 404);
    }
    const s = R.s;
    if (M === 'GET' && (rest === '' || rest === '/')) return roomPage(req, res, R);
    if (M === 'GET' && /^\/overlay(\/portrait)?\/?$/.test(rest)) return page(res, 'overlay.html');
    if (M === 'GET' && rest === '/state') return json(res, pub(R));
    if (M === 'GET' && rest.startsWith('/av/')) return serveFile(res, avDir(code), rest.slice(4));
    // OBS fallback: the BGA Browser source points here and follows the redirect to the current table's spectator view
    if (M === 'GET' && rest === '/bga') {
      if (obsLoginOn(s)) { res.writeHead(302, { Location: BGA_LOGIN, 'Cache-Control': 'no-store' }); return res.end(); }
      if (s.table && s.table.url && !modOf(s.table)) { res.writeHead(302, { Location: s.table.url, 'Cache-Control': 'no-store' }); return res.end(); }
      return page(res, 'tv.html');
    }
    if (M === 'GET' && rest === '/events') {
      const k = u.searchParams.get('k') || '';
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write('retry: 3000\n\n'); res.key = k; res.stream = !k && u.searchParams.has('overlay'); res.tv = res.stream && u.searchParams.has('tv'); R.clients.add(res); if (res.tv) commit(R, false); // the overlay: it also gets what the game shows viewers
      const who = personBy(R, k), lob = !who && k && [...R.lobby.values()].find(e => e.key === k);
      if (who || lob) {
        R.online.set(k, (R.online.get(k) || 0) + 1);
        if (who) { who.joined = true; if (who.away && u.searchParams.get('back') === '1') who.away = false; s.lastSeen = Date.now(); commit(R); }
        else pushLobby(R);
      }
      sse(res, 'state', stateFor(R, res, pub(R)));
      if (isHost(who)) sse(res, 'lobby', lobbyList(R));
      req.on('close', () => {
        R.clients.delete(res); if (res.tv && rooms.get(code) === R) commit(R, false);
        if (who || lob) {
          const n = (R.online.get(k) || 1) - 1; if (n > 0) R.online.set(k, n); else { R.online.delete(k); R.offSince.set(k, Date.now()); if (who) s.lastSeen = Date.now(); }
          if (rooms.get(code) === R) { if (who) commit(R, false); else pushLobby(R); }
        }
      });
      return;
    }
    if (M !== 'POST') { res.writeHead(404); return res.end(); }

    if (rest === '/join') {
      if (limited('join', ipOf(req), 20, 60e3)) return fail(res, 'Too many tries. Wait a minute and try again.', 429);
      const b = await body(req), k = String(b.key || ''), p0 = personBy(R, k);
      if (p0) return json(res, { key: p0.key, ...meOf(p0, 'in') });
      const name = clean(b.name, 30); if (!name) return fail(res, 'Enter your name');
      let e = k && [...R.lobby.values()].find(x => x.key === k);
      if (!e) {
        if (s.people.length >= ROOM_SIZE) return fail(res, `This room is full (${ROOM_SIZE} people)`, 409);
        if (R.lobby.size >= 20) return fail(res, 'Too many people are waiting to join this room. Try again in a moment.', 429);
        e = { id: uid(), key: rnd(16), sid: 'bgn' + rnd(5), name, t: Date.now() }; R.lobby.set(e.id, e);
      } else { e.name = name; e.t = Date.now(); }
      pushLobby(R);
      return json(res, { key: e.key, status: 'waiting', id: e.id, sid: e.sid, name: e.name, role: 'player', avatar: e.avatar || '' });
    }
    // everything below is signed with the caller's key (in the body, or X-Key for the picture upload)
    if (rest === '/avatar') {
      const k = String(req.headers['x-key'] || ''), who = personBy(R, k) || [...R.lobby.values()].find(e => e.key === k);
      if (!who) return fail(res, 'Not in this room', 403);
      const buf = await raw(req, 3e5); if (!buf) return fail(res, 'Picture too big (300 KB at most)', 413);
      const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.slice(0, 4).toString('hex') === '89504e47' ? 'png' : buf.slice(8, 12).toString() === 'WEBP' ? 'webp' : '';
      if (!ext) return fail(res, 'Send a JPEG, PNG or WebP picture');
      const f = 'av-' + rnd(8) + '.' + ext; fs.mkdirSync(avDir(code), { recursive: true }); fs.writeFileSync(path.join(avDir(code), f), buf);
      dropAvatar(code, who.avatar); who.avatar = avUrl(code, f);
      if (s.people.includes(who)) commit(R); else pushLobby(R);
      return json(res, { avatar: who.avatar });
    }
    if (rest === '/bgimg') { // a host uploads a background picture (raw JPEG/PNG/WebP, key in X-Key); the overlay shows it straight away
      const who = personBy(R, String(req.headers['x-key'] || ''));
      if (!isHost(who)) return fail(res, 'Only hosts can do that', 403);
      const buf = await raw(req, 8e6); if (!buf) return fail(res, 'Picture too big (8 MB at most)', 413);
      const ext = buf[0] === 0xff && buf[1] === 0xd8 ? 'jpg' : buf.slice(0, 4).toString('hex') === '89504e47' ? 'png' : buf.slice(8, 12).toString() === 'WEBP' ? 'webp' : '';
      if (!ext) return fail(res, 'Send a JPEG, PNG or WebP picture');
      const f = 'bg-' + rnd(8) + '.' + ext; fs.mkdirSync(avDir(code), { recursive: true }); fs.writeFileSync(path.join(avDir(code), f), buf);
      dropBg(code, s.bg.url); Object.assign(s.bg, { url: avUrl(code, f), mode: 'custom' }); commit(R);
      return json(res, { url: s.bg.url });
    }
    const b = await body(req), k = String(b.key || ''), me = personBy(R, k);
    if (rest === '/me') {
      if (me) return json(res, { key: me.key, ...meOf(me, 'in') });
      const e = k && [...R.lobby.values()].find(x => x.key === k);
      return e ? json(res, { key: e.key, status: 'waiting', id: e.id, sid: e.sid, name: e.name, role: 'player', avatar: e.avatar || '' }) : fail(res, 'Not in this room', 404);
    }
    if (rest === '/media') {
      const who = me || (k && [...R.lobby.values()].find(x => x.key === k)); if (!who) return fail(res, 'Not in this room', 403);
      who.camOff = !b.cam; who.micOff = !b.mic;
      if (me) commit(R); else pushLobby(R);
      return json(res, { ok: true });
    }
    if (rest === '/obs') { // the overlay inside OBS says whether it reached obs-websocket (shown to hosts)
      const h = b.hole || {}, n = v => Math.max(0, Math.min(4000, Math.round(+v || 0)));
      const o = { ok: !!b.ok, msg: clean(b.msg, 120), t: Date.now(), hole: { x: n(h.x), y: n(h.y), w: n(h.w), h: n(h.h) } };
      if (o.ok !== s.obs.ok || o.msg !== s.obs.msg || JSON.stringify(o.hole) !== JSON.stringify(s.obs.hole) || Date.now() - s.obs.t > 60e3) { s.obs = o; commit(R, false); }
      return json(res, { ok: true });
    }
    if (!me) return fail(res, 'Not in this room', 403);
    if (rest === '/act' && b.action === 'shJoin') { const r = shJoin(R, me); return typeof r === 'string' ? fail(res, r, 409) : json(res, r); }
    if (rest === '/act' && b.action === 'play') { const e = playMove(R, me, b); return e ? fail(res, e, 409) : json(res, { ok: true }); }
    if (rest === '/act' && manualOf(b.action)) { const e = manualAct(R, me, b); return e ? fail(res, e, 409) : json(res, { ok: true }); }
    if (rest === '/act') { const e = playerAct(R, me, b); return e ? fail(res, e, 409) : json(res, { ok: true }); }
    if (rest === '/host') {
      if (!isHost(me)) return fail(res, 'Only hosts can do that', 403);
      if (b.action === 'table') { const e = await setTable(R, String(b.url || '').slice(0, 500)); return e ? fail(res, e) : json(res, { ok: true }); }
      if (b.action === 'shNew') { const e = await newShGame(R); return e ? fail(res, e, 409) : json(res, { ok: true }); }
      if (b.action === 'gcNew' || b.action === 'psNew') { const mod = manualOf(b.action, b.kind); if (!mod) return fail(res, 'That game isn\'t on this server'); manualNew(R, me, mod); return json(res, { ok: true }); }
      if (b.action === 'playNew') { const e = playNew(R, String(b.kind), me); return e ? fail(res, e, 409) : json(res, { ok: true }); }
      if (b.action === 'summary') return json(res, { room: s.name, code: disp(s), created: s.created, people: s.people.map(p => p.name), games: s.games });
      const e = hostAct(R, me, b);
      if (e === 'closed') return json(res, { ok: true });
      return e ? fail(res, e, 409) : json(res, { ok: true });
    }
    res.writeHead(404); res.end();
  } catch (e) { console.error(e); if (!res.headersSent) fail(res, 'Server error', 500); else res.end(); }
});
// pictures nobody uses any more (lobby entries are gone after a restart)
setTimeout(() => {
  for (const R of rooms.values()) fs.readdir(avDir(R.s.code), (e, names) => {
    if (e) return; const used = new Set(R.s.people.map(p => (p.avatar || '').split('/').pop()).concat(bgFile(R.s.code, R.s.bg.url)));
    names.filter(n => (n.startsWith('av-') || n.startsWith('bg-')) && !used.has(n)).forEach(n => fs.unlink(path.join(avDir(R.s.code), n), () => {}));
  });
}, 5000);
server.listen(PORT, HOST, () => console.log(`Boardgame Night on http://${HOST}:${PORT}`));
