// Provider registry. Every adapter exposes the same interface:
//   id, name, cli, loginCommand, install: { tool, command, docs }
//   status()  -> Promise<{ installed, loggedIn, plan }>
//   login     -> { start(), inProgress(), stop() }   (the CLI's own login flow)
//   run({ message, persona, nativeId, signal }) -> AsyncGenerator of harness events
//
// A provider goes by three names, each for a different audience:
//   id    'anthropic' / 'openai'   the company; what the API, sessions and browser storage use
//   name  'Claude' / 'ChatGPT'     the product; what the user sees
//   cli   'claude' / 'codex'       the binary that is run (and the adapter's file name)
import { claude } from './claude.js';
import { codex } from './codex.js';

const providers = [claude, codex];

export const getProvider = (id) => providers.find((provider) => provider.id === id);

// The frontend polls provider status while a login is in flight; don't spawn two CLIs per poll.
const STATUS_TTL_MS = 3000;
const statusCache = new Map(); // id -> { at, promise }

function providerStatus(provider, { fresh = false } = {}) {
  const cached = statusCache.get(provider.id);
  if (!fresh && cached && Date.now() - cached.at < STATUS_TTL_MS) return cached.promise;
  const promise = provider.status();
  statusCache.set(provider.id, { at: Date.now(), promise });
  return promise;
}

export async function listProviders() {
  return Promise.all(
    providers.map(async (provider) => ({
      id: provider.id,
      name: provider.name,
      cli: provider.cli,
      install: provider.install,
      ...(await providerStatus(provider)),
      loginInProgress: provider.login.inProgress(),
    })),
  );
}

export async function startLogin(provider) {
  const status = await providerStatus(provider, { fresh: true });
  if (!status.installed) {
    const { tool, command } = provider.install;
    return { started: false, alreadyLoggedIn: false, url: null, instructions: `Install ${tool} (\`${command}\`) first.` };
  }
  if (status.loggedIn) {
    return { started: false, alreadyLoggedIn: true, url: null, instructions: `Already signed in to ${provider.name}.` };
  }
  const { started, url } = await provider.login.start();
  statusCache.delete(provider.id);
  const instructions = `A ${provider.name} sign-in page should open in your browser. If it does not, run \`${provider.loginCommand}\` in a terminal.`;
  return { started, alreadyLoggedIn: false, url, instructions };
}

export function stopLogins() {
  for (const provider of providers) provider.login.stop();
}
