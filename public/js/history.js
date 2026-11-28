// Sidebar chat list: shows past sessions, opens or deletes them.

import * as api from './api.js';
import { state, providerById, say, sayWith } from './store.js';
import { $, h } from './dom.js';

let handlers;           // { onOpen(id), onDeleted(id) }, supplied by chat.js
let confirming = null;  // id of the session whose delete awaits a yes/no
let notice = null;      // error line shown above the list

export function initHistory(options) {
  handlers = options;
}

/** Fetches the session list again and redraws it. */
export async function refreshHistory() {
  try {
    state.sessions = await api.getSessions();
    notice = null;
  } catch (err) {
    notice = err.code === 'network' ? say('offline') : err.message;
  }
  renderHistory();
}

/** Redraws the list from `state`, e.g. after the open chat or the era changed. */
export function renderHistory() {
  $('#history-title').textContent = say('history');
  const list = $('#history-list');
  const rows = state.sessions.map(sessionRow);
  const status = notice ?? (rows.length ? null : say('historyEmpty'));
  list.replaceChildren(...(status ? [h('p', { class: 'session-status' }, status)] : []), ...rows);
  // Re-rendering replaced the button that was clicked; put focus somewhere sensible.
  list.querySelector('[data-focus]')?.focus();
}

async function remove(id) {
  confirming = null;
  try {
    await api.deleteSession(id);
    handlers.onDeleted(id);
  } catch (err) {
    notice = sayWith('deleteFailed', { error: err.message });
    return renderHistory();
  }
  await refreshHistory();
}

function sessionRow(session) {
  const provider = providerById(session.provider)?.name ?? session.provider;
  const meta = [provider, session.era, formatDate(session.updatedAt)].join(' · ');
  const title = session.title || say('untitled');

  const ask = (id) => { confirming = id; renderHistory(); };
  const actions = confirming === session.id
    ? h('span', { class: 'session-confirm' },
        say('confirmDelete'),
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => remove(session.id) }, say('yes')),
        h('button', { type: 'button', class: 'btn', 'data-focus': true, onclick: () => ask(null) }, say('no')))
    : h('button', { type: 'button', class: 'btn session-delete', 'aria-label': sayWith('deleteChat', { title }), onclick: () => ask(session.id) }, say('del'));

  return h('div', { class: session.id === state.sessionId ? 'session is-current' : 'session' },
    h('button', { type: 'button', class: 'session-open', onclick: () => handlers.onOpen(session.id) },
      h('span', { class: 'session-title content' }, title),
      h('span', { class: 'session-meta' }, meta)),
    actions);
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(say('lang'), { month: 'short', day: 'numeric' });
}
