// Chat screen: sidebar, time dial, transcript, composer, and the streaming run.
// state.messages is the source of truth; renderMessage() turns one message
// into DOM and is re-run for a message whenever it changes.

import * as api from './api.js';
import { MAX_ATTACHMENTS, MAX_ATTACHMENT_BYTES, MAX_ATTACHMENT_MB } from './attachment-limits.js';
import { state, remember, providerById, eraById, say, sayWith } from './store.js';
import { renderMarkdown } from './markdown.js';
import { $, h, icon, mascot, setTheme } from './dom.js';
import { initHistory, refreshHistory, renderHistory } from './history.js';
import { initGlitch, scheduleGlitch } from './glitch.js';

const RENDER_INTERVAL_MS = 30;   // streamed deltas are painted at most this often
const NEAR_BOTTOM_PX = 40;
const QUIET_SECONDS = 5;         // a wait longer than this gets a seconds counter
const WARP_MS = 2400;            // length of the time-travel transition
// The trip, as fractions of WARP_MS. The portal opens on a few sparks and its swirl winds up.
// The old era's bot is pulled along a spiral into the eye, and is gone as the swirl peaks in a
// flash. Behind the flash the screen is redrawn for the new era (its colours fade over, see
// styles.css). The swirl unwinds, the new era's bot is released along the same spiral back to
// where it stands on the page, and the portal closes over a bot that is already in place.
const WARP = { open: 0.08, pull: 0.1, peak: 0.47, release: 0.52, landed: 0.88, close: 0.9 };
const SWIRL_FRAMES = 12;         // in sparkle-frames.png: a few sparks first, the full swirl last
const STANDING = 'rotate(0deg) scale(1)';
const IN_THE_EYE = 'rotate(360deg) scale(0)'; // one turn clockwise, the way the swirl's arms run inward
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
const NARROW = matchMedia('(max-width: 760px)'); // matches the small-screen rules in styles.css

let onLeave;                     // () => void: back to the login screen
const nodes = new Map();         // message → its element in the transcript
const dirty = new Set();         // messages changed since the last paint
let paintTimer = null;
let lastLength = 0;              // transcript scroll length after the previous follow()
let arrival = null;              // timer for the redraw in the middle of a time-travel transition
let pendingFiles = [];

export function initChat(options) {
  onLeave = options.onLeave;
  $('#composer').addEventListener('submit', (event) => {
    event.preventDefault();
    if (state.run) stop(); else sendMessage();
  });
  $('#input').addEventListener('keydown', (event) => {
    // Enter sends, Shift+Enter is a newline; leave IME composition alone.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    if (!state.run) sendMessage();
  });
  $('#input').addEventListener('input', fitInput);
  const fileInput = $('#attachment-input');
  $('#btn-attach').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const files = [...pendingFiles, ...fileInput.files];
    fileInput.value = '';
    if (files.length > MAX_ATTACHMENTS || files.reduce((total, file) => total + file.size, 0) > MAX_ATTACHMENT_BYTES) {
      setAttachmentError(sayWith('attachLimit', { max: MAX_ATTACHMENTS, mb: MAX_ATTACHMENT_MB }));
      return;
    }
    setPendingFiles(files);
  });
  $('#transcript').addEventListener('scroll', onScroll);
  $('#transcript').addEventListener('wheel', onWheel, { passive: false });
  $('#btn-latest').addEventListener('click', () => follow(true));
  // Web fonts that arrive after the transcript is drawn (the Chinese one comes in pieces, as
  // new characters turn up) change its length; keep the view at the end if it was there.
  document.fonts.addEventListener('loadingdone', () => follow());
  $('#btn-new').addEventListener('click', newChat);
  $('#btn-menu').addEventListener('click', toggleSidebar);
  $('#btn-scrim').addEventListener('click', toggleSidebar);
  // "Toggled" means the opposite thing on each side of the breakpoint, so crossing it starts afresh.
  NARROW.addEventListener('change', () => document.body.classList.remove('sidebar-toggled'));
  initGlitch();
  initHistory({
    onOpen: openSession,
    onDeleted: (id) => { if (id === state.sessionId) newChat(); },
  });
}

export async function showChat() {
  renderControls();
  renderComposer();
  // Picking up where a reload left off is not a trip through time: no transition.
  refreshHistory();
  if (state.sessionId) await openSession(state.sessionId, { travel: false });
  else renderTranscript();
  arriveFromGame();
  scheduleGlitch();
  $('#input').focus();
}

