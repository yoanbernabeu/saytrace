import { AMBER, EDGE, GREY, RED, line, wave } from './draw';

type Paint = (c: CanvasRenderingContext2D, width: number) => void;
export interface Problem { title: string; text: string; action: string; /** Captions cannot run until it is solved. */ blocking?: boolean; paint: Paint }

const Y = 46, SEED = 7;
const voice = (c: CanvasRenderingContext2D, width: number, from: number, to: number, color = GREY) => wave(c, { x: 0, width, y: Y, height: 32, seed: SEED, color, from, to, beats: 5 });
const mark = (c: CanvasRenderingContext2D, x: number) => { c.fillStyle = RED; c.fillRect(x, 10, 2, 72); };
const dashes = (c: CanvasRenderingContext2D, from: number, to: number) => { for (let x = from; x < to; x += 14) line(c, x, 6, Y, EDGE); };
const cut: Paint = (c, w) => { line(c, 0, w, Y, EDGE); mark(c, 0); };

// Each trace shows what broke: cut off, missing, flat, unfinished, not received, late.
export const PROBLEMS = {
  blocked: { title: 'The microphone is blocked', text: 'Click the icon to the left of the address bar, set Microphone to Allow, then try again.', action: 'Try again', blocking: true, paint: cut },
  missing: { title: 'No microphone found', text: 'Plug one in, or check that no other app is using it, then look again.', action: 'Look again', blocking: true, paint: (c, w) => dashes(c, 0, w) },
  silent: { title: 'We can’t hear you', text: 'The microphone is on, but silent. Check its mute button, or pick another one.', action: 'Change microphone', paint: (c, w) => line(c, 0, w, Y, RED) },
  download: { title: 'The download stopped', text: 'Check your connection. The download will start over from the beginning.', action: 'Download again', blocking: true, paint: (c, w) => { line(c, 0, w, Y, EDGE); voice(c, w, 0, 0.58); mark(c, w * 0.58); } },
  obs: { title: 'OBS is disconnected', text: 'Captions still work here, but your viewers can’t see them. Check that the browser source is still in your scene.', action: 'Copy overlay link', paint: (c, w) => { voice(c, w, 0, 0.66); mark(c, w * 0.66); dashes(c, w * 0.69, w); } },
  slow: { title: 'Captions are falling behind', text: 'Your computer is busy. Closing other tabs or lowering your game settings can help.', action: 'Hide this message', paint: (c, w) => { voice(c, w, 0, 0.5); voice(c, w, 0.5, 1, AMBER); mark(c, w * 0.5); } },
  browser: { title: 'This browser can’t run captions', text: 'Open this page in a recent version of Chrome, Edge, Firefox or Safari.', action: 'Try again', blocking: true, paint: cut },
  replaced: { title: 'Captions moved to another tab', text: 'Only one tab at a time can send captions to OBS.', action: 'Use this tab', blocking: true, paint: cut },
  unknown: { title: 'Captions stopped', text: 'Something went wrong in the speech engine. Starting again usually fixes it.', action: 'Try again', blocking: true, paint: cut },
} satisfies Record<string, Problem>;
export type ProblemKind = keyof typeof PROBLEMS;
