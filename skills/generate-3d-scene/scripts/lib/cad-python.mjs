import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const platform = process.platform + '-' + process.arch;
const mac = process.platform === 'darwin';
// pip compares PIP_CONFIG_FILE literally with Python's os.devnull.
const pipConfigFile = process.platform === 'win32' ? 'nul' : '/dev/null';
const defaultLock = fileURLToPath(new URL(
  mac ? './' + platform + '-cp312.txt' : '../../vendor/cad/win32-x64-cp312.txt', import.meta.url,
));
const venvPython = (root) => mac ? join(root, 'bin', 'python') : join(root, 'Scripts', 'python.exe');
const hash = (s) => createHash('sha256').update(s).digest('hex');
function fail(code, message) {
  throw Object.assign(new Error(code + ' · ' + message), { code });
}
function run(exe, args, timeout = 30000) {
  return spawnSync(exe, args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout,
    maxBuffer: 1024 * 1024,
    env: { ...process.env, PIP_CONFIG_FILE: pipConfigFile, PYTHONUTF8: '1', PIP_DISABLE_PIP_VERSION_CHECK: '1' },
  });
}
const probe =
  'import sys,struct,json,platform,venv,ensurepip; print(json.dumps([sys.executable,sys.version.split()[0],sys.implementation.name,struct.calcsize("P"),platform.machine()]))';
