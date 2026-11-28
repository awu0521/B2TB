// Claude adapter: drives the Claude Code CLI (`claude`), which owns the
// claude.ai subscription login.
import { WORKSPACE_DIR } from '../config.js';
import { isUuid, truncate } from '../util.js';
import { createLogin } from './login.js';
import { runAgent, runCapture } from './process.js';

const BIN = 'claude';
const TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'WebSearch', 'WebFetch'];

async function status() {
  const { stdout, error } = await runCapture(BIN, ['auth', 'status', '--json']);
  if (error) return { installed: error.code !== 'ENOENT', loggedIn: false, plan: null };
  try {
    // Only these two fields leave this function; the output also has account details.
    const { loggedIn, subscriptionType } = JSON.parse(stdout);
    return { installed: true, loggedIn: loggedIn === true, plan: loggedIn ? (subscriptionType ?? null) : null };
  } catch {
    return { installed: true, loggedIn: false, plan: null };
  }
}

export function buildClaudeArgs({ persona, nativeId }) {
  const args = [
    '-p',
    '--output-format', 'stream-json',
    '--verbose', // required by stream-json in print mode
    '--include-partial-messages',
    '--append-system-prompt', persona.prompt,
    // Without this a resumed conversation keeps its first system prompt, so an era switch would be ignored.
    '--system-prompt-snapshot', 'off',
    // No shell or code-running tools; file tools confined to cwd; user/project settings ignored.
    '--restricted',
    // No user CLAUDE.md, hooks, plugins, skills or MCP servers leaking into harness runs.
    '--safe-mode',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--tools', ...TOOLS,
    '--allowedTools', ...TOOLS,
    '--permission-mode', 'acceptEdits',
    // Nobody is there to answer a permission prompt: deny instead of hanging.
    '--permission-prompts', 'none',
  ];
  if (isUuid(nativeId)) args.push('--resume', nativeId);
  return args;
}

function summarize(input, workspace) {
  const value = input.file_path ?? input.pattern ?? input.query ?? input.url ?? JSON.stringify(input);
  const text = String(value);
  return truncate(text.startsWith(`${workspace}/`) ? text.slice(workspace.length + 1) : text);
}

/** Maps one `--output-format stream-json` line to harness events (see runAgent). */
export function createClaudeMapper(workspace = WORKSPACE_DIR) {
  const tools = new Map(); // tool_use id -> { name, summary }
  let anyText = false;
  let needBreak = false; // paragraph break between separate text blocks
  let blockStreamed = false; // current text block already arrived as deltas

  const text = (delta) => {
    const event = { type: 'text', delta: needBreak ? `\n\n${delta}` : delta };
    needBreak = false;
    anyText = true;
    return event;
  };

  return (msg) => {
    if (msg.parent_tool_use_id) return [];

    switch (msg.type) {
      case 'system':
        if (msg.subtype === 'init') return [{ type: 'native', id: msg.session_id }];
        if (msg.subtype === 'status' && msg.status === 'requesting') return [{ type: 'status', state: 'thinking' }];
        return [];

      case 'stream_event': {
        const event = msg.event ?? {};
        if (event.type === 'content_block_start' && event.content_block?.type === 'text') {
          blockStreamed = false;
          needBreak = anyText;
        } else if (event.type === 'content_block_delta' && event.delta?.type === 'text_delta' && event.delta.text) {
          blockStreamed = true;
          return [text(event.delta.text)];
        }
        return [];
      }

      // One `assistant` line per finished content block.
      case 'assistant': {
        const out = [];
        for (const block of msg.message?.content ?? []) {
          if (block.type === 'text') {
            // Normally already streamed; this covers output that arrived without deltas.
            if (block.text && !blockStreamed) {
              needBreak = anyText;
              out.push(text(block.text));
            }
            blockStreamed = false;
          } else if (block.type === 'tool_use') {
            const tool = { name: block.name, summary: summarize(block.input ?? {}, workspace) };
            tools.set(block.id, tool);
            out.push({ type: 'status', state: 'working' }, { type: 'tool', id: block.id, ...tool, status: 'start' });
          }
        }
        return out;
      }

      case 'user': {
        const content = msg.message?.content;
        if (!Array.isArray(content)) return [];
        return content
          .filter((block) => block.type === 'tool_result' && tools.has(block.tool_use_id))
          .map((block) => ({
            type: 'tool',
            id: block.tool_use_id,
            ...tools.get(block.tool_use_id),
            status: block.is_error ? 'error' : 'ok',
          }));
      }

      case 'result': {
        if (msg.is_error || msg.subtype !== 'success') {
          return [{ type: 'error', message: msg.result || msg.errors?.join('; ') || msg.subtype || '' }];
        }
        const out = !anyText && msg.result ? [text(msg.result)] : [];
        return [...out, { type: 'result' }];
      }

      default:
        return [];
    }
  };
}

const LOGIN_COMMAND = 'claude auth login --claudeai';

export const claude = {
  id: 'anthropic',
  name: 'Claude',
  cli: BIN,
  loginCommand: LOGIN_COMMAND,
  install: {
    tool: 'Claude Code',
    command: 'npm install -g @anthropic-ai/claude-code',
    docs: 'https://github.com/anthropics/claude-code',
  },
  status,
  login: createLogin({ command: LOGIN_COMMAND, hosts: ['claude.ai', 'claude.com', 'anthropic.com'] }),
  /** @returns {AsyncGenerator<object>} harness events for one turn */
  run({ message, persona, nativeId, signal }) {
    return runAgent({
      bin: BIN,
      args: buildClaudeArgs({ persona, nativeId }),
      // A leading "/" would be parsed as a CLI slash command rather than sent to the model.
      input: message.startsWith('/') ? `User message: ${message}` : message,
      cwd: WORKSPACE_DIR,
      signal,
      mapper: createClaudeMapper(),
    });
  },
};
