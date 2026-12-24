# Wavelength: plan

Bring Wavelength over from the Discord bot (`Stayingfalse/potato-game-bot`, `src/games/wavelength/`). The rules and scoring stay the same. The interface is new: everyone drags a real dial, on their own screen, while on camera together.

Status: **built and playable**, with a second version added: two teams, close to the original board game. The code is `play/wavelength.js` and `assets/game-wavelength.js`; how it plugs in is `docs/GAMES.md` (where this plan and that guide differ, the guide is right). The plan below is kept for the reasons behind the choices.

## The big difference from the other games

BGA, Codenames and Secret Hitler all run on some other server, and this app watches them. Wavelength would be the **first game that runs inside Boardgame Night itself**. So:

- No link to paste, no new service, no new setting. It's always available, and a host just presses "Play Wavelength".
- The server becomes the referee. It holds the target and the guesses, runs the timer and does the scoring.
- The server has secrets to keep for the first time. Today the whole room state goes to every page and to the public `/r/CODE/state`. The target must never be in there.

## Rules carried over

| | |
|---|---|
| Players | **3 or more** (changed: the bot allows 2). A room holds 12 |
| Target | A whole number, 0 to 100, picked at random |
| Clue giver | Picks 1 of 2 random spectra, sees the target, writes a clue (up to 120 characters) |
| Guessers | One guess each, 0 to 100, starting at 50, hidden from each other. Locking in is final |
| Own points | Exact 4, within 5: 3, within 10: 2, within 20: 1, otherwise 0 |
| Group bonus | The rounded average guess is scored the same way, and every guesser gets those points too |
| Clue giver's points | The sum of the guessers' own points (not the bonus), plus 5 if the standard deviation is 10 or less, or 3 if it's 15 or less |
| Out of time | 3 minutes. A dial that was moved counts where it stands; one never touched sits the round out |
| Ends when | Everyone has given X clues (1 to 20), or first to 30, 45 or 60 points, or endless until the host ends it |
| Clue order | Round robin (X clues each), snake (first to X points), or any of round robin, snake and random (endless) |
| Host | Can skip the clue giver (nobody scores, the turn still counts), and turn on automatic next rounds |

The bot's "turn-based" pace becomes a plain **"No timer"** choice. It existed for people playing over hours; the reminder pings aren't needed when everyone is on a call.

## What changes because we're not on Discord

| In the bot | Here |
|---|---|
| ±1 / ±5 / ±25 buttons, each redrawing a picture | Drag the needle. It follows your finger or mouse straight away |
| Private pop-up panels to open each round | Your part is just there in the Game tab |
| Setup over several messages | One setup card: how it ends, clue order, timer, automatic next round |
| Finished picture at the reveal | An animated reveal, the same on every screen and on stream |
| Text list of who has guessed | A "Locked in" card on each person's camera, using the existing corner card |
| Pings | The existing "Your turn" banner and camera highlight |

### The dial

A half circle like the bot's (0 far left, 100 far right), drawn in SVG so it's sharp at any size.

- Drag anywhere on the dial, or tap to jump there. It works with touch, mouse and pen, and the page doesn't scroll while you drag.
- **Keep −1 and +1 buttons under it.** On a phone one step is only about 4 to 5 pixels of arc and your finger covers the needle, while an exact hit is worth the most.
- Arrow keys work, it's labelled as a slider for screen readers, and your number shows in large type.
- "Lock in" sends the final position with it, so the last bit of a drag can't be lost.
- While you drag, the page quietly saves your position to the server a few times a second. That's what makes "a moved dial counts when time runs out" work, even if your phone drops off. It is never sent to anyone else.

### A round, screen by screen

1. **Clue giver** picks a spectrum, sees the dial with the scoring bands on the target, and types a clue. The other players see "Alice is thinking of a clue"; the stream sees the spectrum and target.
2. **Guessing:** the clue in big letters, your dial, the countdown, and who has locked in. The clue giver sees the target and everyone's needles moving live. The stream sees neither.
3. **Reveal:** a drum-roll moment once the last mark is in. The needles land one at a time with everyone's name, then the group average, then a pause, then the cover sweeps off the target and the points count up. About 8 seconds, together on every screen and the stream.
4. **Scores**, then the host presses "Next round", or it starts by itself. The bot waits 5 seconds; here it should be about 12, so the reveal has time to land.

### On stream

The overlay draws the dial in the middle, as it does for Codenames and Secret Hitler: the spectrum, the clue, the countdown, who has locked in, the reveal and running totals. It needs no OBS source. Cameras keep their usual places, with a "Clue giver" tag and running points.

| While | Viewers see |
|---|---|
| The clue giver is choosing a spectrum | "Alice is choosing" |
| The clue giver is writing the clue | **The spectrum and the target**, so they're in on it |
| People are guessing | The spectrum, clue, countdown and who has locked in. The cover closes over the target, and no needles show |
| All marks are in (or time is up) | The reveal, then the scores |

**This needs a private overlay link.** The overlay address and `/state` are public, so a player could open them and read the target.
So the public state never holds it, and the overlay gets it only with a stream key:

