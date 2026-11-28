// Entry point: loads the basics, then shows the welcome screen. Leaving it (by sending a prompt
// or clicking anything) opens a new, empty chat in the oldest era, signing in first if need be.
// Nothing from the welcome screen is sent or saved.

import * as api from './js/api.js';
import { state, remember, providerById, oldestEra } from './js/store.js';
import { $, mascot, setTheme } from './js/dom.js';
import { initLogin, showLogin, hideLogin } from './js/login.js';
import { initChat, showChat, timeTravel } from './js/chat.js';
import { initWelcome, showWelcome } from './js/welcome.js';
import { initBackdrop } from './js/backdrop.js';

let arriving = false;     // left the welcome screen; enterChat opens the new chat once it can
let ready;                // settles once boot() has asked the server for providers and eras

function show(screen) {
  document.body.dataset.screen = screen;
  $('#welcome').hidden = screen !== 'welcome';
  $('#login').hidden = screen !== 'login';
  $('#chat').hidden = screen !== 'chat';
  if (screen !== 'login') hideLogin();
  if (screen === 'welcome') showWelcome();
  else if (screen === 'login') showLogin();
  else showChat();
}

// The end of the trip from the welcome screen. It goes to whichever model is signed in (the
// remembered one first); with none signed in, the login screen comes first and enterChat
// finishes the trip after.
async function travelFromWelcome() {
  arriving = true;
  await ready;
  const provider = providerById(state.provider)?.loggedIn
    ? state.provider
    : state.providers.find((p) => p.loggedIn)?.id;
  if (provider) enterChat(provider);
  else show('login');
}

async function loadEras() {
  try {
    const { eras, default: fallback } = await api.getEras();
    state.eras = eras;
    eras.forEach(mascot); // fetch every era's bot now, so none pops in halfway through a trip
    if (!eras.some((era) => era.id === state.era)) remember('era', fallback);
    setTheme(state.era);
  } catch {
    // Server unreachable; enterChat() tries again.
  }
}

async function enterChat(providerId) {
  // All the chat screen's wording comes with the eras. Without them, stay on the
  // login screen, which reports the server as offline and keeps retrying.
  if (!state.eras.length) await loadEras();
  if (!state.eras.length) return show('login');
  remember('provider', providerId);
  if (arriving) {
    arriving = false;
    // Back to the very start of time: a new, empty chat in the earliest era there is.
    remember('era', oldestEra().id);
    setTheme(state.era);
    remember('sessionId', null);
    state.messages = [];
  }
  show('chat');
}

// The minigame links back as /?era=<year>, plus &from=<year> after a win. Take both out of the
// address bar (a reload should not travel again) and keep them for showChat.
function takeGameEra() {
  const url = new URL(location.href);
  const era = url.searchParams.get('era');
  state.gameFrom = url.searchParams.get('from');
  if (!era) return null;
  url.searchParams.delete('era');
  url.searchParams.delete('from');
  history.replaceState(null, '', url);
  return era;
}

async function boot() {
  state.gameEra = takeGameEra();
  if (state.era) setTheme(state.era); // the remembered era's look, before the server has answered
  initLogin({ onEnter: enterChat });
  initChat({ onLeave: () => show('login') });
  initWelcome({ onTravel: travelFromWelcome });
  initBackdrop($('#backdrop'));
  ready = Promise.all([api.getProviders().catch(() => []), loadEras()])
    .then(([providers]) => { state.providers = providers; });
  // Back from the minigame: no welcome screen, straight into the year it brought back.
  if (state.gameEra) return returnFromGame();
  // The welcome screen needs nothing from the server, so it shows at once.
  show('welcome');
}

// Signed in, the chat turns to the game's year itself (arriveFromGame in chat.js). Signed out,
// the year becomes the dial's and sign-in comes first; after a win the portal still plays over
// the sign-in screen, from the year the car left to the one it reached.
async function returnFromGame() {
  await ready;
  if (providerById(state.provider)?.loggedIn) return enterChat(state.provider);
  const { gameEra: era, gameFrom: from } = state;
  state.gameEra = null;
  state.gameFrom = null;
  const known = (id) => state.eras.some((e) => e.id === id);
  if (!known(era)) return show('login');
  if (known(from) && from !== era) {
    remember('era', from);
    setTheme(from);
    show('login');
    remember('era', era);
    return timeTravel(from, () => { setTheme(state.era); show('login'); });
  }
  remember('era', era);
  setTheme(state.era);
  show('login');
}

boot();
