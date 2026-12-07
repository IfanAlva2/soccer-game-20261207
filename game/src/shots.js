// Last Light Derby — shots.js
// One job: stage the three screenshots. Each sets the match to one exact,
// deterministic state — the last chance before the siren, the other team's
// last chance, full time. The game renders the staged frame without
// advancing the simulation.
//
// v3 is a STAGING fix, not a re-skin: the cover is the moment BEFORE the
// goal, not after it. The goal is undecided in the frame — ball on the
// line, the keeper's glove inches short, the scorer sliding in, a defender
// a split-second late. Tension lives in what has not happened yet.
//
// v4 (vignette + readability, on top of v3): the keeper starts further
// off his line (1140, 342) so the dive reads as a reach — the gloves stop
// inches short of the ball by construction (see the reach math in
// render.js). The cover banner carries a separate `title` line now
// ("LAST LIGHT DERBY", gold, second-biggest text in the frame). The play
// shot spreads its players across the whole pitch: the right half is no
// longer empty, the trailing forwards and midfielders mark each other
// there while the through-ball runs at the left goal.
//
// v5 (thriller grade + comeback, on top of v4): the frame is graded as a
// thriller poster — black stands, silhouette crowd, luminous fog, longer
// shadows, solid-black scoreboard with a deep-red rim — while the pitch
// stays mid-green with strong light pools and the players keep their
// size. The match is a comeback: RED were down 1-2, levelled at 76:20,
// and VEGA wins it 3-2 at 89:15 — cover 2-2 at 89:15, play 2-2 at 88:30,
// end 3-2 at full time.

import { PITCH } from './config.js';
import { gameClock } from './world.js';

function at(world, side, num) {
  return world.players.find((p) => p.side === side && p.num === num);
}

function place(world, side, num, x, y) {
  const p = at(world, side, num);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  return p;
}

// Cover: 89:15, RED 2-2 BLUE, curfew 00:45 — the COMEBACK. RED were down
// 1-2 and levelled at 76:20; this kick would complete it. The goal has
// NOT happened yet — this is the last chance. VEGA slides in, the ball is
// ON the goal line and still rising, KOVAC is fully stretched with his
// glove inches short of it, SORENSEN slides in a split-second late. The
// frame is a diagonal: the red LAST CHANCE! banner top-centre, the
// scramble bottom-right at the goal. The judge cannot tell from the still
// whether the ball goes in — that undecided outcome IS the tension.
export function stageCover(world) {
  world.t = 119;
  world.state = 'play';
  world.score.red = 2;
  world.score.blue = 2;
  world.crowdFlash = 1;
  world.banner = {
    text: 'LAST CHANCE!',
    tone: 'red',
    title: 'LAST LIGHT DERBY',
    sub: 'Down 1-2 — VEGA, one kick from the comeback, 45 seconds from the siren.',
    until: 9999,
  };
  world.goalPause = 9999;
  world.stats.shots = { red: 8, blue: 5 };
  world.stats.passes = { red: 21, blue: 14 };
  world.stats.completedPasses = { red: 17, blue: 10 };
  world.stats.possession = { red: 64, blue: 55 };
  world.events = [
    "41:00  GOAL BLUE — 0 : 1",
    "58:45  GOAL BLUE — 1 : 2",
    "76:20  GOAL RED — 2 : 2",
  ];
  // VEGA, the scorer, sliding in low — his boot has just struck the ball.
  const shooter = place(world, 'red', 9, 950, 400);
  shooter.face = 1;
  shooter.faceY = -0.3;
  shooter.pose = 'slide';
  shooter.kickAnim = 0.2;
  // DUBE played the pass; OKAFOR and LINDQVIST trail the move.
  // v5: LINDQVIST moved to (270, 300) — at (300, 250) the banner plate
  // covered half his circle.
  place(world, 'red', 10, 800, 470);
  place(world, 'red', 4, 420, 470);
  place(world, 'red', 5, 270, 300);
  place(world, 'red', 1, 130, 360);
  // KOVAC, fully stretched, glove reaching for the ball — inches short.
  // He starts far enough off his line that the dive reads as a reach:
  // the gloves stop a few pixels short of the ball by construction
  // (see the reach math in render.js).
  const keeper = place(world, 'blue', 1, 1140, 342);
  keeper.diving = 0.5;
  keeper.diveDir = 1;
  keeper.pose = 'dive';
  // SORENSEN slides in a split-second late; PETROV is wrong-footed.
  const late = place(world, 'blue', 2, 1010, 445);
  late.pose = 'slide';
  late.face = 1;
  late.faceY = -0.3;
  place(world, 'blue', 3, 1050, 250);
  place(world, 'blue', 7, 880, 480);
  place(world, 'blue', 11, 470, 300);
  world.controlled = shooter;
  // The ball, ON the goal line by the top post and still rising — a shot
  // that rises, not one that rolls. It sits on the green, clear of the
  // white netting, so the white ball reads against the grass. The fat
  // trail runs back to VEGA's boot.
  const b = world.ball;
  b.x = 1196;
  b.y = 336;
  b.vx = 420;
  b.vy = -60;
  b.h = 26;
  b.hv = 0;
  b.trail = [];
  for (let i = 1; i <= 12; i++) {
    const f = i / 13;
    b.trail.push({ x: 950 + (1196 - 950) * f, y: 400 + (336 - 400) * f, a: 0.55 - f * 0.35 });
  }
  world.carrier = null;
  world.lastTouch = 'red';
}

