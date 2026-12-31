import AsrWorker from '../lib/asr.worker?worker';
import type { FromWorker, ToWorker } from '../lib/asr.worker';
import { path } from '../config';
import { CaptionView, EVENT, HIDE_AFTER, Transcript, cleanStyle, type CaptionEvent, type Style } from '../lib/captions';
import type { AsrEvent } from '../lib/engine';
import { findLanguage, guessLanguage } from '../lib/languages';
import { MicError, listMics, openMic, type Mic } from '../lib/mic';
import { obsLabels } from '../lib/obs-labels';
import { Obs, type ObsState, type Presence } from '../lib/obs';
import { PACKS } from '../lib/packs';
import { AMBER, EDGE, GREY, WHITE, line, open, wave } from './draw';
import { PROBLEMS, type Problem, type ProblemKind } from './problems';
import { paintScene } from './scene';
import { Timeline } from './timeline';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const all = <T extends HTMLElement = HTMLElement>(selector: string) => [...document.querySelectorAll<T>(selector)];

// --- Settings ---
interface Settings { obs: { port: number; password: string; /** Has worked once: reconnect without asking. */ linked: boolean }; lang: string; mic: string; words: string; style: Style; /** First launch done. */ ready: boolean }

function load(): Settings {
  let s: Partial<Settings> = {};
  try { s = JSON.parse(localStorage.getItem('saytrace') ?? '') ?? {}; } catch { /* first visit */ }
  const lang = (findLanguage(s.lang) ?? guessLanguage(navigator.languages)).tag;
  return {
    obs: { port: Number(s.obs?.port) || 4455, password: s.obs?.password ?? '', linked: s.obs?.linked === true },
    lang, mic: s.mic ?? '', words: s.words ?? '', style: cleanStyle({ ...s.style, lang }), ready: s.ready === true,
  };
}
const settings = load();
let done = settings.ready;
const save = () => localStorage.setItem('saytrace', JSON.stringify({ ...settings, ready: done }));
save();

// --- State ---
const OBS_STEP = 3;
let state: 'idle' | 'loading' | 'live' = 'idle';
let step = 0, progress = 0, replaced = false;
let problem: ProblemKind | null = null;
let mic: Mic | null = null, worker: Worker | null = null, voicePort: MessagePort | null = null;
let heard = false, late = 0, ignoreLate = false, lastWords = 0, obsTimer: ReturnType<typeof setTimeout> | undefined;
let obsState: ObsState = 'off', presence: Presence = 'no';
let check: number[] = []; // peaks of the voice check
const transcript = new Transcript(), timeline = new Timeline($<HTMLCanvasElement>('timeline')), view = new CaptionView($('preview'));

// --- Rendering ---
function render() {
  const live = state === 'live', { kind, blocking } = { kind: problem, blocking: problem ? (PROBLEMS[problem] as Problem).blocking : false };
  $('setup').hidden = settings.ready;
  $('console').hidden = !settings.ready;
  for (const el of all('[data-step]')) el.hidden = Number(el.dataset.step) !== step || Boolean(blocking);

  // First launch
  $('download-language').textContent = findLanguage(settings.lang)!.name;
  const total = PACKS[findLanguage(settings.lang)!.pack].bytes / 1e6;
  $('done').textContent = String(Math.round(progress * total));
  $('total').textContent = String(Math.round(total));
  $('progress').ariaValueNow = String(Math.round(progress * 100));
  const words = transcript.blocks.join(' ');
  $('heard').textContent = words || 'Listening…';
  $('heard').dataset.state = !words ? 'waiting' : transcript.settled ? 'final' : 'open';
  $<HTMLButtonElement>('right').disabled = !words;
  const connected = obsState === 'on' && presence === 'yes';
  $('obs-title').textContent = connected ? 'You are ready to go live' : presence === 'restart' ? 'Restart OBS once' : 'Let Saytrace into OBS';
  $('finish').textContent = connected ? 'Open captions' : 'Do this later';
  $('finish').classList.toggle('main', connected);
  renderObs(connected);
  paintSteps();

  // Console
  setText('status', state === 'loading' ? (progress && progress < 1 ? `Downloading ${findLanguage(settings.lang)!.name}, ${Math.round(progress * 100)}%` : 'Starting')
    : `${live ? 'Live' : 'Stopped'}, ${connected ? 'OBS connected' : presence === 'restart' ? 'restart OBS once' : obsState === 'on' ? 'captions not in OBS yet' : 'OBS not connected'}`);
  $('status').dataset.live = String(live);
  $('toggle').textContent = state === 'idle' ? 'Start captions' : live ? 'Stop captions' : 'Starting…';
  $<HTMLButtonElement>('toggle').disabled = state === 'loading' || replaced;
  for (const el of all<HTMLSelectElement>('[data-field]')) el.disabled = state === 'loading';
  $('size-value').textContent = String(settings.style.size);
  for (const el of all('[data-theme]:is(button)')) el.ariaPressed = String(el.dataset.theme === settings.style.theme);
  for (const el of all('[data-position]:is(button)')) el.ariaPressed = String(el.dataset.position === settings.style.position);
  view.sample = live ? '' : 'Your captions will look like this.';

  // Problem
  const box = $('problem'), slot = $(settings.ready ? 'console-problem' : 'setup-problem');
  if (box.parentElement !== slot) slot.append(box);
  box.hidden = !kind;
  if (kind) {
    const p: Problem = PROBLEMS[kind];
    const set = (el: Element, text: string) => { if (el.textContent !== text) el.textContent = text; };
    set(box.querySelector('h2')!, p.title); set(box.querySelector('p')!, p.text); set(box.querySelector('button')!, p.action);
    const canvas = box.querySelector('canvas')!, c = open(canvas);
    if (c) p.paint(c, canvas.offsetWidth);
  }
}

