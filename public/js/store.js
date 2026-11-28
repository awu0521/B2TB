// The one place app state lives. Views mutate it, then call their own render
// functions; nothing here knows about the DOM.

const STORAGE_KEYS = { provider: 'bttb.provider', era: 'bttb.era', sessionId: 'bttb.session' };

function load(key) {
  try {
    return localStorage.getItem(STORAGE_KEYS[key]);
  } catch {
    return null; // storage blocked (private mode etc.) — run without memory
  }
}

export const state = {
  providers: [],   // from GET /api/providers
  eras: [],        // from GET /api/eras
  sessions: [],    // sidebar chat list, from GET /api/sessions

  // Remembered across reloads (see `remember`).
  provider: load('provider'),
  era: load('era'),
  sessionId: load('sessionId'),

  // Current transcript. Each message is one of:
  //   { role: 'user', text }
  //   { role: 'bot', era, parts: [{ type: 'text', text } | { type: 'tool', id, name, summary, status }],
  //     stopped, streaming, status, quietSince }
  //   { role: 'error', code, message }
  //   { role: 'note', text }
  // The server stores user and bot messages in this same shape, so a reloaded
  // session is used as-is; streaming, status and quietSince only exist while live.
  messages: [],
  run: null,       // AbortController while a reply is streaming
};

// Set a persisted field and mirror it to localStorage (null forgets it).
export function remember(key, value) {
  state[key] = value;
  try {
    if (value == null) localStorage.removeItem(STORAGE_KEYS[key]);
    else localStorage.setItem(STORAGE_KEYS[key], value);
  } catch { /* see load() */ }
}

export const providerById = (id) => state.providers.find((p) => p.id === id);
// The chat screen is only shown once the eras are loaded (see app.js).
export const eraById = (id) => state.eras.find((e) => e.id === id) ?? state.eras[0];
// One of the UI lines that are worded per era: the dial's era, or the one a message was written in.
// The furthest back the time dial goes. Era ids are years, so this picks up any era added
// to server/personas.js without a change here.
export const oldestEra = () => state.eras.reduce(
  (oldest, era) => (!oldest || Number(era.id) < Number(oldest.id) ? era : oldest), null);
export const say = (key, era = state.era) => eraById(era).lines[key];