// Back from the minigame: the dial turns to the year the car drove to. After a win (88 mph) the
// game also says where the car set off from, and the portal plays from that year's bot to the
// new one's, like the trip from the welcome screen.
function arriveFromGame() {
  const { gameEra: era, gameFrom: from } = state;
  state.gameEra = null;
  state.gameFrom = null;
  if (!era || !state.eras.some((e) => e.id === era)) return;
  if (state.eras.some((e) => e.id === from) && from !== era) remember('era', from);
  setEra(era);
}

// ---------- Sidebar ----------

// The sidebar is open by default on wide screens and closed on narrow ones;
// this class means "the other way round" (see styles.css).
function toggleSidebar() {
  document.body.classList.toggle('sidebar-toggled');
}

// On a narrow screen the sidebar covers the chat, so picking something closes it.
function tuckSidebar() {
  if (NARROW.matches) document.body.classList.remove('sidebar-toggled');
}

// ---------- Sessions ----------

function newChat() {
  stop();
  setPendingFiles([]);
  remember('sessionId', null);
  state.messages = [];
  tuckSidebar();
  renderTranscript();
  renderHistory();
  $('#input').focus();
}

// A chat belongs to the provider that started it, so switching with one open starts a new chat.
function setProvider(id) {
  if (id === state.provider) return;
  if (!providerById(id)?.loggedIn) return leave(); // signing in happens on the login screen
  remember('provider', id);
  if (state.messages.length) newChat();
  renderControls();
  $('#input').focus();
}

// Back to the login screen. Only this app forgets the provider; the CLI stays signed in.
function leave() {
  stop();
  setPendingFiles([]);
  remember('provider', null);
  remember('sessionId', null);
  state.messages = [];
  onLeave();
}

async function openSession(id, { travel = true } = {}) {
  stop();
  setPendingFiles([]);
  tuckSidebar();
  let session;
  try {
    session = await api.getSession(id);
  } catch (err) {
    if (err.status !== 404) return addMessages({ role: 'error', code: err.code, message: describe(err) });
    // A remembered id the server no longer has just means a fresh chat.
    remember('sessionId', null);
    state.messages = [];
    renderHistory();
    return renderTranscript();
  }
  const from = state.era;
  remember('sessionId', session.id);
  // A session can only continue with the provider that started it.
  remember('provider', session.provider);
  // A chat from an era that has since been retired carries on in the dial's current era.
  if (state.eras.some((era) => era.id === session.era)) remember('era', session.era);
  state.messages = session.messages;
  const provider = providerById(session.provider);
  if (!provider?.loggedIn) {
    state.messages.push({
      role: 'error',
      code: 'not_logged_in',
      message: sayWith('notSignedIn', { name: provider?.name ?? session.provider }),
    });
  }
  if (travel) timeTravel(from);
  else renderChat();
}

// The new era applies to the next message at once; a reply already streaming finishes in its own.
function setEra(id) {
  const from = state.era;
  if (id === from) return;
  remember('era', id);
  if (state.messages.length) {
    const { year, name } = eraLabel(eraById(id));
    state.messages.push({ role: 'note', text: sayWith('dialSet', { era: `${year} · ${name}` }) });
  }
  timeTravel(from);
  $('#input').focus();
}

