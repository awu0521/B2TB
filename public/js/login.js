// Login / title screen: provider cards, sign-in hand-off to the CLI, polling.

import * as api from './api.js';
import { state, providerById, eraById } from './store.js';
import { $, h, mascot } from './dom.js';

const POLL_MS = 2000;
const OFFLINE_RETRY_MS = 4000;

let onEnter;          // (providerId) => void, supplied by app.js
let visible = false;
let loaded = false;   // providers fetched at least once
let offline = false;
let pending = null;   // sign-in the user started here: { id, started, url, instructions }
let problem = null;   // { id, message } when starting a sign-in failed
let timer = null;
let lastRender = '';

export function initLogin(options) {
  onEnter = options.onEnter;
  // Signing in happens in another tab or a terminal; re-check on return.
  window.addEventListener('focus', () => { if (visible) refresh(); });
}

export function showLogin() {
  visible = true;
  const era = eraById(state.era); // not there yet if the server has not answered
  $('#login-mascot').replaceChildren(mascot(era));
  if (era) $('#login-heading').textContent = era.lines.login;
  render();
  refresh();
}

export function hideLogin() {
  visible = false;
  pending = null;
  problem = null;
  clearTimeout(timer);
}

async function refresh() {
  try {
    state.providers = await api.getProviders();
    loaded = true;
    offline = false;
  } catch {
    offline = true;
  }
  if (!visible) return;
  if (pending && providerById(pending.id)?.loggedIn) return onEnter(pending.id);
  render();

  // Keep checking while there is something to wait for.
  clearTimeout(timer);
  const waiting = pending || state.providers.some((p) => p.loginInProgress);
  if (offline) timer = setTimeout(refresh, OFFLINE_RETRY_MS);
  else if (waiting) timer = setTimeout(refresh, POLL_MS);
}

async function choose(provider) {
  if (provider.loggedIn) return onEnter(provider.id);
  problem = null;
  pending = { id: provider.id, started: false, url: null, instructions: '' };
  render();
  try {
    const result = await api.startLogin(provider.id);
    if (result.alreadyLoggedIn) return onEnter(provider.id);
    if (pending?.id !== provider.id) return; // cancelled or switched meanwhile
    // Only ever link to a web page, whatever the server sends back.
    const url = /^https?:\/\//i.test(result.url ?? '') ? result.url : null;
    pending = { id: provider.id, started: result.started, url, instructions: result.instructions ?? '' };
  } catch (err) {
    pending = null;
    problem = { id: provider.id, message: err.code === 'network' ? "Can't reach the server to start sign-in." : err.message };
  }
  refresh();
}

function cancel() {
  pending = null;
  render();
}

function render() {
  // Polling calls this every couple of seconds; skip when nothing changed so
  // focus and text selection are left alone.
  const snapshot = JSON.stringify([state.providers, loaded, offline, pending, problem]);
  if (snapshot === lastRender) return;
  lastRender = snapshot;

  const root = $('#providers');
  const focused = document.activeElement?.closest?.('[data-provider]')?.dataset.provider;
  if (offline && !state.providers.length) root.replaceChildren(offlineNotice());
  else if (!loaded) root.replaceChildren(h('p', { class: 'providers-status' }, "Saddlin' up…"));
  else root.replaceChildren(...state.providers.map(providerCard));
  if (focused) root.querySelector(`[data-provider="${focused}"] :is(button, a)`)?.focus();
}

function offlineNotice() {
  return h('div', { class: 'providers-status' },
    h('p', { class: 'provider-problem' }, "Can't raise the telegraph office — the server ain't answerin'."),
    h('p', {}, "I'll keep tryin', or give it a kick yerself:"),
    h('button', { type: 'button', class: 'btn', onclick: refresh }, 'Try again'));
}

function providerCard(provider) {
  let body;
  if (!provider.installed) body = missingCli(provider);
  else if (pending?.id === provider.id) body = waitingPanel(provider);
  else body = loginButton(provider);
  return h('section', { class: `provider provider-${provider.id}`, 'data-provider': provider.id },
    body,
    problem?.id === provider.id && h('p', { class: 'provider-problem content' }, problem.message));
}

function loginButton(provider) {
  let status = '○ Needs sign-in';
  if (provider.loggedIn) status = provider.plan ? `● Ready · ${provider.plan}` : '● Ready';
  else if (provider.loginInProgress) status = '◌ Sign-in underway…';
  return h('button', { type: 'button', class: 'big-btn', onclick: () => choose(provider) },
    h('span', { class: 'big-btn-label' }, `Login with ${provider.name}`),
    h('span', { class: 'big-btn-status' }, status));
}

function waitingPanel(provider) {
  const title = pending.started
    ? 'Sign-in page opened in yer browser…'
    : `Waitin' on ${provider.name} sign-in…`;
  return h('div', { class: 'provider-panel' },
    h('p', { class: 'provider-panel-title' },
      h('span', { class: 'cursor' }),
      title),
    pending.instructions && h('p', { class: 'content' }, pending.instructions),
    h('div', { class: 'provider-panel-actions' },
      pending.url && h('a', { class: 'btn', href: pending.url, target: '_blank', rel: 'noopener noreferrer' }, 'Open sign-in page'),
      h('button', { type: 'button', class: 'btn', onclick: cancel }, "Quit waitin'")));
}

function missingCli(provider) {
  const { install } = provider;
  return h('div', { class: 'provider-panel' },
    h('p', { class: 'provider-panel-title' }, `${provider.name}: ${provider.cli} CLI not found`),
    h('p', {}, `Install ${install.tool} in a terminal, then check again:`),
    h('code', {}, install.command),
    h('div', { class: 'provider-panel-actions' },
      h('a', { class: 'btn', href: install.docs, target: '_blank', rel: 'noopener noreferrer' }, 'Install guide'),
      h('button', { type: 'button', class: 'btn', onclick: refresh }, 'Check again')));
}
