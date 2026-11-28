// Back to the Road: a three-lane runner for a pixel time machine. The chat opens it through a
// glitch (js/glitch.js) as game/?from=<year>. Grab the era's tokens to wind the speedometer up
// to 88 mph and the car glitches out of this era and into the chat at the next one, one era per
// trip (1085 → 1885 → 1999 → 2248 → 1085). Crash for good and you land back where you started.
// Every colour comes from the chat's era palette (copied into game.css), read from the CSS tokens.

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const world = $('world');
const fx = $('fx');
const wctx = world.getContext('2d');
const fctx = fx.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Eras ----------
// The chat's four years, in the order the car visits them: always forward in time.
const ERAS = [
  { id: '1085', name: '宋 SONG DYNASTY', bot: 'song-bot.webp', obstacles: ['lantern', 'jar'], scenery: ['pine', 'pagoda'], hat: 'futou', hills: 'peaks', glow: 'accent', stars: 14 },
  { id: '1885', name: 'OLD WEST', bot: 'cowboy-bot.webp', obstacles: ['cactus', 'barrel', 'tumble'], scenery: ['saguaro', 'saguaro', 'shrub'], hat: 'cowboy', hills: 'mesas', glow: 'danger', stars: 16 },
  { id: '1999', name: 'Y2K', bot: 'y2k-bot.png', obstacles: ['bug', 'crt'], scenery: ['pole', 'billboard'], hat: 'none', hills: 'city', glow: 'accent', stars: 10 },
  { id: '2248', name: 'ORBITAL AGE', bot: 'orbital-bot.png', obstacles: ['rock', 'ufo'], scenery: ['beacon', 'spire'], hat: 'helmet', hills: 'domes', glow: 'accent', stars: 40 },
];

// The year to start in: the one the chat sent us from, or the chat's remembered year.
function startEra() {
  let id = new URLSearchParams(location.search).get('from');
  if (!id) try { id = localStorage.getItem('bttb.era'); } catch { /* storage blocked */ }
  return Math.max(0, ERAS.findIndex((e) => e.id === id));
}
const HOME = startEra();

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
// Each era's skyline: a far and a near row of hills (mesas, peaks, domes or a city), and stars.
for (const era of ERAS) {
  const r = rng(Number(era.id) * 7);
  const row = (n, hMin, hMax) => Array.from({ length: n }, (_, i) => ({
    x: (i + r() * 0.6) / n, w: 0.12 + r() * 0.16, h: hMin + r() * (hMax - hMin), seed: Math.floor(r() * 1e6),
  }));
  era.far = row(8, 0.05, 0.11);
  era.near = row(6, 0.025, 0.06);
  const s = rng(Number(era.id) * 13);
  era.starPts = Array.from({ length: era.stars }, () => [s(), s() * 0.8, s() * 6]);
}

// ---------- Palette (the chat's tokens) ----------
let P = {};
function readPalette() {
  const cs = getComputedStyle(document.documentElement);
  const g = (n) => cs.getPropertyValue(n).trim();
  P = {
    bg: g('--bg'), deep: g('--bg-deep'), ink: g('--ink'), line: g('--line'), lineDeep: g('--line-deep'),
    bright: g('--bright'), text: g('--text'), hi: g('--text-hi'), accent: g('--accent'), danger: g('--danger'),
    second: g('--second'), rule: g('--rule'), dim: g('--dim'),
  };
  // The reference look, worked out from the era's tokens: a banded sky that warms toward the
  // horizon, a dark road, silhouettes, and a convertible in the era's warm red.
  const e = era();
  P.glow = P[e.glow];
  P.sky = [P.deep, mix(P.deep, P.rule, 0.35), mix(P.deep, P.rule, 0.7), P.rule, mix(P.rule, P.glow, 0.3), mix(P.rule, P.glow, 0.55)];
  P.far = mix(P.rule, P.glow, 0.22);
  P.near = mix(P.deep, P.rule, 0.6);
  P.ground = mix(P.second, P.lineDeep, 0.18);
  P.ground2 = mix(P.ground, P.deep, 0.18);
  P.road = mix(P.deep, P.rule, 0.45);
  P.road2 = mix(P.deep, P.rule, 0.52);
  P.sil = mix(P.deep, P.rule, 0.72);
  P.silHi = mix(P.sil, P.glow, 0.3);
  P.car = mix(P.danger, P.hi, 0.3);
  P.carHi = mix(P.car, P.hi, 0.5);
  P.carLo = mix(P.car, P.deep, 0.35);
  P.tail = mix(P.danger, P.deep, 0.15);
  P.vent = mix(P.hi, P.dim, 0.5);
  P.seat = mix(P.second, P.deep, 0.3);
  P.hat = P.second;
}
function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const x = rgb(a);
  const y = rgb(b);
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
}
const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;

