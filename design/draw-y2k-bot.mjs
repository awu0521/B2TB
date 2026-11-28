// Draws Rollover, the 1999 Y2K bot, and writes it as a PNG. The art is made here, not by hand:
// change it and run
//   node design/draw-y2k-bot.mjs public/assets/y2k-bot.png
//
// The bot is one of the family (see pixel-bot.mjs); this draws only Rollover's outfit: a long
// dark coat over a tee with the year that worries it, cargo trousers, chunky sneakers, and
// wraparound shades over a screen of falling green characters.
import { ARMS, checker, face, pixelBot } from './pixel-bot.mjs';

const bot = pixelBot({
  K: '#435650', J: '#2f3d39', L: '#5f776d', // coat, its shade, its light
  H: '#263330',                             // tee
  V: '#8dffae', v: '#3fd477', g: '#1f8a52', // phosphor green: bright, mid, dim
  X: '#14261d',                             // lenses
  T: '#5a5870', t: '#726f8a',               // trousers, their light
  N: '#3b3447',                             // sneakers
});

// ---- the back of the coat, hanging down behind the legs ----
bot.part((p) => {
  for (let y = 72; y <= 89; y++) p.rect(32 - (y - 72) / 4, y, 61 + (y - 72) / 4, y, 'J');
});

bot.antenna();

// ---- far arm: a coat sleeve with a green-piped cuff ----
bot.farArm((p) => {
  for (const segment of ARMS.far) p.line(...segment, 'K');
  p.over(18, 72, 38, 75, 'J');
  p.over(18, 67, 27, 67, 'v');
});

// ---- legs, apart, and chunky sneakers ----
for (const [x0, x1] of [[35, 45], [50, 60]]) {
  bot.part((p) => {
    p.rect(x0, 80, x1, 94, 'T');
    p.over(x0 + 4, 84, x0 + 4, 92, 't');
    p.rect(x0 + 6, 86, x0 + 8, 89, 't'); p.over(x0 + 6, 86, x0 + 8, 86, 'O'); // cargo pocket
  });
}
for (const [x0, x1, toe] of [[28, 46, 28], [49, 67, 67]]) {
  bot.part((p) => {
    p.rect(x0, 94, x1, 102, 'N', 4); p.over(x0, 99, x1, 102, 'N'); p.rect(x0, 99, x1, 102, 'N', 1);
    p.over(x0, 97, x1, 97, 'v'); // a green stripe
    p.over(x0, 100, x1, 102, 'C'); p.over(x0, 100, x1, 100, 'c'); // thick sole
    p.over(Math.min(toe, toe + 3), 95, Math.max(toe, toe + 3), 96, 't'); // shine on the toe
  });
}

// ---- torso: a dark tee reading 00, under a long coat that falls open below the belt ----
bot.neck();
bot.part((p) => {
  p.rect(37, 60, 54, 80, 'H');
  p.over(37, 78, 54, 80, 'O'); p.rect(44, 78, 47, 80, 'G'); // belt and buckle
  for (const x of [42, 47]) { p.rect(x, 66, x + 2, 71, 'v'); p.rect(x + 1, 67, x + 1, 70, 'H'); } // "00", the year it frets over
});
for (const side of [-1, 1]) { // the coat's two front panels, flaring as they fall; 1 is the one on our right
  bot.part((p) => {
    for (let y = 59; y <= 89; y++) {
      const flare = Math.max(0, y - 70) / 4, open = Math.max(0, y - 78) / 3;
      const [outer, inner] = side < 0 ? [31 - flare, 40 - open] : [62 + flare, 51 + open];
      p.rect(Math.min(outer, inner), y, Math.max(outer, inner), y, 'K');
      p.px('v', [inner, y]); // green piping down the front
    }
    const edge = side < 0 ? 40 : 51;
    p.over(edge - 8, 59, edge + 8, 72, 'L', (x, y) => side * (x - edge) >= 1 && side * (x - edge) <= (72 - y) / 2); // lapel
    p.over(side < 0 ? 26 : 63, 83, side < 0 ? 36 : 72, 89, 'J', checker);
    if (side > 0) p.over(58, 60, 62, 76, 'J', checker); // the far side in shade
  });
}
bot.part((p) => { p.rect(34, 74, 36, 76, 'v', 1); p.px('V', [34, 74]); }); // a Y2K-ready pin

// ---- near arm: a coat sleeve out to the side ----
bot.nearArm((p) => {
  for (const segment of ARMS.near) p.line(...segment, 'K');
  p.over(56, 72, 76, 82, 'J', (x, y) => y - x >= 6);
  p.over(66, 70, 76, 80, 'v', (x, y) => x + y === 141);
});

// ---- head: green characters falling down the screen, shades and a grin ----
bot.head((p) => {
  // Columns of glyphs, each a few dim pixels with a bright one at the bottom.
  for (const [x, top, length] of [[29, 25, 6], [32, 41, 8], [36, 25, 4], [40, 26, 3], [45, 24, 5], [50, 25, 3], [54, 26, 4], [58, 40, 9], [62, 27, 9]]) {
    for (let y = top; y < top + length; y += 2) p.px('g', [x, y]);
    p.px('V', [x, top + length]);
  }
  for (const x of [29, 47]) { // dark shades, a green glint on each lens
    const lens = p.upright(x + 7, 36);
    lens.rect(x, 32, x + 14, 39, 'X', 2);
    lens.px('v', [x + 2, 34], [x + 3, 33], [x + 2, 35]);
  }
  p.upright(45.5, 34).rect(44, 33, 46, 34, 'X'); // bridge
  face.blush(p);
  face.smile(p);
});

bot.save(process.argv[2]);
