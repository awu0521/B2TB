// Back to the Road: a three-lane runner for the pixel time machine.
// Grab the era's tokens to wind the speedometer up to 88 mph, then the car jumps to the next
// year (1885 → 1999 → 2248 → 1085 → 1885 …), a little faster each time. Every colour comes
// from the chat app's era palette (copied into game.css), read here from the CSS tokens.

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const world = $('world');
const fx = $('fx');
const car = $('car');
const wctx = world.getContext('2d');
const fctx = fx.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Eras ----------
// The chat's four years, in the order the car visits them.
const ERAS = [
  { id: '1885', name: 'OLD WEST', bot: 'cowboy-bot.webp', obstacles: ['cactus', 'barrel', 'tumble'], scenery: 'saguaro', sky: 'sun', stars: 12, jag: 0.1, mesa: true },
  { id: '1999', name: 'Y2K', bot: 'y2k-bot.png', obstacles: ['bug', 'crt'], scenery: 'tower', sky: 'scan', stars: 0, rain: true, jag: 0.35 },
  { id: '2248', name: 'ORBITAL AGE', bot: 'orbital-bot.png', obstacles: ['rock', 'ufo'], scenery: 'beacon', sky: 'planet', stars: 48, jag: 0 },
  { id: '1085', name: '宋 SONG DYNASTY', bot: 'song-bot.webp', obstacles: ['lantern', 'jar'], scenery: 'post', sky: 'moon', stars: 10, jag: 1 },
];

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
for (const era of ERAS) {
  const r = rng(Number(era.id) * 7);
  era.ridge = Array.from({ length: 22 }, () => {
    let h = 0.3 + r() * 0.7;
    if (r() < era.jag * 0.5) h *= 1.4 + r() * 0.6;
    if (era.mesa) h = r() < 0.5 ? h * 0.35 : Math.max(0.6, h);
    if (era.id === '2248') h *= 0.25;
    return h;
  });
  const s = rng(Number(era.id) * 13);
  era.starPts = Array.from({ length: era.stars }, () => [s(), s() * 0.85, s() * 6]);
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
  P.bg2 = mix(P.bg, P.deep, 0.45);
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
const ROLE = { K: 'ink', L: 'line', D: 'lineDeep', B: 'bright', A: 'accent', X: 'danger', S: 'second', R: 'rule', M: 'dim', T: 'hi', E: 'text', G: 'deep' };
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
  // Quiet roadside things, in the frame colours.
  saguaro: [0.36, ['..R..', 'R.R..', 'RRR.R', '..RRR', '..R..', '..R..']],
  tower: [0.3, ['RRRR', 'RLRR', 'RRRR', 'RRLR', 'RRRR', 'RLRR', 'RRRR']],
  beacon: [0.24, ['.B.', 'BBB', '.B.', '.R.', '.R.', '.R.', 'RRR']],
  post: [0.32, ['.AAA.', 'AABAA', '.AAA.', '..R..', '..R..', '..R..', '..R..', '.RRR.']],
};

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
  G.carW = G.laneW * 1.32;
  G.carH = G.carW * 1.04;
  car.style.width = `${G.carW}px`;
}
window.addEventListener('resize', resize);

const proj = (z) => 1 / (1 + Math.max(z, -KZ * 0.55) / KZ);
const yAt = (p) => G.horizon + (G.playerY - G.horizon) * p;
const xAt = (lanes, p) => G.W / 2 + (lanes - S.cam) * G.laneW * p;