// ---------- Pixel sprites ----------
// Letters are palette roles, so one drawing takes on each era's colours.
const ROLE = {
  K: 'ink', L: 'line', D: 'lineDeep', B: 'bright', A: 'accent', X: 'danger', S: 'second', R: 'rule', M: 'dim', T: 'hi', E: 'text', G: 'deep',
  // the scenery's silhouettes and the convertible
  Z: 'sil', z: 'silHi', P: 'car', H: 'carHi', Q: 'carLo', O: 'tail', Y: 'bright', F: 'hi', V: 'vent', U: 'hat',
  W: 'seat', C: 'hi', N: 'ink', J: 'dim',
};
const ART = {
  // 1885
  cactus: [0.5, [
    '....DD....',
    '...DBDD...',
    '.D.DBDD...',
    'DD.DDDD.D.',
    'DD.DKDK.DD',
    'DDDDDDDDDD',
    '.DDXDDXDD.',
    '...DDDD...',
    '...DDDD...',
    '..RRRRRR..',
  ]],
  barrel: [0.52, [
    '.LLLLLLLL.',
    'SSSSSSSSSS',
    'LLLLLLLLLL',
    'SSSKSSKSSS',
    'SSXSSSSXSS',
    'SSSSKKSSSS',
    'LLLLLLLLLL',
    'SSSSSSSSSS',
    '.LLLLLLLL.',
  ]],
  tumble: [0.5, [
    '..MMMMMM..',
    '.MM.MM.MM.',
    'MM.MMMM.MM',
    'M.MKMMKM.M',
    'MMXMMMMXMM',
    'M.MMMMMM.M',
    '.MM.MM.MM.',
    '..MMMMMM..',
  ]],
  // 1999
  bug: [0.5, [
    '.L......L.',
    '..L....L..',
    '...AAAA...',
    '.AAAAAAAA.',
    'LAAKAAKAAL',
    '.AXAAAAXA.',
    'LAAAKKAAAL',
    '.AAAAAAAA.',
    'L.AAAAAA.L',
    '...AAAA...',
  ]],
  crt: [0.56, [
    '.EEEEEEEEE.',
    'EGGGGGGGGGE',
    'EGGBGGGBGGE',
    'EGGBGGGBGGE',
    'EGXGGGGGXGE',
    'EGGGGBBGGGE',
    'EGGGGGGGGGE',
    '.EEEEEEEEE.',
    '...EEEEE...',
    '..RRRRRRR..',
  ]],
  // 2248
  rock: [0.5, [
    '...MMMM...',
    '.MMMMMRMM.',
    'MMRMMMMMMM',
    'MMMKMMKMMM',
    'MMXMMMMXMM',
    'MMMMKKMRMM',
    '.MMRMMMMM.',
    '...MMMMM..',
  ]],
  ufo: [0.58, [
    '....TTT....',
    '...TKTKT...',
    '..TTTTTTT..',
    '.AAAAAAAAA.',
    'AAXAAAAAXAA',
    '.ABABABABA.',
    '..AAAAAAA..',
  ]],
  // 1085
  lantern: [0.46, [
    '....L....',
    '..LLLLL..',
    '.AAAAAAA.',
    'AABAAABAA',
    'AAKAAAKAA',
    'AXAAAAAXA',
    'AABAKABAA',
    '.AAAAAAA.',
    '..LLLLL..',
    '....L....',
  ]],
  jar: [0.5, [
    '...RRRR...',
    '...TTTT...',
    '..TTTTTT..',
    '.TTTTTTTT.',
    'TTTKTTKTTT',
    'TTXTTTTXTT',
    'AAAAAAAAAA',
    'TTTTTTTTTT',
    '.TTTTTTTT.',
    '..TTTTTT..',
  ]],
  // Roadside silhouettes.
  saguaro: [0.55, [
    '....Z....', '...ZZz...', '...ZZz...', 'Z..ZZz...', 'Zz.ZZz..Z', 'Zz.ZZz.Zz', 'ZzzZZz.Zz',
    '.ZZZZzzZz', '...ZZzZZ.', '...ZZz...', '...ZZz...', '...ZZz...', '...ZZz...', '...ZZz...',
  ]],
  shrub: [0.4, ['..Z.Z..', '.ZzZZz.', 'ZZzZZzZ', '.ZZZZZ.']],
  pine: [0.6, [
    '....Z....', '...ZZz...', '..ZZzZz..', '...ZZz...', '..ZZZzZ..', '.ZZZZZzZ.', '...ZZz...',
    '.ZZZZZZz.', 'ZZZZZZZZz', '....Z....', '....Z....',
  ]],
  pagoda: [0.9, [
    '.....Z.....', '....ZZZ....', 'ZZZZZZZZZZZ', '.Z.ZzzzZ.Z.', '...ZzZzZ...', '.ZZZZZZZZZ.',
    'Z..ZzZzZ..Z', '...ZzZzZ...', '...ZZZZZ...',
  ]],
  pole: [0.45, ['ZZZZZZZ', '...Z...', '.ZZZZZ.', '...Z...', '...Z...', '...Z...', '...Z...', '...Z...', '...Z...', '...Z...', '..ZZZ..']],
  billboard: [0.8, ['ZZZZZZZZZ', 'ZzzzzzzzZ', 'ZzYzzYzzZ', 'ZzzzYzzzZ', 'ZZZZZZZZZ', '..Z...Z..', '..Z...Z..', '..Z...Z..', '..Z...Z..']],
  beacon: [0.3, ['..Y..', '.YYY.', '..Z..', '..Z..', '.ZzZ.', '.ZzZ.', 'ZZzZZ']],
  spire: [0.45, ['...Z...', '...Z...', '..ZzZ..', '..ZzZ..', '.ZZzZZ.', '..ZzZ..', '..ZzZ..', '.ZZzZZ.', 'ZZZzZZZ']],
};

