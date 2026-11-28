// Entry point: loads the basics, then shows the login or chat screen.

import * as api from './js/api.js';
import { state, remember, providerById } from './js/store.js';
import { $, mascot, setTheme } from './js/dom.js';
import { initLogin, showLogin, hideLogin } from './js/login.js';
import { initChat, showChat } from './js/chat.js';
import { initBackdrop } from './js/backdrop.js';

function show(screen) {
  document.body.dataset.screen = screen;
  $('#login').hidden = screen !== 'login';
  $('#chat').hidden = screen !== 'chat';
  if (screen === 'login') {
    showLogin();
  } else {
    hideLogin();
    showChat();
  }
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
  show('chat');
}

async function boot() {
  if (state.era) setTheme(state.era); // the remembered era's look, before the server has answered
  initLogin({ onEnter: enterChat });
  initChat({ onLeave: () => show('login') });
  initBackdrop($('#backdrop'));
  const [providers] = await Promise.all([api.getProviders().catch(() => []), loadEras()]);
  state.providers = providers;
  // Go straight back to the chat only if the remembered provider is still signed in.
  if (providerById(state.provider)?.loggedIn) enterChat(state.provider);
  else show('login');
}

boot();