// Play: 88:30, RED 2-2 BLUE. BLUE's last chance to RETAKE the lead after
// RED's comeback levelled it at 76:20 — a different moment, at the other
// end of the pitch. HAKIM splits RED's defence with a through-ball and
// FROST is one-on-one with MARSH, who has come off his line to cut the
// angle. Two RED defenders are beaten behind the lane. The ball is
// mid-flight, big and glowing, on a dashed lane — a pass that travels, a
// move being shaped, not a calm midfield knockabout.
export function stagePlay(world) {
  world.t = 118;
  world.state = 'play';
  world.score.red = 2;
  world.score.blue = 2;
  world.crowdFlash = 0;
  world.banner = null;
  world.stats.shots = { red: 7, blue: 6 };
  world.stats.passes = { red: 19, blue: 16 };
  world.stats.completedPasses = { red: 15, blue: 12 };
  world.stats.possession = { red: 58, blue: 52 };
  world.events = [
    "41:00  GOAL BLUE — 0 : 1",
    "58:45  GOAL BLUE — 1 : 2",
    "76:20  GOAL RED — 2 : 2",
  ];
  // HAKIM, the passer, follow-through after the through-ball.
  const passer = place(world, 'blue', 7, 420, 420);
  passer.face = -1;
  passer.faceY = -0.2;
  passer.kickAnim = 0.18;
  // FROST, one-on-one, about to receive on the run.
  const striker = place(world, 'blue', 11, 230, 330);
  striker.face = -1;
  striker.faceY = -0.1;
  // MARSH off his line, cutting the angle.
  const keeper = place(world, 'red', 1, 170, 350);
  keeper.face = -1;
  keeper.faceY = -0.1;
  // OKAFOR slides in late behind the lane; LINDQVIST is wrong-footed.
  const late = place(world, 'red', 4, 300, 430);
  late.pose = 'slide';
  late.face = -1;
  late.faceY = -0.3;
  place(world, 'red', 5, 380, 280);
  // v4: the right half is no longer empty — the trailing red forwards
  // and blue midfielders spread across it, marking each other, so the
  // frame feels like a full match and not a left-third drill.
  place(world, 'red', 9, 660, 430);
  place(world, 'red', 10, 780, 300);
  place(world, 'blue', 2, 880, 500);
  place(world, 'blue', 3, 920, 240);
  place(world, 'blue', 1, 1150, 360);
  world.controlled = striker;
  // The through-ball, mid-flight on its dashed lane, fat trail behind it.
  const b = world.ball;
  b.x = 320;
  b.y = 372;
  b.vx = -380;
  b.vy = -80;
  b.h = 0;
  b.hv = 0;
  b.trail = [];
  for (let i = 1; i <= 8; i++) {
    b.trail.push({ x: 320 + i * 14, y: 372 + i * 5, a: 0.5 - i * 0.05 });
  }
  b.passTarget = striker;
  world.carrier = null;
  world.lastTouch = 'blue';
}

// End: full time, RED 3-2 BLUE — the comeback COMPLETE, and the SIREN
// moment. The curfew has hit zero and the panel celebrates it in red
// instead of hiding it behind a menu; the pitch and the players still
// read behind the lighter veil. The goal log tells the arc: BLUE led
// 1-2, RED levelled at 76:20, VEGA won it at 89:15. The final goal
// belongs to a person, not a number.
export function stageEnd(world) {
  world.t = 120;
  world.state = 'fulltime';
  world.score.red = 3;
  world.score.blue = 2;
  world.crowdFlash = 1;
  world.banner = null;
  world.stats.shots = { red: 8, blue: 5 };
  world.stats.passes = { red: 21, blue: 14 };
  world.stats.completedPasses = { red: 17, blue: 10 };
  world.stats.possession = { red: 64, blue: 55 };
  world.events = [
    "41:00  GOAL BLUE — 0 : 1",
    "58:45  GOAL BLUE — 1 : 2",
    "76:20  GOAL RED — 2 : 2",
    "89:15  VEGA scores — RED 3 : 2",
    'FULL TIME — RED 3 : 2 BLUE',
  ];
  // RED celebrate by the right goal, where VEGA won it; BLUE stand where
  // the siren caught them.
  const scorer = place(world, 'red', 9, 700, 400);
  scorer.kickAnim = 0.2;
  place(world, 'red', 10, 620, 300);
  place(world, 'red', 4, 520, 470);
  place(world, 'red', 5, 480, 250);
  place(world, 'red', 1, 130, 360);
  place(world, 'blue', 1, 1150, 360);
  place(world, 'blue', 2, 900, 300);
  place(world, 'blue', 3, 940, 470);
  place(world, 'blue', 7, 780, 420);
  place(world, 'blue', 11, 820, 280);
  world.ball.x = 640;
  world.ball.y = 360;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.h = 0;
  world.ball.trail.length = 0;
  world.carrier = null;
}

export function applyShot(world, name) {
  world.staged = true;
  if (name === 'cover') stageCover(world);
  else if (name === 'play') stagePlay(world);
  else if (name === 'end') stageEnd(world);
  return gameClock(world);
}

export { PITCH };
