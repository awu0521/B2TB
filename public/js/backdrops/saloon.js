// 1885: a standoff on main street at sundown. Two cowboy bots trade shots across the dust from
// behind their cover, one ducking while the other fires, and a third leans out of the saloon's
// upstairs window to join in. Behind them: the saloon and its batwing doors, the bank, the water
// tower and the telegraph line, a low sun sinking behind the mesas. A tumbleweed rolls through.
import { sprite, stamp, rect, random } from './pixels.js';

const STREET = 16; // rows of street in front of the boardwalk
const BOOST = 1.45; // how much stronger than faint the town is drawn: it is the era's showpiece
const LOOP = 8;    // seconds in one round of the shootout
const START = 0.4; // where t = 0 falls in the round: a shot just fired, its bullet in the air

// The era's cowboy bot (assets/cowboy-bot.webp) in miniature: hat, television head, antenna,
// bandana, and a six-shooter held out to the right. Behind cover only the top of it shows.
const BOT = [
  '.......hhhh..aa....',
  '......hhhhhh..a....',
  '..h...HHHHHH..a.h..',
  '..hhhhhhhhhhhhhhh..',
  '....oooooooooo.....',
  '....ossssssssok....',
  '....oseesseesok....',
  '....ossssssssok....',
  '....osssmmsssok....',
  '....ossssssssok....',
  '....oooooooooo.....',
  '........gg.........',
  '.....brrrrrrb......',
  '....bbbbrrbbbbboggg',
  '....bbbbbbbbb...g..',
  '....oyyyyyyyy......',
  '.....bbbbbbbb......',
  '.....bbbbbbbb......',
  '......ll..ll.......',
  '......ll..ll.......',
  '.....lll..lll......',
];
const GUN = [19, 13];       // the muzzle, just past the barrel's end
const RISE = [4, 9, 15];    // rows of bot above its cover: ducked, peeking, up and aiming

// The bot as it shows over cover `deep` rows tall: what is below the cover's foot cut off,
// and the gun hand kept in behind it until the bot is up to fire.
const cut = new Map();
function botOver(up, deep) {
  const key = `${up}/${deep}`;
  if (!cut.has(key)) {
    const rows = BOT.slice(0, RISE[up] + deep);
    cut.set(key, sprite(up === 2 ? rows : rows.map((row) => row.slice(0, 15).padEnd(row.length, '.'))));
  }
  return cut.get(key);
}

const BARREL = sprite([
  '..ccccccc..',
  '.cbbcbbcbc.',
  'rrrrrrrrrrr',
  'cbbcbbbcbbc',
  'cbbcbbbcbbc',
  'cbbcbbbcbbc',
  'rrrrrrrrrrr',
  'cbbcbbbcbbc',
  'cbbcbbbcbbc',
  'cbbcbbbcbbc',
  'rrrrrrrrrrr',
  '.cbbcbbcbc.',
  '..ccccccc..',
]);
const CRATE = sprite([
  'rrrrrrrrrrrrrr',
  'rcbbbbbbbbbbcr',
  'rbcbbbbbbbbcbr',
  'rbbcbbbbbbcbbr',
  'rbbbcbbbbcbbbr',
  'rbbbbcbbcbbbbr',
  'rbbbbbccbbbbbr',
  'rbbbbcbbcbbbbr',
  'rbbbcbbbbcbbbr',
  'rbbcbbbbbbcbbr',
  'rbcbbbbbbbbcbr',
  'rcbbbbbbbbbbcr',
  'rrrrrrrrrrrrrr',
]);

