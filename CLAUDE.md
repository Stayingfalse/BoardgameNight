# Boardgame Night

A web app for streaming Board Game Arena (BGA) and Codenames (codenames.game) game nights: many rooms on one server, each with a camera call, a BGA table that everyone
opens, claimed BGA seats (so the app shows whose turn it is), tonight's list of games and winners, and an OBS overlay.
Built from the principles of `Stayingfalse/StreamOverlay` (server, lobby, keys, video layer) and `Stayingfalse/BoardGameArena_Discord_Turn_Bot`
(anonymous spectator reading of BGA tables). The design plan is `docs/PLAN.md`.

## Hard constraints (keep these)
- **Zero dependencies, no build step.** `server.js` + `bga.js` + `codenames.js` (Node 22 built-ins only, global `fetch` and `WebSocket`) plus plain HTML/CSS/JS.
  The one exception is the VDO.Ninja SDK from `https://cdn.jsdelivr.net/npm/@vdoninja/sdk@1.6.1/` (room.html: sdk + whip + whep; overlay.html: sdk + whep). Bump them together.
- Self-contained deploy: `docker compose up -d --build`; data lives in the `/data` volume (`name: bgn-data`).
- Exception: `secret-hitler/` is a separate Java service (Secret Hitler Online's backend, its own Dockerfile and container); the Node app never needs it unless `SH_BASE` is set.
- Live use: pages are loaded by OBS and by players' phones mid-stream. Prefer small, tested edits.

## Run locally
```
DATA_DIR=./data HOST=127.0.0.1 PORT=3000 node server.js
```
Env: `PORT`, `HOST`, `DATA_DIR`, `HOST_CODE` (optional: needed to create a room), `ADMIN_PASSWORD` (optional: `/admin`), `MAX_ROOMS` (50),
`MAX_ROOMS_PER_IP` (3 a day), `ROOM_SIZE` (12), `BGA_USERNAME` + `BGA_PASSWORD` (the BGA account the server signs in with: needed to follow turns), `BGA_COOKIE` (optional, see bga.js), `CN_LOBBY` (Codenames lobby, default `https://server-discord.gke.codenames.game`).
`PLAY_AWAY` (seconds a player's page may be closed before they sit out of a game played in the room, 90). `NAMED_IDLE` (seconds a named room may stay empty before it closes, 10800). `SH_BASE` (public address of the Secret Hitler server, empty = off). Test-only: `BGA_BASE`, `BGA_INFO_BASE`, `BGA_WS`, `BGA_POLL_SCALE`, `CN_POLL_SCALE`, `SH_POLL_SCALE`, `BREAK_DELAY` (seconds).

## Tests (`test/`)
```
PORT=4100 node test/fake-bga.js &
(cd secret-hitler/backend && gradle -q jar && PORT=4040 java -jar build/libs/secret-hitler-online.jar) &   # optional: Secret Hitler tests
BGA_USERNAME=botacct BGA_PASSWORD=pw SH_BASE=http://127.0.0.1:4040 SH_POLL_SCALE=0.05 CN_LOBBY=http://127.0.0.1:4100/cn CN_POLL_SCALE=0.05 BGA_BASE=http://127.0.0.1:4100 BGA_INFO_BASE=http://127.0.0.1:4100 BGA_WS=ws://127.0.0.1:4100/ws BGA_POLL_SCALE=0.05 BREAK_DELAY=1 NAMED_IDLE=8 \
  MAX_ROOMS_PER_IP=100 ADMIN_PASSWORD=adm DATA_DIR=/tmp/bgn-data HOST=127.0.0.1 PORT=3100 node server.js &
node test/api.mjs        # rooms, roles, lobby, table, claims, live turns over the fake websocket, finish, login wall, owner, close, admin
node test/browser.mjs    # Playwright: start page, host, phone join, let in, table, claim, your turn, overlay scenes (SHOTS=dir for screenshots)
node test/gamecity.mjs      # Game.City, over its own server, with a stand-in for its site
node test/party.mjs         # Jackbox, Big Potato and others: sharing a screen, over its own server, with stand-ins for their sites and the window picker
node test/play-server.mjs   # games played in the room, over its own server: secrets, restart, timers, leaving
for f in test/play-*.mjs; do node $f; done   # every game's rules (play-lib.mjs is only helpers)
```
`play-lib.mjs`: `server()` (own port and data folder), `room(names)`, `move`, `my`, `pub`, `shots(r)` (real pages, phone and overlay; `SHOTS` = folder).
`fake-bga.js` imitates tableview/tableinfos, the game page bootstrap and a Centrifugo-like websocket; drive it with `POST /_ctl {id, status, players, active, result, login, account}`.
It has BGA's sign-in (`/account` token + `POST /account/auth/loginUserWithPassword.html`, account `botacct`/`pw`); a table with `account:true` shows
tableview, tableinfos and its game page only to that session. `POST /_acct {pass, logout}` changes the password / ends sessions, `GET /_acct` → `{signins, tries}`.
It also imitates Codenames (lobby at `/cn`, a shard at `/cn/0`, Socket.IO over `/…/socket.io/`): `POST /_cn {room, players, teams {pid:'red/spymasters'|null}, phase:'game',
active:'team/role', clue, by (clue giver's name in the log), tip {i,pid,on}, reveal:i, logGuess (log the reveal as a guessCard), noLog (syncs without the log), gameover {team,reason}, next}`, `GET /_cn?room=` → `{players, match, watchers}`. Fake rooms outlive a test run, so the tests use a new room name each time.
`sh-players.mjs`: scripted Secret Hitler players (`play({base, lobby, names, start, gate})`, also a CLI); they take free pictures and only
make legal moves, once per situation (the server disconnects a player for a refused move). The Secret Hitler tests are skipped when nothing answers on `SH`/`SH_BASE`.
Gradle: there is no wrapper; use Gradle 8 (`gradle`; 7.x fails on Java 21). Maven Central sometimes answers 429: try again.
`sdk-stub.js` replaces the VDO.Ninja SDK in the browser test (canvas video per stream id). Kill test servers by PID, not `pkill -f` (it matches your own shell).

## Files
- `server.js`: rooms, persistence, SSE, all endpoints, host and player actions, BGA watcher hookup, expiry, `/admin`.
- `bga.js`: BGA link parsing (`parseLink`, `resolveLink` for bga.li), box art URL, spectator URL, and `watch(id, cb)`: one shared watcher per table id.
  Polls `tableinfos` (status, roster in `table_order`, final standings in `result.player[]` with `gamerank`); while playing, loads the game page
  (`/{server}/{game}?table=ID`), reads the spectator bootstrap (`gameui.completesetup(...)`, `current_player_name`, ws endpoint, `"gamestate"` +
  `"gamestates"` types + `"multiactive"`) and follows the Centrifugo websocket (`/table/t<ID>`: `gameStateChange`, `gameStateMultipleActiveUpdate`,
  `tableInfosChanged`, "end of game"). After 4 failed reconnects it polls the game page every 30 s.
  **Signing in** (since December 2026 BGA shows nothing, not even table info, to visitors who aren't signed in): with `BGA_USERNAME`/`BGA_PASSWORD`
  (a spare account that never plays; the Discord bot does the same) `signIn()` does what BGA's form does (`/account` → `requestToken` → POST
  `/account/auth/loginUserWithPassword.html`, `{data:{success,username}}`) at startup and whenever a request lands on the sign-in page or
  tableinfos refuses (expired session; `getIn`), then asks once more. Every watcher shares one cookie jar (`sharedJar`), and a new session gets a
  new request token (`acct.gen`). Failed sign-ins wait 1 min, doubling to 1 h (×`BGA_POLL_SCALE`); one at a time. `account()` → `/admin`'s
  "BGA account" line (signed in as / failed: reason / not set); the table's `error`/`note` say why too. The password is never logged or shown. HTTP is `node:http(s)`, never `fetch` (see Known limits). `info.turns`: waiting/connecting/live/retry/polling/off/done.
- `codenames.js`: Codenames rooms (protocol from the Discord bot's `docs/codenames-protocol.md`). `parseLink` (`codenames.game/r/<words-with-dashes>`),
  `watch(room, cb)`: one shared watcher per room that joins it as a spectator called `🤖 Boardgame Night` (Socket.IO v4 over a websocket, namespace `/cno2`:
  lobby → `updateServerURL` → shard → `createdMatch` → `sync` → `patch` (RFC 6902, `_stateID` checked, resync when out of step), `matchData`, `playNextMatch`).
  The spectator never picks a team, so it's left out of the roster (also by name, for an older one whose credentials were lost). Credentials per room
  are kept in `DATA_DIR/codenames.json` (30 days) so a restart rejoins as the same spectator. Duet rooms (`wrongNamespace`) and unknown rooms end as `gone`.
  `info.cn` = `{team, role, clue {word,number,team}, guessesLeft, remaining {red,blue}, starting, winner, reason, board [{w,c,r,t?}], last}` (`c` null until revealed or game over;
  `t` = ids of operatives who marked an unrevealed card (`tipCard`; `tips`' real shape is undocumented, `tipIds` reads a list of ids/`p#id`/`{playerID}` or `{"p#id":true}`);
  `last` = index of the card flipped most recently, found by comparing updates, null when joining a game already under way;
  `log` = the clue history `[{team, word, number, by, g:[{i, w, c}]}]`, oldest first: `readLog` reads the game log (`sync`'s `log`, `patch`'s
  `logEntries`: `giveClue`, `guessCard` (args[0] = card index; real shape undocumented, `cardOf` takes a number or `{index|cardIndex|i|id}`), `startMatch`
  clears it); a revealed card no guess entry names goes under the latest clue; a resync without a log keeps the history; a resync with one merges,
  keeping the order seen. `keep(prev, next)` (server, same match) keeps clues an update no longer carries. Empty while recruiting).
- `games.js`: game modules (Codenames, Secret Hitler), each a file exporting `kind`, `prefix` (table id `prefix:room`), `data` (the field of
  `table` it fills), `name`, `site`, `box`, `teams`, `enabled`, `home`, `parseLink`, `roomUrl`, `watch(id, cb)`, `refresh`; optional `secret`
  (the room id stays out of the public state: `pubTable` sends `id: prefix`, `url: ''`; games' `tableId` = `prefix:t:match`), `inApp`
  (played in the room page), `newLobby()`. server.js goes through `modOf(table)`; BGA is the default. The page side is
  `window.GAME_UI[kind]` in `assets/game-<kind>.js`: `name`, `site`, `picking`, `noSeats`, `label`, `teams`, `winText`/`winColor`, `chip`,
  `banner`, `go`, `line`, `tile(S,t,seat)` → `{tags, team, num, card}` (camera tags, team, turn-order number, a card in the tile's corner),
  `order`, `teamColor`, `board(el,S,t,hole)` + `css` (the overlay draws it in the hole), `wide` (true or `(S,t)=>bool`: the room page gives the
  game two thirds of the screen, cameras one third: `body.wide`, `#side` 66.7% wide or `#stage` 38dvh on phones; `#pGame` is then a size
  container, so a panel can lay itself out in columns with `@container`; the "Your turn" banner over the cameras is left out on the Game tab),
  and for `inApp`: `panel(ctx)` (an element the Game tab shows in place of Open/claim; `ctx = {S, me, host, act, hostCall}`) and `stop()`.
  (Codenames still has its own code paths in room/overlay; only Secret Hitler uses `GAME_UI` so far.) Add a game: a server module + a page module.
- **Games played in the room** (`docs/GAMES.md` is the guide, `docs/GAMES-PLAN.md` which games and why; Wavelength is the example):
  `play/<kind>.js` (rules: pure functions on one JSON object, made with `play/_kit.js`), `assets/game-<kind>.js` (page: `GAME_KIT.play({...})`), `assets/<kind>.svg`,
  `test/play-<kind>.mjs`. games.js finds them by file name (`native: true`), the server serves all page modules as `/assets/play.js`, and the picker lists them from
  `S.gm`: adding a game edits no shared file. In server.js: `playNew`, `playMove` (rolled back if the rules throw), `playSync` (after each move: public view → `onInfo`/`record`,
  next deadline → timer), `playDrop` (left, removed, "not playing", or page closed for `PLAY_AWAY`).
  State: `s.priv` = the whole game with its secrets, `s.kept[kind]` = settings and used words for the next one. **`pub()` drops both**; each page's `state` message
  carries `my` (`myPart`: the player's own part, or `stream` for the overlay, which connects with `?overlay=1`), so state and secret always arrive together. Quiet moves (dragging) send only `my` to
  whoever's changed and a small `live` to all. `table.play` = the public data; a seat's id = the person's id, so there's nothing to claim.
  On the room page `drawPlay` keeps the panel in place between updates (`GAME_KIT.patch` changes only what differs).
- `assets/game-ui.js` (`window.GAME_KIT`, also the kit for games played in the room, loaded before the page modules by room and overlay): what the pages do for any game module.
  `card(tile, card)`: the corner card on a camera tile (`.gcard`, top right; `{back:true,label,color,ink}` face down, `{src,alt}` face up; a new
  card pops in, face down → face up turns it over; hides the tile's PLAYING badge while it shows). `wide(module, S)`.
  Secret Hitler: a voter's ballot lies face down ("Voted") during the vote and turns over to Ja!/Nein when it's done (until the next nomination).
  **Looks**: every game played in the room has its own (`look` in its page module: flat colours, a display font from `assets/fonts/`, a full-screen
  `scene`). `K.dress(el, look)` turns it into CSS variables on the panel, the overlay's `#gmb`, `#cams` and `#gscn` (the scene, behind the cameras;
  clipped to the hole when the host's own background is on in Game). Modules style with the variables (`--gnd --ink --bg2 --accent…`, `--disp`), so
  nothing here is amber on black. `T.tall` (class `tall` on `#gmb`, `c.portrait`): the board's box is narrow, on the portrait overlay or with cameras
  down both sides. Cameras for these games, landscape: up to 6 in a row across the top; 7 or more, or two teams with 6 or more, half down each side
  (first team left). BGA, Codenames and Secret Hitler keep the look and layout described below.
  `assets/fonts/` (served by `/assets/fonts/*`): one `.woff2` per game, SIL OFL or Apache 2.0, licence beside each.
  **Quick tutorial**: `K.tour({kind, name, look, steps, rules})`, a window (`.gktour`, z-index 97) with a few illustrated cards and then all the rules. Opens by itself the first
  time someone is in a game on this device (`localStorage bgn.tours`), and from "Quick tutorial" under the game; says so when the game starts meanwhile (`tourNote`). Each page
  module's `tour` has its cards; Secret Hitler calls `K.tour` after Join. The tests mark every tutorial as seen (`TOURS=1` in `shots` doesn't).
  **Who hears whom**: a module's `silent(c, id)` (seen, not heard: `.cam.shh`), `hears` (nor seen) and `onAir` (the stream); done on each device by `heard(p)` in room.html.
  Articulate uses it for Zoo Keeper mode (`opts.zoo`: `all` = everyone but the team describing is muted, `team` = that team only hear each other) and buzzers (`opts.buzz`).
  **Sounds**: a module's `sound(c, was)` → `K.hear` (each new state) → `K.sound`, made with Web Audio, no files (Articulate's buzzers: a pitch per team, ding for Yes, low double buzz for No).
  **Spoken lines**: a module's `voice` (files in `assets/voice/`, see its README.txt) and `say(c, was)` → `[[file, ms from now]…]`, booked on the audio clock in `K.hear`; what hasn't begun is dropped when `endsAt` changes. Cheese Thief's narrator calls the hours
  (same lines for everyone, whoever is awake); if the files don't load, the clock strikes the hour instead. Made with ElevenLabs. Test: `test/play-voice.mjs`.
  Off per device (`localStorage bgn.sfx`, button under the game) or on the stream (`music.games`, Stream tab); only plays on the overlay in the Game scene. Test: `test/play-sound.mjs`.
  **A new step or your turn** (`draw()` in the kit): the panel scrolls to its top on a phone and takes no taps for 0.4 s, so the second half of a double tap lands on nothing. The list at the end follows `rank` (fewest first where the fewest wins).
  **Second thoughts**: a vote that ends when everyone's in stays open 5 s (`hold` in `play/_kit.js`, `g.closing`/`g.voteEnd`: Werewords, Insider, Spyfall). In Werewords and Insider the
  word stays hidden for 6 s after the Mayor/Master says who got it (`found`), with a way back; when time or answers run out, `late` asks whether somebody just got it.
  **Global** words (`opts.deck`): `play/articulate-global.js`, `insider-global.js`, `spyfall-global.js`. Both names where they differ ("torch / flashlight"), swaps only for what nobody else would know.
  **Clues** (Wavelength, Hues & Clues): while people guess, the clue giver can fix the text (`reword`) or throw it out (`toss`; hosts: `scrap`): the same person starts again, nobody scores (`K.fixClue`, `d.fixed`, `d.tossed`).
  A locked Hues token can be moved while others are still placing. Wavelength teams: two of the team have to agree before the dial locks (`g.agreed`; moving it asks again; one is enough when nobody else is guessing).
  **Two Rooms, what the stream hears**: `g.listen` `auto` (default: one room at a time, turns of about 30 s, `g.ear`/`g.hop`), a room or `both`, switched by hosts under the game. `data.listen` is what's heard now.
  Articulate's **Feels Bad** (`review` phase): `g.snap` is the turn as it was when the clock stopped; a host sets the words that count (`count`, `done`) and the turn is landed again from there.
  **Round a table** (`seats(c)` + `table(c, G)` in a page module, `K.seats` does the sums): the cameras are the seats, clockwise, you at the bottom; `#tbl` in room.html (`body.round`) and the `rd` branch of
  `layout()` in overlay.html. The table is drawn under the cameras, so an arm slides out from behind one. Tests: `test/play-table.mjs` (who sits where), `test/play-taps.mjs` (turns with real taps).
  **Cheese Thief** (`play/cheesethief.js`): night of 6 equal hours (`g.auto`: the paw goes by itself before the hour ends, so the length of an hour gives nothing away); a sleeper's page shows only a moon and hears nobody,
  those awake together see each other (`hears`, `silent`); `opts.night` `dark` (default: `tile().cover` hides sleepers' cameras completely, feeds keep running) or `eyes` (everyone in view, 16 s hours called by the narrator; `knock` = the thief picks helpers, `morning`); each night opens with 12 s of `notice` (what happens, and that viewers still see and hear everyone); the reveal is 21 s of css delays from `d.endsAt` (`story`, `arm`). Points are ours, the rest is the published rules.
  In the morning each player can put the hour they say they woke at on their cup (`claim {h}`, 0 takes it back; public as `claims`); the reveal crosses out the lies. `finish()` draws who holds the cheese in the end. Your card is covered again after every night. With dark screens the `hands` phase ends 5 s after the thief has picked.
  **That's Not a Hat** (`play/thatsnotahat.js`): claims are said aloud; after a no, anybody taps whether it was what the giver said (7 s to correct). First look: `LOOK_MS` a gift (`first`); `old` = the gift on the move was lying there before. `size`/`beside` in the page find a place for the big card and the moving gift that covers no other. Pictures: `assets/thatsnotahat-cards.svg` (Fluent Emoji, MIT, licence beside it).
  **Skull** (`play/skull.js`): the published rules, up to 8 players (the box says 6). Nothing in `data` says which disc is which: `pile[id]` is only a count, a disc's key on the page is round + seat + place, and
  the disc somebody loses is only in their own `my.lost` (and `stream`). The first disc is laid by everybody at once and can be changed until the last one is down. A picked disc is `up` (whose, never what) and lies face down until `tick` shows it (`UP_MS`, `LAST_MS` for the one that could win the bid). Your own come first, by themselves; others' by tapping the pile on the table or a button. `hue` = everybody's fixed colour.
  Somebody in the round leaves: the round starts again. `table()` looks for room between cameras and mats for the found roses and the words (`K.gap`), so nothing overlaps from 3 to 8 seats. Sounds `flip`, `skull`. All pictures are ours, drawn in the page module.
  **Liar's Dice** (`play/liarsdice.js`): Dudo's rules with wild ones (`lowest(g)` = the fewest of each number that may be bid now, public as `low`: the page's two rows, `pick` and `usual`, come from it). “Exactly right” is anybody's, out of turn too, and names the bid it means (`n`), so a late tap can't land on a newer one.
  Phases `bid` → `count` (the server gives it as long as the counting takes: `ms`, `lift`, `step`; the page works the delays out once from `endsAt`) → `verdict`. Dice are in `data` only from `count` on. Your own are behind “Look under your cup”, closed again each round. The last bids lie on the cups. Whoever is out can say in private whether they believe the bid (`guess`, `g.hunch`; shown after the count). Options: dice each, plain ones, lose by the difference, last-die rounds (off).
  **One Night Werewolf** (`play/onenight.js`): a card is a number: `g.roles[card]`, `g.first` = where it was dealt, `g.at` = where it is now (a player's id or `c0`–`c2`), `g.swaps` in order, `g.log` = everything done with a card, looks too (`{by,k,a,b}` | `{by,k,at[],roles[]}`): the replay has one beat for each. Secret until `turn`; then in `found` with `claims`, and `recap` = the last round on the end page. You act by the card you were dealt and win by the one in front of you.
  `g.steps` = every waking role in the game, called for a fixed time (`SECS`, +5 s with eyes closed) even if it lies in the middle or its player is done, so time gives nothing away; until `turn` the public part is the same whatever the cards are (the test compares).
  The Drunk has to swap: a card is picked for them when the time is nearly up. Somebody leaves before morning: new cards; after that their card stays and can still be voted for. No Doppelganger. Which roles are in for how many players (`deck`) is our own choice, like the points (village 1, Werewolves 2, Tanner 3).
  Voice: `on-*` lines plus Cheese Thief's `ct-dusk-*` and `ct-sleep`. Test on real pages: `test/play-night.mjs`.
- `secrethitler.js`: Secret Hitler on our copy of Secret Hitler Online (`secret-hitler/`, its own container). `newLobby()` (`GET /new-lobby`),
  `watch(code)` follows `/spectate?lobby=` (public data only, see below) → `info.sh` = `{state, last, president, chancellor, lastPresident,
  lastChancellor, target, liberal, fascist, tracker, trackerUp, draw, discard, lastPolicy, veto, votes (after a vote), voted, dead[],
  investigated[], count, winner, reason, roles (game over only)}`; `active` = who must act (voters who haven't voted, else Chancellor/President).
  A finished result stays up while the lobby waits for the next game (`final`). 4404/timed out → `gone`.
- `assets/game-secrethitler.js`: the page module. The **play panel**: Join → `/act shJoin` → `{base, lobby, name}`, then the phone opens
  `base/game?name&lobby` itself (roles and cards never pass through Boardgame Night), takes a free picture (the server only starts when
  everyone has one), pings every 15 s, reconnects when closed (the server closes a socket on any refused move; we only offer legal ones),
  and rejoins on reload while `table.names` has the person (unless they tapped Leave: `localStorage bgn.shleft.<t>`). Hosts get Start (CPU
  "Bot N" players fill in below 5). Screens: role card (hidden until tapped; teammates), nominate, Ja/Nein, discard, enact (+ veto at 5
  fascist policies), veto answer, peek, investigate (result private), execute (tap twice), special election, end term, game over with roles,
  "Back to the lobby" (`get-state`: after a game the server is back in the lobby but only says so on the next update).
  **Your move in a window**: whenever the player has something to do (anything `actions()` offers with a `data-sh` button), it opens in
  `.shmodal` (appended to `body`, centred, over every tab; z-index 95, under the setup panels) with "👁 My role" and "Hide for now" (→ a
  glowing "🗳 Your move" button at the bottom; `PL.mh` = the state key it was hidden for, so the next decision opens again). Waiting text
  stays in the panel. An investigation's result is the party membership card (`invCard`) in that window; everything you investigated this
  game stays listed under your role (`PL.found`, cleared in the lobby).
  **Art**: Secret Hitler Online's pictures (boards, policy tiles and cards, election tracker, piles, role cards in an envelope, Ja!/Nein cards,
  victory banners) and its font Germania One (OFL), in `assets/sh/` (WebP, made from the upstream PNGs; served by `/assets/sh/*`), credited under the
  panel and on the overlay board (CC BY-NC-SA). `paintBoard(el, sh)` draws the two boards from the public `table.sh` (Fascist board by player count;
  tiles at the upstream positions; a new tile drops in, the tracker slides), for everyone in the Game tab (playing or not) and on the overlay.
  **Turn order**: the game server shuffles the seating at every start (`Lobby.startNewGame`) and the Presidency passes along `playerOrder`
  (= `seats[].order`). During a game (`inGame`) the room page and the overlay put the cameras in that order (`GAME_UI.order`; the overlay
  already sorts by seat) with a numbered badge (`tile().num` → `.ord`), and the Game tab shows "Turn order 1 A → 2 B … ↺" (President
  highlighted, executed struck through, computer players by name). BGA and Codenames keep their camera order.
- `gamecity.js` + `assets/game-gamecity.js`: **Game.City** (TV party games, phones as controllers), test `test/gamecity.mjs` (own server, a stand-in for the site). A module with `manual: true`
  (no watcher; `pub`/`mine`/`stream` say who gets what). `POST host gcNew` makes the table, `table.gc` = `{host, tab, shared, air, screens[], max}`; the code is only in `my.code` (people in the room; the
  overlay once `air` is on, because the lobby shows its code and QR to viewers). `/act`: `gcScreen {on}` (anybody), `gcCode {code|link}`, `gcAir {on}`, `gcTab {on}`, `gcHost`, `gcResult {name, winners[]}` (hosts).
  The host's page frames `game.city/lobby` (sign-in, then the lobby). Nothing opens for the others until they press Join: then `/connect?code=` (Game.City Connect: no account, 8 screens at most, so 7 people + the
  stream; the host's own lobby doesn't count) with the controller `/join?qrCode=` beside it (`.duo`; they type their name there; 8 players at most). On a phone: the controller, the big screen on request; "I'll play on my
  phone" = big screen only (`sessionStorage bgn.gc`: `play|both|tv`). Cross-origin: neither the frame's current address nor its scores can be read, so the host presses Copy Link there and Paste and share here, and adds
  results by hand (several games per lobby). A frame that moves in the page or is redrawn reloads: each is made once (`setFrame`). Pages inside are drawn 1280×720 and scaled. Their terms: personal, non-commercial use.
  **On stream**: OBS's "BGA table" source shows `/r/CODE/bga` = `tv.html` (every table that isn't BGA's gets this page: it listens as an overlay, shows Connect while `air` is on, and goes on to BGA when a table is
  sent). OBS runs a source once however many scenes it's in, so both overlays share one Connect place. Inside OBS (`window.obsstudio`) it connects with `&tv=1` → `table.gc.tv`, and the overlays leave a window over it
  (`.gcwin`; portrait always 16,840 1048×590). With `#obs=` the overlay sets the source to that address at 1920×1080, fitted with bounds. No such source after 6 s: each overlay frames Connect itself (one place each,
  and it stays loaded on the other scenes: `keep: true`). Not yet tried: a real game in the frame, and the source in a real OBS.
- `party.js` + `assets/game-party.js`: **party games shared from a host's screen**, test `test/party.mjs`. Three kinds with one code: `jackbox`, `bigpotato` and `party` (any other: a host types its name and join link, `psInfo {name, url}`;
  a site that may be framed shows beside the game). `GAMES` in the page module says where players join, whether that site may be framed (`frame`), where the host opens it, and what the host reads first. Another well-known one = a line in `GAMES`, in `party.js`'s
  list and in `PICK`. **Big Potato** (bigpotato.tv, Big Screen Games) refuses frames (`X-Frame-Options: DENY`): the host signs in on their own tab and shares that tab; Join opens `/join/` in a small window (a tab on phones). A pasted link is
  checked by `joinLink` (https, a real host name), private (`my.join`: it may hold the room code), and framed with `sandbox` (it can't navigate our page), with a link to open it in its own window in case that site refuses frames.
  In the picker they're under "Party games" with Game.City (`party: true` in `PICK`). The game runs on one host's computer; they press Share the game (`getDisplayMedia`, Chrome or Edge) and their page
  sends that window and its sound with a second `nmjVideo` (`QUALITY`: OBS 1080p 3500 kbps, players 720p 1000 kbps, sound 96 kbps, whatever the cameras use; Meshcast if the room uses it). Everybody else gets it through the page's own
  `vid`: a module's `want(S)` = extra stream ids to watch, `media()` = one started or stopped, `unmute()`. `table.ps` = `{host, shared, sound, air, vol}`; the stream id (`bgs…`, new for each share) is only in `my.sid`: people in the room, and
  the overlay once `air` is on (the lobby shows its code). `/act`: `psShare {on, sid, sound}`, `psAir {on}`, `psVol {vol}` (on the stream), `psResult {name, winners[]}` (hosts). Join opens jackbox.tv in a frame beside the screen
  (it allows frames, December 2026); players type the code from the screen (addresses with a made-up code didn't fill it in). The overlay draws the video in the hole, heard only in Game (`gameMuted`); no OBS source involved, two overlays = two copies.
  **Echo**: a whole screen's sound would carry everyone's voices back, so `restrictOwnAudio` is asked for, and without it a whole screen is sent silent. A reload stops the sharing. Tried over the real VDO.Ninja: camera and screen from
  one page, seen by a player and an overlay viewer. Not yet tried: a real Jackbox game, window sound on Windows/Mac.
- `index.html`: start page: your rooms (from `localStorage bgn.rooms`, checked against the server), Join a room (code), Host a room (→ code, links).
- `room.html`: the app for everyone at `/r/CODE`: welcome → camera/mic setup → join → waiting room → the room (camera grid, Game tab: open the table,
  claim your seat, tonight's games; "Your turn" banner; status chip). Tapping someone else's camera gives your own volume for them
  (0–200%, `bgn.vol.<room>` in localStorage, `🔉 N%` tag; up to 100% = the video's volume, louder or on iPhones (volume read-only) = a Web Audio
  gain node with the video muted; `applyVol`, `tileMenu`); hosts get their tile menu (`hostTile(id, el, top, wireTop)`) under it.
  Phones (≤820px): 4px gaps, thin frames, and the name tag is a 17px strip along the tile's bottom edge in the frame's colour (`--band`;
  `pack(W,H,n,G,B)` keeps the picture, not the tile, between 1:1 and 16:9), so names never cover faces; a game's tag goes on a second line of the strip. Codenames: cameras split red left / blue right, no team in a strip below,
  team-coloured borders (red `#e0463c`, blue `#3f7fe0`, beige `#d8c7a3` for no team), "Spymaster" tags, a score/clue line in the Game tab. Setup/video/voice code comes from StreamOverlay's play page.
- `assets/host.js`: host tools, inert unless this person is owner/host: scene buttons, join requests (badge, toast, camera previews), the game picker
  ("What are you playing?": `PICK` in host.js, one tile per game; `link` games then ask for their link, `start` games open right here, games played in the room
  come from `S.gm` by themselves; "Change" on the current game brings the tiles back; a game on another site needs a `PICK` line and an icon),
  Next game, Record result, Refresh, seat pickers, camera tile menu (seat, not playing, mute on stream, co-host, owner, remove), ⋯ extras
  (summary download, reload OBS source, close room), Stream tab (scene, countdown, automatic switching, OBS links/status, background (link or upload, sliders follow live), music, texts, video, rename).
- `overlay.html`: `/r/CODE/overlay[/portrait]`, the one OBS source per room. Scenes starting/hosts/game/break/ending; one set of camera tiles moved
  between them. Game = cameras across the top (≤5) and down the right side (6+, two columns when one would be too small), a transparent hole with
  opaque bands round it, turn ring + "PLAYING", and a turn bar (`?nobar`). Codenames (Game scene, once anyone has a team): red team's cameras
  down the left, blue down the right, no team in a row at the top (portrait: two halves above the board), team-coloured borders, and the overlay
  draws the board itself (`#cnb`, `drawBoard`: scores, clue or "thinking of a clue", 25 cards, operatives' marks as name tags in their team colour
  (up to 3, then +N), an amber ring on the last card flipped, the key at game end). Cards stay in the page between updates (`cardEls`), so a flip isn't
  cut off: a newly revealed card lifts and wobbles with the board dimmed, turns edge-on and lands in its colour (`flipCard`, ~1.6 s); while any card is
  flipping, the header (scores, turn, winner) and every other card's change wait (`hdNext`, `_next`), so nothing gives the card away. The assassin
  (`assassin()`) turns over as a beige card, then the board goes dark, a hooded figure (our own SVG) jumps out of it with "ASSASSIN!", and the winning
  team is announced (~6 s in all, shorter than the 20 s automatic Break); no OBS source, no turn bar. Clue history (`.cnlog`, `#lgred`/`#lgblue`,
  `drawLog`): under each team's cameras (landscape: the cameras shrink so the log gets at least 35% of the column; portrait: a 110px compact strip
  under each half, two newest clues), newest first, each guess a chip in the card's colour (✓ own, ✗ other team, ☠ assassin); waits for a flip (`logNext`). Music plays on the scenes ticked (never Game) with a "now playing" tag; host banners show for a few seconds.
  Flags: `?seated`, `?mute`, `?nobar`, `?nomusic`, `?transparent` (no preview pattern
  outside OBS). OBS automation: see below.
- `assets/vdo.js`: StreamOverlay's video layer (`nmjVideo`, `vdoQ`, `vdoMedia`, `playInto`, `onGesture`, `nmjVoice`, `faceHTML`) with labels `bgnplayer`/`bgnobs`
  and pictures at `/r/CODE/av/av-*.jpg|png|webp`.
- `assets/music.js`: StreamOverlay's music player (`MUSIC_PRESETS` stream-safe YouTube playlists, custom YouTube/audio links, `nmjMusic` with fades,
  skip-on-stall watchdog, blocked-sound detection). `musicKey(scene)` maps Break to the `brk` tickbox. The overlay plays it; hosts get "Listen here".
- `assets/cn-art.js` (`window.CN_ART`, loaded by room and overlay): the Codenames board's look, all our own (Codenames' official art isn't
  openly licensed, so none of it is used): `.cnk` dossier-style word cards (manila paper, frame, eye mark; long words shrink with `fit(word,n)`
  instead of breaking), and once revealed `face(c,i)`: an SVG figure on the team colour with a halftone, agents for red/blue (fedora, beret,
  headset, bowler… picked by the card's place), passers-by for bystanders, the hooded assassin on black; the word moves to a typed label.
  `icon(team)` for the score pills, `mini(cn, over)`: a small read-only board for the room page's Game tab (public cards only).
  `logHTML(cn, team)`: one team's clue history (overlay and room page); `logs(cn)`: both side by side, under the mini board in the Game tab.
  Fonts in `assets/cn/` (served by `/assets/cn/*`): Oswald (SIL OFL) for words and scores, Special Elite (Apache 2.0) for the clue and labels; licences beside them.
- `assets/logo-bga.webp`, `assets/logo-codenames.png`, `assets/logo-gamecity.png`, `assets/logo-jackbox.png`, `assets/logo-bigpotato.png`: Board Game Arena's, Codenames', Game.City's, Jackbox's and Big Potato's own icons (from their sites; their trademarks), used only in the picker
  to say where a game is played. `assets/<kind>.svg`: our own icons.
- `assets/codenames.svg`: box art for Codenames tables (made from `CN_ART`'s figures). `assets/og.png`: the link-preview picture (1200×630, our own design, made once with Playwright).
- `assets/app.css`: shared look (ground `#12141a`, amber `#f2b84b`).

## Rooms
- Code: 6 chars from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, shown `XXX-XXX`; typing ignores case and dashes; `/r/kq7-m2x` redirects to `/r/KQ7M2X`.
- **Named rooms**: the host can pick the link instead (`slug`, 3–20 letters/digits, e.g. `Benwell` → `/r/Benwell`), so the links and OBS URLs
  stay the same every week. `code` = the name in upper case (folder, `bgn.rooms` key); `named:true`, `slug` = as typed (links, `disp()`/`linkOf()`);
  `/r/benwell` redirects (302) to `/r/Benwell`. The name is taken while the room exists (409); `POST /rooms` with the owner's `key` returns the room
  (`again`). A named room closes once it has been empty for `NAMED_IDLE` (3 h; `lastSeen` is set when the last person's page closes), or when the
  owner closes it; people, games and settings go with it and the name is free again. Random-code rooms close after 24 h with nobody online.
- Opening `/r/NAME` (or joining it from the start page) when no such room is open says "NAME isn't open right now" and offers to create it
  (`#mk` in room.html: `POST /rooms {slug:NAME}`, the creator becomes owner). Only 3–20 letters/digits can be created this way.
- Overlays don't care whether the room is open: `/r/X/overlay[/portrait]` is served for any name, and `/r/X/state` for an unknown room is a 404
  with `placeholder` (default state for that name, no `vdo`), which the overlay draws (Starting scene with the name). It checks every 15 s
  (`noRoom()`) and connects when the room opens; when a room closes under it (`closed` event or SSE gone) it goes back to the placeholder.
- Storage: `DATA_DIR/rooms/<CODE>/room.json` (+ `.bak`) and `av/` pictures. Written with `saveSoon` (debounced, atomic, flushed on SIGTERM).
- State: `{code,named?,slug?,name,created,ownerId,lastSeen,vdo,people[],table,seats[],active[],games[],known{},scene,prevScene,start,end,auto{brk,game},obs,music,bg}`.
  `music` = `{src:''|preset id|'custom',url,credit,vol,starting,hosts,brk,ending,shuffle,show,paused,games}` (`games`: sounds from games on the stream).
  `bg` = `{mode:default|gradient|custom,url,zoom 1–2.5,x,y 0–100,dim 0–0.85,blur 0–20,game}`: the overlay's background behind Starting/Break/Ending
  (`default` = the amber/blue glow); `game` also shows it round the table in Game (bands go transparent, `#bgl` gets a clip-path with the hole cut out).
  Uploaded pictures are `av/bg-*.jpg|png|webp` in the room folder (one at a time: the old one is deleted when replaced, unused ones at startup).
  `people[]` = `{id,name,sid,key,avatar,camOff,micOff,joined,role:owner|host|player,away,muted}` (`muted` = muted on stream only).
  `table` = `{id,url,game,gameName,box,status:loading|recruiting|playing|finished|gone,openedBy[],turns,note,error,ended,cancelled}`;
  a Secret Hitler table has `kind:'secrethitler'`, `id:'sh:<LOBBY>'` (public as `sh`), `url:''`, `names {personId: name in the game}`
  (seats are matched to people by these), `match` (games started in the lobby) and `sh`;
  a Codenames table also has `kind:'codenames'`, `id:'cn:<room>'`, `match` (the current match id) and `cn` (see codenames.js). It stays watched after a
  game ends: "Play again" on codenames.game makes a new match, which un-ends the table and is recorded as another game (`tableId` `cn:<room>:<match>`).
  `seats[]` = `{bgaId,bgaName,order,personId,team?,role?}` (team/role: Codenames) (server-owned, rebuilt from the roster, claims kept by bgaId). `active[]` = BGA ids whose turn it is.
  `games[]` = `{tableId,game,gameName,box,ended,cancelled,winner?,standings:[{bgaId,name,rank,score,personId,team?}]}` (rank 1 = winner, ties allowed;
  Codenames: `winner` = 'red'|'blue', standings = the team members).
  `known{personId:[bgaNames]}` pre-selects seats at the next table (also a seat whose BGA name matches the person's name, letters/digits only).
- Lobby (join requests) is in memory; an entry whose page is closed for 90 s is dropped. Rooms close after 24 h with nobody online (named rooms: `NAMED_IDLE`), or by the owner.
- Limits: `MAX_ROOMS`, `MAX_ROOMS_PER_IP` per day, `ROOM_SIZE`, code lookups and joins 20/IP/min, lobby 20 waiting.

## Routes
Public: `/`, `/health`, `/time`, `/assets/*`, `POST /rooms {name,hostName,hostCode?,slug?,key?}` → `{code,slug,show,key,…}`, `GET /rooms/<code or name>` → `{code,slug,show,name,full}`,
`/r/CODE` (room.html, also for unknown codes/names: the page says it isn't open and offers to create it), `/r/CODE/overlay[/portrait]` (any name), `/r/CODE/state` (public state; 404 + `placeholder` if not open),
`/r/CODE/events[?k=KEY&back=1 | ?overlay=1]` (SSE: `state`, `lobby` (hosts only), `me` {denied|removed}, `my` / `live` (games played in the room), `fx` {kind:'obs'|'banner'}, `closed`), `/r/CODE/bga` (302 to the
table's spectator URL, else `tv.html`: waits, and shows Game.City), `/r/CODE/av/*`, `POST /r/CODE/join {name,key}` → `in` or `waiting`, `POST /r/CODE/me|media {key,…}`,
`POST /r/CODE/avatar` (raw JPEG/PNG/WebP ≤300 KB, key in `X-Key`), `POST /r/CODE/bgimg` (hosts: background picture, raw JPEG/PNG/WebP ≤8 MB, key in `X-Key`), `POST /r/CODE/obs {ok,msg,hole}` (the overlay reports OBS status).
Signed with a person's key: `POST /r/CODE/act {key, action}`: `opened`, `claim {bgaId}`, `unclaim`, `playing`, `leave` (not the owner), `shJoin` (Secret Hitler: returns `{base, lobby, name}`, the
person's unique name in the game, ≤12 chars, kept in `table.names`; only for people in the room), `play {move, match?, …}` (a move in a game played in the room; hosts' moves too: setup, start, skip, end, again).
Hosts: `POST /r/CODE/host {key, action}`: `admit|deny {id}`, `table {url}` (BGA table or Codenames room), `nextGame`, `refresh`, `finish {winners?|team?}` (Codenames: `team` red|blue), `delGame {i}`, `winner {i,bgaId}`,
`assign {bgaId, personId|null}`, `role {id, role}`, `owner {id}` (owner only), `remove {id}`, `away {id,away}`, `mute {id,muted}`, `scene {scene}` (`hosts` keeps `start.at` and stores `prevScene`),
`countdown {min|add|clear, auto?}`, `room {name}`, `stream {title,sub,endTitle,endSub,brk,game}`, `vdo {mode,res,kbps,liteKbps,mcBase}`,
`obs {cmd:reload|sync|login, on}` (login: OBS's BGA source shows BGA's sign-in page for up to 20 min), `bg {mode,url,zoom,x,y,dim,blur,game}` (url: http(s) or the room's own upload), `music {src,url,credit,vol,starting,brk,ending,shuffle,show,paused,games}`,
`shNew` (opens a new Secret Hitler lobby as the table), `playNew {kind}` (a game played in the room), `banner {title,sub,color:blue|amber|green|red,sec}` (fx `banner`: big on the overlay, a toast on room pages; the 🏳 button in the host bar), `summary` (returns tonight's JSON), `close` (owner only). Operator: `/admin` (rooms, and whether the server's BGA account is signed in), `POST /admin/close {code}` (Basic auth, `ADMIN_PASSWORD`).

## Hosts scene
`scene:'hosts'`: the hosts (`role` owner/host) talk to the stream, e.g. before the game or at the end. The overlay shows only the hosts' cameras, big,
under a red LIVE title with the room name (`#lHosts`; `#hoSub` = who's talking, or "The game starts in m:ss" while a countdown runs); players'
tiles slide off but stay connected, and only hosts are heard (`soundOn(p)`; muted-on-stream still applies). Music plays if `music.hosts` is
ticked, at a quarter of its volume (`tune()`). On the room pages, hosts hear only hosts and players only players: `heard(p)` in `applyVol`
mutes the others' videos (`_hush`, skipped by `unmute`), on each device (it's a convenience, not a secret: everyone still receives every
stream). Hosts get a red bar with "Back to <the scene before>" (`prevScene`), players a bar saying they can only hear each other; the chip,
a 🎙 LIVE tag on hosts' tiles and toasts on the way in and out. Automatic switching never leaves Hosts.

## Automatic scenes
Table finishes → recorded in `games[]`; if `auto.brk` and the scene is Game, Break after `BREAK_DELAY` (20 s). Table starts playing → if `auto.game`
and the scene is Break, Game. Countdown with `start.auto` → Game at zero. Ending is always manual (the host clicks it twice).

## Link previews
`/` and `/r/CODE` are served with Open Graph tags written in (`roomPage`, `preview` in server.js; the page files are read once and cached):
title "Room · N people in", description: who's online now (🟢), who else is in the room (not away), the table's game, tonight's games. A room
that isn't open says so. `og:image` = `/assets/og.png`, absolute from `X-Forwarded-Host/Proto` or `Host`. Every name goes through `esc()`.
Discord and others cache a link's preview for a while, so it shows who was in when the link was first posted there.

## OBS
Overlay URL `/r/CODE/overlay#obs=PASSWORD` (also `&source=Name`, `&port=4455`): connects to obs-websocket v5 at `ws://127.0.0.1:PORT` (auth with
crypto.subtle), finds the "BGA table" source in the current program scene, sets its `url` and `width/height` to the hole, moves it to the hole
(`SetSceneItemTransform`), and enables it only on Game with a table. Host "Reload BGA source" → `PressInputPropertiesButton refreshnocache`.
The fragment never reaches the server.
**Signing OBS in to BGA**: BGA only shows tables to signed-in visitors. Host Stream tab "Sign OBS in to BGA…" → `obs {cmd:'login', on}` sets
`s.obsLogin` (a time; on for 20 minutes at most, `obsLoginOn`): the overlay puts `https://boardgamearena.com/account` in the BGA source and shows
it (the table area, or 1280×800 at 40,40 when there's no hole), and `/r/CODE/bga` redirects there too. The host signs in with OBS's Interact
window (a spare BGA account); OBS keeps the cookie between restarts. Done turns it off and reloads the source. Fallback without obs-websocket: point the source at `/r/CODE/bga` and tick "Refresh browser when scene becomes active".

## Security rules
- Keys are private: `pub()` strips them; `/join` and `/me` return only the caller's own. Keys travel in POST bodies, the `X-Key` header, the SSE query
  (`/events?k=`, as in StreamOverlay; EventSource can't send headers) and the host link's fragment (`#k=`, removed from the address bar on load).
- Only `boardgamearena.com` (and subdomains) / `bga.li` / `codenames.game/r/…` links are accepted; the server rebuilds the table URL from the id (it never forwards what was pasted).
  Pasted text may carry words round the link (BGA's share button: "Play Celestia for free with me: https://bga.li/t/966194000"): `bga.linksIn` tries the
  whole text, then each link in it. `bga.li/t/<id>` redirects to `table?table=<id>`; if the redirect can't be fetched, the id is taken from the path.
- Games played in the room have secrets: `/r/CODE/state` and other players' pages never show them (`test/play-server.mjs`). The overlay does get what
  the game's "Viewers see" setting allows (`air`, the last option on the setup screen, marked `stream: true`), from its one plain address: no key, no
  special link. Anybody who opens the overlay sees it too; that's the host's choice (players are trusted). Old links ending in `#stream=…` still work.
- Escape every name (people's and BGA's): `esc()` in the pages, `textContent` elsewhere.
- Secret Hitler Online has no accounts: anyone with a lobby code can join it under any free name. So the code only goes to people in the
  room (`shJoin`), never into the public state, the overlay or tonight's list. The spectator feed (`/spectate`) needs only the code and gives
  public data; players' own sockets get their role and cards from the game server directly.
- `sid` and `vdo.room` are public by design (the overlay views cameras by them); each room has its own random VDO.Ninja room name.

## Known limits (found while building)
- BGA blocks iframes (`X-Frame-Options: SAMEORIGIN`), so the table opens in a tab/popup (`window.open(url,'bga')`).
- From this dev sandbox, BGA sent anonymous visitors of every live game page to its login page (`/account?warn&redirect=…`), so live turns couldn't be
  tried against real BGA here; `tableinfos` (status, players, results) worked. Production hit the same wall while the Discord bot, on the same
  server, didn't: the one difference in the requests was `Sec-Fetch-Mode: cors`, which Node's `fetch` always adds (no browser sends it when it
  opens a page). So `bga.js` uses plain `node:http(s)` with the bot's headers in its order (and `HTTPS_PROXY` by CONNECT), and loads the game page
  on the `tableview` host in the same cookie session, like the bot. `fake-bga.js` sends a game-page request carrying `Sec-Fetch-Mode` to its login
  page, so the tests catch it coming back. Not yet confirmed against real BGA from production (this sandbox's network gets the wall even with the
  bot's own Python client). Production still got the wall after that, and from this sandbox every variant did too (bot's exact request, either
  host, fresh or same session); the bot's own code gives up on such a table (it treats the redirect as "table unavailable").
  **Fallback**: the table page (`/table?table=ID`, where tableview leads) loads for anonymous visitors and carries the visitor's websocket
  details (`user_infos {id, fullname}`, `centrifuge_cred`, also `centrifuge_username_cred`, the `"transport":"websocket"` endpoints);
  `parseTablePage` reads them and the watcher follows `/table/t<ID>` with them (the other credential is tried if the connect is refused).
  It has no game state, so the note says "Whose turn it is shows from the next move on" until the first event. Not yet tried against real BGA
  (only the parser, on a saved real table page). When neither works, live turns are off with a note and the watcher tries again every 10 minutes;
  the server log says `bga <id>: game page sent to /account (login wall); …` once per table, with which way it went. `BGA_COOKIE` (cookie header of a separate BGA account that never plays)
  may also get past it; untested. December 2026: BGA turned off everything for signed-out visitors (the Discord bot stopped too), so the
  server now signs in with `BGA_USERNAME`/`BGA_PASSWORD` (see bga.js). Tested only against the fake; the sign-in request is the bot's.
- Secret Hitler: the game server (`secret-hitler/`, Java 17) is our copy of Secret Hitler Online's backend (CC BY-NC-SA 4.0: credit, non-commercial,
  changes listed in `secret-hitler/BOARDGAME-NIGHT.md`). Players' votes reach other players' sockets during a vote (upstream behaviour); the
  spectator feed hides them. Not built with Docker here (no daemon); the jar and its own tests were built and run with Gradle 8.
- Not yet verified for real: YouTube embeds driven by postMessage inside OBS (as in StreamOverlay), VDO.Ninja connections end to end, obs-websocket in OBS, CEF connecting to `ws://127.0.0.1` from an https page,
  BGA's real websocket events, phones on mobile networks, a real Codenames game (only tested against the fake; the real lobby was
  probed with a made-up room and answered "match not found" as expected).

## Gotchas
- Scripts and styles are asked for as `/assets/x.js?v=<hash>` (`ASSET_V`, `versioned()` in server.js, worked out at startup): Cloudflare in front of the live site
  replaces our `no-cache` with four hours, so without it people kept old game files after a deploy. Write plain `src=/assets/x.js` in the pages; the server adds the version.
- Camera/microphone turned off stays off after a reload (`bgn.media.<CODE>` in localStorage, 12 hours; `setMedia`, `applyMedia` in room.html); the setup screen says so and offers to turn it on.
- Room codes are 3–20 characters (named rooms), not always 6: a pattern for `/r/CODE/...` paths must allow that (pictures in named rooms
  were shown as initials because `faceHTML` only took 6).
- Round a table, `#cams` lies over `#tbl`: it lets taps through (`body.round #cams{pointer-events:none}`, cameras themselves don't). Before that, buttons drawn on the table couldn't be tapped.
- Don't declare page globals named like window properties (`top`, `name`, `status`, `open`, `close`).
- A CSS `display` overrides `hidden`: `[hidden]{display:none!important}` is in app.css.
- The Game tab re-renders when state changes; it keeps a half-typed link in `#hLink`. The Stream tab doesn't redraw while a text box or slider in it has focus.
- Headless tests: each page holds an SSE connection (6 per host per browser), so the overlay runs in its own context.
