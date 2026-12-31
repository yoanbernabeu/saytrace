export type RelayMessage =
  | { type: 'viewers'; count: number }
  | { type: 'captions'; blocks: string[] }
  | { type: 'style'; style: unknown }
  | { type: 'clear' };

interface Handlers { message(m: RelayMessage): void; up?(): void; down?(code: number): void }

/** Another tab took over: only that one may publish. */
export const REPLACED = 4000;
const INVALID = 4001;

/** Relay connection that reconnects by itself. */
export function connect(hello: object, { message, up, down }: Handlers) {
  let ws: WebSocket, delay = 500;
  const open = () => {
    ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws.onopen = () => { delay = 500; ws.send(JSON.stringify(hello)); up?.(); };
    ws.onmessage = (e) => message(JSON.parse(e.data));
    ws.onclose = (e) => {
      down?.(e.code);
      if (e.code === REPLACED || e.code === INVALID) return; // retrying would not help
      setTimeout(open, delay);
      delay = Math.min(delay * 2, 10_000);
    };
  };
  open();
  return { send(data: RelayMessage) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); } };
}

/** Public id of a room. Same formula as the server: knowing it does not let anyone publish. */
export async function roomId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return btoa(String.fromCharCode(...hash)).replaceAll('+', '-').replaceAll('/', '_').slice(0, 22);
}
