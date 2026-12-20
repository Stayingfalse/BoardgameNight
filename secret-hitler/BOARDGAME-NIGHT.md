# Secret Hitler Online, adapted for Boardgame Night

This folder is the game server of **Secret Hitler Online** by ShrimpCryptid and contributors
(https://github.com/ShrimpCryptid/Secret-Hitler-Online, commit 32f93ac6f2cf5dc3879342c26e4174d0f23731ba), itself based on the board game
**Secret Hitler** by Goat, Wolf, & Cabbage (https://www.secrethitler.com). Both are licensed under
[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) (see `LICENSE`): credit them, no commercial use, and share changes
under the same licence. This adapted copy is under the same licence.

## What we changed (December 2026)
- **Removed** the React frontend (`frontend/`), its compose file, CI and the Fly.io/Heroku deployment files. Players use Boardgame Night's
  room page instead (`assets/game-secrethitler.js` in the parent project), which speaks the same websocket protocol (`/game`).
- **Added a spectator feed**: websocket `/spectate?lobby=CODE` (`SecretHitlerServer.onSpectator*`, `Lobby.addSpectator/updateSpectator`).
  It only carries what every player can see: no roles until the game is over, no policy cards in hand, and during a vote only *who* has
  voted (`voted`), not how. It adds `game` (games started in this lobby). Unknown lobby: closed with code 4404. Spectators don't keep a
  lobby alive. `GameToJSONConverter.convert(game, null)` is the spectator's view.
- `build.gradle`: dropped the Heroku plugin; `application { mainClass }` for current Gradle. Removed the Gradle wrapper (its jar was never
  in the repository, and Gradle 7.4 fails on Java 21) and `config/Dockerfile.dev`: build with Gradle 8.
- `Dockerfile`: builds the jar with Gradle (JDK 17) and runs it on a JRE; `PORT` (8080).

## Art used in Boardgame Night
The parent project's `assets/sh/` holds pictures from Secret Hitler Online's `frontend/src/assets` (boards, policies, tracker, piles, role and
party cards, envelope, vote cards, victory banners), converted to WebP (boards scaled to 1200 px wide), unchanged otherwise, under the same
CC BY-NC-SA 4.0 licence, with a credit line wherever they're shown. The font Germania One (`germania-one.woff2`) is under the SIL Open Font
License (`OFL-GermaniaOne.txt`).

## Run
```
cd backend && gradle jar && PORT=8080 java -jar build/libs/secret-hitler-online.jar
```
or `docker build -t secret-hitler . && docker run -p 8080:8080 secret-hitler`. `DATABASE_URL` (optional, Postgres) keeps lobbies across
restarts, as upstream. Then set `SH_BASE` on Boardgame Night to this server's public address (HTTPS, as pages on HTTPS can only open `wss:`).
