// Back to the Road: a three-lane runner for the pixel time machine.
// Grab power cells to wind the speedometer up to 88 MPH, then the car jumps to the next
// year (1985 → 1955 → 1885 → 1085 → 1985 …), each faster than the last.

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const world = $('world');
const fx = $('fx');
const car = $('car');
const wctx = world.getContext('2d');
const fctx = fx.getContext('2d');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Pixel sprites ----------
function sprite(rows, pal) {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d');
  rows.forEach((row, y) => {
    [...row].forEach((ch, i) => {
      if (pal[ch]) {
        x.fillStyle = pal[ch];
        x.fillRect(i, y, 1, 1);
      }
    });
  });
  return c;
}

const K = '#1c1820';
const SPR = {
  cell: { w: 0.3, img: sprite([
    '..kkk..',
    '.kGGGk.',
    'kkkkkkk',
    'kYYWYYk',
    'kYWWYYk',
    'kYYWYYk',
    'kYYYYYk',
    'kYYWYYk',
    'kYWWYYk',
    'kkkkkkk',
    '.kGGGk.',
    '..kkk..',
  ], { k: K, G: '#8a92a0', Y: '#b6ff3c', W: '#f4ffd8' }) },

  // 1985
  cone: { w: 0.55, img: sprite([
    '.....o.....',
    '....ooo....',
    '....ooO....',
    '...wwwww...',
    '...ooooO...',
    '..oooooOO..',
    '..wwwwwww..',
    '..wwwwwww..',
    '.ooooooOOO.',
    '.ooooooOOO.',
    'kkkkkkkkkkk',
    'kkkkkkkkkkk',
  ], { o: '#ff7a2e', O: '#c94f1a', w: '#f4f1e8', k: K }) },
  barrel: { w: 0.58, img: sprite([
    '.rrrrrrrr.',
    'rlbbbbbbBr',
    'rlbbbbbbBr',
    'rrrrrrrrrr',
    'rlbbbbbbBr',
    'rlbyybbbBr',
    'rlbyybbbBr',
    'rlbbbbbbBr',
    'rrrrrrrrrr',
    'rlbbbbbbBr',
    'rlbbbbbbBr',
    '.rrrrrrrr.',
  ], { r: '#c9d3dd', b: '#3a6ea5', B: '#244a75', l: '#7fb0e0', y: '#ffcc4d' }) },
  barricade: { w: 0.9, img: sprite([
    '.r............r.',
    '.k............k.',
    'yykkyykkyykkyykk',
    'yykkyykkyykkyykk',
    'kyykkyykkyykkyyk',
    'kyykkyykkyykkyyk',
    '.k............k.',
    '.k............k.',
    '.k............k.',
    'kkk..........kkk',
  ], { r: '#ff3a3a', y: '#ffd23f', k: K }) },

  // 1955
  hydrant: { w: 0.48, img: sprite([
    '...rrrr...',
    '..rRRRRr..',
    '...rrrr...',
    '..rrwrrR..',
    'yrrrwrrRRy',
    'yrrrrrrRRy',
    '..rrrrrR..',
    '..rrwrrR..',
    '..rrrrrR..',
    '..rrrrrR..',
    '.rrrrrrRR.',
    '.kkkkkkkk.',
  ], { r: '#d8392b', R: '#9e2219', y: '#ffd166', w: '#ff8a7a', k: K }) },
  mailbox: { w: 0.5, img: sprite([
    '.bbbbbb...',
    'bbbbbbbBr.',
    'bbbbbbbBrr',
    'bwwwwwbBr.',
    'bbbbbbbBr.',
    '.bbbbbB...',
    '...kk.....',
    '...kk.....',
    '...kk.....',
    '...kk.....',
    '...kk.....',
    '..kkkk....',
  ], { b: '#3d6fb5', B: '#2a4f85', w: '#f2f2f2', r: '#e04848', k: '#4a3a30' }) },
  fence: { w: 0.92, img: sprite([
    '.w...w...w...w..',
    'www.www.www.www.',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'www.www.www.www.',
    'www.www.www.www.',
    'wwwwwwwwwwwwwwww',
    'wwwwwwwwwwwwwwww',
    'www.www.www.www.',
    'ggg.ggg.ggg.ggg.',
  ], { w: '#f7f4ea', g: '#3d7a3a' }) },

  // 1885
  cactus: { w: 0.58, img: sprite([
    '.....gg.....',
    '....glgG....',
    '....glgG....',
    '.g..glgG....',
    'glG.glgG..g.',
    'glG.glgG.glG',
    'glGgglgG.glG',
    '.gglglgGgglG',
    '...glglgGgG.',
    '....glgGG...',
    '....glgG....',
    '....glgG....',
    '....glgG....',
    '...kkkkkk...',
  ], { g: '#3f8f4a', G: '#2a6334', l: '#6cc06f', k: '#7a5030' }) },
  wbarrel: { w: 0.55, img: sprite([
    '.mmmmmmmm.',
    'mhwwwwwwWm',
    'hwwwwwwwWW',
    'mmmmmmmmmm',
    'hwwwwwwwWW',
    'hwwwwwwwWW',
    'hwwwwwwwWW',
    'mmmmmmmmmm',
    'hwwwwwwwWW',
    'mhwwwwwwWm',
    '.mmmmmmmm.',
  ], { w: '#9a5a2e', W: '#6a3a1c', h: '#c8854a', m: '#3b3b40' }) },
  tumble: { w: 0.62, img: sprite([
    '...tTtTt....',
    '.tT.t.T.tT..',
    'tT.TtTt.T.t.',
    't.tT.T.tT.Tt',
    'T.t.TtT.t.tT',
    'tT.tT.T.tT.t',
    '.tT.t.T.tT.t',
    '..tTtTtTtT..',
  ], { t: '#c39a5a', T: '#7a5a2e' }) },

  // 1085
  jar: { w: 0.52, img: sprite([
    '...kkkk...',
    '...wbbw...',
    '..wwwwww..',
    '.wbbwwbbw.',
    'wbwwbbwwbw',
    'wbbwwwwbbw',
    'wwbbwwbbww',
    'wbwwbbwwbw',
    '.wwbwwbww.',
    '..wwbbww..',
    '...kkkk...',
  ], { w: '#eef2f6', b: '#2f5fa8', k: '#3a3a44' }) },
  lantern: { w: 0.5, img: sprite([
    '....y....',
    '..yyyyy..',
    '.rrrrrrr.',
    'rryrrryrr',
    'rrrrrrrrr',
    'rryrrryrr',
    'rrrrrrrrr',
    '.rrrrrrr.',
    '..yyyyy..',
    '....k....',
    '....k....',
    '....k....',
    '....k....',
    '..kkkkk..',
  ], { r: '#c8302a', y: '#f2c14e', k: '#3a2a22' }) },
  cart: { w: 0.92, img: sprite([
    'wwwwwwwwwwwwwwww',
    'WhhhhhhhhhhhhhhW',
    'W..............W',
    'WwwwwwwwwwwwwwwW',
    '.W............W.',
    '.kkk........kkk.',
    'kk.kk......kk.kk',
    'k.k.k......k.k.k',
    'kk.kk......kk.kk',
    '.kkk........kkk.',
  ], { w: '#8a5a32', W: '#5e3a1e', h: '#b07a48', k: '#2a1f1a' }) },

  // Roadside scenery
  palm: { w: 1.2, img: sprite([
    '..pp....pp....',
    '.p..pp.pp..pp.',
    'p....pppp....p',
    '...pp.tt.pp...',
    '..p...t...p...',
    '......t.......',
    '......tt......',
    '.......t......',
    '.......t......',
    '.......t......',
    '......tt......',
    '......t.......',
    '......t.......',
    '......t.......',
    '.....ttt......',
  ], { p: '#ff3fa4', t: '#5a2a7a' }) },
  tree: { w: 1.1, img: sprite([
    '...gggggg...',
    '..gglgggggg.',
    '.gglggggggGg',
    'gglggggggggG',
    'gggggggggGGG',
    'ggggggggGGGG',
    '.gggggggGGG.',
    '..ggGGGGGG..',
    '.....tt.....',
    '.....tt.....',
    '.....tt.....',
    '....tttt....',
  ], { g: '#3f9a4a', G: '#2c7238', l: '#7fd27a', t: '#6b4528' }) },
  bigCactus: { w: 0.9, img: null },
  pagoda: { w: 1.2, img: sprite([
    '......rr......',
    '.....kkkk.....',
    '..kkkkkkkkkk..',
    'kk..........kk',
    '...rrrrrrrr...',
    '...ryyrryyr...',
    '..kkkkkkkkkk..',
    'kk..........kk',
    '...rrrrrrrr...',
    '...ryyrryyr...',
    '..kkkkkkkkkk..',
    'kk..........kk',
    '...rrrrrrrr...',
    '...rrr..rrr...',
    '..ssssssssss..',
  ], { r: '#b33a2c', y: '#f2c14e', k: '#2f4a46', s: '#8a8276' }) },
};
SPR.bigCactus.img = SPR.cactus.img;

