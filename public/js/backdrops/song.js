// 1085: a ghostly Great Wall winding over misty hills. Far peaks stand behind a cinnabar sun;
// a small, far stretch of wall runs along the middle ridge and a nearer, larger one along the
// front ridge, both see-through, rising and falling with the ground. Watchtowers under tiled
// pavilion roofs stand at intervals, and from them and from poles along the parapet fly
// cinnabar banners bearing a gold 宋, rippling in the wind. Wisps of cloud and mist drift by.
import { fade as faint, random, sprite } from './pixels.js';

const BOOST = 1.45; // how much stronger than faint the wall is drawn: it is the era's showpiece
const fade = (colour, alpha) => faint(colour, Math.min(1, alpha * BOOST));

// 宋, the dynasty's name: the roof 宀 over the tree 木.
const SONG = sprite([
  '....x....',
  'xxxxxxxxx',
  'x.......x',
  'x...x...x',
  '.xxxxxxx.',
  '....x....',
  '...xxx...',
  '..x.x.x..',
  '.x..x..x.',
  'x...x...x',
  '....x....',
]);

// The glyph as a list of its pixels, [x, y], so a banner can ripple it column by column.
const SONG_PIXELS = SONG.rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === 'x' ? [[x, y]] : [])));

// The two stretches of wall, near and far: the same parts at two sizes.
const NEAR = { wall: 7, merlon: 2, period: 4, tower: 14, rise: 9, pole: 20, cloth: [14, 15], glyph: [SONG_PIXELS, 2, 2], wave: 2 };
const FAR = { wall: 3, merlon: 1, period: 2, tower: 6, rise: 4, pole: 9, cloth: [5, 4], glyph: null, wave: 1 };
const PARAPET = { pole: 17, cloth: [12, 14], glyph: [SONG_PIXELS, 1, 2], wave: 2 };

// A ridgeline: for each column, the y of the ground. A few sine waves of seeded length and
// phase; `sharp` above 1 narrows the peaks and widens the valleys.
function ridge(next, w, base, amp, wavelength, sharp = 1) {
  const waves = [1, 2.3, 4.9].map((f, i) => ({
    k: (f * 2 * Math.PI / wavelength) * (0.8 + next() * 0.4),
    p: next() * 2 * Math.PI,
    a: 1 / (i + 1),
  }));
  const total = waves.reduce((s, { a }) => s + a, 0);
  return Array.from({ length: w }, (_, x) => {
    const v = (waves.reduce((s, { k, p, a }) => s + a * Math.sin(x * k + p), 0) / total + 1) / 2;
    return Math.round(base - amp * Math.max(0, Math.min(1, v)) ** sharp);
  });
}

// Fills one span per column, x0..x1, from `span(x)` = [top, height] or null, joining
// neighbouring columns that match into one rect.
function columns(ctx, x0, x1, fill, span) {
  ctx.fillStyle = fill;
  let run = null;
  let start = 0;
  const flush = (x) => {
    if (run && run[1] > 0) ctx.fillRect(start, run[0], x - start, run[1]);
    run = null;
  };
  for (let x = x0; x <= x1; x++) {
    const s = span(x);
    if (run && s && s[0] === run[0] && s[1] === run[1]) continue;
    flush(x);
    if (s) {
      run = s;
      start = x;
    }
  }
  flush(x1 + 1);
}