// The era in `state` has already changed; this shows it: the trip described at WARP. `arrive`
// redraws the screen in the new era at the flash (the chat, unless app.js says otherwise).
export function timeTravel(from, arrive = renderChat) {
  clearTimeout(arrival);
  if (from === state.era || REDUCED_MOTION.matches) return arrive();
  const warp = $('#warp');
  warp.getAnimations({ subtree: true }).forEach((animation) => animation.cancel()); // a trip still under way
  $('#warp-years').textContent = `${from} >> ${state.era}`;
  warp.hidden = false;
  aimPortal();
  portalBot($('#warp-from'), from);
  $('#warp-to').replaceChildren();
  arrival = setTimeout(() => {
    arrive();
    if ($('.welcome-bot')) aimPortal(); // no bot on the new screen: this one comes out where the old one went in
    portalBot($('#warp-to'), state.era);
  }, WARP_MS * WARP.peak);

  const play = (element, keyframes) => element.animate(keyframes, WARP_MS);
  const lastFrame = `translateX(${-100 * (SWIRL_FRAMES - 1) / SWIRL_FRAMES}%)`;
  const frameByFrame = `steps(${SWIRL_FRAMES - 1})`;
  play($('#warp-frames'), {
    transform: ['translateX(0%)', lastFrame, lastFrame, 'translateX(0%)'],
    offset: [0, WARP.peak, WARP.release, 1],
    easing: [frameByFrame, 'linear', frameByFrame],
  });
  play($('#warp-from'), {
    transform: [STANDING, STANDING, IN_THE_EYE, IN_THE_EYE],
    offset: [0, WARP.pull, WARP.peak, 1],
    easing: ['linear', 'cubic-bezier(0.5, 0, 0.85, 0.5)', 'linear'],
  });
  play($('#warp-to'), {
    transform: [IN_THE_EYE, IN_THE_EYE, STANDING, STANDING],
    offset: [0, WARP.release, WARP.landed, 1],
    easing: ['linear', 'cubic-bezier(0.15, 0.5, 0.5, 1)', 'linear'],
  });
  play($('#warp-flash'), {
    opacity: [0, 0, 1, 0, 0],
    offset: [0, WARP.peak - 0.08, WARP.peak, WARP.release + 0.1, 1],
    easing: ['linear', 'ease-in', 'ease-out', 'linear'],
  });
  play(warp, { opacity: [0, 1, 1, 0], offset: [0, WARP.open, WARP.close, 1], easing: 'ease-in-out' }).finished.then(
    () => { warp.hidden = true; },
    () => {}, // cancelled by a newer trip, which hides the portal when it ends
  );
}

// Aims the portal's bots at the spot where the bot stands on the page (styles.css does the
// placing). In a chat under way there is no bot on the page, and they stand in the eye.
function aimPortal() {
  const spot = $('.welcome-bot')?.getBoundingClientRect();
  const { style } = $('#warp');
  if (!spot) return ['--x', '--y'].forEach((name) => style.removeProperty(name));
  style.setProperty('--x', `${spot.left + spot.width / 2}px`);
  style.setProperty('--y', `${spot.top + spot.height / 2}px`);
}

// Stands an era's bot in the portal, bobbing in step with the same bot on the page (if there
// is one), so the two look like one while the portal fades over it.
function portalBot(holder, era) {
  const bot = mascot(eraById(era));
  holder.replaceChildren(bot);
  const [bob] = bot.getAnimations();
  const [theirs] = $('.welcome-bot .mascot')?.getAnimations() ?? [];
  if (bob && theirs) bob.currentTime = theirs.currentTime;
}

// ---------- Sending and streaming ----------

function encodeAttachment(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, data: reader.result.split(',')[1] });
    reader.onerror = () => reject(new Error(sayWith('unreadable', { name: file.name })));
    reader.readAsDataURL(file);
  });
}

async function sendMessage() {
  const input = $('#input');
  const text = input.value.trim();
  const files = pendingFiles;
  if ((!text && !files.length) || state.run) return;
  input.value = '';
  setPendingFiles([]);

  const user = { role: 'user', text, attachments: files.map(({ name }) => ({ name })) };
  const bot = { role: 'bot', era: state.era, parts: [], streaming: true, status: 'thinking', stopped: false, quietSince: Date.now() };
  const run = new AbortController();
  state.run = run;
  addMessages(user, bot);
  follow(true);
  renderComposer();

  // Keeps the seconds counter on the thinking line going without redrawing (and so restarting) its animation.
  const clock = setInterval(() => {
    const time = nodes.get(bot)?.querySelector('.thinking-time');
    if (time) time.textContent = quietTime(bot);
  }, 1000);

  const request = { provider: state.provider, era: state.era, message: text };
  if (state.sessionId) request.sessionId = state.sessionId;
  let accepted = false;
  try {
    if (files.length) request.attachments = await Promise.all(files.map(encodeAttachment));
    await api.streamChat(request, {
      signal: run.signal,
      onEvent(event, data) {
        if (event === 'session') accepted = true;
        onStreamEvent(bot, event, data);
      },
    });
  } catch (err) {
    if (err.name === 'AbortError') {
      bot.stopped = true;
    } else if (state.run === run) {
      // The server no longer has this chat; the next send starts a new one.
      if (err.code === 'session_not_found') remember('sessionId', null);
      if (!accepted && err.code !== 'dropped') {
        // Restore a rejected draft, while keeping any text already typed for the next turn.
        state.messages = state.messages.filter((item) => item !== user && item !== bot);
        renderTranscript();
        input.value = [text, input.value].filter(Boolean).join('\n');
        fitInput();
        setPendingFiles(files);
      }
      addMessages({ role: 'error', code: err.code, message: describe(err) });
    }
  }

  clearInterval(clock);
  bot.streaming = false;
  bot.status = null;
  updateMessage(bot);
  follow();
  announce(bot.parts.filter((part) => part.type === 'text').map((part) => part.text).join('\n'));
  refreshHistory(); // the chat's place and title in the sidebar
  // stop() may already have cleared this run, and a newer one may have begun.
  if (state.run === run) {
    state.run = null;
    renderComposer();
  }
}

