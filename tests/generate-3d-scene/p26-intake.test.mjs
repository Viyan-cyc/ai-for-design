import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,symlink,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inspectNative,verifyNative} from '../../skills/generate-3d-scene/scripts/lib/component-sync.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
async function fixture(t){
 const root=await mkdtemp(join(tmpdir(),'p26-intake-'));
 t.after(()=>rm(root,{recursive:true,force:true}));
 await mkdir(join(root,'docs/intake'),{recursive:true});
 const record=async owned=>writeFile(join(root,'docs/intake/test.json'),JSON.stringify({owned}));
 return {root,record};
}
test('exact bytes only; all differences diagnosed without writes',async t=>{
 const {root,record}=await fixture(t);
 const samples=[
 ['a.ts','a\r\n','a\n','eol'],['b.js','b\n','b\r\n','eol'],
 ['c.vue','\uFEFFc','c','bom'],['d.json','d','\uFEFFd','bom'],
 ['e.css','\uFEFFe\n','e\r\n','eol+bom'],['f.ts','let a','let b','unknown'],
 ['g.png','a\r\n','a\n','unknown'],['h.ts',null,'h','missing'],
 ['i.js',Buffer.from([0xff,13,10]),Buffer.from([0xff,10]),'unknown'],
 ['j.ts','a\n','a\n',null],
 ];
 await record(Object.fromEntries(samples.map(([name,,expected])=>[name,hash(expected)])));
 for(const [name,value] of samples)if(value!==null)await writeFile(join(root,name),value);
 const issues=await inspectNative(root);
 assert.deepEqual(issues.map(i=>i.reason),samples.map(s=>s[3]).filter(Boolean));
 await assert.rejects(verifyNative(root),err=>err.issues.length===issues.length);
 for(const [name,value,expected] of samples){
 if(value!==null)assert.deepEqual(await readFile(join(root,name)),Buffer.from(value));
 await writeFile(join(root,name),expected);
 }
 await verifyNative(root);
});
test('invalid ownership, path traversal and linked directories fail closed',async t=>{
 const {root,record}=await fixture(t);
 for(const invalid of [{},null,[],{'a':'not-sha'},{'../a':hash('x')},{'C:/foo':hash('x')}]){
 await record(invalid);await assert.rejects(verifyNative(root));
 }
 await symlink(join(root,'docs'),join(root,'link'),process.platform==='win32'?'junction':'dir');
 await record({'link/a.ts':hash('a')});
 await assert.rejects(verifyNative(root),/拒绝目录链接/);
});
