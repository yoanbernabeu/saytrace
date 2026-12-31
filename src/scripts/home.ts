import { AMBER, EDGE, WHITE, line, open, wave } from './draw';
import { paintScene } from './scene';

const canvas = (id: string) => document.getElementById(id) as HTMLCanvasElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const hero = canvas('hero'), voice = canvas('voice');
const words = [...document.querySelectorAll<HTMLElement>('.word')];
const lanes = [...document.querySelectorAll<HTMLCanvasElement>('.lane')];

// --- Headline: spoken once. Words light up as the playhead passes, then settle. ---
let head = Infinity;

function boxes() {
  const o = hero.getBoundingClientRect(), rects = words.map((w) => w.getBoundingClientRect());
  const total = rects.reduce((s, r) => s + r.width, 0);
  let at = 0;
  return rects.map((r) => {
    const from = at / total;
    at += r.width;
    return { x: r.left - o.left + 4, y: r.top - o.top, width: r.width - 8, height: r.height, from, to: at / total };
  });
}

function paintHero() {
  const c = open(hero);
  if (!c) return;
  const settled = head === Infinity;
  boxes().forEach((b, i) => {
    words[i].classList.toggle('next', b.from >= head);
    words[i].classList.toggle('said', !settled && b.from < head);
    if (head <= b.from) return;
    const text = b.height / 2.11, progress = Math.min(1, (head - b.from) / (b.to - b.from));
    wave(c, { x: b.x, width: b.width, y: b.y + text * 0.62, height: text * 0.5, seed: i + 1, color: settled ? '#8c8e95' : AMBER, to: progress });
    if (head < b.to) { c.fillStyle = WHITE; c.fillRect(b.x + b.width * progress, b.y, 1.5, b.height); }
  });
}

function sweep() {
  const start = performance.now() + 350, duration = 2600;
  const tick = (now: number) => {
    head = Math.max(0, Math.min(1, (now - start) / duration));
    paintHero();
    if (head < 1) requestAnimationFrame(tick);
    else setTimeout(() => { head = Infinity; paintHero(); }, 380);
  };
  requestAnimationFrame(tick);
}

function paintRest() {
  lanes.forEach((el, i) => {
    const c = open(el);
    if (!c) return;
    const w = el.offsetWidth, cut = 0.52 + (i % 3) * 0.05;
    line(c, 0, w, 22, EDGE);
    [[0, cut], [cut + 0.1, 0.98]].forEach(([a, b], k) => wave(c, { x: a * w, width: (b - a) * w, y: 22, height: 19, seed: i * 5 + k + 2, color: '#b4b6bb' }));
  });
  const c = open(voice);
  if (c) wave(c, { x: 0, width: voice.offsetWidth, y: 28, height: 25, seed: 11, color: AMBER });
}

addEventListener('resize', () => { paintHero(); paintRest(); });
document.fonts.ready.then(() => { paintRest(); if (still.matches) paintHero(); else sweep(); });

// --- Stream ---
paintScene(canvas('scene'));
const SAID = ['Okay chat, one more try and then we take a break.', 'He always opens with the left swing, so I roll under it.', 'Thank you so much for the raid, welcome in everyone!'].map((s) => s.split(' '));
const demo = document.querySelector('#demo span')!, pause = document.getElementById('pause')!;
let sentence = 1, shown = SAID[1].length, hold = 0, paused = still.matches;
const label = () => { pause.textContent = paused ? 'Play' : 'Pause'; };
label();
pause.onclick = () => { paused = !paused; label(); };
setInterval(() => {
  if (paused || document.hidden) return;
  if (shown < SAID[sentence].length) demo.textContent = SAID[sentence].slice(0, ++shown).join(' ');
  else if (++hold > 7) { sentence = (sentence + 1) % SAID.length; shown = hold = 0; }
}, 270);
