import { commitInjection, plannedFile, readPlan } from './lib/template-injection.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enableSceneComponents } from './lib/scene-component-deps.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';
import { resolveWorkspace } from './lib/workspace.mjs';

const target = process.argv[2];
if (!target) throw new Error('用法: node scripts/enable-components.mjs <交付目录或工作区>');

const workspace = resolveWorkspace(target);
const skillRoot = fileURLToPath(new URL('../', import.meta.url));
const bundle = JSON.parse(readFileSync(join(skillRoot, 'vendor/components-sync.json'), 'utf8'));
const packagePath = join(workspace, 'package.json');
rejectLinkedPath(packagePath);
rejectLinkedPath(join(workspace, 'package-lock.json'));
const edits = readPlan(workspace, ['package.json'], 'components');
const pkg = JSON.parse(edits[0].contents);
enableSceneComponents(workspace, join(skillRoot, bundle.package.path), pkg, (path, contents) =>
  edits.push(plannedFile(path, null, contents)),
);
edits[0].contents = JSON.stringify(pkg, null, 2) + '\n';
commitInjection(edits.reverse());
console.log('COMPONENTS_ENABLED: ' + workspace);