// The convertible from behind, with the era's bot at the wheel (its headgear by era) and a
// BOT plate. 44 pixels wide; two frames turn the tyres.
const CAR_W = 44;
const HATS = {
  cowboy: [
    '..............................AA............',
    '..................UUUUUUUU....J.............',
    '.................UUUUUUUUUU...J.............',
    '.................UKKKKKKKKU...J.............',
    '..........UUUUUUUUUUUUUUUUUUUUUUUU..........',
    '...........UUUUUUUUUUUUUUUUUUUUUU...........',
  ],
  none: [
    '.........................AA.................',
    '.........................J..................',
    '.........................J..................',
  ],
  helmet: [
    '.................LLLLLLLLLL.................',
    '...............LL....AA....LL...............',
    '..............L......J.......L..............',
    '..............L......J.......L..............',
  ],
  futou: [
    '..................UUUUUUUU..................',
    '.................UUUUUUUUUU.................',
    '..UUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUUU..',
    '.................UUUUUUUUUU.................',
  ],
};
const LETTERS = {
  B: ['NNC', 'NCN', 'NNC', 'NCN', 'NNC'],
  O: ['NNN', 'NCN', 'NCN', 'NCN', 'NNN'],
  T: ['NNN', 'CNC', 'CNC', 'CNC', 'CNC'],
};
function carRows(hat, frame) {
  const side = (fill, mid) => `.K${fill.repeat(13)}${mid}${fill.repeat(13)}K.`;
  const plate = [
    'CCCCCCCCCCCCCC',
    ...[0, 1, 2, 3, 4].map((i) => `C${LETTERS.B[i]}C${LETTERS.O[i]}C${LETTERS.T[i]}CC`),
    'CCCCCCCCCCCCCC',
  ];
  const tread = frame ? 'NJNJNJN' : 'JNJNJNJ';
  return [
    ...HATS[hat],
    '...............KKKKKKKKKKKKKK...............',
    '...............KFFFFFFFFFFFFK...............',
    '...............KFVVVVVVVVVVFK...............',
    '...............KFFFFFFFFFFFFK...............',
    '...............KFVVVVVVVVVVFK...............',
    '...............KFFFFFFFFFFFFK...............',
    '..........WWWWWKFFFFFFFFFFFFKWWWWW..........',
    '.........WWWWWWWWWWWWWWWWWWWWWWWWWW.........',
    '....KKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKK....',
    '...KHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHHK...',
    '..KPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPK..',
    '.KPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPK.',
    '.KPOOOOOPGGGGGGGGGGGGGGGGGGGGGGGGGGPOOOOOPK.',
    '.KPOYYOOPGGGGGGGGGGGGGGGGGGGGGGGGGGPOOYYOPK.',
    `.KPOOOOO${'P'.repeat(28)}OOOOOPK.`,
    ...plate.map((row) => side('Q', row)),
    `.K${'J'.repeat(40)}K.`,
    `..${'K'.repeat(40)}..`,
    `...NNNNNNN${'.'.repeat(24)}NNNNNNN...`,
    `...${tread}${'.'.repeat(24)}${tread}...`,
    `...NNNNNNN${'.'.repeat(24)}NNNNNNN...`,
  ];
}

// The era's token};

// The era's token is its chat "mark" (sheriff star, square-holed coin, floppy, ringed
// planet), the same 7×7 pixels the chat uses for its bullets.
const MARKS = {
  1885: [[3, 0, 1, 1], [3, 1, 1, 1], [0, 2, 7, 1], [1, 3, 5, 1], [2, 4, 3, 1], [1, 5, 2, 1], [4, 5, 2, 1], [1, 6, 1, 1], [5, 6, 1, 1]],
  1085: [[2, 0, 3, 1], [1, 1, 5, 1], [0, 2, 2, 3], [5, 2, 2, 3], [1, 5, 5, 1], [2, 6, 3, 1]],
  1999: [[0, 0, 6, 1], [0, 1, 2, 2], [3, 1, 4, 2], [0, 3, 7, 1], [0, 4, 1, 2], [6, 4, 1, 2], [0, 6, 7, 1]],
  2248: [[2, 0, 3, 1], [1, 1, 5, 1], [0, 3, 7, 1], [1, 5, 5, 1], [2, 6, 3, 1]],
};

let SPR = {};
function paint(rows) {
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = rows.length;
  const x = c.getContext('2d');
  rows.forEach((row, y) => [...row].forEach((ch, i) => {
    if (ROLE[ch]) { x.fillStyle = P[ROLE[ch]]; x.fillRect(i, y, 1, 1); }
  }));
  return c;
}
function buildSprites() {
  SPR = {};
  for (const [k, [w, rows]] of Object.entries(ART)) SPR[k] = { w, img: paint(rows) };
  SPR.carA = { img: paint(carRows(era().hat, 0)) };
  SPR.carB = { img: paint(carRows(era().hat, 1)) };
  const c = document.createElement('canvas');
  c.width = 9;
  c.height = 9;
  const x = c.getContext('2d');
  x.fillStyle = P.bright;
  for (const [a, b, w, h] of MARKS[era().id]) x.fillRect(a + 1, b + 1, w, h);
  SPR.token = { w: 0.3, img: c };
}

// ---------- Geometry ----------
const KZ = 5;
const ZMAX = 60;
const SPAWN_Z = 58;
const SEG = 2.5;
const G = { W: 0, H: 0, dpr: 1, horizon: 0, playerY: 0, laneW: 0, sideLanes: 3, unit: 0, px: 2, carW: 0, carH: 0 };

function resize() {
  const r = stage.getBoundingClientRect();
  G.W = r.width;
  G.H = r.height;
  G.dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const c of [world, fx]) {
    c.width = Math.round(G.W * G.dpr);
    c.height = Math.round(G.H * G.dpr);
  }
  G.horizon = Math.round(G.H * 0.37);
  G.playerY = G.H * 0.86;
  // Lanes size off the height on wide screens, so a laptop gets more roadside rather than
  // a giant road; on a phone the road fills the width.
  G.laneW = Math.min((G.W * 0.8) / 3, G.H * 0.24);
  G.sideLanes = G.W / 2 / G.laneW;
  G.unit = Math.min(G.W, G.H * 0.64);
  G.px = Math.max(2, Math.round(G.H / 200)); // one chunky pixel of sky art
  G.carW = G.laneW * 1.3;
  G.carPx = G.carW / CAR_W;
}
window.addEventListener('resize', resize);