function detect(path) {
  if (path && !isAbsolute(path)) fail('PYTHON_PATH', '请指定 Python 可执行文件的绝对路径');
  const candidates = path ? [[path]] : mac ? [['python3.12'], ['python3'], ['python']] : [['py', '-3.12'], ['python'], ['python3.12'], ['python3']];
  let found = false;
  for (const [cmd, ...flags] of candidates) {
    const result = run(cmd, [...flags, '-I', '-c', probe], 5000);
    if (result.status !== 0) continue;
    found = true;
    let info;
    try {
      info = JSON.parse(result.stdout);
    } catch {
      continue;
    }
    if (mac && info[4] !== (process.arch === 'arm64' ? 'arm64' : 'x86_64')) continue;
    if (info[1].startsWith('3.12.') && info[2] === 'cpython' && info[3] === 8) return info;
  }
  fail(
    found ? 'PYTHON_VERSION' : 'PYTHON_MISSING',
    'DXF 需要匹配的 CPython 3.12。请连接内网后运行 --prepare，或设置 SCENE3D_CAD_PYTHON。',
  );
}
// A single writer publishes current.json atomically. Waiters never remove its lock.
export function acquireCadGuard(guard, get, waitMs) {
  const deadline = performance.now() + waitMs;
  const signal = new Int32Array(new SharedArrayBuffer(4));
  for (;;) {
    try {
      mkdirSync(guard);
      return null;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    const remaining = deadline - performance.now();
    if (remaining <= 0) {
      const ready = get();
      if (ready) return ready;
      fail('CAD_BUSY', '等待环境准备超时，请确认任务状态 ' + guard);
    }
    Atomics.wait(signal, 0, 0, Math.min(250, remaining));
    if (!existsSync(guard)) {
      const ready = get();
      if (ready) return ready;
    }
  }
}
function resolvePython({ config, envRoot, pythonPath, prepare, waitMs }) {
  if (pythonPath) return detect(pythonPath);
  const entry = config.platforms[platform];
  const dir = resolve(envRoot, 'cad', 'runtime', platform, entry.sha256);
  const pointer = join(dir, 'current.json');
  function inspect(root) {
    const info = detect(join(root, entry.executable));
    if (info[1] !== config.version) fail('CAD_RUNTIME_VERSION', '运行时版本不匹配');
    return info;
  }
  function get() {
    try {
      const { id } = JSON.parse(readFileSync(pointer, 'utf8'));
      if (/^[0-9a-f]{8}$/.test(id)) return inspect(join(dir, id));
    } catch {
      // Publish repairs with a new ID so existing venvs retain their interpreter.
    }
  }
  const existing = get();
  if (existing) return existing;
  try {
    return detect();
  } catch (e) {
    if (!prepare || !['PYTHON_MISSING', 'PYTHON_VERSION'].includes(e.code)) throw e;
  }
  mkdirSync(dir, { recursive: true });
  const guard = join(dir, 'preparing');
  const published = acquireCadGuard(guard, get, waitMs);
  if (published) return published;
  const id = randomUUID().slice(0, 8);
  const root = join(dir, id);
  let created = false;
  try {
    const ready = get();
    if (ready) return ready;
    const archive = join(guard, 'runtime.tar.gz');
    const url = new URL(entry.file, config.mirror).href;
    const downloader = fileURLToPath(new URL('./cad-runtime-download.mjs', import.meta.url));
    const download = run(process.execPath, [downloader, url, String(entry.size), entry.sha256, archive], 160000);
    if (download.status !== 0)
      fail('CAD_RUNTIME_DOWNLOAD', '请检查内网运行时镜像 ' + url + ' ' +
        String(download.stderr || download.error || download.status).slice(-240));
    mkdirSync(root);
    created = true;
    const tar = mac ? '/usr/bin/tar' : join(process.env.SystemRoot, 'System32', 'tar.exe');
    const extracted = run(tar, ['-xzf', archive, '-C', root, '--strip-components', String(entry.stripComponents)], 120000);
    if (extracted.status !== 0)
      fail('CAD_RUNTIME_EXTRACT', String(extracted.stderr || extracted.error || extracted.status).slice(-240));
    const info = inspect(root);
    const next = join(guard, 'next.json');
    writeFileSync(next, JSON.stringify({ id }));
    renameSync(next, pointer);
    return info;
  } catch (error) {
    if (created) rmSync(root, { recursive: true, force: true });
    throw error;
  } finally {
    rmSync(guard, { recursive: true, force: true });
  }
}

export function ensureCadPython({
  waitMs = 120000,
  mode = 'check',
  pythonPath = process.env.SCENE3D_CAD_PYTHON,
  envRoot = process.env.SCENE3D_ENV_DIR ||
    join(mac ? join(homedir(), 'Library', 'Caches') : process.env.LOCALAPPDATA || process.cwd(), 'EpCoder', '3d-scene-env'),
  wheelhouse = process.env.SCENE3D_CAD_WHEELHOUSE,
  offline = process.env.SCENE3D_CAD_OFFLINE === '1',
  lockFile = defaultLock,
} = {}) {
  if (!['win32-x64', 'darwin-arm64', 'darwin-x64'].includes(platform))
    fail('CAD_PLATFORM', '当前 DXF 环境锁支持 Windows x64、macOS arm64 和 x64');
  if (!['check', 'prepare'].includes(mode)) fail('CAD_MODE', '需要 check 或 prepare');
  if (!Number.isFinite(waitMs) || waitMs < 0) fail('CAD_TIMEOUT', '等待时间无效');
  const config = JSON.parse(readFileSync(new URL('../../references/python-runtime.json', import.meta.url), 'utf8'));
  const [base, version] = resolvePython({
    config, envRoot, pythonPath, prepare: mode === 'prepare' && !offline, waitMs,
  });
  if (!existsSync(lockFile)) fail('CAD_LOCK', '缺少 CAD 依赖锁，请重新同步转换工具');
  const lock = readFileSync(lockFile, 'utf8'),
    lockSha256 = hash(lock);
  const specs = lock
    .trim()
    .split(/\r?\n/)
    .map((row) => {
      const m = /^([\w.-]+)==([\w.]+) --hash=sha256:[a-f0-9]{64}$/.exec(row);
      if (!m) fail('CAD_LOCK', '锁格式错误');
      return m.slice(1);
    });
  if (!specs.some(([n, v]) => n === 'ezdxf' && v === '1.4.5')) fail('CAD_LOCK', 'ezdxf 版本不匹配');
  const dir = resolve(envRoot, 'cad', 'python', platform, hash(base + version + lockSha256).slice(0, 20));
  const current = join(dir, 'current.json');
  const check =
    'import ezdxf,importlib.metadata as md,sys,json; assert all(md.version(k)==v for k,v in json.loads(sys.argv[1])); assert ezdxf.new().modelspace() is not None';
  const valid = (exe) => existsSync(exe) && run(exe, ['-I', '-c', check, JSON.stringify(specs)]).status === 0;
  const get = () => {
    try {
      const meta = JSON.parse(readFileSync(current, 'utf8'));
      if (meta.lockSha256 !== lockSha256 || meta.base !== base || meta.version !== version) return;
      const id = meta.id;
      if (!/^[a-f0-9-]{8}$/.test(id)) return;
      const executable = venvPython(join(dir, id));
      if (valid(executable)) return { executable, version, lockSha256, reused: true };
    } catch {
      /* absent or invalid pointer */
    }
  };
  const cached = get();
  if (cached) return cached;
  if (mode === 'check') fail('CAD_ENV_MISSING', '请运行 node scripts/ensure-cad-env.mjs --prepare');
  if (offline && !wheelhouse) fail('CAD_WHEELS', '请设置 SCENE3D_CAD_WHEELHOUSE 指向离线 wheel 目录');
  if (wheelhouse && (!isAbsolute(wheelhouse) || !existsSync(wheelhouse)))
    fail('CAD_WHEELS', '离线 wheel 目录不存在或不是绝对路径');
  mkdirSync(dir, { recursive: true });
  const guard = join(dir, 'preparing');
  const published = acquireCadGuard(guard, get, waitMs);
  if (published) return published;
  let created = false;
  const id = randomUUID().slice(0, 8),
    root = join(dir, id),
    executable = venvPython(root);
  try {
    const ready = get();
    if (ready) return ready;
    mkdirSync(root);
    created = true;
    let result = run(base, ['-I', '-m', 'venv', root], 120000);
    if (result.status !== 0)
      fail(
        'CAD_VENV',
        '请检查 venv、ensurepip 与目录权限 ' +
          String(result.stderr || result.error || result.status).slice(-400),
      );
    const requirements = join(root, 'locked.txt');
    writeFileSync(requirements, lock);
    result = run(
      executable,
      [
        '-I',
        '-m',
        'pip',
        '--isolated',
        'install',
        '--only-binary=:all:',
        '--require-hashes',
        '--disable-pip-version-check',
        ...(wheelhouse
          ? ['--no-index', '--no-cache-dir', '--find-links', wheelhouse]
          : ['--index-url', config.index, '--trusted-host', new URL(config.index).hostname, '--timeout', '60']),
        '-r',
        requirements,
      ],
      240000,
    );
    if (result.status !== 0)
      fail(
        result.error?.code === 'ETIMEDOUT' ? 'CAD_TIMEOUT' : wheelhouse ? 'CAD_WHEELS' : 'CAD_INSTALL',
        '检查锁定 wheel、摘要及网络后重试。' + String(result.stderr || result.error).slice(-650),
      );
    if (run(executable, ['-I', '-m', 'pip', 'check']).status !== 0 || !valid(executable))
      fail('CAD_IMPORT', '依赖校验失败');
    const next = join(guard, 'next.json');
    writeFileSync(next, JSON.stringify({ id, base, version, lockSha256 }));
    renameSync(next, current);
    return { executable, version, lockSha256, reused: false };
  } catch (e) {
    if (created) rmSync(root, { recursive: true, force: true });
    throw e;
  } finally {
    rmSync(guard, { recursive: true, force: true });
  }
}