const SAGUARO = sprite([
  '....xx....',
  '...xxxx...',
  '...xxxx...',
  '...xxxx...',
  'x..xxxx...',
  'x..xxxx..x',
  'x..xxxx..x',
  'xx.xxxx..x',
  '.xxxxxx.xx',
  '..xxxxxxx.',
  '...xxxx...',
  '...xxxx...',
  '...xxxx...',
  '...xxxx...',
  '...xxxx...',
  '...xxxx...',
]);
const PRICKLY = sprite([
  '.xx....',
  'xxxx.xx',
  'xxxxxxx',
  '.xxxxx.',
  '..xxx..',
  '..xxx..',
]);
const TUMBLEWEED = [
  sprite(['..x.x..', '.x.x.x.', 'x.xxx.x', '.xx.xx.', 'x.xxx.x', '.x.x.x.', '..x.x..']),
  sprite(['...x...', '.xx.xx.', '.x.x.x.', 'xxx.xxx', '.x.x.x.', '.xx.xx.', '...x...']),
];
const BUZZARD = [
  sprite(['x.......x', '.xx...xx.', '...xxx...']),
  sprite(['.........', 'xxxx.xxxx', '...xxx...']),
];

// Shop signs, in a 3×5 pixel font, drawn at double size.
const FONT = {
  S: ['xxx', 'x..', 'xxx', '..x', 'xxx'],
  A: ['xxx', 'x.x', 'xxx', 'x.x', 'x.x'],
  L: ['x..', 'x..', 'x..', 'x..', 'xxx'],
  O: ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  N: ['x..x', 'xx.x', 'x.xx', 'x..x', 'x..x'],
  B: ['xx.', 'x.x', 'xxx', 'x.x', 'xx.'],
  K: ['x.x', 'x.x', 'xx.', 'x.x', 'x.x'],
  J: ['..x', '..x', '..x', 'x.x', 'xxx'],
  I: ['xxx', '.x.', '.x.', '.x.', 'xxx'],
};
const LETTER = 2; // art pixels to a font pixel
const textWidth = (word) => [...word].reduce((sum, c) => sum + (FONT[c][0].length + 1) * LETTER, -LETTER);
function lettering(ctx, word, cx, y, fill) {
  let x = cx - Math.floor(textWidth(word) / 2);
  for (const c of word) {
    FONT[c].forEach((row, j) => {
      for (let i = 0; i < row.length; i++) {
        if (row[i] === 'x') rect(ctx, x + i * LETTER, y + j * LETTER, LETTER, LETTER, fill);
      }
    });
    x += (FONT[c][0].length + 1) * LETTER;
  }
}

// A palette colour mixed into the background: opaque, so near things hide far ones, yet faint.
const rgb = (colour) => {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(colour);
  return hex ? hex.slice(1).map((part) => parseInt(part, 16)) : (colour.match(/[\d.]+/g) ?? [0, 0, 0]).map(Number);
};
const mixer = (bg) => {
  const base = rgb(bg);
  return (colour, k) => {
    const [r, g, b] = rgb(colour).map((c, i) => Math.round(base[i] + (c - base[i]) * k));
    return `rgb(${r}, ${g}, ${b})`;
  };
};

// How far up a bot behind cover stands at round time `u`: 0 ducked, 1 peeking, 2 up and aiming.
function stance(u, from, to) {
  if (u >= from + 0.2 && u < to - 0.2) return 2;
  if (u >= from && u < to) return 1;
  return 0;
}

const SW = 88; // the saloon's width
const BANK_W = 52;

