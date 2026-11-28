// POST /api/chat: validates the request, runs one agent turn through the
// provider adapter, streams it to the client as SSE and records the transcript.
import { attachmentNote, parseAttachments, removeAttachments, saveAttachments } from './attachments.js';
import { HttpError } from './http.js';
import { eraSwitchNote, getPersona, isEra } from './personas.js';
import { getProvider } from './providers/index.js';
import { openSse } from './sse.js';
import { isUuid, truncate } from './util.js';

const MAX_MESSAGE_CHARS = 50_000;
const MAX_CONCURRENT_RUNS = 4; // each run is a whole agent CLI process

const activeRuns = new Map(); // session id -> AbortController

export const abortRun = (sessionId) => activeRuns.get(sessionId)?.abort();
export const abortAllRuns = () => activeRuns.forEach((controller) => controller.abort());

/** Validates a chat body; throws HttpError, otherwise returns what the run needs. */
export function parseChatRequest(body, store) {
  const provider = getProvider(body.provider);
  if (!provider) throw new HttpError(400, 'invalid_provider', 'provider must be an id from GET /api/providers.');
  if (!isEra(body.era)) throw new HttpError(400, 'invalid_era', 'era must be an id from GET /api/eras.');
  const message = body.message ?? '';
  if (typeof message !== 'string' || message.length > MAX_MESSAGE_CHARS) {
    throw new HttpError(400, 'invalid_message', 'Message must be a string of at most 50,000 characters.');
  }
  const attachments = parseAttachments(body.attachments);
  if (!message.trim() && !attachments.length) {
    throw new HttpError(400, 'invalid_message', 'Enter a message or attach a file.');
  }

  let session = null;
  if (body.sessionId !== undefined && body.sessionId !== null) {
    if (!isUuid(body.sessionId)) throw new HttpError(400, 'invalid_session_id', 'sessionId must be a UUID.');
    session = store.get(body.sessionId);
    if (!session) throw new HttpError(404, 'session_not_found', 'No such session.');
    if (session.provider !== provider.id) {
      throw new HttpError(400, 'provider_mismatch', `This session belongs to provider "${session.provider}".`);
    }
    if (activeRuns.has(session.id)) throw new HttpError(409, 'session_busy', 'This session already has a run in progress.');
  }
  if (activeRuns.size >= MAX_CONCURRENT_RUNS) {
    throw new HttpError(429, 'too_many_runs', 'Too many replies are in progress; wait for one to finish.');
  }
  return { provider, era: body.era, message, attachments, session };
}

export async function handleChat(req, res, body, store) {
  const { provider, era, message, attachments, session: existing } = parseChatRequest(body, store);
  const session = existing ?? store.create(provider.id, era);
  const startedAt = Date.now();

  const controller = new AbortController();
  activeRuns.set(session.id, controller);
  // If the client goes away mid-stream, stop the agent (res 'close' also fires after a normal end).
  res.on('close', () => controller.abort());

  let send;
  try {
    await runTurn({
      provider, era, message, attachments, session, store, signal: controller.signal,
      onSaved() {
        send = openSse(res);
        send('session', { sessionId: session.id, provider: provider.id, era });
      },
      send: (event, data) => send(event, data),
    });
  } catch (error) {
    if (!send) {
      if (!existing) store.remove(session.id);
      throw error;
    }
    console.error('chat run failed:', error);
    send('error', { code: 'provider_error', message: 'The harness hit an internal error.' });
  } finally {
    activeRuns.delete(session.id);
    if (send) {
      send('done', { sessionId: session.id, durationMs: Date.now() - startedAt });
      res.end();
    }
  }
}

const MAX_QUOTED_CHARS = 2000;

/**
 * A stopped run's CLI process is killed and keeps no record of the reply it was writing, so
 * the model would not know what the user saw. The next prompt tells it. Empty unless the
 * session's last message is a reply the user stopped.
 */
function interruptionNote(last) {
  if (!last?.stopped) return '';
  const said = last.parts.filter((part) => part.type === 'text').map((part) => part.text).join('').trim();
  const quoted = said.length > MAX_QUOTED_CHARS ? `…${said.slice(-MAX_QUOTED_CHARS)}` : said;
  const seen = quoted ? `The user saw this much of it:\n<<<\n${quoted}\n>>>` : 'Nothing of it had reached the user yet.';
  return `[Harness note: the user interrupted your previous reply before it was finished. ${seen}]\n\n`;
}

/**
 * Runs one turn and records it. Whatever part of the reply was streamed is saved, however the
 * turn ends; a reply the user stopped is saved even when empty, and marked `stopped`.
 */
export async function runTurn({ provider, era, message, attachments = [], session, store, send, signal, onSaved, workspace }) {
  // The era the model last answered in (an era switch with no reply since needs no note yet).
  const lastEra = session.messages.findLast((entry) => entry.role === 'bot')?.era;
  const saved = saveAttachments(attachments, workspace);
  const prompt = eraSwitchNote(lastEra, era) + interruptionNote(session.messages.at(-1)) + attachmentNote(saved) + message;
  const previousEra = session.era;
  const previousTitle = session.title;
  const previousUpdatedAt = session.updatedAt;
  session.era = era;
  session.title ||= truncate(message.trim() ? message : saved[0]?.name ?? '', 60);
  session.messages.push({
    role: 'user', text: message, ...(saved.length && { attachments: saved }), at: new Date().toISOString(),
  });
  try {
    store.save(session);
  } catch (error) {
    session.messages.pop();
    session.era = previousEra;
    session.title = previousTitle;
    session.updatedAt = previousUpdatedAt;
    removeAttachments(saved, workspace);
    throw error;
  }
  onSaved?.();

  // The reply as the browser builds it from the stream: text and tool parts in arrival order.
  const parts = [];
  let stopped = false;
  try {
    for await (const event of provider.run({ message: prompt, persona: getPersona(era), nativeId: session.nativeId, signal })) {
      switch (event.type) {
        case 'native':
          session.nativeId = event.id;
          break;
        case 'status':
          send('status', { state: event.state });
          break;
        case 'text': {
          const last = parts.at(-1);
          if (last?.type === 'text') last.text += event.delta;
          else parts.push({ type: 'text', text: event.delta });
          send('text', { delta: event.delta });
          break;
        }
        case 'tool': {
          // The same id arrives again when a tool finishes.
          const known = parts.find((part) => part.type === 'tool' && part.id === event.id);
          if (known) Object.assign(known, event);
          else parts.push(event);
          send('tool', event);
          break;
        }
        case 'error':
          if (event.code === 'conversation_lost') session.nativeId = null;
          if (event.code === 'aborted') stopped = true;
          send('error', { code: event.code, message: event.message });
          break;
      }
    }
  } finally {
    if (parts.length || stopped) {
      session.messages.push({ role: 'bot', era, parts, ...(stopped && { stopped }), at: new Date().toISOString() });
    }
    store.save(session);
  }
}
