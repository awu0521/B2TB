// 1999: glitchy text raining down a phosphor terminal. Streams of small made-up glyphs fall
// down their columns at their own speeds, a bright glyph at the head and a tail dimming
// behind it. Now and then the signal tears: a band of the screen slips sideways, a stream
// stutters or runs back up, a block of cells turns to noise, and a stream of dates rolls
// over from 1999 to 2000 (or to 1900). Fewer, fainter streams fall down the middle, where
// the conversation is read.
import { fade, random } from './pixels.js';

const GW = 3; // a glyph's size in art pixels
const GH = 5;
const PITCH_X = 5; // a cell: the glyph and the gaps around it
const PITCH_Y = 6;
const COLUMN = 153; // half the conversation's width (--column) in art pixels

// The numerals, drawn by hand; the dates read in them.
const DIGITS = [
  ['xxx', 'x.x', 'x.x', 'x.x', 'xxx'],
  ['xx.', '.x.', '.x.', '.x.', 'xxx'],
  ['xxx', '..x', 'xxx', 'x..', 'xxx'],
  ['xxx', '..x', '.xx', '..x', 'xxx'],
  ['x.x', 'x.x', 'xxx', '..x', '..x'],
  ['xxx', 'x..', 'xxx', '..x', 'xxx'],
  ['xxx', 'x..', 'xxx', 'x.x', 'xxx'],
  ['xxx', '..x', '.x.', '.x.', '.x.'],
  ['xxx', 'x.x', 'xxx', 'x.x', 'xxx'],
  ['xxx', 'x.x', 'xxx', '..x', 'xxx'],
];
// A few angular symbols of no alphabet in particular.
const SYMBOLS = [
  ['x.x', '.x.', 'x.x', '.x.', 'x.x'],
  ['xxx', 'x..', 'xx.', 'x..', 'x..'],
  ['.xx', '.x.', 'xxx', '.x.', 'xx.'],
  ['x..', 'xx.', 'x.x', 'xx.', 'x..'],
  ['xxx', '.x.', '.x.', 'x.x', 'x.x'],
  ['..x', '.xx', 'x.x', '.xx', '..x'],
  ['xxx', 'x.x', 'xxx', 'x..', 'x..'],
  ['x.x', 'xxx', '.x.', 'xxx', 'x.x'],
  ['.x.', 'xxx', '.x.', '.x.', 'x.x'],
  ['xx.', '..x', '.x.', 'x..', '.xx'],
];
const NOISE = ['xxx', 'xxx', 'xxx', 'xxx', 'xxx'];

// A glyph as the horizontal runs of its pixels, [x, y, w], so each run is one fillRect.
function runs(rows) {
  const out = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== 'x') continue;
      let end = x;
      while (row[end + 1] === 'x') end++;
      out.push([x, y, end - x + 1]);
      x = end;
    }
  });
  return out;
}

// More symbols, made up from the seeded generator: half drawn and mirrored, or left lopsided.
function invented(count) {
  const next = random(1999);
  const out = [];
  while (out.length < count) {
    const rows = [];
    const mirror = next() < 0.5;
    for (let y = 0; y < GH; y++) {
      let row = '';
      for (let x = 0; x < GW; x++) row += (mirror && x === 2 ? row[0] : next() < 0.5 ? 'x' : '.');
      rows.push(row);
    }
    const lit = rows.join('').split('x').length - 1;
    if (lit >= 6 && lit <= 11 && rows.every((row) => row.includes('x'))) out.push(rows);
  }
  return out;
}

// Digits again, mirrored, so they read as numerals from somewhere else.
const MIRRORED = DIGITS.slice(2).map((rows) => rows.map((row) => [...row].reverse().join('')));

const DIGIT_RUNS = DIGITS.map(runs);
const GLYPHS = [...DIGITS, ...SYMBOLS, ...MIRRORED, ...invented(18)].map(runs);
const NOISE_RUNS = runs(NOISE);
const DATES = [[1, 9, 9, 9], [2, 0, 0, 0], [1, 9, 0, 0]];

