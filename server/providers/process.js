// Shared process helpers for the provider adapters: a scrubbed child env,
// process-tree kill, an NDJSON line reader, and the run loop that turns a
// CLI's JSONL stdout into harness events via a provider-specific mapper.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { StringDecoder } from 'node:string_decoder';

const STRIPPED_ENV = new Set([
  'ANTHROPIC_API_KEY',
  'ANTHROPIC_AUTH_TOKEN',
  'OPENAI_API_KEY',
  'CODEX_API_KEY',
  'CLAUDECODE',
]);

/** Env for CLI children: no API keys (so the subscription login is used) and no nested-session markers. */
export function cleanEnv(env = process.env) {
  const out = {};
  for (const [key, value] of Object.entries(env)) {
    if (STRIPPED_ENV.has(key) || key.startsWith('CLAUDE_CODE_')) continue;
    out[key] = value;
  }
  return out;
}

/** Pids of every live descendant of `rootPid`. */
function descendantPids(rootPid) {
  const childrenOf = new Map();
  try {
    for (const line of execFileSync('ps', ['-axo', 'pid=,ppid='], { encoding: 'utf8' }).split('\n')) {
      const [pid, ppid] = line.trim().split(/\s+/).map(Number);
      if (!pid) continue;
      if (!childrenOf.has(ppid)) childrenOf.set(ppid, []);
      childrenOf.get(ppid).push(pid);
    }
  } catch {
    return [];
  }
  const found = [...(childrenOf.get(rootPid) ?? [])];
  for (let i = 0; i < found.length; i++) found.push(...(childrenOf.get(found[i]) ?? []));
  return found;
}

/**
 * Kill a child spawned with `detached: true` and everything under it: its process group,
 * plus each descendant individually (Codex runs tool commands in their own process groups,
 * so signalling the group alone would orphan a running command).
 */
export function killTree(child) {
  if (!child.pid) return;
  const targets = [-child.pid, ...descendantPids(child.pid)];
  const signalAll = (signal) => {
    for (const pid of targets) {
      try {
        process.kill(pid, signal);
      } catch {
        // already gone
      }
    }
  };
  signalAll('SIGTERM');
  // Not unref'd: on shutdown the server stays alive until this has fired.
  setTimeout(() => signalAll('SIGKILL'), 2000);
}

const MAX_LINE = 32 * 1024 * 1024;

/**
 * Incremental NDJSON reader. `push(chunk)` returns the values completed by
 * that chunk; `end()` flushes a final unterminated line. Lines that are not
 * JSON objects (CLI banners, warnings) come back as `{ noise: line }`.
 */
export function createNdjsonReader() {
  const decoder = new StringDecoder('utf8');
  let buffer = '';

  const parse = (line) => {
    const text = line.trim();
    if (!text) return [];
    if (text.startsWith('{')) {
      try {
        return [{ json: JSON.parse(text) }];
      } catch {
        // fall through: report as noise
      }
    }
    return [{ noise: text }];
  };

  const drain = () => {
    const out = [];
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      out.push(...parse(buffer.slice(0, index)));
      buffer = buffer.slice(index + 1);
    }
    if (buffer.length > MAX_LINE) buffer = '';
    return out;
  };

  return {
    push(chunk) {
      buffer += typeof chunk === 'string' ? chunk : decoder.write(chunk);
      return drain();
    },
    end() {
      buffer += decoder.end();
      const out = [...drain(), ...parse(buffer)];
      buffer = '';
      return out;
    },
  };
}

/** Make CLI output safe to show: no ANSI codes, emails, token-like strings, or home directory. */
export function scrub(text) {
  return String(text)
    .replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/\bBearer\s+\S+/gi, 'Bearer [redacted]')
    .replace(/\b(token|key|secret|password)(\s*[=:]\s*)\S+/gi, '$1$2[redacted]')
    .replace(/\b(sk-|eyJ)[\w.-]{8,}/g, '[redacted]')
    // Long opaque strings (hashes, tokens); the digit requirement spares ordinary long names.
    .replace(/\b(?=[\w+=-]*\d)[\w+=-]{40,}/g, '[redacted]')
    .replaceAll(os.homedir(), '~');
}

/** Run a short CLI command and collect its output. Never throws. */
export function runCapture(bin, args, { timeoutMs = 10_000 } = {}) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let child;
    try {
      child = spawn(bin, args, { env: cleanEnv(), stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (error) {
      resolve({ code: null, stdout, stderr, error });
      return;
    }
    const timer = setTimeout(() => child.kill('SIGKILL'), timeoutMs);
    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      resolve({ code: null, stdout, stderr, error });
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, error: null });
    });
  });
}

