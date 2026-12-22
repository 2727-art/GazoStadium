// Node 22.15+ and LLVM-MinGW. No native module or compiler in the browser.
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, unlinkSync, rmdirSync, existsSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

const cc=process.argv[2]||process.env.CXX||'clang++';
const dir=fileURLToPath(new URL('../shallows/ember-detail/',import.meta.url));
const file=fileURLToPath(new URL('./embers.cpp',import.meta.url));
const maps=[['charcoal',768],['convection',512]];
const count=maps.reduce((n,[,s])=>n+3*s*s,0);
const run=(bin,args)=>execFileSync(bin,args,{windowsHide:true,maxBuffer:count+65536});
const word=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b};
function chunk(id,...data){
  const body=Buffer.concat([Buffer.from(id),...data]);
  return Buffer.concat([word(body.length-4),body,word(crc32(body))]);
}
// RGB data, no colour conversion. Sub filtering preserves the smooth fields.
function png(data,n){
  const w=3*n,raw=Buffer.alloc(n*(w+1));
  for(let y=0;y<n;y++){
    const i=y*(w+1);
    raw[i]=1;
    for(let x=0;x<w;x++)raw[i+x+1]=data[w*y+x]-(x<3?0:data[w*y+x-3]);
  }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),
    chunk('IHDR',word(n),word(n),Buffer.from([8,2,0,0,0])),
    chunk('IDAT',deflateSync(raw,{level:9})),chunk('IEND')]);
}
console.log(run(cc,['--version']).toString());
const tmp=mkdtempSync(join(tmpdir(),'lake-embers-')),bin=join(tmp,'embers.exe');
try {
  run(cc,['-std=c++17','-O3','-Wall','-Wextra','-Werror','-ffp-contract=off','-static',file,'-o',bin]);
  const raw=run(bin,[]);
  if(raw.length!==count)throw Error('Unexpected texture dimensions');
  mkdirSync(dir,{recursive:true});
  let offset=0;
  for(const [name,s] of maps){
    const image=png(raw.subarray(offset,offset+=s*s*3),s);
    writeFileSync(join(dir,name+'.png'),image);
    console.log(name,s,image.length,'bytes');
  }
}finally{
  if(existsSync(bin))unlinkSync(bin);
  rmdirSync(tmp);
}
