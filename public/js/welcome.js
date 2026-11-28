// Welcome screen: a modern-looking chat page. Sending a prompt, or clicking any button on it,
// plays the trip into the past (playTrip) and then hands over to app.js, which opens a new,
// empty chat in the oldest era (see oldestEra in store.js). The page is only a decoy: nothing
// typed or done here is sent to a model or saved as a chat; the text is thrown away.

import { $ } from './dom.js';

const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
const TRIP_LINE = 'Wait what is going on?';
const TOP_SPEED = 88;
const GAUGE_MAX = 100;     // the speedometer's scale runs 0..100 mph
const GAUGE_SWEEP = 120;   // the needle turns this many degrees either side of straight up
// The trip, in ms from the click. The heading glitches and types out TRIP_LINE; the
// speedometer comes up and climbs to 88, then gets a second to rattle and smoke on its own.
// A portal opens in the middle of the screen, facing the viewer, and the car drives in from
// the left along a lane just below it, as if to pass by. From `caught` the portal's pull,
// stronger than the car, bends it off its lane: it carries on past the portal for a moment,
// is dragged back, and from `sucked` shrinks into the eye (gone by `inside`).
// The portal grows to fill the screen; at the flash the chat screen takes over behind it.
const T = { type: 0, gauge: 700, climb: 900, top: 4300, portal: 5000, car: 5200, caught: 6000, sucked: 6950, inside: 7600, flash: 8900, end: 10000 };
const TYPE_MS = 1100;      // to type out the whole line
// The portal's size (× the 357px swirl): when it has opened, and when the car is all the way in.
const PORTAL_OPEN = 1.7;
const PORTAL_FULL = 2.6;

let handlers; // { onTravel() }, supplied by app.js
let tripping = false;

export function initWelcome(options) {
  handlers = options;
  loadCar();
  const input = $('#gpt-input');

  $('#gpt-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) travel();
  });
  input.addEventListener('keydown', (event) => {
    // Enter sends, Shift+Enter is a newline; leave IME composition alone.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (input.value.trim()) travel();
  });
  input.addEventListener('input', fit);
  // Clicking the pill around the box puts the caret in it.
  $('#gpt-form').addEventListener('click', (event) => { if (!event.target.closest('button')) input.focus(); });

  // Every other button on the page starts the trip too.
  $('#welcome').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.type === 'submit') return; // the send arrow goes through the form
    travel();
  });
}

export function showWelcome() {
  $('#welcome').classList.remove('is-glitching', 'is-speeding');
  const heading = $('.gpt-heading');
  heading.classList.remove('is-retro');
  heading.textContent = 'Where should we begin?';
  fit();
  $('#gpt-input').focus();
}

function travel() {
  if (tripping) return;
  tripping = true;
  $('#gpt-input').value = ''; // discarded: the welcome page's text never reaches a chat
  fit();
  const arrive = () => handlers.onTravel();
  if (REDUCED_MOTION.matches) {
    tripping = false;
    return arrive();
  }
  playTrip(arrive).finally(() => { tripping = false; });
}

