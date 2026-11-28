import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS } from '../../public/js/attachment-limits.js';
import { removeAttachments } from '../attachments.js';
import { parseChatRequest, runTurn } from '../chat.js';
import { createSessionStore } from '../sessions.js';

const tempStore = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bttb-chat-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return { dir, store: createSessionStore(dir) };
};

test('chat requests are validated before anything runs', (t) => {
  const { store } = tempStore(t);
  const base = { provider: 'anthropic', era: '1885', message: 'hi' };
  const codeOf = (body) => {
    try {
      parseChatRequest(body, store);
      return 'ok';
    } catch (error) {
      return `${error.status} ${error.code}`;
    }
  };

  assert.equal(codeOf(base), 'ok');
  assert.equal(codeOf({ ...base, provider: 'other' }), '400 invalid_provider');
  assert.equal(codeOf({ ...base, era: '2015' }), '400 invalid_era');
  assert.equal(codeOf({ ...base, message: '   ' }), '400 invalid_message');
  const file = { name: 'note.txt', data: 'aGk=' };
  assert.equal(codeOf({ ...base, message: '', attachments: [file] }), 'ok');
  assert.equal(codeOf({ ...base, attachments: [null] }), '400 invalid_attachments');
  assert.equal(codeOf({ ...base, attachments: [{ ...file, data: 'bad!' }] }), '400 invalid_attachments');
  assert.equal(codeOf({ ...base, attachments: Array(MAX_ATTACHMENTS + 1).fill(file) }), '400 invalid_attachments');
  const data = Buffer.alloc(MAX_ATTACHMENT_BYTES / 2 + 1).toString('base64');
  assert.equal(codeOf({ ...base, attachments: [{ ...file, data }, { ...file, data }] }), '413 attachments_too_large');
  assert.equal(codeOf({ ...base, sessionId: '../../etc/passwd' }), '400 invalid_session_id');
  assert.equal(codeOf({ ...base, sessionId: '11111111-2222-4333-8444-555555555555' }), '404 session_not_found');

  const session = store.create('anthropic', '1885');
  assert.equal(codeOf({ ...base, sessionId: session.id, era: '1085' }), 'ok', 'era may change per message');
  assert.equal(codeOf({ ...base, sessionId: session.id, provider: 'openai' }), '400 provider_mismatch');
});

test('an attachment-only turn records the files and gives the provider readable workspace paths', async (t) => {
  const { dir, store } = tempStore(t);
  const workspace = fs.mkdtempSync(path.join(dir, 'workspace-'));
  const session = store.create('anthropic', '1885');
  const name = '../notes file.bin';
  const files = [Buffer.from([0, 128, 255]), Buffer.from('another file')];
  const { attachments } = parseChatRequest({
    provider: 'anthropic', era: '1885', message: '',
    attachments: files.map((file) => ({ name, data: file.toString('base64') })),
  }, store);
  const prompts = [];

  await runTurn({
    provider: fakeProvider([], null, prompts), era: '1885', message: '', attachments, session, store, workspace,
    send: () => {},
  });

  const reloaded = createSessionStore(dir).get(session.id);
  const [user] = reloaded.messages;
  assert.equal(user.text, '');
  assert.equal(reloaded.title, name);
  assert.deepEqual(user.attachments.map((file) => file.name), [name, name]);
  assert.equal(new Set(user.attachments.map((file) => file.path)).size, files.length);
  for (const [index, file] of user.attachments.entries()) {
    assert.match(file.path, /^chat-attachments-[a-zA-Z0-9]{6}\/[12]-notes_file\.bin$/);
    assert.ok(prompts[0].includes(file.path));
    assert.deepEqual(fs.readFileSync(path.join(workspace, file.path)), files[index]);
  }

  removeAttachments(user.attachments, workspace);
  assert.deepEqual(fs.readdirSync(workspace), []);
});

// A provider whose run() replays `events`, then optionally blows up. `prompts` collects what it was sent.
const fakeProvider = (events, crash, prompts = []) => ({
  async *run({ message }) {
    prompts.push(message);
    yield* events;
    if (crash) throw crash;
  },
});

