import test from 'node:test';
import assert from 'node:assert/strict';
import {parseNativeNote,diagnoseReferences} from '../src/native-model';
const book='Novel/Test',file=book+'/Character/Person.md';
test('custom nd properties project native values without defining a new schema or relationships',()=>{
 const fm={'nd-type':'character','nd-location':['甲城'],'nd-專長':['寫作','測繪'],'nd-trust':0.75,'nd-active':false,'unrelated':'hidden','nd-reference':'[[未建立筆記]]','nd-complex':{keep:true}};const original=JSON.stringify(fm),result=parseNativeNote(file,book,fm);assert.deepEqual(result.issues,[]);
 const fields=result.note!.customProperties!;assert.deepEqual(fields.find(p=>p.name==='專長')?.values,['寫作','測繪']);assert.deepEqual(fields.find(p=>p.name==='active')?.values,['false']);assert(!fields.some(p=>['type','location','unrelated','complex'].includes(p.name)));assert.equal(result.note!.customLimited,true);
 let calls=0;assert.deepEqual(diagnoseReferences([result.note!],()=>{calls++;return {error:'no file'};}),[]);assert.equal(calls,0);assert.equal(JSON.stringify(fm),original);
 assert(parseNativeNote(file,book,{...fm,'nd-parents':'wrong'}).issues.length);
});
test('custom property display projection is bounded and preserves oversized author metadata',()=>{
 const fm:Record<string,unknown>={'nd-type':'character'};for(let n=0;n<40;n++)fm['nd-custom-'+n]=Array(20).fill('x'.repeat(1000));const before=JSON.stringify(fm);const note=parseNativeNote(file,book,fm).note!;assert(note.customLimited);assert(note.customProperties!.length<=24);assert(note.customProperties!.every(f=>f.values.length<=16));assert(note.customProperties!.reduce((sum,f)=>sum+f.name.length+f.values.join('').length,0)<=8192);assert.equal(JSON.stringify(fm),before);
});
test('legacy nd-id is no longer required or used as identity',()=>{
 const first=parseNativeNote(file,book,{'nd-type':'character','nd-id':'same'}),second=parseNativeNote(book+'/Character/Other.md',book,{'nd-type':'character','nd-id':'same'});assert.deepEqual(first.issues,[]);assert.notEqual(first.note!.id,second.note!.id);assert.equal(first.note!.id,file);assert.deepEqual(parseNativeNote(file,book,{'nd-type':'character'}).issues,[]);
});
test('unit preview bounds explicit summary and leader values without adding graph relations',()=>{
 const path=book+'/Faction/Unit/Guard.md',leaders=[12,...Array.from({length:18},(_,i)=>'[[Character/Person '+i+']]')],fm={'nd-type':'world-setting','nd-setting-kind':'unit','nd-info':'x'.repeat(600),'nd-leaders':leaders};
 const {note,issues}=parseNativeNote(path,book,fm);assert.deepEqual(issues,[]);assert.equal(note?.unitSummary?.info.length,512);assert.deepEqual(note?.unitSummary?.leaders,leaders.slice(1,16));assert.equal(note?.unitSummary?.limited,true);assert.equal(note?.links['nd-leaders'],undefined);
 assert.equal(parseNativeNote(path,book,{...fm,'nd-setting-kind':'organization'}).note?.unitSummary,undefined);
 assert.deepEqual(parseNativeNote(path,book,{'nd-type':'world-setting','nd-setting-kind':'unit'}).note?.unitSummary,{info:'',leaders:[],limited:false});
});