export default () => {
  let w = 0;
  let h = 0;
  let L = null; // the layout, made in resize()

  function resize(nw, nh) {
    w = nw;
    h = nh;
    const rand = random(1885);
    // The town stands well up the screen, clear of the message box (about 90 screen pixels, 66
    // on a phone) so that the shootout is not hidden behind it; the street runs on down under
    // the box to the bottom edge.
    const lift = Math.max(w < 254 ? 22 : 30, Math.round(h * 0.2));
    const gy = h - STREET - lift; // the boardwalk's lower edge: the buildings stand on it
    const foot = gy + STREET - 3; // where the cover stands in the street
    const horizon = gy - 10;

    // The saloon on the left (half off the edge on a phone); the shootout in the street before it.
    const sx = w < 200 ? -18 : Math.round(w * 0.08);
    const a = { x: sx + 52, cover: BARREL, flip: false };
    const gap = Math.max(60, Math.min(220, Math.round(w * 0.42)));
    const b = { x: Math.min(w - 22, a.x + gap), cover: CRATE, flip: true };
    a.coverX = a.x + 3;
    b.coverX = b.x + 1;
    for (const bot of [a, b]) bot.coverY = foot - bot.cover.h;

    // The bank behind the far bot when there is room, and the water tower past it.
    let bank = b.x - 18;
    if (bank < sx + SW + 10 || bank + BANK_W > w - 2) bank = null;
    let tower = bank !== null ? bank + BANK_W + 16 : b.x + 30;
    if (tower + 18 > w - 2) tower = null;
    // And on a wide screen, the jail further down the street.
    let jail = tower !== null ? tower + 18 + Math.round(w * 0.08) : null;
    if (jail !== null && jail + BANK_W > w - 6) jail = null;

    // Cacti wherever nothing else stands.
    const taken = [[sx - 4, sx + SW + 4], [b.x - 2, b.x + 20]];
    if (bank !== null) taken.push([bank - 4, bank + BANK_W + 4]);
    if (tower !== null) taken.push([tower - 2, tower + 20]);
    if (jail !== null) taken.push([jail - 4, jail + BANK_W + 4]);
    const free = (x0, x1) => taken.every(([l, r]) => x1 < l || x0 > r);
    const cacti = [];
    for (let i = 0; i < Math.round(w / 40); i++) {
      const big = rand() < 0.5;
      const s = big ? SAGUARO : PRICKLY;
      const x = Math.round(rand() * (w - s.w));
      if (!free(x - 3, x + s.w + 3)) continue;
      taken.push([x - 3, x + s.w + 3]);
      cacti.push({ s, x, y: gy - s.h - Math.round(rand() * 4) });
    }

    // Telegraph poles marching along behind the town, the wire sagging between them.
    const poles = [];
    for (let x = Math.round(rand() * 30) - 10; x < w + 60; x += 56 + Math.round(rand() * 12)) poles.push(x);

    // The mesas: flat tops over sheer cliffs, then a skirt of scree that spreads out below.
    const mesas = [];
    for (let x = -30 - Math.round(rand() * 20); x < w + 20;) {
      const top = 8 + Math.round(rand() * 36);
      const tall = 6 + Math.round(rand() * Math.min(22, h * 0.07));
      mesas.push({ x, top, tall, far: rand() < 0.45 });
      x += top + tall + Math.round(rand() * 50);
    }

    // Grit in the street, between the ruts.
    const specks = Array.from({ length: Math.round(w * (h - gy) / 80) }, () => ({
      x: Math.round(rand() * w), y: gy + 1 + Math.round(rand() * (h - gy - 2)),
    }));

    // The sun sets in the open stretch of street between the two bots.
    const sun = {
      x: Math.round((Math.max(0, sx + SW) + (bank ?? b.x)) / 2),
      r: Math.max(14, Math.min(40, Math.round(Math.min(w, h * 1.4) * 0.12))),
    };

    // The shots of one round. Each bot is down behind its cover before the other's bullets
    // arrive, so they splinter the cover or kick up the street.
    const muzzle = (bot) => [bot.flip ? bot.x - 1 : bot.x + GUN[0], bot.coverY - RISE[2] + GUN[1]];
    const win = { x: sx + 66, y: gy - 47 };   // the upstairs window the third bot leans from
    const high = [win.x - 3 + GUN[0], win.y + 14 - RISE[2] + GUN[1]];
    const shot = (time, from, to, ground = false) => {
      const dist = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return { time, from, to, ground, flight: Math.max(0.3, Math.min(0.9, dist / 160)) };
    };
    const shots = [
      shot(0.3, muzzle(a), [b.coverX, b.coverY + 2]),
      shot(1.1, muzzle(a), [b.coverX - 4, foot], true),
      shot(1.9, muzzle(a), [b.coverX, b.coverY + 7]),
      shot(3.9, muzzle(b), [a.coverX + 10, a.coverY + 3]),
      shot(4.7, muzzle(b), [a.coverX + 15, foot], true),
      shot(5.5, muzzle(b), [a.coverX + 10, a.coverY + 8]),
      shot(6.9, high, [b.coverX + 4, b.coverY]),
      shot(7.5, high, [b.coverX - 6, foot], true),
    ];

    L = { gy, foot, horizon, sx, a, b, bank, tower, jail, cacti, poles, mesas, specks, sun, win, shots };
  }

  function draw(ctx, t, pal) {
    if (!L) return;
    const mix = mixer(pal.bg);
    const tone = (colour, k) => mix(colour, Math.min(1, k * BOOST));
    const { gy, horizon, sun } = L;
    const u = (((t + START) % LOOP) + LOOP) % LOOP;

    // The last of the sunset, a few thin bands of glow fading up from the horizon.
    [[2, 0.14], [5, 0.11], [9, 0.08], [14, 0.06], [20, 0.04]].forEach(([dy, k]) => {
      rect(ctx, 0, horizon - dy, w, 1, tone(pal.lineDeep, k));
    });

    // The sun, low and banded, half sunk behind the horizon.
    const sunFill = tone(pal.lineDeep, 0.2);
    for (let dy = 1; dy <= sun.r; dy++) {
      if (dy < sun.r * 0.5 && dy % 4 === 2 - (dy < sun.r * 0.25 ? 1 : 0)) continue;
      if (dy < sun.r * 0.25 && dy % 2 === 1) continue;
      const half = Math.floor(Math.sqrt(sun.r * sun.r - (dy - 0.5) ** 2));
      rect(ctx, sun.x - half, horizon - dy, half * 2, 1, sunFill);
    }

    // A buzzard, wheeling slowly over it.
    const turn = t * 0.2;
    stamp(ctx, BUZZARD[Math.floor(t * 1.5) % 2], sun.x - 4 + Math.round(Math.cos(turn) * Math.min(60, w * 0.15)),
      horizon - sun.r - 22 + Math.round(Math.sin(turn) * 6), { x: tone(pal.rule, 0.6) });

    // Mesas on the horizon, then the flat desert up to the boardwalk.
    for (const m of L.mesas) {
      const fill = tone(pal.rule, m.far ? 0.26 : 0.38);
      for (let j = 0; j < m.tall; j++) {
        const cliff = Math.round(m.tall * 0.55);
        const out = j < cliff ? Math.floor(j / 4) : Math.floor(cliff / 4) + (j - cliff + 1) * 2;
        rect(ctx, m.x - out, horizon - m.tall + j, m.top + out * 2, 1, fill);
      }
    }
    rect(ctx, 0, horizon, w, gy - horizon, tone(pal.rule, 0.18));
    const cactus = tone(pal.rule, 0.5);
    for (const c of L.cacti) stamp(ctx, c.s, c.x, c.y, { x: cactus });

    // Telegraph poles behind the buildings.
    const pole = tone(pal.rule, 0.55);
    const wire = tone(pal.rule, 0.42);
    L.poles.forEach((px, i) => {
      rect(ctx, px, gy - 34, 1, 34, pole);
      rect(ctx, px - 3, gy - 32, 7, 1, pole);
      const next = L.poles[i + 1];
      if (next === undefined) return;
      for (let x = px + 1; x < next; x++) {
        const f = (x - px) / (next - px);
        rect(ctx, x, gy - 33 + Math.round(f * (1 - f) * 12), 1, 1, wire);
      }
    });

    // The street: packed dust, two wagon ruts, a scatter of grit, and the open ground below,
    // a little darker.
    rect(ctx, 0, gy, w, STREET, tone(pal.second, 0.2));
    rect(ctx, 0, gy + STREET, w, h - gy - STREET, tone(pal.second, 0.14));
    const rut = tone(pal.second, 0.3);
    for (let x = 0; x < w; x += 11) {
      rect(ctx, x, gy + 5, 7, 1, rut);
      rect(ctx, x + 5, gy + 11, 6, 1, rut);
    }
    const speck = tone(pal.dim, 0.22);
    for (const s of L.specks) rect(ctx, s.x, s.y, 1, 1, speck);

    const c = {
      wall: tone(pal.second, 0.36), plank: tone(pal.second, 0.26), trim: tone(pal.accent, 0.38),
      dark: tone(pal.bgDeep, 0.9), shade: tone(pal.rule, 0.45), sign: tone(pal.line, 0.5),
      boards: tone(pal.second, 0.48), lamp: tone(pal.lineDeep, 0.3),
    };
    if (L.tower !== null) waterTower(ctx, L.tower, gy, c);
    if (L.bank !== null) shopFront(ctx, L.bank, gy, 'BANK', 44, c);
    if (L.jail !== null) shopFront(ctx, L.jail, gy, 'JAIL', 38, c);
    saloonFront(ctx, L, u, c, pal, tone);

    // The two bots behind their cover, taking turns.
    const cover = { c: tone(pal.second, 0.55), b: tone(pal.second, 0.4), r: tone(pal.rule, 0.75) };
    for (const [bot, up] of [[L.a, stance(u, 0, 2.7)], [L.b, stance(u, 3.6, 6.3)]]) {
      botStamp(ctx, botOver(up, bot.cover.h), bot.x, bot.coverY - RISE[up], bot.flip, pal, tone);
      stamp(ctx, bot.cover, bot.coverX, bot.coverY, cover);
    }

    // The tumbleweed, bouncing along the street.
    const tx = Math.round(((t * 12 + w * 0.6) % (w + 30)) - 15);
    const hop = [0, 1, 2, 1][Math.floor(t * 4) % 4];
    stamp(ctx, TUMBLEWEED[Math.floor(t * 4) % 2], tx, L.foot - 7 - hop, { x: tone(pal.dim, 0.38) });

    for (const s of L.shots) gunfire(ctx, s, u, pal, tone);
  }

  return { fps: 10, resize, draw };
};