function onStreamEvent(bot, event, data) {
  switch (event) {
    case 'session':
      // A first message has just created the chat; show it in the sidebar.
      if (data.sessionId !== state.sessionId) {
        remember('sessionId', data.sessionId);
        refreshHistory();
      }
      return;
    case 'status':
      bot.status = data.state;
      break;
    case 'text': {
      const last = bot.parts.at(-1);
      if (last?.type === 'text') last.text += data.delta;
      else bot.parts.push({ type: 'text', text: data.delta });
      bot.status = null;
      bot.quietSince = Date.now();
      break;
    }
    case 'tool': {
      // The same id arrives again when a tool finishes; update its line in place.
      const existing = bot.parts.find((part) => part.type === 'tool' && part.id === data.id);
      if (existing) Object.assign(existing, data);
      else bot.parts.push(data);
      break;
    }
    case 'error':
      if (data.code === 'aborted') bot.stopped = true;
      else addMessages({ role: 'error', code: data.code, message: data.message });
      break;
    case 'done':
      bot.streaming = false;
      bot.status = null;
      break;
    default:
      return;
  }
  dirty.add(bot);
  paintTimer ??= setTimeout(paint, RENDER_INTERVAL_MS);
}

function paint() {
  paintTimer = null;
  dirty.forEach(updateMessage);
  dirty.clear();
  follow();
}

function stop() {
  // Closing the stream stops the agent too; the explicit request does not depend on the server noticing that.
  if (state.run && state.sessionId) api.stopSession(state.sessionId).catch(() => {});
  state.run?.abort();
  state.run = null;
  renderComposer();
}

function describe(err) {
  if (err.code === 'network') return say('offline');
  if (err.code === 'dropped') return say('dropped');
  if (err.status === 409 || err.status === 429) return say('busy');
  return err.message;
}

function announce(text) {
  if (text) $('#live').textContent = text;
}

// ---------- Rendering: time dial, sidebar and composer ----------

// Everything on the chat screen that depends on the era or the open session, drawn from `state`.
function renderChat() {
  setTheme(state.era);
  renderControls();
  renderComposer();
  renderTranscript();
  renderHistory();
}

function renderControls() {
  renderDial($('#provider-dial'), 'provider', state.provider, setProvider, state.providers.map((provider) => (
    { id: provider.id, label: provider.name, detail: provider.loggedIn ? '' : say('signIn') })));
  // "1885 · Old West": the year is the label and the name the detail.
  renderDial($('#era-dial'), 'era', eraById(state.era).id, setEra, state.eras.map((era) => {
    const { year, name } = eraLabel(era);
    return { id: era.id, label: year, detail: name };
  }));

  const provider = providerById(state.provider);
  const name = provider?.name ?? state.provider ?? '';
  $('#provider-badge').textContent = provider?.plan ? `${name} · ${provider.plan}` : name;
}

// An era's year and name ("1885", "Old West"), the name as the dial's era words it (its `eras` line).
function eraLabel(era) {
  const [year, ...name] = era.label.split(' · ');
  return { year, name: say('eras')[era.id] ?? name.join(' · ') };
}

// A row of pick-one buttons. Narrow screens show each option's label without its detail (styles.css).
function renderDial(dial, name, selected, onPick, options) {
  const focused = dial.contains(document.activeElement); // keep a keyboard user's place on the dial
  dial.replaceChildren(...options.map(({ id, label, detail }) =>
    h('label', { class: 'dial-option' },
      h('input', { type: 'radio', name, value: id, 'aria-label': detail ? `${label} · ${detail}` : label, checked: id === selected, onchange: () => onPick(id) }),
      h('span', {}, label, detail && h('small', { class: 'dial-name' }, ` · ${detail}`)))));
  if (focused) dial.querySelector(':checked')?.focus();
}

