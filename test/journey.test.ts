import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launch, serve, skip } from './chrome.ts';

const french = "(() => { const s = [...document.querySelectorAll('[data-field=lang]')].find((e) => e.offsetWidth); s.value = 'fr'; s.dispatchEvent(new Event('change')); return true; })()";

test('from the first visit to captions in OBS', { skip, timeout: 90_000 }, async (t) => {
  const { base } = await serve(t), { page, errors } = await launch(t);
  const app = await page(base);
  await app.see('Say it.'); await app.shot('home');
  await app.click('Start captions');

  await app.see('Which language do you stream in?');
  assert.equal(await app.run("document.querySelector('[data-field=lang]').value"), 'en');
  await app.run(french); await app.shot('setup-0');
  await app.click('Allow microphone');
  await app.see('Say something');
  await app.until("document.getElementById('heard').textContent.length > 25"); await app.shot('setup-2');
  await app.click('Looks right');
  await app.see('Waiting for OBS'); await app.shot('setup-3');

  // The clipboard is off limits in this browser: the link shows up instead.
  await app.run("navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))");
  await app.click('Copy link');
  const link = await app.until("[...document.querySelectorAll('.link')].find((e) => e.offsetWidth)?.value");
  assert.match(link, /\/overlay#[\w-]{22}$/);
  let overlay = await page(link);
  await app.see('You are ready to go live');
  await app.click('Open captions');
  await app.see('Live, OBS connected');
  await app.click('Outline');
  await overlay.until("document.querySelector('[data-theme=outline]')");
  await overlay.until("document.body.innerText.includes('abonnement') && !document.querySelector('.is-hidden')", 25_000);
  assert.match(await app.run("document.getElementById('preview').innerText"), /abonnement/);
  await app.shot('console'); await overlay.shot('overlay', 1920, 1080);
  await app.click('Box');

  await overlay.close();
  await app.see('OBS is disconnected', 8000); await app.shot('console-obs');
  overlay = await page(link);
  await app.until("document.getElementById('problem').hidden");
  await overlay.until("document.querySelector('[data-theme=box]')"); // a late overlay gets the current look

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
  assert.deepEqual(errors, []);
});
