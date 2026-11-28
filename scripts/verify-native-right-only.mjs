// Isolated checks against actual entrypoints and retired-leaf lifecycle; no host UI claim.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
const shim=`class Host {constructor(leaf){this.leaf=leaf;this.app=leaf?.app;}} export {Host as Plugin,Host as PluginSettingTab,Host as ItemView,Host as Modal,Host as Setting,Host as Component,Host as TFile,Host as TFolder,Host as Notice,Host as FuzzySuggestModal,Host as DropdownComponent,Host as ColorComponent,Host as Menu,Host as WorkspaceLeaf};export const setIcon=()=>{},addIcon=()=>{},removeIcon=()=>{};export const MarkdownRenderer={};export const getLanguage=()=> 'en';export const normalizePath=x=>x;export const parseLinktext=x=>({path:x,subpath:''});`;
const bundle=await build({stdin:{contents:`export {default as Plugin} from './src/main';export {RetiredNavigationView} from './src/native-retired-view';`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false,loader:{'.md':'text'},plugins:[{name:'host',setup(b){b.onResolve({filter:/^obsidian$/},()=>({path:'host',namespace:'test-host'}));b.onLoad({filter:/.*/,namespace:'test-host'},()=>({contents:shim,loader:'js'}));}}]});
const {Plugin,RetiredNavigationView}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
let checks=0;const pass=name=>{checks++;console.log('PASS '+name);};
{
 const calls=[],central={path:'Chapter/existing.md'},service={native:{prefs:{}},app:{workspace:{getLeavesOfType:()=>[],ensureSideLeaf:async(type,side)=>{calls.push({type,side});return {view:{}};},getActiveFile:()=>central}},openContext:Plugin.prototype.openContext};
 await Plugin.prototype.activate.call(service);assert.deepEqual(calls,[{type:'novel-desk-native-context',side:'right'}]);assert.equal(service.app.workspace.getActiveFile(),central);pass('primary and compatible activate entry opens the default right dock without replacing the note');
}
{
 const left={},right={},seen=[],already={getRoot:()=>left,view:{}};
 const workspace={leftSplit:left,rightSplit:right,getLeavesOfType:()=>[],ensureSideLeaf:async(type,side)=>{seen.push(side);return already;},revealLeaf:async leaf=>{assert.equal(leaf,already);seen.push('reuse');}};
 const service={app:{workspace},native:{prefs:{sidebarSide:'left'}},openContext:Plugin.prototype.openContext};
 await Plugin.prototype.activate.call(service);workspace.getLeavesOfType=()=>[already];
 await Plugin.prototype.activate.call(service);assert.deepEqual(seen,['left','reuse']);
 pass('saved left placement opens there and reuses an existing context leaf');
}
{
 const calls=[],central={},service={app:{workspace:{getMostRecentLeaf:()=>central,ensureSideLeaf:async(type,side)=>calls.push({type,side}),getActiveFile:()=>null,setActiveLeaf:leaf=>assert.equal(leaf,central)}}};
 await Plugin.prototype.activateLegacy.call(service);assert.deepEqual(calls,[{type:'novel-desk-story',side:'right'}]);pass('explicit legacy JSON tools also preserve the native left dock');
}
const originalWindow=globalThis.window;
function fixture(type='novel-desk-native-chapters'){
 const ready=[],timers=new Map();let next=0,detached=0;globalThis.window={setTimeout:fn=>{timers.set(++next,fn);return next;},clearTimeout:id=>timers.delete(id)};
 const leaf={app:{workspace:{onLayoutReady:fn=>ready.push(fn)}},detach:()=>detached++};const view=new RetiredNavigationView(leaf,type);leaf.view=view;
 return {view,leaf,ready,timers,count:()=>detached,flush:()=>{for(const [id,fn]of timers){timers.delete(id);fn();}}};
}
try{
 for(const type of ['novel-desk-native-chapters','novel-desk-chapters']){
  const f=fixture(type);await f.view.onOpen();assert.equal(f.count(),0);f.ready[0]();assert.equal(f.count(),0);f.flush();assert.equal(f.count(),1);pass('restored '+type+' retires its own leaf only after layout is ready');
 }
 {
  const f=fixture();await f.view.onOpen();f.ready[0]();f.leaf.view={getViewType:()=> 'markdown'};f.flush();assert.equal(f.count(),0);pass('a reused Markdown leaf is never detached by a late retirement callback');
 }
 {
  const f=fixture();await f.view.onOpen();await f.view.onClose();f.ready[0]();f.flush();assert.equal(f.count(),0);assert.equal(f.timers.size,0);pass('closing before layout readiness prevents delayed changes');
 }
 {
  const f=fixture();await f.view.onOpen();f.ready[0]();await f.view.onClose();f.flush();assert.equal(f.count(),0);assert.equal(f.timers.size,0);pass('closing after scheduling releases the timer without touching another view');
 }
}finally{if(originalWindow===undefined)delete globalThis.window;else globalThis.window=originalWindow;}
console.log(JSON.stringify({status:'passed',checks,nativeObsidianTested:false}));
