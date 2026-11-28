import assert from 'node:assert/strict';
import os from 'node:os';
import { test } from 'node:test';
import { cleanEnv, createNdjsonReader, runAgent, scrub } from '../providers/process.js';

test('ndjson reader reassembles lines split across chunks', () => {
  const reader = createNdjsonReader();
  const bytes = Buffer.from('{"a":1}\n{"text":"héllo ✓"}\n{"b":2}\n');
  const out = [];
  // Feed 3 bytes at a time: splits lines and multi-byte characters mid-way.
  for (let i = 0; i < bytes.length; i += 3) out.push(...reader.push(bytes.subarray(i, i + 3)));
  out.push(...reader.end());
  assert.deepEqual(out, [{ json: { a: 1 } }, { json: { text: 'héllo ✓' } }, { json: { b: 2 } }]);
});

test('ndjson reader reports non-JSON lines as noise and flushes the last line', () => {
  const reader = createNdjsonReader();
  const out = [...reader.push('warning: something\n\n{"broken":\r\n{"ok":true}\n{"tail":1}'), ...reader.end()];
  assert.deepEqual(out, [
    { noise: 'warning: something' },
    { noise: '{"broken":' },
    { json: { ok: true } },
    { json: { tail: 1 } },
  ]);
});

test('child env drops API keys and nested-session markers but keeps the rest', () => {
  const env = cleanEnv({
    PATH: '/bin',
    HOME: '/home/user',
    CLAUDE_CONFIG_DIR: '/home/user/.claude',
    ANTHROPIC_API_KEY: 'x',
    ANTHROPIC_AUTH_TOKEN: 'x',
    OPENAI_API_KEY: 'x',
    CLAUDECODE: '1',
    CLAUDE_CODE_ENTRYPOINT: 'cli',
    CLAUDE_CODE_OAUTH_TOKEN: 'x',
  });
  assert.deepEqual(env, { PATH: '/bin', HOME: '/home/user', CLAUDE_CONFIG_DIR: '/home/user/.claude' });
});

test('scrub removes emails and token-like strings from CLI error text, and leaves ordinary errors readable', () => {
  const text = scrub('auth failed for jane.doe@example.com with key sk-ant-abc123def456 and eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123');
  assert.ok(!/jane|example\.com|sk-ant|eyJ/.test(text), text);
  assert.match(text, /auth failed for \[email\]/);
  assert.equal(scrub('token=abc123 Authorization: Bearer abc.def d41d8cd98f00b204e9800998ecf8427ed41d8cd98f00b204'), 'token=[redacted] Authorization: Bearer [redacted] [redacted]');

  for (const plain of [
    'Invalid API key · Please run /login',
    'rate limit: token bucket exhausted, retry in 5s',
    'ENOENT: workspace/a_really_long_file_name_that_is_over_forty_chars.txt',
  ]) {
    assert.equal(scrub(plain), plain);
  }
});

// runAgent against Node itself standing in for an agent CLI.
const fakeCli = (script, options = {}) =>
  runAgent({ bin: process.execPath, args: ['-e', script], cwd: os.tmpdir(), input: '', mapper: (json) => [json], ...options });
const say = (event) => `console.log(${JSON.stringify(JSON.stringify(event))});`;

test('runAgent classifies failures, and never passes on the CLI\'s conversation id', async () => {
  const codes = async (script) => (await Array.fromAsync(fakeCli(script))).map((event) => `${event.code}: ${event.message}`);
  const lost = ['conversation_lost: The CLI no longer has this conversation; your next message starts a fresh one.'];

  // What `claude -p --resume <unknown id>` prints (a result line) and what `codex exec resume <unknown id>` does (stderr, exit 1).
  assert.deepEqual(await codes(say({ type: 'error', message: 'No conversation found with session ID: 11111111-2222-4333-8444-555555555555' })), lost);
  assert.deepEqual(
    await codes(`console.error('Error: thread/resume: thread/resume failed: no rollout found for thread id 11111111-2222-4333-8444-555555555555 (code -32600)'); process.exit(1);`),
    lost,
  );
  assert.deepEqual(await codes(say({ type: 'error', message: '401 Unauthorized' })), ['not_logged_in: 401 Unauthorized']);
});

test('runAgent reports a CLI that stops without a result, and one that is not installed', async () => {
  const stopped = await Array.fromAsync(fakeCli(`${say({ type: 'text', delta: 'partial' })} console.error('boom'); process.exit(3);`));
  assert.deepEqual(stopped.map((event) => event.type), ['text', 'error']);
  assert.equal(stopped[1].code, 'provider_error');
  assert.match(stopped[1].message, /stopped unexpectedly: boom/);

  const clean = await Array.fromAsync(fakeCli(say({ type: 'text', delta: 'done' }) + say({ type: 'result' })));
  assert.deepEqual(clean, [{ type: 'text', delta: 'done' }]);

  const missing = await Array.fromAsync(fakeCli('', { bin: 'bttb-no-such-cli' }));
  assert.deepEqual(missing.map((event) => event.code), ['cli_missing']);
});

test('runAgent survives a line its mapper cannot handle', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const mapper = (json) => (json.type === 'surprise' ? json.missing.field : [json]);
  const events = await Array.fromAsync(
    fakeCli(say({ type: 'text', delta: 'before ' }) + say({ type: 'surprise' }) + say({ type: 'text', delta: 'after' }) + say({ type: 'result' }), { mapper }),
  );
  assert.deepEqual(events.map((event) => event.delta), ['before ', 'after']);
  assert.equal(console.warn.mock.callCount(), 1);
});

test('aborting runAgent kills the CLI and the processes it started', async () => {
  // A grandchild in the CLI's process group and one in its own group (as Codex runs tool commands).
  const script = `
    const { spawn } = require('node:child_process');
    const pids = [spawn('sleep', ['600']).pid, spawn('sleep', ['600'], { detached: true }).pid];
    console.log(JSON.stringify({ type: 'text', delta: [process.pid, ...pids].join(' ') }));
    setInterval(() => {}, 1000);`;
  const controller = new AbortController();
  const events = [];
  for await (const event of fakeCli(script, { signal: controller.signal })) {
    events.push(event);
    if (event.type === 'text') controller.abort();
  }
  assert.deepEqual(events.at(-1), { type: 'error', code: 'aborted', message: 'The run was cancelled.' });

  const alive = (pid) => {
    try {
      return process.kill(pid, 0);
    } catch {
      return false;
    }
  };
  const pids = events[0].delta.split(' ').map(Number);
  assert.equal(pids.length, 3);
  for (let i = 0; i < 20 && pids.some(alive); i++) await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(pids.filter(alive), []);
});
