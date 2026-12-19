import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_SOURCES, contextReferences, composition, diagnoseReferences, eventTime, loadNativePreferences, parseNativeNote, sourceFolder, type NativeNote} from '../src/native-model';
import {NativeIndex} from '../src/native-index';
import {loadDeskData} from '../src/model';
const book='Novel/測試';
function event(name:string,properties:Record<string,unknown>={}):NativeNote{const result=parseNativeNote(book+'/'+name+'.md',book,{'nd-type':'event','nd-id':name,...properties});assert.deepEqual(result.issues,[]);assert.ok(result.note);return result.note;}
test('new folder notes remain ordinary metadata; typed notes use file paths and require correct placement',()=>{
 const note=parseNativeNote(book+'/Character/人物.md',book,{}).note;assert.equal(note?.kind,'character');assert.equal(note?.tagged,false);assert.equal(note?.id,book+'/Character/人物.md');
 assert.match(parseNativeNote(book+'/Character/人物.md',book,{'nd-type':'chapter','nd-id':'x'}).issues.join(),/衝突/);
 assert.deepEqual(parseNativeNote(book+'/事情.md',book,{'nd-type':'event'}).issues,[]);
 assert.equal(parseNativeNote(book+'/Character/人物.md','Novel/其他',{}).note,undefined);
 assert.equal(parseNativeNote(book+'/地圖.excalidraw.md',book,{'nd-type':'event'}).note,undefined);
});
test('configured legacy source supports nested folders, headings remain links, and root only lists direct chapters',()=>{
 const sources={chapter:'.',character:'00_Setting',world:'00_Setting'};
 assert.equal(parseNativeNote(book+'/001.md',book,{},sources).note?.kind,'chapter');assert.equal(parseNativeNote(book+'/old/001.md',book,{},sources).note,undefined);
 assert.equal(parseNativeNote(book+'/00_Setting/角色.md',book,{},sources).note?.kind,'character');
 const note=event('a',{'nd-characters':['[[Novel/測試/00_Setting/角色#某人]]']});assert.equal(note.links['nd-characters']?.[0],'[[Novel/測試/00_Setting/角色#某人]]');
});
test('a portrait is optional and a malformed image does not remove the character',()=>{
 const path=book+'/Character/人物.md',props={'nd-type':'character'};
 const local=parseNativeNote(path,book,{...props,'nd-image':'[[Attachments/像.png]]'});
 assert.equal(local.note?.portrait?.link,'[[Attachments/像.png]]');assert.deepEqual(local.issues,[]);
 assert.equal(parseNativeNote(path,book,{...props,'nd-image':null}).note?.portrait,undefined);
 for(const value of ['https://example.invalid/i.png',['[[像.png]]'],'[['+'大'.repeat(513)+'.png]]']){
  const invalid=parseNativeNote(path,book,{...props,'nd-image':value});
  assert.equal(invalid.note?.kind,'character');assert.deepEqual(invalid.note?.portrait,{});assert.match(invalid.issues[0]??'',/nd-image/);
 }
});
test('sidebar placement is read only from valid per-vault preferences',()=>{
 assert.equal(loadNativePreferences({sidebarSide:'left'}).sidebarSide,'left');
 assert.equal(loadNativePreferences({sidebarSide:'right'}).sidebarSide,'right');
 assert.equal(loadNativePreferences({sidebarSide:'center'}).sidebarSide,undefined);
 assert.equal(loadNativePreferences(undefined).sidebarSide,undefined);
});
test('YAML contract rejects nested objects scalar lists invalid fields and incomplete dates',()=>{
 for(const properties of [{'nd-characters':'[[人]]'},{'nd-year':'未知'},{'nd-year':1.2},{'nd-day':2},{'nd-month':2},{'nd-color':'red'},{'nd-composition-order':-1},{'nd-map-links':[{path:'map'}]},{'nd-chapter':['[[章]]']},{'nd-archived':'false'},{'nd-time-kind':'unknown'},{'nd-type':['event']},{'nd-time-kind':['point']},{'nd-end-year':2}])assert(parseNativeNote(book+'/a.md',book,{'nd-type':'event','nd-id':'a',...properties}).issues.length);
});
test('unknown dates and partial fictional dates are retained without a real-world date conversion',()=>{
 assert.equal(eventTime(event('a')),'日期未定');assert.equal(eventTime(event('b',{'nd-year':-20,'nd-month':17,'nd-day':45})),'-20 年 17 月 45 日');
 assert.match(eventTime(event('c',{'nd-time-kind':'period','nd-year':5})),/結束未定/);
 assert(parseNativeNote(book+'/d.md',book,{'nd-type':'event','nd-id':'d','nd-time-kind':'period','nd-year':5,'nd-end-year':4}).issues.length);
});
test('composition order uses explicit integers and stable path, never dates or parallel grouping',()=>{
 const a=event('a',{'nd-year':999,'nd-composition-order':10}),b=event('b',{'nd-year':1,'nd-composition-order':20}),c=event('c');assert.deepEqual([c,b,a].sort(composition).map(n=>n.path),[book+'/a.md',book+'/b.md',book+'/c.md']);
});
test('relation diagnostics distinguish parallel from same-time and report cycles without modifying source',()=>{
 const a=event('a',{'nd-year':3,'nd-before':['[[b]]']}),b=event('b',{'nd-year':2,'nd-before':['[[a]]'],'nd-parallel':['[[a]]']});const original=structuredClone([a,b]);
 const resolve=(value:string)=>({path:book+'/'+value.slice(2,-2)+'.md'});const issues=diagnoseReferences([a,b],resolve);assert(issues.some(i=>i.message.includes('年份')));assert(issues.some(i=>i.message.includes('循環')));assert(!issues.some(i=>i.message.includes('同時')));assert.deepEqual([a,b],original);
 const same=event('c',{'nd-year':1,'nd-same-time':['[[a]]']});assert(diagnoseReferences([a,same],resolve).some(i=>i.message.includes('同時')));
 assert(diagnoseReferences([a],()=>({error:'作品外'})).some(i=>i.message.includes('作品外')));
});
test('unsafe source folders are rejected and native preferences survive legacy JSON normalization',()=>{
 for(const path of ['/tmp','../x','a/../b','.hidden','a//b',''])assert.throws(()=>sourceFolder(path));assert.equal(sourceFolder('.'),'.');assert.equal(sourceFolder('Chapter/'),'Chapter');
 const native={book,writing:[book],sources:{[book]:DEFAULT_SOURCES}},data=loadDeskData({schema:1,books:{},native});assert.deepEqual(data.native,native);assert.deepEqual(loadNativePreferences({sources:{x:{chapter:'../bad'}}}).sources,{});assert.throws(()=>loadDeskData({schema:2,native}));
});
test('shared metadata index identifies files by path and updates only affected files',async()=>{
 const metadata:Record<string,Record<string,unknown>>={[book+'/a.md']:{'nd-type':'event','nd-id':'same'},[book+'/b.md']:{'nd-type':'event','nd-id':'same'}};let calls=0;
 const index=new NativeIndex({paths:()=>Object.keys(metadata),metadata:path=>{calls++;return metadata[path]??{};}}),unsubscribe=index.subscribe(()=>{});await index.select(book);assert.equal(calls,2);assert.equal(index.data.notes.length,2);assert.equal(index.data.issues.length,0);
 metadata[book+'/b.md']={'nd-type':'event','nd-id':'b'};index.update(book+'/b.md');assert.equal(calls,3);assert.equal(index.data.notes.length,2);index.remove(book+'/a.md');assert.equal(index.data.notes.length,1);unsubscribe();assert.equal(index.data.notes.length,0);index.update(book+'/b.md');assert.equal(calls,3);
});
test('batched index cancels safely when switching works and releases metadata when last consumer closes',async()=>{
 const paths=Array.from({length:601},(_,i)=>book+'/'+i+'.md');const index=new NativeIndex({paths:selected=>selected===book?paths:['Novel/其他/one.md'],metadata:path=>({'nd-type':'event','nd-id':path})});const stop=index.subscribe(()=>{});const first=index.select(book);await index.select('Novel/其他');await first;assert.equal(index.book,'Novel/其他');assert.equal(index.data.notes.length,1);assert.equal(index.data.notes[0]?.path,'Novel/其他/one.md');stop();assert.equal(index.data.notes.length,0);assert.equal(index.loading,false);
});
test('event order write batch hides intermediate metadata and publishes persisted order before stale cache catches up',async()=>{
 const a=book+'/a.md',b=book+'/b.md',fm=(order:number)=>({'nd-type':'event','nd-composition-order':order});
 const metadata=new Map([[a,fm(10)],[b,fm(20)]]);
 const index=new NativeIndex({paths:()=>[a,b],metadata:path=>metadata.get(path)??null}),stop=index.subscribe(()=>{});
 try{
  await index.select(book);
  const publish=index.holdUpdates(new Set([a,b]));
  metadata.set(a,fm(30));index.update(a);
  assert.deepEqual(index.data.notes.map(note=>note.order),[10,20]);
  publish(new Map([[a,fm(30)],[b,fm(5)]]));
  assert.deepEqual(index.data.notes.map(note=>[note.path,note.order]),[[b,5],[a,30]]);
 }finally{stop();}
});
test('shared source folder permits explicitly typed world notes without a false character conflict',()=>{
 const sources={chapter:'.',character:'Setting',world:'Setting'};
 assert.equal(parseNativeNote(book+'/Setting/世界.md',book,{'nd-type':'world-setting','nd-id':'world'},sources).note?.kind,'world-setting');
 assert.equal(parseNativeNote(book+'/事情.md',book,{'nd-type':'event','nd-id':'event'},sources).note?.kind,'event');
});
test('folder removal invalidates its descendants and metadata performance stays independent of note body',async()=>{
 const total=5000,paths=Array.from({length:total},(_,i)=>book+'/事件/'+i+'.md');let reads=0,resets=0;
 const index=new NativeIndex({paths:()=>paths,metadata:path=>{reads++;return {'nd-type':'event','nd-id':path};}},()=>{resets++;}),stop=index.subscribe(()=>{});
 const start=performance.now();await index.select(book);const elapsed=performance.now()-start;
 assert.equal(index.data.notes.length,total);assert.equal(reads,total);index.update(paths[0]!);assert.equal(reads,total+1);index.remove(book+'/事件',true);assert.equal(index.data.notes.length,0);stop();assert.equal(resets,2);
 console.log(JSON.stringify({nativeMetadataBenchmark:{notes:total,metadataReads:reads,bodyReads:0,initialMilliseconds:Math.round(elapsed)}}));
});
test('StoryLine defaults persist without rewriting old source preferences and legacy events remain readable',()=>{
 assert.equal(DEFAULT_SOURCES.event,'StoryLine');assert.equal(parseNativeNote(book+'/StoryLine/事件.md',book,{'nd-type':'event','nd-id':'event'}).note?.kind,'event');
 assert.equal(parseNativeNote(book+'/舊事件.md',book,{'nd-type':'event','nd-id':'legacy'}).note?.kind,'event');
 const prefs=loadNativePreferences({sources:{[book]:{chapter:'Chapter',character:'Character',world:'Faction'}}});assert.equal(prefs.sources[book]?.event,undefined);
});
test('character relations are quoted link lists and world descriptors remain plain text',()=>{
 const p=book+'/Character/人物.md';const base={'nd-type':'character','nd-id':'p','nd-families':['[[家族]]'],'nd-parents':['[[父親]]'],'nd-spouses':['[[配偶]]']};assert.equal(parseNativeNote(p,book,base).note?.links['nd-parents']?.length,1);
 assert(parseNativeNote(p,book,{...base,'nd-spouses':{person:'配偶'}}).issues.length);assert(parseNativeNote(p,book,{...base,'nd-setting-kind':[]}).issues.length);
 assert.equal(parseNativeNote(book+'/Faction/文化.md',book,{'nd-type':'world-setting','nd-id':'culture','nd-setting-kind':'custom-kind'}).note?.settingKind,'custom-kind');
});
test('rapid work changes retain a revision even when UI notifications coalesce',async()=>{
 const index=new NativeIndex({paths:()=>[],metadata:()=>({})}),stop=index.subscribe(()=>{});await index.select('Novel/A');const first=index.bookRevision;await index.select('Novel/B');await index.select('Novel/A');assert.equal(index.book,'Novel/A');assert.equal(index.bookRevision,first+2);stop();
});

