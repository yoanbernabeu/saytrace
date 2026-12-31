// Thin layer over TinyASR's C API compiled to WebAssembly. No DOM: used by the worker and by the Node tests.

export interface Word { text: string; start: number; end: number; /** Written without a space before it. */ join?: boolean }
export type AsrEvent =
  | { type: 'commit'; words: Word[] }
  | { type: 'partial'; open: Word[]; tail: Word[] }
  | { type: 'eou' };

type Exports = Record<string, (...args: number[]) => number>;

export class Engine {
  #x!: Exports; #memory!: WebAssembly.Memory; #model = 0; #session = 0;

  static async create(wasmBytes: BufferSource): Promise<Engine> {
    const engine = new Engine();
    const { instance } = await WebAssembly.instantiate(wasmBytes, {
      env: { now: () => performance.now() / 1000 },
    });
    engine.#x = instance.exports as unknown as Exports;
    engine.#memory = instance.exports.memory as WebAssembly.Memory;
    return engine;
  }

  get memoryBytes() { return this.#memory.buffer.byteLength; }

  loadModel(model: Uint8Array, vad: Uint8Array): void {
    this.stop();
    if (this.#model) { this.#x.tinyasr_free(this.#model); this.#model = 0; }
    this.#model = this.#withBytes(model, (m) => this.#withBytes(vad, (v) =>
      this.#withError((err, size) => this.#x.tinyasr_load(m, model.length, v, vad.length, err, size))));
  }

  /** @param words vocabulary to favour (nicknames, game names…) */
  start(lang: string, words = ''): void {
    this.stop();
    this.#session = this.#withString(lang, (l) => this.#withError((err, size) =>
      // beam 1: greedy decoding, the cheapest on CPU
      this.#x.tinyasr_session_new(this.#model, l, this.#x.tinyasr_clock(), 1, 0, err, size)));
    if (words) {
      this.#withString(words, (w) => this.#x.tinyasr_session_set_context(this.#session, w, 0, 0, 0));
    }
  }

  /** @param pcm mono, 16 kHz */
  push(pcm: Float32Array): AsrEvent[] {
    if (!this.#session) return [];
    const bytes = new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    return this.#withBytes(bytes, (p) => this.#events(this.#x.tinyasr_session_push(this.#session, p, pcm.length)));
  }

  stop(): AsrEvent[] {
    if (!this.#session) return [];
    const events = this.#events(this.#x.tinyasr_session_finish(this.#session));
    this.#x.tinyasr_session_free(this.#session);
    this.#session = 0;
    return events;
  }

  // Wasm memory can grow on any call: always make a fresh view.
  #bytes() { return new Uint8Array(this.#memory.buffer); }

  #read(ptr: number): string {
    const m = this.#bytes();
    return new TextDecoder().decode(m.subarray(ptr, m.indexOf(0, ptr)));
  }

  #events(ptr: number): AsrEvent[] { return ptr ? JSON.parse(this.#read(ptr)) : []; }

  #withBytes<T>(bytes: Uint8Array, fn: (ptr: number) => T): T {
    const ptr = this.#x.tinyasr_alloc(bytes.length);
    if (!ptr) throw new Error('Out of memory');
    this.#bytes().set(bytes, ptr);
    try { return fn(ptr); } finally { this.#x.tinyasr_dealloc(ptr, bytes.length); }
  }

  #withString<T>(s: string, fn: (ptr: number) => T): T { return this.#withBytes(new TextEncoder().encode(`${s}\0`), fn); }

  #withError(fn: (err: number, size: number) => number): number {
    return this.#withBytes(new Uint8Array(512), (err) => {
      const result = fn(err, 512);
      if (!result) throw new Error(this.#read(err) || 'TinyASR error');
      return result;
    });
  }
}
