// SSE frame parser used for POST /api/chat. Network chunks do not line up
// with frames, so these cover the ways a stream can be sliced.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createSseParser } from '../public/js/api.js';

const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

test('parses several frames that arrive in one chunk', () => {
  const push = createSseParser();
  const events = push(
    frame('session', { sessionId: 's1' }) + frame('text', { delta: 'Howdy' }) + frame('done', { sessionId: 's1' }),
  );
  assert.deepEqual(events, [
    { event: 'session', data: { sessionId: 's1' } },
    { event: 'text', data: { delta: 'Howdy' } },
    { event: 'done', data: { sessionId: 's1' } },
  ]);
});

test('reassembles a frame split at every possible position', () => {
  const stream = frame('text', { delta: 'one\n\ntwo' }) + frame('tool', { id: 't1', name: 'Read', status: 'ok' });
  for (let cut = 1; cut < stream.length; cut++) {
    const push = createSseParser();
    const events = [...push(stream.slice(0, cut)), ...push(stream.slice(cut))];
    assert.deepEqual(events, [
      { event: 'text', data: { delta: 'one\n\ntwo' } },
      { event: 'tool', data: { id: 't1', name: 'Read', status: 'ok' } },
    ], `split at ${cut}`);
  }
});

test('emits nothing until a frame is complete', () => {
  const push = createSseParser();
  assert.deepEqual(push('event: text\ndata: {"delta":"par'), []);
  assert.deepEqual(push('tial"}\n'), []);
  assert.deepEqual(push('\n'), [{ event: 'text', data: { delta: 'partial' } }]);
});

test('handles CRLF line endings, even when split between CR and LF', () => {
  const push = createSseParser();
  const stream = 'event: text\r\ndata: {"delta":"a"}\r\n\r\nevent: text\r\ndata: {"delta":"b"}\r\n\r\n';
  const events = [];
  for (const ch of stream) events.push(...push(ch));
  assert.deepEqual(events.map((e) => e.data.delta), ['a', 'b']);
});

test('skips keep-alive comments and malformed JSON without losing later frames', () => {
  const push = createSseParser();
  const events = push(': ping\n\n' + 'event: text\ndata: {not json\n\n' + frame('text', { delta: 'still here' }));
  assert.deepEqual(events, [{ event: 'text', data: { delta: 'still here' } }]);
});