function renderComposer() {
  const input = $('#input');
  input.placeholder = eraById(state.era).placeholder ?? '';
  fitInput();

  const running = Boolean(state.run);
  $('#btn-attach').disabled = running;
  $('#btn-attach').title = say('attach');
  const button = $('#btn-send');
  button.classList.toggle('is-stop', running);
  button.setAttribute('aria-label', say(running ? 'stop' : 'send'));
  button.replaceChildren(icon(running ? 'stop' : 'send'));
}

function setAttachmentError(message) {
  const error = $('#attachment-error');
  error.textContent = message;
  error.hidden = !message;
}

function setPendingFiles(files) {
  pendingFiles = files;
  setAttachmentError('');
  const list = $('#pending-files');
  list.hidden = !files.length;
  list.replaceChildren(...files.map((file, index) =>
    attachmentItem(file.name, h('button', {
      type: 'button',
      class: 'btn',
      'aria-label': sayWith('remove', { name: file.name }),
      onclick: () => {
        setPendingFiles(files.filter((_, i) => i !== index));
        (list.children[index] ?? list.lastElementChild)?.querySelector('button')?.focus();
        if (!pendingFiles.length) $('#btn-attach').focus();
      },
    }, '×'))));
}

function attachmentItem(name, button) {
  return h('li', {}, h('span', {}, name), button);
}

// Grow the textarea with its content (CSS caps the height) and flag emptiness
// so the fake block cursor can show.
function fitInput() {
  const input = $('#input');
  input.style.height = 'auto';
  input.style.height = `${input.scrollHeight}px`;
  // Only scroll once the CSS height cap is hit; a fractional line height would otherwise
  // leave a sliver of overflow and a permanent scrollbar on a one-line box.
  input.style.overflowY = input.scrollHeight > input.clientHeight + 1 ? 'auto' : 'hidden';
  input.closest('.prompt-box').classList.toggle('is-empty', !input.value);
}

// ---------- Rendering: transcript ----------

function renderTranscript() {
  nodes.clear();
  $('#transcript').replaceChildren(...(state.messages.length ? state.messages.map(mount) : [welcome()]));
  follow(true);
}

// An empty chat: the era's bot says hello in the middle of the screen.
function welcome() {
  const era = eraById(state.era);
  return h('div', { class: 'welcome' },
    h('div', { class: 'welcome-bot' }, mascot(era)),
    h('div', { class: 'msg-name' }, era.botName),
    h('p', { class: 'welcome-text' }, era.greeting));
}

function addMessages(...messages) {
  const transcript = $('#transcript');
  if (!state.messages.length) transcript.replaceChildren(); // the welcome makes way
  state.messages.push(...messages);
  transcript.append(...messages.map(mount));
  for (const message of messages) if (message.role === 'error') announce(`${say('error')}: ${message.message}`);
  follow();
}

function mount(message) {
  const node = renderMessage(message);
  nodes.set(message, node);
  return node;
}

function updateMessage(message) {
  const old = nodes.get(message);
  if (!old?.isConnected) return; // transcript was replaced while this reply streamed
  old.replaceWith(mount(message));
}

// The 1085 era writes the transcript in vertical columns read right to left (styles.css), so
// the newest output is at the left end and "the bottom" is the left edge, where scrollLeft
// counts down from 0. These measure and scroll along whichever way the transcript runs.
const vertical = (transcript) => getComputedStyle(transcript).writingMode.startsWith('vertical');
const extent = (transcript) => (vertical(transcript) ? transcript.scrollWidth : transcript.scrollHeight);

// Is the view within reach of the end of a transcript `length` pixels long?
function atBottom(length) {
  const transcript = $('#transcript');
  const left = vertical(transcript)
    ? length - transcript.clientWidth + transcript.scrollLeft
    : length - transcript.scrollTop - transcript.clientHeight;
  return left < NEAR_BOTTOM_PX;
}

function onScroll() {
  $('#btn-latest').hidden = atBottom(extent($('#transcript')));
}

