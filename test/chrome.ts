// Minimal Chrome driver (DevTools protocol), with a fake microphone that plays a file.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join } from 'node:path';
import type { TestContext } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';

const CHROME = process.env.CHROME ?? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync) ?? '';
export const skip = !existsSync(CHROME) && 'Chrome not found';
/** Picks French, the only model the tests need. */
export const french = "(() => { const s = [...document.querySelectorAll('[data-field=lang]')].find((e) => e.offsetWidth); s.value = 'fr'; s.dispatchEvent(new Event('change')); return true; })()";
export const dist = process.env.DIST ?? fileURLToPath(new URL('../dist-test', import.meta.url));

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

/** Serves the site from a subfolder, like GitHub Pages, and the models next to it. */
export async function serve(t: TestContext) {
  const network = { modelsDown: false }; // lets a test cut the downloads
  const server = createServer(async (req, res) => {
    const path = new URL(req.url!, 'http://x').pathname;
    if (network.modelsDown && path.endsWith('.tzf.gz')) return res.destroy();
    let file = path.startsWith('/models/') ? join(dist, '..', path) : join(dist, path.replace(/^\/saytrace\/?/, '/').replace(/\/$/, '/index'));
    if (!extname(file)) file += '.html';
    const body = path.startsWith('/models/') || path.startsWith('/saytrace') ? await readFile(file).catch(() => null) : null;
    if (body) res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': body.length }).end(body);
    else res.writeHead(404).end();
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { base: `http://localhost:${(server.address() as { port: number }).port}/saytrace`, network };
}

export async function launch(t: TestContext, { mic = 'fr.wav', allow = true } = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'saytrace-'));
  const wav = isAbsolute(mic) ? mic : fileURLToPath(new URL(`fixtures/${mic}`, import.meta.url));
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--window-size=1440,900',
    '--disable-features=AudioServiceSandbox', // otherwise Chrome cannot read the fake microphone's file (silence)
    '--use-fake-device-for-media-stream', ...(allow ? ['--use-fake-ui-for-media-stream'] : ['--deny-permission-prompts']), `--use-file-for-fake-audio-capture=${wav}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  let log = '', n = 0;
  const endpoint = await new Promise<string>((resolve) => chrome.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/127\S+/); if (m) resolve(m[0]); }));
  const cdp = new WebSocket(endpoint);
  await once(cdp, 'open');
  const pending = new Map<number, (v: any) => void>(), errors: string[] = [];
  cdp.on('message', (d) => {
    const m = JSON.parse(d.toString());
    if (m.id) { pending.get(m.id)?.(m.result ?? m); pending.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    if (m.method === 'Log.entryAdded' && m.params.entry.source === 'security') errors.push(m.params.entry.text);
  });
  const call = (method: string, params = {}, sessionId?: string) => new Promise<any>((r) => { pending.set(++n, r); cdp.send(JSON.stringify({ id: n, method, params, sessionId })); });
  t.after(async () => {
    const exited = once(chrome, 'exit');
    cdp.send(JSON.stringify({ id: 0, method: 'Browser.close' }));
    const force = setTimeout(() => chrome.kill('SIGKILL'), 3000);
    await exited; clearTimeout(force);
    chrome.stderr.destroy(); // a Chrome helper can hold it open for 20 s more
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });

  const version = call('Browser.getVersion').then((v) => v.userAgent.replace('Headless', ''));

  const page = async (url: string) => {
    const { targetId } = await call('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true });
    await call('Runtime.enable', {}, sessionId); await call('Log.enable', {}, sessionId); await call('Page.enable', {}, sessionId); 
    await call('Emulation.setUserAgentOverride', { userAgent: await version, acceptLanguage: 'en-US' }, sessionId);
    const go = (to: string) => call('Page.navigate', { url: to }, sessionId);
    const run = async (expression: string) => (await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, userGesture: true }, sessionId)).result?.value;
    const until = async (expression: string, ms = 15_000) => {
      for (const end = Date.now() + ms; Date.now() < end; await sleep(80)) { const v = await run(expression); if (v) return v; }
      throw new Error(`Timed out: ${expression}\npage: ${await run('document.body.innerText')}\n${errors.join('\n')}`);
    };
    /** Clicks the visible button with this label. */
    const click = (label: string) => until(`(() => { const b = [...document.querySelectorAll('button,a')].find((e) => e.textContent.trim() === ${JSON.stringify(label)} && e.offsetWidth && !e.disabled); b?.click(); return Boolean(b); })()`);
    const see = (text: string, ms?: number) => until(`document.body.innerText.includes(${JSON.stringify(text)})`, ms);
    const shot = async (name: string, width = 1440, height = 900) => {
      if (!process.env.SHOTS) return;
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
      await sleep(150);
      writeFileSync(join(process.env.SHOTS, `${name}.png`), Buffer.from((await call('Page.captureScreenshot', {}, sessionId)).data, 'base64'));
    };
    const close = () => call('Target.closeTarget', { targetId });
    await go(url);
    return { go, run, until, click, see, shot, close };
  };
  return { page, errors };
}
