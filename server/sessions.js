// Session store: one JSON file per harness session under data/sessions/.
// Sessions live in memory and are written atomically (temp file + rename).
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './config.js';
import { isUuid } from './util.js';

export function createSessionStore(dir = path.join(DATA_DIR, 'sessions')) {
  fs.mkdirSync(dir, { recursive: true });
  const sessions = new Map();

  for (const file of fs.readdirSync(dir)) {
    const id = path.basename(file, '.json');
    if (!file.endsWith('.json') || !isUuid(id)) continue;
    try {
      const session = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
      if (session.id === id && Array.isArray(session.messages)) sessions.set(id, session);
    } catch {
      console.warn(`Skipping unreadable session file ${file}`);
    }
  }

  // Ids reach this function from clients; only uuids may become file names.
  const fileFor = (id) => {
    if (!isUuid(id)) throw new Error('invalid session id');
    return path.join(dir, `${id}.json`);
  };

  return {
    /** New sessions stay in memory until their first save(). */
    create(provider, era) {
      const now = new Date().toISOString();
      const session = {
        id: randomUUID(),
        provider,
        era,
        title: '',
        createdAt: now,
        updatedAt: now,
        nativeId: null, // the provider CLI's own conversation id, used to resume
        messages: [],
      };
      sessions.set(session.id, session);
      return session;
    },

    get: (id) => (isUuid(id) ? sessions.get(id) : undefined),

    /** Sessions that have at least one message, newest first. */
    list: () =>
      [...sessions.values()]
        .filter((session) => session.messages.length > 0)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),

    save(session) {
      if (!sessions.has(session.id)) return; // deleted while a run was finishing
      session.updatedAt = new Date().toISOString();
      const file = fileFor(session.id);
      const temp = `${file}.${process.pid}.tmp`;
      fs.writeFileSync(temp, JSON.stringify(session, null, 2));
      fs.renameSync(temp, file);
    },

    remove(id) {
      sessions.delete(id);
      fs.rmSync(fileFor(id), { force: true });
    },
  };
}

// API views: the provider's native conversation id never leaves the server.

export const toSummary = ({ id, provider, era, title, createdAt, updatedAt, messages }) => ({
  id, provider, era, title, createdAt, updatedAt, messageCount: messages.length,
});

export const toDetail = ({ id, provider, era, title, createdAt, updatedAt, messages }) => ({
  id, provider, era, title, createdAt, updatedAt, messages,
});
