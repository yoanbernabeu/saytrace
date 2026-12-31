import { path } from '../config';
import { Engine, type AsrEvent } from './engine.ts';
import { HF_URL, PACKS, REVISION, VAD_SHA256 } from './packs.ts';

export type ToWorker = { type: 'start'; lang: string; pack: string; words: string; port: MessagePort } | { type: 'stop' };
export type ErrorCode = 'download' | 'browser' | 'unknown';
export type FromWorker =
  | { type: 'progress'; done: number; total: number }
  | { type: 'ready' }
  | { type: 'events'; events: AsrEvent[] }
  | { type: 'lag'; ms: number }
  | { type: 'stopped' }
  | { type: 'error'; code: ErrorCode; message: string };

const CACHE = `models-${REVISION}`;
const post = (m: FromWorker) => postMessage(m);
let engine: Engine | undefined, loaded = '', running = false, lastLag = 0;

class CodedError extends Error {
  code: ErrorCode;
  constructor(code: ErrorCode, message: string) { super(message); this.code = code; }
}

function fail(e: unknown) {
  running = false;
  post({ type: 'error', code: e instanceof CodedError ? e.code : 'unknown', message: e instanceof Error ? e.message : String(e) });
}

async function download(file: string, sha256: string, onProgress?: (done: number) => void): Promise<Uint8Array> {
  const url = new URL(file, new URL(import.meta.env.PUBLIC_MODELS_URL || HF_URL, location.origin)).href;
  const cache = await caches.open(CACHE).catch(() => null);
  let blob = await (await cache?.match(url))?.blob();
  if (!blob) {
    const chunks: Uint8Array<ArrayBuffer>[] = [];
    try {
      const res = await fetch(url);
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      for (let done = 0, r; !(r = await reader.read()).done;) { chunks.push(r.value); onProgress?.(done += r.value.length); }
    } catch (e) { throw new CodedError('download', `${file}: ${e instanceof Error ? e.message : e}`); }
    blob = new Blob(chunks);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()));
    if (Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('') !== sha256) throw new CodedError('download', `${file}: checksum mismatch`);
    await cache?.put(url, new Response(blob)).catch(() => {}); // quota full: go on without the cache
  }
  return new Uint8Array(await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

async function createEngine(): Promise<Engine> {
  for (const name of ['tinyasr-relaxed.wasm', 'tinyasr.wasm']) {
    const bytes = await (await fetch(path(`/vendor/tinyasr/${name}`))).arrayBuffer();
    if (WebAssembly.validate(bytes)) return Engine.create(bytes);
  }
  throw new CodedError('browser', 'no WebAssembly SIMD');
}

function onAudio({ data: { pcm, at } }: MessageEvent<{ pcm: Float32Array; at: number }>) {
  if (!running) return;
  try {
    const events = engine!.push(pcm);
    if (events.length) post({ type: 'events', events });
    const now = Date.now();
    if (now - lastLag > 1000) { lastLag = now; post({ type: 'lag', ms: now - at }); }
  } catch (e) { fail(e); }
}

addEventListener('message', async ({ data: m }: MessageEvent<ToWorker>) => {
  try {
    if (m.type === 'start') {
      engine ??= await createEngine();
      if (loaded !== m.pack) {
        const { bytes: total, sha256 } = PACKS[m.pack];
        const [model, vad] = await Promise.all([
          download(`${m.pack}.tzf.gz`, sha256, (done) => post({ type: 'progress', done, total })),
          download('silero_vad.onnx.gz', VAD_SHA256),
        ]);
        loaded = '';
        engine.loadModel(model, vad);
        loaded = m.pack;
      }
      engine.start(m.lang, m.words);
      m.port.onmessage = onAudio;
      running = true;
      post({ type: 'ready' });
    } else {
      if (running) post({ type: 'events', events: engine!.stop() });
      running = false;
      post({ type: 'stopped' });
    }
  } catch (e) { fail(e); }
});
