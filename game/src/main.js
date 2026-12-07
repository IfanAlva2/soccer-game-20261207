// Last Light Derby — main.js
// One job: boot the game and run the loop. State machine (title, play, goal,
// full time, pause), wiring input + AI + world + render, and the test hooks
// (window.__derby) an autopilot drives to play a whole match hands-free.

import { createMatch, gameClock, passBall, restartMatch, shootBall, stepMatch } from './world.js';
import { autopilotMove, decideMoves } from './ai.js';
import { consumePresses, createInput, readActions, readMove, switchControl } from './input.js';
import { drawScene } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = 1280;
canvas.height = 720;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || '1') || 1;
const shotName = params.get('shot');
const autoMode = params.get('auto') === '1';

const world = createMatch(seed);
const input = createInput(canvas);
let paused = false;
let last = performance.now();

function uiState() {
  return {
    clockText: gameClock(world),
    shotCharge: input.shotCharge,
    paused,
  };
}

function humanTick(dt) {
  const human = world.controlled;
  const move = readMove(input);
  const actions = readActions(world, input, human, dt);
  const moves = new Map();
  moves.set(human, { x: move.x, y: move.y, sprint: move.sprint });
  const { moves: aiMoves, actions: aiActions } = decideMoves(world, human);
  for (const [p, m] of aiMoves) moves.set(p, m);
  stepMatch(world, dt, moves);
  if (actions.pass) passBall(world, human);
  if (actions.shoot) shootBall(world, human, actions.shoot.tx, actions.shoot.ty, actions.shoot.power);
  for (const a of aiActions) {
    if (a.action === 'pass') passBall(world, a.player);
    else if (a.action === 'shoot') shootBall(world, a.player, a.tx, a.ty, a.power);
  }
  switchControl(world);
  consumePresses(input);
}

function tick(now) {
  const dt = Math.min(1 / 30, (now - last) / 1000 || 0.016);
  last = now;
  if (!shotName && !paused && world.state !== 'title') {
    if (autoMode) {
      // Autopilot plays the human side at 4x so a full match is quick.
      for (let i = 0; i < 4; i++) autopilotTick(1 / 60);
    } else {
      humanTick(dt);
    }
  }
  drawScene(ctx, world, uiState());
  requestAnimationFrame(tick);
}

function autopilotTick(dt) {
  const human = world.controlled;
  const { move, shoot, pass } = autopilotMove(world, human);
  const moves = new Map();
  moves.set(human, move);
  const { moves: aiMoves, actions: aiActions } = decideMoves(world, human);
  for (const [p, m] of aiMoves) moves.set(p, m);
  stepMatch(world, dt, moves);
  if (pass) passBall(world, human);
  if (shoot) shootBall(world, human, shoot.tx, shoot.ty, shoot.power);
  for (const a of aiActions) {
    if (a.action === 'pass') passBall(world, a.player);
    else if (a.action === 'shoot') shootBall(world, a.player, a.tx, a.ty, a.power);
  }
  switchControl(world);
}

// Keyboard shortcuts that are not movement.
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === ' ' && world.state === 'title') {
    world.state = 'play';
  }
  if (k === 'p' && (world.state === 'play' || paused)) {
    paused = !paused;
  }
  if (k === 'r') {
    restartMatch(world);
    paused = false;
  }
});
canvas.addEventListener('mousedown', () => {
  if (world.state === 'title') world.state = 'play';
});

// A staged screenshot: freeze the exact state and render it, nothing moves.
if (shotName) {
  applyShot(world, shotName);
  drawScene(ctx, world, uiState());
  requestAnimationFrame(function still() {
    drawScene(ctx, world, uiState());
    requestAnimationFrame(still);
  });
} else {
  requestAnimationFrame(tick);
}

// Test hooks: an autopilot in the browser console (or CDP) can step the
// simulation directly and read the match out when it ends.
window.__derby = {
  world,
  state: () => world.state,
  score: () => ({ ...world.score }),
  clock: () => gameClock(world),
  stepSim(n) {
    for (let i = 0; i < n; i++) {
      if (world.state === 'title') world.state = 'play';
      if (world.state === 'fulltime') break;
      autopilotTick(1 / 60);
    }
    return { state: world.state, score: { ...world.score }, clock: gameClock(world), events: [...world.events] };
  },
  restart(seed) {
    restartMatch(world, seed);
    paused = false;
  },
};
