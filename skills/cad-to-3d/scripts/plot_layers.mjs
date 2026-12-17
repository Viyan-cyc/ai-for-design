// plot_layers.mjs — render one PNG/SVG per layer from a CAD-extracted JSON.
// Outputs SVG (no native deps). Each layer gets its own SVG + a combined overview.
//
// Usage: node scripts/plot_layers.mjs debug/cad_1F.json debug/layers_1F.svg

import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
if (args.length < 2) {
  console.error('Usage: node plot_layers.mjs debug/cad_<F>.json debug/layers_<F>.svg');
  process.exit(1);
}
const cad = JSON.parse(fs.readFileSync(args[0], 'utf-8'));
const outPrefix = args[1].replace(/\.svg$/i, '');

// compute bounds
let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
for (const d of Object.values(cad.layers || {})) {
  for (const s of (d.s || [])) {
    for (const v of [[s[0], s[1]], [s[2], s[3]]]) {
      if (v[0] < minX) minX = v[0]; if (v[0] > maxX) maxX = v[0];
      if (v[1] < minZ) minZ = v[1]; if (v[1] > maxZ) maxZ = v[1];
    }
  }
}
if (!isFinite(minX)) { minX = 0; maxX = 10; minZ = 0; maxZ = 10; }
const W = 1200, H = 800;
const pad = 40;
const sx = (W - 2 * pad) / (maxX - minX || 1);
const sz = (H - 2 * pad) / (maxZ - minZ || 1);
const s = Math.min(sx, sz);
const ox = pad - minX * s;
const oz = pad - minZ * s;

function segToSvg(s, color = '#333', sw = 0.5) {
  return `<line x1="${(s[0]*s+ox).toFixed(1)}" y1="${(s[1]*s+oz).toFixed(1)}" x2="${(s[2]*s+ox).toFixed(1)}" y2="${(s[3]*s+oz).toFixed(1)}" stroke="${color}" stroke-width="${sw}"/>`;
}

const colors = ['#e41a1c','#377eb8','#4daf4a','#984ea3','#ff7f00','#a65628','#f781bf','#999','#1b9e77','#d95f02'];

// one SVG per layer
for (const [name, d] of Object.entries(cad.layers || {})) {
  const segs = d.s || [];
  if (segs.length === 0) continue;
  const safe = name.replace(/[^a-zA-Z0-9_@]/g, '_');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="background:#fff">
  <text x="${pad}" y="20" font-size="14" font-family="monospace">Layer: ${name} (${segs.length} segs)</text>
  ${segs.map(s => segToSvg(s, '#333', 0.5)).join('\n  ')}
</svg>`;
  fs.writeFileSync(`${outPrefix}_${safe}.svg`, svg);
}

// combined overview: each layer a different color
const layerNames = Object.keys(cad.layers || {}).filter(n => (cad.layers[n].s||[]).length > 0);
const legend = layerNames.map((n, i) =>
  `<rect x="${pad}" y="${pad + i * 16}" width="10" height="10" fill="${colors[i % colors.length]}"/><text x="${pad + 14}" y="${pad + i * 16 + 9}" font-size="10" font-family="monospace">${n}</text>`).join('\n  ');

const allSegs = layerNames.map((n, i) =>
  (cad.layers[n].s || []).map(s => segToSvg(s, colors[i % colors.length], 0.4)).join('\n  ')).join('\n  ');

// arcs
const arcSvg = (cad.arcs || []).map(a => {
  const cx = a.c[0]*s+ox, cy = a.c[1]*s+oz, r = a.r*s;
  return `<circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="${r.toFixed(1)}" fill="none" stroke="#00f" stroke-width="0.5"/>`;
}).join('\n  ');

const overview = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="background:#fff">
  <text x="${pad}" y="20" font-size="14" font-family="monospace">Overview: ${layerNames.length} layers, ${cad.digest?.n || '?'} segs</text>
  ${allSegs}
  ${arcSvg}
  ${legend}
</svg>`;
fs.writeFileSync(`${outPrefix}_overview.svg`, overview);
console.log(`wrote ${outPrefix}_overview.svg + ${layerNames.length} per-layer SVGs`);
