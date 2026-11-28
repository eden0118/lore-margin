// Public API shim: verifies plugin selection/lifecycle contracts, not host modal rendering.
import {build} from 'esbuild';
import assert from 'node:assert/strict';
class Node {
 constructor(){this.children=[];this.attrs={};this.events={};}
 append(...items){this.children.push(...items);}
 setAttribute(name,value){this.attrs[name]=value;}
 addEventListener(name,fn){this.events[name]=fn;}
 createDiv(options){const child=new Node();Object.assign(child,options);this.append(child);return child;}
}
globalThis.document={createElement:tag=>Object.assign(new Node(),{tagName:tag})};
globalThis.pickerInstances=[];
const shim=`class Host{constructor(leaf){this.app=leaf?.app;this.leaf=leaf;} }
export class FuzzySuggestModal{constructor(){this.inputEl=document.createElement('input');pickerInstances.push(this);}setPlaceholder(value){this.placeholder=value;}open(){this.opened=true;}close(){this.opened=false;}}
export class DropdownComponent{constructor(parent){this.selectEl=document.createElement('select');parent.append(this.selectEl);this.options=[];}addOption(value,text){this.options.push({value,text});return this;}setValue(value){this.value=value;return this;}onChange(fn){this.change=fn;globalThis.focusDropdown=this;return this;}}
export class ColorComponent{setValue(){return this;}onChange(){return this;}}
export {Host as Component,Host as Setting,Host as ItemView,Host as Menu,Host as Modal,Host as TFile,Host as TFolder,Host as Notice};
export const setIcon=()=>{};export const MarkdownRenderer={};export const getLanguage=()=> 'en';export const normalizePath=x=>x;export const parseLinktext=x=>({path:x,subpath:''});`;
const bundle=await build({stdin:{contents:`export {NativeContextView} from './src/native-views';export {NativeNotePicker} from './src/native-picker';export {parseNativeNote} from './src/native-model';export {relationshipGraph} from './src/native-relations';`,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'node',write:false,loader:{'.md':'text'},plugins:[{name:'host',setup(b){b.onResolve({filter:/^obsidian$/},()=>({path:'host',namespace:'shim'}));b.onLoad({filter:/.*/,namespace:'shim'},()=>({contents:shim,loader:'js'}));}}]});
const {NativeContextView,NativeNotePicker,parseNativeNote,relationshipGraph}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const choices=Array.from({length:223},(_,i)=>({path:`Character/${i}.md`,subpath:'',label:`Person ${i}`}));
let chosen;const picker=new NativeNotePicker({},choices,'Choose',item=>chosen=item);
assert.equal(picker.limit,60);assert.equal(picker.getItems().length,223);assert(picker.getItemText(choices[222]).includes('222'));picker.open();picker.close();assert.equal(chosen,undefined);
picker.onChooseItem(choices[222]);assert.equal(chosen,choices[222]);console.log('PASS full metadata candidate set remains searchable beyond display limit; cancel does not select');
const duplicate=[{path:'Character/a.md',label:'Same',subpath:''},{path:'Character/b.md',label:'Same',subpath:'#heading'}];
const same=new NativeNotePicker({},duplicate,'Choose',()=>{}),result=new Node();same.renderSuggestion({item:duplicate[1]},result);assert.equal(result.children[1].text,'Character/b.md#heading');console.log('PASS duplicate display names retain distinct path and fragment');
let writes=0;const service={index:{bookRevision:1}},view=new NativeContextView({app:{}},service,{});view.token=1;
function open(){const host=new Node();view.picker(host,'Choose',choices,'',()=>writes++);host.children[0].children[1].events.click();return pickerInstances.at(-1);}
open().onChooseItem(choices[0]);assert.equal(writes,1);
const stale=open();view.token++;stale.onChooseItem(choices[1]);assert.equal(writes,1);
const oldSource=open();service.index.bookRevision++;oldSource.onChooseItem(choices[2]);assert.equal(writes,1);console.log('PASS redraw and source changes reject stale callbacks without replacing document');
const family=parseNativeNote('Faction/Family/F.md','.',{'nd-type':'world-setting','nd-setting-kind':'family'}).note;
const person=parseNativeNote('Character/A.md','.',{'nd-type':'character','nd-families':['[[Faction/Family/F.md]]']}).note;
let disconnected=0;const resolve=value=>({path:value.slice(2,-2)}),notes=[family,person];
const graphService={index:{data:{notes},label:path=>path.split('/').at(-1).slice(0,-3)},resolveRelation:resolve,graphConnected:false,disconnectGraph(){disconnected++;},graphPlan(center,family){return relationshipGraph(notes,'.',center,family,resolve);}};
const graphView=new NativeContextView({app:{}},graphService,{}),empty=new Node();graphView.renderGraph(empty);
assert.equal(graphView.graphMode,'family');assert.equal(graphView.center,'');assert(empty.children.some(n=>n.tagName==='button'&&n.disabled));
graphView.family=family.path;graphView.center=family.path;const selected=new Node();graphView.renderGraph(selected);
const heading=selected.children.flatMap(n=>n.children??[]).find(n=>n.tagName==='h4');assert.match(heading.textContent,/1/);
graphView.redraw=()=>{};focusDropdown.change('note');assert.equal(disconnected,1);assert.equal(graphView.family,'');assert.equal(graphView.center,'');
console.log('PASS actual graph controls start without arbitrary center, report explicit members and clear scope on mode change');
const selectedHost=new Node();view.picker(selectedHost,'Choose',choices,choices[222].path,()=>{});const trigger=selectedHost.children[0].children[1];
assert.equal(trigger.attrs['data-selected'],'true');assert.equal(trigger.children[0].textContent,'Person 222');assert.equal(trigger.children[1].attrs['aria-hidden'],'true');assert(trigger.attrs['aria-label'].includes('Person 222'));assert.equal(trigger.attrs['aria-haspopup'],'dialog');
console.log('PASS selected note has a visible value, decorative arrow and matching accessible name');
for(const kind of ['country','territory','family','organization','unit']){
 const note=parseNativeNote('Faction/'+kind+'.md','.',{'nd-type':'world-setting','nd-setting-kind':kind,'nd-flag':'value'}).note;
 const service={index:{data:{notes:[note,person]}},resolveRelation(){throw new Error('World previews must not scan reverse memberships');}};
 const worldView=new NativeContextView({app:{}},service,{}),host=new Node();worldView.renderRelations(host,note.path);assert.equal(host.children.length,0);
}
console.log('PASS every worldbuilding category skips automatic properties and reverse membership scans before its prose');
const parent=parseNativeNote('Character/Parent.md','.',{'nd-type':'character'}).note;
const child=parseNativeNote('Character/Child.md','.',{'nd-type':'character','nd-parents':['[[Character/Parent.md]]']}).note;
const parentView=new NativeContextView({app:{}},{index:{data:{notes:[parent,child]},label:path=>path.split('/').at(-1).slice(0,-3)},resolveRelation:value=>({path:value.slice(2,-2)})},{});parentView.renderCharacterFields=()=>{};
const parentHost=new Node();parentView.renderRelations(parentHost,parent.path);
const flatten=n=>[n,...(n.children??[]).flatMap(flatten)];assert(flatten(parentHost).some(n=>n.textContent==='Child'));assert(!flatten(parentHost).some(n=>n.tagName==='small'));
console.log('PASS character reverse relatives stay available without duplicate source captions');
console.log(JSON.stringify({status:'passed',checks:7,nativeObsidianTested:false}));