// The time car is an SVG. It is read as text and shown from a data: URL so that it draws
// whatever content type the server sends (a server started before .svg was added to
// server/static.js sends it as application/octet-stream, which browsers will not draw).
async function loadCar() {
  const img = $('#trip-car-img');
  try {
    const response = await fetch('assets/time-car.svg');
    if (!response.ok) throw new Error(response.statusText);
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await response.text())}`;
  } catch {
    img.src = 'assets/time-car.svg'; // let the browser try it directly
  }
}

// ---------- Sound ----------
// The trip plays one sound file of your own, if there is one: put it at TRIP_SOUND (any audio
// you are licensed to use). It fades in over SOUND_FADE_IN_MS as the trip starts and fades out
// at the flash; with no file there, the trip is simply silent. The file itself is not changed.

const TRIP_SOUND = 'assets/time-travel.mp3';
const TRIP_VOLUME = 0.8;
const SOUND_FADE_IN_MS = 1500;

// Must be called while the click that started the trip still counts: browsers only allow sound
// that follows something the user did.
function startSound() {
  const audio = new Audio(TRIP_SOUND);
  audio.volume = 0;
  audio.play().catch(() => {}); // no file, or the browser said no: carry on silently
  rampVolume(audio, TRIP_VOLUME, SOUND_FADE_IN_MS);
  return audio;
}

// Fades the sound out over `ms`, then stops it.
function fadeSound(audio, ms) {
  rampVolume(audio, 0, ms, () => audio.pause());
}

// Moves the volume in a straight line to `to` over `ms`. A new ramp takes over from one still
// running (the fade-out can start before the fade-in has finished), and the volume is kept
// within 0..1, which is all the browser accepts.
const ramps = new WeakMap(); // audio → the ramp currently driving its volume
function rampVolume(audio, to, ms, done) {
  const ramp = {};
  ramps.set(audio, ramp);
  const from = audio.volume;
  const start = performance.now();
  const step = (now) => {
    if (ramps.get(audio) !== ramp) return; // replaced by a newer ramp
    const t = Math.min(1, (now - start) / ms);
    audio.volume = Math.min(1, Math.max(0, from + (to - from) * t));
    if (t < 1) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}

// ---------- The trip ----------

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function playTrip(arrive) {
  const sound = startSound();
  const welcome = $('#welcome');
  const trip = $('#trip');
  const start = performance.now();
  const at = (ms) => wait(Math.max(0, ms - (performance.now() - start)));

  setSpeed(0);
  // Clear anything left from an earlier trip first: once the overlay shows, its own CSS
  // animations (such as the portal's spin) start, and must not be cancelled.
  trip.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  trip.hidden = false;
  welcome.classList.add('is-glitching');
  typeHeading();
  trackShake(start);

  await at(T.gauge);
  welcome.classList.add('is-speeding');
  placeGauge();
  $('.trip-gauge').animate({ opacity: [0, 1], transform: ['translateX(-50%) scale(0.9)', 'translateX(-50%) scale(1)'] },
    { duration: 400, easing: 'ease-out', fill: 'forwards' });

  await at(T.climb);
  await climb(T.top - T.climb);
  // 88: the speedometer shakes and starts smoking.
  $('.trip-gauge').classList.add('is-88');
  const gaugeSmoke = gaugeVents();

  // Then the smoke stops, the gauge drops away, and the car comes in once its last puffs have cleared.
  await at(T.car - 700);
  gaugeSmoke.stop();
  await at(T.car - 300);
  $('.trip-gauge').animate({ opacity: [1, 0], transform: ['translateX(-50%)', 'translateX(-50%) translateY(24px) scale(0.92)'] },
    { duration: 400, easing: 'ease-in', fill: 'forwards' });
  await at(T.car);

  // The portal opens in the middle of the screen, facing the viewer, level with the car.
  const car = $('#trip-car');
  const carBox = car.getBoundingClientRect();
  const portal = { x: innerWidth / 2, y: carBox.top + carBox.height / 2 };
  const swirl = $('.trip-swirl');
  Object.assign(swirl.style, { left: `${portal.x}px`, top: `${portal.y}px` });
  // It opens big, keeps growing the whole time the car is pulled in, then swallows the screen:
  // one smooth zoom from start to end (portalGrowth). Its spin is a steady CSS animation on the
  // picture; this only grows and fades it.
  swirl.animate(portalGrowth(), { duration: T.end - T.portal, fill: 'forwards' });

  // Car: drives in from the left, then is pulled off its lane and into the eye (carPath).
  car.style.transformOrigin = 'right center'; // its nose, which is what goes in first
  car.animate(carPath(carBox), { duration: T.inside - T.car, fill: 'forwards' });
  // A trail of tyre smoke puffs from the rear wheel until it is sucked in.
  const carSmoke = smokeFrom(() => {
    const box = $('#trip-car img').getBoundingClientRect();
    return [{ x: box.left + box.width * 0.2, y: box.top + box.height * 0.84 }];
  }, 40);
  await at(T.sucked);
  carSmoke.stop();

  await at(T.flash - 150);
  $('#trip-flash').animate({ opacity: [0, 1, 1, 0], offset: [0, 0.12, 0.3, 1] }, { duration: T.end - T.flash + 150, fill: 'forwards' });
  fadeSound(sound, T.end - T.flash);
  await at(T.flash + 50);
  // Behind the flash: the welcome screen goes and the Back to the Bot screen comes in.
  await arrive();

  await at(T.end);
  trip.hidden = true;
  trip.getAnimations({ subtree: true }).forEach((animation) => animation.cancel());
  trip.querySelectorAll('.trip-puff').forEach((puff) => puff.remove());
  $('.trip-gauge').classList.remove('is-88');
}

// The portal's size over the whole trip, as one smooth curve: it opens to PORTAL_OPEN, grows to
// PORTAL_FULL as the car goes in, then to 12 at the flash and 14 at the end. The sizes are joined
// by a monotone cubic through them in log scale (so growth reads evenly, like a steady zoom),
// which never overshoots and has no sudden change of speed anywhere, sampled every 40ms.
function portalGrowth() {
  const points = [
    [T.portal, 0.05], [T.car + 500, PORTAL_OPEN], [T.inside, PORTAL_FULL], [T.flash, 12], [T.end, 14],
  ].map(([t, size]) => [t, Math.log(size)]);
  // Fritsch–Carlson slopes, so the curve only ever grows.
  const secants = points.slice(1).map(([t, v], i) => (v - points[i][1]) / (t - points[i][0]));
  const slopes = points.map((_, i) => {
    if (i === 0) return secants[0];
    if (i === points.length - 1) return secants.at(-1);
    const [a, b] = [secants[i - 1], secants[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  const sizeAt = (t) => {
    // The segment t falls in (the last one for t at the very end).
    const i = Math.min(points.length - 2, Math.max(0, points.findLastIndex(([pt]) => pt <= t)));
    const [[t0, v0], [t1, v1]] = [points[i], points[i + 1]];
    const h = t1 - t0;
    const u = (t - t0) / h;
    const value = (2 * u ** 3 - 3 * u ** 2 + 1) * v0 + (u ** 3 - 2 * u ** 2 + u) * h * slopes[i]
      + (-2 * u ** 3 + 3 * u ** 2) * v1 + (u ** 3 - u ** 2) * h * slopes[i + 1];
    return Math.exp(value);
  };
  const span = T.end - T.portal;
  const frames = [];
  for (let t = T.portal; t <= T.end; t += 40) {
    const fadeIn = Math.min(1, (t - T.portal) / 400);
    const fadeOut = t > T.flash ? 1 - (t - T.flash) / (T.end - T.flash) : 1;
    frames.push({ offset: (t - T.portal) / span, transform: `scale(${sizeAt(t).toFixed(4)})`, opacity: Math.min(fadeIn, fadeOut) });
  }
  frames.at(-1).offset = 1;
  return frames;
}

// The car's keyframes, from the left edge to the eye of the portal (the middle of the screen,
// level with where the car rests). Positions are for the car's nose, relative to the eye.
// It drives straight along a lane below the portal until T.caught; then it follows a curve
// that would carry it on past the portal, but bends up and back into the eye: the pull wins
// over the car's own speed. It keeps facing forward, tilting toward the eye as it is dragged,
// and from T.sucked shrinks away into the eye.
function carPath(carBox) {
  const width = innerWidth;
  const lane = Math.min(170, carBox.height * 1.05);
  const toFrames = (ms) => (ms - T.car) / (T.inside - T.car);
  // translate() that puts the nose at (x, y) from the eye; at rest the car is centred on it.
  const place = (x, y) => `translate(${(x - carBox.width / 2).toFixed(1)}px, ${y.toFixed(1)}px)`;
  const frames = [
    { offset: 0, transform: `${place(-width / 2 - 20, lane)} rotate(0deg)` },
    { offset: toFrames(T.caught), transform: `${place(-0.22 * width, lane)} rotate(0deg)` },
  ];
  // A cubic Bézier from the end of the straight to the eye: its first control point is far
  // ahead along the lane (where the car wants to go), its second up past the portal (the pull).
  const [p0, p1, p2, p3] = [[-0.22 * width, lane], [0.16 * width, lane], [0.12 * width, -0.05 * width], [0, 0]];
  const bezier = (u, i) => (1 - u) ** 3 * p0[i] + 3 * (1 - u) ** 2 * u * p1[i] + 3 * (1 - u) * u ** 2 * p2[i] + u ** 3 * p3[i];
  const startU = toFrames(T.caught);
  const suckedU = (T.sucked - T.caught) / (T.inside - T.caught);
  const STEPS = 24;
  for (let n = 1; n <= STEPS; n++) {
    const u = n / STEPS;
    const x = bezier(u, 0);
    const y = bezier(u, 1);
    // Tilt toward the eye as it is pulled up, never more than a lean.
    const tilt = Math.max(-16, Math.min(0, (y - lane) * 0.12));
    // Shrunk evenly to nothing once it is being sucked in (no stretching).
    const k = Math.max(0, (u - suckedU) / (1 - suckedU));
    const size = 1 - k * 0.98;
    frames.push({
      offset: startU + (1 - startU) * u,
      transform: `${place(x, y)} rotate(${tilt.toFixed(1)}deg) scale(${size.toFixed(3)})`,
      opacity: k > 0.85 ? 1 - (k - 0.85) / 0.15 : 1,
    });
  }
  return frames;
}

// Lets out puffs of smoke every `everyMs` at the points where() gives (an array of
// { x, y, pixel, rise, spread }), until stop() is called. Nothing about a puff is random: the
// same moment always makes the same puff, so the smoke is even and orderly.
function smokeFrom(where, everyMs) {
  const timer = setInterval(() => where().forEach(puff), everyMs);
  return { stop: () => clearInterval(timer) };
}

// The speedometer's smoke: five vents spaced evenly along the top of the dial, all puffing
// together at a steady beat. Each cloud rises straight up and fans out evenly to its own side,
// so the column is symmetrical.
const VENTS = [-0.5, -0.25, 0, 0.25, 0.5];
function gaugeVents() {
  return smokeFrom(() => {
    const box = $('#trip-dial').getBoundingClientRect();
    const cx = box.left + box.width / 2;
    return VENTS.map((v) => ({
      x: cx + v * box.width * 0.7,
      y: box.top + box.height * (0.22 - 0.12 * Math.cos(v * Math.PI)), // follows the dial's curve
      pixel: true,
      rise: true,
      spread: v,
    }));
  }, 90);
}

function puff({ x, y, pixel = false, rise = false, spread = 0 }) {
  const node = document.createElement('div');
  node.className = pixel ? 'trip-puff is-pixel' : 'trip-puff';
  Object.assign(node.style, { left: `${x}px`, top: `${y}px` });
  if (pixel) node.style.fontSize = '5px'; // the size of one pixel of the cloud
  else Object.assign(node.style, { width: '30px', height: '30px' });
  $('#trip').append(node);
  const driftX = rise ? spread * 80 : -20;
  const driftY = rise ? -60 : -16;
  node.animate({
    transform: ['translate(-50%, -50%) scale(0.4)', `translate(calc(-50% + ${driftX}px), calc(-50% + ${driftY}px)) scale(2)`],
    opacity: [0.9, 0.75, 0],
    offset: [0, 0.4, 1],
  }, { duration: 1100, easing: 'ease-out', fill: 'forwards' }).finished.then(() => node.remove(), () => node.remove());
}

// Centres the speedometer on the screen, just under the heading. Called every frame
// while it is up, since the heading grows a line as it types.
function placeGauge() {
  const heading = $('.gpt-heading').getBoundingClientRect();
  const { style } = $('.trip-gauge');
  style.left = `${innerWidth / 2}px`; // the middle of the whole screen, like the heading
  style.top = `${heading.bottom + 90}px`; // room for the smoke to rise without touching the text
}

// The heading switches to the retro font and types out TRIP_LINE, block caret and all.
function typeHeading() {
  const heading = $('.gpt-heading');
  heading.classList.add('is-retro');
  const caret = document.createElement('span');
  caret.className = 'trip-caret';
  let shown = 0;
  const tick = setInterval(() => {
    shown += 1;
    const text = TRIP_LINE.slice(0, shown);
    heading.dataset.text = text;
    heading.replaceChildren(text, caret);
    if (shown >= TRIP_LINE.length) {
      clearInterval(tick);
      setTimeout(() => caret.remove(), 400); // finished: no caret left blinking
    }
  }, TYPE_MS / TRIP_LINE.length);
}

// The shaking and glitching grow with the trip: gentle at first, violent by the time the portal opens.
function trackShake(start) {
  const welcome = $('#welcome');
  const trip = $('#trip');
  const step = () => {
    const progress = Math.min(1, (performance.now() - start) / T.portal);
    welcome.style.setProperty('--shake', (0.6 + progress * progress * 2.4).toFixed(2));
    trip.style.setProperty('--glitch', (0.4 + progress * 0.6).toFixed(2)); // scanline strength
    placeGauge();
    if (progress < 1 && tripping) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// 0 to 88 mph, picking up speed as it goes.
function climb(duration) {
  return new Promise((resolve) => {
    const from = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - from) / duration);
      setSpeed(TOP_SPEED * (t ** 1.7));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

function setSpeed(mph) {
  $('#trip-mph').textContent = String(Math.floor(mph)).padStart(2, '0');
  paintDial(mph);
}

// ---------- The speedometer, painted pixel by pixel ----------
// The dial is worked out one pixel at a time on a 96×96 canvas, with no smoothing anywhere,
// and CSS scales it up with hard edges, so every part of it is chunky pixels. Angles are in
// degrees clockwise from straight up; the scale runs from -GAUGE_SWEEP (0 mph) to +GAUGE_SWEEP.

const DIAL_W = 96;
const DIAL_H = 96;
const CX = 48;
const CY = 48;
const HOT = 80; // the red zone starts here

// 3×5 pixel font, one string of rows per glyph.
const GLYPHS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111',
  4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001001001001',
  8: '111101111101111', 9: '111101111001111', M: '101111111101101', P: '110101110100100',
  H: '101101111101101',
};

const hex = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const COLOR = Object.fromEntries(Object.entries({
  rimLight: '#fce5c0', rimMid: '#b08a6e', rimDark: '#5a4038', rimEdge: '#2a1c1e',
  face: '#1c1418', faceInner: '#241a1f', tick: '#f2cba0', hot: '#ff6b5b', unit: '#b5957f',
  cool: '#4be3f2', warm: '#fcc37e', red: '#ff3b3b', coolDim: '#173c42', warmDim: '#4a3a26', redDim: '#4a1a1c',
  needle: '#ff3b3b', needleTip: '#ffb0a0', hub: '#8c6a55', hubLight: '#fce5c0',
}).map(([name, value]) => [name, hex(value)]));

const mphToAngle = (mph) => -GAUGE_SWEEP + (2 * GAUGE_SWEEP * mph) / GAUGE_MAX;
const angleToMph = (angle) => ((angle + GAUGE_SWEEP) / (2 * GAUGE_SWEEP)) * GAUGE_MAX;
const zone = (mph) => (mph < 55 ? 'cool' : mph < HOT ? 'warm' : 'red');

let dialPixels = null; // ImageData for the canvas

function paintDial(speed) {
  const canvas = $('#trip-dial');
  const ctx = canvas.getContext('2d');
  dialPixels ??= ctx.createImageData(DIAL_W, DIAL_H);
  const { data } = dialPixels;
  const needle = (mphToAngle(speed) * Math.PI) / 180;
  const [nx, ny] = [Math.sin(needle), -Math.cos(needle)];

  for (let y = 0; y < DIAL_H; y++) {
    for (let x = 0; x < DIAL_W; x++) {
      const dx = x + 0.5 - CX;
      const dy = y + 0.5 - CY;
      const d = Math.hypot(dx, dy);
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI;
      const onScale = Math.abs(angle) <= GAUGE_SWEEP;
      const mph = angleToMph(angle);
      let color = null;

      if (d > 46) color = null;
      else if (d > 45) color = COLOR.rimEdge;
      else if (d > 42) color = dy < -15 ? COLOR.rimLight : dy < 15 ? COLOR.rimMid : COLOR.rimDark;
      else color = d < 22 ? COLOR.faceInner : COLOR.face;

      // The coloured zones, lit up to the current speed.
      if (onScale && d >= 35 && d <= 39) color = COLOR[mph <= speed ? zone(mph) : `${zone(mph)}Dim`];
      // Tick marks every 5 mph, longer every 10.
      if (onScale && d >= 27 && d <= 33) {
        const mark = Math.round(mph / 5) * 5;
        const gap = Math.abs(mph - mark) * ((2 * GAUGE_SWEEP) / GAUGE_MAX) * (Math.PI / 180) * d;
        if (gap < 0.75 && (mark % 10 === 0 || d >= 30)) color = mark >= HOT ? COLOR.hot : COLOR.tick;
      }
      // The needle, with a short tail, then the hub over it.
      const along = dx * nx + dy * ny;
      const across = Math.abs(dx * ny - dy * nx);
      if (along > -5 && along < 34 && across < (along > 24 ? 0.6 : 1.1)) color = along > 28 ? COLOR.needleTip : COLOR.needle;
      if (d <= 3.5) color = d <= 1.8 ? COLOR.hubLight : COLOR.hub;

      const i = (y * DIAL_W + x) * 4;
      if (color) {
        [data[i], data[i + 1], data[i + 2]] = color;
        data[i + 3] = 255;
      } else {
        data[i + 3] = 0;
      }
    }
  }

  // Numbers every 20 mph inside the ticks, in the pixel font. (MPH is on the readout below.)
  for (let mph = 0; mph <= GAUGE_MAX; mph += 20) {
    const angle = (mphToAngle(mph) * Math.PI) / 180;
    stamp(String(mph), CX + Math.sin(angle) * 20, CY - Math.cos(angle) * 20, mph >= HOT ? COLOR.hot : COLOR.tick);
  }
  ctx.putImageData(dialPixels, 0, 0);
}

// Writes text centred on (cx, cy) in the 3×5 font into dialPixels.
function stamp(text, cx, cy, color) {
  const { data } = dialPixels;
  const left = Math.round(cx - (text.length * 4 - 1) / 2);
  const top = Math.round(cy - 2.5);
  [...text].forEach((char, n) => {
    const rows = GLYPHS[char];
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (rows[r * 3 + c] !== '1') continue;
        const i = ((top + r) * DIAL_W + left + n * 4 + c) * 4;
        [data[i], data[i + 1], data[i + 2]] = color;
        data[i + 3] = 255;
      }
    }
  });
}

// Grow the box with its text (CSS caps the height), and swap the voice button for a send
// arrow once there is something to send.
function fit() {
  const input = $('#gpt-input');
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
  input.style.overflowY = input.scrollHeight > input.clientHeight + 1 ? 'auto' : 'hidden';
  const empty = !input.value.trim();
  $('#gpt-form .gpt-voice').hidden = !empty;
  $('#gpt-form .gpt-send').hidden = empty;
}
