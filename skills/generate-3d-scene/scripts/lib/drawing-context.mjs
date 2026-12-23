import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {ensureCadPython} from './cad-python.mjs';

export function drawingContext(file,report,rows){
 const handles=new Set(rows.flatMap(r=>[...r.instances,r.handle]));
 if(handles.size>120000)throw Error('图元索引过大');
 const script=fileURLToPath(new URL('./cad-context.py',import.meta.url));
 const result=JSON.parse(execFileSync(ensureCadPython().executable,['-I',script,resolve(file),report.inputSha256],{
  input:JSON.stringify([...handles]),encoding:'utf8',timeout:60000,maxBuffer:16*1024*1024,windowsHide:true
 }));
 return rows.map(r=>{
  const path=[...r.instances,r.handle].map(h=>result[h]).filter(Boolean);
  const blocks=path.map(o=>o.block).filter(Boolean),pen=path.map(o=>o.pen).filter(Boolean).at(-1);
  return {...r,...(blocks.length?{blocks}:{}),...(pen?{pen}:{})};
 });
}
