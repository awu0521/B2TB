import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkRequest } from '../security.js';

const PORT = 1985;
const check = (method, pathname, headers) => checkRequest({ method, pathname, headers }, PORT)?.code ?? 'ok';
const json = { 'content-type': 'application/json' };

test('only our own loopback Host is accepted (DNS rebinding)', () => {
  assert.equal(check('GET', '/', { host: 'localhost:1985' }), 'ok');
  assert.equal(check('GET', '/api/health', { host: '127.0.0.1:1985' }), 'ok');
  for (const host of ['evil.example:1985', 'localhost', 'localhost:8080', 'localhost:1985.evil.example', undefined]) {
    assert.equal(check('GET', '/', { host }), 'forbidden_host', String(host));
    assert.equal(check('GET', '/api/health', { host }), 'forbidden_host', String(host));
  }
});

test('API requests with a foreign Origin are rejected', () => {
  const host = 'localhost:1985';
  assert.equal(check('POST', '/api/chat', { host, ...json }), 'ok'); // curl: no Origin
  assert.equal(check('POST', '/api/chat', { host, ...json, origin: 'http://localhost:1985' }), 'ok');
  for (const origin of ['https://evil.example', 'http://127.0.0.1:1985', 'http://localhost:3000', 'null']) {
    assert.equal(check('POST', '/api/chat', { host, ...json, origin }), 'forbidden_origin', origin);
    assert.equal(check('GET', '/api/sessions', { host, origin }), 'forbidden_origin', origin);
  }
});

test('state-changing API requests must be JSON', () => {
  const host = 'localhost:1985';
  assert.equal(check('POST', '/api/chat', { host, 'content-type': 'application/json; charset=utf-8' }), 'ok');
  assert.equal(check('DELETE', '/api/sessions/x', { host, ...json }), 'ok');
  // The content types a cross-site form or no-preflight fetch can send:
  for (const type of ['text/plain', 'application/x-www-form-urlencoded', 'multipart/form-data', undefined]) {
    assert.equal(check('POST', '/api/chat', { host, 'content-type': type }), 'unsupported_media_type', String(type));
  }
  assert.equal(check('DELETE', '/api/sessions/x', { host }), 'unsupported_media_type');
  assert.equal(check('GET', '/api/sessions', { host }), 'ok');
});
