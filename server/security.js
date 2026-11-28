// Browser-origin defenses. The server listens on loopback only, but any web
// page the user visits can still try to reach it, so:
//  - Host must be our own loopback name (blocks DNS rebinding),
//  - API requests carrying an Origin must be same-origin,
//  - state-changing API requests must be JSON (a cross-site form or
//    no-preflight fetch cannot send that content type).
// No CORS headers are ever sent, so preflighted cross-origin requests fail.

const deny = (status, code, message) => ({ status, code, message });

/**
 * @param {{ method: string, pathname: string, headers: Record<string, string|undefined> }} request
 * @param {number} port
 * @returns {null | { status: number, code: string, message: string }} null when the request may proceed
 */
export function checkRequest({ method, pathname, headers }, port) {
  const host = headers.host;
  if (host !== `localhost:${port}` && host !== `127.0.0.1:${port}`) {
    return deny(403, 'forbidden_host', 'Unexpected Host header.');
  }
  if (!pathname.startsWith('/api/')) return null;

  if (headers.origin !== undefined && headers.origin !== `http://${host}`) {
    return deny(403, 'forbidden_origin', 'Cross-origin requests are not allowed.');
  }
  if (method !== 'GET' && method !== 'HEAD') {
    const type = (headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    if (type !== 'application/json') {
      return deny(415, 'unsupported_media_type', 'Content-Type must be application/json.');
    }
  }
  return null;
}
