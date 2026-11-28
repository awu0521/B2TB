// Small drawing helpers shared by the era scenes (backdrop.js). Everything is in art pixels.

// A sprite from rows of characters, one character to a pixel; '.' and ' ' are see-through.
//   const flag = sprite(['xxx', 'x.x', 'xxx']);
export function sprite(rows) {
  return { w: Math.max(...rows.map((row) => row.length)), h: rows.length, rows };
}

// Paints a sprite with its top-left at (x, y). `colours` maps each character to a fill style;
// a character it does not map is left out. `flip` mirrors it left to right.
export function stamp(ctx, { w, rows }, x, y, colours, flip = false) {
  x = Math.round(x);
  y = Math.round(y);
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const fill = colours[row[i]];
      if (!fill) continue;
      ctx.fillStyle = fill;
      ctx.fillRect(flip ? x + w - 1 - i : x + i, y + j, 1, 1);
    }
  });
}

export function rect(ctx, x, y, w, h, fill) {
  ctx.fillStyle = fill;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// A repeatable random number generator: the same seed gives the same numbers in [0, 1), so a
// scene can scatter its parts and find them in the same places every frame.
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A palette colour (as `pal` gives it: rgb() or #rrggbb) at a given opacity, e.g. fade(pal.line, 0.3).
export function fade(colour, alpha) {
  const hex = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(colour);
  const [r, g, b] = hex ? hex.slice(1).map((part) => parseInt(part, 16)) : colour.match(/[\d.]+/g) ?? [0, 0, 0];
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