const proj = (z) => 1 / (1 + Math.max(z, -KZ * 0.55) / KZ);
const yAt = (p) => G.horizon + (G.playerY - G.horizon) * p;
const xAt = (lanes, p) => G.W / 2 + (lanes - S.cam) * G.laneW * p;

// ---------- State ----------
const S = {
  mode: 'title', era: 0, dist: 0, speed: 8, mph: 0, cells: 0, score: 0, lives: 3,
  invuln: 0, lane: 0, carLane: 0, cam: 0, objs: [], fire: [], parts: [], spawnAcc: 0,
  scenAcc: 0, warp: null, shake: 0, hitFlash: 0, crashT: 0, time: 0,
};
const era = () => ERAS[S.era];
const pick = (a) => a[Math.floor(Math.random() * a.length)];

let best = 0;
try { best = Number(localStorage.getItem('back-to-the-road-best')) || 0; } catch { /* storage blocked */ }

// ---------- Sound ----------
let ac = null;
let muted = false;
function audio() {
  if (!ac) {
    try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq, dur, type = 'square', vol = 0.06, slideTo = 0, when = 0) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}
function noise(dur, vol = 0.2, when = 0, freq = 900) {
  if (muted) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + when;
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}
const sfx = {
  cell: (m) => { tone(620 + m * 7, 0.07, 'square', 0.04); tone(930 + m * 7, 0.09, 'square', 0.035, 0, 0.05); },
  lane: () => tone(260, 0.06, 'triangle', 0.03, 420),
  hit: () => { noise(0.3, 0.25, 0, 600); tone(240, 0.25, 'triangle', 0.08, 70); },
  warp: () => {
    tone(110, 0.9, 'sawtooth', 0.04, 1800);
    tone(55, 0.9, 'square', 0.03, 900);
    noise(1, 0.3, 0.85, 2500);
    tone(1400, 0.6, 'triangle', 0.05, 200, 0.9);
  },
  start: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.1, 'square', 0.04, 0, i * 0.08)); },
  over: () => { [523, 415, 330, 220].forEach((f, i) => tone(f, 0.18, 'square', 0.045, 0, i * 0.14)); },
};

// ---------- HUD ----------
let shownScore = -1;
let shownMph = -1;
let shownLives = -1;
function hud() {
  const sc = Math.floor(S.score);
  if (sc !== shownScore) { $('score').textContent = sc; shownScore = sc; }
  const m = Math.round(S.mph);
  if (m !== shownMph) {
    shownMph = m;
    $('mph').textContent = String(m).padStart(2, '0');
    $('meter').classList.toggle('full', m >= 80);
  }
  if (S.lives !== shownLives) { shownLives = S.lives; $('lives').textContent = `${Math.max(0, S.lives)}UP`; }
}
function setEra(i) {
  S.era = i;
  document.documentElement.dataset.era = era().id;
  readPalette();
  buildSprites();
  $('year').textContent = era().id;
  $('next').textContent = nextEra().id;
  for (const el of document.querySelectorAll('.next')) el.textContent = nextEra().id;
  for (const a of document.querySelectorAll('.to-chat')) a.href = chatUrl();
  for (const el of document.querySelectorAll('.here')) el.textContent = era().id;
}
// The chat, turned to the year the car is in (arriveFromGame in js/chat.js).
const chatUrl = (to = era()) => `../?era=${to.id}`;
// One era per trip: 88 mph takes the car to the next one along, and that is where the chat goes.
const nextEra = () => ERAS[(S.era + 1) % ERAS.length];
function banner() {
  const b = $('banner');
  $('bannerBot').src = `../assets/${era().bot}`;
  $('bannerYear').textContent = era().id;
  $('bannerName').textContent = era().name;
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}
function screen(id) {
  for (const s of ['title', 'over', 'paused']) $(s).classList.toggle('hidden', s !== id);
}

// ---------- Spawning ----------
function fillScenery() {
  for (let z = 0; z < ZMAX; z += 5) spawnScenery(z);
}
function spawnScenery(z) {
  // A sparse row by the road, and a sparser scatter out to the screen edges.
  const reach = Math.max(2.7, G.sideLanes * 2.4);
  for (const side of [-1, 1]) {
    for (let off = 2.1, band = 0; off < reach; off += 1.8, band++) {
      if (Math.random() < (band ? 0.18 : 0.5)) {
        S.objs.push({ kind: 'scen', lane: side * (off + Math.random() * 0.6), z: z + Math.random() * 3, spr: pick(era().scenery) });
      }
    }
  }
}
function spawnRow() {
  const lanes = [-1, 0, 1].sort(() => Math.random() - 0.5);
  const r = Math.random();
  let blocked = [];
  // Near 88 the road clears so the jump never ends in a wall.
  if (S.mph < 80 && !S.warp) {
    if (r < 0.45) blocked = [lanes[0]];
    else if (r < 0.85) blocked = [lanes[0], lanes[1]];
  }
  for (const lane of blocked) S.objs.push({ kind: 'obs', lane, z: SPAWN_Z, spr: pick(era().obstacles) });
  if (S.warp) return;
  const free = lanes.filter((l) => !blocked.includes(l));
  if (Math.random() < 0.8) {
    const lane = pick(free);
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) S.objs.push({ kind: 'cell', lane, z: SPAWN_Z + 1 + i * 2.2 });
  }
}

