// Last Light Derby — world.js
// One job: the match state and its physics. Ball movement, possession,
// goals, kickoffs, the clock, stamina, shots and passes. No drawing, no input.

import { BALL, GOAL, MATCH, NAMES, PITCH, PLAYER, TEAMS, clamp, dist, mulberry32 } from './config.js';

export function createMatch(seed) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng,
    t: 0, // real seconds since kick-off
    state: 'title', // title | play | goal | fulltime
    banner: null, // { text, sub, until }
    score: { red: 0, blue: 0 },
    stats: {
      shots: { red: 0, blue: 0 },
      passes: { red: 0, blue: 0 },
      completedPasses: { red: 0, blue: 0 },
      possession: { red: 0, blue: 0 },
    },
    ball: { x: 640, y: 360, vx: 0, vy: 0, h: 0, hv: 0, trail: [] },
    carrier: null, // player object holding the ball, or null
    lastTouch: 'red',
    lastScorer: null,
    kickoffProtect: 0,
    players: [],
    controlled: null, // the red player the human drives
    goalPause: 0,
    crowdFlash: 0, // 0..1, crowd excitement after a goal
    staged: false, // a staged screenshot: hide the control hint bar
    events: [], // text log for the end screen, newest last
  };
  for (const side of ['red', 'blue']) {
    const team = TEAMS[side];
    team.anchors.forEach(([fx, fy], i) => {
      world.players.push({
        side,
        num: team.numbers[i],
        name: NAMES[side][team.numbers[i]],
        role: i === 0 ? 'keeper' : i < 3 ? 'def' : 'fwd',
        pose: 'stand', // stand | slide | dive — staging poses for the still frame
        x: PITCH.x0 + fx * (PITCH.x1 - PITCH.x0),
        y: PITCH.y0 + fy * (PITCH.y1 - PITCH.y0),
        vx: 0,
        vy: 0,
        face: team.attack,
        faceY: 0,
        stamina: PLAYER.staminaMax,
        sprinting: false,
        diving: 0, // keeper dive timer
        diveDir: 0,
        lastKickSeen: -1, // last kick the keeper has reacted to
        reactAt: 0, // earliest time the keeper may dive at that kick
        frozenY: null, // the line the keeper committed to at the kick
        tackleCd: 0, // seconds until this player may tackle again
        stumble: 0, // seconds at half speed after a failed tackle
        kickAnim: 0,
        home: { x: PITCH.x0 + fx * (PITCH.x1 - PITCH.x0), y: PITCH.y0 + fy * (PITCH.y1 - PITCH.y0) },
      });
    });
  }
  world.controlled = world.players[3]; // red #9, a forward, starts on the ball
  placeKickoff(world, 'red');
  return world;
}