- Hosts copy the overlay link from the Stream tab with the key in its fragment (`#stream=KEY`, beside `#obs=`). The overlay passes it on when it connects.
- Without the key the overlay still works, but shows "Alice is thinking of a clue" instead of the target. **Existing OBS sources need the new link once.**
- Named rooms close between weeks, and their OBS links must keep working. So the key is worked out from a server secret (kept in `DATA_DIR`) and the room's name, not stored in the room. Anyone who has hosted that name keeps a working key.
- What we can't stop: a player watching the stream itself, or a viewer telling them. Hosts get a one-line reminder on the setup card.

## How it fits the code

### New files

- `wavelength.js`: the rules, with no networking: deal, pick clue giver, clue, move, lock in, score, totals, goal. Ported from the bot's `manager.js`, `phases/reveal.js` and `phases/sessionEnd.js`, which already keep Discord out of most of this.
- `wavelength-spectra.js`: the bot's 40 spectra. It's `.js`, not `.json`, because the Dockerfile only copies `*.js` and `*.html`.
- `assets/game-wavelength.js`: the page module (`GAME_UI.wavelength`): play panel, dial, camera tags and overlay board. One dial drawing is shared by the room page and the overlay.
- `assets/wavelength.svg`: our own picture for tonight's list.

### A new kind of game module: `native`

`games.js` modules currently provide `watch(id, cb)` to follow another server. A `native: true` module provides these instead:

| | |
|---|---|
| `create()` | A new game's state |
| `act(game, person, action, isHost)` | Make a move; returns an error to show, or nothing |
| `view(game)` | What everyone may see, in the same `info` shape `watch` gives today |
| `mine(game, personId)` | What only this person may see: the target and everyone's live needles for the clue giver, your own dial |
| `stream(game)` | What only the private overlay link may see: the spectrum and target while the clue is being written |
| `due(game)` / `tick(game, now)` | When the next deadline is, and what happens then |

Because `view` returns the usual shape, `onInfo` and `record` keep doing seats, whose turn it is, automatic scenes and tonight's list. Hues and Cues or Articulate could use the same hook later, but we shouldn't design for them now.

### Changes to existing files

- **State:** the full game is kept in `room.json` as `s.play`, so a restart mid-round carries on. Deadlines are stored as times, as in the bot.
- **Secrets:** `pub()` copies everything in the room state, so it must drop `play`. `commit()` then sends each player's page its own `play` event, right after `state`. The page also gets it on connecting.
- **Moves:** `POST /r/CODE/act {action:'play', move, …}`. Dragging saves without `commit()`: only the clue giver's page is told.
- **Seats:** a player's seat id is their person id, so there's nothing to claim. The seat pickers and the "BGA seat" menu are hidden for this game.
- **Dropping in and out:** anyone in the room can join at any time and "Sit out" at any time. Leaving the room, being removed, or having the page closed for 90 seconds counts as sitting out; coming back carries on with the same points.
  - Join before the clue is out and you guess this round; after that, you start from the next one.
  - Leave while guessing: a locked-in guess still counts, an open one is dropped, and the round ends if you were the last one out.
  - The clue giver leaves before giving the clue: the next person clues. After: the round carries on.
  - Fewer than 3 left while cluing: that round is dropped, and the game waits for a third person. A round already being guessed is finished.
  - "X clues each": someone who joins late gets their turns at the end; someone who left doesn't hold the game up.
- **Host tools:** the game picker already has a Wavelength tile, greyed out as "Coming soon"; it turns on when the server offers the game (give it a `start` action in `PICK`, `assets/host.js`). "Record result…" becomes "End game", which records the totals. Ending before any round is scored records nothing.
- **Break scene:** the table only counts as finished when the whole game ends, not each round, so the stream doesn't cut to Break between rounds.

## Tests

- **Rules:** scoring at every edge (0, 5, 6, 10, 11, 20, 21 away), deviation bonuses, clue orders, all three goals, untouched dials, people leaving. Run the bot's own `computeScores` on the same random rounds once while porting, to prove the results match.
- **Secrets (most important):** the target never appears before the reveal in `/state`, in the events of an overlay without the key, or in another guesser's events. With the key it appears only while the clue is being written. Positions go only to their owner and the clue giver.
- **Server:** a full game over the API; restart mid-guess; a deadline that passed while the server was down.
- **Browser:** drag by mouse and touch, keyboard, lock in, reveal, a phone-sized screen, and the overlay in both shapes.

## Build order

1. ✅ Rules and their tests, checked against the bot.
2. The `native` hook in the server, private events, the stream key, saving, timers, and the secrets test.
3. Dial and play panel. **Playable from here.**
4. Overlay board and the reveal animation.
5. Host tools, leaving and rejoining, tonight's list.
6. Docs (`CLAUDE.md`, `README.md`) and a real game with friends.

## Decided

1. **Stream:** shows the spectrum and target while the clue giver writes the clue, hides the target while people guess, then a dramatic reveal once every mark is in.
2. **Clue giver** watches the needles move live. Keeping a straight face is part of the game.
3. **People can drop in and out** at any time.
4. **Spectra don't repeat** until all have been shown, across games in the same room too. There are now 120: the bot's 40 and 80 new ones.
5. **At least 3 players.**
6. **Scores last for the night;** no lifetime stats.
