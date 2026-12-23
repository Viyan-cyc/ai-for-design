import { parseArgs } from 'node:util';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  statSync,
  renameSync,
  mkdtempSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join, basename } from 'node:path';
import { planImageInfo } from './lib/plan-image-info.mjs';
import { digest } from './lib/cad-package.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';
import { resolveFloorplan } from './lib/auto-survey.mjs';
import { prepareDraft } from './lib/cad-review.mjs';
import { doorClearance, solidMass } from './lib/cad-audit.mjs';

const scripts = dirname(fileURLToPath(import.meta.url));
const { positionals, values: v } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string' },
    mpp: { type: 'string' },
    reading: { type: 'string' },
    study: { type: 'boolean' },
    info: { type: 'boolean' },
    python: { type: 'boolean' },
    theme: { type: 'string', default: 'light' },
  },
});
if (positionals.length !== 1 || !['light', 'dark', 'both'].includes(v.theme))
  throw Error(
    'prepare-floorplan.mjs <PNG/JPEG> --info 或 [--out <新目录>] (--reading 判读.json | --python) [--mpp 米/像素] [--theme light|dark]',
  );
const image = resolve(positionals[0]);
if (!statSync(image).isFile() || statSync(image).size > 32 * 1024 * 1024) throw Error('图片最多 32 MiB');
const bytes = readFileSync(image),
  sha256 = digest(bytes),
  info = planImageInfo(bytes);
if (v.info) {
  console.log(JSON.stringify({ ...info, sha256 }));
  process.exit(0);
}
if (!v.study && !v.python && !v.reading)
  throw Error('请用多模态判读并提供 --reading，无法看图时才使用 --python');
let dest = resolve(v.out ?? 'outputs/floorplans/floorplan');
if (!v.out) {
  const base = dest;
  for (let i = 2; existsSync(dest); i++) dest = base + '-' + i;
}
rejectLinkedPath(dest);
if (existsSync(dest)) throw Error('请指定新目录，已有工程不会被覆盖');
const reading = v.reading ? JSON.parse(readFileSync(v.reading, 'utf8')) : {};
if (v.reading && (reading.sha256 !== sha256 || !reading.reason?.trim()))
  throw Error('判读记录须与图片摘要匹配并说明依据');
const mpp = Number(v.mpp ?? reading.mpp ?? 0);
if ((v.mpp !== undefined || reading.mpp !== undefined) && !(mpp >= 0.001 && mpp <= 0.1))
  throw Error('每像素米数超出范围');
mkdirSync(dirname(dest), { recursive: true });
if (v.python && reading.walls !== undefined)
  throw Error('已有墙线时请直接使用 --reading，不要再启用 --python');
if (!v.python && v.reading && !Array.isArray(reading.walls))
  throw Error('判读记录缺少 walls，请补全墙线。无法看图时可用 --python 检测');
if (reading.size && JSON.stringify(reading.size) !== JSON.stringify(info.size))
  throw Error('判读尺寸与转正后图片不一致');