function botStamp(ctx, s, x, y, flip, pal, tone) {
  stamp(ctx, s, x, y, {
    h: tone(pal.second, 0.8), H: tone(pal.rule, 0.9), a: tone(pal.accent, 0.6),
    o: tone(pal.dim, 0.58), k: tone(pal.dim, 0.42), s: tone(pal.bgDeep, 0.9),
    e: tone(pal.bright, 0.7), m: tone(pal.accent, 0.6), g: tone(pal.dim, 0.62),
    b: tone(pal.second, 0.72), r: tone(pal.danger, 0.5), y: tone(pal.accent, 0.45), l: tone(pal.rule, 0.75),
  }, flip);
}

// The saloon: a false front over a porch, its name up top, batwing doors at the middle, and an
// upstairs window the third bot leans out of to fire, then ducks back into.
function saloonFront(ctx, { gy, sx, win }, u, { wall, plank, trim, dark, shade, sign, boards, lamp }, pal, tone) {
  rect(ctx, sx + 14, gy - 66, SW - 28, 10, wall);               // the raised centre of the front
  rect(ctx, sx + 10, gy - 61, SW - 20, 5, wall);
  rect(ctx, sx + 14, gy - 67, SW - 28, 1, trim);
  rect(ctx, sx + 10, gy - 62, 4, 1, trim);
  rect(ctx, sx + SW - 14, gy - 62, 4, 1, trim);
  rect(ctx, sx, gy - 56, SW, 56, wall);
  for (let y = gy - 53; y < gy; y += 3) rect(ctx, sx, y, SW, 1, plank); // the siding
  rect(ctx, sx - 1, gy - 57, SW + 2, 1, trim);                  // the cornice
  rect(ctx, sx + 17, gy - 65, SW - 34, 14, dark);               // the sign
  lettering(ctx, 'SALOON', sx + SW / 2, gy - 63, sign);

  for (const wx of [sx + 10, win.x]) {                          // upstairs windows
    rect(ctx, wx - 1, win.y - 1, 14, 16, trim);
    rect(ctx, wx, win.y, 12, 14, dark);
  }
  const up = stance(u, 6.5, 7.9);
  if (up) { // only what is above the sill, and the gun hand only when aiming
    botStamp(ctx, botOver(up, 0), win.x - 3, win.y + 14 - RISE[up], false, pal, tone);
  } else {
    for (const wx of [sx + 10, win.x]) rect(ctx, wx + 6, win.y, 1, 14, plank);
  }
  for (const wx of [sx + 10, win.x]) rect(ctx, wx - 2, win.y + 14, 16, 1, trim); // the sills

  rect(ctx, sx - 4, gy - 30, SW + 8, 1, trim);                  // the porch roof and its posts
  rect(ctx, sx - 3, gy - 29, SW + 6, 2, shade);
  for (const wx of [sx + 7, sx + SW - 23]) {                    // downstairs windows, lamplit
    rect(ctx, wx, gy - 23, 16, 12, lamp);
    rect(ctx, wx + 7, gy - 23, 1, 12, plank);
    rect(ctx, wx, gy - 18, 16, 1, plank);
  }
  // The batwing doors: two slatted half doors, rising to their hinges, that swing now and then
  // as if somebody just pushed through.
  const door = sx + SW / 2 - 8;
  rect(ctx, door - 1, gy - 27, 18, 24, trim);
  rect(ctx, door, gy - 26, 16, 23, lamp);
  const swing = Math.floor(u * 5) % 20 < 2 ? 1 : 0;
  for (let i = 0; i < 7 - swing; i++) {
    const drop = Math.floor(i / 2);
    for (const x of [door + i, door + 15 - i]) {
      rect(ctx, x, gy - 20 + drop, 1, 11 - drop, i % 2 ? plank : boards);
    }
  }
  for (const px of [sx, sx + 29, sx + SW - 30, sx + SW - 1]) rect(ctx, px, gy - 27, 1, 24, trim);
  rect(ctx, sx - 5, gy - 3, SW + 10, 3, boards);                // the boardwalk
  for (let x = sx - 3; x < sx + SW + 5; x += 6) rect(ctx, x, gy - 3, 1, 3, plank);

  // The hitching rail in front of the porch.
  rect(ctx, sx + 4, gy + 1, 26, 1, trim);
  rect(ctx, sx + 5, gy + 1, 1, 7, trim);
  rect(ctx, sx + 28, gy + 1, 1, 7, trim);
}

