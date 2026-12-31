import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { french, launch, serve, skip } from './chrome.ts';
import { fakeObs } from './fake-obs.ts';

const fill = (name: string, value: string | number) => `(() => { [...document.querySelectorAll('[name=${name}]')].find((e) => e.offsetWidth).value = ${JSON.stringify(String(value))}; return true; })()`;

test('from the first visit to captions in OBS', { skip, timeout: 90_000 }, async (t) => {
  const { base } = await serve(t), { page, errors } = await launch(t), password = randomUUID();
  let obs = await fakeObs(password);
  obs.platform = 'macos';
  t.after(() => obs.close());
  const app = await page(`${base}/`);
  await app.see('Say it.'); await app.shot('home');
  await app.click('Start captions');

  await app.see('Which language do you stream in?');
  assert.equal(await app.run("document.querySelector('[data-field=lang]').value"), 'en');
  await app.run(french); await app.shot('setup-0');
  await app.click('Allow microphone');
  await app.see('Say something');
  await app.until("document.getElementById('heard').textContent.length > 25"); await app.shot('setup-2');
  await app.click('Looks right');

  await app.see('Let Saytrace into OBS'); await app.shot('setup-3');
  await app.run("document.querySelectorAll('.obs-form details').forEach((d) => { d.open = true; })");
  await app.run(fill('port', obs.port)); await app.run(fill('password', 'nope'));
  await app.click('Connect OBS');
  await app.see('This is not the right password');
  await app.run(fill('password', password));
  await app.click('Connect OBS');
  // On a Mac, the first browser source only works after a restart of OBS.
  await app.see('Quit OBS and open it again'); await app.shot('setup-restart');
  const first = obs;
  await obs.close();
  obs = Object.assign(await fakeObs(password, first.port), { inputs: first.inputs, scenes: first.scenes });
  await app.see('You are ready to go live'); await app.shot('setup-4');
  const [[name, source]] = obs.inputs;
  assert.deepEqual(source, { kind: 'browser_source', settings: { url: `${base}/overlay`, width: 2560, height: 1440 } });
  assert.deepEqual(obs.scenes, { Game: [name], Chat: [] });

  // A real overlay page receives what OBS would raise in it.
  const overlay = await page(source.settings.url);
  const forward = (event: string, detail: object) => { overlay.run(`dispatchEvent(new CustomEvent(${JSON.stringify(event)}, { detail: ${JSON.stringify(detail)} }))`); };
  obs.onEvent = forward;
  await app.click('Open captions');
  await app.see('Live, OBS connected');
  await app.click('Outline');
  await overlay.until("document.querySelector('[data-theme=outline]')");
  await overlay.until("document.body.innerText.includes('abonnement') && !document.querySelector('.is-hidden')", 25_000);
  assert.match(await app.run("document.getElementById('preview').innerText"), /abonnement/);
  await app.shot('console'); await overlay.shot('overlay', 1920, 1080);

  // Same source in a second scene, not a copy of it.
  obs.scene = 'Chat';
  await app.click('Add to current scene');
  for (const end = Date.now() + 3000; !obs.scenes.Chat.length && Date.now() < end;) await new Promise((r) => setTimeout(r, 50));
  assert.deepEqual([obs.scenes.Chat, obs.inputs.size], [[name], 1]);

  // OBS restarts: the app says so, then reconnects by itself.
  const { port, inputs } = obs;
  await obs.close();
  await app.see('OBS is disconnected', 8000); await app.shot('console-obs');
  obs = Object.assign(await fakeObs(password, port), { inputs, onEvent: forward });
  await app.until("document.getElementById('problem').hidden");
  await app.see('Live, OBS connected');
  obs.inputs.clear(); obs.changed(); // the user deletes the source
  await app.see('Live, captions not in OBS yet');
  await app.click('Add to current scene');
  await app.see('Live, OBS connected');

  // The illustrated steps stay within reach, and going back to them is not a new first launch.
  await obs.close();
  await app.click('Show me how');
  await app.see('Let Saytrace into OBS');
  obs = Object.assign(await fakeObs(password, port), { inputs: obs.inputs, onEvent: forward });
  await app.click('Open captions');
  await app.see('Live, OBS connected');

  // Changing a setting restarts the recognition without stopping the captions.
  await app.run(french);
  await app.see('Live, OBS connected');
  await overlay.until("document.body.innerText.length > 10 && !document.querySelector('.is-hidden')");
  await app.click('Stop captions');
  await app.see('Stopped, OBS connected');
  await overlay.until("document.querySelector('.is-hidden')", 8000);

  await app.go(`${base}/app`);
  await app.see('Stopped, OBS connected');
  assert.equal(await app.run("document.getElementById('setup').hidden"), true, 'the first launch only shows once');
  const second = await page(`${base}/app`);
  await app.see('Captions moved to another tab');
  assert.equal(await second.run("document.getElementById('problem').hidden"), true);
  assert.deepEqual(errors.filter((e) => !e.includes('ERR_CONNECTION_REFUSED')), []);
});