export default () => {
  let w = 0;
  let h = 0;
  let far = [];   // the far peaks
  let mid = [];   // the middle ridge, the far wall on it
  let near = [];  // the front ridge, the near wall on it
  let front = []; // the top of the near wall or tower in each column: what hides the far wall
  let nearTowers = [];
  let farTowers = [];
  let parapet = []; // flag poles along the near wall, between the towers
  let clouds = [];
  let mist = [];
  let sun = null;
  let horizon = 0; // the foot of the far peaks, where the sunset glows

  // A stretch of wall along `ground`: its towers stand at `towers` (their left columns).
  function lay(ground, towers, size) {
    const inTower = new Array(w).fill(false);
    const out = towers.map((x) => {
      let top = Infinity;
      for (let i = 0; i < size.tower; i++) {
        const gx = x + i;
        if (gx < 0 || gx >= w) continue;
        inTower[gx] = true;
        top = Math.min(top, ground[gx]);
      }
      return { x, top: top - size.wall - size.rise, phase: (x * 0.37) % (2 * Math.PI) };
    });
    return { towers: out, inTower };
  }

  return {
    fps: 10,

    resize(nw, nh) {
      w = nw;
      h = nh;
      const next = random(1085);
      // The wall stands just clear of the message box (about 90 screen pixels, 66 on a phone)
      // so that it is not hidden behind it; the hillside runs on down under the box. Above it, a
      // little more scenery on a tall screen.
      const ground = h - (w < 254 ? 22 : 30);
      const room = Math.min(h * 0.42, 170);
      near = ridge(next, w, ground - 10, 14, 220);
      mid = ridge(next, w, ground - 40, 14, 140);
      far = ridge(next, w, ground - 42, room - 42, 160, 1.6);
      horizon = ground - 42;

      const place = (gap, spread, first) => {
        const xs = [];
        for (let x = Math.round(first); x < w; x += Math.round(gap + next() * spread)) xs.push(x);
        return xs;
      };
      const nearLaid = lay(near, place(110, 70, 10 + next() * Math.min(60, w * 0.3)), NEAR);
      const farLaid = lay(mid, place(55, 50, next() * 30), FAR);
      nearTowers = nearLaid.towers;
      farTowers = farLaid.towers;
      nearTowers.inTower = nearLaid.inTower;
      farTowers.inTower = farLaid.inTower;

      // Poles along the parapet, halfway between neighbouring towers that are far enough apart.
      parapet = [];
      nearTowers.forEach((tower, i) => {
        const after = nearTowers[i + 1]?.x ?? w + 60;
        if (after - tower.x < 70) return;
        const x = Math.round((tower.x + NEAR.tower + after) / 2) - 2;
        if (x >= 0 && x < w) parapet.push({ x, phase: next() * 2 * Math.PI });
      });

      front = near.map((y, x) => y - NEAR.wall - NEAR.merlon);
      for (const tower of nearTowers) {
        for (let i = 0; i < NEAR.tower; i++) if (tower.x + i >= 0 && tower.x + i < w) front[tower.x + i] = tower.top - NEAR.merlon;
      }

      // Long wisps of cloud in the calm sky, each a few stacked strips, and two bands of mist.
      clouds = Array.from({ length: Math.max(2, Math.round(w / 140)) }, () => {
        const len = 24 + Math.round(next() * 40);
        return {
          x: next() * (w + 80),
          y: Math.round(h * 0.12 + next() * h * 0.38),
          speed: 0.8 + next() * 1.2, // art pixels a second
          strips: [
            [Math.round(len * 0.3), Math.round(len * 0.45)],
            [0, len],
            [Math.round(len * 0.15 + next() * len * 0.3), Math.round(len * 0.5)],
          ],
          span: len,
        };
      });
      mist = [0, 1].map((i) => ({
        y: horizon - 4 - Math.round((room - 46) * (0.15 + 0.25 * i)),
        speed: 1.5 + i,
        dash: Array.from({ length: 6 }, () => [Math.round(next() * 40), 20 + Math.round(next() * 50)]),
      }));
      for (const band of mist) band.period = band.dash.reduce((s, [gap, len]) => s + gap + len, 0);

      // The sun sets into the lowest saddle of the far peaks right of centre.
      const r = Math.max(7, Math.min(20, Math.round(h * 0.06)));
      let sx = Math.round(w * 0.55);
      for (let x = Math.round(w * 0.55); x < Math.min(w * 0.88, w - r - 4); x++) if (far[x] > far[sx]) sx = x;
      sun = { x: sx, y: Math.min(far[sx] - Math.round(r * 0.4), Math.round(ground - room * 0.7)), r };
    },

    draw(ctx, t, pal) {
      const step = Math.floor(t * 10) / 10; // the clock, held still between frames

      // The last of the sunset, a few thin bands of glow fading up behind the peaks.
      for (const [dy, k] of [[2, 0.1], [6, 0.08], [11, 0.06], [17, 0.045], [24, 0.03]]) {
        ctx.fillStyle = fade(pal.accent, k);
        ctx.fillRect(0, horizon - dy, w, 1);
      }

      // The sun, hidden below the far peaks.
      ctx.fillStyle = fade(pal.accent, 0.13);
      for (let dx = -sun.r; dx <= sun.r; dx++) {
        const x = sun.x + dx;
        if (x < 0 || x >= w) continue;
        const dy = Math.floor(Math.sqrt(sun.r * sun.r - dx * dx + sun.r * 0.6));
        const bottom = Math.min(sun.y + dy, far[x] - 1);
        if (bottom >= sun.y - dy) ctx.fillRect(x, sun.y - dy, 1, bottom - (sun.y - dy) + 1);
      }

      // Clouds drift right and come round again.
      ctx.fillStyle = fade(pal.rule, 0.4);
      for (const cloud of clouds) {
        const lap = w + cloud.span + 20;
        const x = Math.round(((cloud.x + cloud.speed * step) % lap) - cloud.span - 10);
        cloud.strips.forEach(([dx, len], j) => ctx.fillRect(x + dx, cloud.y + j, len, 1));
      }

      // The hills, back to front, each from its ridge down to the next.
      columns(ctx, 0, w - 1, fade(pal.rule, 0.32), (x) => [far[x], mid[x] - far[x]]);
      for (const band of mist) {
        ctx.fillStyle = fade(pal.dim, 0.07);
        // The dashes repeat every `period`, so the band slides on without a seam.
        let x = -(Math.round(band.speed * step) % band.period) - band.period;
        for (let k = 0; x < w; k++) {
          const [gap, len] = band.dash[k % band.dash.length];
          x += gap;
          ctx.fillRect(x, band.y, len, 1);
          ctx.fillRect(x + 6, band.y + 2, len - 12, 1);
          x += len;
        }
      }
      columns(ctx, 0, w - 1, fade(pal.rule, 0.44), (x) => [mid[x], near[x] - mid[x]]);
      // The front hillside, below the near wall, with terraces following its line.
      columns(ctx, 0, w - 1, fade(pal.rule, 0.3), (x) => [near[x], h - near[x]]);
      for (const [dy, k] of [[5, 0.3], [11, 0.22], [18, 0.16]]) {
        columns(ctx, 0, w - 1, fade(pal.rule, k), (x) => (x % 7 < 5 ? [near[x] + dy, 1] : null));
      }

      wall(ctx, mid, farTowers, FAR, pal, front, 0.75);
      for (const tower of farTowers) flag(ctx, tower.x + 3, tower.top - 1 - FAR.pole, FAR, tower.phase, t, pal, 0.75);
      wall(ctx, near, nearTowers, NEAR, pal, null, 1);
      for (const pole of parapet) {
        flag(ctx, pole.x, near[pole.x] - NEAR.wall - NEAR.merlon - PARAPET.pole, PARAPET, pole.phase, t, pal, 1);
      }
      for (const tower of nearTowers) flag(ctx, tower.x + 7, tower.top - 5 - NEAR.pole, NEAR, tower.phase, t, pal, 1);
    },
  };

  // A stretch of wall on `ground`, with its towers; anything at or below `hide` is left out.
  function wall(ctx, ground, towers, size, pal, hide, strength) {
    const { inTower } = towers;
    const clip = (top, height, x) => {
      if (!hide) return [top, height];
      const bottom = Math.min(top + height, hide[x]);
      return bottom > top ? [top, bottom - top] : null;
    };
    const a = strength;
    const merlonAt = (x) => x % size.period < size.period / 2;

    // The face, its top course in gold, a line of mortar, and the battlements above.
    columns(ctx, 0, w - 1, fade(pal.lineDeep, 0.13 * a), (x) => (inTower[x] ? null : clip(ground[x] - size.wall + 1, size.wall - 1, x)));
    columns(ctx, 0, w - 1, fade(pal.line, 0.3 * a), (x) => (inTower[x] ? null : clip(ground[x] - size.wall, 1, x)));
    if (size.wall > 4) {
      columns(ctx, 0, w - 1, fade(pal.lineDeep, 0.16 * a), (x) => (inTower[x] ? null : clip(ground[x] - 3, 1, x)));
    }
    columns(ctx, 0, w - 1, fade(pal.line, 0.22 * a), (x) => (inTower[x] || !merlonAt(x) ? null : clip(ground[x] - size.wall - size.merlon, size.merlon, x)));

    for (const tower of towers) {
      const x0 = Math.max(0, tower.x);
      const x1 = Math.min(w - 1, tower.x + size.tower - 1);
      const inside = (x) => x > tower.x && x < tower.x + size.tower - 1;
      // The tower's body down to the ground, its gold top course and outline, its battlements.
      columns(ctx, x0, x1, fade(pal.lineDeep, 0.16 * a), (x) => (inside(x) ? clip(tower.top + 1, ground[x] - tower.top - 1, x) : null));
      columns(ctx, x0, x1, fade(pal.line, 0.3 * a), (x) => (inside(x) ? clip(tower.top, 1, x) : clip(tower.top, ground[x] - tower.top, x)));
      const battlement = (i) => (size.tower < 10 ? i % 2 === 0 : i % 4 < 2);
      columns(ctx, x0, x1, fade(pal.line, 0.22 * a), (x) => (battlement(x - tower.x) ? clip(tower.top - size.merlon, size.merlon, x) : null));
      if (size.tower < 10) {
        // Far towers: a dark slit of a window.
        ctx.fillStyle = fade(pal.bgDeep, 0.5 * a);
        const wx = tower.x + 2;
        const s = clip(tower.top + 2, 2, Math.max(0, Math.min(w - 1, wx)));
        if (s) ctx.fillRect(wx, s[0], 2, s[1]);
        continue;
      }
      // Near towers: two arched windows, lit by lanterns, and a pavilion with a tiled roof on top.
      ctx.fillStyle = fade(pal.lineDeep, 0.3);
      for (const wx of [tower.x + 3, tower.x + 9]) {
        ctx.fillRect(wx, tower.top + 4, 2, 4);
        ctx.fillRect(wx, tower.top + 3, 2, 1);
      }
      const base = tower.top - size.merlon;
      ctx.fillStyle = fade(pal.accent, 0.3);
      ctx.fillRect(tower.x + 3, base - 4, 1, 4);
      ctx.fillRect(tower.x + 10, base - 4, 1, 4);
      ctx.fillStyle = fade(pal.second, 0.6);
      ctx.fillRect(tower.x + 1, base - 6, 12, 1);
      ctx.fillRect(tower.x + 3, base - 7, 8, 1);
      ctx.fillStyle = fade(pal.line, 0.32);
      ctx.fillRect(tower.x - 2, base - 6, 1, 1); // the eaves curl up at the corners
      ctx.fillRect(tower.x + 15, base - 6, 1, 1);
      ctx.fillRect(tower.x - 1, base - 5, 16, 1); // the eave and the ridge in gold
      ctx.fillRect(tower.x + 4, base - 8, 6, 1);
    }
  }

  // A banner on its pole: the cloth flies to the right of the pole's top at (x, y), each
  // column lifted or dropped by a wave that travels out along it, growing toward the free end.
  function flag(ctx, x, y, size, phase, t, pal, strength) {
    const [cw, ch] = size.cloth;
    const a = strength;
    ctx.fillStyle = fade(pal.lineDeep, 0.4 * a);
    ctx.fillRect(x, y, 1, size.pole);
    ctx.fillStyle = fade(pal.bright, 0.5 * a);
    ctx.fillRect(x, y - 1, 1, 1); // the finial
    if (size.cloth[0] > 6) ctx.fillRect(x - 1, y, 3, 1);

    const lift = [];
    for (let i = 0; i < cw; i++) {
      const reach = (i + 1) / cw;
      lift.push(Math.round(size.wave * reach * Math.sin(t * 5 - i * 0.4 + phase)));
    }
    const light = fade(pal.accent, 0.42 * a);
    const shade = fade(pal.second, 0.6 * a);
    const edge = fade(pal.line, 0.35 * a);
    for (let i = 0; i < cw; i++) {
      // A column turned from the wind is in shade.
      const slope = i ? lift[i] - lift[i - 1] : 0;
      ctx.fillStyle = slope > 0 ? shade : light;
      const top = y + 1 + lift[i];
      ctx.fillRect(x + 1 + i, top, 1, ch);
      if (size.glyph && i % 2 === 0) {
        // A fringe of gold teeth along the foot of the cloth.
        ctx.fillStyle = edge;
        ctx.fillRect(x + 1 + i, top + ch, 1, 1);
      }
    }
    if (!size.glyph) return;
    const [pixels, gx, gy] = size.glyph;
    ctx.fillStyle = fade(pal.bright, 0.55 * a);
    for (const [px, py] of pixels) ctx.fillRect(x + 1 + gx + px, y + 1 + gy + py + lift[gx + px], 1, 1);
  }
};