// ---------- State ----------
const S = {
  mode: 'title', era: 0, jumps: 0, dist: 0, speed: 8, mph: 0, cells: 0, score: 0, lives: 3,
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
const lifeEls = [0, 1, 2].map(() => {
  const s = document.createElement('span');
  s.className = 'life';
  $('lives').append(s);
  return s;
});
const segEls = Array.from({ length: 11 }, (_, i) => {
  const s = document.createElement('span');
  s.className = `seg${i >= 10 ? ' hot' : i >= 7 ? ' warm' : ''}`;
  $('meterBar').append(s);
  return s;
});
let shownScore = -1;
let shownMph = -1;
function hud() {
  const sc = Math.floor(S.score);
  if (sc !== shownScore) { $('score').textContent = sc; shownScore = sc; }
  const m = Math.round(S.mph);
  if (m !== shownMph) {
    shownMph = m;
    $('mph').textContent = String(m).padStart(2, '0');
    segEls.forEach((el, i) => el.classList.toggle('on', m >= (i + 1) * 8));
    $('meter').classList.toggle('full', m >= 80);
  }
  lifeEls.forEach((el, i) => el.classList.toggle('lost', i >= S.lives));
}
function setEra(i) {
  S.era = i;
  document.documentElement.dataset.era = era().id;
  readPalette();
  buildSprites();
  $('year').textContent = era().id;
}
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
      if (Math.random() < (band ? 0.14 : 0.4)) {
        S.objs.push({ kind: 'scen', lane: side * (off + Math.random() * 0.6), z: z + Math.random() * 3, spr: era().scenery });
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
    mode: 'play', jumps: 0, mph: 0, cells: 0, score: 0, lives: 3, invuln: 0, lane: 0,
    objs: [], fire: [], parts: [], spawnAcc: -6, scenAcc: 0, warp: null, shake: 0, hitFlash: 0,
  });
  setEra(0);
  car.classList.remove('blink', 'charged');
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
  $('finalYears').textContent = S.jumps + 1;
  $('finalCells').textContent = S.cells;
  $('finalBest').textContent = best;
  car.classList.remove('blink', 'charged');
  screen('over');
  $('againBtn').focus();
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
  S.warp = { t: 0, switched: false };
  car.classList.add('charged');
  sfx.warp();
}
function switchEra() {
  setEra((S.era + 1) % ERAS.length);
  S.jumps += 1;
  S.mph = 0;
  S.score += 500;
  S.objs = [];
  S.spawnAcc = -14;
  fillScenery();
  banner();
}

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

  let base = S.mode === 'title' ? 9 : Math.min(25, 12.5 + S.jumps * 2.2) * (1 + (S.mph / 88) * 0.3);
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
    const gap = Math.max(9, 14 - S.jumps * 0.9);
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
        burst(carX, G.playerY - G.carH * 0.55, [P.bright, P.hi, P.line], 8, 0.7);
        if (S.mph >= 88 && !S.warp) startWarp();
      } else if (o.kind === 'obs' && o.z < 0.55 && o.z > -0.45 && S.invuln <= 0 && !S.warp) {
        o.gone = true;
        S.lives -= 1;
        S.invuln = 1.6;
        S.shake = reduceMotion ? 0 : 0.3;
        S.hitFlash = 0.3;
        sfx.hit();
        burst(carX, G.playerY - G.carH * 0.3, [P.accent, P.line, P.dim], 16, 1.1);
        if (S.lives <= 0) { S.mode = 'crash'; S.crashT = 0; sfx.over(); }
        else car.classList.add('blink');
      }
    }
  }

  if (S.invuln > 0) {
    S.invuln -= dt;
    if (S.invuln <= 0) car.classList.remove('blink');
  }
  S.shake = Math.max(0, S.shake - dt);
  S.hitFlash = Math.max(0, S.hitFlash - dt);

  // The jump: charge, flash (the year changes behind it), fade.
  if (S.warp && playing) {
    S.warp.t += dt;
    const t = S.warp.t;
    if (t > 0.2 && t < 1.35) S.fire.push({ z: 0.15, x: S.carLane, born: S.time });
    if (!S.warp.switched && t >= 0.9) { S.warp.switched = true; switchEra(); }
    if (t >= 2.4) { S.warp = null; car.classList.remove('charged'); }
  }
  for (const f of S.fire) f.z -= dz;
  S.fire = S.fire.filter((f) => f.z > -2.6 && S.time - f.born < 3);

  for (const p of S.parts) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 420 * dt;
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