// ---------- Flow ----------
function start() {
  if (S.mode === 'play') return;
  Object.assign(S, {
    mode: 'play', mph: 0, cells: 0, score: 0, lives: 3, invuln: 0, lane: 0,
    objs: [], fire: [], parts: [], spawnAcc: -6, scenAcc: 0, warp: null, shake: 0, hitFlash: 0,
  });
  setEra(HOME);
  fillScenery();
  screen(null);
  banner();
  sfx.start();
  shownMph = -1;
  hud();
}
function gameOver() {
  S.mode = 'over';
  const sc = Math.floor(S.score);
  if (sc > best) {
    best = sc;
    try { localStorage.setItem('back-to-the-road-best', String(best)); } catch { /* storage blocked */ }
  }
  $('finalScore').textContent = sc;
  $('finalCells').textContent = S.cells;
  $('finalBest').textContent = best;
  screen('over');
  $('landNow').focus();
  // The trip is over: back to the chat, in the year it started from.
  setTimeout(() => { location.href = chatUrl(); }, 3200);
}
function togglePause() {
  if (S.mode === 'play') { S.mode = 'paused'; screen('paused'); $('resumeBtn').focus(); }
  else if (S.mode === 'paused') { S.mode = 'play'; screen(null); last = performance.now(); }
}
function move(dir) {
  if (S.mode !== 'play') return;
  const next = Math.max(-1, Math.min(1, S.lane + dir));
  if (next !== S.lane) { S.lane = next; sfx.lane(); }
}
function startWarp() {
  S.warp = { t: 0, gone: false };
  sfx.warp();
}

const WARP_OUT = 1.7; // seconds from 88 mph to the chat

// ---------- Particles ----------
function burst(x, y, colors, n, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (60 + Math.random() * 150) * power;
    S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * power, life: 0.5 + Math.random() * 0.4, c: pick(colors), s: G.px + Math.round(Math.random()) * G.px });
  }
}

// ---------- Update ----------
function update(dt) {
  S.time += dt;
  const playing = S.mode === 'play';
  const crashing = S.mode === 'crash';

  let base = S.mode === 'title' ? 9 : 12.5 * (1 + (S.mph / 88) * 0.3);
  let boost = 1;
  if (S.warp) {
    const t = S.warp.t;
    boost = t < 0.9 ? 1 + t * 1.6 : t < 1.6 ? 2.44 - (t - 0.9) * 2 : 1;
  }
  if (crashing) {
    S.crashT += dt;
    base *= Math.max(0, 1 - S.crashT / 0.8);
    if (S.crashT > 1) gameOver();
  }
  if (S.mode === 'paused') base = 0;
  if (S.mode === 'over') base = 3;
  S.speed = base * boost;
  const dz = S.speed * dt;
  S.dist += dz;

  S.carLane += (S.lane - S.carLane) * Math.min(1, dt * 14);
  if (S.mode === 'title') S.lane = Math.round(Math.sin(S.time * 0.6) * 1.2);
  S.cam = S.carLane * 0.35;

  for (const o of S.objs) o.z -= dz;
  S.objs = S.objs.filter((o) => o.z > -3 && !o.gone);

  S.scenAcc += dz;
  while (S.scenAcc >= 5) { S.scenAcc -= 5; spawnScenery(SPAWN_Z); }

  if (playing) {
    S.score += dz * 0.5;
    S.spawnAcc += dz;
    const gap = 13;
    while (S.spawnAcc >= gap) { S.spawnAcc -= gap; spawnRow(); }

    const carX = xAt(S.carLane, 1);
    for (const o of S.objs) {
      if (o.kind === 'scen' || Math.abs(S.carLane - o.lane) > 0.6) continue;
      if (o.kind === 'cell' && o.z < 0.8 && o.z > -0.6) {
        o.gone = true;
        S.cells += 1;
        S.score += 10;
        S.mph = Math.min(88, S.mph + 2);
        sfx.cell(S.mph);
        burst(carX, G.playerY - G.carPx * 24, [P.bright, P.hi, P.line], 8, 0.7);
        if (S.mph >= 88 && !S.warp) startWarp();
      } else if (o.kind === 'obs' && o.z < 0.55 && o.z > -0.45 && S.invuln <= 0 && !S.warp) {
        o.gone = true;
        S.lives -= 1;
        S.invuln = 1.6;
        S.shake = reduceMotion ? 0 : 0.3;
        S.hitFlash = 0.3;
        sfx.hit();
        burst(carX, G.playerY - G.carPx * 14, [P.accent, P.line, P.dim], 16, 1.1);
        if (S.lives <= 0) { S.mode = 'crash'; S.crashT = 0; sfx.over(); }
      }
    }
  }

  if (S.invuln > 0) S.invuln -= dt;

  // Little puffs from under the bumper.
  if ((playing || S.mode === 'title') && Math.random() < dt * 14) {
    const x = xAt(S.carLane, 1) + (Math.random() < 0.5 ? -1 : 1) * G.carW * (0.3 + Math.random() * 0.15);
    S.parts.push({ x, y: G.playerY - G.carPx * 3, vx: (Math.random() - 0.5) * 40, vy: 60 + Math.random() * 60, life: 0.35, c: P.dim, s: G.px * 2, puff: true });
  }
  S.shake = Math.max(0, S.shake - dt);
  S.hitFlash = Math.max(0, S.hitFlash - dt);

  // The jump: charge up with fire trails, then the picture tears apart (render draws it)
  // and whites out, and the chat takes over in the next era.
  if (S.warp && playing) {
    S.warp.t += dt;
    const t = S.warp.t;
    if (t > 0.2) S.fire.push({ z: 0.15, x: S.carLane, born: S.time });
    if (!S.warp.gone && t >= WARP_OUT) {
      S.warp.gone = true;
      location.href = `${chatUrl(nextEra())}&from=${era().id}`;
    }
  }
  for (const f of S.fire) f.z -= dz;
  S.fire = S.fire.filter((f) => f.z > -2.6 && S.time - f.born < 3);

  for (const p of S.parts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (!p.puff) p.vy += 420 * dt;
    p.life -= dt;
  }
  S.parts = S.parts.filter((p) => p.life > 0);
}

