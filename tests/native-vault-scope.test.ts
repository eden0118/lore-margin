import test from 'node:test';
import assert from 'node:assert/strict';
import {inside,inSource,scopedPath,parseNativeNote,loadNativePreferences,diagnoseReferences} from '../src/native-model';
import {NativeIndex} from '../src/native-index';
import {relationRows,relationshipGraph,familyNotes} from '../src/native-relations';
test('vault root paths use ordinary relative note paths and reject traversal or external paths',()=>{
 assert(inside('Character/Person.md','.'));assert.equal(scopedPath('.','Character'),'Character');assert.equal(scopedPath('.','.'),'');assert(inSource('Character/Person.md','.','Character'));assert(inSource('Index.md','.','.'));assert(!inSource('Chapter/Note.md','.','.'));
 for(const path of ['/etc/file.md','../outside.md','Character/../outside.md','C:/file.md','https://site/file.md','./file.md'])assert(!inside(path,'.'),path);
 assert.equal(parseNativeNote('Character/Person.md','.',{'nd-type':'character'}).note?.id,'Character/Person.md');
});
test('new vault preferences are explicit and legacy preferences never silently become a merged vault',()=>{
 assert.equal(loadNativePreferences(null).scope,'vault');assert.equal(loadNativePreferences({'scope':'vault',book:'.'}).scope,'vault');assert.equal(loadNativePreferences({book:'Novel/One',sources:{}}).scope,undefined);assert.equal(loadNativePreferences({book:'Novel/One'}).book,'Novel/One');
});
test('units remain separate typed affiliations with forward and reverse membership',()=>{
 const person=parseNativeNote('Character/One.md','.',{'nd-type':'character','nd-units':['[[Faction/Unit/Guard]]']}).note!;
 const unit=parseNativeNote('Faction/Unit/Guard.md','.',{'nd-type':'world-setting','nd-setting-kind':'unit'}).note!;
 const organization=parseNativeNote('Faction/Organization/Council.md','.',{'nd-type':'world-setting','nd-setting-kind':'organization'}).note!;
 const resolve=(value:string)=>({path:value.includes('Guard')?unit.path:organization.path});const notes=[person,unit,organization];assert.deepEqual(diagnoseReferences(notes,resolve),[]);assert(relationRows(person,notes,resolve).some(row=>!row.reverse&&row.target===unit.path&&!row.error));assert(relationRows(unit,notes,resolve).some(row=>row.reverse&&row.target===person.path));assert.equal(familyNotes(notes,resolve).length,0);assert(relationshipGraph(notes,'.',unit.path,'',resolve).paths.includes(person.path));
 const invalid=parseNativeNote('Character/Bad.md','.',{'nd-type':'character','nd-units':['[[Faction/Organization/Council]]']}).note!;assert(diagnoseReferences([invalid,organization],resolve).some(issue=>issue.message.includes('unit')));
 assert(parseNativeNote('Character/Bad.md','.',{'nd-type':'character','nd-units':'Guard'}).issues.length);
});

test('single Vault initial load and changes apply the same source rules',async()=>{
 const known=['Timeline/Inside.md','Archive/Outside.md','Note.md','Character/Drawing.excalidraw.md','Character/Inside.png'];
 const index=new NativeIndex({paths:()=>known,metadata:()=>({'nd-type':'event'})});
 const stop=index.subscribe(()=>{});
 try{
  await index.select('.',{chapter:'.',character:'Character',world:'Faction',event:'Timeline'});
  const paths=()=>index.data.notes.map(n=>n.path).sort();
  assert.deepEqual(paths(),['Note.md','Timeline/Inside.md']);
  index.update('Archive/Outside.md');index.update('Character/Inside.png');
  assert.deepEqual(paths(),['Note.md','Timeline/Inside.md']);
  index.remove('Timeline/Inside.md');index.update('Archive/Moved.md');
  assert.deepEqual(paths(),['Note.md']);
  index.update('Timeline/Moved.md');
  assert.deepEqual(paths(),['Note.md','Timeline/Moved.md']);
  await index.select('Novel/Legacy');
  index.update('Novel/Legacy/Archive/Old event.md');
  assert.deepEqual(paths(),['Novel/Legacy/Archive/Old event.md']);
 }finally{stop();}
});
