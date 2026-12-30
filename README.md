# Boardgame Night

Play Board Game Arena together on camera, and stream it.

- **Host a room** at the start page: you get a code like `KQ7-M2X` and a link, or pick the link yourself (`/r/Benwell`) so your links and
  OBS sources stay the same every week. A named room closes 3 hours after everyone leaves; opening its link again offers to create it. Friends join with it and you let them in.
- **Pick the game:** Board Game Arena and Codenames ask for a link; everything else is played right in the room, on each person's own page.
- **Party games in the room**, nothing to install or sign up for: Wavelength (everyone for themselves, or teams), Werewords, Insider, Two Rooms and a Boom
  (the call really splits in two), Spyfall, Just One, Articulate, Hues & Clues, No More Jockeys, A Fake Artist Goes to New York,
  Cheese Thief, That's Not a Hat, Skull, Liar's Dice and One Night Werewolf (in these five your cameras sit round one table). People can join
  and leave as they like, secrets go only to the page they belong to, and each game has its own board on the stream.
- **Post the BGA table link.** Everyone gets an "Open table on BGA" button (BGA can't be embedded, so it opens in a tab).
- **Claim your seat.** Each player taps their BGA name, so everyone can see whose turn it is: a ring on their camera, "Your turn" on their phone.
- **Tonight's games** and their winners are read from BGA's final standings, game after game, all night.
- **Codenames too:** pick it and paste a `codenames.game/r/…` room link. The app follows teams, clues and the board; cameras split red team left,
  blue team right, each with a border in their team's colour (beige until they pick), and the overlay draws the board.
- **Secret Hitler, played right in the room:** with the Secret Hitler server running (below), a host picks Secret Hitler,
  everyone taps Join in the Game tab and plays there: secret role card, votes, policy cards, powers. The overlay draws the board, tags the
  President, Chancellor and votes on the cameras, and shows everyone's role and team colours when the game ends.
- **Stream it:** one OBS overlay per room with Starting, Game, Break and Ending scenes. In Game, cameras sit across the top (and down the side
  for bigger groups) with BGA's spectator view in the middle.
  For games played in the room the overlay draws the board itself. "Viewers see", on each game's
  setup screen, decides how much of the secrets (the word, who the spy is) the stream shows while you play. There's one overlay link for everything.

## Run

```
cp .env.example .env    # optional settings
docker compose up -d --build
```

Put it behind HTTPS (browsers only allow cameras on HTTPS). Or without Docker: `DATA_DIR=./data node server.js` (Node 22, no dependencies).

| Setting | Default | |
|---|---|---|
| `HOST_CODE` | (none) | If set, creating a room asks for it |
| `ADMIN_PASSWORD` | (none) | Turns on `/admin` (list and close rooms) |
| `BGA_USERNAME`, `BGA_PASSWORD` | (none) | A spare BGA account (one that never plays) the server signs in with: BGA only shows games to signed-in visitors, so without it whose turn it is can't be followed. `/admin` shows whether the sign-in worked |
| `MAX_ROOMS` | 50 | Open rooms on the server |
| `MAX_ROOMS_PER_IP` | 3 | Rooms one address can create per day |
| `ROOM_SIZE` | 12 | People in a room |
| `NAMED_IDLE` | 10800 | Seconds a named room may stay empty before it closes |
| `PLAY_AWAY` | 90 | Seconds a player's page may be closed before they sit out of a game played in the room |
| `SH_BASE` | (none) | Public address of the Secret Hitler server, e.g. `https://sh.example.com`. Empty = no Secret Hitler |

### Secret Hitler server

`secret-hitler/` is the game server of [Secret Hitler Online](https://github.com/ShrimpCryptid/Secret-Hitler-Online) (a fan-made project,
CC BY-NC-SA 4.0), with its React site removed and a spectator feed added; our room page is its player app. It runs as its own container
(`secret-hitler` in `docker-compose.yml`, Java, port 8080). Give it an HTTPS address of its own and set `SH_BASE` to it. See
`secret-hitler/BOARDGAME-NIGHT.md`. Secret Hitler is by Goat, Wolf, & Cabbage (CC BY-NC-SA 4.0): non-commercial use only.

## OBS

BGA only shows a table to signed-in visitors, so sign OBS's BGA source in once with a spare BGA account: Stream tab → **Sign OBS in to BGA…**,
then right-click the BGA source in OBS → **Interact** and sign in. OBS remembers it.


Add two Browser sources to one scene:

1. **BGA table** (bottom), logged out of BGA.
2. **Overlay** (top): `https://YOUR-SERVER/r/CODE/overlay#obs=PASSWORD`, 1920×1080 (or `/overlay/portrait`, 1080×1920).

With OBS's WebSocket server on (Tools → WebSocket Server Settings) and its password after `#obs=`, the overlay points the BGA source at each new
table, fits it into the gap between the cameras, and hides it outside the Game scene. Without it, point the BGA source at `https://YOUR-SERVER/r/CODE/bga`
and tick "Refresh browser when scene becomes active".

Game.City shows in the same source. If you stream a portrait scene too, add the **same** source there (Add → Browser → Add Existing) under the portrait
overlay, at X 16, Y 840, size 1048×590: OBS runs it once, so it takes only one of Game.City's eight screens.

Jackbox, Big Potato and other party games need nothing in OBS: a host shares the game's window or tab from their computer (Chrome or Edge) and the overlay shows it.

See `CLAUDE.md` for how it works and how to test it, and `docs/PLAN.md` for the design.