let review = mkdtempSync(join(dirname(dest), '.plan-'));
const save = (name, obj) => writeFileSync(join(review, name + '.json'), JSON.stringify(obj, null, 2));
try {
  const picture = v.python ? 'upright.png' : 'input.' + info.extension;
  let raw = { size: info.size, walls: [] };
  if (v.python) {
    raw = JSON.parse(
      execFileSync(
        process.env.SCENE3D_PLAN_PYTHON || 'python',
        [
          '-I',
          join(scripts, 'lib/floorplan-image.py'),
          image,
          join(review, picture),
          ...(mpp ? [String(mpp)] : []),
        ],
        { encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024 },
      ),
    );
  } else writeFileSync(join(review, picture), bytes);
  if (v.python || v.study) save('detected', { ...raw, sha256 });
  const widths = reading.walls
    ?.map((w) => w.width)
    .filter((n) => Number.isFinite(n) && n > 0)
    .sort((a, b) => a - b);
  const typical = widths?.[Math.floor(widths.length / 2)];
  const estimate = typical ? 0.16 / typical : 12 / Math.max(...raw.size);
  const evidence = {
    version: 1,
    sha256,
    orientation: 'exif-upright',
    crop: [0, 0, ...raw.size],
    confidence: mpp ? 'provided' : 'estimate',
    size: raw.size,
    mpp: mpp || raw.mpp || estimate,
    scaleSource: mpp ? 'calibrated' : 'estimated',
    levelHeight: reading.levelHeight ?? 2.8,
    walls: reading.walls ?? raw.walls,
    objects: reading.objects ?? [],
    names: reading.names ?? [],
    method: v.python ? 'python' : 'reading',
    reason: reading.reason ?? (v.python ? '深色墙带与断口候选' : '仅读取图片信息'),
  };
  save('evidence', evidence);
  if (v.study) {
    mkdirSync(dest);
    renameSync(review, join(dest, 'review'));
    console.log(dest);
    process.exit(0);
  }
  if (!evidence.walls.length) throw Error('未检测到可靠墙线，保留诊断，请提供更清晰的图纸或 DXF');
  {
    const { candidate, rooms, trace, transform, warnings, segments } = resolveFloorplan(evidence);
    if (solidMass(candidate.elements.filter((e) => e.kind === 'wall')).length)
      throw Error('存在连续实心墙区，请检查图元');
    const clashes = doorClearance(candidate.elements, { trace });
    const assumptions = [
      mpp ? '平面已标定，层高与开口高度为估算。' : '展示比例为估算，不能用于测量。',
      '门窗、开向与房间边界请对照原图复核。',
      ...warnings,
    ];
    if (v.python) assumptions.push('自动检测草案，房名、家具、墙线及门窗开向未经多模态核对。');
    if (clashes.length) assumptions.push('检测到 ' + clashes.length + ' 处门扇影响范围需复核。');
    const proof = {
      trace,
      assumptions,
      quality: { status: 'needs-confirmation', levels: [{ id: 'L1', clashes }] },
    };
    transform.inverse = 'pixel = [X,Z] / mpp + origin';
    save('candidate', candidate);
    save('rooms', { rooms, transform });
    save('trace', proof);
    const {
      size: [w, h],
    } = evidence;
    const overlay = segments
      .map(({ a, b, openings = [] }) => {
        const dx = b[0] - a[0],
          dy = b[1] - a[1],
          len = Math.hypot(dx, dy);
        const line = (from, to, color) =>
          '<line x1="' +
          (a[0] + (dx * from) / len) +
          '" y1="' +
          (a[1] + (dy * from) / len) +
          '" x2="' +
          (a[0] + (dx * to) / len) +
          '" y2="' +
          (a[1] + (dy * to) / len) +
          '" stroke="' +
          color +
          '"/>';
        return (
          line(0, len, '#159678') +
          openings.map((o) => line(o.from, o.to, o.kind === 'door' ? '#ff7434' : '#499aff')).join('')
        );
      })
      .join('');
    writeFileSync(
      join(review, 'overlay.html'),
      '<meta charset="utf-8"><style>body{margin:0}svg{width:100%;height:100vh}</style><svg viewBox="0 0 ' +
        w +
        ' ' +
        h +
        '" stroke-width="4"><image href="' +
        picture +
        '" style="image-orientation:from-image" width="' +
        w +
        '" height="' +
        h +
        '"/>' +
        overlay +
        '</svg>',
    );
    // Legacy --theme both selects the day preset with runtime switching.
    const theme = v.theme === 'dark' ? 'dark' : 'light';
    const run = (script, ...args) =>
      execFileSync(process.execPath, [join(scripts, script + '.mjs'), ...args], {
        stdio: 'inherit',
        windowsHide: true,
      });
    const name = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(basename(dest)) ? basename(dest) : 'floorplan';
    run(
      'init',
      dest,
      '--project-dir',
      '--name',
      name,
      '--profile',
      'empty',
      '--assets',
      'referenced',
      '--with-components',
      '--deps',
      'external',
      '--defer-build',
    );
    const source = join(dest, 'source');
    renameSync(review, join(source, 'review'));
    review = join(source, 'review');
    run('enable-architecture', source, join(review, 'candidate.json'), theme);
    prepareDraft(source, candidate, theme, proof);
    const index = join(source, 'index.html');
    const note = (v.python ? '自动检测草案' : '户型草案') + (mpp ? ' · 标高估算' : ' · 比例与标高估算');
    writeFileSync(
      index,
      readFileSync(index, 'utf8').replace(
        '展示草案 · 非实测标高',
        note + ' · 空格切换日夜 · T 俯视 · D 开关门',
      ),
    );
    const guide = join(source, 'docs/INTEGRATION_GUIDE.md');
    writeFileSync(
      guide,
      readFileSync(guide, 'utf8') +
        '\n\n## 户型工程\n\n打开上一级 index.3d.html。空格切换日夜，T 切换俯视，D 开关门。source/review 保存原图、判读与估算依据，仅供本地复核，无需随预览分发。运行时无需 Python。\n',
    );
    writeFileSync(
      join(dest, 'THIRD-PARTY-NOTICES.txt'),
      readFileSync(join(scripts, '../vendor/cad-frontend-notices.txt')),
    );
    run('build-offline', source, '--current-components');
  }
} catch (error) {
  console.error('判读与诊断位于 ' + review);
  throw error;
}
