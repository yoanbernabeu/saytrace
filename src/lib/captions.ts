// Caption logic and rendering, shared by the app and the OBS overlay.
import type { AsrEvent, Word } from './engine.ts';

const MAX_BLOCKS = 3;
const LINES = 2;
export const HIDE_AFTER = 5000;

// Some scripts write units without a space between them: TinyASR marks those with `join`.
const text = (words: Word[]) => words.reduce((s, w) => s + (s && !w.join ? ' ' : '') + w.text, '').trim();

/** Turns TinyASR events into blocks of text to display. */
export class Transcript {
  #blocks: string[] = []; #open = '';

  apply(events: AsrEvent[]): boolean {
    let changed = false;
    for (const e of events) {
      if (e.type === 'commit' && e.words.length) {
        this.#blocks = [...this.#blocks, text(e.words)].slice(-MAX_BLOCKS);
        changed = true;
      } else if (e.type === 'partial') {
        // The final stop of unfinished text jumps from word to word: leave it out.
        const open = text([...e.open, ...e.tail]).replace(/[.,…。、،，۔।]+$/, '');
        changed ||= open !== this.#open;
        this.#open = open;
      }
    }
    return changed;
  }

  get blocks(): string[] { return this.#open ? [...this.#blocks, this.#open].slice(-MAX_BLOCKS) : [...this.#blocks]; }
  /** Nothing left that may still change. */
  get settled(): boolean { return !this.#open; }
  clear(): void { this.#blocks = []; this.#open = ''; }
}

/** Sent to the overlay as a DOM event, through OBS. The style comes along each time: an overlay can reload at any moment. */
export const EVENT = 'saytrace';
export interface CaptionEvent { style: Style; /** Absent when only the style changed. */ blocks?: string[] }

export const THEMES = ['box', 'outline', 'shadow'] as const;
export interface Style { theme: (typeof THEMES)[number]; size: number; position: 'top' | 'bottom'; lang: string }
export const DEFAULT_STYLE: Style = { theme: 'box', size: 56, position: 'bottom', lang: 'en' };

/** Settings come from storage or from the network: never trust their shape. */
export function cleanStyle(input: unknown): Style {
  const s = (input && typeof input === 'object' ? input : {}) as Partial<Record<keyof Style, unknown>>, d = DEFAULT_STYLE;
  const size = Number(s.size);
  return {
    theme: THEMES.find((t) => t === s.theme) ?? d.theme,
    size: size ? Math.min(120, Math.max(20, size)) : d.size,
    position: s.position === 'top' ? 'top' : 'bottom',
    // Lets the browser pick the right glyphs (Japanese and Chinese share code points).
    lang: typeof s.lang === 'string' && /^[\w-]{2,20}$/.test(s.lang) ? s.lang : d.lang,
  };
}

/** Shows blocks in `root`. Text always goes through textContent. */
export class CaptionView {
  #root: HTMLElement; #text = document.createElement('div'); #timer?: ReturnType<typeof setTimeout>; #sample = '';

  constructor(root: HTMLElement) {
    this.#root = root;
    root.classList.add('captions');
    root.style.setProperty('--lines', String(LINES));
    this.#text.className = 'captions-text';
    root.append(this.#text);
    this.setStyle({});
    this.hide();
  }

  setStyle(style: unknown): void {
    const { theme, position, size, lang } = cleanStyle(style);
    Object.assign(this.#root.dataset, { theme, position });
    this.#root.lang = lang;
    this.#root.style.setProperty('--size', String(size));
  }

  /** Text shown while there is nothing to caption (preview only). */
  set sample(value: string) { this.#sample = value; this.hide(); }

  show(blocks: unknown): void {
    if (!Array.isArray(blocks) || !blocks.length) return this.hide();
    this.#render(blocks.slice(-MAX_BLOCKS).map(String));
    this.#timer = setTimeout(() => this.hide(), HIDE_AFTER);
  }

  hide(): void {
    if (this.#sample) return this.#render([this.#sample]);
    clearTimeout(this.#timer);
    this.#root.classList.add('is-hidden');
  }

  #render(blocks: string[]): void {
    const el = this.#text;
    el.replaceChildren(...blocks.map((block) => {
      const p = document.createElement('p'), span = document.createElement('span');
      p.dir = 'auto';
      span.textContent = block;
      p.append(span);
      return p;
    }));
    // An earlier sentence only stays if it fits whole: no orphaned ends of sentences.
    const height = () => [...el.children].reduce((h, p) => h + (p as HTMLElement).offsetHeight, 0);
    while (el.children.length > 1 && height() > el.clientHeight + 1) el.firstChild!.remove();
    this.#root.classList.remove('is-hidden');
    clearTimeout(this.#timer);
  }
}