// ---------- Eras ----------
const ERAS = [
  {
    year: 1985, name: 'ARCADE',
    sky: ['#14082a', '#5a1a6e', '#ff4f8b'], sun: ['#ffe066', '#ff3fa4'], sunUp: 0.05, sunR: 0.2, stripes: true,
    mount: ['#2a0f45', '#45206b'], ground: ['#120822', '#180b2c'], road: ['#221c36', '#28213f'],
    rumble: ['#ff3fa4', '#2de2e6'], line: '#2de2e6', haze: 'rgba(255,79,139,0.35)', grid: '#ff3fa4',
    obstacles: ['cone', 'barrel', 'barricade'], scenery: 'palm', page: '#12091f', jag: 0.4,
  },
  {
    year: 1955, name: 'ATOMIC AGE',
    sky: ['#4ea7f5', '#9fd6ff', '#e6f6ff'], sun: ['#fffbe0', '#fff1a8'], sunUp: 0.22, sunR: 0.08, clouds: true,
    mount: ['#5c9e64', '#79b874'], ground: ['#7cc25e', '#86cc66'], road: ['#55555f', '#5c5c66'],
    rumble: ['#f4f4f4', '#d94040'], line: '#f7f2e0', haze: 'rgba(255,255,255,0.35)',
    obstacles: ['hydrant', 'mailbox', 'fence'], scenery: 'tree', page: '#2b4a6b', jag: 0.2,
  },
  {
    year: 1885, name: 'OLD WEST',
    sky: ['#e0683a', '#f6a85a', '#ffe0a8'], sun: ['#fff3d0', '#ffd98a'], sunUp: 0.08, sunR: 0.14,
    mount: ['#a2482a', '#c4673a'], ground: ['#d49a55', '#dba35e'], road: ['#9e6c3c', '#a57342'],
    rumble: ['#80522a', '#9e6c3c'], line: '#c9925a', haze: 'rgba(255,220,160,0.35)', mesa: true,
    obstacles: ['cactus', 'wbarrel', 'tumble'], scenery: 'bigCactus', page: '#4a2414', jag: 0.1,
  },
  {
    year: 1085, name: '宋 SONG DYNASTY',
    sky: ['#aebdb2', '#dfe3d2', '#f3ecdb'], sun: ['#d8463a', '#c23a30'], sunUp: 0.17, sunR: 0.07,
    mount: ['#56706a', '#86a092'], ground: ['#6f8d5e', '#779666'], road: ['#8a8276', '#918a7e'],
    rumble: ['#5e574d', '#9d9588'], line: '#c2b8a4', haze: 'rgba(243,236,219,0.55)',
    obstacles: ['jar', 'lantern', 'cart'], scenery: 'pagoda', page: '#2a3430', jag: 1,
  },
];

