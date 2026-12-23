import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { initProject } from '../../skills/generate-3d-scene/scripts/init.mjs';
import { prepareProjectEnvironment } from '../../skills/generate-3d-scene/scripts/lib/project-environment.mjs';

// Resolve the same versioned compiler as a fresh architecture project.
// Never update the template lockfile or depend on a benchmark checkout.
function resolveModules() {
  if (process.env.G4_MODULES) return resolve(process.env.G4_MODULES);
  const dir = mkdtempSync(join(tmpdir(), 'architecture-deps-'));
  try {
    const source = join(dir, 'source');
    const result = initProject(source, {name:'architecture-tests', profile:'empty', withComponents:true, deps:'skip'});
    if (!result.ok) throw Error(result.errors.join('\n'));
    return prepareProjectEnvironment(source).modules;
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}

export const modules = resolveModules();