// One shot at round time `u`: the flash and the smoke at the gun, the bullet streaking across,
// and splinters or a burst of dust where it lands.
function gunfire(ctx, s, u, pal, tone) {
  const dt = (((u - s.time) % LOOP) + LOOP) % LOOP;
  const [fx, fy] = s.from;
  const [tx, ty] = s.to;
  const dir = Math.sign(tx - fx) || 1;
  if (dt < 0.2) { // the muzzle flash, big then small
    const cx = fx + dir * 2;
    if (dt < 0.1) {
      rect(ctx, cx - 3, fy, 7, 1, tone(pal.bright, 0.75));
      rect(ctx, cx, fy - 3, 1, 7, tone(pal.bright, 0.75));
      rect(ctx, cx - 1, fy - 1, 3, 3, tone(pal.bright, 0.85));
      rect(ctx, cx, fy, 1, 1, tone(pal.textHi, 0.95));
    } else {
      rect(ctx, cx - 1, fy, 3, 1, tone(pal.lineDeep, 0.7));
      rect(ctx, cx, fy - 1, 1, 3, tone(pal.lineDeep, 0.7));
    }
  }
  if (dt >= 0.15 && dt < 0.9) { // a curl of smoke off the barrel
    const k = Math.floor((dt - 0.15) / 0.15);
    const smoke = tone(pal.dim, 0.42 - k * 0.06);
    rect(ctx, fx + dir * (1 + (k >> 1)), fy - 2 - k, 2, 1, smoke);
    rect(ctx, fx + dir * (k & 1), fy - 3 - k, 1, 1, smoke);
  }
  if (dt < s.flight) { // the bullet: a hot head and a fading tail
    const p = dt / s.flight;
    const x = Math.round(fx + (tx - fx) * p);
    const y = Math.round(fy + (ty - fy) * p);
    const len = Math.hypot(tx - fx, ty - fy) || 1;
    [0.95, 0.85, 0.5, 0.3].forEach((k, i) => {
      rect(ctx, x - ((tx - fx) / len) * i, y - ((ty - fy) / len) * i, 1, 1, tone(i < 2 ? pal.textHi : pal.lineDeep, k));
    });
  } else if (dt < s.flight + 0.45) { // where it lands
    const k = Math.floor((dt - s.flight) / 0.15);
    const fill = tone(k === 0 ? pal.bright : pal.dim, [0.8, 0.5, 0.32][k]);
    if (s.ground) { // dust kicked up off the street
      for (const [dx, dy] of [[0, -1], [-1, -2], [1, -2], [0, -3]]) {
        rect(ctx, tx + dx * (k + 1), ty + dy * (k + 1) - k, 1, 1, fill);
      }
      if (k > 0) rect(ctx, tx - k - 1, ty - 1, k * 2 + 3, 1, fill);
    } else { // splinters off the cover
      const r = k + 1;
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [-dir, 0]]) {
        rect(ctx, tx + dx * r, ty + dy * r, 1, 1, fill);
      }
    }
  }
}

