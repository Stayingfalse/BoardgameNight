# Games played in the room

How to add a game that runs inside Boardgame Night itself. Wavelength is the worked example: `play/wavelength.js`, `assets/game-wavelength.js`.

A game is **only new files**. The server and the pages find them by name, so nothing else is edited (no list, no script tag, no picker entry):

| File | |
|---|---|
| `play/<kind>.js` | The rules. `module.exports = require('./_kit').game({...})`. `<kind>` is lower-case letters and digits |
| `play/<kind>-words.js` (any name with a dash) | Word lists and other data |
| `assets/game-<kind>.js` | The page side: `GAME_KIT.play({...})`, for the room page and the overlay |
| `assets/<kind>.svg` | Icon, 120×120, rounded square, our own drawing |
| `test/play-<kind>.mjs` | Rules tests (no server) |

No dependencies, no build step, Node 22 built-ins only. Art, wording and word lists are our own (the Discord bot's lists are ours too): never copied from a published game's cards.

## How it runs

- The whole game is one plain object `g`, saved as JSON with the room (so: no Maps, Sets, Dates, class instances or `undefined` that matters). A restart in the middle of a round carries on.
- Rules are pure functions. The server calls them; it alone deals with time, saving and sending.
- After every move the server sends everyone the public part (`data`), and each player their private part (`mine`). The overlay gets `stream`.
- **Anything in `data` can be read by every player and viewer.** Hidden words, roles, votes under way: never there, not even in a count that gives something away. Put them in `mine` / `stream`.

## The rules: `game({...})`

`g` always has: `phase` (`setup`, your own names while playing, `over`), `players: [{id, name, team, out}]` (in joining order; people who left stay with `out: true`), `opts`, `memo`, `match`, `endsAt`.

| Field | |
|---|---|
| `kind`, `name`, `hint`, `sort` | `hint` is the picker line: `'Played here · 4–10'`. `sort` orders the picker |
| `min`, `max` | Players. Numbers, or `opts => number`. A room holds 12 |
| `teams`, `teamMin` | `['red','blue']` or `opts => [...]`/`null`; the fewest per team. Teams are public (never use them for secret roles) |
| `options` | `[{key, label, help?, def, values: [[value, 'Label'], …], when?: opts => bool}]`: buttons on the setup screen, remembered for next time. The last one is always `{key: 'air', stream: true, label: 'Viewers see', …}`: what the overlay shows of the secrets. The overlay has one plain address, so this setting is the only thing that decides |
| `start(g, now)` | Deal the first round: set `g.phase` and your own fields. **Reset every field of your own here** |
| `moves` | `{name(g, me, b, now)}`. `me` = the player (in the game, not out), `b` = what the page sent: **check everything in it**. Return a sentence to refuse; return nothing when it worked |
| `host` | The same for host-only moves: `{name(g, b, now)}` (skip, next round…) |
| `tick(g, now)` | `g.endsAt` has passed. Set `g.endsAt` (ms, or `null`) whenever a phase has a deadline; clear or replace it here |
| `due(g)` | Only if something has to happen before `g.endsAt` (Two Rooms: the stream changes rooms): the time of the next `tick`. The clock on the pages stays on `g.endsAt` |
| `left(g, p, now)` / `joined(g, p, now)` | Someone dropped out / joined while playing (`p.out` is already set). **Never let the game get stuck waiting for someone who left**; if too few remain, finish or drop the round. `joined`: deal them in, or let them wait for the next round |
| `active(g)` | Ids whose turn it is (amber ring, "your turn"). Careful: with secret roles this is public, so don't single out the werewolf |
| `data(g)` | What everyone sees. Also called when `phase` is `over`. Don't use the kit's own names in it (`phase`, `opts`, `endsAt`, `min`, `max`, `short`, `out`, `teams`, `result`) |
| `mine(g, id)` | One person's own page. Also called for people not playing: check. Give roles out again when `over` through `data` |
| `stream(g)` | What viewers may know and players may not. Decide it by `g.opts.air` |
| `result(g)` | `rank(g, {id: points})` or `winners(g, [ids])`, or `null` when nothing was played (then it isn't listed). To finish: `g.phase = 'over'; g.endsAt = null` |
| `winner(g)` | A team or side that won, as a key of the page's `teams` (or whatever its `winText` understands) |
| `quiet`, `live(g, me, b)` | Moves sent many times a second (dragging): not broadcast; `live` returns a small public message to pass on at once, or null |
| `extra` | Functions to export for the tests |

The kit already does: join, sit out, teams, settings, start, end, play again, removing people, and the checks on who may do what.
Helpers: `pick`, `shuffle`, `text(s, max)` (clean typed text), `playing(g)`, `inIt(g, id)`, `player(g, id)`, `team(g, t)`, `draw(g, key, list, n)` (random, no repeats until all have been out, remembered between games), `rank`, `winners`.

## The page: `GAME_KIT.play({...})`

Wrap the file in `(function () { … })();`. The kit draws the setup screen, host buttons, "How to play", the result and the overlay's title and winner screens. You draw the middle.

| Field | |
|---|---|
| `kind`, `name` | |
| `teams` | `{red: {name, color}, …}` when the rules have teams, or the sides that can win |
| `rules` | "How to play": a few short lines (html) |
| `tour` | The quick tutorial people get the first time they're in the game: `c => [[picture, heading, text], …]`, 4 or 5 of them, one idea each, in the order you meet them. Pictures: `K.demo.talk / cards / keys / pts` or your own svg (class `big`). `rules` are its last page |
| `pitch` | One or two plain sentences for viewers on the overlay's setup screen: what happens in this game |
| `look` | See below |
| `css` | Prefix every class with your own two letters |
| `main(c)` → html | The Game tab while playing: what this person sees and can do now, for every phase, for players, people sitting out (`!c.inGame`) and those who joined late |
| `board(c)` → html | The overlay's board. Sized in `em` (the kit sets the font size to fit). `c.my` = `stream` (null when viewers see no more than the players: every board must work without it) |
| `after(el, c)` | After each draw, room and overlay: wire canvases, drags. Mark once (`el._wired`) |
| `hostTools(c)` → html | Extra host buttons |
| `status(c)`, `turn(c)` | Short text for the chip; what to do on your turn |
| `tile(c, id)` | `{tags: ['Mayor'], num, card, doze, lit}` on a camera. `doze`: dimmed, asleep (overlay). `cover`: while `hears` is false, a moon covers the camera completely instead of a blur (room page). `lit`: this person isn't muted-looking even if `silent`. `card`: `{back: true, label, color, ink}` face down or `{src, alt}` |
| `over(c)`, `overBoard(c)` | Extra html on the result (who was who) |
| `winText(k)` | `'The town wins'` |
| `order(c, id)` | Number to sort the cameras by, in the room and on the stream |
| `hears(c, id)` | false: this person doesn't hear or see that camera now (split rooms) |
| `silent(c, id)` | true: this person sees that camera but doesn't hear it now (somebody else's turn to talk) |
| `sound(c, was)` | the sound this change makes, or null: `['buzz', team number]`, `['yes']`, `['no']` (`SOUNDS` in game-ui.js). `was` = the public data before; `c.id` is empty and it runs on every page and the overlay, so go by public data only. Adds a "Sounds are on" button under the game |
| `voice`, `say(c, was)` | spoken lines: the files used from `assets/voice/` (without `.mp3`), and what this change makes the narrator say: `[[file, ms from now]…]`. Public data only, like `sound`, which gets `true` as a third argument when the lines can be spoken. Needs a `sound` too |
| `onAir(c, id)` | false: not heard on stream now |
| `seats(c)`, `table(c, G)` | The cameras sit round a table: see below |
| `live(el, o, c)`, `stop()` | A `live` message arrived; the game was closed |

`c` has: `d` (public data plus `phase`, `opts`, `endsAt`, `out`, `teams`, `result`), `my`, `id` (this person), `host`, `room` (true on the room page, false on the overlay), `inGame`, `myTurn`, `portrait`, `ids` (everyone playing), `active`, `playing(id)`, `team(id)`, `teamName(k)`, `teamColor(k)`,
`n(id)` (escaped name), `names([ids])` (escaped, "A, B and C"), `esc`, `btn(label, move, args, cls, more)`, `clock(ts)` (a countdown that runs by itself), `send(move, args)`.

Drawing is html strings, patched into the page: only what differs changes, so typed text, focus and running CSS animations survive.
- `data-k="name"` on siblings that come and go, so they're matched by name.
- `data-keep` on an element you fill yourself (canvas); its content is then left alone.
- Buttons: `c.btn('Lock in', 'lock', {pos: 3}, 'pri big')`. Classes: `pri` (the accent), `red`, `green`, `ghost`, `sm`, `big`. `data-sure="Tap again to …"` in `more` asks for a second tap: the button says that for 7 seconds, so say what the tap does.
- Typed answers: `<form data-m=clue data-k=cf><input class=field name=clue maxlength=60 autocomplete=off required><button class="btn pri">Send</button></form>`.
- Ready-made classes: `gkbig` (large text), `gkc` (centred), `gkh` (small grey), `gkrow`, `gkppl` (row of names), `gkwin`, `gkscore`; `GAME_KIT.scores(c, totals, gained)`.
- **Escape everything people typed** with `c.esc` / `c.n`.
- Put animations on a clock: work the delays out once per round from `d.endsAt` (see `timing` in `game-wavelength.js`).

## Round a table: `seats(c)` and `table(c, G)`

For games where it matters who sits next to whom (Cheese Thief, That's Not a Hat, Skull, Liar's Dice, One Night Werewolf). `seats(c)` = the ids at the table, clockwise: each one's left-hand neighbour comes next. The cameras then
stand round the table on the room page (you at the bottom) and on the overlay, and everybody else goes in a small row above. `table(c, G)` → html drawn **under** the cameras, so something can slide out from
behind one; it's also the overlay's board (give `board: () => ''`). Its children are placed by `left`/`top` in px, sized in `em` (`G.u` px).

`G`: `ids`, `at[id]` = `{x, y, cx, cy (the camera), sx, sy (the place in front of it), ux, uy (towards the middle), a (that in degrees)}`, `tw`, `th` (a camera), `box` (the table), `W`, `H`, `cx`, `cy`, `tall`,
`small` (little room: leave out what isn't needed), `mid` (where the thing in the middle goes), `say` (`{x, y, y2, w}`: where words go; class `cap`). Captions are hidden on phones, where the Game tab is right under the table.
Give moving things a `data-k` and a css transition on `left, top`: they slide when their place changes. `data-m` buttons on the table work (`pointer-events` are on for buttons).
What a page may draw follows what it knows: on the room page use `my`, never more. Sounds for tables: `['slide']`, `['grab']`, `['chime', strikes]`, `['knock']`, `['morning']`, `['flip']`, `['skull']`, `['dice']`, `['tally', ms between ticks × 100 + ticks]`.
Words that have to fit between the mats and cameras: `K.gap(G, ids, [half width, half height of what lies in front of a camera, in em])` returns `place(w, h, y, [from, to])`, the nearest free y (or null). Both files have a test together in `test/play-table.mjs`.

## The look: `look: {...}`

Each game looks like itself, not like the site: take the colours, the lettering and the background from what the game is about (a race day, a travel poster, a gallery wall).

| Field | |
|---|---|
| `gnd`, `ink`, `dim` | The ground, the text on it, quieter text |
| `bg2`, `bg3`, `line`, `frame` | Panels, buttons, rules, and the plate behind a camera (`ink` is written on it) |
| `accent`, `on` | The main button and whose turn it is; the text on it |
| `green`, `red`, `gain`, `low` | Right and wrong; `gain` (points won) and `low` (a clock running out) only where green or red can't be read on `gnd` |
| `font` | `['Family', 'file', weight?]`: `assets/fonts/file.woff2`, with `LICENSE-file.txt` beside it (open licences only) |
| `cw` | About how wide a letter is, in em: keeps big titles inside the board |
| `scene` | `GAME_KIT.scene((W, H) => svg)`: the whole screen behind the cameras and the board, wide or tall |

In css use the variables (`var(--ink)`, `var(--accent)` is `--amber`, `font-family: var(--disp)`), and `#gmb.tall` for the narrow board.
Flat colour, a few large shapes, one display font for what matters. Leave out glows, gradients, pills, emoji as icons, letter-spaced capitals, coloured names on a coloured ground (put them on a plate) and lines that only fill space.
Check it with 3, 6, 10 and 12 players, a long name, each "Viewers see" value, landscape, portrait and a phone.

## What makes it good here

- Everyone is on camera and talking to each other. Let them talk: buttons for what must be exact or secret, voice for the rest.
- Phones first: the Game tab is about 390 px wide with ~300 px of height showing under the cameras. The thing to do now comes first; thumbs-sized buttons (44 px).
- People hold phones near cameras and share screens: secret roles stay covered until tapped ("Tap to look"), like in Secret Hitler.
- It's a show. The overlay must be readable on a phone-sized stream: few words, large, and a moment of drama at each reveal. Viewers should be in on the secret by default when that's more fun (and not when it spoils the finish); "Viewers see" lets the host choose.
- People drop in and out. Hosts can always move things along.

## Tests

`test/play-<kind>.mjs`: every rule, scoring at its edges, wrong-turn and wrong-player moves refused, bad input, people leaving in every phase, a full game, save and load (`JSON.parse(JSON.stringify(g))`), and that no secret is in `view(g)` or another player's `mine`.
`test/play-lib.mjs` runs a real room: `server()`, `room(names)`, `move`, `my`, `pub`, and `shots(r)` for real pages and the overlay (see `test/play-server.mjs`).