// A whole-number hash of a few whole numbers, in [0, 1): how each frame picks its glyphs.
function hash(a, b = 0, c = 0) {
  let h = Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export default () => {
  let w = 0;
  let h = 0;
  let rows = 0;
  let drops = [];

  return {
    fps: 12,

    resize(nw, nh) {
      w = nw;
      h = nh;
      rows = Math.ceil(h / PITCH_Y);
      const next = random(0x1999);
      const half = Math.max(40, Math.min(COLUMN, w / 2));
      drops = [];
      for (let col = 0; col * PITCH_X < w; col++) {
        const x = col * PITCH_X + 1;
        // 0 down the middle of the conversation, 1 out at its edges and beyond.
        const away = Math.min(1, Math.max(0, (Math.abs(x + 1 - w / 2) / half - 0.3) / 0.7));
        const weight = 0.4 + 0.6 * away * away;
        const count = next() < 0.38 + 0.3 * away ? (next() < 0.15 * away ? 2 : 1) : 0;
        for (let k = 0; k < count; k++) {
          const far = next() < 0.35; // a dimmer, slower stream further back
          const len = 5 + Math.floor(next() * (far ? 8 : 12));
          const period = rows + len + Math.floor(next() * rows * 0.7);
          drops.push({
            id: drops.length + 1,
            col,
            x,
            weight: weight * (far ? 0.5 : 1),
            far,
            speed: (far ? 2.5 : 5) + next() * (far ? 3 : 8), // rows a second
            len,
            period,
            offset: next() * period,
            swap: 0.4 + next() * 1.6, // how often a tail glyph changes, a second
            date: !far && next() < 0.07,
            phase: next(),
          });
        }
      }
    },

    draw(ctx, t, pal) {
      const frame = Math.floor(t * 12);
      const colours = new Map();
      const paint = (name, alpha) => {
        const level = Math.round(alpha * 40);
        const key = name + level;
        if (!colours.has(key)) colours.set(key, fade(pal[name], level / 40));
        return colours.get(key);
      };

      // Torn bands: for a frame or two, a strip of the screen slips sideways. None at the very
      // start, so the still shown for reduced motion is clean.
      const bands = [];
      const slot = Math.floor(t * 5);
      for (let k = 0; k < 2 && slot > 0; k++) {
        if (hash(slot, k, 7) > 0.2) continue;
        const top = Math.floor(hash(slot, k, 8) * h);
        const shift = Math.round((hash(slot, k, 9) < 0.5 ? -1 : 1) * (2 + hash(slot, k, 10) * 12));
        bands.push([top, top + 2 + Math.floor(hash(slot, k, 11) * 12), shift]);
        ctx.fillStyle = paint('line', 0.06); // the tear itself, a faint line across the screen
        ctx.fillRect(0, top, w, 1);
      }
      const shiftAt = (y) => {
        for (const [top, bottom, shift] of bands) if (y >= top && y < bottom) return shift;
        return 0;
      };
      const glyph = (shape, x, y, fill) => {
        ctx.fillStyle = fill;
        for (const [gx, gy, gw] of shape) ctx.fillRect(x + gx + shiftAt(y + gy), y + gy, gw, 1);
      };

      for (const drop of drops) {
        // Where the head is: steady most of the time, but now and then the stream stutters on
        // the spot or runs back up its column for a moment.
        let along = drop.offset + drop.speed * t;
        const window = Math.floor(t * 1.5 + drop.phase);
        const odd = hash(drop.id, window, 1);
        if (odd < 0.05) {
          const since = t - (window - drop.phase) / 1.5;
          along -= drop.speed * since;
          along += odd < 0.025 ? -drop.speed * since * 0.6 : (Math.floor(since * 12) % 3 === 0 ? 1 : 0);
        }
        const head = Math.floor(((along % drop.period) + drop.period) % drop.period);
        const date = drop.date ? DATES[hash(drop.id, Math.floor(t * 1.2), 2) < 0.3 ? 1 + (hash(drop.id, frame) < 0.5 ? 1 : 0) : 0] : null;

        for (let i = 0; i < drop.len; i++) {
          const row = head - i;
          if (row < 0 || row >= rows) continue;
          let shape;
          if (date) shape = DIGIT_RUNS[date[((row % 4) + 4) % 4]];
          else if (i === 0) shape = GLYPHS[Math.floor(hash(drop.col, row, frame) * GLYPHS.length)];
          else shape = GLYPHS[Math.floor(hash(drop.col, row, Math.floor(t * drop.swap + drop.phase * 9)) * GLYPHS.length)];

          // The head glows brightest; the tail cools through the darker greens behind it.
          const rest = i / drop.len;
          let name;
          if (drop.far) name = i === 0 ? 'line' : rest < 0.5 ? 'lineDeep' : 'rule';
          else name = i === 0 ? 'bright' : rest < 0.4 ? 'line' : rest < 0.75 ? 'lineDeep' : 'rule';
          let alpha = (i === 0 ? 0.55 : 0.36 * (1 - rest * 0.5)) * drop.weight;
          if (i > 0 && hash(drop.col, row, frame + 3) < 0.03) { // a cell flares for a frame
            name = 'textHi';
            alpha *= 1.2;
          }
          glyph(shape, drop.x, row * PITCH_Y + 1, paint(name, alpha));
        }
      }

      // Now and then a block of cells is corrupted, solid and noisy for a moment.
      const burst = Math.floor(t * 2.5);
      if (burst > 0 && hash(burst, 0, 5) < 0.18) {
        const cols = Math.ceil(w / PITCH_X);
        const c0 = Math.floor(hash(burst, 1, 5) * cols);
        const r0 = Math.floor(hash(burst, 2, 5) * rows);
        const across = 2 + Math.floor(hash(burst, 3, 5) * 5);
        const down = 1 + Math.floor(hash(burst, 4, 5) * 3);
        const away = Math.min(1, Math.abs(c0 * PITCH_X - w / 2) / Math.max(40, Math.min(COLUMN, w / 2)));
        for (let c = c0; c < c0 + across; c++) {
          for (let r = r0; r < r0 + down; r++) {
            const pick = hash(c, r, frame + 11);
            if (pick < 0.15) continue;
            const shape = pick < 0.5 ? NOISE_RUNS : GLYPHS[Math.floor(pick * 997) % GLYPHS.length];
            glyph(shape, c * PITCH_X + 1, r * PITCH_Y + 1, paint(pick < 0.5 ? 'lineDeep' : 'line', 0.12 + 0.18 * away));
          }
        }
      }
    },
  };
};
