import { readdir, readFile, lstat } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { checkTypeClosure } from '../assets/runtime/native/example/check-types.mjs';

/** Read-only checks for the native Three authoring template. */
export async function checkNative(root) {
  const diagnostics = [],
    files = [],
    dir = resolve(root);
  const fail = (path, message) => diagnostics.push({ path, message });
  async function walk(path) {
    for (const entry of await readdir(join(dir, path), { withFileTypes: true })) {
      const name = path + entry.name;
      if (entry.isDirectory()) await walk(name + '/');
      else if (
        !entry.isFile() ||
        !/^(src\/[\w/.-]+\.ts|package\.json|design\.md|engineering\.md|preset\.json)$/.test(name)
      )
        fail(name, 'Unsupported file or link');
      else files.push(name);
    }
  }
  try {
    if ((await lstat(dir)).isSymbolicLink()) throw Error('Linked root');
    await walk('');
    for (const name of [
      'package.json',
      'design.md',
      'engineering.md',
      'preset.json',
      'src/index.ts',
      'src/parameters.ts',
    ]) {
      if (!files.includes(name)) {
        fail(name, 'Missing file');
        continue;
      }
      const body = await readFile(join(dir, name), 'utf8');
      if (!body.trim()) fail(name, 'Empty file');
      if (name.endsWith('.json'))
        try {
          const m = JSON.parse(body);
          if (name === 'package.json') {
            const c = m.component;
            if (
              c?.formatVersion !== 1 ||
              !['object3d', 'borrowed-host'].includes(c.host) ||
              !c.id ||
              c.entry !== 'src/index.ts' ||
              c.parameters !== 'src/parameters.ts' ||
              m.exports?.['.'] !== './' + c.entry ||
              !Array.isArray(c.assets) ||
              c.assets.length
            )
              fail(name, 'Invalid native manifest');
            if (
              Object.keys(m.peerDependencies ?? {}).join() !== 'three' ||
              m.peerDependencies.three !== '>=0.183.0 <0.190.0'
            )
              fail(name, 'Invalid Three peer');
          }
        } catch (e) {
          fail(name, e.message);
        }
    }
    // Match the authoring template's dependency cache without loading candidate code.
    const nativeKey = createHash('sha256').update(resolve(dir, '../..')).digest('hex').slice(0, 20);
    const cache = join(
      process.env.LOCALAPPDATA || join(homedir(), '.cache'),
      'OctoComponentNative',
      nativeKey,
    );
    const require = createRequire(import.meta.url);
    let ts;
    try {
      ts = require('typescript');
    } catch {
      const lib = join(cache, 'node_modules/typescript/lib/typescript.js');
      try {
        ts = require(lib);
      } catch {
        throw Error('TypeScript unavailable. Set NODE_PATH to the build toolchain node_modules.');
      }
    }
    for (const name of files.filter((n) => n.endsWith('.ts'))) {
      const tree = ts.createSourceFile(
        name,
        await readFile(join(dir, name), 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      function visit(n) {
        if (
          ts.isCallExpression(n) &&
          (n.expression.kind === ts.SyntaxKind.ImportKeyword || n.expression.getText(tree) === 'require')
        )
          fail(name, 'Dynamic dependency');
        ts.forEachChild(n, visit);
      }
      visit(tree);
      if (
        name === 'src/index.ts' &&
        !tree.statements.some(
          (n) =>
            ts.isExportDeclaration(n) || n.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword),
        )
      )
        fail(name, 'Missing export');
    }
    try {
      await checkTypeClosure(ts, dir, files);
    } catch (e) {
      const dep = e.message.split(': ').at(-1);
      for (const name of files.filter((n) => n.endsWith('.ts')))
        if ((await readFile(join(dir, name), 'utf8')).includes(dep)) fail(name, e.message);
      if (!diagnostics.length) fail('src', e.message);
    }
  } catch (e) {
    fail(dir, e.message);
  }
  return { ok: diagnostics.length === 0, diagnostics };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await checkNative(process.argv[2] || '.');
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.ok ? 0 : 1;
}
