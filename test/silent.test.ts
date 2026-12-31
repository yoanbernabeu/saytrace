import { test } from 'node:test';
import { french, launch, serve, skip } from './chrome.ts';

test('interrupted download, then a silent microphone', { skip, timeout: 60_000 }, async (t) => {
  const { base, network } = await serve(t), app = await (await launch(t, { mic: 'silence.wav' })).page(`${base}/app`);
  network.modelsDown = true;
  await app.see('Which language');
  await app.run(french);
  await app.click('Allow microphone');
  await app.see('The download stopped'); await app.shot('problem-download');
  network.modelsDown = false;
  await app.click('Download again');
  await app.see('Say something');
  await app.see('We can’t hear you', 14_000); await app.shot('problem-silent');
  await app.click('Change microphone');
  await app.until("document.activeElement.dataset.field === 'mic'");
});
