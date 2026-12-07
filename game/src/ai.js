// Last Light Derby — ai.js
// One job: decide what every non-human player does each tick. Teammates find
// space, opponents press the carrier, keepers guard their line and dive at
// shots. Returns a move per player plus the odd pass or shot.

import { GOAL, PITCH, PLAYER, clamp, dist } from './config.js';

// Where a player wants to stand: his formation anchor, pulled toward the
// ball when his team is defending, pushed up when his team attacks.
function anchorFor(world, p) {
  const attackX = p.side === 'red' ? PITCH.x1 : PITCH.x0;
  const defendX = p.side === 'red' ? PITCH.x0 : PITCH.x1;
  const hasBall = world.carrier && world.carrier.side === p.side;
  const shift = hasBall ? 0.16 : -0.1;
  const ax = clamp(p.home.x + (attackX - defendX) * shift * 0.28, PITCH.x0 + 30, PITCH.x1 - 30);
  const ay = clamp(p.home.y + (world.ball.y - 360) * 0.22, PITCH.y0 + 30, PITCH.y1 - 30);
  return { x: ax, y: ay };
}

function moveToward(p, x, y, speed = 1) {
  const dx = x - p.x;
  const dy = y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { x: 0, y: 0, sprint: false };
  return { x: (dx / d) * speed, y: (dy / d) * speed, sprint: d > 170 };
}

function keeperMove(world, p) {
  // Stay on the line, shade toward the ball — and come off it to cut the
  // angle when the ball is far away. A keeper glued to his line is beaten
  // by every corner shot; one who steps out shrinks the goal.
  //
  // He reads the ball where it IS, not where it will be: a keeper who
  // tracks the shot's exact line is unbeatable, and an unbeatable keeper
  // makes a dull game. Corners and cross-goal shots beat him; balls down
  // his middle do not. A dive commits to the ball's line at the kick and
  // stops once he has caught up with it — never a blind 0.55 s flail.
  const baseX = p.side === 'red' ? PITCH.x0 + 16 : PITCH.x1 - 16;
  const dBall = dist(world.ball.x, world.ball.y, baseX, 360);
  const offLine = Math.min(95, dBall * 0.14);
  const lineX = p.side === 'red' ? baseX + offLine : baseX - offLine;
  const b = world.ball;
  // The keeper shades toward the ball — but once a shot is struck he
  // commits to the line he read at the kick. A keeper who tracks the
  // ball's live line through the flight is never beaten; one who commits
  // is beaten by every corner he read wrong. That is the game.
  let targetY = clamp(360 + (b.y - 360) * 0.75, 360 - GOAL.halfMouth + 8, 360 + GOAL.halfMouth - 8);
  const ballFast = !world.carrier && Math.hypot(b.vx, b.vy) > 380;
  const headingHere = (p.side === 'red' && b.vx < 0) || (p.side === 'blue' && b.vx > 0);
  if (ballFast && headingHere) {
    // Reaction time: a fresh shot takes a beat to read, and the read is
    // frozen at the kick — he cannot re-read it mid-flight.
    if (world.ball.kickedAt !== p.lastKickSeen) {
      p.lastKickSeen = world.ball.kickedAt;
      p.reactAt = world.t + 0.12;
      p.frozenY = targetY;
    }
    targetY = p.frozenY;
    if (p.diving <= 0 && world.t >= (p.reactAt || 0) && Math.abs(targetY - p.y) > 30) {
      p.diving = 0.55;
      p.diveDir = targetY > p.y ? 1 : -1;
    }
  } else {
    p.frozenY = null;
  }
  if (p.diving > 0) {
    if (Math.abs(targetY - p.y) < 15) {
      p.diving = 0;
      return moveToward(p, lineX, targetY, 0.9);
    }
    return { x: 0, y: p.diveDir * 1.8, sprint: true };
  }
  return moveToward(p, lineX, targetY, 0.9);
}

