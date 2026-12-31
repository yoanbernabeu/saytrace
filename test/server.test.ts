import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { after, before, test } from 'node:test';
import WebSocket from 'ws';
import { dist } from './chrome.ts';
import { createServer, roomId } from '../server/server.ts';

const KEY = 'k'.repeat(48);
let server: ReturnType<typeof createServer>, port: number;
before(async () => { server = createServer(dist).listen(0, '127.0.0.1'); await once(server, 'listening'); port = (server.address() as { port: number }).port; });
after(() => { server.closeAllConnections(); server.close(); });

async function client(hello: unknown) {
  const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  const inbox: any[] = [], waiting: ((m: any) => void)[] = [];
  ws.on('message', (d) => { const m = JSON.parse(d.toString()); waiting.length ? waiting.shift()!(m) : inbox.push(m); });
  await once(ws, 'open');
  ws.send(JSON.stringify(hello));
  return { ws, next: () => (inbox.length ? Promise.resolve(inbox.shift()) : new Promise<any>((r) => waiting.push(r))), inbox, send: (m: object) => ws.send(JSON.stringify(m)) };
}

test('text goes from the streamer to their overlay, and nowhere else', async () => {
  const pub = await client({ type: 'publish', key: KEY });
  const id = roomId(KEY);
  assert.deepEqual(await pub.next(), { type: 'viewers', count: 0 });
  const view = await client({ type: 'watch', room: id });
  assert.deepEqual(await pub.next(), { type: 'viewers', count: 1 });
  const other = await client({ type: 'watch', room: roomId('x'.repeat(48)) });

  view.send({ type: 'captions', blocks: ['pirate'] }); // an overlay cannot publish
  pub.send({ type: 'captions', blocks: ['Hello'] });
  assert.deepEqual(await view.next(), { type: 'captions', blocks: ['Hello'] });
  assert.equal(other.inbox.length, 0);

  const second = await client({ type: 'publish', key: KEY });
  const [code] = await once(pub.ws, 'close');
  assert.equal(code, 4000);
  await second.next();
  second.ws.close();
  assert.deepEqual(await view.next(), { type: 'clear' });
  view.ws.close(); other.ws.close();
});

test('invalid messages close the connection', async () => {
  for (const [hello, expected] of [[{ type: 'publish', key: 'short' }, 4001], [{ type: 'watch', room: '../x' }, 4001], [null, 4001]]) {
    const c = await client(hello);
    const [code] = await once(c.ws, 'close');
    assert.equal(code, expected);
  }
});

test('files outside the site cannot be reached', async () => {
  const get = (path: string) => new Promise<number>((resolve, reject) => request({ port, host: '127.0.0.1', path }, (r) => { r.resume(); resolve(r.statusCode!); }).on('error', reject).end());
  assert.equal(await get('/'), 200);
  for (const p of ['/app', '/overlay', '/healthz', '/models/silero_vad.onnx.gz']) assert.equal(await get(p), 200, p);
  for (const p of ['/../server/server.ts', '/..%2fpackage.json', '/%2e%2e/package.json', '/models/..%2fpackage.json', '/%00']) assert.equal(await get(p), 404, p);
  assert.equal(await get('/%zz'), 400);
});
