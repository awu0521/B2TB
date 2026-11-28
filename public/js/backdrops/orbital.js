// 2248, the Orbital Age: a quiet starfield, a ringed planet in the top corner, and rocket
// ships gliding across at three depths (the far ones small, slow and dim), each on a
// flickering flame that leaves a dotted trail. Now and then a shooting star.
import { sprite, stamp, rect, random, fade } from './pixels.js';

// The ships, nose to the right. h hull, s its shade, a a lilac stripe, w a lit window, f a fin.
// `engine` is the row the flame comes out of; the flames are right-aligned, three to a flicker.
const SHIPS = {
  // a far-off scout, barely more than a glint
  scout: {
    body: sprite([
      'f.hh...',
      'shhhwhh',
      'f.ss...',
    ]),
    engine: 1,
    flames: [sprite(['dcb']), sprite(['cb']), sprite(['ddcb'])],
  },
  // an old-fashioned rocket: cigar hull, porthole, swept fins
  rocket: {
    body: sprite([
      'ff............',
      'fffhhhhhhh....',
      '.shhhhhhhhhhh.',
      '.shaahhhhwhhhh',
      '.shhhhhhhhhhh.',
      'fffsssssss....',
      'ff............',
    ]),
    engine: 2,
    flames: [
      sprite(['...cb', 'dccbb', '...cb']),
      sprite(['..ccb', 'dcbbb', '..ccb']),
      sprite(['....b', '.dcbb', '....b']),
    ],
  },
  // a long liner with a lilac stripe down its side and a lit bridge
  liner: {
    body: sprite([
      'ff....................',
      'fffhhhhhhh............',
      '.fshhhhhhhhhhhhh......',
      '.shhhhwhwhwhhhwwhhh...',
      'sshaaaaaaaaaaaaaaahhhh',
      '.shhhhhhhhhhhhhhhhh...',
      '.fsssssssssssssss.....',
      'fffsssss..............',
      'ff....................',
    ]),
    engine: 3,
    flames: [
      sprite(['....ccb', '.ddccbb', '....ccb']),
      sprite(['...cccb', 'dddcbbb', '...cccb']),
      sprite(['.....cb', '...dcbb', '.....cb']),
    ],
  },
};

// Three depths of traffic. Speeds are in art pixels a second; `lanes` are bands of the screen's
// height, and keep the big, near ships to its top and bottom, clear of the conversation.
const DEPTHS = [
  { ship: 'scout', alpha: 0.3, speed: [3, 6], slope: 0.3, trail: 9, lanes: [[0.08, 0.92]] },
  { ship: 'rocket', alpha: 0.3, speed: [8, 12], slope: 0.18, trail: 15, lanes: [[0.2, 0.8]] },
  { ship: 'liner', alpha: 0.42, speed: [13, 17], slope: 0.08, trail: 21, lanes: [[0.05, 0.16], [0.84, 0.95]] },
];

// The planet's little moon, lit from the same side.
const MOON = sprite([
  '.mms.',
  'mmmsd',
  'msssd',
  '.sdd.',
]);

const DOT = 3; // the spacing of a trail's dots
const FLICKER = 0.12; // seconds a flame holds each of its shapes
const METEOR = { every: 7, lasts: 0.7, speed: 70, tail: 9 }; // the shooting star

