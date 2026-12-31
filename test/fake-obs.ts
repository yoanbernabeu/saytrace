// Just enough of obs-websocket 5 to stand in for OBS.
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { WebSocketServer, type WebSocket } from 'ws';

type Data = Record<string, any>;
const sha256 = (s: string) => createHash('sha256').update(s).digest('base64');

/** OBS stores data in its own format, where lists only hold objects: anything else in them is lost. */
const asObsData = (d: Data): Data => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, Array.isArray(v) ? v.filter((i) => typeof i === 'object').map(asObsData) : v && typeof v === 'object' ? asObsData(v) : v]));

export async function fakeObs(password: string, port = 0) {
  const obs = {
    platform: 'windows', port: 0, scene: 'Game', inputs: new Map<string, { kind: string; settings: Data }>(), scenes: { Game: [], Chat: [] } as Record<string, string[]>,
    /** Called for each DOM event OBS would raise in its browser sources. */
    onEvent: (_name: string, _data: Data) => {},
    changed: () => { for (const ws of server.clients) ws.send(JSON.stringify({ op: 5, d: { eventType: 'InputRemoved', eventIntent: 8, eventData: {} } })); },
    async close() { for (const ws of server.clients) ws.terminate(); server.close(); await once(server, 'close'); },
  };
  const handlers: Record<string, (d: Data) => Data | void> = {
    GetInputList: ({ inputKind }) => ({ inputs: [...obs.inputs].filter(([, i]) => !inputKind || i.kind === inputKind).map(([inputName, i]) => ({ inputName, inputKind: i.kind })) }),
    GetInputSettings: ({ inputName }) => ({ inputSettings: obs.inputs.get(inputName)!.settings }),
    GetCurrentProgramScene: () => ({ currentProgramSceneName: obs.scene }),
    GetSceneItemList: ({ sceneName }) => ({ sceneItems: obs.scenes[sceneName].map((sourceName) => ({ sourceName })) }),
    GetVersion: () => ({ platform: obs.platform }),
    GetVideoSettings: () => ({ baseWidth: 2560, baseHeight: 1440 }),
    CreateInput: (d) => { obs.inputs.set(d.inputName, { kind: d.inputKind, settings: d.inputSettings }); obs.scenes[d.sceneName].push(d.inputName); },
    CreateSceneItem: (d) => { obs.scenes[d.sceneName].push(d.sourceName); },
    CallVendorRequest: ({ vendorName, requestType, requestData }) => { if (vendorName === 'obs-browser' && requestType === 'emit_event') obs.onEvent(requestData.event_name, asObsData(requestData.event_data)); },
  };
  const server = new WebSocketServer({ port, host: '127.0.0.1' });
  await once(server, 'listening');
  obs.port = (server.address() as { port: number }).port;
  server.on('connection', (ws: WebSocket) => {
    const salt = randomBytes(8).toString('base64'), challenge = randomBytes(8).toString('base64');
    ws.send(JSON.stringify({ op: 0, d: { rpcVersion: 1, authentication: { salt, challenge } } }));
    ws.on('message', (raw) => {
      const { op, d } = JSON.parse(raw.toString());
      if (op === 1) return d.authentication === sha256(sha256(password + salt) + challenge) ? ws.send(JSON.stringify({ op: 2, d: { negotiatedRpcVersion: 1 } })) : ws.close(4009);
      const responseData = handlers[d.requestType]?.(d.requestData);
      ws.send(JSON.stringify({ op: 7, d: { requestType: d.requestType, requestId: d.requestId, requestStatus: { result: d.requestType in handlers, code: 100 }, responseData } }));
    });
  });
  return obs;
}
