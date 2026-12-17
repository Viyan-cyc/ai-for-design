// plot_overlay.mjs — ASCII overlay: original ink (`.`) vs reconstructed wall bands (#) and openings (o).
// Usage: node cad/plot_overlay.mjs [cols]
import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const arg = (name, def) => { const i = process.argv.indexOf(name); return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def; };
// cols: first positional arg that's a number, or default 120
const colsArg = process.argv.find((a, i) => i >= 2 && !a.startsWith('--') && /^\d+$/.test(a));
const cols = Number(colsArg || 120);
const ALL_FILE = path.resolve(ROOT, arg('--all', 'debug/cad_1F_all.json'));
const OUT_FILE = path.resolve(ROOT, arg('--out', 'data/building.json'));
const all = JSON.parse(fs.readFileSync(ALL_FILE, 'utf8'));
const b = JSON.parse(fs.readFileSync(OUT_FILE, 'utf8'));
const floor = b.floors[Object.keys(b.floors)[0]];
// ink: take the first layer (extract.py names it '0@ACI256', build_walls re-exports as '0')
const firstLayer = Object.keys(all.layers)[0];
const ink = all.layers[firstLayer].s;

let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
const stretch = (x, z) => {
  minX = Math.min(minX, x); maxX = Math.max(maxX, x);
  minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
};
for (const s of ink) { stretch(s[0], s[1]); stretch(s[2], s[3]); }
for (const w of floor.walls) for (const p of w.path) stretch(p[0], p[2]);
const spanX = maxX - minX, spanZ = maxZ - minZ;
const rows = Math.round((spanZ / spanX) * cols * 0.47);
const grid = Array.from({ length: rows }, () => new Array(cols).fill(' '));
const cx = (x) => (x - minX) / spanX * (cols - 1);
const cz = (z) => (z - minZ) / spanZ * (rows - 1);
const put = (x, z, ch) => {
  const c = Math.round(cx(x)), r = Math.round(cz(z));
  if (c >= 0 && c < cols && r >= 0 && r < rows) grid[r][c] = ch;
};
// ink first
for (const s of ink) {
  const n = Math.max(2, Math.ceil(Math.hypot(s[2] - s[0], s[3] - s[1]) / (spanX / cols) * 1.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    put(s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t, '.');
  }
}
// walls on top
for (const w of floor.walls) {
  const a = w.path[0], c = w.path[1];
  const n = Math.max(2, Math.ceil(Math.hypot(c[0] - a[0], c[2] - a[2]) / (spanX / cols) * 1.2));
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    put(a[0] + (c[0] - a[0]) * t, a[2] + (c[2] - a[2]) * t, '#');
  }
}
for (const d of floor.doors || []) put((d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2, 'D');
for (const wd of floor.windows || []) put((wd.a[0] + wd.b[0]) / 2, (wd.a[1] + wd.b[1]) / 2, 'W');
for (const r of floor.rooms || []) {
  const name = (r.name || '').slice(0, 6);
  const c = Math.round(cx(r.center[0])) - Math.floor(name.length / 2);
  const rr = Math.round(cz(r.center[1]));
  for (let i = 0; i < name.length; i++) {
    const cc = c + i;
    if (cc >= 0 && cc < cols && rr >= 0 && rr < rows) grid[rr][cc] = name[i];
  }
}
let ruler = '        ';
for (let c = 0; c < cols; c += 10) ruler += String(Math.round(minX + (c / (cols - 1)) * spanX)).padEnd(10);
console.log(`overlay: cols=${cols} spanX=${spanX.toFixed(2)} spanZ=${spanZ.toFixed(2)}  (#=wall  o=ink  D=door  W=window)`);
console.log(ruler);
for (let r = 0; r < rows; r++) console.log(String(Math.round(minZ + (r / (rows - 1)) * spanZ)).padStart(7) + ' ' + grid[r].join(''));