export default () => {
  let w = 0;
  let h = 0;
  let stars = [];
  let ships = [];
  let planet = null;

  // Whether (x, y) falls within the circle about (cx, cy) of radius r.
  function inside(x, y, cx, cy, r) {
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }

  function resize(nw, nh) {
    w = nw;
    h = nh;
    const rand = random(2248);
    const area = w * h;

    // The planet, in the top-right corner and partly off its edges.
    const r = Math.round(Math.max(16, Math.min(52, Math.min(w, h) * 0.2)));
    planet = { x: w - Math.round(r * 0.45), y: Math.round(r * 0.8), r, rx: Math.round(r * 1.85), ry: Math.max(3, Math.round(r * 0.32)), tilt: 0.22 };

    // Stars: most are faint and steady, some twinkle, and a few are glints that flare to a cross.
    stars = [];
    const count = Math.round(area / 1100);
    for (let i = 0; i < count; i++) {
      const x = Math.floor(rand() * w);
      const y = Math.floor(rand() * h);
      const kind = rand();
      if (inside(x, y, planet.x, planet.y, planet.r + 2)) continue;
      stars.push({
        x, y,
        glint: kind < 0.04,
        twinkle: kind < 0.3,
        colour: ['dim', 'line', 'accent', 'dim'][Math.floor(rand() * 4)],
        alpha: 0.12 + rand() * 0.22,
        rate: 0.4 + rand() * 0.9,
        phase: rand() * Math.PI * 2,
      });
    }

    // The ships: a few at each depth, more on a bigger screen. Each flies a loop along its path,
    // the screen's width plus a stretch out of sight, and takes a new lane every time round.
    const counts = [2 + Math.round(area / 120000), 2 + Math.round(area / 150000), w > 260 ? 2 : 1];
    ships = [];
    DEPTHS.forEach((depth, d) => {
      const { body } = SHIPS[depth.ship];
      for (let i = 0; i < counts[d]; i++) {
        const margin = body.w + 6 + depth.trail;
        const length = w + margin * 2 + Math.round(rand() * w * 0.3);
        const speed = depth.speed[0] + rand() * (depth.speed[1] - depth.speed[0]);
        ships.push({
          depth,
          design: SHIPS[depth.ship],
          margin,
          length,
          speed,
          dir: rand() < 0.5 ? 1 : -1,
          // Start somewhere on screen, so the first frame (and the reduced-motion still) has ships.
          offset: margin + (0.1 + 0.8 * ((i + rand() * 0.8) / counts[d])) * w,
          seed: Math.floor(rand() * 1e6),
          flicker: Math.floor(rand() * 3),
        });
      }
    });
  }

  function drawStars(ctx, t, pal) {
    for (const star of stars) {
      let alpha = star.alpha;
      const wave = Math.sin(t * star.rate + star.phase);
      if (star.twinkle) alpha *= wave > 0.6 ? 2.2 : wave > -0.2 ? 1.3 : 0.6; // in three steps
      rect(ctx, star.x, star.y, 1, 1, fade(pal[star.colour], Math.min(alpha, 0.75)));
      if (star.glint && wave > 0.3) {
        const arm = fade(pal.dim, 0.22);
        const reach = wave > 0.8 ? 2 : 1;
        rect(ctx, star.x - reach, star.y, reach, 1, arm);
        rect(ctx, star.x + 1, star.y, reach, 1, arm);
        rect(ctx, star.x, star.y - reach, 1, reach, arm);
        rect(ctx, star.x, star.y + 1, 1, reach, arm);
        rect(ctx, star.x, star.y, 1, 1, fade(pal.bright, 0.7));
      }
    }
  }

  // The planet: banded lilac, lit along its upper left, with a sea-glass ring tilted across it.
  // The ring is drawn in two halves, the far one behind the planet and the near one in front.
  function drawPlanet(ctx, pal) {
    const { x: cx, y: cy, r, rx, ry, tilt } = planet;
    const bands = [[1, 0.12], [0.92, 0.26], [0.84, 0.2], [0.72, 0.1]]; // a ring of rings: [size, alpha]
    const ring = (front) => {
      for (const [size, alpha] of bands) {
        const colour = fade(pal.lineDeep, alpha);
        const across = Math.round(rx * size);
        let prev = null;
        for (let dx = -across; dx <= across; dx++) {
          const spread = ry * size * Math.sqrt(1 - (dx / across) ** 2);
          const y = Math.round(cy + dx * tilt + (front ? spread : -spread));
          const x = cx + dx;
          const top = prev === null ? y : Math.min(prev + 1, y);
          const bottom = prev === null ? y : Math.max(prev - 1, y);
          prev = y;
          if (!front && inside(x, y, cx, cy, r)) continue; // hidden behind the planet
          rect(ctx, x, top, 1, bottom - top + 1, colour);
        }
      }
    };
    ring(false);
    const lit = r * 0.14; // the shadow is the planet shifted down and right; what it leaves is lit
    for (let dy = -r; dy <= r; dy++) {
      const half = Math.floor(Math.sqrt(r * r - dy * dy));
      const left = cx - half;
      const right = cx + half;
      const sy = dy - lit;
      const shadowHalf = Math.abs(sy) <= r ? Math.floor(Math.sqrt(r * r - sy * sy)) : -1;
      const edge = shadowHalf < 0 ? right + 1 : Math.max(left, cx + lit - shadowHalf);
      const band = Math.floor((dy + r) / Math.max(3, Math.round(r / 5))) % 3;
      const body = band === 1 ? fade(pal.second, 0.32) : band === 2 ? fade(pal.second, 0.24) : fade(pal.rule, 0.4);
      if (edge > left) rect(ctx, left, cy + dy, edge - left, 1, fade(pal.accent, 0.24));
      if (right >= edge) rect(ctx, edge, cy + dy, right - edge + 1, 1, body);
    }
    ring(true);
    ctx.globalAlpha = 0.3;
    stamp(ctx, MOON, cx - r - 12, cy + r + 2, { m: pal.textHi, s: pal.dim, d: pal.second });
    ctx.globalAlpha = 1;
  }

  function drawShip(ctx, t, pal, ship) {
    const { depth, design, margin, length, speed, dir } = ship;
    const { body, engine, flames } = design;
    const travelled = ship.offset + speed * t;
    const lap = Math.floor(travelled / length);
    const along = Math.round(travelled - lap * length) - margin; // the tail's distance across

    // This lap's lane and climb, the same for every frame of it.
    const pick = random(ship.seed + lap * 7919);
    const [lo, hi] = depth.lanes[Math.floor(pick() * depth.lanes.length)];
    const slope = (pick() * 2 - 1) * Math.min(depth.slope, (h * 0.25) / Math.max(w, 1));
    const lane = (lo + pick() * (hi - lo)) * h;
    const height = (p) => Math.round(lane + slope * (p - w / 2));
    const screenX = (p, size) => (dir > 0 ? p : w - p - size);

    const y = height(along) - Math.floor(body.h / 2);
    if (along < -body.w - depth.trail - 8 || along > w + 8) return;

    // The trail: dots fixed where the ship passed, fading out behind it.
    const flame = flames[(Math.floor(t / FLICKER) + ship.flicker) % flames.length];
    const start = along - flame.w - 2;
    for (let p = Math.floor(start / DOT) * DOT; p > start - depth.trail; p -= DOT) {
      const fadeOut = 1 - (start - p) / depth.trail;
      const dy = height(p) - Math.floor(body.h / 2) + engine + Math.floor(flame.h / 2);
      rect(ctx, screenX(p, 1), dy, 1, 1, fade(pal.line, depth.alpha * 0.8 * fadeOut));
    }

    ctx.globalAlpha = depth.alpha + 0.25;
    stamp(ctx, flame, screenX(along - flame.w, flame.w), y + engine, { b: pal.bright, c: pal.line, d: pal.accent }, dir < 0);
    ctx.globalAlpha = depth.alpha;
    stamp(ctx, body, screenX(along, body.w), y, { h: pal.dim, s: pal.second, a: pal.accent, w: pal.line, f: pal.accent }, dir < 0);
    ctx.globalAlpha = 1;
  }

  // A shooting star every few seconds, though not every time: a bright head on a fading tail,
  // falling two across for each one down.
  function drawMeteor(ctx, t, pal) {
    const round = Math.floor(t / METEOR.every);
    const pick = random(round * 131 + 7);
    if (pick() < 0.4) return;
    const begins = round * METEOR.every + pick() * (METEOR.every - METEOR.lasts);
    const age = t - begins;
    if (age < 0 || age > METEOR.lasts) return;
    const dir = pick() < 0.5 ? 1 : -1;
    const x0 = w * (0.15 + pick() * 0.7);
    const y0 = h * pick() * 0.4;
    const run = Math.round(age * METEOR.speed / 2);
    const life = 1 - age / METEOR.lasts;
    for (let k = 0; k <= METEOR.tail; k++) {
      const step = run - k;
      if (step < 0) break;
      const alpha = (k === 0 ? 0.75 : 0.4 * (1 - k / METEOR.tail)) * life;
      rect(ctx, x0 + dir * step * 2, y0 + step, 2, 1, fade(k === 0 ? pal.bright : pal.dim, alpha));
    }
  }

  return {
    fps: 10,
    resize,
    draw(ctx, t, pal) {
      drawStars(ctx, t, pal);
      drawPlanet(ctx, pal);
      drawMeteor(ctx, t, pal);
      for (const ship of ships) drawShip(ctx, t, pal, ship);
    },
  };
};
