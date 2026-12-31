export const AMBER = '#f0b35b', WHITE = '#ecedee', GREY = '#c9cacd', EDGE = '#45474d', RED = '#ff6b52';

/** Sizes the canvas to its box and the screen density. Null while it is not displayed. */
export function open(el: HTMLCanvasElement): CanvasRenderingContext2D | null {
  const r = devicePixelRatio || 1, w = Math.round(el.offsetWidth * r), h = Math.round(el.offsetHeight * r);
  if (!w) return null;
  if (el.width !== w || el.height !== h) { el.width = w; el.height = h; }
  const c = el.getContext('2d')!;
  c.setTransform(r, 0, 0, r, 0, 0);
  c.clearRect(0, 0, el.offsetWidth, el.offsetHeight);
  return c;
}

export const line = (c: CanvasRenderingContext2D, x: number, w: number, y: number, color: string) => { c.fillStyle = color; c.fillRect(x, y - 0.5, w, 1); };

interface Wave { x: number; width: number; y: number; height: number; seed: number; color: string; from?: number; to?: number; beats?: number }

/** A drawn voice, always the same for a given seed. */
export function wave(c: CanvasRenderingContext2D, { x, width, y, height, seed, color, from = 0, to = 1, beats = Math.max(1, Math.round(width / 95)) }: Wave): void {
  c.fillStyle = color;
  for (let i = Math.ceil(from * width / 4) * 4; i < width * to; i += 4) {
    const p = i / width, t = i + seed * 97;
    const noise = Math.abs(Math.sin(t * 0.917) * 0.5 + Math.sin(t * 0.373 + 1) * 0.3 + Math.sin(t * 2.33) * 0.2);
    const h = Math.max(1, height * Math.sqrt(Math.sin(Math.PI * p)) * (0.35 + 0.65 * Math.abs(Math.sin(Math.PI * p * beats))) * (0.3 + 0.7 * noise));
    c.fillRect(x + i, y - h, 2, h * 2);
  }
}
