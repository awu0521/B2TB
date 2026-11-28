// Now and then a time machine glitches into the chat: the screen jolts and tears, and a card in
// the era's own words asks whether the traveller would like to go back to their own time. Yes
// opens the minigame (game/?from=<year>): reach 88 mph and it glitches back here in the next
// era; crash and it comes back to the same one (arriveFromGame in chat.js).
// Add ?glitch to the address to have it come within a couple of seconds.

import { state, eraById } from './store.js';
import { $, mascot } from './dom.js';

const FIRST_MS = [30_000, 90_000]; // the first glitch comes after half a minute to a minute and a half
const AGAIN_MS = FIRST_MS;          // and, if waved off, again just as soon
const RETRY_MS = 20_000;            // the chat is busy: look again shortly
const SOON_MS = 1500;               // with ?glitch in the address
const JOLT_MS = 650;                // the screen jolt (styles.css, section 10b)
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');

let timer = null;
let soon = new URLSearchParams(location.search).has('glitch');
const between = ([a, b]) => a + Math.random() * (b - a);

export function initGlitch() {
  $('#glitch-go').addEventListener('click', go);
  $('#glitch-stay').addEventListener('click', dismiss);
  $('#glitch').addEventListener('keydown', (event) => { if (event.key === 'Escape') dismiss(); });
}

/** Starts the countdown to the next glitch; the chat calls this whenever it is shown. */
export function scheduleGlitch(ms = soon ? SOON_MS : between(FIRST_MS)) {
  soon = false;
  clearTimeout(timer);
  timer = setTimeout(appear, ms);
}

// Never in the middle of something: a reply streaming, a half-typed message, a trip through
// time, another screen, or a tab nobody is looking at.
function busy() {
  return $('#chat').hidden || document.hidden || state.run || !$('#warp').hidden
    || !$('#glitch').hidden || $('#input').value.trim() !== '';
}

function appear() {
  if (busy()) return scheduleGlitch(RETRY_MS);
  $('#glitch-bot').replaceChildren(mascot(eraById(state.era)));
  $('#glitch').hidden = false;
  jolt();
  $('#glitch-go').focus();
}

function dismiss() {
  $('#glitch').hidden = true;
  jolt();
  scheduleGlitch(between(AGAIN_MS));
  $('#input').focus();
}

function go() {
  jolt();
  const url = `game/?from=${encodeURIComponent(state.era)}`;
  setTimeout(() => { location.href = url; }, REDUCED_MOTION.matches ? 0 : JOLT_MS);
}

function jolt() {
  if (REDUCED_MOTION.matches) return;
  const { classList } = document.body;
  classList.remove('glitching');
  void document.body.offsetWidth; // restart the animation
  classList.add('glitching');
  setTimeout(() => classList.remove('glitching'), JOLT_MS);
}