export function gameClock(world) {
  // 120 real seconds read as a 90-minute match clock.
  const mins = (world.t / MATCH.durationReal) * MATCH.gameMinutes;
  const m = Math.floor(mins);
  const s = Math.floor((mins - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function curfewClock(world) {
  // The curfew countdown, in the same units as the match clock: it hits
  // zero exactly at full time. The match still ends by full time normally
  // — the curfew is the story around it, not a second ending.
  const mins = MATCH.gameMinutes - (world.t / MATCH.durationReal) * MATCH.gameMinutes;
  const m = Math.floor(mins);
  const s = Math.floor((mins - m) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function curfewMinutesLeft(world) {
  return MATCH.gameMinutes - (world.t / MATCH.durationReal) * MATCH.gameMinutes;
}

export function placeKickoff(world, side) {
  const w = world;
  w.ball.x = 640;
  w.ball.y = 360;
  w.ball.vx = 0;
  w.ball.vy = 0;
  w.ball.h = 0;
  w.ball.hv = 0;
  w.ball.trail.length = 0;
  w.carrier = null;
  for (const p of w.players) {
    p.x = p.home.x;
    p.y = p.home.y;
    p.vx = 0;
    p.vy = 0;
    p.diving = 0;
    // Kick-off taker stands on the ball.
    if (p.side === side && p.num === 9) {
      p.x = 640 - 18 * TEAMS[side].attack;
      p.y = 360;
    }
    if (p.side === side && p.num === 10) {
      p.x = 640 + 26 * TEAMS[side].attack;
      p.y = 360;
    }
  }
  // The kick-off taker starts with the ball at his feet.
  const taker = w.players.find((p) => p.side === side && p.num === 9);
  w.carrier = taker;
  w.lastTouch = side;
  // Kick-off protection: the taker's team gets 2 seconds to play out
  // before anyone can tackle — otherwise goals snowball off every kick-off.
  w.kickoffProtect = 2;
  if (side === 'red') w.controlled = taker;
}

function goalMouthY() {
  return { top: 360 - GOAL.halfMouth, bottom: 360 + GOAL.halfMouth };
}

function inMouthCheck(b) {
  const { top, bottom } = goalMouthY();
  return b.y > top && b.y < bottom;
}

function postPositions() {
  const { top, bottom } = goalMouthY();
  return [
    { x: PITCH.x0, y: top },
    { x: PITCH.x0, y: bottom },
    { x: PITCH.x1, y: top },
    { x: PITCH.x1, y: bottom },
  ];
}

// A shot or pass: the ball leaves the carrier's feet with a speed and a
// direction. `power` 0..1 lifts the ball (its shadow stays on the grass).
export function kickBall(world, player, tx, ty, speed, power = 0) {
  const w = world;
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy) || 1;
  w.ball.x = player.x + (dx / d) * (PLAYER.r + BALL.r + 2);
  w.ball.y = player.y + (dy / d) * (PLAYER.r + BALL.r + 2);
  w.ball.vx = (dx / d) * speed;
  w.ball.vy = (dy / d) * speed;
  w.ball.h = 0;
  w.ball.hv = power * 190; // a rising ball — but it must arrive under the bar
  w.ball.trail.length = 0;
  w.carrier = null;
  w.lastTouch = player.side;
  // The kicker cannot re-trap his own kick: the ball leaves at his feet,
  // and without this grace he catches it again on the next tick — passes
  // would never leave and the keeper would pass to himself forever.
  w.ball.noTrap = { player, until: w.t + 0.35 };
  w.ball.kickedAt = w.t; // keepers read each kick once, after a reaction beat
  player.kickAnim = 0.22;
  player.face = dx >= 0 ? 1 : -1;
  player.faceY = dy / d;
}

export function passBall(world, player) {
  // Pass to the teammate best placed ahead of the carrier, in facing direction.
  const mates = world.players.filter((p) => p.side === player.side && p !== player);
  let best = null;
  let bestScore = -1e9;
  for (const m of mates) {
    const dx = m.x - player.x;
    const dy = m.y - player.y;
    const d = Math.hypot(dx, dy) || 1;
    const ahead = (dx * player.face + dy * player.faceY) / d; // 1 = straight ahead
    const space = 1 - nearestOpponent(world, m.x, m.y, player.side) / 400;
    const score = ahead * 2 + space - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  if (!best) return false;
  world.stats.passes[player.side]++;
  kickBall(world, player, best.x, best.y, BALL.passSpeed, 0);
  world.ball.passTarget = best;
  return true;
}

function nearestOpponent(world, x, y, side) {
  let d = 1e9;
  for (const p of world.players) {
    if (p.side === side) continue;
    d = Math.min(d, dist(x, y, p.x, p.y));
  }
  return d;
}

export function shootBall(world, player, tx, ty, power) {
  world.stats.shots[player.side]++;
  kickBall(world, player, tx, ty, BALL.shotMin + (BALL.shotMax - BALL.shotMin) * power, 0.35 + power * 0.65);
}

function checkGoal(world) {
  const b = world.ball;
  const { top, bottom } = goalMouthY();
  if (b.x < PITCH.x0 - 4 && b.y > top && b.y < bottom && b.h < 30) {
    return 'blue'; // ball crossed RED's line: BLUE scores
  }
  if (b.x > PITCH.x1 + 4 && b.y > top && b.y < bottom && b.h < 30) {
    return 'red';
  }
  return null;
}

function registerGoal(world, side) {
  const w = world;
  w.score[side]++;
  w.lastScorer = side;
  w.crowdFlash = 1;
  const scorer = side === 'red' ? 'RED' : 'BLUE';
  w.events.push(`${gameClock(w)}  GOAL ${scorer} — ${w.score.red} : ${w.score.blue}`);
  w.banner = { text: 'GOAL!', sub: `${scorer} scores!`, until: w.t + 1.8 };
  w.state = 'goal';
  w.goalPause = 1.8;
  w.carrier = null;
}

function stepBall(world, dt) {
  const w = world;
  const b = w.ball;
  if (w.carrier) {
    // Dribbling: the ball rides just ahead of the carrier's feet.
    const c = w.carrier;
    b.x = c.x + c.face * (PLAYER.r + BALL.r + 1);
    b.y = c.y + c.faceY * (PLAYER.r + BALL.r + 1);
    b.vx = 0;
    b.vy = 0;
    b.h = 0;
    b.trail.length = 0;
    return;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  const damp = Math.exp(-BALL.friction * dt);
  b.vx *= damp;
  b.vy *= damp;
  // Height: rises, then falls back to the grass.
  b.h += b.hv * dt;
  b.hv -= 620 * dt;
  if (b.h <= 0) {
    b.h = 0;
    b.hv = 0;
  }
  // Trail for the eye: only when the ball is moving fast.
  const speed = Math.hypot(b.vx, b.vy);
  if (speed > 260) {
    b.trail.push({ x: b.x, y: b.y, a: 0.55 });
    if (b.trail.length > 14) b.trail.shift();
  }
  for (const t of b.trail) t.a -= dt * 1.1;
  while (b.trail.length && b.trail[0].a <= 0) b.trail.shift();

  // Goal detection first: a ball inside the mouth that crosses the line scores.
  const scorer = checkGoal(w);
  if (scorer) {
    registerGoal(w, scorer);
    return;
  }
  // Over the bar: a ball that crosses the line inside the mouth but too high
  // to count is a goal kick — the defending keeper restarts play. Without
  // this the ball would sit behind the goal where nobody can reach it.
  if ((b.x < PITCH.x0 - 4 || b.x > PITCH.x1 + 4) && inMouthCheck(b) && b.h >= 30) {
    const defending = b.x < 640 ? 'red' : 'blue';
    const keeper = w.players.find((p) => p.side === defending && p.role === 'keeper');
    w.ball.x = keeper.x + (defending === 'red' ? 30 : -30);
    w.ball.y = keeper.y;
    w.ball.vx = 0;
    w.ball.vy = 0;
    w.ball.h = 0;
    w.ball.hv = 0;
    w.ball.trail.length = 0;
    w.carrier = keeper;
    w.lastTouch = defending;
    w.events.push(`${gameClock(w)}  Goal kick ${defending === 'red' ? 'RED' : 'BLUE'}`);
    return;
  }
  // Bounce off the posts.
  for (const post of postPositions()) {
    const d = dist(b.x, b.y, post.x, post.y);
    const min = BALL.r + GOAL.postR;
    if (d < min && d > 0.01) {
      const nx = (b.x - post.x) / d;
      const ny = (b.y - post.y) / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
        b.vx *= 0.82;
        b.vy *= 0.82;
      }
      b.x = post.x + nx * min;
      b.y = post.y + ny * min;
    }
  }
  // Walls: the ball stays in play off the touchlines, except through a goal
  // mouth it is already a goal (handled above).
  const { top, bottom } = goalMouthY();
  const inMouth = b.y > top && b.y < bottom;
  if (b.x < PITCH.x0 + BALL.r && !inMouth) {
    b.x = PITCH.x0 + BALL.r;
    b.vx = Math.abs(b.vx) * 0.55;
  }
  if (b.x > PITCH.x1 - BALL.r && !inMouth) {
    b.x = PITCH.x1 - BALL.r;
    b.vx = -Math.abs(b.vx) * 0.55;
  }
  // A ball that rolls into the net slows and settles there.
  if ((b.x < PITCH.x0 - GOAL.depth || b.x > PITCH.x1 + GOAL.depth) && inMouth) {
    b.vx *= 0.86;
    b.vy *= 0.86;
  }
  if (b.y < PITCH.y0 + BALL.r) {
    b.y = PITCH.y0 + BALL.r;
    b.vy = Math.abs(b.vy) * 0.55;
  }
  if (b.y > PITCH.y1 - BALL.r) {
    b.y = PITCH.y1 - BALL.r;
    b.vy = -Math.abs(b.vy) * 0.55;
  }
  if (Math.hypot(b.vx, b.vy) < 12) {
    b.vx = 0;
    b.vy = 0;
  }

  // A loose ball is trapped by the first player who reaches it — but a
  // keeper parries a fast ball heading for his goal instead of catching it.
  if (!w.carrier) {
    for (const p of w.players) {
      if (b.h > 26) continue; // a high ball cannot be trapped
      if (w.ball.noTrap && w.ball.noTrap.player === p && w.t < w.ball.noTrap.until) continue;
      // A keeper's arms reach further on a fast ball than a boot does.
      const speed0 = Math.hypot(b.vx, b.vy);
      const reach = p.role === 'keeper' && speed0 > 240 ? PLAYER.r + BALL.r + 8 : PLAYER.r + BALL.r + 3;
      const d = dist(b.x, b.y, p.x, p.y);
      if (d < reach) {
        const speed = Math.hypot(b.vx, b.vy);
        const headingAtGoal =
          (p.side === 'red' && b.vx < 0 && b.x < 320) || (p.side === 'blue' && b.vx > 0 && b.x > 960);
        if (p.role === 'keeper' && speed > 240 && headingAtGoal) {
          // Parry: the ball deflects WIDE, away from the goal, and the
          // keeper is back on his feet at once — a parry that drops the
          // ball in the slot is just a delayed goal.
          b.vx = -b.vx * 0.6;
          const away = b.y >= 360 ? 1 : -1;
          b.vy = away * (220 + w.rng() * 120);
          b.trail.length = 0;
          w.ball.passTarget = null;
          w.ball.noTrap = { player: p, until: w.t + 0.3 };
          p.diving = 0;
          w.stats.saves = (w.stats.saves || 0) + 1;
          continue;
        }
        w.carrier = p;
        w.lastTouch = p.side;
        b.trail.length = 0;
        if (w.ball.passTarget === p) {
          w.stats.completedPasses[p.side]++;
          w.ball.passTarget = null;
        }
        break;
      }
    }
  }
}

function stepPlayerPhysics(world, p, dt, mx, my, sprinting) {
  const w = world;
  const speed = sprinting && p.stamina > 1 ? PLAYER.sprint : PLAYER.walk;
  // A diving keeper throws himself: full sprint speed, not keeper speed.
  // A stumbling player (beaten tackle) runs at half speed.
  let target = p.role === 'keeper' ? (p.diving > 0 ? PLAYER.sprint : PLAYER.keeper) : speed;
  if (p.stumble > 0) target *= 0.5;
  const want = Math.min(1, Math.hypot(mx, my));
  const tx = mx * want * target;
  const ty = my * want * target;
  p.vx += (tx - p.vx) * Math.min(1, (PLAYER.accel / target) * dt);
  p.vy += (ty - p.vy) * Math.min(1, (PLAYER.accel / target) * dt);
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (Math.hypot(mx, my) > 0.15) {
    p.face = mx >= 0 ? 1 : -1;
    p.faceY = my;
  }
  // Keepers never leave their box; everyone else stays on the pitch.
  const margin = PLAYER.r + 2;
  if (p.role === 'keeper') {
    const boxX0 = p.side === 'red' ? PITCH.x0 - 6 : PITCH.x1 - 150;
    const boxX1 = p.side === 'red' ? PITCH.x0 + 150 : PITCH.x1 + 6;
    p.x = clamp(p.x, boxX0, boxX1);
    p.y = clamp(p.y, PITCH.y0 + margin, PITCH.y1 - margin);
  } else {
    p.x = clamp(p.x, PITCH.x0 + margin, PITCH.x1 - margin);
    p.y = clamp(p.y, PITCH.y0 + margin, PITCH.y1 - margin);
  }
  // Stamina: sprint drains, rest recovers. Tired legs run slower.
  p.sprinting = sprinting && p.stamina > 1;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - PLAYER.staminaDrain * dt);
  else p.stamina = Math.min(PLAYER.staminaMax, p.stamina + PLAYER.staminaRegen * dt);
  if (p.kickAnim > 0) p.kickAnim -= dt;
  if (p.diving > 0) p.diving -= dt;
}

// `moves` maps each player to {x, y, sprint} for this tick; the human
// controlled player is driven by input.js instead and passed in as well.
export function stepMatch(world, dt, moves) {
  const w = world;
  if (w.state === 'goal') {
    w.goalPause -= dt;
    w.crowdFlash = Math.max(0, w.crowdFlash - dt * 0.45);
    if (w.goalPause <= 0) {
      w.banner = null;
      // Kick-off goes to the team that conceded.
      placeKickoff(w, w.lastScorer === 'red' ? 'blue' : 'red');
      w.state = 'play';
    }
    return;
  }
  if (w.state !== 'play') return;
  w.t += dt;
  if (w.kickoffProtect > 0) w.kickoffProtect -= dt;
  w.crowdFlash = Math.max(0, w.crowdFlash - dt * 0.25);
  // Possession clock.
  if (w.carrier) w.stats.possession[w.carrier.side] += dt;
  else w.stats.possession[w.lastTouch] += dt;
  for (const p of w.players) {
    const m = moves.get(p) || { x: 0, y: 0, sprint: false };
    stepPlayerPhysics(w, p, dt, m.x, m.y, m.sprint);
  }
  // Players cannot overlap: gentle separation.
  for (let i = 0; i < w.players.length; i++) {
    for (let j = i + 1; j < w.players.length; j++) {
      const a = w.players[i];
      const b = w.players[j];
      const d = dist(a.x, a.y, b.x, b.y);
      const min = PLAYER.r * 2 - 2;
      if (d < min && d > 0.01) {
        const push = (min - d) / 2;
        const nx = (b.x - a.x) / d;
        const ny = (b.y - a.y) / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }
  // Tackling is a discrete duel, not a per-tick lottery: when a defender
  // first gets tight on the carrier he gets ONE attempt. If he wins it the
  // ball changes feet; if he misses he stumbles and the carrier is free.
  // No tackling during kick-off protection.
  if (w.carrier && w.kickoffProtect <= 0) {
    const c = w.carrier;
    for (const p of w.players) {
      if (p.side === c.side || p.role === 'keeper' || p.tackleCd > 0) continue;
      // Tackle range must exceed the separation distance (24 px), or no
      // defender can ever get close enough to win the ball.
      if (dist(p.x, p.y, c.x, c.y) < PLAYER.r + 14) {
        p.tackleCd = 2.0;
        if (w.rng() < 0.35) {
          w.carrier = p;
          w.lastTouch = p.side;
          w.ball.trail.length = 0;
          break;
        }
        p.stumble = 0.5; // beaten — half speed while he recovers
      }
    }
  }
  for (const p of w.players) {
    if (p.tackleCd > 0) p.tackleCd -= dt;
    if (p.stumble > 0) p.stumble -= dt;
  }
  stepBall(w, dt);
  // Full time.
  if (w.t >= MATCH.durationReal) {
    w.t = MATCH.durationReal;
    w.state = 'fulltime';
    w.events.push(`FULL TIME — RED ${w.score.red} : ${w.score.blue} BLUE`);
  }
}

export function restartMatch(world, seed) {
  const fresh = createMatch(seed === undefined ? world.seed : seed);
  Object.assign(world, fresh);
  world.state = 'play';
}
