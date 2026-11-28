// Draws Curator Vellum, the 2248 Orbital Age bot, and writes it as a PNG. The art is made here,
// not by hand: change it and run
//   node design/draw-orbital-bot.mjs public/assets/orbital-bot.png
//
// The bot is one of the family (see pixel-bot.mjs); this draws only Vellum's outfit: a pearl
// tunic with its habitat's ring on the chest, a lilac mantle trimmed in light, slim leggings,
// rounded boots on glowing soles, and an archivist's loupe over one eye of a starry screen.
import { ARMS, checker, face, pixelBot } from './pixel-bot.mjs';

const bot = pixelBot({
  W: '#f1edfb', w: '#cfc7ea',               // pearl, its shade
  M: '#8d7dd6', m: '#6a5cb4', l: '#b4a8f0', // lilac mantle, its shade, its light
  V: '#b8fff4', v: '#4fd8cf',               // the glow: bright, mid
  T: '#56527f', t: '#716c9c',               // leggings, their light
  g: '#2a4f5c',                             // the loupe's tinted glass
});

bot.antenna();

// ---- far arm: a pearl sleeve with a glowing cuff ----
bot.farArm((p) => {
  for (const segment of ARMS.far) p.line(...segment, 'W');
  p.over(18, 71, 38, 75, 'w');
  p.over(18, 66, 27, 67, 'v');
});

// ---- legs, slim, and rounded boots on glowing soles ----
for (const [x0, x1] of [[36, 44], [51, 59]]) {
  bot.part((p) => {
    p.rect(x0, 82, x1, 95, 'T');
    p.over(x0 + 2, 84, x0 + 2, 93, 't');
    p.over(x0, 89, x1, 89, 'v'); // a band of light at the knee
  });
}
for (const [x0, x1] of [[29, 46], [49, 66]]) {
  bot.part((p) => {
    p.rect(x0, 94, x1, 102, 'W', 4); p.rect(x0, 98, x1, 102, 'W', 1);
    p.over(x0, 98, x1, 99, 'w'); p.over(x0, 97, x1, 97, 'w', checker);
    p.over(x0, 101, x1, 102, 'v'); p.over(x0 + 2, 101, x1 - 2, 101, 'V'); // the glowing sole
  });
}

// ---- torso: a pearl tunic flaring to a rounded hem, a belt of lights, the Ring on the chest ----
bot.neck();
bot.part((p) => {
  for (let y = 60; y <= 85; y++) {
    const flare = Math.max(0, y - 72) / 3, round = y >= 84 ? (y - 83) * 2 : 0;
    p.rect(36 - flare + round, y, 55 + flare - round, y, 'W');
  }
  p.over(52, 60, 60, 85, 'w', (x, y, X, Y) => x >= 52 + Math.max(0, y - 72) / 3 || checker(x, y, X, Y)); // the far side in shade
  p.over(30, 83, 61, 85, 'w');
  p.over(45, 62, 46, 85, 'w'); // the seam down the front
  p.over(30, 77, 61, 78, 'm'); // the belt, with its lights
  for (const x of [38, 42, 49, 53]) p.px('V', [x, 77]);
  p.rect(43, 76, 48, 79, 'v', 1); p.over(44, 77, 47, 78, 'V');
  p.ellipse(45.5, 71, 3.7, 3.7, 'v'); p.ellipse(45.5, 71, 2.2, 2.2, 'W'); p.px('V', [43, 68], [42, 69]); // the habitat's emblem
});

// ---- the mantle: lilac over the shoulders, its hem trimmed in light ----
bot.part((p) => {
  p.ellipse(45.5, 57.5, 17.5, 9.5, 'v');
  p.ellipse(45.5, 56.5, 17.5, 9.5, 'M');
  p.over(28, 58, 63, 66, 'm', (x, y, X, Y) => x >= 58 || (x >= 52 && checker(x, y, X, Y)));
  p.over(28, 57, 63, 59, 'l', (x, y) => x <= 50);
});

// ---- near arm: a pearl sleeve out to the side ----
bot.nearArm((p) => {
  for (const segment of ARMS.near) p.line(...segment, 'W');
  p.over(56, 72, 76, 82, 'w', (x, y) => y - x >= 5);
  p.over(66, 70, 76, 80, 'v', (x, y) => x + y === 141);
});

// ---- head: a few stars on the screen, and an archivist's loupe over one eye ----
bot.head((p) => {
  for (const [x, y] of [[30, 27], [47, 25], [52, 30], [61, 27], [62, 40], [62, 50], [48, 50]]) p.px('w', [x, y]);
  p.px('V', [41, 26], [57, 26]);
  const fromLens = (x, y) => Math.hypot(x - 36.5, y - 36.5);
  p.ellipse(36.5, 36.5, 8.2, 8.2, 'W'); // the rim
  p.over(28, 28, 45, 45, 'w', (x, y) => x + y >= 79 && fromLens(x, y) <= 8.2);
  p.ellipse(36.5, 36.5, 6.7, 6.7, 'S'); // the lens, faintly tinted
  p.over(30, 30, 43, 43, 'g', (x, y, X, Y) => checker(x, y, X, Y) && fromLens(x, y) < 6.2);
  p.px('V', [32, 32], [33, 31]);
  face.eyes(p);
  face.blush(p);
  face.smile(p);
});

bot.save(process.argv[2]);
