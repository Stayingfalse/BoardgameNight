# Boardgame Night: plan

A web app for streaming a Board Game Arena (BGA) game night. The host makes a room, players join it with their camera and mic, the host posts the BGA table link, and everyone gets it. Each player then claims their BGA seat, so the app knows who is who and whose turn it is. A stream overlay shows the game in the middle with everyone's camera around it.

Screen mockups are on the design canvas, "Boardgame Night: screen mockups".

## What it borrows

| From | What we reuse |
|---|---|
| StreamOverlay | One small Node server with no dependencies and no build step. Plain HTML pages. SSE for live state. Debounced JSON persistence in `DATA_DIR`. Lobby with join requests (Let in / Deny). Private player keys in `localStorage`. Camera and mic setup. Video via the VDO.Ninja SDK (`assets/vdo.js`, mesh/lighter/Meshcast routing). Avatars when there's no camera. Starting and ending scenes. Music. Presenter mode. Docker plus Easypanel deploy. |
| BGA Discord bot | Reading a table **anonymously as a spectator**: the table page's bootstrap gives the spectator credentials and the websocket URL. Then the Centrifugo websocket: connect, subscribe to `/table/t<ID>`, and read `gameStateChange` (`active_player`, or the list for `multipleactiveplayer`) and the roster (player id, name, avatar, colour). Box art from `x.boardgamearena.net/data/gamemedia/<game>/box/en.png`. Detecting a finished game. |

Dropped from StreamOverlay: tokens, challenges, turn entries, submissions, the turn log and scoring. BGA does all of that.

## Key finding: BGA can't go in an iframe

`boardgamearena.com` sends `X-Frame-Options: SAMEORIGIN` (checked on `/` and `/table?table=…`). So the player app can't embed the table. Also, a page can't reliably detect that an iframe was blocked: the `load` event fires either way. So:

- **Player app:** a big "Open table on Board Game Arena" button opens the table in a new tab (`window.open(url, 'bga')`, so pressing it again reuses the same tab). On a desktop, an optional "side by side" button opens a popup sized to the left two-thirds of the screen.
- **Stream:** the overlay leaves a transparent hole in the middle. In OBS, the host puts one of these underneath it: a Browser source pointed at the table's spectator view (a top-level page, so the frame rule doesn't apply), or a window capture of their own BGA tab. The spectator view has no hidden hands, which is safer for the stream.

## Flow

1. **Host creates a room** (`/control`, behind the password): room name, join code, player link `/r/<code>`. One room at a time, like StreamOverlay, but the code is there so we could host several later.
2. **Players join** (`/` or `/r/<code>`): name, then camera and mic setup, then a join request. They wait in the waiting room until the host lets them in. (Reuses StreamOverlay's lobby, keys and camera code.)
3. **Host posts the BGA link** into the "Game table" box. The server checks it is a BGA table URL and pulls out the table id. It then starts a spectator watcher (`bga.js`) and broadcasts `state.table = {url, id, game, status}`.
4. **Players see the link.** Step 1 card: "Open table on BGA". The server records that they opened it, so the host sees "4 opened it".
5. **Seats are claimed.** The watcher's roster lists the BGA players at the table. Each player taps "That's me" on their seat. A seat can belong to only one person. The host can assign or fix any seat. As a convenience, a seat whose BGA name matches the player's name (letters and digits only, lower case) is pre-selected but still needs a tap.
6. **During the game** the watcher pushes the active BGA player id(s). The server maps them to room people through the claimed seats. Then:
   - the overlay and players' pages put a ring on that camera, plus "PLAYING" and "Alice is playing";
   - the player whose turn it is gets a "Your turn" banner with "Go to BGA" (optional sound or vibration);
   - more than one active player (simultaneous turns) shows all of them, with no "Your turn" sound.
7. **Game ends:** the watcher sees the table finish. The overlay can switch to the ending scene with BGA's final standings (no scoring of our own). "New table" clears the link and seats for the next game, and keeps the room and its people.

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
  - `seats[]`: `{bgaId, bgaName, color, avatar, personId|null}`, owned by the server
  - `active[]`: BGA ids
  - `scene`, `start`, `end`, `bg`, `music`, `vdo`: as in StreamOverlay
- **Routes:**
  - Public (StreamOverlay's): `/`, `/r/:code`, `/play/join`, `/play/me`, `/play/media`, `/play/avatar`, `/events`, `/overlay[/portrait]`, `/scene/*`.
  - Public, new: `POST /play/act {key, action}` with `opened`, `claim {bgaId}` and `unclaim`.
  - Protected: `/control`, `/present`, `/lobby/admit|deny`, `POST /host/act`: `table {url}`, `newTable`, `assign {bgaId, personId|null}`, `scene`, `countdown`, `music`, `remove`, `away`.
- **Security:** player keys stay private, as now. Only `http(s)://(*.)boardgamearena.com` table links are accepted, and the server rebuilds the canonical URL from the id: it never forwards what was pasted. Escape every name, including BGA names.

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
3. Control panel: Lobby, Game table box, seat mapping, and scene switcher.
4. Player app: waiting room, open table, claim seat, in-game view with the turn banner.
5. Overlay: the landscape and portrait layouts above, and the turn ring.
6. Ending scene with BGA final standings; "New table".
7. Playwright smoke tests with the SDK stub (as in StreamOverlay), and the Easypanel deploy.

## Open questions

- Should a room survive several tables in one night (a running "games played" list), or is it reset each time?
- Should "Your turn" make a sound on the phone? And should the bot's Discord ping be wired in, so a Discord turn ping is sent when someone isn't looking?
- Is a spectator Browser source in OBS OK, or do you want the host's own view (window capture)? The spectator view is safer for hidden-information games.
- Should the starting screen list the people in the room, or only those who have claimed seats?
