# Last Light Derby — Make the best soccer game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/IfanAlva2/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/IfanAlva2/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5v5 night football match under floodlights: RED vs BLUE, two minutes
that read as ninety — the last derby before dawn, played out under a
curfew countdown. The match must end before dawn. Pass with **J**, shoot with **K** or a mouse click
(hold for power — the shot rises), sprint with **Shift** on a stamina bar
that drains and recovers. The match ends at full time with a result panel
and stats.

## How it plays

- **Move** — WASD / arrow keys. **Sprint** — Shift (drains stamina).
- **Pass** — J, to the teammate best placed ahead of you.
- **Shoot** — K or click toward the pointer; hold to charge power.
- **Pause** — P. **Restart** — R.
- Goals reset to kick-off for the team that conceded; the clock runs
  120 real seconds as a 90-minute match clock.

## Files

- `game/src/config.js` — every tunable number (pitch, teams, speeds, stamina)
- `game/src/world.js` — match state, ball physics, goals, kick-offs, clock
- `game/src/ai.js` — teammates finding space, opponents pressing, keepers
- `game/src/input.js` — keyboard, mouse, charged shots, control switching
- `game/src/render.js` — blackout stands, floodlit pitch, kits, ball, HUD
- `game/src/shots.js` — the three staged screenshots (cover, play, end)
- `game/src/main.js` — boot, loop, state machine, autopilot test hooks

## Screenshots

1. `1-cover.jpg` — 89:15, RED 2–2 BLUE: the last chance. Down 1–2,
   VEGA slides in, the ball is on the goal line and still rising, KOVAC
   is fully stretched with his glove inches short. LAST CHANCE! in red,
   curfew 00:45, FINAL MINUTE — one kick from the comeback.
2. `2-play.jpg` — 88:30, RED 2–2 BLUE: BLUE's last chance to retake the
   lead after RED levelled it at 76:20. HAKIM splits the defence with a
   through-ball and FROST is one-on-one with MARSH, who has come off his
   line. Curfew 01:30, FINAL MINUTE.
3. `3-end.jpg` — full time, RED 3–2 BLUE: the SIREN moment. The curfew
   hits zero, the panel glows red, and the goal log tells the comeback
   arc — 41:00 and 58:45 BLUE, 76:20 RED, 89:15 VEGA wins it 3–2.

Play it locally with `node serve.ts`, then open http://localhost:8080.
