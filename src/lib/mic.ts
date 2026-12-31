import { path } from '../config';

export class MicError extends Error {
  code: 'blocked' | 'missing';
  constructor(code: 'blocked' | 'missing', message: string) { super(message); this.code = code; }
}

export interface Mic { /** Hands the audio over to the worker holding the other end. */ connect(port: MessagePort): void; close(): void }

export async function openMic(deviceId: string, onPeaks: (peaks: number[]) => void, onLost: () => void): Promise<Mic> {
  // Only defined on HTTPS pages and localhost.
  if (!navigator.mediaDevices) throw new MicError('blocked', 'insecure page');
  const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
  const get = (extra: MediaTrackConstraints) => navigator.mediaDevices.getUserMedia({ audio: { ...audio, ...extra } });
  let stream: MediaStream;
  try {
    stream = await get(deviceId ? { deviceId: { exact: deviceId } } : {})
      // The saved microphone is unplugged: use the default one.
      .catch((e) => { if (e.name === 'OverconstrainedError') return get({}); throw e; });
  } catch (e) {
    const { name, message } = e as DOMException;
    throw new MicError(name === 'NotAllowedError' ? 'blocked' : 'missing', message);
  }
  const track = stream.getAudioTracks()[0];
  track.onended = onLost;

  const build = async (options?: AudioContextOptions) => {
    const context = new AudioContext(options);
    try {
      await context.audioWorklet.addModule(path('/mic-worklet.js'));
      const node = new AudioWorkletNode(context, 'mic');
      context.createMediaStreamSource(stream).connect(node).connect(context.destination); // silent output
      return { context, node };
    } catch (e) { context.close(); throw e; }
  };
  try {
    // Firefox refuses a 16 kHz context for a microphone: the worklet resamples instead.
    const { context, node } = await build({ sampleRate: 16000 }).catch(() => build());
    node.port.onmessage = (e) => onPeaks(e.data);
    return {
      connect: (port) => node.port.postMessage(port, [port]),
      close() { track.onended = null; node.port.onmessage = null; track.stop(); context.close(); },
    };
  } catch (e) { track.stop(); throw e; }
}

export async function listMics(): Promise<MediaDeviceInfo[]> {
  const devices = await navigator.mediaDevices?.enumerateDevices() ?? [];
  return devices.filter((d) => d.kind === 'audioinput' && d.deviceId && d.label && d.deviceId !== 'default');
}