test('legacy chapter references remain readable while new chapters need only identity',()=>{
 const props={'nd-type':'chapter','nd-id':'chapter-cast','nd-characters':['[[Lin]]','[[Shen]]'],'nd-families':['[[Lin family]]','[[Shen family]]'],'nd-world-notes':['[[Old setting]]']};
 const parsed=parseNativeNote(book+'/Chapter/001.md',book,props);assert.deepEqual(parsed.issues,[]);const note=parsed.note!;
 assert.deepEqual(contextReferences(note,'character'),{values:['[[Lin]]','[[Shen]]'],legacy:false});
 assert.deepEqual(contextReferences(note,'world-setting'),{values:['[[Lin family]]','[[Shen family]]'],legacy:false});
 const empty=parseNativeNote(note.path,book,{...props,'nd-families':[]}).note!;assert.deepEqual(contextReferences(empty,'world-setting'),{values:[],legacy:false});
 const legacy={...props} as Record<string,unknown>;delete legacy['nd-families'];const old=parseNativeNote(note.path,book,legacy).note!;assert.deepEqual(contextReferences(old,'world-setting'),{values:['[[Old setting]]'],legacy:true});
 for(const field of ['nd-characters','nd-families'])assert.match(parseNativeNote(note.path,book,{...props,[field]:'[[Single]]'}).issues.join(),/清單/);
 assert.deepEqual(props['nd-families'],['[[Lin family]]','[[Shen family]]']);
});


