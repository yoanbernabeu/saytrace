import type { AsrEvent, Word } from '../lib/engine';
import { AMBER, GREY, RED, WHITE, open } from './draw';

const RATE = 176; // pixels per second
const PEAK = 0.02; // seconds of audio per peak
const KEEP = 30; // seconds
const FONT = '15px "Geist Variable", system-ui, sans-serif';

interface Placed extends Word { /** Where it is written, in seconds: later than `start` when words are too close to fit. */ at: number; width: number }

/** The voice over the last seconds, each word written where it was spoken. */
export class Timeline {
  #el: HTMLCanvasElement; #peaks: number[] = []; #count = 0; #words: Placed[] = []; #pending: Placed[] = []; #receivedAt = 0; #level = 0;
  live = false;

  constructor(el: HTMLCanvasElement) { this.#el = el; }

  /** Seconds of audio received since the start of the session. */
  get time(): number { return this.#count * PEAK; }

  reset(): void { this.#peaks = []; this.#words = []; this.#pending = []; this.#count = 0; }

  addPeaks(peaks: number[]): void {
    this.#peaks.push(...peaks);
    this.#count += peaks.length;
    if (this.#peaks.length > 2 * KEEP / PEAK) this.#peaks.splice(0, KEEP / PEAK);
    this.#level = Math.max(...peaks, this.#level * 0.8);
    this.#receivedAt = performance.now();
  }

  addEvents(events: AsrEvent[]): void {
    for (const e of events) {
      if (e.type === 'commit') {
        this.#words.push(...this.#place(e.words));
        this.#pending = [];
        this.#words = this.#words.filter((w) => w.at > this.time - KEEP);
      } else if (e.type === 'partial') this.#pending = this.#place([...e.open, ...e.tail]);
    }
  }

  #place(words: Word[]): Placed[] {
    const c = this.#el.getContext('2d')!;
    c.font = `500 ${FONT}`;
    let previous = this.#words.at(-1);
    return words.map((w) => {
      const free = previous ? previous.at + previous.width + (w.join ? 0 : 5 / RATE) : 0;
      return previous = { ...w, at: Math.max(w.start, free), width: c.measureText(w.text).width / RATE };
    });
  }

  paint(): void {
    const c = open(this.#el);
    if (!c) return;
    const W = this.#el.offsetWidth, H = this.#el.offsetHeight, head = Math.round(W - 76), mid = 86;
    // Packets arrive every 40 ms: move smoothly in between.
    const now = this.time + (this.live && this.#count ? Math.min(0.06, (performance.now() - this.#receivedAt) / 1000) : 0);
    const x = (t: number) => head + (t - now) * RATE, first = now - head / RATE;

    c.font = '400 12px "Geist Variable", system-ui, sans-serif';
    for (let s = Math.ceil(first); s <= now; s++) {
      const px = Math.round(x(s)) + 0.5;
      c.fillStyle = '#34363b'; c.fillRect(px, 0, 1, s % 5 ? 5 : 10);
      if (s % 5 === 0 && s >= 0 && head - px > 40) { c.fillStyle = '#92949b'; c.fillText(`${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, px + 6, 14); }
    }

    const settled = this.#pending[0]?.start ?? Infinity, spoken = this.#words.at(-1)?.end ?? 0, from = this.#count - this.#peaks.length;
    for (let i = Math.max(from, Math.floor(first / PEAK)); i < this.#count; i++) {
      const t = i * PEAK, peak = this.#peaks[i - from], h = Math.max(1, Math.min(1, Math.sqrt(peak)) * 62);
      c.fillStyle = peak < 0.01 ? '#4a4c52' : t >= settled || t > spoken ? AMBER : GREY;
      c.fillRect(x(t), mid - h, 1.8, h * 2);
    }

    c.font = `500 ${FONT}`;
    for (const [words, final] of [[this.#words, true], [this.#pending, false]] as const) {
      for (const w of words) {
        const px = x(w.at);
        if (px + w.width * RATE < 0) continue;
        c.fillStyle = final ? '#5a5c62' : AMBER; c.fillRect(px, 158, Math.max(2, w.width * RATE - 2), 1);
        c.fillStyle = final ? WHITE : AMBER; c.fillText(w.text, px, 182);
      }
    }
    // Words pushed past the playhead stay out of the meter.
    c.clearRect(head, 0, W - head, H);
    c.fillStyle = this.live ? WHITE : '#6b6d73'; c.fillRect(head, 0, 1, H);
    const level = this.live ? Math.sqrt(this.#level) : 0;
    for (let i = 0; i < 24; i++) { c.fillStyle = i / 24 < level ? (i > 20 ? RED : AMBER) : '#2f3135'; c.fillRect(head + 25, 148 - i * 5.2, 26, 3); }
    if (!this.#count) {
      c.font = `400 ${FONT}`; c.fillStyle = '#92949b';
      c.fillText('Your voice shows up here, with each word where you said it.', 20, mid + 5, head - 40);
    }
  }
}