function nearestToBall(world, side, exclude) {
  let best = null;
  let bd = 1e9;
  for (const p of world.players) {
    if (p.side !== side || p === exclude || p.role === 'keeper') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

// Opponent with the ball: dribble at the goal, shoot in range at a corner,
// or lay it off.
function carrierDecision(world, p) {
  const goalX = p.side === 'red' ? PITCH.x1 : PITCH.x0;
  const dGoal = dist(p.x, p.y, goalX, 360);
  const r = world.rng();
  if (dGoal < 240 && r < 0.4) {
    // Aim at a corner, with real error — keepers save the tame ones, and
    // some shots miss the mouth entirely.
    const corner = 360 + (p.y < 360 ? 52 : -52) + (world.rng() - 0.5) * 90;
    return { action: 'shoot', tx: goalX, ty: corner, power: 0.5 + world.rng() * 0.35 };
  }
  // Smothered by a presser: lay it off instead of dribbling into the tackle.
  const nearest = Math.min(...world.players.filter((q) => q.side !== p.side).map((q) => dist(p.x, p.y, q.x, q.y)));
  if (nearest < 40 && r < 0.3) {
    return { action: 'pass' };
  }
  if (dGoal > 420 && r < 0.012) {
    return { action: 'pass' };
  }
  return { action: 'dribble', tx: goalX, ty: 360 + (p.y - 360) * 0.4 };
}

// Decide every AI player's move for this tick. `human` is the controlled
// player; his move comes from input.js and is not overwritten.
export function decideMoves(world, human) {
  const moves = new Map();
  const actions = [];
  for (const p of world.players) {
    if (p === human) continue;
    // A keeper with the ball distributes at once — he never dribbles out.
    // (Checked before keeperMove: a keeper holding the ball is a carrier first.)
    if (p.role === 'keeper' && world.carrier === p) {
      actions.push({ player: p, action: 'pass' });
      moves.set(p, { x: 0, y: 0, sprint: false });
      continue;
    }
    if (p.role === 'keeper') {
      moves.set(p, keeperMove(world, p));
      continue;
    }
    const isCarrier = world.carrier === p;
    if (isCarrier) {
      const d = carrierDecision(world, p);
      if (d.action === 'shoot') actions.push({ player: p, action: 'shoot', tx: d.tx, ty: d.ty, power: d.power });
      else if (d.action === 'pass') actions.push({ player: p, action: 'pass' });
      else moves.set(p, moveToward(p, d.tx, d.ty, 0.95));
      continue;
    }
    const myTeamHasBall = world.carrier && world.carrier.side === p.side;
    const presser = !myTeamHasBall && nearestToBall(world, p.side) === p;
    const second = !myTeamHasBall && !presser ? nearestToBall(world, p.side, nearestToBall(world, p.side)) : null;
    if (presser) {
      // Press the carrier: cut the lane, don't just chase the ball.
      const c = world.carrier;
      const tx = c ? c.x + (p.side === 'red' ? -26 : 26) : world.ball.x;
      const ty = c ? c.y : world.ball.y;
      moves.set(p, moveToward(p, tx, ty, 1));
    } else if (second === p) {
      // Second-nearest outfielder always helps press — one presser alone
      // never wins the ball against a carrier who can sprint past him.
      moves.set(p, moveToward(p, world.ball.x, world.ball.y, 0.95));
    } else if (myTeamHasBall) {
      // Find space: drift wide and ahead of the ball.
      const a = anchorFor(world, p);
      const ahead = p.side === 'red' ? 60 : -60;
      moves.set(p, moveToward(p, a.x + ahead, a.y, 0.75));
    } else {
      // Defending shape: back to anchor, goal-side of the ball.
      const a = anchorFor(world, p);
      moves.set(p, moveToward(p, a.x, a.y, 0.8));
    }
  }
  return { moves, actions };
}

// Autopilot: drives the human player so a full match can be tested without
// hands. Chase the ball, pass when crowded, shoot in range.
export function autopilotMove(world, human) {
  const b = world.ball;
  const goalX = PITCH.x1;
  if (world.carrier === human) {
    const dGoal = dist(human.x, human.y, goalX, 360);
    if (dGoal < 260) {
      const corner = 360 + (human.y < 360 ? 52 : -52) + (world.rng() - 0.5) * 90;
      return { move: { x: 0, y: 0, sprint: false }, shoot: { tx: goalX, ty: corner, power: 0.75 } };
    }
    const nearest = Math.min(...world.players.filter((p) => p.side === 'blue').map((p) => dist(human.x, human.y, p.x, p.y)));
    // Crowded: sprint past the press rather than passing away every time.
    // Pass only when truly smothered.
    if (nearest < 34 && world.rng() < 0.3) return { move: { x: 0, y: 0, sprint: false }, pass: true };
    const dx = goalX - human.x;
    const dy = 360 - human.y;
    const d = Math.hypot(dx, dy) || 1;
    return { move: { x: (dx / d) * 0.95, y: (dy / d) * 0.95, sprint: nearest < 90 || dGoal > 300 }, shoot: null, pass: false };
  }
  return { move: moveToward(human, b.x, b.y, 1), shoot: null, pass: false };
}