// Mountain ridges, two layers per era, from a seeded generator so they stay put.
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
for (const [i, era] of ERAS.entries()) {
  era.ridges = [0, 1].map((layer) => {
    const r = rng(era.year * 7 + layer * 131);
    const n = 18 + layer * 6;
    const pts = [];
    for (let k = 0; k < n; k++) {
      const base = 0.35 + r() * 0.65;
      const spike = r() < era.jag * 0.5 ? 1 + r() * 0.8 : 1;
      pts.push(base * spike * (layer ? 0.55 : 1));
    }
    if (era.mesa) for (let k = 0; k < n; k++) pts[k] = r() < 0.5 ? pts[k] * 0.4 : Math.max(0.7, pts[k]);
    return pts;
  });
  era.index = i;
}

// ---------- Geometry ----------
const KZ = 5; // perspective depth constant
const ZMAX = 60;
const SPAWN_Z = 58;
const SEG = 2.5;
const G = { W: 0, H: 0, dpr: 1, horizon: 0, playerY: 0, laneW: 0, carW: 0, carH: 0 };

function resize() {
  const r = stage.getBoundingClientRect();
  G.W = r.width;
  G.H = r.height;
  G.dpr = Math.min(window.devicePixelRatio || 1, 2);
  for (const c of [world, fx]) {
    c.width = Math.round(G.W * G.dpr);
    c.height = Math.round(G.H * G.dpr);
  }
  G.horizon = G.H * 0.37;
  G.playerY = G.H * 0.86;
  // Lanes size off the height on wide screens, so a laptop gets a wider world (more
  // roadside) rather than a giant road; on a phone the road still fills the width.
  G.laneW = Math.min((G.W * 0.8) / 3, G.H * 0.24);
  G.sideLanes = G.W / 2 / G.laneW; // lane widths from the centre to the screen edge, up close
  G.unit = Math.min(G.W, G.H * 0.64); // size reference for the sun and clouds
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
  cell: (m) => { tone(620 + m * 7, 0.07, 'square', 0.045); tone(930 + m * 7, 0.09, 'square', 0.04, 0, 0.05); },
  lane: () => tone(260, 0.06, 'triangle', 0.035, 420),
  hit: () => { noise(0.4, 0.35, 0, 700); tone(200, 0.35, 'sawtooth', 0.07, 45); },
  warp: () => {
    tone(110, 0.9, 'sawtooth', 0.05, 1800);
    tone(55, 0.9, 'square', 0.04, 900);
    noise(1.1, 0.4, 0.85, 2500);
    tone(1400, 0.6, 'triangle', 0.05, 200, 0.9);
  },
  start: () => { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.1, 'square', 0.045, 0, i * 0.08)); },
  over: () => { [523, 415, 330, 220].forEach((f, i) => tone(f, 0.18, 'square', 0.05, 0, i * 0.14)); },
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
function setEraLook() {
  const e = era();
  $('year').textContent = e.year;
  document.documentElement.style.setProperty('--page', e.page);
}
function banner() {
  const b = $('banner');
  $('bannerYear').textContent = era().year;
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
  // Bands of roadside scenery, out to where the far distance reaches the screen edge.
  const reach = Math.max(2.7, G.sideLanes * 2.4);
  for (const side of [-1, 1]) {
    for (let off = 2.15, band = 0; off < reach; off += 1.6, band++) {
      if (Math.random() < (band ? 0.45 : 0.7)) {
        S.objs.push({ kind: 'scen', lane: side * (off + Math.random() * 0.5), z: z + Math.random() * 2, spr: era().scenery });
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
    mode: 'play', era: 0, jumps: 0, mph: 0, cells: 0, score: 0, lives: 3, invuln: 0, lane: 0,
    objs: [], fire: [], parts: [], spawnAcc: -6, scenAcc: 0, warp: null, shake: 0, hitFlash: 0,
  });
  car.classList.remove('blink', 'charged');
  fillScenery();
  setEraLook();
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
  S.era = (S.era + 1) % ERAS.length;
  S.jumps += 1;
  S.mph = 0;
  S.score += 500;
  S.objs = [];
  S.spawnAcc = -14;
  fillScenery();
  setEraLook();
  banner();
}

// ---------- Particles ----------
function burst(x, y, colors, n, power = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (60 + Math.random() * 160) * power;
    S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60 * power, life: 0.5 + Math.random() * 0.4, c: pick(colors), s: 2 + Math.random() * 3 });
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
  if (S.mode === 'paused' || S.mode === 'over') base = S.mode === 'over' ? 3 : 0;
  S.speed = base * boost;
  const dz = S.speed * dt;
  S.dist += dz;

  // Car follows its lane, the camera follows the car a little.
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
        burst(carX, G.playerY - G.carH * 0.55, ['#b6ff3c', '#f4ffd8', '#2de2e6'], 8, 0.7);
        if (S.mph >= 88 && !S.warp) startWarp();
      } else if (o.kind === 'obs' && o.z < 0.55 && o.z > -0.45 && S.invuln <= 0 && !S.warp) {
        o.gone = true;
        S.lives -= 1;
        S.invuln = 1.6;
        S.shake = reduceMotion ? 0 : 0.35;
        S.hitFlash = 0.35;
        sfx.hit();
        burst(carX, G.playerY - G.carH * 0.3, ['#ff7a2e', '#ffcc4d', '#f4f1e8', '#888'], 22, 1.2);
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
    if (t > 0.2 && t < 1.35) {
      S.fire.push({ z: 0.15, x: S.carLane, born: S.time });
    }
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

function drawSky(ctx, e) {
  const { W, H, horizon } = G;
  const g = ctx.createLinearGradient(0, 0, 0, horizon);
  g.addColorStop(0, e.sky[0]);
  g.addColorStop(0.6, e.sky[1]);
  g.addColorStop(1, e.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, horizon + 1);

  // Sun (the 1985 one is sliced, synth style).
  const sx = W / 2 - S.cam * G.laneW * 0.08;
  const sy = horizon - H * e.sunUp;
  const sr = G.unit * e.sunR;
  ctx.save();
  if (e.stripes) {
    ctx.beginPath();
    ctx.rect(0, 0, W, sy);
    for (let i = 0; i < 7; i++) {
      const y0 = sy + i * sr * 0.16;
      ctx.rect(0, y0, W, sr * 0.16 - (i + 1) * sr * 0.018);
    }
    ctx.clip();
  }
  const sg = ctx.createLinearGradient(0, sy - sr, 0, sy + sr);
  sg.addColorStop(0, e.sun[0]);
  sg.addColorStop(1, e.sun[1]);
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (e.clouds) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0, n = Math.ceil((W / G.unit) * 3); i < n; i++) {
      const cw = G.unit * (0.16 + (i % 2) * 0.08);
      const cx = ((i * 0.31 * W + S.time * (6 + i * 3)) % (W + cw)) - cw;
      const cy = H * (0.06 + (i % 4) * 0.05);
      const u = Math.max(2, Math.round(cw / 10));
      ctx.fillRect(cx, cy, cw, u * 2);
      ctx.fillRect(cx + u * 2, cy - u, cw - u * 5, u);
      ctx.fillRect(cx + u * 3, cy - u * 2, cw * 0.35, u);
    }
  }

  // Ridges, far layer then near, with a little parallax.
  e.ridges.forEach((pts, layer) => {
    const off = -S.cam * G.laneW * (layer ? 0.3 : 0.15);
    const top = H * (layer ? 0.06 : 0.1);
    ctx.fillStyle = e.mount[layer];
    ctx.beginPath();
    ctx.moveTo(-60, horizon + 1);
    const step = (W + 120) / (pts.length - 1);
    pts.forEach((h, k) => {
      const x = -60 + k * step + off;
      const y = horizon - h * top;
      if (e.mesa) { ctx.lineTo(x - step * 0.3, y); ctx.lineTo(x + step * 0.3, y); }
      else ctx.lineTo(x, y);
    });
    ctx.lineTo(W + 60, horizon + 1);
    ctx.closePath();
    ctx.fill();
  });

  const hz = ctx.createLinearGradient(0, horizon - H * 0.05, 0, horizon + H * 0.04);
  hz.addColorStop(0, 'rgba(0,0,0,0)');
  hz.addColorStop(0.55, e.haze);
  hz.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hz;
  ctx.fillRect(0, horizon - H * 0.05, W, H * 0.09);
}

