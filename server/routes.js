// HTTP entry point: security guard, API routes, static files.
import { CHAT_BODY_LIMIT, removeAttachments } from './attachments.js';
import { abortRun, handleChat } from './chat.js';
import { PORT, VERSION } from './config.js';
import { HttpError, readJsonBody, sendError, sendJson } from './http.js';
import { DEFAULT_ERA, listEras } from './personas.js';
import { getProvider, listProviders, startLogin } from './providers/index.js';
import { checkRequest } from './security.js';
import { toDetail, toSummary } from './sessions.js';
import { serveStatic } from './static.js';
import { isUuid } from './util.js';

export function createRequestHandler(store) {
  const findSession = (id) => {
    if (!isUuid(id)) throw new HttpError(400, 'invalid_session_id', 'Session id must be a UUID.');
    const session = store.get(id);
    if (!session) throw new HttpError(404, 'session_not_found', 'No such session.');
    return session;
  };

  async function handleApi(req, res, pathname) {
    const route = `${req.method} ${pathname}`;
    let match;

    if (route === 'GET /api/health') return sendJson(res, 200, { ok: true, version: VERSION });
    if (route === 'GET /api/providers') return sendJson(res, 200, { providers: await listProviders() });
    if (route === 'GET /api/eras') return sendJson(res, 200, { default: DEFAULT_ERA, eras: listEras() });
    if (route === 'GET /api/sessions') return sendJson(res, 200, { sessions: store.list().map(toSummary) });
    if (route === 'POST /api/chat') return handleChat(req, res, await readJsonBody(req, CHAT_BODY_LIMIT), store);

    if ((match = /^POST \/api\/providers\/([a-z]+)\/login$/.exec(route))) {
      const provider = getProvider(match[1]);
      if (!provider) throw new HttpError(404, 'unknown_provider', 'No such provider.');
      return sendJson(res, 200, await startLogin(provider));
    }
    if ((match = /^POST \/api\/sessions\/([^/]+)\/stop$/.exec(route))) {
      abortRun(findSession(match[1]).id);
      return sendJson(res, 200, { ok: true });
    }
    if ((match = /^(GET|DELETE) \/api\/sessions\/([^/]+)$/.exec(route))) {
      const session = findSession(match[2]);
      if (req.method === 'GET') return sendJson(res, 200, toDetail(session));
      abortRun(session.id);
      for (const message of session.messages) removeAttachments(message.attachments);
      store.remove(session.id);
      return sendJson(res, 200, { ok: true });
    }
    throw new HttpError(404, 'not_found', 'No such API route.');
  }

  return async function handleRequest(req, res) {
    if (!URL.canParse(req.url, 'http://localhost')) return sendError(res, 400, 'bad_request', 'Malformed request URL.');
    try {
      const { pathname } = new URL(req.url, 'http://localhost');
      const denied = checkRequest({ method: req.method, pathname, headers: req.headers }, PORT);
      if (denied) return sendError(res, denied.status, denied.code, denied.message);

      if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname);
      if (req.method === 'GET' || req.method === 'HEAD') return serveStatic(req, res, pathname);
      return sendError(res, 405, 'method_not_allowed', 'Method not allowed.');
    } catch (error) {
      if (!(error instanceof HttpError)) console.error('request failed:', error);
      if (res.headersSent) return res.end();
      const { status = 500, code = 'internal_error' } = error instanceof HttpError ? error : {};
      // The client may still be sending the rejected body, so do not reuse this connection.
      if (code === 'body_too_large') res.setHeader('Connection', 'close');
      sendError(res, status, code, error instanceof HttpError ? error.message : 'Internal server error.');
    }
  };
}
