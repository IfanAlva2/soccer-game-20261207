// Autopilot test: play full matches hands-free and assert the match works.
// Usage: node exp/autopilot.mjs   (server on :8080, chrome-headless-shell on :9222)
// Checks: a full match completes (clock reaches 90:00, full-time screen),
// goals register (direct shot test + full-match goals), no JS exceptions.
import { writeFileSync } from 'node:fs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newTarget(url) {
  const res = await fetch(`http://127.0.0.1:9222/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`new target failed: ${res.status}`);
  return res.json();
}

const target = await newTarget('http://localhost:8080/?seed=3');
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let id = 0;
const pending = new Map();
const exceptions = [];
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  } else if (msg.method === 'Runtime.exceptionThrown') {
    exceptions.push(msg);
  }
};
const send = (method, params = {}) =>
  new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
const evaluate = async (expression) => {
  const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.result?.exceptionDetails) throw new Error(`evaluate failed: ${JSON.stringify(res.result.exceptionDetails).slice(0, 400)}`);
  return res.result?.result?.value;
};

await send('Page.enable');
await send('Runtime.enable');
await sleep(1200);

const failures = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures.push(name);
};

// 1. Direct goal test: a tap-in rolling past the keeper must register.
// (A rocket straight at a set keeper gets parried — that is the keeper's job.)
const goalTest = await evaluate(`(() => {
  const d = window.__derby;
  d.restart(3);
  const w = d.world;
  w.state = 'play';
  w.carrier = null;
  w.ball.x = 1185; w.ball.y = 360; w.ball.vx = 300; w.ball.vy = 0; w.ball.h = 0;
  d.stepSim(90);
  return { state: w.state, score: { ...w.score }, banner: w.banner && w.banner.text };
})()`);
check('goal registers when ball crosses the line', goalTest.score.red === 1, JSON.stringify(goalTest));

// 2. Full match, seed 3: must reach full time with a result.
// 14000 ticks cover 120s of play plus goal-celebration pauses.
const m1 = await evaluate(`(() => {
  const d = window.__derby;
  d.restart(3);
  return d.stepSim(14000);
})()`);
check('full match completes (seed 3)', m1.state === 'fulltime', `state=${m1.state} clock=${m1.clock} score=${m1.score.red}-${m1.score.blue}`);
check('match produces goals (seed 3)', m1.score.red + m1.score.blue >= 1, `goals=${m1.score.red + m1.score.blue} events=${JSON.stringify(m1.events)}`);
check('scoreline stays sane, not a shootout (seed 3)', m1.score.red + m1.score.blue <= 8, `goals=${m1.score.red + m1.score.blue}`);

// 3. Full match, seed 11: a second seed, same bar.
const m2 = await evaluate(`(() => {
  const d = window.__derby;
  d.restart(11);
  return d.stepSim(14000);
})()`);
check('full match completes (seed 11)', m2.state === 'fulltime', `state=${m2.state} clock=${m2.clock} score=${m2.score.red}-${m2.score.blue}`);
check('match produces goals (seed 11)', m2.score.red + m2.score.blue >= 1, `goals=${m2.score.red + m2.score.blue}`);
check('scoreline stays sane, not a shootout (seed 11)', m2.score.red + m2.score.blue <= 8, `goals=${m2.score.red + m2.score.blue}`);

// 4. No JS exceptions during any of it.
check('no JS exceptions', exceptions.length === 0, `${exceptions.length} exceptions`);

ws.close();
if (failures.length) {
  console.log(`\n${failures.length} FAILURES: ${failures.join(', ')}`);
  process.exit(1);
}
console.log('\nautopilot: all checks passed');
