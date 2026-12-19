# Boardgame Night: plan

A web app for streaming a Board Game Arena (BGA) game night. It's an open service with many rooms running at once. Anyone can host a room and get a code, players join it with their camera and mic, the host posts the BGA table link, and everyone gets it. Each player then claims their BGA seat, so the app knows who is who and whose turn it is. A stream overlay shows the game in the middle with everyone's camera around it.

Screen mockups are on the design canvas, "Boardgame Night: screen mockups".

## Status (first build)

Built: steps 1 to 6 of the build order, plus API and browser smoke tests against a fake BGA (`test/`). Where the build differs from this plan:
- Join requests reach hosts over SSE (a `lobby` event), so there is no `/feed` polling; admit and deny are host actions (`POST /r/<code>/host`).
- Music (Starting, Break and Ending, from StreamOverlay) and the host banner (🏳 in the host bar) and the background (glow, drifting gradient or a picture, optionally round the table in Game) are built.
- The overlay also sizes the OBS "BGA table" source to the gap between the cameras (`SetSceneItemTransform` and the source's width/height),
  since that gap changes with the number of people.
- **BGA login wall:** from the build sandbox, BGA sent anonymous visitors of every live game page (`/<n>/<game>?table=ID`) to its login page
  (`/account?warn&redirect=…`). Table info (status, players, results) still works anonymously, so seats, tonight's list and automatic scenes work;
  live turns need the game page. When BGA does this, the room shows "No live turns". Untested option: `BGA_COOKIE`, the cookie of a separate BGA
  account that never plays. To check on the real server first.
- **Codenames** (codenames.game, classic only): same journey as BGA (paste the room link, open it, claim your name). The server joins the room
  as a spectator (`🤖 Boardgame Night`) over the official app's Socket.IO protocol, as the Discord bot does, and follows teams, turns, clues and the board.
  Cameras are split by team (red left, blue right) with team-coloured borders (beige for no team), and the overlay draws the board itself
  instead of using an OBS source. "Play again" counts as another game. Tested against a fake server only.

## What it borrows

| From | What we reuse |
|---|---|
| StreamOverlay | One small Node server with no dependencies and no build step. Plain HTML pages. SSE for live state. Debounced JSON persistence in `DATA_DIR`. Lobby with join requests (Let in / Deny). Private player keys in `localStorage`. Camera and mic setup. Video via the VDO.Ninja SDK (`assets/vdo.js`, mesh/lighter/Meshcast routing). Avatars when there's no camera. Starting and ending scenes. Music. Presenter mode (`/present` + `assets/present.js`), which becomes the host tools inside the normal app. Docker plus Easypanel deploy. |
| BGA Discord bot | Reading a table **anonymously as a spectator**: the table page's bootstrap gives the spectator credentials and the websocket URL. Then the Centrifugo websocket: connect, subscribe to `/table/t<ID>`, and read `gameStateChange` (`active_player`, or the list for `multipleactiveplayer`) and the roster (player id, name, avatar, colour). Box art from `x.boardgamearena.net/data/gamemedia/<game>/box/en.png`. Detecting a finished game. |

Dropped from StreamOverlay: tokens, challenges, turn entries, submissions, the turn log and scoring (BGA does all of that), the separate `/control` panel, and the single `CONTROL_PASSWORD` (hosting is now a role in a room: see "Rooms").

## Key finding: BGA can't go in an iframe

`boardgamearena.com` sends `X-Frame-Options: SAMEORIGIN` (checked on `/` and `/table?table=…`). So the player app can't embed the table. Also, a page can't reliably detect that an iframe was blocked: the `load` event fires either way. So:

- **Player app:** a big "Open table on Board Game Arena" button opens the table in a new tab (`window.open(url, 'bga')`, so pressing it again reuses the same tab). On a desktop, an optional "side by side" button opens a popup sized to the left two-thirds of the screen.
- **Stream:** the overlay leaves a transparent hole in the middle. In OBS, a Browser source of the table's **spectator view** sits underneath it (decided). It's a top-level page, so the frame rule doesn't apply, and it shows no hidden hands. The overlay points that source at each new table by itself (see "OBS: following the table automatically").

## Flow

1. **Start page** (`/`): two options, **Join a room** (a box for the code) and **Host a room**. If this browser has been in rooms before, a "Rejoin Friday Night · KQ7-M2X" card sits on top.
2. **Hosting:** the host names the room, enters their own name, and sets up camera and mic. The server creates the room and returns a 6-character code (`KQ7-M2X`) and a join link (`/r/KQ7-M2X`). The creator goes straight in as the room's **owner**, with no join request. **One room per night**: it stays up for the whole evening and holds several games.
3. **Joining:** players type the code, or open the link, which fills it in. Then they enter their name, set up camera and mic, and send a join request. They wait in the waiting room until a host lets them in. (This reuses StreamOverlay's lobby, keys and camera code.)
4. **Host posts the BGA link** into the "Game table" box in their host panel. The server checks it is a BGA table URL and pulls out the table id. It then starts a spectator watcher (`bga.js`) and broadcasts `state.table = {url, id, game, status}`.
5. **Players see the link.** Step 1 card: "Open table on BGA". The server records that they opened it, so the host sees "4 opened it".
6. **Seats are claimed.** The watcher's roster lists the BGA players at the table. Each player taps "That's me" on their seat. A seat can belong to only one person. The host can assign or fix any seat. As a convenience, a seat whose BGA name matches the player's name (letters and digits only, lower case) is pre-selected but still needs a tap.
7. **During the game** the watcher pushes the active BGA player id(s). The server maps them to room people through the claimed seats. Then:
   - the overlay and players' pages put a ring on that camera, plus "PLAYING" and "Alice is playing";
   - the player whose turn it is gets a "Your turn" banner with "Go to BGA" (visual only: no sound, no vibration, no Discord ping);
   - more than one active player (simultaneous turns) highlights all of them.
8. **Game ends:** the watcher sees the table finish and the winner is taken from BGA's final standings (no scoring of our own). The game is added to tonight's list (`games[]`: game, table id, winner, ended at).
9. **Next game:** the host presses "Next game" and pastes a new link. The seats are cleared and the people stay. Everyone's phone shows the "Open table" card again for the new table. Claimed BGA names are remembered for the night, so a player's seat is pre-selected when the same BGA name sits at the next table.

## Rooms

- **Codes:** 6 characters shown as `XXX-XXX`, from an alphabet without look-alikes (no 0/O, 1/I/L). That gives about 900 million codes. Typing ignores case and the dash. The link is `/r/KQ7-M2X`.
- **Roles live in the room, not in a URL or a password.** Each person has a private key per room, kept in `localStorage` (`bgn.rooms = {code: key}`). The server knows each key's role:
  - **Owner:** whoever created the room. Can't be demoted or removed by anyone else, and can hand ownership to someone else.
  - **Host:** has every host tool, including making and unmaking other hosts.
  - **Player:** the default.
  - A host can't remove the last host. The owner is always a host.
- **Promote and demote:** from a camera tile's menu, "Make co-host" / "Remove co-host". The person's page switches its host tools on or off straight away, over SSE.
- **Another device:** "Copy my host link" (`/r/KQ7-M2X#k=KEY`) signs another device in as the same person, for example the streaming PC. It's in the fragment, so it never reaches server logs; the page stores it and removes it from the address bar. Players get the same option in settings, to move to another device.
- **Overlay per room:** `/r/KQ7-M2X/overlay[/portrait]` and `/r/KQ7-M2X/bga` (the OBS redirect). They're read-only and show what goes on stream anyway, so they need no key.
- **Life of a room:**
  - A room stays open while anyone is in it.
  - It closes after 24 hours with nobody online, or when the owner chooses "Close room" in ⋯.
  - Before closing, the owner can download tonight's summary (JSON) from ⋯.
  - Closed rooms are deleted, pictures included.
- **Limits, so an open service can't be flooded** (env settings):
  - Hosting is limited per IP (`MAX_ROOMS_PER_IP`, default 3 a day) and in total (`MAX_ROOMS`, default 50 open rooms).
  - Each room holds at most 12 people (`ROOM_SIZE`). Video is browser-to-browser, so more would struggle anyway.
  - Looking up a code is limited to 20 tries per IP per minute, and an unknown code gives the same answer as a full one.
  - Optional `HOST_CODE`: if set, hosting a room asks for it, which keeps the service private to your friends.
- **One server, many rooms:**
  - Each room has its own state file (`DATA_DIR/rooms/<code>/room.json`) and pictures folder.
  - SSE is per room (`/r/<code>/events`).
  - Each room gets its own random VDO.Ninja room name, not derived from the code.
  - BGA watchers are shared by table id: two rooms watching the same table use one connection.
- **Server operator:** an optional `ADMIN_PASSWORD` turns on `/admin`, a list of open rooms (code, name, people, age) with "Close". It shows no keys and no camera views.

## Host controls (in the normal app, no control panel)

Hosts use the same page as everyone else (`/r/<code>`). There is no `/host` route: the page turns the host tools on when the person's role is owner or host, and off when it isn't. Their own camera tile, mic and camera toggles and BGA seat work exactly as a player's. `assets/host.js` adds the host tools on top, and does nothing for players.

- **Top bar:** "On stream: Starting | Game | Break | Ending" (the starting option shows the countdown); a join-requests button with a badge and a toast when someone new asks; the room code with "Copy join link"; and a ⋯ menu (countdown +5/+10/±1 min/clear, auto go-live, music pause/volume, video routing and quality, host link, download tonight's summary, close room).
- **Tile menu** (click any camera): give a BGA seat, "Not playing this game", mute on stream, make or remove co-host, remove from room.
- **Right panel on desktop / bottom sheet on a phone**, with three tabs:
  - *Table:* paste the link, Send to players, Next game; the table card (game, status, "4 of 4 opened it"); the seat list with a name picker per seat; tonight's games.
  - *Join requests:* camera preview, Let in / Deny.
  - *Stream:* the overlay links, the OBS spectator URL, the starting and ending text, the background, and music.
- All of these go through `POST /r/<code>/host {key, action, …}`. The server checks the key's role on every call. Each one is a small server-side change, so two hosts can't overwrite each other, and there is no whole-state save. Every host sees the same live state over SSE.
- What StreamOverlay kept only on `/control` (settings, history) moves into the ⋯ menu and the Stream tab.

## Server design (`server.js` + `bga.js`, Node 22 built-ins only)

- `bga.js`: a port of the bot's spectator client.
  - `fetch` the table page, parse the bootstrap (spectator user id, username, credentials, websocket endpoint, initial `gamestate`, player blocks).
  - Use Node 22's global `WebSocket` (no package needed) to connect and subscribe to the table channel.
  - Emit `roster`, `active`, `status` and `finished` events.
  - Reconnect with back-off. Fall back to polling the table page every 30 s if the websocket fails.
  - It only ever reads what an anonymous spectator can see. It needs no BGA login.
- **State:**
  - Kept per room, in `rooms/<code>/room.json`; the server keeps an in-memory map `code → room`.
  - `room {code, name, created, ownerId, lastSeen, vdoRoom}`
  - `people[]`: StreamOverlay's player record without the game fields: `{id, name, sid, key, avatar, camOff, micOff, joined, role: owner|host|player, away}`
  - `table {url, id, game, gameName, box, status: recruiting|playing|finished, openedBy[]}`
  - `games[]`: tonight's finished games (game, table id, standings, ended at), plus `known {personId: [bgaNames]}` for pre-selecting seats
  - `seats[]`: `{bgaId, bgaName, color, avatar, personId|null}`, owned by the server
  - `active[]`: BGA ids
  - `scene`, `start`, `end`, `bg`, `music`, `vdo`: as in StreamOverlay
- **Routes:**
  - Public pages: `/` (start: host or join), `/r/<code>` (the app for everyone), `/r/<code>/overlay[/portrait]`, `/r/<code>/scene/*`, `/r/<code>/bga`, `/assets/*`.
  - Public API: `POST /rooms {name, hostName, hostCode?}` (creates a room and returns `{code, key}`), `GET /rooms/<code>` (exists? name only; rate-limited), `POST /r/<code>/join`, `/r/<code>/me`, `/r/<code>/media`, `/r/<code>/avatar`, `/r/<code>/events`, and `POST /r/<code>/act {key, action}` with `opened`, `claim {bgaId}` and `unclaim`.
  - Host API (needs a host key): `/r/<code>/feed` (join requests, who's online), `POST /r/<code>/admit|deny`, and `POST /r/<code>/host {key, action}` with `table {url}`, `nextGame`, `assign {bgaId, personId|null}`, `role {id, role}`, `owner {id}` (owner only), `scene`, `countdown`, `music`, `remove`, `away`, `room {name}`, `stream {…}`, `close` (owner only).
  - Operator: `/admin` (only with `ADMIN_PASSWORD`).
- **Security:** keys stay private, as now (`pub()` strips them). They are never in a path or query string; the host link carries the key only in the fragment. Only `http(s)://(*.)boardgamearena.com` table links are accepted, and the server rebuilds the canonical URL from the id: it never forwards what was pasted. Escape every name, including BGA names.

## OBS: following the table automatically

One OBS scene setup that works all night, with nothing to retype between games.

**Sources (in one OBS scene, bottom to top):**
1. `BGA table`: a Browser source, logged out of BGA. It must stay logged out: if the host logs in there, it shows their own hand instead of the spectator view.
2. `Overlay`: a Browser source of `/r/<code>/overlay`, with the transparent hole over the table.

**Automatic: the overlay drives OBS through obs-websocket.** OBS 28+ has obs-websocket built in (Tools → WebSocket Server Settings). The overlay already runs inside OBS, on the same machine, so it can connect to `ws://127.0.0.1:4455`. Setup:
- The password goes in the overlay URL's fragment: `/r/<code>/overlay#obs=PASSWORD`. A fragment is never sent to our server or written to its logs.
- The overlay authenticates with `crypto.subtle` (obs-websocket v5's challenge and salt). No library is needed.

Then:
- When `state.table` changes, the overlay sends `SetInputSettings {inputName: 'BGA table', inputSettings: {url}}` with the new spectator URL. OBS reloads the source on the new table.
- A "Reload table" item in the host's ⋯ menu sends `PressInputPropertiesButton {propertyName: 'refreshnocache'}`. That's for when BGA shows a cookie banner or loses its connection.
- When there's no table, or on any scene but Game, the overlay hides the source (`SetSceneItemEnabled`). Nothing from BGA shows by accident.
- The host's Stream tab shows whether the overlay is connected to OBS (the overlay reports it to the server), so the host can see that it's working.
- Only the overlay copy that has the password connects. Opening the overlay in an ordinary browser does nothing.

**Fallback with no obs-websocket: a redirect URL.** Point `BGA table` at `/r/<code>/bga` on our server. It sends a 302 redirect to the current table's spectator URL, or to a plain "No game yet" page. In the source's settings, tick "Refresh browser when scene becomes active". Then going to the between-games scene and back to the game reloads the source on the new table. The source can also be reloaded by hand (right-click → Refresh).

**To check with a real table:**
- Whether `table?table=ID` takes an anonymous viewer into the game once it starts, or whether we need the game URL itself (`/<n>/<game>?table=ID`). The watcher knows the game name, so the server can send either.
- That the table allows spectators.
- That CEF lets an https page connect to `ws://127.0.0.1` (Chromium normally allows loopback).

## Scenes

There are four overlay scenes, all in the one OBS scene. The overlay switches between them itself, with the crossfade layer StreamOverlay already has. The host picks one with "On stream: Starting | Game | Break | Ending".

| Scene | Shows | BGA source |
|---|---|---|
| Starting | Title, countdown, background (no player list) | hidden |
| Game | Cameras across the top and down the side, the table in the hole, the turn ring | shown |
| **Break** (between games) | Big camera grid so chat between games looks good, "Up next: <game>" once the next link is posted, and "Tonight so far" with winners | hidden |
| Ending | Tonight's games and winners | hidden |

**Automatic switching** (each one can be turned off in the Stream tab):
- When the table finishes, switch to Break about 20 seconds later, so viewers see BGA's final scores first.
- When the host posts the next table, the Break scene shows "Up next".
- When that table starts (the watcher sees `playing`), switch to Game. This is the moment the table URL changes and the source reloads.
- Ending is always manual.

"Ending" means the stream is over. "Break" is for the gaps during the night.

## Overlay layouts (`overlay.html`)

- **Landscape 1920×1080:**
  - Up to 5 people: one row of 16:9 tiles across the top (about 236 px tall), with the game hole below.
  - 6 or more: the top row takes 5 tiles and the rest stack down the right side, under the last tile. A 2-column side strip appears past 9.
  - Optional: a small "Alice is playing · Carcassonne" bar in the bottom-left corner of the hole (`?nobar` hides it).
- **Portrait 1080×1920:** a 2-row camera grid at the top, the game hole in the middle, and the turn bar above the bottom safe zone. Uses StreamOverlay's portrait safe zone.
- People without a claimed seat are shown last, without a seat colour. `?seated` hides them.
- The overlay's flags carry over: `?transparent`, `?mute`, `?nomusic`, `?minratio`.

## Build order

1. Scaffold: copy StreamOverlay's server skeleton (SSE, persistence, lobby, keys, VDO layer, avatars, music, scenes). Strip out the No More Jockeys game logic and the control password. Make state per room (the room map, codes, roles, limits, expiry), and add the start page. Add CLAUDE.md, Dockerfile and compose.
2. `bga.js` spectator watcher, tested against a live public table, plus a recorded fixture for offline tests.
3. Player app: waiting room, open table, claim seat, in-game view with the turn banner.
4. Host tools in the same app (`host.js`): top bar, tile menu, and the Table / Join requests / Stream panel (a bottom sheet on phones).
5. Overlay: the landscape and portrait layouts above, the turn ring, the Break scene, and the obs-websocket link with the `/r/<code>/bga` fallback.
6. Ending scene: tonight's games with their winners; "Next game".
7. Playwright smoke tests with the SDK stub (as in StreamOverlay), and the Easypanel deploy.

## Decided

- One room per night, with several games played in it.
- No sound or vibration on "Your turn", and no Discord ping.
- OBS shows BGA's spectator view.
- No separate control panel: the host's tools live in the normal app.
- Many rooms on one service. The start page offers Host or Join. Rooms have `XXX-XXX` codes, and hosting is a role inside a room (owner, host, player), so there's no `/host` route and no shared password.
- The starting screen doesn't list the people playing: it shows the title, the countdown and the background only.
- The ending screen shows tonight's games, in order, each with its box art, who played and the winner (from BGA's final standings). A tie shows every joint winner. With more than 4 games the rows get smaller, then go into two columns.
