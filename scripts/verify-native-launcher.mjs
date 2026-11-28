// Isolated async lifecycle checks against real launcher/vault code.
// The host shim deliberately does not claim to validate Obsidian Modal rendering.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const shim=`class Host {constructor(){this.contentEl={setAttribute(){},empty(){}};}close(){this.onClose();}} export {Host as Modal,Host as Setting,Host as Component,Host as TFile,Host as TFolder,Host as Notice,Host as DropdownComponent,Host as FuzzySuggestModal};export const MarkdownRenderer={};export const getLanguage=()=> 'en';export const normalizePath=x=>x;export const parseLinktext=x=>({path:x,subpath:''});`;
const bundle=await build({stdin:{contents:`export {NativeLauncher} from './src/native-launcher';export {NativeVault} from './src/native-vault';export {NativeIndex} from './src/native-index';`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false,plugins:[{name:'isolated-host',setup(builder){builder.onResolve({filter:/^obsidian$/},()=>({path:'obsidian',namespace:'test-host'}));builder.onLoad({filter:/.*/,namespace:'test-host'},()=>({contents:shim,loader:'js'}));}}]});
const {NativeLauncher,NativeVault,NativeIndex}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const checks=[];const pass=name=>{checks.push(name);console.log('PASS '+name);};
function deferred(){let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};}
function fixture(save=async()=>{}){
 let writes=0,reads=0,opens=0;
 const index=new NativeIndex({paths:()=>{reads++;return [];},metadata:()=>null});
 const service={book:'',prefs:{book:'Novel/Test',sources:{}},index,books:()=>['Novel/Test'],savePrefs:async prefs=>{writes++;await save();service.prefs=prefs;}};
 service.disconnectGraph=NativeVault.prototype.disconnectGraph.bind(service);
 service.select=NativeVault.prototype.select.bind(service);
 const launcher=new NativeLauncher({workspace:{getActiveFile:()=>null}},service,{});
 // Model the subscription normally established by onOpen; no host DOM is tested.
 launcher.stop=index.subscribe(()=>{});
 launcher.error={hidden:true,textContent:''};
 return {launcher,service,operation:async()=>{opens++;},counts:()=>({writes,reads,opens})};
}
{
 const f=fixture();f.launcher.close();assert.deepEqual(f.counts(),{writes:0,reads:0,opens:0});assert.equal(f.service.prefs.book,'Novel/Test');pass('dismissal before a task does not save preferences or load notes');
}
{
 const save=deferred(),f=fixture(()=>save.promise);const first=f.launcher.choose(f.operation,true),second=f.launcher.choose(f.operation,true);assert.deepEqual(f.counts(),{writes:1,reads:0,opens:0});save.resolve();await Promise.all([first,second]);assert.deepEqual(f.counts(),{writes:1,reads:1,opens:1});assert.equal(f.launcher.contentEl!==undefined,true);assert.equal(f.service.index.ready,false);pass('repeated clicks run one task and release the final index subscription');
}
{
 const save=deferred(),f=fixture(()=>save.promise);const pending=f.launcher.choose(f.operation,true);f.launcher.close();save.resolve();await pending;assert.deepEqual(f.counts(),{writes:1,reads:0,opens:0});assert.equal(f.service.index.ready,false);pass('closing during preference save prevents late indexing and target opening');
}
{
 let fail=true;const f=fixture(async()=>{if(fail)throw Error('save failed');});await f.launcher.choose(f.operation,true);assert.deepEqual(f.counts(),{writes:1,reads:0,opens:0});assert.equal(f.launcher.closed,false);assert.equal(f.launcher.error.hidden,false);assert.equal(f.launcher.selectedBook,'Novel/Test');fail=false;await f.launcher.choose(f.operation,true);assert.deepEqual(f.counts(),{writes:2,reads:1,opens:1});pass('failed save keeps the selection and permits a successful retry');
}
{
 const f=fixture();f.launcher.selectedBook='';await f.launcher.choose(f.operation,true);assert.deepEqual(f.counts(),{writes:0,reads:0,opens:0});await f.launcher.choose(f.operation,false);assert.deepEqual(f.counts(),{writes:0,reads:0,opens:1});pass('empty work blocks work-specific tasks while allowing help');
}
// Exercise the real note creator at its write boundary without touching any Vault.
{
 const writes=[];const service={book:'Novel/Test',writing:true,sources:{chapter:'Chapter',character:'Character',world:'Faction',event:'StoryLine'},index:{data:{notes:[]}},app:{vault:{getAbstractFileByPath:()=>null,createFolder:async()=>{},create:async(path,source)=>{writes.push({path,source});}}}};
 await NativeVault.prototype.create.call(service,'chapter','Minimal chapter','Chapter');
 const chapter=writes[0].source;assert(chapter.includes('nd-type: chapter'));assert(!chapter.includes('nd-id:'));assert(!chapter.includes('nd-characters'));assert(!chapter.includes('nd-families'));assert(!chapter.includes('nd-map-links'));pass('chapter creator emits only identity before ordinary manuscript prose');
 await NativeVault.prototype.create.call(service,'character','Person','Character');const character=writes[1].source;for(const field of ['nd-location','nd-role'])assert(character.includes(field+': []'));for(const field of ['nd-families','nd-countries','nd-territories','nd-organizations'])assert(character.includes(field+': []'));assert(!/^# Person$/m.test(character));pass('character creator includes independent affiliations without a duplicate name heading');
}

console.log(JSON.stringify({status:'passed',checks,hostModalTested:false}));
