// What every drawn bot shares: the pixel grid and its pens, and the parts that make a bot one
// of the family. The family is the bots in public/assets: a 104-pixel square, written at 12×
// scale, with the bot filling its height and its body on the centre line; the same warm
// palette; the same television head (tilted up a little, the back of the set bulging out on
// the right, an antenna ball on a leaning stalk); a raised fist on the left and an open glove
// on the right. Only the outfit is each bot's own, and a bot's script draws just that:
//
//   const bot = pixelBot({ K: '#3d4f4a' });  // the outfit's colours, added to the family's
//   bot.antenna();
//   bot.farArm((p) => ...);                  // the outfit's sleeve; the fist is drawn after it
//   bot.neck();
//   bot.part((p) => ...);                    // anything else, back to front
//   bot.nearArm((p) => ...);
//   bot.head();                              // over the collar; only a hat goes after it
//   bot.save(process.argv[2]);
import { writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 104;  // the art, in pixels
const SCALE = 12;  // each one written as a 12×12 block, the size of the bot images
/** The family palette: warm creams, pinks and plums. An outfit adds its own keys. */
const FAMILY = {
  O: '#34182c',                             // outline
  C: '#fde6b8', c: '#f6bd8c', k: '#e3956b', // cream, peach shade, deep shade
  E: '#fff3d6', B: '#f58aa0', o: '#f58a55', // eyes and highlights, blush, orange
  a: '#f9b78a', A: '#cf6440',               // antenna ball: its light and dark
  P: '#e07a8c', p: '#c2577a', q: '#f2a39a', // pink, its shade, its light
  S: '#32162e', s: '#55284a',               // screen, its glint
  G: '#8f7d92',                             // metal: neck, antenna stalk
};
const grid = () => Array.from({ length: SIZE }, () => Array(SIZE).fill(null));

// A part is drawn through a map from where it is designed to where it lands on the grid:
// as designed, moved, or turned about a point.
const AS_DRAWN = { fwd: (x, y) => [x, y], inv: (x, y) => [x, y] };
const moved = (dx, dy) => ({ fwd: (x, y) => [x + dx, y + dy], inv: (x, y) => [x - dx, y - dy] });
function turned(degrees, cx, cy) {
  const sin = Math.sin(degrees * Math.PI / 180), cos = Math.cos(degrees * Math.PI / 180);
  return {
    fwd: (x, y) => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos],
    inv: (x, y) => [cx + (x - cx) * cos + (y - cy) * sin, cy - (x - cx) * sin + (y - cy) * cos],
  };
}

