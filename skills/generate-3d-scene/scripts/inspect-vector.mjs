import { parseArgs } from 'node:util';
import { existsSync, mkdirSync, copyFileSync, mkdtempSync, readFileSync, writeFileSync, rmSync, statSync } from 'node:fs';
import { extname, join, resolve, dirname, isAbsolute } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureCadPython } from './lib/cad-python.mjs';
import { rejectLinkedPath } from './lib/plain-path.mjs';
import { digest } from './lib/cad-package.mjs';
const scripts=dirname(fileURLToPath(import.meta.url));
function run(exe,args,allowed=[0]){
  const r=spawnSync(exe,args,{windowsHide:true,timeout:120000,encoding:'utf8',maxBuffer:2**20});
  if(!allowed.includes(r.status))throw Error(r.error?.message||r.stderr||r.stdout||'转换失败');
  return r;
}
try{
  const {positionals,values:v}=parseArgs({allowPositionals:true,options:Object.fromEntries(['page','scale','crop','out','wheel','oda','mpp','wall-layer'].map(k=>[k,{type:'string'}]))});
  if(positionals.length!==1||!v.out)throw Error('需要一个输入文件和 --out 新目录');
  const input=resolve(positionals[0]),out=resolve(v.out),kind=extname(input).toLowerCase();
  rejectLinkedPath(out);
  if(existsSync(out)||!statSync(input).isFile()||statSync(input).size>32*1024*1024)throw Error('目标已存在或源文件无效、超过 32 MiB');
  if(v['wall-layer']&&(kind!=='.pdf'||!/^PDF_[WG][0-9]+$/.test(v['wall-layer'])))throw Error('PDF 需指定线宽层 PDF_W数字 或可选内容层 PDF_G数字');
  if(v.mpp&&!['.png','.jpg','.jpeg'].includes(kind))throw Error('mpp 仅适用于图像');
  const dest=join(out,'vectors.dxf');
  if(['.png','.jpg','.jpeg'].includes(kind)){
    if(!v.mpp||v.page||v.crop||v.oda||v.scale||v.wheel)throw Error('图像需要 --mpp 每像素米数');
    const data=JSON.parse(run('python',['-I',join(scripts,'lib/raster.py'),input,v.mpp]).stdout);
    mkdirSync(out);
    const source=join(out,'source.json');
    writeFileSync(source,JSON.stringify({...data,mpp:Number(v.mpp),inputSha256:digest(readFileSync(input)),status:'needs-confirmation'}));
    run(ensureCadPython().executable,['-I','-c',`import json,sys,ezdxf
d=ezdxf.new("R2018",units=6)
for a,b in json.load(open(sys.argv[1]))["lines"]:
 d.modelspace().add_line(a,b,dxfattribs={"layer":"A-WALL"})
d.saveas(sys.argv[2])`,source,dest]);
    writeFileSync(source,JSON.stringify({...JSON.parse(readFileSync(source,'utf8')),outputSha256:digest(readFileSync(dest))}));
  }else if(kind==='.pdf'){
    const wheel=v.wheel||join(process.env.LOCALAPPDATA||tmpdir(),'EpCoder','3d-scene-env','cad','pdf','pypdf-6.10.0-py3-none-any.whl');
    if(!v.page||!v.scale||!existsSync(wheel)||v.oda)throw Error('需 --page 页码 --scale 比例分母 --wheel pypdf-6.10.0-py3-none-any.whl');
    const crop=v.crop?.split(',')||[];
    if(crop.length&&(crop.length!==4||crop.some(x=>!Number.isFinite(Number(x)))))throw Error('裁剪框需要四个数值');
    const py=ensureCadPython({ mode: 'prepare' }).executable;
    run(py,['-I',join(scripts,'lib/pdf_vectors.py'),input,'--page',v.page,'--scale',v.scale,'--wheel',resolve(wheel),'--out',out,...(v['wall-layer']?['--wall-layer',v['wall-layer']]:[]),...(crop.length?['--crop',...crop]:[])],[2]);
  }else if(kind==='.dwg'){
    if(!v.oda||!isAbsolute(v.oda)||!existsSync(v.oda)||extname(v.oda).toLowerCase()!=='.exe')throw Error('DWG 需显式提供本机已获授权的 --oda 完整路径');
    if(v.page||v.scale||v.crop||v.wheel)throw Error('DWG 不接受 PDF 参数');
    if(!/^AC10[0-9]{2}/.test(readFileSync(input).subarray(0,6).toString('ascii')))throw Error('DWG 文件头不匹配');
    const stage=mkdtempSync(join(tmpdir(),'cad-oda-'));
    try{
      const src=join(stage,'source'),target=join(stage,'output');
      mkdirSync(src);mkdirSync(target);
      const isolated=join(src,'drawing.dwg');
      copyFileSync(input,isolated);
      const inputSha256=digest(readFileSync(isolated));
      run(v.oda,[src,target,'ACAD2018','DXF','0','1','*.dwg']);
      const converted=join(target,'drawing.dxf');
      if(!statSync(converted).isFile()||statSync(converted).size>32*1024*1024)throw Error('未得到可审阅 DXF');
      mkdirSync(out);
      copyFileSync(converted,dest);
      writeFileSync(join(out,'source.json'),JSON.stringify({inputSha256,outputSha256:digest(readFileSync(dest)),converterSha256:digest(readFileSync(v.oda)),status:'needs-confirmation'},null,2));
    }finally{rmSync(stage,{recursive:true,force:true})}
  }else throw Error('仅支持 PNG / JPEG / PDF / DWG 预处理');
  const result=run(process.execPath,[join(scripts,'import-dxf.mjs'),dest,'--out',join(out,'inspection'),'--inspect'],[0,2]);
  console.log(result.stdout);
  console.log('需复核比例、转换遗漏与图层。来源见',join(out,'source.json'));
  process.exitCode=2;
}catch(e){console.error(e.message);process.exitCode=4}