// A disc made of chunky pixels; `keep(row)` can skip rows for scanlines.
function pixelDisc(ctx, cx, cy, r, color, keep = () => true, below = Infinity) {
  const px = G.px * 2;
  ctx.fillStyle = color;
  for (let y = -r; y <= r; y += px) {
    const yy = Math.round((cy + y) / px) * px;
    if (yy >= below || !keep(Math.round(y / px))) continue;
    const half = Math.sqrt(Math.max(0, r * r - y * y));
    const x0 = Math.round((cx - half) / px) * px;
    const x1 = Math.round((cx + half) / px) * px;
    ctx.fillRect(x0, yy, x1 - x0, px);
  }
}

function drawSky(ctx, e) {
  const { W, H, horizon, px } = G;
  ctx.fillStyle = P.deep;
  ctx.fillRect(0, 0, W, horizon + 1);
  const drift = -S.cam * G.laneW * 0.06;

  for (const [sx, sy, ph] of e.starPts) {
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(S.time * 1.3 + ph));
    ctx.fillStyle = alpha(P.dim, tw);
    const x = Math.round((sx * W + drift) / px) * px;
    const y = Math.round((sy * horizon) / px) * px;
    ctx.fillRect(x, y, px, px);
    if (ph > 5) { ctx.fillRect(x - px, y, px * 3, px); ctx.fillRect(x, y - px, px, px * 3); }
  }

  if (e.rain) {
    // Slow falling code, just a few dots.
    for (let i = 0; i < 26; i++) {
      const x = Math.round(((i * 0.618 * W) % W) / (px * 2)) * px * 2;
      const fall = ((S.time * (14 + (i % 5) * 6) + i * 37) % (horizon + 40)) - 20;
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = alpha(P.accent, 0.5 - k * 0.12);
        ctx.fillRect(x, Math.round((fall - k * px * 3) / px) * px, px, px * 2);
      }
    }
  }

  const cx = W / 2 + drift * 2;
  const u = G.unit;
  if (e.sky === 'sun') pixelDisc(ctx, cx, horizon - u * 0.01, u * 0.13, P.lineDeep, () => true, horizon);
  if (e.sky === 'scan') pixelDisc(ctx, cx, horizon - u * 0.03, u * 0.12, P.accent, (row) => ((row % 3) + 3) % 3 !== 2, horizon);
  if (e.sky === 'moon') pixelDisc(ctx, cx + u * 0.2, horizon - H * 0.18, u * 0.06, P.accent);
  if (e.sky === 'planet') {
    const py = horizon - H * 0.17;
    const pr = u * 0.08;
    // Back half of the ring, planet, front half of the ring.
    ring(ctx, cx - u * 0.16, py, pr * 2, pr * 0.5, P.line, true);
    pixelDisc(ctx, cx - u * 0.16, py, pr, P.accent);
    ring(ctx, cx - u * 0.16, py, pr * 2, pr * 0.5, P.line, false);
  }

  // One stepped ridge, the page colour with a frame-coloured edge.
  const step = (W + 120) / (e.ridge.length - 1);
  const top = H * 0.09;
  const off = -S.cam * G.laneW * 0.2;
  for (let k = 0; k < e.ridge.length - 1; k++) {
    const x0 = Math.round((-60 + k * step + off) / px) * px;
    const x1 = Math.round((-60 + (k + 1) * step + off) / px) * px;
    const y = Math.round((horizon - e.ridge[k] * top) / (px * 2)) * px * 2;
    ctx.fillStyle = P.bg;
    ctx.fillRect(x0, y, x1 - x0, horizon - y);
    ctx.fillStyle = P.rule;
    ctx.fillRect(x0, y, x1 - x0, px);
    const yn = Math.round((horizon - e.ridge[k + 1] * top) / (px * 2)) * px * 2;
    ctx.fillRect(x1 - px, Math.min(y, yn), px, Math.abs(yn - y) + px);
  }
}
function ring(ctx, cx, cy, rx, ry, color, back) {
  const px = G.px * 2;
  ctx.fillStyle = color;
  for (let a = 0; a < Math.PI * 2; a += 0.05) {
    const s = Math.sin(a);
    if ((s < 0) !== back) continue;
    ctx.fillRect(Math.round((cx + Math.cos(a) * rx) / px) * px, Math.round((cy + s * ry) / px) * px, px, G.px);
  }
}

