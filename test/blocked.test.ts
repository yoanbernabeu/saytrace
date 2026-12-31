import { test } from 'node:test';
import { launch, serve, skip } from './chrome.ts';

test('microphone refused', { skip, timeout: 60_000 }, async (t) => {
  const { base } = await serve(t), app = await (await launch(t, { allow: false })).page(`${base}/app`);
  await app.click('Allow microphone');
  await app.see('The microphone is blocked'); await app.shot('problem-blocked');
});
