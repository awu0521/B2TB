// Entry point: loads the basics, then shows the welcome screen. Leaving it (by sending a prompt
// or clicking anything) opens a new, empty chat in the oldest era, signing in first if need be.
// Nothing from the welcome screen is sent or saved.

import * as api from './js/api.js';
import { state, remember, providerById, oldestEra } from './js/store.js';
import { $, mascot, setTheme } from './js/dom.js';
import { initLogin, showLogin, hideLogin } from './js/login.js';
import { initChat, showChat } from './js/chat.js';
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

// The minigame links back as /?era=<year> after the car has jumped through time. Take the
// year out of the address bar (a reload should not travel again) and keep it for showChat.
function takeGameEra() {
  const url = new URL(location.href);
  const era = url.searchParams.get('era');
  if (!era) return null;
  url.searchParams.delete('era');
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

// The chat turns to the game's year itself (arriveFromGame in chat.js); signed out, there is no
// trip to show, so the year simply becomes the dial's and sign-in comes first.
async function returnFromGame() {
  await ready;
  if (providerById(state.provider)?.loggedIn) return enterChat(state.provider);
  if (state.eras.some((era) => era.id === state.gameEra)) {
    remember('era', state.gameEra);
    setTheme(state.era);
  }
  state.gameEra = null;
  show('login');
}

boot();
