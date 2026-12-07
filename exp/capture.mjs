// Capture the three staged screenshots via Chrome DevTools Protocol.
// Usage: node exp/capture.mjs   (server on :8080, chrome-headless-shell on :9222)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url));
const shots = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=1' },
  { name: '2-play.jpg', query: '?shot=play&seed=1' },
  { name: '3-end.jpg', query: '?shot=end&seed=1' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newTarget(url) {
  const res = await fetch(`http://127.0.0.1:9222/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!res.ok) throw new Error(`new target failed: ${res.status}`);
  return res.json();
}

async function captureOne(shot) {
  const url = `http://localhost:8080/${shot.query}`;
  const target = await newTarget(url);
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method) {
      events.push(msg);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const mid = ++id;
      pending.set(mid, resolve);
      ws.send(JSON.stringify({ id: mid, method, params }));
    });
  await send('Page.enable');
  await send('Runtime.enable');
  // Let the staged frame render and settle.
  await sleep(1500);
  const evalRes = await send('Runtime.evaluate', {
    expression: `(() => { const d = window.__derby; if (!d) return {error: 'no __derby'}; return {state: d.state(), score: d.score(), clock: d.clock()}; })()`,
    returnByValue: true,
  });
  const state = evalRes.result?.result?.value;
  if (!state || state.error) throw new Error(`page state bad for ${shot.name}: ${JSON.stringify(state)}`);
  // Any console errors?
  const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown');
  if (errors.length) throw new Error(`JS exceptions in ${shot.name}: ${JSON.stringify(errors).slice(0, 500)}`);
  const shotRes = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 });
  const data = shotRes.result?.data;
  if (!data) throw new Error(`no screenshot data for ${shot.name}`);
  const buf = Buffer.from(data, 'base64');
  const path = join(here, '..', 'screenshots', shot.name);
  writeFileSync(path, buf);
  console.log(`${shot.name}: ${buf.length} bytes, state=${state.state} score=${state.score.red}-${state.score.blue} clock=${state.clock}`);
  ws.close();
}

for (const shot of shots) {
  await captureOne(shot);
}
console.log('capture done');
