import test from 'node:test';
import assert from 'node:assert/strict';
import {categoryName,characterLayout,defaultCharacterLayout,groupCharacterFields,propertyLabel,validateCharacterLayout} from '../src/character-layout';
import {loadNativePreferences} from '../src/native-model';
import {setLanguage} from '../src/i18n';
import {NovelRepository,type StoragePort} from '../src/repository';

test('defaults separate basic facts, kinship and affiliations with language-aware names',()=>{
 const layout=defaultCharacterLayout();assert.equal(layout.properties.find(p=>p.key==='nd-ao')?.group,'basic');assert.equal(layout.properties.find(p=>p.key==='nd-families')?.group,'relations');assert.equal(layout.properties.find(p=>p.key==='nd-units')?.group,'affiliations');
 try{setLanguage('en','en');assert.equal(categoryName(layout.groups[0]!),'Basic info');assert.equal(categoryName({...layout.groups[0]!,name:'作者設定'}),'作者設定');assert.equal(propertyLabel('nd-sex'),'Sex');}finally{setLanguage('zh-TW','zh-TW');}
 assert.equal(categoryName({id:'constructor',name:''}),'constructor');
});
test('configured ordering and labels include unknown native fields without duplicating them or mutating input',()=>{
 const layout=defaultCharacterLayout();layout.groups.reverse();layout.groups.push({id:'appearance',name:'外貌'});layout.properties.push({key:'nd-eye-color',label:'眼睛',group:'appearance'});
 layout.properties.find(p=>p.key==='nd-sex')!.group='appearance';const fields=[{key:'nd-unknown',values:['保留']},{key:'nd-sex',values:['女']},{key:'nd-eye-color',values:['灰']},{key:'nd-countries',values:['[[國家]]']}],before=JSON.stringify(fields);
 const groups=groupCharacterFields(fields,validateCharacterLayout(layout));assert.deepEqual(groups.map(g=>g.category.id),['affiliations','basic','appearance']);assert.deepEqual(groups.at(-1)!.fields.map(f=>f.label),['性別','眼睛']);assert.deepEqual(groups.find(g=>g.category.id==='basic')!.fields.map(f=>f.field.key),['nd-unknown']);assert.equal(JSON.stringify(fields),before);
});
test('invalid, unsupported or oversized configurations fall back without rewriting stored preference',()=>{
 for(const raw of [{version:2},null,{...defaultCharacterLayout(),groups:Array(13).fill({id:'basic',name:''})}]){
  const before=JSON.stringify(raw);assert.equal(characterLayout(raw).invalid,true);assert.equal(characterLayout(raw).layout.groups[0]!.id,'basic');assert.deepEqual(loadNativePreferences({characterLayout:raw}).characterLayout,raw);assert.equal(JSON.stringify(raw),before);
 }assert.equal(characterLayout(undefined).invalid,false);
});
test('definitions reject duplicate keys, missing categories, technical properties and invalid names',()=>{
 const original=defaultCharacterLayout();for(const key of ['nd-type','nd-id','nd-year','location','nd-','nd-bad key','nd-bad:yaml']){const layout=defaultCharacterLayout();layout.properties.push({key,label:'',group:'basic'});assert.throws(()=>validateCharacterLayout(layout),key);}
 const duplicate=defaultCharacterLayout();duplicate.properties.push({...duplicate.properties[0]!});assert.throws(()=>validateCharacterLayout(duplicate));
 assert.throws(()=>validateCharacterLayout({...original,groups:original.groups.filter(g=>g.id!=='basic')}));
 const missing=defaultCharacterLayout();missing.properties[0]!.group='missing';assert.throws(()=>validateCharacterLayout(missing));
 const excessive=defaultCharacterLayout();excessive.properties=Array.from({length:97},(_,i)=>({key:'nd-x'+i,label:'',group:'basic'}));assert.throws(()=>validateCharacterLayout(excessive));
 const unicode=defaultCharacterLayout();unicode.properties.push({key:'nd-專長',label:' 專長 ',group:'basic'});assert.equal(validateCharacterLayout(unicode).properties.at(-1)!.label,'專長');
});

function repository(){
 let saved:unknown={schema:1,root:'Novel',books:{kept:{custom:'author'}},native:{scope:'vault',book:'.',writing:[],sources:{},language:'en',future:{untouched:true}},futureTop:'retained'},fail=false;
 const port:StoragePort={loadData:async()=>structuredClone(saved),saveData:async next=>{if(fail)throw new Error('disk full');saved=structuredClone(next);},list:async()=>({folders:[],files:[]}),read:async()=>{throw new Error('must not read notes');},createFolder:async()=>{throw new Error('must not create');},createFile:async()=>{throw new Error('must not write notes');},exportFile:async()=>{throw new Error('must not export');}};
 return {repo:new NovelRepository(port),read:()=>saved as Record<string,unknown>,fail:(value:boolean)=>{fail=value;}};
}
test('queued layout and language patches preserve each other, unknown settings and legacy author data',async()=>{
 const f=repository(),before=structuredClone(f.read()),layout=defaultCharacterLayout();layout.groups[0]!.name='自訂基本';
 await Promise.all([f.repo.saveCharacterLayout(layout),f.repo.patchNativePreferences({language:'zh-TW'})]);const saved=f.read(),native=saved.native as Record<string,unknown>;
 assert.deepEqual(native.characterLayout,layout);assert.equal(native.language,'zh-TW');assert.deepEqual(native.future,{untouched:true});assert.deepEqual(saved.books,before.books);assert.equal(saved.futureTop,'retained');assert.deepEqual(native.sources,{});assert.equal(native.scope,'vault');
});
test('failed layout save publishes no new state, preserves draft input and can be retried',async()=>{
 const f=repository(),before=structuredClone(f.read()),input=defaultCharacterLayout(),copy=JSON.stringify(input);f.fail(true);await assert.rejects(f.repo.saveCharacterLayout(input),/disk full/);assert.deepEqual(f.read(),before);assert.equal(f.repo.data.native,undefined);assert.equal(JSON.stringify(input),copy);
 f.fail(false);await f.repo.saveCharacterLayout(input);assert.deepEqual((f.read().native as Record<string,unknown>).characterLayout,input);
});