function drawRoad(ctx, e) {
  const { W, H, horizon, laneW } = G;
  ctx.fillStyle = e.ground[0];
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

  // Ground stripes (and the 1985 grid) first, then the road over them.
  for (const s of segs) {
    ctx.fillStyle = e.ground[s.par];
    ctx.fillRect(0, s.yf, W, s.yn - s.yf + 1);
    if (e.grid) {
      ctx.fillStyle = 'rgba(255,63,164,0.55)';
      ctx.fillRect(0, s.yn, W, Math.max(1, 2 * s.pn));
    }
  }
  if (e.grid) {
    ctx.strokeStyle = 'rgba(255,63,164,0.45)';
    ctx.lineWidth = 1.5;
    const pb = (H - horizon) / (G.playerY - horizon);
    ctx.beginPath();
    for (let k = 2; k <= Math.ceil(G.sideLanes / 0.9) + 3; k++) {
      for (const sd of [-1, 1]) {
        ctx.moveTo(xAt(0, 0), horizon);
        ctx.lineTo(xAt(sd * k * 0.9, pb), H);
      }
    }
    ctx.stroke();
  }
  for (const s of segs) {
    const cf = xAt(0, s.pf);
    const cn = xAt(0, s.pn);
    quad(ctx, cf, s.yf, laneW * 1.64 * s.pf, cn, s.yn + 1, laneW * 1.64 * s.pn, e.rumble[s.par]);
    quad(ctx, cf, s.yf, laneW * 1.5 * s.pf, cn, s.yn + 1, laneW * 1.5 * s.pn, e.road[s.par]);
    if (s.par === 0) {
      for (const l of [-0.5, 0.5]) {
        quad(ctx, xAt(l, s.pf), s.yf, Math.max(0.5, laneW * 0.025 * s.pf), xAt(l, s.pn), s.yn, Math.max(0.5, laneW * 0.025 * s.pn), e.line);
      }
    }
  }
}

