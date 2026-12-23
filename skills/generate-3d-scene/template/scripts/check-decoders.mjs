import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const threeRoot = resolve(dirname(require.resolve('three')), '..');
const readText = (file) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');

for (const name of ['draco_decoder.js', 'draco_wasm_wrapper.js']) {
  const shipped = new URL(`../public/decoders/draco/${name}`, import.meta.url);
  const upstream = resolve(threeRoot, 'examples/jsm/libs/draco', name);
  if (readText(shipped) !== readText(upstream)) {
    throw new Error(`Draco decoder differs from installed Three.js: ${name}`);
  }
}
