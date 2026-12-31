// Downloads model packs to models/, to self-host them or to run the tests.
// Usage: npm run models -- fr-de ja    (or: npm run models -- all)
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { HF_URL, PACKS, VAD_SHA256 } from '../src/lib/packs.ts';

const dir = new URL('../models/', import.meta.url);
const args = process.argv.slice(2);
const names = args.includes('all') ? Object.keys(PACKS) : args.length ? args : ['fr-de'];
const unknown = names.filter((n) => !PACKS[n]);
if (unknown.length) { console.error(`Unknown pack: ${unknown}\nAvailable: ${Object.keys(PACKS).join(' ')}`); process.exit(1); }

await mkdir(dir, { recursive: true });
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
for (const [file, expected] of [['silero_vad.onnx.gz', VAD_SHA256], ...names.map((n) => [`${n}.tzf.gz`, PACKS[n].sha256])]) {
  const target = new URL(file, dir);
  const local = await readFile(target).catch(() => null);
  if (local && sha(local) === expected) { console.log(`ok          ${file}`); continue; }
  const res = await fetch(HF_URL + file);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha(bytes) !== expected) throw new Error(`${file}: checksum mismatch`);
  await writeFile(new URL(`${file}.part`, dir), bytes);
  await rename(new URL(`${file}.part`, dir), target);
  console.log(`downloaded  ${file}`);
}
