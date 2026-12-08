# Split Powers

A 2-player local co-op puzzle platformer for **one keyboard** (desktop only). By **OYO Studios** (Omer, Yuval, Ofek) for *Tech, Data and AI in Gaming*, Assignment 3.

**Play:** https://orman945.github.io/mission-d/

One player builds, one breaks, and every room needs both of you.

| | Player 1 · Builder | Player 2 · Breaker |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Power | **S in the air**: place a temporary platform under your feet (press while rising = placed at the top of the jump; walk off a ledge + S = level bridge) | **↓**: smash cracked blocks (in front or below). Walk into crates to push them |

Pads open same-colored gates. Cyan fields let only the Builder through, orange fields only the Breaker. Both players must reach the door. R = retry room, Esc = pause, M = mute.

## Stars and retention
* Rooms 1–2 teach every ability; rooms 3–10 are real teamwork puzzles with an exact number of blocks. Room 10 (The Gauntlet) is the hardest.
* 1★ for clearing a room, 2★ under the silver time, 3★ under the gold time.
* **Star Road**: stars open new rooms (room 6 at 7★, room 8 at 13★, The Gauntlet at 18★) and rewards (speed trails, shades, golden glow, crowns). At 30★ you unlock **Mirror World**: flipped rooms where P1 and P2 swap roles, with 30 more stars.
* **Daily Challenge** (from 3★): every day one room you've cleared gets a twist (Mirror Day, Seat Swap, Moon Day, Speed Run, Total Chaos). Winning gives a bonus star (2 with a 3-day streak), and the game shows tomorrow's twist with a countdown.
* Each team (pair of players) has its own save, rank title and co-op score. The **Hall of Teams** ranks every team that played on this computer.

## Run locally
Open `index.html` in Chrome, Edge or Firefox. No build step, no server, no backend. Saves use `localStorage`.

## For the team
* All balance numbers are in `js/config.js`; rooms (ASCII maps, hints, star times) are in `js/levels.js`.
* `?debug=1` unlocks every room and lets you press **N** to skip a room.
* Level select → **Export playtest log** downloads a JSON of every room start, clear, restart and death (time, deaths per player, blocks used, smashes). Export it after each playtest.

All art is drawn in code and all sound is synthesized with WebAudio, so there are no third-party assets.

## Level tools (for the team)
* `python3 tools/genlevels.py` rebuilds `js/levels.js` from the room definitions.
* `node tools/solve.js` runs the real engine headless with a scripted bot and checks every room is still solvable (`node tools/solve.js 7` for one room).
