/** Starts a `text/event-stream` response and returns `send(event, data)`. */
export function openSse(res) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.flushHeaders();
  return (event, data) => {
    if (!res.destroyed && !res.writableEnded) res.write(formatSse(event, data));
  };
}

export const formatSse = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
