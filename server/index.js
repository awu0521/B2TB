import http from 'node:http';
import { abortAllRuns } from './chat.js';
import { HOST, PORT } from './config.js';
import { stopLogins } from './providers/index.js';
import { createRequestHandler } from './routes.js';
import { createSessionStore } from './sessions.js';

const server = http.createServer(createRequestHandler(createSessionStore()));

server.listen(PORT, HOST, () => {
  console.log(`Back to the Bot is listening on http://localhost:${PORT}`);
});

// Exits by itself once the agents are gone: killing one escalates to SIGKILL after 2s,
// and that timer keeps the process alive. The forced exit is only a backstop.
function shutdown() {
  abortAllRuns();
  stopLogins();
  server.close();
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