// A mouse wheel only scrolls up and down; in vertical writing that should page through the
// columns instead, downwards meaning on to newer ones (to the left).
function onWheel(event) {
  const transcript = $('#transcript');
  if (!vertical(transcript) || event.ctrlKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
  if (event.target.closest('pre')) return; // code blocks scroll on their own
  event.preventDefault();
  transcript.scrollLeft -= event.deltaMode === 1 ? event.deltaY * 24 : event.deltaY;
}

// Called after output is added. The view stays glued to the end only if it was there
// before the new output arrived (measured against the old length, not a scroll event,
// which can lag behind), so it never fights a reader who scrolled away. They get a
// jump-to-latest button instead.
function follow(force = false) {
  const transcript = $('#transcript');
  if (force || atBottom(lastLength)) {
    if (vertical(transcript)) transcript.scrollLeft = -transcript.scrollWidth;
    else transcript.scrollTop = transcript.scrollHeight;
  }
  lastLength = extent(transcript);
  $('#btn-latest').hidden = atBottom(lastLength);
}

function renderMessage(message) {
  switch (message.role) {
    case 'user':
      return h('article', { class: 'msg msg-user' },
        h('span', { class: 'sr-only' }, say('you')),
        h('div', { class: 'msg-body content' },
          Boolean(message.attachments?.length) && h('ul', { class: 'attachment-list sent-files', 'aria-label': say('attached') },
            message.attachments.map(({ name }) => attachmentItem(name))),
          message.text && h('div', {}, message.text)));
    case 'bot':
      return renderBot(message);
    case 'error':
      return renderError(message);
    default:
      return h('p', { class: 'msg-note' }, `— ${message.text} —`);
  }
}

function renderBot(message) {
  const body = h('div', { class: 'msg-body' },
    h('div', { class: 'msg-name' }, eraById(message.era).botName));

  for (const part of message.parts) {
    if (part.type === 'tool') body.append(toolLine(part, message));
    else body.append(textBlock(part.text));
  }

  if (message.streaming) {
    const typing = !message.status && message.parts.at(-1)?.type === 'text';
    if (typing) tail(body.lastElementChild).append(h('span', { class: 'cursor' }));
    else body.append(thinkingLine(message));
  }
  if (message.stopped) body.append(h('p', { class: 'msg-note' }, say('stopped', message.era)));

  const node = h('article', { class: 'msg msg-bot' }, h('div', { class: 'msg-side' }, icon('bot')), body);
  // A reply that ended with nothing to show (e.g. an immediate error) takes no space.
  node.hidden = !message.streaming && !message.stopped && !message.parts.length;
  return node;
}

function textBlock(text) {
  const block = h('div', { class: 'md content' });
  // Safe: renderMarkdown escapes all input before adding its own tags.
  block.innerHTML = renderMarkdown(text);
  return block;
}

// The innermost last block of rendered markdown, so the streaming cursor sits
// right after the newest character rather than on a line of its own.
function tail(block) {
  let node = block;
  while (/^(P|UL|OL|LI|PRE|H4)$/.test(node.lastElementChild?.tagName)) node = node.lastElementChild;
  return node.tagName === 'PRE' ? node.firstElementChild : node;
}

function toolLine(tool, message) {
  // A tool still marked "start" in a finished reply never reported back.
  const status = tool.status === 'start' ? (message.streaming ? 'run' : 'cut') : tool.status;
  return h('div', { class: `tool tool-${status}` },
    h('span', { class: 'tool-name' }, `[ ${tool.name} ]`),
    h('span', { class: 'tool-summary content', title: tool.summary }, tool.summary),
    h('span', { class: 'tool-dots', 'aria-hidden': 'true' }),
    h('span', { class: 'tool-status' }, say('tool', message.era)[status] ?? status));
}

// Shown while waiting for the first output and while a tool runs. The pixel art and its
// animation are the current era's, drawn in CSS from the four <i>.
function thinkingLine(message) {
  return h('div', { class: 'thinking' },
    h('span', { class: 'thinking-art', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')),
    say(message.status === 'working' ? 'working' : 'thinking'),
    h('span', { class: 'thinking-time' }, quietTime(message)));
}

// "12s" once a reply has gone a while without output, so a long think does not look like a hang.
function quietTime(message) {
  const seconds = Math.floor((Date.now() - message.quietSince) / 1000);
  return seconds > QUIET_SECONDS ? `${seconds}s` : '';
}

function renderError(message) {
  const signIn = message.code === 'not_logged_in' || message.code === 'cli_missing';
  return h('article', { class: 'msg msg-error' },
    h('div', { class: 'msg-side' }, '!!'),
    h('div', { class: 'msg-body' },
      h('div', { class: 'msg-name' }, say('error')),
      h('p', { class: 'content' }, message.message),
      signIn && h('button', { type: 'button', class: 'btn', onclick: leave }, say('backToLogin'))));
}