function drawFire(ctx) {
  if (S.fire.length < 2) return;
  const colors = ['#fff1a0', '#ffcc4d', '#ff7a2e', '#ff4020'];
  for (const wheel of [-0.3, 0.3]) {
    for (let i = 1; i < S.fire.length; i++) {
      const a = S.fire[i - 1];
      const b = S.fire[i];
      if (Math.abs(a.z - b.z) > 2) continue;
      const pa = proj(a.z);
      const pb = proj(b.z);
      const fade = Math.min(1, 3 - (S.time - b.born));
      ctx.globalAlpha = Math.max(0, fade) * 0.45;
      quad(ctx, xAt(a.x + wheel, pa), yAt(pa), G.laneW * 0.12 * pa, xAt(b.x + wheel, pb), yAt(pb), G.laneW * 0.12 * pb, '#ff5a1a');
      ctx.globalAlpha = Math.max(0, fade);
      quad(ctx, xAt(a.x + wheel, pa), yAt(pa), G.laneW * 0.05 * pa, xAt(b.x + wheel, pb), yAt(pb), G.laneW * 0.05 * pb, pick(colors));
    }
  }
  ctx.globalAlpha = 1;
}

function drawObj(ctx, o) {
  const p = proj(o.z);
  const x = xAt(o.lane, p);
  const y = yAt(p);
  const fade = Math.min(1, (ZMAX - o.z) / 10);
  ctx.globalAlpha = Math.max(0, fade);
  if (o.kind === 'cell') {
    const bob = (0.22 + 0.07 * Math.sin(S.time * 6 + o.z)) * G.laneW * p;
    const r = G.laneW * 0.3 * p;
    const g = ctx.createRadialGradient(x, y - bob - r * 0.6, 0, x, y - bob - r * 0.6, r * 1.3);
    g.addColorStop(0, 'rgba(198,255,90,0.55)');
    g.addColorStop(1, 'rgba(198,255,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r * 1.4, y - bob - r * 2, r * 2.8, r * 2.8);
    blit(ctx, SPR.cell, x, y - bob, p);
  } else {
    const def = SPR[o.spr];
    const w = G.laneW * p * def.w;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.55, Math.max(1, w * 0.1), 0, 0, Math.PI * 2);
    ctx.fill();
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
  const n = Math.floor(amount * 7);
  for (let i = 0; i < n; i++) {
    let x = box.x + Math.random() * box.w;
    let y = box.y + Math.random() * box.h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (Math.random() - 0.5) * box.w * 0.25;
      y += (Math.random() - 0.5) * box.h * 0.25;
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(55,183,220,0.5)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#eaffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function render() {
  const e = era();
  const { W, H, dpr } = G;
  const sh = S.shake > 0 ? S.shake * 18 : 0;
  const ox = sh ? (Math.random() - 0.5) * sh : 0;
  const oy = sh ? (Math.random() - 0.5) * sh : 0;

  for (const c of [wctx, fctx]) {
    c.setTransform(dpr, 0, 0, dpr, ox * dpr, oy * dpr);
    c.imageSmoothingEnabled = false;
  }
  fctx.clearRect(-20, -20, W + 40, H + 40);

  drawSky(wctx, e);
  drawRoad(wctx, e);
  drawFire(wctx);

  const sorted = [...S.objs].sort((a, b) => b.z - a.z);
  for (const o of sorted) drawObj(o.z < -0.15 ? fctx : wctx, o);

  // The car (an <img>, so its own SVG animation keeps running).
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

  // Warp streaks from the vanishing point.
  if (S.warp && S.warp.t < 1.3) {
    const k = S.warp.t < 0.9 ? S.warp.t / 0.9 : 1 - (S.warp.t - 0.9) / 0.4;
    fctx.strokeStyle = `rgba(234,255,255,${0.5 * k})`;
    fctx.lineWidth = 2;
    fctx.beginPath();
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const r1 = 40 + Math.random() * W * 0.4;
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

  // Flashes: the jump's white-out and the red of a dent.
  let flash = 0;
  if (S.warp) {
    const t = S.warp.t;
    flash = t < 0.9 ? Math.max(0, (t - 0.6) / 0.3) : Math.max(0, 1 - (t - 0.9) / 0.7);
    if (reduceMotion) flash *= 0.5;
  }
  if (flash > 0) {
    fctx.fillStyle = `rgba(245,252,255,${flash})`;
    fctx.fillRect(-20, -20, W + 40, H + 40);
  }
  if (S.hitFlash > 0) {
    fctx.fillStyle = `rgba(255,40,40,${S.hitFlash * 0.6})`;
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
  $('muteBtn').textContent = muted ? 'SND OFF' : 'SND ON';
}
$('muteBtn').addEventListener('click', toggleMute);
$('startBtn').addEventListener('click', start);
$('againBtn').addEventListener('click', start);
$('resumeBtn').addEventListener('click', togglePause);
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play') togglePause(); });

// ---------- Boot ----------
resize();
fillScenery();
setEraLook();
if (best) $('bestTitle').textContent = `BEST ${best}`;
$('startBtn').focus();
requestAnimationFrame(frame);