test('minimal chapter identity has no required cast or family properties; affiliations remain optional lists',()=>{
 const note=parseNativeNote('Novel/測試/Chapter/001.md','Novel/測試',{'nd-type':'chapter','nd-id':'minimal'});assert.deepEqual(note.issues,[]);assert.deepEqual(contextReferences(note.note!,'character').values,[]);assert.deepEqual(contextReferences(note.note!,'world-setting').values,[]);
 const character=parseNativeNote('Novel/測試/Character/甲.md','Novel/測試',{'nd-type':'character','nd-id':'a','nd-countries':['[[Faction/Country/甲國]]'],'nd-territories':['[[Faction/Territory/甲領]]'],'nd-organizations':['[[Faction/Organization/甲組織]]']});assert.deepEqual(character.issues,[]);assert.equal(character.note!.links['nd-organizations']?.length,1);
 assert(parseNativeNote(character.note!.path,'Novel/測試',{'nd-type':'character','nd-id':'a','nd-organizations':'[[甲組織]]'}).issues.length);
});

test('service references accept people and families, distinguishing unit membership and organization affiliation',()=>{
 const at=(name:string,kind:string,settingKind='')=>parseNativeNote(book+'/'+(kind==='character'?'Character':kind==='world-setting'?'Faction':'StoryLine')+'/'+name+'.md',book,{'nd-type':kind,'nd-id':name,'nd-setting-kind':settingKind}).note!;
 const employer=at('雇主','character'),family=at('家族','world-setting','family'),organization=at('組織','world-setting','organization'),territory=at('領地','world-setting','territory'),rule=at('規則','world-setting','world-rule'),eventNote=at('事件','event'),unit=at('小隊','world-setting','unit');
 const make=(target:NativeNote)=>parseNativeNote(book+'/Character/侍從.md',book,{'nd-type':'character','nd-id':'servant','nd-serves':['[['+target.path+']]']}).note!;
 const resolve=(value:string)=>({path:value.slice(2,-2)});
 for(const target of [employer,family])assert.deepEqual(diagnoseReferences([make(target),target],resolve),[]);
 for(const target of [organization,unit,territory,rule,eventNote])assert.equal(diagnoseReferences([make(target),target],resolve).length,1);
 const self=make(employer);self.links['nd-serves']=['[['+self.path+']]'];assert.equal(diagnoseReferences([self],resolve).length,1);
 const foreign={...employer,path:'Novel/別部/Character/雇主.md'};assert.equal(diagnoseReferences([make(foreign)],resolve).length,1);
 assert(parseNativeNote(book+'/Character/錯誤.md',book,{'nd-type':'character','nd-id':'bad','nd-serves':'[[雇主]]'}).issues.length);
 assert.deepEqual(parseNativeNote(book+'/Character/空白.md',book,{'nd-type':'character','nd-id':'empty','nd-serves':null}).issues,[]);
 assert(parseNativeNote(family.path,book,{'nd-type':'world-setting','nd-id':'bad-source','nd-serves':['[['+employer.path+']]']}).issues.length);
});

