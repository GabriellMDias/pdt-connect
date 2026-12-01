const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');

// Observe real SSE frames. A later event acts as an ordering barrier for isolation assertions.
async function notificationStream(origin, token, { query = false } = {}) {
  const abort = new AbortController();
  const response = await fetch(origin + '/api/notifications/stream' + (query ? '?token=' + encodeURIComponent(token) : ''), {
    headers: query ? {} : { Authorization: 'Bearer ' + token }, signal: abort.signal,
  });
  assert.equal(response.status, 200); assert.match(response.headers.get('content-type'), /^text\/event-stream/);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events = [], signal = new EventEmitter();
  let closing = false, failure;
  const pumping = (async () => {
    let buffer = '';
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      buffer += decoder.decode(chunk.value, { stream: true });
      buffer = buffer.replace(/\r\n/g, '\n');
      let boundary;
      while ((boundary = buffer.indexOf('\n\n')) >= 0) {
        const lines = buffer.slice(0, boundary).split('\n'); buffer = buffer.slice(boundary + 2);
        const type = lines.find(line => line.startsWith('event:'))?.slice(6).trim();
        if (!type) continue;
        const data = lines.filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join('\n');
        const event = { type, data: data ? JSON.parse(data) : '' };
        events.push(event); signal.emit('frame', event);
      }
    }
  })().catch(error => { if (!closing) { failure = error; signal.emit('failure', error); } });
  return {
    events,
    waitFor(type, predicate = () => true) {
      const matches = event => event.type === type && predicate(event.data);
      const found = events.find(matches);
      if (found) return Promise.resolve(found);
      if (failure) return Promise.reject(failure);
      return new Promise((resolve, reject) => {
        const cleanup = () => { clearTimeout(timeout); signal.off('frame', onFrame); signal.off('failure', onFailure); };
        const onFrame = event => { if (matches(event)) { cleanup(); resolve(event); } };
        const onFailure = error => { cleanup(); reject(error); };
        const timeout = setTimeout(() => onFailure(new Error('Expected notification stream event: ' + type)), 5000);
        signal.on('frame', onFrame); signal.on('failure', onFailure);
      });
    },
    async close() { closing = true; abort.abort(); await reader.cancel().catch(() => {}); await pumping; },
  };
}
module.exports = { notificationStream };