// ---------- Render ----------
function quad(ctx, x1, y1, h1, x2, y2, h2, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1 - h1, y1);
  ctx.lineTo(x1 + h1, y1);
  ctx.lineTo(x2 + h2, y2);
  ctx.lineTo(x2 - h2, y2);
  ctx.closePath();
  ctx.fill();
}

// A row of chunky pixels from x0 to x1, snapped to the art's pixel grid.
const snap = (v) => Math.round(v / G.px) * G.px;

function drawSky(ctx, e) {
  const { W, horizon, px, unit } = G;
  // Bands from night down to the glow at the horizon, dithered where they meet.
  const bh = horizon / P.sky.length;
  P.sky.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(0, snap(i * bh), W, snap(bh) + px); });
  for (let i = 1; i < P.sky.length; i++) {
    const y = snap(i * bh);
    ctx.fillStyle = P.sky[i];
    for (let x = 0; x < W; x += px * 4) ctx.fillRect(x, y - px * 2, px, px);
    for (let x = px; x < W; x += px * 2) ctx.fillRect(x, y - px, px, px);
    ctx.fillStyle = P.sky[i - 1];
    for (let x = 0; x < W; x += px * 2) ctx.fillRect(x, y, px, px);
    for (let x = px * 2; x < W; x += px * 4) ctx.fillRect(x, y + px, px, px);
  }

  const drift = -S.cam * G.laneW * 0.05;
  for (const [sx, sy, ph] of e.starPts) {
    const tw = 0.4 + 0.6 * Math.abs(Math.sin(S.time * 1.2 + ph));
    ctx.fillStyle = alpha(P.hi, tw);
    const x = snap(sx * W + drift);
    const y = snap(sy * horizon * 0.75);
    ctx.fillRect(x, y, px, px);
    if (ph > 5) { ctx.fillRect(x - px, y, px * 3, px); ctx.fillRect(x, y - px, px, px * 3); }
  }

  // The striped sun: bright on top, warming down, sliced by sky in its lower half.
  const r = unit * 0.17;
  const cx = W / 2 + drift * 2;
  const cy = horizon - unit * 0.13;
  const step = px * 2;
  for (let y = -r; y <= r; y += step) {
    const yy = snap(cy + y);
    if (yy >= horizon) break;
    const k = Math.round(y / step);
    if (y > -r * 0.1 && k % 3 === 0) continue;
    const t = (y + r) / (2 * r);
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    ctx.fillStyle = t < 0.3 ? P.bright : t < 0.55 ? P.line : t < 0.8 ? P.accent : P.lineDeep;
    ctx.fillRect(snap(cx - half), yy, snap(half * 2), step);
  }

  drawHills(ctx, e.far, e.hills, P.far, -S.cam * G.laneW * 0.1, 1);
  drawHills(ctx, e.near, e.hills, P.near, -S.cam * G.laneW * 0.22, 0);
}

// One row of hills, built a pixel row at a time: mesas narrow toward a flat top, peaks to a
// point, domes round off, and a city is blocks with lit windows.
function drawHills(ctx, shapes, kind, color, off, far) {
  const { W, H, horizon, px } = G;
  const span = W + 240;
  for (const s of shapes) {
    const h = s.h * H * (kind === 'city' ? 1.3 : 1);
    const w = s.w * span * (kind === 'city' ? 0.45 : 1);
    const cx = -120 + s.x * span + off;
    for (let y = 0; y < h; y += px) {
      const t = y / h; // 0 at the top
      const f = kind === 'mesas' ? 0.55 + 0.45 * t
        : kind === 'peaks' ? 0.04 + 0.96 * t
          : kind === 'domes' ? Math.sqrt(1 - (1 - t) ** 2)
            : 1;
      const half = (w * f) / 2;
      ctx.fillStyle = color;
      ctx.fillRect(snap(cx - half), snap(horizon - h + y), snap(half * 2), px);
    }
    if (kind === 'city') {
      // Windows, some lit, the same ones every time.
      const lit = rng(s.seed);
      ctx.fillStyle = alpha(P.bright, far ? 0.35 : 0.6);
      for (let y = horizon - h + px * 3; y < horizon - px * 3; y += px * 4) {
        for (let x = cx - w / 2 + px * 2; x < cx + w / 2 - px * 2; x += px * 3) {
          if (lit() < 0.35) ctx.fillRect(snap(x), snap(y), px, px * 2);
        }
      }
    }
  }
}

function drawRoad(ctx) {
  const { W, H, horizon, laneW, px } = G;
  ctx.fillStyle = P.ground;
  ctx.fillRect(0, horizon, W, H - horizon);

  const off = ((S.dist % (SEG * 2)) + SEG * 2) % (SEG * 2);
  const n = Math.ceil(ZMAX / SEG) + 2;
  const segs = [];
  for (let k = n; k >= -2; k--) {
    let zn = k * SEG - off;
    const zf = zn + SEG;
    if (zf <= -KZ * 0.55) continue;
    zn = Math.max(zn, -KZ * 0.55);
    const pf = proj(zf);
    const pn = proj(zn);
    const yf = yAt(pf);
    if (yf > H) continue;
    segs.push({ pf, pn, yf, yn: yAt(pn), par: k & 1 });
  }
  // Ground in passing bands, with fine streaks like the desert in the reference.
  for (const s of segs) {
    if (s.par) { ctx.fillStyle = P.ground2; ctx.fillRect(0, s.yf, W, s.yn - s.yf + 1); }
  }
  ctx.fillStyle = alpha(P.deep, 0.14);
  for (let y = horizon + px * 2; y < H; y += px * 3) ctx.fillRect(0, snap(y), W, px);
  // A dithered haze where the ground meets the hills.
  ctx.fillStyle = P.far;
  for (let x = 0; x < W; x += px * 2) ctx.fillRect(x, horizon, px, px);
  for (let x = px; x < W; x += px * 4) ctx.fillRect(x, horizon + px, px, px);

  for (const s of segs) {
    const cf = xAt(0, s.pf);
    const cn = xAt(0, s.pn);
    quad(ctx, cf, s.yf, laneW * 1.55 * s.pf, cn, s.yn + 1, laneW * 1.55 * s.pn, s.par ? P.road2 : P.road);
    // Edge stripes in two alternating colours, and dashes down the lanes.
    const edge = s.par ? P.line : P.hi;
    for (const side of [-1, 1]) {
      quad(ctx, xAt(side * 1.42, s.pf), s.yf, Math.max(1, laneW * 0.06 * s.pf), xAt(side * 1.42, s.pn), s.yn + 1, Math.max(1, laneW * 0.06 * s.pn), edge);
    }
    if (s.par === 0) {
      for (const l of [-0.5, 0.5]) {
        quad(ctx, xAt(l, s.pf), s.yf, Math.max(0.5, laneW * 0.025 * s.pf), xAt(l, s.pn), s.yn, Math.max(0.5, laneW * 0.025 * s.pn), mix(P.hi, P.line, 0.5));
      }
    }
  }
}

