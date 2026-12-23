import { ensureCadPython } from './lib/cad-python.mjs';
try {
  const flags = process.argv.slice(2);
  if (flags.some((f) => !['--prepare', '--check', '--offline'].includes(f)))
    throw Error('使用 --check 或 --prepare [--offline]');
  const info = ensureCadPython({
    mode: flags.includes('--prepare') ? 'prepare' : 'check',
    offline: flags.includes('--offline') || process.env.SCENE3D_CAD_OFFLINE === '1',
  });
  console.log(JSON.stringify(info));
} catch (e) {
  console.error(e.message);
  process.exitCode = 4;
}
