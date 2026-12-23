import { createHash } from 'node:crypto';
import { readFileSync, lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { rejectLinkedPath } from './plain-path.mjs';
export const directory = fileURLToPath(new URL('../../vendor/cad', import.meta.url));
export const digest = (data) => createHash('sha256').update(data).digest('hex');
export const version = '0.7.0';
const names = [
  'LICENSE.txt',
  'PYTHON-NOTICES.txt',
  'THIRD-PARTY.txt',
  'cli.mjs',
  'read_model.py',
  'win32-x64-cp312.txt',
];
export function unpack(bytes, expected) {
  if (digest(bytes) !== expected) throw Error('CAD 归档摘要不匹配');
  const { manifest: m, files } = JSON.parse(gunzipSync(bytes, { maxOutputLength: 8 * 1024 * 1024 }));
  if (
    m.name !== '@a3d/cad-offline' ||
    m.version !== version ||
    m.protocol !== 2 ||
    m.bridge !== 1 ||
    m.python !== 'win32-x64-cp312' ||
    m.ezdxf !== '1.4.5' ||
    m.building !== 1 ||
    m.components !== '0.1.1' ||
    m.node !== 24
  )
    throw Error('CAD 工具版本不兼容');
  if (
    Object.keys(files).sort().join('|') !== names.join('|') ||
    Object.keys(m.files).sort().join('|') !== names.join('|')
  )
    throw Error('CAD 归档文件列表不匹配');
  for (const key of names)
    if (typeof files[key] !== 'string' || !files[key].length || digest(files[key]) !== m.files[key])
      throw Error('CAD 文件损坏 ' + key);
  return { manifest: { ...m, sha256: expected }, files };
}
export function verifyCad(root = directory) {
  rejectLinkedPath(root);
  if (Number(process.versions.node.split('.')[0]) < 24) throw Error('CAD 需要 Node 24 或更高版本');
  const list = [...names, 'manifest.json', 'tool.json.gz'].sort();
  if (readdirSync(root).sort().join('|') !== list.join('|')) throw Error('CAD 目录不完整');
  for (const file of list) if (!lstatSync(join(root, file)).isFile()) throw Error('CAD 文件类型错误');
  const read = (file) => readFileSync(join(root, file));
  const current = JSON.parse(read('manifest.json'));
  const { manifest } = unpack(read('tool.json.gz'), current.sha256);
  if (JSON.stringify(current) !== JSON.stringify(manifest)) throw Error('CAD 清单不匹配');
  for (const key of names) if (digest(read(key)) !== manifest.files[key]) throw Error('CAD 安装损坏 ' + key);
  return join(root, 'cli.mjs');
}
