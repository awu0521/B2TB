// The era's animated scene behind the conversation: a pixel-art canvas, three screen pixels to
// each of its own, painted from the era's palette in styles.css. Each era's scene is its own
// module in backdrops/ (see SCENES); this file only runs them.
//
// A scene module's default export makes a scene: () => ({ fps, resize(w, h), draw(ctx, t, pal) }).
//   fps     how often it is redrawn; low, for a stepped, retro motion
//   resize  the canvas's size in art pixels, before the first draw and on every change
//   draw    paints the frame at `t` seconds onto a cleared canvas. `pal` is the era's palette
//           as it stands right now (its colours fade from era to era, so read it every frame).
//           A frame depends on `t` alone, never on the frames before it, so that the still
//           shown when the system asks for reduced motion is a full scene.
// The scene sits behind the text, so it paints itself faint (globalAlpha, the darker colours).

const SCALE = 3; // screen pixels per art pixel, the step of every pixel frame in styles.css

// Keyed by data-era; an era not listed here has a plain background.
const SCENES = {
  1085: () => import('./backdrops/song.js'),
  1885: () => import('./backdrops/saloon.js'),
  1999: () => import('./backdrops/matrix.js'),
  2248: () => import('./backdrops/orbital.js'),
};

// The palette entries a scene may use, by their names in styles.css.
const COLOURS = ['bg', 'bg-deep', 'ink', 'line', 'line-deep', 'bright', 'text', 'text-hi',
  'accent', 'danger', 'second', 'rule', 'dim'];
const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');

export function initBackdrop(canvas) {
  const ctx = canvas.getContext('2d');
  let scene = null;
  let era = null;
  let w = 0;
  let h = 0;
  let last = -Infinity;
  let frame = 0;
  const start = performance.now();

  function palette() {
    const style = getComputedStyle(document.documentElement);
    return Object.fromEntries(COLOURS.map((name) => [camel(name), style.getPropertyValue(`--${name}`).trim()]));
  }

  function paint(t) {
    ctx.clearRect(0, 0, w, h);
    if (scene && w && h) {
      ctx.save();
      scene.draw(ctx, t, palette());
      ctx.restore();
    }
  }

  function tick(now) {
    frame = 0;
    if (!scene || REDUCED_MOTION.matches) return;
    const t = (now - start) / 1000;
    if (t - last >= 1 / scene.fps) {
      last = t;
      paint(t);
    }
    frame = requestAnimationFrame(tick);
  }

  function run() {
    cancelAnimationFrame(frame);
    last = -Infinity;
    if (REDUCED_MOTION.matches) paint(0);
    else frame = requestAnimationFrame(tick);
  }

  function resize() {
    const box = canvas.parentElement.getBoundingClientRect();
    const nw = Math.ceil(box.width / SCALE);
    const nh = Math.ceil(box.height / SCALE);
    if (nw === w && nh === h) return;
    w = nw;
    h = nh;
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = `${w * SCALE}px`;
    canvas.style.height = `${h * SCALE}px`;
    if (!w || !h) return; // the chat screen is hidden
    scene?.resize(w, h);
    run();
  }

  async function setEra(next) {
    if (next === era) return;
    era = next;
    const load = SCENES[next];
    const made = load ? (await load()).default() : null;
    if (era !== next) return; // the dial moved on while the scene loaded
    scene = made;
    if (scene && w && h) scene.resize(w, h);
    run();
  }

  new ResizeObserver(resize).observe(canvas.parentElement);
  REDUCED_MOTION.addEventListener('change', run);
  // setTheme() in dom.js names the era; until it does, the page has the 1885 look.
  const root = document.documentElement;
  new MutationObserver(() => setEra(root.dataset.era ?? '1885')).observe(root, { attributeFilter: ['data-era'] });
  setEra(root.dataset.era ?? '1885');
}