async function turn(t, { events, crash, nativeId = null }) {
  const { dir, store } = tempStore(t);
  const session = store.create('anthropic', '1885');
  session.nativeId = nativeId;
  const sent = [];
  const run = runTurn({
    provider: fakeProvider(events, crash),
    era: '1085',
    message: 'hi',
    session,
    store,
    send: (event, data) => sent.push([event, data]),
  });
  if (crash) await assert.rejects(run, crash);
  else await run;
  return { sent, saved: JSON.parse(fs.readFileSync(path.join(dir, `${session.id}.json`), 'utf8')) };
}

const ABORTED = { type: 'error', code: 'aborted', message: 'The run was cancelled.' };

test('whatever was streamed is saved in order, with its era, when a turn is stopped or crashes', async (t) => {
  const tool = { type: 'tool', id: 't1', name: 'Read', summary: 'note.txt' };
  const events = [
    { type: 'native', id: 'native-1' },
    { type: 'text', delta: 'Let me ' },
    { type: 'text', delta: 'look.' },
    { ...tool, status: 'start' },
    { ...tool, status: 'ok' },
    { type: 'text', delta: 'Found it.' },
    { ...tool, id: 't2', status: 'start' },
  ];
  const parts = [
    { type: 'text', text: 'Let me look.' },
    { ...tool, status: 'ok' },
    { type: 'text', text: 'Found it.' },
    { ...tool, id: 't2', status: 'start' }, // never finished: stays as it was
  ];

  const stopped = await turn(t, { events: [...events, ABORTED] });
  const crashed = await turn(t, { events, crash: new Error('mapper bug') });

  for (const [{ saved }, mark] of [[stopped, { stopped: true }], [crashed, {}]]) {
    assert.equal(saved.nativeId, 'native-1');
    assert.deepEqual(saved.messages.map(({ at, ...message }) => message), [
      { role: 'user', text: 'hi' },
      { role: 'bot', era: '1085', parts, ...mark },
    ]);
  }
  assert.deepEqual(stopped.sent.at(-1), ['error', { code: 'aborted', message: 'The run was cancelled.' }]);
});

test('a stopped reply is always recorded, and the next prompt tells the model what the user saw of it', async (t) => {
  const { store } = tempStore(t);
  const session = store.create('anthropic', '1885');
  const prompts = [];
  const say = (message, events) =>
    runTurn({ provider: fakeProvider(events, null, prompts), era: '1885', message, session, store, send: () => {} });

  await say('count to ten', [{ type: 'text', delta: 'One, two, thr' }, ABORTED]);
  await say('where did you get to?', [ABORTED]); // stopped before any output
  await say('and now?', [{ type: 'text', delta: 'Done.' }]);
  await say('thanks', []);

  // The transcript keeps the user's own words and one bot message per turn, even an empty one.
  assert.deepEqual(session.messages.map(({ role, text, stopped }) => [role, text ?? Boolean(stopped)]), [
    ['user', 'count to ten'], ['bot', true],
    ['user', 'where did you get to?'], ['bot', true],
    ['user', 'and now?'], ['bot', false],
    ['user', 'thanks'],
  ]);
  assert.equal(prompts[0], 'count to ten');
  assert.match(prompts[1], /^\[Harness note: [^\]]*interrupted[^\]]*One, two, thr[^\]]*\]\n\nwhere did you get to\?$/);
  assert.match(prompts[2], /^\[Harness note: [^\]]*interrupted[^\]]*\]\n\nand now\?$/);
  assert.doesNotMatch(prompts[2], /One, two/, 'only the reply just before is quoted');
  assert.equal(prompts[3], 'thanks', 'a finished reply needs no note');
});

test('a conversation the CLI has lost is forgotten, so the next message starts a fresh one', async (t) => {
  const lost = { type: 'error', code: 'conversation_lost', message: 'gone' };
  const { sent, saved } = await turn(t, { events: [lost], nativeId: '11111111-2222-4333-8444-555555555555' });

  assert.equal(saved.nativeId, null);
  assert.deepEqual(saved.messages.map((message) => message.role), ['user']);
  assert.deepEqual(sent, [['error', { code: 'conversation_lost', message: 'gone' }]]);
});
