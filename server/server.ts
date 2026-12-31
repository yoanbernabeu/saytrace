// Static files + WebSocket relay. The relay only ever sees caption text, never audio, and stores nothing.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer as createHttpServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';

const DIST = fileURLToPath(new URL('../dist', import.meta.url));
const MODELS = fileURLToPath(new URL('../models', import.meta.url));
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};
const MAX_CLIENTS = Number(process.env.MAX_CLIENTS ?? 5000);
const MAX_MESSAGE = 16 * 1024;
const MAX_VIEWERS_PER_ROOM = 20;
const MAX_MESSAGES_PER_SECOND = 60;

// The overlay URL only holds this hash: knowing it does not let anyone publish.
export const roomId = (key: string) => createHash('sha256').update(key).digest('base64url').slice(0, 22);

// The models are fetched by the visitor's browser: from Hugging Face, or from MODELS_ORIGIN when self-hosted elsewhere.
const CSP = [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self'",
  `connect-src 'self' ${process.env.MODELS_ORIGIN ?? 'https://huggingface.co https://*.hf.co'}`,
  "base-uri 'none'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

async function serveStatic(req: IncomingMessage, res: ServerResponse, dist: string) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end();
  let path: string;
  try { path = decodeURIComponent(new URL(req.url!, 'http://x').pathname); } catch { return res.writeHead(400).end(); }
  if (path === '/healthz') return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('ok');
  if (path === '/') path = '/index.html';
  else if (!extname(path)) path += '.html';
  const root = path.startsWith('/models/') ? MODELS : dist;
  const file = normalize(join(root, root === MODELS ? path.slice('/models'.length) : path));
  if (!file.startsWith(root + sep) || path.includes('\0')) return res.writeHead(404).end();
  const info = await stat(file).catch(() => null);
  if (!info?.isFile()) return res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Length': info.size,
    // Astro puts a hash in the name of everything under /_astro/.
    'Cache-Control': path.startsWith('/_astro/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': CSP,
    'Permissions-Policy': 'microphone=(self), camera=(), geolocation=()',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

type Role = 'publisher' | 'viewer';
interface Room { publisher: WebSocket | null; viewers: Set<WebSocket> }

export function createServer(dist = DIST) {
  const rooms = new Map<string, Room>();
  const alive = new WeakSet<WebSocket>();
  const http = createHttpServer((req, res) => {
    serveStatic(req, res, dist).catch(() => res.destroy());
  });
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: MAX_MESSAGE });

  const send = (ws: WebSocket | null, data: string | object) => { if (ws?.readyState === 1) ws.send(typeof data === 'string' ? data : JSON.stringify(data)); };
  const broadcast = (room: Room, data: string | object) => { for (const v of room.viewers) send(v, data); };

  function enter(ws: WebSocket, id: string, role: Role) {
    const room: Room = rooms.get(id) ?? { publisher: null, viewers: new Set() };
    if (role === 'viewer' && room.viewers.size >= MAX_VIEWERS_PER_ROOM) { ws.close(1013, 'Room full'); return null; }
    rooms.set(id, room);
    if (role === 'viewer') {
      room.viewers.add(ws);
    } else {
      const previous = room.publisher;
      room.publisher = ws;
      previous?.close(4000, 'Replaced by another tab');
    }
    send(room.publisher, { type: 'viewers', count: room.viewers.size });
    return room;
  }

  function leave(ws: WebSocket, id: string, room: Room) {
    if (room.publisher === ws) { room.publisher = null; broadcast(room, { type: 'clear' }); }
    if (room.viewers.delete(ws)) send(room.publisher, { type: 'viewers', count: room.viewers.size });
    if (!room.publisher && !room.viewers.size) rooms.delete(id);
  }

  wss.on('connection', (ws) => {
    if (wss.clients.size > MAX_CLIENTS) return ws.close(1013, 'Server full');
    let id = '', room: Room | null = null, role: Role | undefined, windowStart = 0, count = 0;
    alive.add(ws);
    ws.on('pong', () => { alive.add(ws); });
    ws.on('error', () => {});
    ws.on('close', () => { clearTimeout(hello); if (room) leave(ws, id, room); });
    const hello = setTimeout(() => ws.close(4001, 'Hello expected'), 5000);

    ws.on('message', (raw, binary) => {
      if (binary) return ws.close(1003);
      const now = Date.now();
      if (now - windowStart > 1000) { windowStart = now; count = 0; }
      if (++count > MAX_MESSAGES_PER_SECOND) return ws.close(1008, 'Too many messages');
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return ws.close(1007); }

      if (!room) {
        if (msg?.type === 'publish' && typeof msg.key === 'string' && msg.key.length >= 32) {
          role = 'publisher'; id = roomId(msg.key);
        } else if (msg?.type === 'watch' && /^[\w-]{22}$/.test(msg.room)) {
          role = 'viewer'; id = msg.room;
        } else return ws.close(4001, 'Invalid hello');
        clearTimeout(hello);
        room = enter(ws, id, role);
        return;
      }
      if (role === 'publisher' && room.publisher === ws && ['captions', 'style', 'clear'].includes(msg?.type)) {
        broadcast(room, raw.toString());
      }
    });
  });

  const heartbeat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!alive.delete(ws)) { ws.terminate(); continue; }
      ws.ping();
    }
  }, 30_000);
  http.on('close', () => clearInterval(heartbeat));
  return http;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 4173), host = process.env.HOST ?? '127.0.0.1';
  createServer().listen(port, host, () => console.log(`Listening on http://localhost:${port}`));
}
