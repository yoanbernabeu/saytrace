// Talks to OBS through its own WebSocket server (obs-websocket 5, part of OBS since version 28).
// https://github.com/obsproject/obs-websocket/blob/master/docs/generated/protocol.md

const SOURCE = 'Saytrace captions';
const WRONG_PASSWORD = 4009;
const INPUT_EVENTS = 1 << 3;
const RETRY = 3000;

export type ObsState = 'off' | 'connecting' | 'password' | 'unreachable' | 'on';
/** Whether OBS shows our overlay. `restart`: it will, once OBS has been restarted. */
export type Presence = 'no' | 'restart' | 'yes';
export interface Access { port: number; password: string }
type Data = Record<string, any>;

async function sha256(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}

export class Obs {
  #ws: WebSocket | null = null; #requests = new Map<string, { resolve(d: Data): void; reject(e: Error): void }>(); #id = 0;
  #retry?: ReturnType<typeof setTimeout>; #overlay: string; #changed: (state: ObsState, presence: Presence) => void; #restart = false;

  /** @param overlay address of the overlay page @param changed called with each change of state */
  constructor(overlay: string, changed: (state: ObsState, presence: Presence) => void) { this.#overlay = overlay; this.#changed = changed; }

  /** Resolves to whether it worked. A connection that is lost, or that fails with `persist`, is tried again by itself. */
  connect(access: Access, persist: boolean): Promise<boolean> {
    this.close();
    if (!persist) this.#changed('connecting', 'no');
    return new Promise((resolve) => {
      let ready = false;
      const ws = this.#ws = new WebSocket(`ws://127.0.0.1:${access.port}`);
      ws.onmessage = async ({ data }) => {
        const { op, d } = JSON.parse(data) as { op: number; d: Data };
        if (op === 0) {
          const auth = d.authentication;
          ws.send(JSON.stringify({ op: 1, d: { rpcVersion: 1, eventSubscriptions: INPUT_EVENTS, ...(auth && { authentication: await sha256(await sha256(access.password + auth.salt) + auth.challenge) }) } }));
        } else if (op === 2) { ready = true; this.#restart = false; await this.#refresh(); resolve(true); }
        else if (op === 5) this.#refresh(); // a source was added, removed or renamed
        else if (op === 7) {
          const request = this.#requests.get(d.requestId);
          this.#requests.delete(d.requestId);
          if (d.requestStatus.result) request?.resolve(d.responseData ?? {});
          else request?.reject(new Error(`${d.requestType}: ${d.requestStatus.comment ?? d.requestStatus.code}`));
        }
      };
      ws.onclose = ({ code }) => {
        if (ws !== this.#ws) return resolve(false);
        this.#drop();
        this.#changed(code === WRONG_PASSWORD ? 'password' : 'unreachable', 'no');
        if ((ready || persist) && code !== WRONG_PASSWORD) this.#retry = setTimeout(() => this.connect(access, true), RETRY);
        resolve(false);
      };
    });
  }

  close(): void {
    clearTimeout(this.#retry);
    const ws = this.#ws;
    this.#drop();
    ws?.close();
  }

  #drop(): void {
    this.#ws = null;
    for (const { reject } of this.#requests.values()) reject(new Error('OBS disconnected'));
    this.#requests.clear();
  }

  #call(requestType: string, requestData: Data = {}): Promise<Data> {
    return new Promise((resolve, reject) => {
      if (this.#ws?.readyState !== WebSocket.OPEN) return reject(new Error('OBS disconnected'));
      const requestId = String(++this.#id);
      this.#requests.set(requestId, { resolve, reject });
      this.#ws.send(JSON.stringify({ op: 6, d: { requestType, requestId, requestData } }));
    });
  }

  /** Name of the browser source showing our overlay, whatever the user called it. */
  async #find(): Promise<string | undefined> {
    const { inputs } = await this.#call('GetInputList', { inputKind: 'browser_source' });
    for (const { inputName } of inputs) {
      const { inputSettings } = await this.#call('GetInputSettings', { inputName });
      if (inputSettings.url === this.#overlay) return inputName;
    }
  }

  async #refresh(): Promise<void> {
    try { this.#changed('on', !await this.#find() ? 'no' : this.#restart ? 'restart' : 'yes'); } catch { /* disconnected meanwhile */ }
  }

  /** Puts the captions in the scene on air, once. */
  async addToScene(): Promise<void> {
    const { currentProgramSceneName: sceneName } = await this.#call('GetCurrentProgramScene');
    const sourceName = await this.#find();
    if (sourceName) {
      const { sceneItems } = await this.#call('GetSceneItemList', { sceneName });
      if (!sceneItems.some((i: Data) => i.sourceName === sourceName)) await this.#call('CreateSceneItem', { sceneName, sourceName });
    } else {
      const { baseWidth: width, baseHeight: height } = await this.#call('GetVideoSettings');
      const { inputs } = await this.#call('GetInputList'), names = new Set(inputs.map((i: Data) => i.inputName));
      let inputName = SOURCE;
      for (let n = 2; names.has(inputName); n++) inputName = `${SOURCE} ${n}`;
      // On macOS, OBS cannot start its browser from a remote request: the very first browser source stays blank until OBS restarts.
      const { platform } = await this.#call('GetVersion');
      this.#restart = platform === 'macos' && !inputs.some((i: Data) => i.inputKind === 'browser_source');
      await this.#call('CreateInput', { sceneName, inputName, inputKind: 'browser_source', inputSettings: { url: this.#overlay, width, height } });
    }
    await this.#refresh();
  }

  /** Raises a DOM event in every browser source of OBS. The data travels as text, in `detail.json`: OBS drops lists of strings. */
  emit(event_name: string, data: object): void {
    this.#call('CallVendorRequest', { vendorName: 'obs-browser', requestType: 'emit_event', requestData: { event_name, event_data: { json: JSON.stringify(data) } } }).catch(() => {});
  }
}
