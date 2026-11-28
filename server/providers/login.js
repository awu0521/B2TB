// Drives a CLI's own interactive login (`claude auth login --claudeai`, `codex login`).
// The CLI opens the official sign-in page and stores the credentials itself;
// the harness only watches for the sign-in URL it prints and for it to exit.
import { spawn } from 'node:child_process';
import { cleanEnv, killTree } from './process.js';

const LOGIN_TIMEOUT_MS = 10 * 60_000;
const URL_WAIT_MS = 4000;

/** First URL in `text` whose host is (a subdomain of) one of `hosts`. */
export function findLoginUrl(text, hosts) {
  for (const [candidate] of text.matchAll(/https:\/\/[^\s"'<>\u001b]+/g)) {
    try {
      const { hostname } = new URL(candidate);
      if (hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) return candidate;
    } catch {
      // not a URL after all
    }
  }
  return null;
}

/**
 * @param {{ command: string, hosts: string[] }} options  the login command line, and the hosts a sign-in URL may be on
 * @returns {{ start(): Promise<{started: boolean, url: string|null}>, inProgress(): boolean, stop(): void }}
 */
export function createLogin({ command, hosts }) {
  const [bin, ...args] = command.split(' ');
  let child = null;
  let output = '';
  let waiters = [];
  const notify = () => waiters.splice(0).forEach((resolve) => resolve());

  function spawnLogin() {
    output = '';
    // stdin is left open so the CLI does not see EOF while it waits for the browser sign-in.
    const proc = spawn(bin, args, { env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe'], detached: true });
    child = proc;
    const timer = setTimeout(() => killTree(proc), LOGIN_TIMEOUT_MS);
    const onData = (chunk) => {
      output = (output + chunk).slice(-8000);
      if (findLoginUrl(output, hosts)) notify();
    };
    proc.stdout.on('data', onData);
    proc.stderr.on('data', onData);
    proc.stdin.on('error', () => {});
    const finish = () => {
      if (child !== proc) return;
      clearTimeout(timer);
      child = null;
      notify();
    };
    proc.on('error', finish);
    proc.on('close', finish);
  }

  return {
    async start() {
      if (!child) spawnLogin();
      if (child && !findLoginUrl(output, hosts)) {
        // Give the CLI a moment to print its sign-in URL (or to fail fast).
        await new Promise((resolve) => {
          waiters.push(resolve);
          setTimeout(resolve, URL_WAIT_MS);
        });
      }
      return { started: child !== null, url: findLoginUrl(output, hosts) };
    },
    inProgress: () => child !== null,
    stop() {
      if (child) killTree(child);
    },
  };
}