/** Does not touch unchanged text, so screen readers stay quiet. */
function setText(id: string, text: string) { if ($(id).textContent !== text) $(id).textContent = text; }

const stepCanvases = all<HTMLCanvasElement>('.progress canvas');
function paintSteps() {
  const fill = [step > 0 ? 1 : 0, step > 1 ? 1 : step === 1 ? progress : 0, step > 2 ? 1 : 0, obsState === 'on' && presence === 'yes' ? 1 : 0];
  stepCanvases.forEach((el, i) => {
    el.parentElement!.classList.toggle('reached', i <= step);
    const c = open(el);
    if (!c) return;
    const width = el.offsetWidth - 24, y = el.offsetHeight / 2 + 4, height = y * 0.7;
    line(c, 12, width, y, EDGE);
    const color = i === step && !fill[i] || i === 1 && step === 1 ? AMBER : GREY;
    let head = fill[i];
    if (i === 2 && step >= 2) { // the real voice
      const slots = Math.floor(width / 4), per = Math.max(2, check.length / slots);
      c.fillStyle = color;
      for (let s = 0; s * per < check.length; s++) {
        const h = Math.max(1, Math.min(1, Math.sqrt(Math.max(...check.slice(Math.floor(s * per), Math.floor((s + 1) * per) || 1)))) * height);
        c.fillRect(12 + s * 4, y - h, 2, h * 2);
      }
      head = Math.min(1, check.length / per / slots);
    } else if (fill[i]) wave(c, { x: 12, width, y, height, seed: i + 1, color, to: fill[i], beats: 5 });
    if (i === step && fill[i] < 1) { c.fillStyle = WHITE; c.fillRect(12 + width * head, 0, 1.5, el.offsetHeight); }
  });
}

function report(kind: ProblemKind) { problem = kind; render(); }
function solved(...kinds: ProblemKind[]) { if (problem && kinds.includes(problem)) { problem = null; render(); } }

// --- Captions ---
async function start() {
  if (state !== 'idle' || replaced) return;
  state = 'loading'; problem = null; progress = 0; heard = false; late = 0; ignoreLate = false;
  transcript.clear(); timeline.reset(); check = [];
  render();
  try {
    mic = await openMic(settings.mic, onPeaks, () => fail('missing'));
  } catch (e) { console.error(e); return fail(e instanceof MicError ? e.code : 'unknown'); }
  await fillMics();
  if (!settings.ready && step === 0) step = 1;
  worker ??= createWorker();
  const channel = new MessageChannel(), { engine, pack } = findLanguage(settings.lang)!;
  voicePort = channel.port1;
  const message: ToWorker = { type: 'start', lang: engine, pack, words: settings.words.replace(/[,;\n]+/g, ' ').trim(), port: channel.port2 };
  worker.postMessage(message, [channel.port2]);
  render();
}

function stop() {
  mic?.close(); mic = null;
  if (state === 'live') worker?.postMessage({ type: 'stop' } satisfies ToWorker);
  state = 'idle'; timeline.live = false;
  solved('silent', 'obs', 'slow');
  render(); timeline.paint();
}

/** Applies a new microphone, language or word list. */
function restart() { if (state === 'live') { stop(); start(); } }

function fail(kind: ProblemKind) { stop(); report(kind); }

