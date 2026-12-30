# Which games, and why

All played in the room (`docs/GAMES.md`), picked from tiles by the host. Names are the games people know; the art, wording and word lists are ours.

| Game | Players | From | What's better than on Discord / at a table |
|---|---|---|---|
| **Wavelength** | 3–12 | Bot | Drag the dial. Two versions: everyone for themselves, or two teams as in the original |
| **Werewords** | 4–10 | Bot | Ask out loud; the Mayor answers with big buttons, tokens and the clock on stream |
| **Insider** | 4–10 | Asked for | Werewords' cousin: someone who knows the word steers the group, then everyone votes |
| **Two Rooms and a Boom** | 6–12 | Asked for | The call really splits in two: you only hear and see your own room |
| **Hues & Clues** | 2–10 | Bot | Tap the colour on a real 480-colour board |
| **Articulate** | 4–12 | Bot | Describe on camera, tap Got it, race round a drawn board |
| **No More Jockeys** | 3–12 | Bot | The turn, the bans and the challenge votes are kept for you |
| **Just One** | 3–10 | New | Everyone types a one-word clue; identical ones cancel in front of the stream |
| **Spyfall** | 4–10 | New | Pure talking and bluffing, ideal on camera; the site deals places and runs the clock and votes |
| **A Fake Artist Goes to New York** | 4–10 | New | Everyone draws one line on the same live canvas; one of them doesn't know what it is |
| **Cheese Thief** | 4–8 | Asked for | Cameras round a kitchen table; everyone sleeps, and a paw comes out and takes the cheese |
| **That's Not a Hat** | 3–8 | Asked for | Cameras round a table; face-down gifts slide from neighbour to neighbour while you bluff |
| **Skull** | 3–8 | Asked for | Cameras round a table; discs pile up face down in front of everyone, and the highest bidder turns them over one by one |
| **Liar's Dice** | 2–8 | Asked for | Cameras round a table; everybody's dice under a cup, and when somebody says “liar” the cups go up and the dice are counted one by one |
| **One Night Werewolf** | 3–10 | Asked for | Cameras round a full moon; a voice calls the roles one by one, cards are looked at and swapped, one vote in the morning, and then every swap is shown again |

All twelve are built (December 2026).

Chosen because they are talking games that suit a camera call, are quick to explain, need secrets or a referee (which the site does well), and are fun to watch.

**Left for later:** Decrypto (long, hard to follow on stream), Fishbowl / Time's Up (close to Articulate), Telestrations (needs a lot of drawing at once, best as its own project), The Mind (needs people in one room), Blood on the Clocktower and big Werewolf games (a session of their own).

## How they're built

1. The shared part: `play/_kit.js` (rules side), `GAME_KIT.play` in `assets/game-ui.js` (page side), and the server hook. Wavelength is the first game on it.
2. Each other game separately, as new files only.
3. Together: every test, a look at every screen, one pass over secrets.
