import { cp, mkdtemp, writeFile, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { checkNative } from '../../skills/create-3d-component/scripts/check-native.mjs';
const dir = await mkdtemp(join(tmpdir(), 'native-check-'));
try {
  for (const [i, name, contents] of [
    [0],
    [1, 'src/x.js', 'x'],
    [2, 'design.md'],
    [3, 'src/leak.ts', "export * from '../../host'"],
    [4, 'package.json', 'peer'],
  ]) {
    const root = join(dir, String(i));
    await cp(
      new URL('../../skills/create-3d-component/assets/runtime/native/component/', import.meta.url),
      root,
      { recursive: true },
    );
    if (name) {
      const file = join(root, name);
      if (!contents) await rm(file);
      else
        await writeFile(file, i === 4 ? (await readFile(file, 'utf8')).replace('>=0.183.0', '*') : contents);
    }
    const result = await checkNative(root);
    assert.equal(result.ok, !i, JSON.stringify(result));
    if (i) assert.ok(result.diagnostics.some((d) => d.path === name));
  }
  console.log('PASS template + 4 invalid fixtures');
} finally {
  await rm(dir, { recursive: true, force: true });
}
