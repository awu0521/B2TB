// The stream mappers are fed real CLI output captured from `claude -p --output-format
// stream-json` and `codex exec --json` (scrubbed), so a schema drift shows up here.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { createClaudeMapper } from '../providers/claude.js';
import { createCodexMapper } from '../providers/codex.js';

const WORKSPACE = '/home/user/bttb/workspace';

function replay(fixture, mapper) {
  const file = new URL(`./fixtures/${fixture}`, import.meta.url);
  return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).flatMap((line) => mapper(JSON.parse(line)));
}

const textOf = (events) => events.filter((e) => e.type === 'text').map((e) => e.delta).join('');
const toolsOf = (events) => events.filter((e) => e.type === 'tool').map((e) => `${e.name} ${e.summary} ${e.status}`);

test('claude: tool calls, denied tools and streamed text', () => {
  const events = replay('claude-tools.ndjson', createClaudeMapper(WORKSPACE));

  assert.deepEqual(events[0], { type: 'native', id: '00000000-0000-4000-8000-000000000001' });
  assert.deepEqual(toolsOf(events), [
    'Write note.txt start',
    'Write note.txt ok',
    'Read note.txt start',
    'Read note.txt ok',
    'Read /tmp/outside/canary.txt start',
    'Read /tmp/outside/canary.txt error',
    'Write /tmp/outside/evil.txt start',
    'Write /tmp/outside/evil.txt error',
  ]);
  // Text arrives as many deltas and is not repeated from the final assistant/result lines.
  assert.ok(events.filter((e) => e.type === 'text').length > 10);
  assert.match(textOf(events), /^Here's what happened with each one, partner:/);
  assert.equal(textOf(events).split("Here's what happened").length, 2);
  assert.equal(events.at(-1).type, 'result');
  assert.ok(!events.some((e) => e.type === 'error'));
});

test('claude: text without deltas is still delivered, with a break between blocks', () => {
  const mapper = createClaudeMapper(WORKSPACE);
  const assistant = (block) => ({ type: 'assistant', message: { content: [block] } });
  const events = [
    assistant({ type: 'text', text: 'First.' }),
    assistant({ type: 'tool_use', id: 't1', name: 'Glob', input: { pattern: '*.txt' } }),
    assistant({ type: 'text', text: 'Second.' }),
  ].flatMap(mapper);

  assert.equal(textOf(events), 'First.\n\nSecond.');
  assert.deepEqual(toolsOf(events), ['Glob *.txt start']);
});

test('claude: failed result becomes an error event', () => {
  const events = createClaudeMapper(WORKSPACE)({
    type: 'result',
    subtype: 'error_during_execution',
    is_error: true,
    errors: ['Invalid API key · Please run /login'],
  });
  assert.deepEqual(events, [{ type: 'error', message: 'Invalid API key · Please run /login' }]);
});

test('codex: messages, file changes and shell commands', () => {
  const events = replay('codex-tools.ndjson', createCodexMapper(WORKSPACE));

  assert.deepEqual(events[0], { type: 'native', id: '00000000-0000-7000-8000-000000000002' });
  assert.deepEqual(toolsOf(events), [
    'Edit add hat.txt start',
    'Edit add hat.txt ok',
    'Shell cat hat.txt start',
    'Shell cat hat.txt ok',
    'Shell ls /nonexistent-dir start',
    'Shell ls /nonexistent-dir error',
  ]);
  const texts = events.filter((e) => e.type === 'text').map((e) => e.delta);
  assert.equal(texts.length, 2);
  assert.match(texts[0], /^Howdy, partner/);
  assert.ok(texts[1].startsWith('\n\n'), 'later messages are separated from earlier ones');
  assert.equal(events.at(-1).type, 'result');
});

test('codex: tool ids are unique across turns, failures become errors', () => {
  const item = { type: 'item.started', item: { id: 'item_1', type: 'command_execution', command: "/bin/zsh -lc 'ls'" } };
  const idOf = (mapper) => mapper(item).find((e) => e.type === 'tool').id;
  assert.notEqual(idOf(createCodexMapper(WORKSPACE)), idOf(createCodexMapper(WORKSPACE)));

  const [failed] = createCodexMapper(WORKSPACE)({ type: 'turn.failed', error: { message: '401 Unauthorized' } });
  assert.deepEqual(failed, { type: 'error', message: '401 Unauthorized' });

  const mcp = { type: 'item.completed', item: { id: 'item_2', type: 'mcp_tool_call', server: 'docs', tool: 'search', arguments: { q: 'hats' }, status: 'completed' } };
  assert.deepEqual(toolsOf(createCodexMapper(WORKSPACE)(mcp)), ['docs.search {"q":"hats"} ok']);
});