function drawFire(ctx) {
  if (S.fire.length < 2) return;
  const colors = [P.bright, P.line, P.accent, P.hi];
  for (const wheel of [-0.46, 0.46]) {
    for (let i = 1; i < S.fire.length; i++) {
      const a = S.fire[i - 1];
      const b = S.fire[i];
      if (Math.abs(a.z - b.z) > 2) continue;
      const pa = proj(a.z);
      const pb = proj(b.z);
      const fade = Math.max(0, Math.min(1, 3 - (S.time - b.born)));
      ctx.globalAlpha = fade * 0.35;
      quad(ctx, xAt(a.x + wheel, pa), yAt(pa), G.laneW * 0.11 * pa, xAt(b.x + wheel, pb), yAt(pb), G.laneW * 0.11 * pb, P.accent);
      ctx.globalAlpha = fade;
      quad(ctx, xAt(a.x + wheel, pa), yAt(pa), G.laneW * 0.045 * pa, xAt(b.x + wheel, pb), yAt(pb), G.laneW * 0.045 * pb, pick(colors));
    }
  }
  ctx.globalAlpha = 1;
}

function drawObj(ctx, o) {
  const p = proj(o.z);
  const x = xAt(o.lane, p);
  const y = yAt(p);
  ctx.globalAlpha = Math.max(0, Math.min(1, (ZMAX - o.z) / 10));
  if (o.kind === 'cell') {
    const bob = (0.24 + 0.06 * Math.sin(S.time * 6 + o.z)) * G.laneW * p;
    const r = G.laneW * 0.26 * p;
    const g = ctx.createRadialGradient(x, y - bob - r * 0.8, 0, x, y - bob - r * 0.8, r * 1.4);
    g.addColorStop(0, alpha(P.bright, 0.4));
    g.addColorStop(1, alpha(P.bright, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 1.5, y - bob - r * 2.3, r * 3, r * 3);
    blit(ctx, SPR.token, x, y - bob, p);
  } else {
    const def = SPR[o.spr];
    if (o.kind === 'obs') {
      const w = G.laneW * p * def.w;
      ctx.fillStyle = alpha(P.ink, 0.45);
      ctx.fillRect(Math.round(x - w * 0.45), Math.round(y - Math.max(1, w * 0.04)), Math.round(w * 0.9), Math.max(1, Math.round(w * 0.08)));
    }
    blit(ctx, def, x, y, p);
  }
  ctx.globalAlpha = 1;
}
function blit(ctx, def, x, y, p) {
  const w = G.laneW * p * def.w;
  const h = (w * def.img.height) / def.img.width;
  ctx.drawImage(def.img, Math.round(x - w / 2), Math.round(y - h), Math.round(w), Math.round(h));
}

function drawCar(ctx, cx) {
  // Blinks while it shakes off a bump.
  if (S.invuln > 0 && Math.floor(S.time * 14) % 2) return;
  const spr = S.speed > 1 && Math.floor(S.dist * 3) % 2 ? SPR.carB : SPR.carA;
  const w = G.carW;
  const h = spr.img.height * G.carPx;
  const tilt = ((S.lane - S.carLane) * 7 * Math.PI) / 180;
  const jig = S.speed > 1 ? Math.round(Math.sin(S.time * 40) * 0.6) : 0;
  ctx.save();
  ctx.translate(Math.round(cx), Math.round(G.playerY));
  ctx.rotate(tilt);
  ctx.fillStyle = alpha(P.ink, 0.45);
  ctx.fillRect(Math.round(-w * 0.46), -Math.round(G.carPx), Math.round(w * 0.92), Math.round(G.carPx * 3));
  if (S.warp && S.warp.t < 1.6) {
    ctx.shadowColor = P.accent;
    ctx.shadowBlur = 18;
  }
  ctx.drawImage(spr.img, Math.round(-w / 2), Math.round(-h + jig), Math.round(w), Math.round(h));
  ctx.restore();
}

function drawSparks(ctx, amount, box) {
  const n = Math.floor(amount * 6);
  for (let i = 0; i < n; i++) {
    let x = box.x + Math.random() * box.w;
    let y = box.y + Math.random() * box.h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (Math.random() - 0.5) * box.w * 0.25;
      y += (Math.random() - 0.5) * box.h * 0.25;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = alpha(P.accent, 0.5);
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = P.hi;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function render() {
  const e = era();
  const { W, H, dpr } = G;
  const sh = S.shake > 0 ? S.shake * 16 : 0;
  const ox = sh ? (Math.random() - 0.5) * sh : 0;
  const oy = sh ? (Math.random() - 0.5) * sh : 0;

  for (const c of [wctx, fctx]) {
    c.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    c.imageSmoothingEnabled = false;
  }
  fctx.clearRect(-20, -20, W + 40, H + 40);

  drawSky(wctx, e);
  drawRoad(wctx);
  drawFire(wctx);

  const sorted = [...S.objs].sort((a, b) => b.z - a.z);
  for (const o of sorted) drawObj(o.z < -0.15 ? fctx : wctx, o);

  const cx = xAt(S.carLane, 1);
  const left = cx - G.carW / 2;
  drawCar(wctx, cx);

  const box = { x: left, y: G.playerY - G.carPx * 26, w: G.carW, h: G.carPx * 22 };
  if (S.mode === 'play') {
    const charge = S.warp ? (S.warp.t < 0.9 ? 1 + S.warp.t * 2 : Math.max(0, 1.5 - (S.warp.t - 0.9))) : S.mph >= 76 ? (S.mph - 74) / 14 : 0;
    if (charge > 0) drawSparks(fctx, charge, box);
  }

  if (S.warp && S.warp.t < 1.3) {
    const k = S.warp.t < 0.9 ? S.warp.t / 0.9 : 1 - (S.warp.t - 0.9) / 0.4;
    fctx.strokeStyle = alpha(P.hi, 0.45 * k);
    fctx.lineWidth = 2;
    fctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const r1 = 40 + Math.random() * G.unit * 0.5;
      const r2 = r1 + 30 + Math.random() * 120 * k;
      fctx.moveTo(W / 2 + Math.cos(a) * r1, G.horizon + Math.sin(a) * r1);
      fctx.lineTo(W / 2 + Math.cos(a) * r2, G.horizon + Math.sin(a) * r2);
    }
    fctx.stroke();
  }

  for (const p of S.parts) {
    fctx.globalAlpha = Math.min(1, p.life * 2);
    fctx.fillStyle = p.c;
    fctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
  }
  fctx.globalAlpha = 1;

  // Glitching out: slices of the picture slip sideways, bars of the era's colours flicker
  // across, and it all whites out just before the chat takes over.
  let flash = 0;
  if (S.warp) {
    const t = S.warp.t;
    const k = Math.max(0, Math.min(1, (t - 0.6) / 0.8));
    if (k > 0 && !reduceMotion) {
      for (let i = 0; i < 4 + k * 14; i++) {
        const y = Math.random() * H;
        const h = 4 + Math.random() * 40 * k;
        const dx = (Math.random() - 0.5) * 120 * k;
        fctx.drawImage(world, 0, y * dpr, W * dpr, h * dpr, dx, y, W, h);
      }
      for (let i = 0; i < k * 6; i++) {
        fctx.fillStyle = alpha(pick([P.accent, P.line, P.bright, P.glow]), 0.35 + Math.random() * 0.3);
        fctx.fillRect(0, Math.random() * H, W, 2 + Math.random() * 6);
      }
    }
    flash = t < 0.9 ? Math.max(0, (t - 0.6) / 0.3) * 0.5 : Math.max(0, (t - 1.2) / (WARP_OUT - 1.2));
    if (reduceMotion) flash = Math.max(0, (t - 1) / (WARP_OUT - 1));
  }
  if (flash > 0) {
    fctx.fillStyle = alpha(P.hi, flash);
    fctx.fillRect(-20, -20, W + 40, H + 40);
  }
  if (S.hitFlash > 0) {
    fctx.fillStyle = alpha(P.danger, S.hitFlash * 0.5);
    fctx.fillRect(-20, -20, W + 40, H + 40);
  }
}

// ---------- Loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  update(dt);
  render();
  hud();
  requestAnimationFrame(frame);
}

// ---------- Input ----------
window.addEventListener('keydown', (ev) => {
  const k = ev.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { move(-1); ev.preventDefault(); }
  else if (k === 'ArrowRight' || k === 'd' || k === 'D') { move(1); ev.preventDefault(); }
  else if (k === 'p' || k === 'P' || k === 'Escape') togglePause();
  else if (k === 'm' || k === 'M') toggleMute();
  else if (k === 'c' || k === 'C') location.href = chatUrl();
  else if ((k === ' ' || k === 'Enter') && S.mode === 'title') { ev.preventDefault(); start(); }
  else if ((k === ' ' || k === 'Enter') && S.mode === 'paused') { ev.preventDefault(); togglePause(); }
});

let touch = null;
stage.addEventListener('pointerdown', (ev) => {
  if (ev.target.closest('button, a')) return;
  touch = { x: ev.clientX, y: ev.clientY };
});
stage.addEventListener('pointerup', (ev) => {
  if (!touch || ev.target.closest('button, a')) { touch = null; return; }
  const dx = ev.clientX - touch.x;
  touch = null;
  if (S.mode === 'title' || S.mode === 'over') return;
  if (Math.abs(dx) > 24) move(Math.sign(dx));
  else {
    const r = stage.getBoundingClientRect();
    move(ev.clientX - r.left < r.width / 2 ? -1 : 1);
  }
});

function toggleMute() {
  muted = !muted;
  $('muteBtn').textContent = muted ? 'sound off' : 'sound on';
}
$('muteBtn').addEventListener('click', toggleMute);
$('startBtn').addEventListener('click', start);
$('landNow').addEventListener('click', () => { location.href = chatUrl(); });
$('resumeBtn').addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play') togglePause(); });

// ---------- Boot ----------
resize();
setEra(HOME);
fillScenery();
if (best) $('bestTitle').textContent = `best ${best}`;
$('startBtn').focus();
requestAnimationFrame(frame);
