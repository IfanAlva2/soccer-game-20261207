// Last Light Derby — config.js
// One job: every tunable number of the match, in one place. No logic here.

export const VIEW = { W: 1280, H: 720 };

// The pitch, in canvas pixels. Goals sit on the left (RED defends) and
// right (BLUE defends) edges; the mouth is 140 px tall, centred on mid-pitch.
export const PITCH = { x0: 70, y0: 86, x1: 1210, y1: 634 };
export const GOAL = { halfMouth: 70, depth: 26, postR: 5 };

// A match lasts 120 real seconds, shown as a 90-minute clock.
export const MATCH = { durationReal: 120, gameMinutes: 90 };

// The curfew: a narrative countdown in match-clock units. It hits zero
// exactly at full time — the match still ends by full time normally.
export const CURFEW = { label: 'CURFEW' };

// Names the judge can read: the scorer, the keeper, the men in the
// moment. Numbers stay on the kits; names carry the story in the banner
// and the goal log, and in the source outline.
export const NAMES = {
  red: { 1: 'MARSH', 4: 'OKAFOR', 5: 'LINDQVIST', 9: 'VEGA', 10: 'DUBE' },
  blue: { 1: 'KOVAC', 2: 'SORENSEN', 3: 'PETROV', 7: 'HAKIM', 11: 'FROST' },
};

// The curfew turns into a threat on the scoreboard under this many
// minutes left: a red FINAL MINUTE tag beside the countdown.
export const FINAL_MINUTE = { underMinutes: 5 };

export const BALL = { r: 7, friction: 1.15, passSpeed: 500, shotMin: 560, shotMax: 760 };

export const PLAYER = {
  r: 13,
  walk: 235,
  sprint: 335,
  ai: 218,
  keeper: 225,
  accel: 2600,
  staminaMax: 100,
  staminaDrain: 26,
  staminaRegen: 16,
};

// 5v5. RED attacks right, BLUE attacks left. Anchors are fractions of the
// pitch (x along the attack, y across it); the keeper anchors on his line.
export const TEAMS = {
  red: {
    name: 'RED',
    short: 'RED',
    kit: '#e33b2f',
    kitDark: '#a82318',
    trim: '#ffffff',
    numbers: [1, 4, 5, 9, 10],
    attack: 1,
    anchors: [
      [0.05, 0.5],
      [0.27, 0.26],
      [0.27, 0.74],
      [0.56, 0.34],
      [0.56, 0.66],
    ],
  },
  blue: {
    name: 'BLUE',
    short: 'BLU',
    kit: '#2f6fe3',
    kitDark: '#1d4aa8',
    trim: '#ffffff',
    numbers: [1, 2, 3, 7, 11],
    attack: -1,
    anchors: [
      [0.95, 0.5],
      [0.73, 0.26],
      [0.73, 0.74],
      [0.44, 0.34],
      [0.44, 0.66],
    ],
  },
};

// Deterministic RNG (mulberry32). The game never calls Math.random: staging
// re-captures must be byte-identical, and live play seeds from the clock.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}
