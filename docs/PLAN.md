# Boardgame Night: plan

A web app for streaming a Board Game Arena (BGA) game night. The host makes a room, players join it with their camera and mic, the host posts the BGA table link, and everyone gets it. Each player then claims their BGA seat, so the app knows who is who and whose turn it is. A stream overlay shows the game in the middle with everyone's camera around it.

Screen mockups are on the design canvas, "Boardgame Night: screen mockups".

## What it borrows

| From | What we reuse |
|---|---|
| StreamOverlay | One small Node server with no dependencies and no build step. Plain HTML pages. SSE for live state. Debounced JSON persistence in `DATA_DIR`. Lobby with join requests (Let in / Deny). Private player keys in `localStorage`. Camera and mic setup. Video via the VDO.Ninja SDK (`assets/vdo.js`, mesh/lighter/Meshcast routing). Avatars when there's no camera. Starting and ending scenes. Music. Presenter mode (`/present` + `assets/present.js`), which becomes the **only** host UI. Docker plus Easypanel deploy. |
| BGA Discord bot | Reading a table **anonymously as a spectator**: the table page's bootstrap gives the spectator credentials and the websocket URL. Then the Centrifugo websocket: connect, subscribe to `/table/t<ID>`, and read `gameStateChange` (`active_player`, or the list for `multipleactiveplayer`) and the roster (player id, name, avatar, colour). Box art from `x.boardgamearena.net/data/gamemedia/<game>/box/en.png`. Detecting a finished game. |

Dropped from StreamOverlay: tokens, challenges, turn entries, submissions, the turn log and scoring (BGA does all of that), and the separate `/control` panel (see "Host controls").

## Key finding: BGA can't go in an iframe

`boardgamearena.com` sends `X-Frame-Options: SAMEORIGIN` (checked on `/` and `/table?table=…`). So the player app can't embed the table. Also, a page can't reliably detect that an iframe was blocked: the `load` event fires either way. So:

- **Player app:** a big "Open table on Board Game Arena" button opens the table in a new tab (`window.open(url, 'bga')`, so pressing it again reuses the same tab). On a desktop, an optional "side by side" button opens a popup sized to the left two-thirds of the screen.
- **Stream:** the overlay leaves a transparent hole in the middle. In OBS, a Browser source of the table's **spectator view** sits underneath it (decided). It's a top-level page, so the frame rule doesn't apply, and it shows no hidden hands. The overlay points that source at each new table by itself (see "OBS: following the table automatically").

## Flow