test('location and role accept multiple text values without note targets or graph edges',()=>{
 const filename=book+'/Character/文字屬性.md',base={'nd-type':'character'};
 const props={...base,'nd-location':['沒有筆記的城市','另一座城市'],'nd-role':['軍團長','指揮官']};const parsed=parseNativeNote(filename,book,props);assert.deepEqual(parsed.issues,[]);assert.deepEqual(parsed.note?.location,props['nd-location']);assert.deepEqual(parsed.note?.role,props['nd-role']);
 let resolved=0;assert.deepEqual(diagnoseReferences([parsed.note!],()=>{resolved++;return {error:'not a link'};}),[]);assert.equal(resolved,0);
 for(const field of ['nd-location','nd-role']){
  for(const value of [undefined,null,'',[]])assert.deepEqual(parseNativeNote(filename,book,{...base,[field]:value}).issues,[]);
  for(const value of [12,[12],['文字',{}],{}])assert(parseNativeNote(filename,book,{...base,[field]:value}).issues.length);
  assert.deepEqual(parseNativeNote(filename,book,{...base,[field]:'舊文字／原樣保留'}).note?.[field==='nd-location'?'location':'role'],['舊文字／原樣保留']);
 }
 assert.deepEqual(props,{...base,'nd-location':['沒有筆記的城市','另一座城市'],'nd-role':['軍團長','指揮官']});
});
