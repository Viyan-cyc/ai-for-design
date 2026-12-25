import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveWorkspace } from './lib/workspace.mjs';
import { snapshot, plannedFile, commitInjection } from './lib/template-injection.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';

if (!process.argv[2]) throw Error('enable-wireless.mjs <project>');
const root = resolveWorkspace(process.argv[2]);
const output = join(root,'src/business/wireless-adapter.ts');
rejectLinkedPath(output);
const body = readFileSync(new URL('../extensions/wireless/adapter.ts',import.meta.url),'utf8');
const previous = snapshot(output);
if (previous && previous.toString() !== body) throw Error('已有不同的无线适配文件，保留原文件');
if (!previous) commitInjection([plannedFile(output,previous,body)]);
console.log(output);
