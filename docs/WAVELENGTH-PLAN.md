# Wavelength: plan

Bring Wavelength over from the Discord bot (`Stayingfalse/potato-game-bot`, `src/games/wavelength/`). The rules and scoring stay the same. The interface is new: everyone drags a real dial, on their own screen, while on camera together.

Status: **plan only, nothing built.** Points marked **(decide)** are listed at the end with a suggested answer.

## The big difference from the other games

BGA, Codenames and Secret Hitler all run on some other server, and this app watches them. Wavelength would be the **first game that runs inside Boardgame Night itself**. So:

- No link to paste, no new service, no new setting. It's always available, and a host just presses "Play Wavelength".
- The server becomes the referee. It holds the target and the guesses, runs the timer and does the scoring.
- The server has secrets to keep for the first time. Today the whole room state goes to every page and to the public `/r/CODE/state`. The target must never be in there.

## Rules carried over unchanged

| | |
|---|---|
| Players | 2 or more (the bot allows 20; a room holds 12) |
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

1. **Clue giver** picks a spectrum, sees the dial with the scoring bands on the target, and types a clue. Everyone else sees "Alice is thinking of a clue".
2. **Guessing:** the clue in big letters, your dial, the countdown, and who has locked in. The clue giver keeps the target in view and waits.
3. **Reveal:** the needles swing in with everyone's name, then the group average, then the cover slides off the target, then points count up. About 6 seconds.
4. **Scores**, then the host presses "Next round", or it starts by itself. The bot waits 5 seconds; here it should be about 12, so the reveal has time to land.

### On stream

The overlay draws the dial in the middle, as it does for Codenames and Secret Hitler: the spectrum, the clue, the countdown, who has locked in, the reveal and running totals. It needs no OBS source. Cameras keep their usual places, with a "Clue giver" tag and running points.

The target stays hidden on stream until the reveal. **(decide)**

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
| `mine(game, personId)` | What only this person may see: the target for the clue giver, your own dial |
| `due(game)` / `tick(game, now)` | When the next deadline is, and what happens then |

Because `view` returns the usual shape, `onInfo` and `record` keep doing seats, whose turn it is, automatic scenes and tonight's list. Hues and Cues or Articulate could use the same hook later, but we shouldn't design for them now.

### Changes to existing files

- **State:** the full game is kept in `room.json` as `s.play`, so a restart mid-round carries on. Deadlines are stored as times, as in the bot.
- **Secrets:** `pub()` copies everything in the room state, so it must drop `play`. `commit()` then sends each player's page its own `play` event, right after `state`. The page also gets it on connecting.
- **Moves:** `POST /r/CODE/act {action:'play', move, …}`. Dragging saves without `commit()`, so it causes no broadcasts.
- **Seats:** a player's seat id is their person id, so there's nothing to claim. The seat pickers and the "BGA seat" menu are hidden for this game.
- **Leaving mid-game:** the bot only lets people leave in the lobby, so this needs new rules. If a guesser leaves or is removed, their guess is dropped, and the round ends if they were the last one out. If the clue giver leaves while cluing, the turn is skipped; once the clue is out, the round carries on. With one player left, the game ends.
- **Host tools:** "Play Wavelength" beside "Play Secret Hitler". "Record result…" becomes "End game", which records the totals. Ending before any round is scored records nothing.
- **Break scene:** the table only counts as finished when the whole game ends, not each round, so the stream doesn't cut to Break between rounds.

## Tests

- **Rules:** scoring at every edge (0, 5, 6, 10, 11, 20, 21 away), deviation bonuses, clue orders, all three goals, untouched dials, people leaving. Run the bot's own `computeScores` on the same random rounds once while porting, to prove the results match.
- **Secrets (most important):** during cluing and guessing, neither the target nor anyone's position appears in `/state`, the overlay's events, or another player's events.
- **Server:** a full game over the API; restart mid-guess; a deadline that passed while the server was down.
- **Browser:** drag by mouse and touch, keyboard, lock in, reveal, a phone-sized screen, and the overlay in both shapes.

## Build order

1. Rules and their tests, checked against the bot.
2. The `native` hook in the server, private events, saving, timers, and the secrets test.
3. Dial and play panel. **Playable from here.**
4. Overlay board and the reveal animation.
5. Host tools, leaving and rejoining, tonight's list.
6. Docs (`CLAUDE.md`, `README.md`) and a real game with friends.

## To decide

1. **Does the stream see the target while people guess?** Suggested: no. It's more fun for viewers, but the overlay link is public, so any player could open it and look. Doing it safely needs a private overlay link; it can come later.
2. **Can the clue giver watch the needles move live?** Suggested: no. They're on camera, and their face would give it away.
3. **Can people join part-way through?** Suggested: yes, from the next round, starting on 0 points. In "X clues each" the game then lasts until they've had their turns too. (In the bot you'd start a new game.)
4. **Repeated spectra.** The bot picks 2 of 40 at random each round, so they repeat within a night. Suggested: don't repeat one until all have been shown, and add more. Letting hosts type their own can come later.
5. **Two-player games.** With one guesser the deviation is always 0, so the clue giver always gets +5, even for a total miss, and the group bonus just doubles the guesser's points. The bot does this today. Suggested: keep it, since the rules are meant to match.
6. **Lifetime stats.** The bot has leaderboards per Discord server. This site has no accounts, so scores last for the night only. Suggested: leave it that way.