function createWorker() {
  const w = new AsrWorker();
  const crash = (kind: ProblemKind, message: string) => {
    if (w !== worker) return;
    console.error(message);
    w.terminate(); worker = null; // its memory can be in any state
    fail(kind);
  };
  w.onerror = (e) => crash('unknown', e.message);
  w.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
    if (m.type === 'progress') {
      const next = Math.min(1, m.done / m.total);
      if (next - progress > 0.005 || next === 1) { progress = next; render(); }
    } else if (m.type === 'ready') {
      if (state !== 'loading' || !mic) return;
      // Only now: audio heard during the download would come out all at once.
      mic.connect(voicePort!);
      state = 'live'; timeline.live = true;
      if (!settings.ready && step === 1) step = 2;
      render(); frame();
    } else if (m.type === 'events') { if (state !== 'loading') onEvents(m.events); }
    else if (m.type === 'lag') onLag(m.ms);
    else if (m.type === 'error') crash(m.code, m.message);
  };
  return w;
}

function onEvents(events: AsrEvent[]) {
  timeline.addEvents(events);
  // After a pause the previous text has left the screen: do not bring it back.
  if (performance.now() - lastWords > HIDE_AFTER && step !== 2) transcript.clear();
  if (!transcript.apply(events)) return;
  lastWords = performance.now();
  const { blocks } = transcript;
  view.show(blocks);
  send(blocks);
  if (!settings.ready) render();
}

function onPeaks(peaks: number[]) {
  timeline.addPeaks(peaks);
  if (!settings.ready && step === 2) { check.push(...peaks); if (check.length < 3000) paintSteps(); else check.splice(0, 1000); }
  if (!heard && Math.max(...peaks) > 0.01) { heard = true; solved('silent'); }
  if (!heard && timeline.time > 8 && !problem) report('silent');
}

function onLag(ms: number) {
  late = ms > 2500 ? late + 1 : 0;
  if (late > 4 && !problem && !ignoreLate) report('slow');
  if (ms < 1000) solved('slow');
}

let painted = 0;
const still = matchMedia('(prefers-reduced-motion: reduce)');
function frame(now = 0) {
  if (state !== 'live') return;
  requestAnimationFrame(frame);
  // 30 images per second are enough, and leave the graphics card to the game.
  if (now - painted < (still.matches ? 900 : 30)) return;
  painted = now;
  timeline.paint();
}

// --- OBS ---
// The guide names menus and buttons as this person sees them in OBS.
const { lang: obsLang, labels: [tools, serverSettings, enable, showInfo, serverPassword, copyLabel, apply] } = obsLabels(navigator.language);
const names: Record<string, string> = { tools, settings: serverSettings, enable, show: showInfo, password: serverPassword, copy: copyLabel, apply };
for (const el of all('[data-obs]')) { el.textContent = names[el.dataset.obs!]; el.lang = obsLang; }

/** The browser itself refuses to reach OBS. Asked for by Chrome and Edge only. */
let refused = false;
async function checkAccess() {
  const states = await Promise.all(['loopback-network', 'local-network-access'].map((name) => navigator.permissions.query({ name: name as PermissionName }).then((p) => p.state, () => '')));
  refused = states.find(Boolean) === 'denied';
  render();
}

const OBS_TEXT: Record<ObsState, string> = {
  off: 'Saytrace then adds the captions to the scene open in OBS.',
  connecting: 'Connecting… If your browser asks for access to apps on this device, choose Allow.',
  password: 'This is not the right password. Copy it again from OBS, with the button next to it.',
  unreachable: `OBS did not answer. Check that it is open and that “${enable}” is checked, then try again.`,
  on: '',
};
const forms = all<HTMLFormElement>('.obs-form');

const obs = new Obs(new URL(path('/overlay'), location.origin).href, (state, now) => {
  const lost = obsState === 'on' && state !== 'on';
  obsState = state; presence = now;
  if (state === 'on') {
    clearTimeout(obsTimer);
    if (!settings.obs.linked) { settings.obs.linked = true; save(); }
    solved('obs'); send();
  } else if (lost) obsTimer = setTimeout(() => { if (settings.ready && isLive() && !problem) report('obs'); }, 4000);
  render();
  if (state === 'unreachable') checkAccess();
});
const isLive = () => state === 'live';
const send = (blocks?: string[]) => obs.emit(EVENT, { style: settings.style, blocks } satisfies CaptionEvent);

