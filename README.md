# Split Powers

A 2-player local co-op puzzle platformer for **one keyboard** (desktop only). By **OYO Studios** (Omer, Yuval, Ofek) for *Tech, Data and AI in Gaming*, Assignment 3.

**Play:** https://orman945.github.io/mission-d/

One player builds, one breaks, and every room needs both of you.

| | Player 1 · Builder | Player 2 · Breaker |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Power | **S in the air**: place a temporary platform under your feet | **↓**: smash cracked blocks (in front or below). Walk into crates to push them |

Both players must reach the door. R = retry room, Esc = pause, M = mute.

## Stars and retention
* 1★ for clearing a room, 2★ under the silver time, 3★ under the gold time (30★ total).
* Each team (pair of players) has its own save, rank title and co-op score; the **Hall of Teams** ranks every team that played on this computer.

## Run locally
Open `index.html` in Chrome, Edge or Firefox. No build step, no server, no backend. Saves use `localStorage`.

## For the team
* All balance numbers are in `js/config.js`; rooms (ASCII maps, hints, star times) are in `js/levels.js`.
* `?debug=1` unlocks every room and lets you press **N** to skip a room.
* Level select → **Export playtest log** downloads a JSON of every room start, clear, restart and death (time, deaths per player, blocks used, smashes). Export it after each playtest.

All art is drawn in code and all sound is synthesized with WebAudio, so there are no third-party assets.
