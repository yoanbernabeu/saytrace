import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Transcript } from '../src/lib/captions.ts';
import { guessLanguage } from '../src/lib/languages.ts';
import { obsLabels } from '../src/lib/obs-labels.ts';
import { Engine } from '../src/lib/engine.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url));

test('transcribes French as it is spoken', async () => {
  const engine = await Engine.create(read('public/vendor/tinyasr/tinyasr-relaxed.wasm'));
  engine.loadModel(gunzipSync(read('models/fr-de.tzf.gz')), gunzipSync(read('models/silero_vad.onnx.gz')));
  const wav = readFileSync(new URL('fixtures/fr.wav', import.meta.url));
  const pcm = Float32Array.from({ length: (wav.length - 44) >> 1 }, (_, i) => wav.readInt16LE(44 + i * 2) / 32768);

  engine.start('fr', 'Kévin Elden Ring');
  const transcript = new Transcript(), committed: string[] = [];
  let partials = 0;
  for (let i = 0; i + 640 <= pcm.length; i += 640) {
    const events = engine.push(pcm.subarray(i, i + 640));
    partials += events.filter((e) => e.type === 'partial').length;
    committed.push(...events.filter((e) => e.type === 'commit').flatMap((e) => e.words.map((w) => w.text)));
    transcript.apply(events);
  }
  engine.stop();
  const text = committed.join(' ');
  assert.match(text, /Merci beaucoup pour ton abonnement/);
  assert.match(text, /courir (vers )?la sortie/);
  assert.ok(partials > 20, 'text shows up while speaking');
  assert.ok(transcript.blocks.length <= 3);
  assert.throws(() => engine.start('xx'));
});

test('new unfinished text replaces the previous one, without its final stop', () => {
  const w = (...t: string[]) => t.map((text) => ({ text, start: 0, end: 0 }));
  const t = new Transcript();
  t.apply([{ type: 'partial', open: w('Salut', 'tout.'), tail: [] }]);
  assert.deepEqual(t.blocks, ['Salut tout']);
  assert.equal(t.apply([{ type: 'partial', open: w('Salut', 'tout,'), tail: [] }]), false);
  t.apply([{ type: 'commit', words: w('Salut', 'tout.') }, { type: 'partial', open: [], tail: [] }]);
  assert.deepEqual(t.blocks, ['Salut tout.']);
});

test('units marked `join` are written without a space', () => {
  const t = new Transcript();
  t.apply([{ type: 'commit', words: [{ text: '你', start: 0, end: 0 }, { text: '好', start: 0, end: 0, join: true }] }]);
  assert.deepEqual(t.blocks, ['你好']);
});

test('guesses the language of the browser', () => {
  assert.equal(guessLanguage(['fr-CA']).tag, 'fr');
  assert.equal(guessLanguage(['zh-TW']).tag, 'zh-Hant');
  assert.equal(guessLanguage(['xx', 'pt-BR']).tag, 'pt');
  assert.equal(guessLanguage([]).tag, 'en');
});

test('names the buttons of OBS in the language of the browser', () => {
  assert.equal(obsLabels('fr-CA').labels[2], 'Activer le serveur WebSocket');
  assert.equal(obsLabels('pt').lang, 'pt-BR');
  for (const tag of ['en-GB', 'xx']) assert.equal(obsLabels(tag).labels[0], 'Tools');
});