function renderObs(connected: boolean) {
  const on = obsState === 'on';
  $('obs-guide').hidden = on;
  for (const form of forms) {
    form.querySelector<HTMLElement>('.obs-access')!.hidden = on;
    const help = form.querySelector<HTMLElement>('.obs-help');
    if (help) help.hidden = on;
    const text = connected ? 'Captions are in OBS.' : presence === 'restart' ? 'Captions are in your scene. Quit OBS and open it again, just this once, to show them.' : on ? 'OBS is connected, without captions yet.' : obsState === 'unreachable' && refused ? 'Your browser blocks access to OBS. Click the icon to the left of the address bar, allow access to apps on this device, then try again.' : OBS_TEXT[obsState];
    const status = form.querySelector<HTMLElement>('.obs-text')!, button = form.querySelector<HTMLButtonElement>('.obs-connect')!;
    if (status.textContent !== text) status.textContent = text;
    status.dataset.on = String(connected);
    button.textContent = on ? 'Add to current scene' : 'Connect OBS';
    button.disabled = obsState === 'connecting';
    button.classList.toggle('main', !connected && !settings.ready);
    button.hidden = presence === 'restart';
  }
}

for (const form of forms) {
  const password = form.elements.namedItem('password') as HTMLInputElement, port = form.elements.namedItem('port') as HTMLInputElement;
  const help = form.querySelector<HTMLElement>('.obs-help');
  if (help) help.onclick = () => { step = OBS_STEP; settings.ready = false; render(); }; // not saved: only a detour
  password.value = settings.obs.password; port.value = String(settings.obs.port);
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (obsState !== 'on') {
      Object.assign(settings.obs, { password: password.value.trim(), port: Number(port.value) || 4455 });
      save();
      if (!await obs.connect(settings.obs, false)) return;
    }
    await obs.addToScene().catch((e) => console.error(e));
  };
}

// Two tabs would send two sets of captions: the latest one wins.
navigator.locks?.request('saytrace', { steal: true }, () => new Promise(() => {})).catch(() => { replaced = true; obs.close(); fail('replaced'); });

// --- Controls ---
async function fillMics() {
  const mics = await listMics();
  if (!mics.some((d) => d.deviceId === settings.mic)) settings.mic = '';
  for (const el of all<HTMLSelectElement>('[data-field=mic]')) {
    el.replaceChildren(new Option('Default microphone', ''), ...mics.map((d) => new Option(d.label, d.deviceId)));
    el.value = settings.mic;
  }
}

for (const el of all<HTMLSelectElement>('[data-field]')) {
  const field = el.dataset.field as 'lang' | 'mic';
  el.value = settings[field];
  el.onchange = () => {
    settings[field] = el.value;
    for (const other of all<HTMLSelectElement>(`[data-field=${field}]`)) other.value = el.value;
    if (field === 'lang') restyle({ lang: el.value });
    save(); render(); restart();
  };
}
$<HTMLTextAreaElement>('words').value = settings.words;
$('words').onchange = (e) => { settings.words = (e.target as HTMLTextAreaElement).value; save(); restart(); };

function restyle(change: Partial<Style>) {
  settings.style = cleanStyle({ ...settings.style, ...change });
  view.setStyle(settings.style);
  send();
  save(); render();
}
$<HTMLInputElement>('size').value = String(settings.style.size);
$('size').oninput = (e) => restyle({ size: Number((e.target as HTMLInputElement).value) });
for (const el of all('button[data-theme]')) el.onclick = () => restyle({ theme: el.dataset.theme as Style['theme'] });
for (const el of all('button[data-position]')) el.onclick = () => restyle({ position: el.dataset.position as Style['position'] });

$('allow').onclick = start;
$('toggle').onclick = () => (state === 'live' ? stop() : start());
$('right').onclick = () => { step = OBS_STEP; render(); };
$('again').onclick = () => { transcript.clear(); check = []; if (state === 'live') render(); else start(); };
$('finish').onclick = () => { settings.ready = done = true; save(); render(); timeline.paint(); };

const problemButton = $('problem').querySelector('button')!;
problemButton.onclick = () => {
  if (problem === 'silent') all<HTMLSelectElement>('[data-field=mic]').find((el) => el.offsetWidth)?.focus();
  else if (problem === 'obs') obs.connect(settings.obs, true);
  else if (problem === 'slow') { ignoreLate = true; solved('slow'); }
  else if (problem === 'replaced') location.reload();
  else start();
};

addEventListener('resize', () => { render(); timeline.paint(); });
navigator.mediaDevices?.addEventListener('devicechange', fillMics);
paintScene($<HTMLCanvasElement>('scene'));
view.setStyle(settings.style);
await fillMics();
if (settings.obs.linked) obs.connect(settings.obs, true);
render(); timeline.paint();
document.fonts.ready.then(() => { render(); timeline.paint(); });
