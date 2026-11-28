// Build-only ZIP writer. UTF-8 names, deterministic headers, explicit input allowlist.
import fs from 'node:fs/promises';
import {deflateRawSync} from 'node:zlib';
const table=Array.from({length:256},(_,value)=>{for(let i=0;i<8;i++)value=value&1?0xedb88320^(value>>>1):value>>>1;return value>>>0;});
function crc32(bytes){let value=0xffffffff;for(const byte of bytes)value=table[(value^byte)&255]^(value>>>8);return (value^0xffffffff)>>>0;}
export async function zipAssets(files,destination){
 if(files.length>65535)throw new Error('ZIP entry budget exceeded');
 const local=[],central=[];let offset=0;
 for(const file of files){
  if(file.startsWith('/')||file.split('/').some(part=>part==='..'||!part))throw new Error('Archive path must be relative');
  const name=Buffer.from(file,'utf8'),source=await fs.readFile('dist/'+file),compressed=deflateRawSync(source),crc=crc32(source);
  if(name.length>65535||source.length>0xffffffff)throw new Error('ZIP file budget exceeded');
  const head=Buffer.alloc(30);head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);head.writeUInt16LE(0x800,6);head.writeUInt16LE(8,8);head.writeUInt16LE(33,12);head.writeUInt32LE(crc,14);head.writeUInt32LE(compressed.length,18);head.writeUInt32LE(source.length,22);head.writeUInt16LE(name.length,26);
  local.push(head,name,compressed);
  const entry=Buffer.alloc(46);entry.writeUInt32LE(0x02014b50,0);entry.writeUInt16LE(0x0314,4);entry.writeUInt16LE(20,6);entry.writeUInt16LE(0x800,8);entry.writeUInt16LE(8,10);entry.writeUInt16LE(33,14);entry.writeUInt32LE(crc,16);entry.writeUInt32LE(compressed.length,20);entry.writeUInt32LE(source.length,24);entry.writeUInt16LE(name.length,28);entry.writeUInt32LE(0o100644*65536,38);entry.writeUInt32LE(offset,42);central.push(entry,name);offset+=head.length+name.length+compressed.length;
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(files.length,8);end.writeUInt16LE(files.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 await fs.writeFile(destination,Buffer.concat([...local,directory,end]));
}
