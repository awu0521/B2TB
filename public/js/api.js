// Backend client: JSON endpoints plus the POST /api/chat event stream.
// Nothing here touches the DOM; the SSE parser is pure and tested from Node.

export class ApiError extends Error {
  constructor(code, message, status = 0) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// Turns text chunks into [{ event, data }]. Frames may be split across chunks
// or arrive several at a time, so leftovers are buffered between calls.
export function createSseParser() {
  let buffer = '';
  return function push(chunk) {
    // A lone trailing "\r" stays in the buffer until its "\n" shows up.
    buffer = (buffer + chunk).replace(/\r\n/g, '\n');
    const events = [];
    let end;
    while ((end = buffer.indexOf('\n\n')) !== -1) {
      const parsed = parseFrame(buffer.slice(0, end));
      buffer = buffer.slice(end + 2);
      if (parsed) events.push(parsed);
    }
    return events;
  };
}

function parseFrame(frame) {
  let event = 'message';
  const data = [];
  for (const line of frame.split('\n')) {
    if (line.startsWith('event:')) event = line.slice(6).trim();
    else if (line.startsWith('data:')) data.push(line.slice(5).replace(/^ /, ''));
  }
  if (!data.length) return null; // comment / keep-alive
  try {
    return { event, data: JSON.parse(data.join('\n')) };
  } catch {
    return null;
  }
}

async function send(path, options) {
  try {
    return await fetch(path, options);
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new ApiError('network', 'Could not reach the server.');
  }
}

async function errorFrom(response) {
  const body = await response.json().catch(() => null);
  return new ApiError(
    body?.error?.code ?? 'http_error',
    body?.error?.message ?? `Request failed (${response.status}).`,
    response.status,
  );
}

async function request(path, method = 'GET') {
  // The backend requires a JSON content type on every non-GET request.
  const options = method === 'GET'
    ? {}
    : { method, headers: { 'Content-Type': 'application/json' }, body: '{}' };
  const response = await send(path, options);
  if (!response.ok) throw await errorFrom(response);
  return response.json();
}

export const getProviders = async () => (await request('/api/providers')).providers;
export const startLogin = (id) => request(`/api/providers/${encodeURIComponent(id)}/login`, 'POST');
export const getEras = () => request('/api/eras');
export const getSessions = async () => (await request('/api/sessions')).sessions;
export const getSession = (id) => request(`/api/sessions/${encodeURIComponent(id)}`);
export const deleteSession = (id) => request(`/api/sessions/${encodeURIComponent(id)}`, 'DELETE');
export const stopSession = (id) => request(`/api/sessions/${encodeURIComponent(id)}/stop`, 'POST');

// Streams one chat turn, calling onEvent(name, data) for each server event.
// Resolves after the `done` event. Rejects with AbortError if `signal` fires,
// or ApiError: the server's own code when it refuses the request up front,
// 'dropped' when the stream dies before `done`.
export async function streamChat(body, { signal, onEvent }) {
  const response = await send('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw await errorFrom(response);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parse = createSseParser();
  let finished = false;
  const emit = (events) => {
    for (const { event, data } of events) {
      if (event === 'done') finished = true;
      onEvent(event, data);
    }
  };

  for (;;) {
    let chunk;
    try {
      chunk = await reader.read();
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      break;
    }
    if (chunk.done) break;
    emit(parse(decoder.decode(chunk.value, { stream: true })));
  }
  // Flush a final frame that arrived without its closing blank line.
  emit(parse(decoder.decode() + '\n\n'));
  if (!finished) throw new ApiError('dropped', 'The connection closed before the reply finished.');
}