1. **Host opens the room** at `/host` (behind the password). That's the same player app as everyone else, with the host tools switched on. The host sets the room name, gets the player link `/r/<code>` and joins with their own camera. **One room per night**: it stays up for the whole evening and holds several games. Only one room at a time.
2. **Players join** (`/` or `/r/<code>`): name, then camera and mic setup, then a join request. They wait in the waiting room until the host lets them in. (Reuses StreamOverlay's lobby, keys and camera code.)
3. **Host posts the BGA link** into the "Game table" box in their host panel. The server checks it is a BGA table URL and pulls out the table id. It then starts a spectator watcher (`bga.js`) and broadcasts `state.table = {url, id, game, status}`.
4. **Players see the link.** Step 1 card: "Open table on BGA". The server records that they opened it, so the host sees "4 opened it".
5. **Seats are claimed.** The watcher's roster lists the BGA players at the table. Each player taps "That's me" on their seat. A seat can belong to only one person. The host can assign or fix any seat. As a convenience, a seat whose BGA name matches the player's name (letters and digits only, lower case) is pre-selected but still needs a tap.
6. **During the game** the watcher pushes the active BGA player id(s). The server maps them to room people through the claimed seats. Then:
   - the overlay and players' pages put a ring on that camera, plus "PLAYING" and "Alice is playing";
   - the player whose turn it is gets a "Your turn" banner with "Go to BGA" (visual only: no sound, no vibration, no Discord ping);
   - more than one active player (simultaneous turns) highlights all of them.
7. **Game ends:** the watcher sees the table finish and the winner is taken from BGA's final standings (no scoring of our own). The game is added to tonight's list (`games[]`: game, table id, winner, ended at).
8. **Next game:** the host presses "Next game" and pastes a new link. The seats are cleared and the people stay. Everyone's phone moves back to step 1 for the new table. Claimed BGA names are remembered for the night, so a player's seat is pre-selected when the same BGA name sits at the next table.

## Host controls (in the normal app, no control panel)

The host uses the player app like everyone else (`/host`, password-protected, key in `localStorage`), the way StreamOverlay's `/present` works. Their own camera tile, mic and camera toggles and BGA seat work exactly as a player's. `assets/host.js` adds the host tools on top, and is inert for everyone else.

- **Top bar:** "On stream: Starting | Game | Break | Ending" (the starting option shows the countdown); a join-requests button with a badge and a toast when someone new asks; "Copy player link"; and a ⋯ menu (countdown +5/+10/±1 min/clear, auto go-live, music pause/volume, video routing and quality).
- **Tile menu** (click any camera): give a BGA seat, "Not playing this game", mute on stream, remove from room.
- **Right panel on desktop / bottom sheet on a phone**, with three tabs:
  - *Table:* paste the link, Send to players, Next game; the table card (game, status, "4 of 4 opened it"); the seat list with a name picker per seat; tonight's games.
  - *Join requests:* camera preview, Let in / Deny.
  - *Stream:* the overlay links, the OBS spectator URL, the starting and ending text, the background, and music.
- All of these go through `POST /host/act` (small server-side changes, so a second host device can't overwrite the first). There is no whole-state save from a panel. A co-host can open `/host` on a second device: every host device sees the same live state over SSE.
- What StreamOverlay kept only on `/control` (settings, history, backup/restore) moves into the ⋯ menu and the Stream tab. Backup and restore are simple JSON download/upload buttons.

## Server design (`server.js` + `bga.js`, Node 22 built-ins only)

- `bga.js`: a port of the bot's spectator client.
  - `fetch` the table page, parse the bootstrap (spectator user id, username, credentials, websocket endpoint, initial `gamestate`, player blocks).
  - Use Node 22's global `WebSocket` (no package needed) to connect and subscribe to the table channel.
  - Emit `roster`, `active`, `status` and `finished` events.
  - Reconnect with back-off. Fall back to polling the table page every 30 s if the websocket fails.
  - It only ever reads what an anonymous spectator can see. It needs no BGA login.
- **State:**
  - `room {name, code}`
  - `people[]`: StreamOverlay's player record without the game fields: `{id, name, sid, key, avatar, camOff, micOff, joined, host, away}`
  - `table {url, id, game, gameName, box, status: recruiting|playing|finished, openedBy[]}`
  - `games[]`: tonight's finished games (game, table id, standings, ended at), plus `known {personId: [bgaNames]}` for pre-selecting seats
  - `seats[]`: `{bgaId, bgaName, color, avatar, personId|null}`, owned by the server
  - `active[]`: BGA ids
  - `scene`, `start`, `end`, `bg`, `music`, `vdo`: as in StreamOverlay
- **Routes:**
  - Public (StreamOverlay's): `/`, `/r/:code`, `/play/join`, `/play/me`, `/play/media`, `/play/avatar`, `/events`, `/overlay[/portrait]`, `/scene/*`.
  - Public, new: `POST /play/act {key, action}` with `opened`, `claim {bgaId}` and `unclaim`.
  - Protected: `/host`, `/host/join`, `/host/feed` (join requests, who's online), `/lobby/admit|deny`, `/backup`, `/restore`, and `POST /host/act` with `table {url}`, `nextGame`, `assign {bgaId, personId|null}`, `scene`, `countdown`, `music`, `remove`, `away`, `room {name}`, `stream {…}`. There is no `/control` and no whole-state `POST /state`.
- **Security:** player keys stay private, as now. Only `http(s)://(*.)boardgamearena.com` table links are accepted, and the server rebuilds the canonical URL from the id: it never forwards what was pasted. Escape every name, including BGA names.

## OBS: following the table automatically

One OBS scene setup that works all night, with nothing to retype between games.

**Sources (in one OBS scene, bottom to top):**
1. `BGA table`: a Browser source, logged out of BGA. It must stay logged out: if the host logs in there, it shows their own hand instead of the spectator view.
2. `Overlay`: a Browser source of `/overlay`, with the transparent hole over the table.

**Automatic: the overlay drives OBS through obs-websocket.** OBS 28+ has obs-websocket built in (Tools → WebSocket Server Settings). The overlay already runs inside OBS, on the same machine, so it can connect to `ws://127.0.0.1:4455`. Setup:
- The password goes in the overlay URL's fragment: `/overlay#obs=PASSWORD`. A fragment is never sent to our server or written to its logs.
- The overlay authenticates with `crypto.subtle` (obs-websocket v5's challenge and salt). No library is needed.

Then:
- When `state.table` changes, the overlay sends `SetInputSettings {inputName: 'BGA table', inputSettings: {url}}` with the new spectator URL. OBS reloads the source on the new table.
- A "Reload table" item in the host's ⋯ menu sends `PressInputPropertiesButton {propertyName: 'refreshnocache'}`. That's for when BGA shows a cookie banner or loses its connection.
- When there's no table, or on any scene but Game, the overlay hides the source (`SetSceneItemEnabled`). Nothing from BGA shows by accident.
- The host's Stream tab shows whether the overlay is connected to OBS (the overlay reports it to the server), so the host can see that it's working.
- Only the overlay copy that has the password connects. Opening `/overlay` in an ordinary browser does nothing.

**Fallback with no obs-websocket: a redirect URL.** Point `BGA table` at `/bga/table` on our server. It sends a 302 redirect to the current table's spectator URL, or to a plain "No game yet" page. In the source's settings, tick "Refresh browser when scene becomes active". Then going to the between-games scene and back to the game reloads the source on the new table. The source can also be reloaded by hand (right-click → Refresh).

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

1. Scaffold: copy StreamOverlay's server skeleton (SSE, persistence, auth, lobby, play keys, VDO layer, avatars, music, scenes). Strip out the No More Jockeys game logic. Add CLAUDE.md, Dockerfile and compose.
2. `bga.js` spectator watcher, tested against a live public table, plus a recorded fixture for offline tests.
3. Player app: waiting room, open table, claim seat, in-game view with the turn banner.
4. Host tools in the same app (`host.js`): top bar, tile menu, and the Table / Join requests / Stream panel (a bottom sheet on phones).
5. Overlay: the landscape and portrait layouts above, the turn ring, the Break scene, and the obs-websocket link with the `/bga/table` fallback.
6. Ending scene: tonight's games with their winners; "Next game".
7. Playwright smoke tests with the SDK stub (as in StreamOverlay), and the Easypanel deploy.

## Decided

- One room per night, with several games played in it.
- No sound or vibration on "Your turn", and no Discord ping.
- OBS shows BGA's spectator view.
- No separate control panel: the host's tools live in the normal app.
- The starting screen doesn't list the people playing: it shows the title, the countdown and the background only.
- The ending screen shows tonight's games, in order, each with its box art, who played and the winner (from BGA's final standings). A tie shows every joint winner. With more than 4 games the rows get smaller, then go into two columns.