function waterTower(ctx, x, gy, { wall, plank, trim, shade }) {
  for (const lx of [x + 2, x + 15]) rect(ctx, lx, gy - 22, 1, 22, trim);
  for (let i = 0; i < 12; i++) { // the cross brace, an X between the legs
    rect(ctx, x + 3 + i, gy - 21 + Math.round(i * 1.7), 1, 1, shade);
    rect(ctx, x + 14 - i, gy - 21 + Math.round(i * 1.7), 1, 1, shade);
  }
  rect(ctx, x, gy - 37, 18, 15, wall);
  for (const y of [gy - 34, gy - 27]) rect(ctx, x, y, 18, 1, plank);
  for (let i = 0; i < 5; i++) rect(ctx, x - 1 + i * 2, gy - 38 - i, 20 - i * 4, 1, trim);
}

// A plain false front with its name on a board, a barred window and a door: the bank, the jail.
function shopFront(ctx, x, gy, word, tall, { wall, plank, trim, dark, shade, sign, boards }) {
  rect(ctx, x, gy - tall, BANK_W, tall, wall);
  for (let y = gy - tall + 5; y < gy; y += 3) rect(ctx, x, y, BANK_W, 1, plank);
  rect(ctx, x - 1, gy - tall - 1, BANK_W + 2, 1, trim);
  rect(ctx, x + 8, gy - tall + 2, BANK_W - 16, 14, dark);
  lettering(ctx, word, x + BANK_W / 2, gy - tall + 4, sign);
  rect(ctx, x + 5, gy - 22, 14, 12, dark);                     // the barred window
  for (let i = 1; i < 14; i += 3) rect(ctx, x + 5 + i, gy - 22, 1, 12, shade);
  rect(ctx, x + 31, gy - 24, 13, 21, trim);                    // the door
  rect(ctx, x + 32, gy - 23, 11, 20, dark);
  rect(ctx, x + 37, gy - 23, 1, 20, plank);
  rect(ctx, x - 3, gy - 3, BANK_W + 6, 3, boards);
}
