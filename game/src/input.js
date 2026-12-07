// Last Light Derby — input.js
// One job: read the human. Keyboard movement, sprint, pass, charged shots
// toward the mouse, and switching control to the teammate nearest the ball.

import { PITCH, clamp, dist } from './config.js';

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouse: { x: 640, y: 360, down: false },
    shotCharge: 0, // 0..1 while K or mouse is held
    shotCharging: false,
    shotSource: null, // 'mouse' aims at the pointer, 'key' aims at the goal
    pressed: new Set(), // edge-triggered keys, consumed each tick
  };
  const keyName = (e) => e.key.toLowerCase();
  window.addEventListener('keydown', (e) => {
    const k = keyName(e);
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!e.repeat) input.pressed.add(k);
    input.keys.add(k);
  });
  window.addEventListener('keyup', (e) => input.keys.delete(keyName(e)));
  window.addEventListener('blur', () => {
    input.keys.clear();
    input.shotCharging = false;
    input.shotCharge = 0;
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouse.x = ((e.clientX - r.left) / r.width) * 1280;
    input.mouse.y = ((e.clientY - r.top) / r.height) * 720;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      input.mouse.down = true;
      input.shotCharging = true;
      input.shotSource = 'mouse';
    }
  });
  window.addEventListener('mouseup', () => {
    input.mouse.down = false;
    input.shotCharging = false;
  });
  return input;
}

export function readMove(input) {
  const k = input.keys;
  let x = 0;
  let y = 0;
  if (k.has('a') || k.has('arrowleft')) x -= 1;
  if (k.has('d') || k.has('arrowright')) x += 1;
  if (k.has('w') || k.has('arrowup')) y -= 1;
  if (k.has('s') || k.has('arrowdown')) y += 1;
  const d = Math.hypot(x, y) || 1;
  return {
    x: x / d,
    y: y / d,
    sprint: k.has('shift'),
    active: x !== 0 || y !== 0,
  };
}

// Edge-triggered actions for this tick. Returns { pass, shoot } where shoot
// is { tx, ty, power } on release of a charged shot, or null.
export function readActions(world, input, human, dt) {
  const out = { pass: false, shoot: null };
  const k = input.keys;
  const wantShoot = k.has('k') || input.shotCharging;
  if (wantShoot && world.carrier === human) {
    if (k.has('k') && !input.shotCharging) input.shotSource = 'key';
    input.shotCharge = Math.min(1, input.shotCharge + dt * 1.4);
  } else if (input.shotCharge > 0.05 && world.carrier === human) {
    // Released: a mouse shot goes at the pointer, a key shot at the goal,
    // aimed at the far corner from the keeper's shade.
    let tx;
    let ty;
    if (input.shotSource === 'mouse') {
      tx = input.mouse.x;
      ty = input.mouse.y;
    } else {
      tx = PITCH.x1;
      ty = clamp(360 + (360 - human.y) * 0.35, 300, 420);
    }
    out.shoot = { tx, ty, power: Math.max(0.25, input.shotCharge) };
    input.shotCharge = 0;
    input.shotSource = null;
  } else {
    input.shotCharge = 0;
    input.shotSource = null;
  }
  if (input.pressed.has('j') && world.carrier === human) out.pass = true;
  return out;
}

// After a turnover, control passes to the red outfielder nearest the ball.
export function switchControl(world) {
  if (world.carrier && world.carrier.side === 'red') {
    world.controlled = world.carrier;
    return;
  }
  let best = null;
  let bd = 1e9;
  for (const p of world.players) {
    if (p.side !== 'red' || p.role === 'keeper') continue;
    const d = dist(p.x, p.y, world.ball.x, world.ball.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  if (best) world.controlled = best;
}

export function consumePresses(input) {
  input.pressed.clear();
}
