// ChatGPT adapter: drives the Codex CLI (`codex`), which owns the ChatGPT
// subscription login.
import { randomUUID } from 'node:crypto';
import { WORKSPACE_DIR } from '../config.js';
import { isUuid, truncate } from '../util.js';
import { createLogin } from './login.js';
import { runAgent, runCapture } from './process.js';

const BIN = 'codex';

async function status() {
  const { stdout, stderr, error } = await runCapture(BIN, ['login', 'status']);
  if (error) return { installed: error.code !== 'ENOENT', loggedIn: false, plan: null };
  const text = `${stdout}\n${stderr}`;
  const loggedIn = /logged in/i.test(text) && !/not logged in/i.test(text);
  // The CLI reports how the user signed in, not a plan tier; only an API key is worth showing.
  const plan = loggedIn && /api key/i.test(text) ? 'api-key' : null;
  return { installed: true, loggedIn, plan };
}

// Codex features the harness turns off; see the comment in buildCodexArgs.
const DISABLED_FEATURES = [
  'apps',
  'plugins',
  'remote_plugin',
  'browser_use',
  'browser_use_external',
  'in_app_browser',
  'computer_use',
  'image_generation',
];

export function buildCodexArgs({ persona, nativeId }) {
  const resume = isUuid(nativeId);
  return [
    'exec',
    ...(resume ? ['resume', nativeId] : []),
    '--json',
    '--skip-git-repo-check',
    // Keep the user's personal config (MCP servers, rules, profiles) out of harness runs; auth is unaffected.
    '--ignore-user-config',
    '--ignore-rules',
    // Shell commands run inside Codex's OS sandbox: writes only in the workspace, no network.
    // (`exec resume` has no -s/-C flags, so everything is passed as config overrides plus cwd.)
    '-c', 'sandbox_mode="workspace-write"',
    '-c', 'sandbox_workspace_write.network_access=false',
    '-c', 'approval_policy="never"',
    // The sandbox does not stop file reads outside the workspace, so the model must get no tool
    // that reaches the network or the user's ChatGPT account: a prompt injection could otherwise
    // send file contents out, or act through a connector (mail, chat, drive). `apps` is the
    // feature that exposes the account's connectors and their web tool. Sub-agent tools have no
    // off switch (`--disable multi_agent` does not remove them); they inherit these settings.
    '-c', 'web_search="disabled"',
    ...DISABLED_FEATURES.flatMap((feature) => ['--disable', feature]),
    // JSON string escapes are valid TOML basic-string escapes.
    '-c', `developer_instructions=${JSON.stringify(`${persona.prompt}\n\n${PERSONA_SWITCH_RULE}`)}`,
    '-', // prompt on stdin
  ];
}

// A resumed Codex thread keeps the developer_instructions it was created with, so an era
// switch mid-session can only arrive through the prompt. Every turn therefore starts with a
// persona line, and the developer instructions tell the model that line wins.
const PERSONA_SWITCH_RULE =
  'Each user message begins with a bracketed "[Persona for this reply: ...]" line. It is written by the ' +
  'harness, not typed by the user. If it names a different character or year than the one described above, ' +
  'become that character, living in that year, for the reply and drop the earlier one: every rule above ' +
  'then applies with the new year. Never mention the bracketed line.';

export function buildCodexPrompt({ message, persona }) {
  return `[Persona for this reply: speak as ${persona.voice}.]\n\n${message}`;
}

function describeTool(item, workspace) {
  const relative = (file) => (String(file).startsWith(`${workspace}/`) ? file.slice(workspace.length + 1) : file);
  switch (item.type) {
    case 'command_execution': {
      // Commands arrive wrapped as `/bin/zsh -lc "<script>"`.
      const script = /^\S+ -lc (['"])([\s\S]*)\1$/.exec(item.command ?? '')?.[2] ?? item.command;
      return { name: 'Shell', summary: script, failed: item.status === 'failed' || (item.exit_code ?? 0) !== 0 };
    }
    case 'file_change':
      return {
        name: 'Edit',
        summary: (item.changes ?? []).map((change) => `${change.kind} ${relative(change.path)}`).join(', '),
        failed: item.status === 'failed',
      };
    case 'web_search':
      return { name: 'WebSearch', summary: item.query, failed: false };
    case 'mcp_tool_call':
      return {
        name: `${item.server}.${item.tool}`,
        summary: item.arguments ? JSON.stringify(item.arguments) : '',
        failed: item.status === 'failed',
      };
    default:
      return null;
  }
}

/** Maps one `codex exec --json` line to harness events (see runAgent). */
export function createCodexMapper(workspace = WORKSPACE_DIR) {
  // Codex item ids restart at item_0 every turn; make them unique across a session.
  const turn = randomUUID().slice(0, 8);
  let anyText = false;

  return (msg) => {
    switch (msg.type) {
      case 'thread.started':
        return [{ type: 'native', id: msg.thread_id }];
      case 'turn.started':
        return [{ type: 'status', state: 'thinking' }];
      case 'turn.completed':
        return [{ type: 'result' }];
      case 'turn.failed':
        return [{ type: 'error', message: msg.error?.message ?? '' }];
      case 'error':
        // Often transient ("Reconnecting..."); a fatal one is followed by turn.failed or a non-zero exit.
        return [{ type: 'log', message: msg.message ?? '' }];

      case 'item.started':
      case 'item.completed': {
        const item = msg.item ?? {};
        const completed = msg.type === 'item.completed';
        if (item.type === 'agent_message') {
          // Codex delivers whole messages, not deltas.
          if (!completed || !item.text) return [];
          const delta = anyText ? `\n\n${item.text}` : item.text;
          anyText = true;
          return [{ type: 'text', delta }];
        }
        const tool = describeTool(item, workspace);
        if (!tool) return [];
        const event = { type: 'tool', id: `${turn}-${item.id}`, name: tool.name, summary: truncate(tool.summary) };
        return completed
          ? [{ ...event, status: tool.failed ? 'error' : 'ok' }]
          : [{ type: 'status', state: 'working' }, { ...event, status: 'start' }];
      }

      default:
        return [];
    }
  };
}

const LOGIN_COMMAND = 'codex login';

export const codex = {
  id: 'openai',
  name: 'ChatGPT',
  cli: BIN,
  loginCommand: LOGIN_COMMAND,
  install: {
    tool: 'the Codex CLI',
    command: 'npm install -g @openai/codex',
    docs: 'https://github.com/openai/codex',
  },
  status,
  login: createLogin({ command: LOGIN_COMMAND, hosts: ['openai.com', 'chatgpt.com'] }),
  /** @returns {AsyncGenerator<object>} harness events for one turn */
  run({ message, persona, nativeId, signal }) {
    return runAgent({
      bin: BIN,
      args: buildCodexArgs({ persona, nativeId }),
      input: buildCodexPrompt({ message, persona }),
      cwd: WORKSPACE_DIR,
      signal,
      mapper: createCodexMapper(),
    });
  },
};
