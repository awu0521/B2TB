import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { createSessionStore, toDetail, toSummary } from '../sessions.js';

const tempDir = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bttb-sessions-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('sessions round-trip through disk and never expose the native id', (t) => {
  const dir = tempDir(t);
  const store = createSessionStore(dir);

  const session = store.create('anthropic', '1885');
  assert.deepEqual(store.list(), [], 'a session with no messages is not listed');
  assert.deepEqual(fs.readdirSync(dir), [], '...and not written');

  session.title = 'Howdy';
  session.nativeId = '11111111-2222-4333-8444-555555555555';
  session.messages.push({ role: 'user', text: 'Howdy', at: new Date().toISOString() });
  store.save(session);
  assert.deepEqual(fs.readdirSync(dir), [`${session.id}.json`], 'no temp files left behind');

  const reloaded = createSessionStore(dir).get(session.id);
  assert.deepEqual(reloaded, session);
  assert.equal(toSummary(reloaded).messageCount, 1);
  assert.ok(!('nativeId' in toSummary(reloaded)) && !('nativeId' in toDetail(reloaded)));

  store.remove(session.id);
  assert.deepEqual(fs.readdirSync(dir), []);
  store.save(session); // a run finishing after its session was deleted must not resurrect it
  assert.deepEqual(fs.readdirSync(dir), []);
});

test('only uuid-named session files are loaded, and non-uuid ids never resolve', (t) => {
  const dir = tempDir(t);
  fs.writeFileSync(path.join(dir, 'notes.json'), JSON.stringify({ id: 'notes', messages: [{}] }));
  fs.writeFileSync(path.join(dir, '11111111-2222-4333-8444-555555555555.json'), 'not json');
  const store = createSessionStore(dir);
  assert.deepEqual(store.list(), []);
  for (const id of ['notes', '../notes', '../../package', '', undefined, 42]) {
    assert.equal(store.get(id), undefined, String(id));
  }
});
