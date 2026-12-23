import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { verifyCad, version } from './cad-package.mjs';
import { ensureCadPython } from './cad-python.mjs';
const hash = (data) => createHash('sha256').update(data).digest('hex');
export function prepareCadImport(input, { out, optionsPath, convert = false, survey = false } = {}) {
  if (!input || !out || existsSync(out)) throw Error('请指定输入文件与未使用的审阅目录');
  const dir = resolve(out);
  const args = [
    verifyCad(),
    survey ? 'survey' : convert ? 'convert' : 'preview',
    resolve(input),
    '--out',
    dir,
  ];
  if (optionsPath) args.push('--options', resolve(optionsPath));
  const { executable } = ensureCadPython({ mode: 'prepare' });
  const result = spawnSync(process.execPath, args, {
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
    env: { ...process.env, SCENE3D_CAD_PYTHON: executable },
  });
  const reportPath = join(dir, 'report.json');
  if (result.error || !existsSync(reportPath))
    throw Error(result.error?.message || result.stderr || '未生成诊断报告');
  const r = JSON.parse(readFileSync(reportPath, 'utf8'));
  if (
    r.version !== 1 ||
    r.toolVersion !== version ||
    !(convert ? [0, 2, 3, 4] : [2, 3, 4]).includes(result.status) ||
    r.status !== ['ready', null, 'needs-confirmation', 'unsupported', 'failed'][result.status] ||
    existsSync(join(dir, 'building.json')) !== (result.status === 0) ||
    !Array.isArray(r.issues) ||
    r.issues.some((i) => i.severity === 'blocking') !== (result.status !== 0)
  )
    throw Error('诊断协议不匹配');
  const digest = (file, limit) => {
    if (statSync(file).size > limit) throw Error('文件超过限制');
    return hash(readFileSync(file));
  };
  if (r.inputSha256 !== null && r.inputSha256 !== digest(input, 16 * 1024 * 1024))
    throw Error('输入摘要不匹配');
  if (
    r.optionsSha256 !== null &&
    r.optionsSha256 !== (optionsPath ? digest(optionsPath, 1024 * 1024) : hash('{"version":1}'))
  )
    throw Error('选项摘要不匹配');
  const preview = result.status === 2 || result.status === 0;
  const buildingPath = join(dir, 'building.json');
  let draftPath;
  if (survey && result.status === 2) {
    draftPath = join(dir, 'candidate.json');
    const candidate = JSON.parse(readFileSync(draftPath));
    const evidence = JSON.parse(readFileSync(join(dir, 'trace.json')));
    if (
      r.headerUnit !== 'm' ||
      r.metresPerUnit !== 1 ||
      !r.issues.some((i) => i.code === 'SURVEY_DRAFT') ||
      evidence.source !== r.inputSha256 ||
      evidence.status !== 'needs-confirmation' ||
      !candidate.elements.length ||
      candidate.elements.some((n) => !evidence.trace[n.id]?.refs?.length)
    )
      throw Error('展示草案缺少来源或标定');
  }
  if (result.status === 0) {
    const doc = JSON.parse(readFileSync(buildingPath));
    const sources = JSON.parse(readFileSync(join(dir, 'object-sources.json')));
    if (
      doc.schemaVersion !== 1 ||
      doc.unit !== 'm' ||
      !doc.elements.length ||
      doc.elements.some((e) => !sources[e.id]?.length) ||
      doc.levels.some((l) => !r.transforms[l.id]?.inverse)
    )
      throw Error('建筑版本或来源映射不完整');
  }
  if (
    preview &&
    (!r.inputSha256 ||
      !r.optionsSha256 ||
      !['overlay.svg', 'drawing.json', 'sources.json'].every((file) => existsSync(join(dir, file))))
  )
    throw Error('缺少预览证据');
  const summary = [
    'DXF 诊断 · ' + r.status,
    '比例 ' + (r.metresPerUnit ? '每原图单位 ' + r.metresPerUnit + ' 米' : '未标定'),
    '图层 ' + (r.layers?.join('、') || '无'),
    '标高 ' + (r.levels?.map((l) => l.id + ' ' + l.elevation + ' m').join('、') || '未提供'),
    '排除 ' + (r.excluded?.join('、') || '无'),
    ...r.assumptions,
    ...r.issues.map((i) => i.code + ' [' + i.refs.join(',') + '] ' + i.reason + '。' + i.action),
  ].join('\n');
  writeFileSync(join(dir, 'summary.txt'), summary + '\n', { flag: 'wx' });
  return {
    status: r.status,
    reportPath,
    draftPath,
    buildingPath: result.status === 0 ? buildingPath : undefined,
    summary,
    exit: result.status,
    overlayPath: preview ? join(dir, 'overlay.svg') : undefined,
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [input, out, optionsPath] = process.argv.slice(2);
  const result = prepareCadImport(input, { out, optionsPath });
  console.log(result.summary);
  process.exitCode = result.exit;
}
