// validate.mjs — building.json self-consistency gate (schema + geometry sanity).
// Usage: node scripts/validate.mjs data/building.json [--schema schema/building.schema.json]
// Exit 1 on any error. Does NOT check against CAD (that's cad_check.mjs).

import fs from 'fs';

const args = process.argv.slice(2);
if (args.length < 1) {
  console.error('Usage: node validate.mjs data/building.json');
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(args[0], 'utf-8'));
let errors = 0, warns = 0;
const E = (m) => { console.error(`  [E] ${m}`); errors++; };
const W = (m) => { console.warn(`  [W] ${m}`); warns++; };

console.log(`validate: ${args[0]}`);

// ---- meta ----
if (!data.meta) E('missing meta');
else {
  if (!['flat', 'duplex', 'villa'].includes(data.meta.typology)) E(`invalid typology: ${data.meta.typology}`);
}

// ---- levels ----
if (!data.levels || Object.keys(data.levels).length === 0) E('missing levels');
else {
  for (const [k, lv] of Object.entries(data.levels)) {
    if (typeof lv.floor !== 'number') E(`levels.${k}.floor not number`);
    if (typeof lv.ceil !== 'number') E(`levels.${k}.ceil not number`);
    else if (lv.ceil <= lv.floor) E(`levels.${k}.ceil <= floor`);
  }
  // zero-seam stacking
  const keys = Object.keys(data.levels).sort();
  for (let i = 1; i < keys.length; i++) {
    const lo = data.levels[keys[i - 1]], hi = data.levels[keys[i]];
    if (lo.ceil !== hi.floor) W(`level seam: ${keys[i-1]}.ceil=${lo.ceil} !== ${keys[i]}.floor=${hi.floor}`);
  }
}

// ---- floors ----
if (!data.floors || Object.keys(data.floors).length === 0) E('missing floors');
else {
  for (const [f, F] of Object.entries(data.floors)) {
    if (!Array.isArray(F.walls)) E(`floors.${f}: walls not array`);
    else {
      F.walls.forEach((w, i) => {
        if (!Array.isArray(w.path) || w.path.length < 2) E(`floors.${f}.walls[${i}]: path < 2 pts`);
        if (typeof w.width !== 'number' || w.width <= 0) E(`floors.${f}.walls[${i}]: bad width ${w.width}`);
        if (typeof w.height !== 'number' || w.height <= 0) E(`floors.${f}.walls[${i}]: bad height ${w.height}`);
        // hole validation
        if (w.hole) for (let hi = 0; hi < w.hole.length; hi++) {
          const h = w.hole[hi];
          if (!Number.isInteger(h.segment) || h.segment < 0 || h.segment >= w.path.length - (w.close ? 0 : 1))
            E(`floors.${f}.walls[${i}].hole[${hi}]: bad segment ${h.segment}`);
          if (!Array.isArray(h.path) || h.path.length < 3) E(`floors.${f}.walls[${i}].hole[${hi}]: path < 3 pts`);
        }
        // path point format
        for (let pi = 0; pi < (w.path||[]).length; pi++) {
          const p = w.path[pi];
          if (!Array.isArray(p) || p.length !== 3) E(`floors.${f}.walls[${i}].path[${pi}]: not [x,y,z]`);
        }
      });
    }
    // villa site checks
    if (data.meta?.typology === 'villa' && !F.site && !data.site) {
      W(`villa ${f}: no site data (boundary/trees) — verify this is intended`);
    }
  }
}

// ---- typology gate ----
if (data.meta?.typology === 'flat') {
  for (const [f, F] of Object.entries(data.floors||{})) {
    if (data.site?.trees?.length || data.site?.boundary) {
      E(`flat typology ${f}: villa-only site elements present`);
    }
  }
}

console.log(`\n${errors} errors, ${warns} warnings`);
process.exit(errors ? 1 : 0);