function drawRoad(ctx) {
  const { W, H, horizon, laneW } = G;
  ctx.fillStyle = P.bg;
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
  for (const s of segs) {
    if (s.par) { ctx.fillStyle = P.bg2; ctx.fillRect(0, s.yf, W, s.yn - s.yf + 1); }
  }
  for (const s of segs) {
    const cf = xAt(0, s.pf);
    const cn = xAt(0, s.pn);
    quad(ctx, cf, s.yf, laneW * 1.5 * s.pf, cn, s.yn + 1, laneW * 1.5 * s.pn, P.deep);
    // Road edges in the frame colour, lane dashes in the quiet rule colour.
    for (const edge of [-1.5, 1.5]) {
      quad(ctx, xAt(edge, s.pf), s.yf, Math.max(1, laneW * 0.035 * s.pf), xAt(edge, s.pn), s.yn + 1, Math.max(1, laneW * 0.035 * s.pn), P.line);
    }
    if (s.par === 0) {
      for (const l of [-0.5, 0.5]) {
        quad(ctx, xAt(l, s.pf), s.yf, Math.max(0.5, laneW * 0.022 * s.pf), xAt(l, s.pn), s.yn, Math.max(0.5, laneW * 0.022 * s.pn), P.rule);
      }
    }
  }
  ctx.fillStyle = P.rule;
  ctx.fillRect(0, horizon, W, G.px);
}

function drawFire(ctx) {
  if (S.fire.length < 2) return;
  const colors = [P.bright, P.line, P.accent, P.hi];
  for (const wheel of [-0.3, 0.3]) {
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

  // The car is an <img>, so its own SVG animation keeps running.
  const cx = xAt(S.carLane, 1);
  const tilt = (S.lane - S.carLane) * 9;
  const jig = S.speed > 1 ? Math.sin(S.time * 40) * 0.6 : 0;
  const left = cx - G.carW / 2 + ox;
  const top = G.playerY - G.carH * (80 / 104) + jig + oy;
  car.style.transform = `translate(${left}px, ${top}px) rotate(${tilt}deg)`;

  const box = { x: left + G.carW * 0.15, y: top + G.carH * 0.08, w: G.carW * 0.7, h: G.carH * 0.68 };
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

  let flash = 0;
  if (S.warp) {
    const t = S.warp.t;
    flash = t < 0.9 ? Math.max(0, (t - 0.6) / 0.3) : Math.max(0, 1 - (t - 0.9) / 0.7);
    if (reduceMotion) flash *= 0.5;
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
  else if ((k === ' ' || k === 'Enter') && (S.mode === 'title' || S.mode === 'over')) { ev.preventDefault(); start(); }
  else if ((k === ' ' || k === 'Enter') && S.mode === 'paused') { ev.preventDefault(); togglePause(); }
});

let touch = null;
stage.addEventListener('pointerdown', (ev) => {
  if (ev.target.closest('button')) return;
  touch = { x: ev.clientX, y: ev.clientY };
});
stage.addEventListener('pointerup', (ev) => {
  if (!touch || ev.target.closest('button')) { touch = null; return; }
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
$('againBtn').addEventListener('click', start);
$('resumeBtn').addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play') togglePause(); });

// ---------- Boot ----------
resize();
setEra(0);
fillScenery();
if (best) $('bestTitle').textContent = `best ${best}`;
$('startBtn').focus();
requestAnimationFrame(frame);