// Every shape is a test on design coordinates, asked of each grid pixel, so a turned shape
// still gets clean edges (nothing is drawn and then rotated).
function pen(g, map = AS_DRAWN) {
  // Colours the pixels that pass `test(x, y, X, Y)`: design coordinates, then the pixel's own.
  const fill = (test, c, onlyDrawn = false) => {
    for (let Y = 0; Y < SIZE; Y++) for (let X = 0; X < SIZE; X++) {
      if (onlyDrawn && !g[Y][X]) continue;
      const [x, y] = map.inv(X, Y);
      if (test(x, y, X, Y)) g[Y][X] = c;
    }
  };
  // Pixels x0..x1 by y0..y1; r rounds the corners.
  const inRect = (x0, y0, x1, y1, r = 0) => (x, y) => {
    if (x < x0 - 0.5 || x >= x1 + 0.5 || y < y0 - 0.5 || y >= y1 + 0.5) return false;
    const dx = Math.min(x - x0, x1 - x), dy = Math.min(y - y0, y1 - y);
    return !(dx < r && dy < r && (r - dx - 0.5) ** 2 + (r - dy - 0.5) ** 2 > r * r);
  };
  return {
    px(c, ...points) {
      for (const point of points) {
        const [X, Y] = map.fwd(...point).map(Math.round);
        if (g[Y]?.[X] !== undefined) g[Y][X] = c;
      }
    },
    rect(x0, y0, x1, y1, c, r) { fill(inRect(x0, y0, x1, y1, r), c); },
    // Recolours only what this part has already drawn; `when` picks pixels (for dithering).
    over(x0, y0, x1, y1, c, when = () => true) {
      const inside = inRect(x0, y0, x1, y1);
      fill((x, y, X, Y) => inside(x, y) && when(Math.round(x), Math.round(y), X, Y), c, true);
    },
    ellipse(cx, cy, rx, ry, c) { fill((x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1, c); },
    // A line t pixels thick with round ends.
    line(x0, y0, x1, y1, t, c) {
      const len2 = (x1 - x0) ** 2 + (y1 - y0) ** 2;
      fill((x, y) => {
        const u = Math.max(0, Math.min(1, ((x - x0) * (x1 - x0) + (y - y0) * (y1 - y0)) / len2));
        return Math.hypot(x - x0 - u * (x1 - x0), y - y0 - u * (y1 - y0)) <= t / 2;
      }, c);
    },
    // A pen that draws upright where (x, y) lands: small features follow a turned part to
    // their place but keep their own pixels square.
    upright(x, y) {
      const [X, Y] = map.fwd(x, y);
      return pen(g, moved(Math.round(X - x), Math.round(Y - y)));
    },
  };
}
/** A dither. Counted on the grid's own pixels, so it stays even on a turned part. */
export const checker = (x, y, X = x, Y = y) => (X + Y) % 2 === 0;

/** The head is tilted up: turned clockwise about the neck, which lifts the face and drops the back of the set. */
export const TILT = turned(5, 45, 57);

/** Where the arms run, shoulder to wrist, as line() arguments without the colour: for an outfit's sleeves. */
export const ARMS = {
  far: [[34, 68, 25, 70, 8], [25, 70, 22, 65, 7]], // raised, the fist up by the head
  near: [[60, 66, 70, 75, 8]],                     // out to the side, down to the open glove
};

/** The family's face, drawn on the screen with the head's pen: happy arched eyes, blush, a smile. */
export const face = {
  eyes(p) { // three pixels thick
    for (const x of [32, 49]) {
      const eye = p.upright(x + 4.5, 37);
      eye.rect(x + 2, 32, x + 7, 32, 'E'); eye.rect(x + 1, 33, x + 8, 33, 'E'); eye.rect(x, 34, x + 9, 34, 'E');
      eye.rect(x, 35, x + 2, 41, 'E'); eye.rect(x + 7, 35, x + 9, 41, 'E');
    }
  },
  blush(p) {
    for (const x of [28, 56]) {
      p.upright(x + 2.5, 44.5).px('B', [x + 1, 44], [x + 2, 44], [x, 45], [x + 1, 45], [x + 4, 44], [x + 5, 44], [x + 3, 45], [x + 4, 45]);
    }
  },
  smile(p) {
    const mouth = p.upright(45, 46);
    mouth.rect(40, 44, 50, 45, 'o'); mouth.rect(41, 46, 49, 46, 'o'); mouth.rect(42, 47, 48, 47, 'o'); mouth.rect(43, 48, 47, 48, 'o');
  },
};
const happyFace = (p) => { face.eyes(p); face.blush(p); face.smile(p); };

/** A blank bot: its outfit's colours on top of the family's, and the family's parts to draw. */
export function pixelBot(colors = {}) {
  const palette = { ...FAMILY, ...colors };
  const main = grid();

  // Draw one part on its own layer, give it a dark outline, and lay it over what is there.
  // Parts are drawn back to front.
  function part(draw, map) {
    const g = grid();
    draw(pen(g, map));
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
      if (g[y][x]) main[y][x] = g[y][x];
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => g[y + dy]?.[x + dx])) main[y][x] = 'O';
    }
  }

  return {
    part,
    // A ball on a leaning stalk, behind everything else.
    antenna() {
      part((p) => p.line(61, 18, 64, 11, 2.4, 'G'), TILT);
      part((p) => {
        p.ellipse(65.5, 6.5, 5.4, 5.4, 'o');
        p.over(60, 1, 71, 12, 'A', (x, y, X, Y) => x + y >= 76 || (x + y >= 74 && checker(x, y, X, Y)));
        p.over(61, 2, 65, 6, 'a', (x, y) => x + y <= 68);
        p.px('E', [63, 4], [64, 3]);
      }, TILT);
      part((p) => { p.rect(55, 17, 68, 19, 'P', 1); p.over(55, 19, 68, 19, 'p'); }, TILT);
    },
    // The raised arm: the outfit's sleeve along ARMS.far, then the fist.
    farArm(sleeve) {
      part(sleeve);
      part((p) => {
        p.ellipse(18.5, 59, 7, 7, 'C');
        p.over(11, 64, 26, 67, 'c'); p.over(11, 62, 26, 63, 'c', checker);
        p.px('O', [21, 55], [22, 56], [22, 57], [22, 58], [21, 59], [20, 60], [19, 60], [18, 59]); // curled fingers
      });
    },
    // The arm out to the side: the outfit's sleeve along ARMS.near, then the open glove.
    nearArm(sleeve) {
      part(sleeve);
      part((p) => {
        p.ellipse(75.5, 81, 6.5, 6, 'C');
        p.over(69, 84, 82, 87, 'c'); p.over(69, 83, 82, 83, 'c', checker);
        p.px('O', [74, 85], [74, 86], [74, 87], [78, 85], [78, 86], [71, 79], [72, 78]); // fingers, thumb crease
      });
    },
    // The neck, under the outfit's collar.
    neck() { part((p) => p.rect(41, 57, 50, 62, 'G')); },
    // The television set, last of all. `drawFace(p)` draws on the screen, with the head's tilt.
    head(drawFace = happyFace) {
      part((p) => { // the back of the set, bulging out to the right
        p.rect(60, 21, 84, 56, 'P', 9);
        p.over(70, 23, 83, 34, 'q', checker); p.over(73, 24, 81, 29, 'q');
        p.over(69, 50, 84, 56, 'p'); p.over(69, 48, 84, 49, 'p', checker);
        p.over(74, 51, 82, 55, 'P', (x, y, X, Y) => checker(x, y, X, Y) && x + y > 130);
        const grille = p.upright(76, 42);
        for (const y of [38, 42, 46]) grille.rect(73, y, 80, y + 1, 'O');
      }, TILT);
      part((p) => {
        p.rect(20, 19, 68, 57, 'C', 7);
        p.over(20, 19, 68, 20, 'E');
        p.over(20, 54, 68, 57, 'c'); p.over(66, 19, 68, 57, 'c'); p.over(20, 52, 68, 53, 'c', checker); p.over(20, 21, 21, 57, 'c');
        p.over(20, 56, 68, 57, 'k', checker);
        p.rect(25, 23, 65, 53, 'k', 5); // bezel
        p.rect(26, 24, 64, 52, 'S', 4); // screen
        p.over(27, 25, 37, 33, 's', (x, y, X, Y) => checker(x, y, X, Y) && x + y < 63);
        p.over(55, 44, 63, 51, 's', (x, y, X, Y) => checker(x, y, X, Y) && x + y > 106);
        drawFace(p);
      }, TILT);
    },
    // Writes the bot as a PNG, each art pixel a SCALE×SCALE block.
    save(path) {
      const side = SIZE * SCALE;
      const rgba = Object.fromEntries(Object.entries(palette).map(([key, hex]) => [key, [...Buffer.from(hex.slice(1), 'hex'), 255]]));
      const rows = Buffer.alloc(side * (side * 4 + 1)); // every row: a filter byte (0, none), then its pixels
      for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
        const colour = rgba[main[Math.floor(y / SCALE)][Math.floor(x / SCALE)]];
        if (colour) rows.set(colour, y * (side * 4 + 1) + 1 + x * 4);
      }
      writeFileSync(path, png(side, rows));
    },
  };
}

function png(side, rows) {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const frame = Buffer.alloc(8 + body.length);
    frame.writeUInt32BE(data.length, 0);
    body.copy(frame, 4);
    frame.writeUInt32BE(crc32(body), 4 + body.length);
    return frame;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(side, 0);
  header.writeUInt32BE(side, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits a channel, RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header), chunk('IDAT', deflateSync(rows, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}