/**
 * Spawn an agent CLI and yield harness events until it exits.
 *
 * `mapper(json)` turns one parsed stdout line into an array of events:
 *   { type: 'native', id }                       provider conversation id
 *   { type: 'status', state }
 *   { type: 'text', delta }
 *   { type: 'tool', id, name, summary, status }
 *   { type: 'error', message }                   the CLI's own wording; classified and scrubbed here
 *   { type: 'result' }                           the turn finished cleanly
 *   { type: 'log', message }                     diagnostic, kept for error messages
 * Errors are yielded as { type: 'error', code, message }. If the process ends
 * without a `result` or `error`, a final one is synthesized here (aborted /
 * cli_missing / the stderr tail).
 */
export async function* runAgent({ bin, args, input, cwd, signal, mapper }) {
  fs.mkdirSync(cwd, { recursive: true }); // a missing cwd would look like a missing CLI (ENOENT)
  const child = spawn(bin, args, {
    cwd,
    env: cleanEnv(),
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: true, // own process group, so killTree() takes the tools it spawned too
  });
  const exited = new Promise((resolve) => {
    child.on('error', (error) => resolve({ error }));
    child.on('close', (code) => resolve({ code }));
  });

  let tail = ''; // stderr + non-JSON stdout, for error messages
  const keepTail = (text) => (tail = (tail + text).slice(-4000));
  child.stderr.on('data', (chunk) => keepTail(chunk.toString()));
  child.stdin.on('error', () => {}); // child may exit before reading the prompt
  child.stdin.end(input);

  const onAbort = () => killTree(child);
  if (signal?.aborted) onAbort();
  else signal?.addEventListener('abort', onAbort, { once: true });

  // One line in a shape the mapper did not expect must not end the turn.
  const map = (json) => {
    try {
      return mapper(json);
    } catch (error) {
      console.warn(`Skipped an unexpected line from \`${bin}\`: ${error.message}`);
      return [];
    }
  };

  let settled = false;
  function* eventsFrom(lines) {
    for (const { json, noise } of lines) {
      if (noise) keepTail(`${noise}\n`);
      for (const event of json ? map(json) : []) {
        if (event.type === 'error' || event.type === 'result') settled = true;
        if (event.type === 'error') yield errorEvent(event.message || lastLines(tail) || 'The CLI reported an error.');
        else if (event.type === 'log') keepTail(`${event.message}\n`);
        else if (event.type !== 'result') yield event;
      }
    }
  }

  const reader = createNdjsonReader();
  try {
    for await (const chunk of child.stdout) yield* eventsFrom(reader.push(chunk));
    yield* eventsFrom(reader.end());

    const { code, error } = await exited;
    if (signal?.aborted) {
      yield { type: 'error', code: 'aborted', message: 'The run was cancelled.' };
    } else if (error?.code === 'ENOENT') {
      yield { type: 'error', code: 'cli_missing', message: `The \`${bin}\` CLI is not installed or not on PATH.` };
    } else if (!settled) {
      yield errorEvent(error?.message ?? lastLines(tail) ?? `exit code ${code}`, `\`${bin}\` stopped unexpectedly: `);
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    if (child.exitCode === null && child.signalCode === null) killTree(child);
  }
}

function lastLines(text, count = 6) {
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines.length ? lines.slice(-count).join(' | ') : null;
}

/**
 * The error event for a failure the CLI described as `detail`. Two kinds get their own code:
 * auth problems, so the UI can offer login, and a resumed conversation the CLI no longer has
 * (Claude: "No conversation found with session ID", Codex: "no rollout found for thread id"),
 * so the next message can start a fresh one. That last message names the CLI's conversation
 * id, which never leaves the server, so it is replaced.
 */
function errorEvent(detail, prefix = '') {
  if (/no (conversation|rollout) found/i.test(detail)) {
    return {
      type: 'error',
      code: 'conversation_lost',
      message: 'The CLI no longer has this conversation; your next message starts a fresh one.',
    };
  }
  const auth = /not logged in|please run \/login|log ?in required|invalid api key|authentication|unauthorized|\b401\b/i.test(detail);
  return { type: 'error', code: auth ? 'not_logged_in' : 'provider_error', message: prefix + scrub(detail) };
}
