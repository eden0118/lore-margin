import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as pause} from 'node:timers/promises';
import {summarizeThread,threadFolder,ThreadIndex} from '../src/foreshadowing';
import {DEFAULT_SOURCES,loadNativePreferences} from '../src/native-model';

const path='Foreshadowing/Bell.md';
const position=(line:number)=>({start:{line}});
const heading=(heading:string,line:number,level=2)=>({heading,level,position:position(line)});
const headings=[heading('已提及內容',0),heading('預計發展',4)];
const task=(task:string,line:number)=>({task,position:position(line)});
test('X010 counts only planned tasks through nested sections, never an empty plan as closed',()=>{
 const summary=(...marks:string[])=>summarizeThread(path,{
  headings:[...headings,heading('Details',5,3),heading('Other',12,1)],
  listItems:[task('x',2),{position:position(6)},...marks.map((mark,i)=>task(mark,7+i)),task(' ',14)]
 });
 assert.equal(summary().state,'plan');
 assert.equal(summary(' ',' ').state,'open');
 assert.deepEqual(summary('X',' '),{path,state:'partial',done:1,total:2});
 assert.equal(summary('X','x').state,'closed');
 assert.equal(summary('x',' ').state,'partial');
 assert.equal(summary('x','-').state,'review');
});
test('X010 missing cache, invalid headings and alternate language',()=>{
 assert.equal(summarizeThread(path,null).state,'pending');
 for(const list of [[],headings.slice(1),[...headings,heading('Mentions',8)],[heading('預計發展',0),heading('已提及內容',4)]]){
  assert.equal(summarizeThread(path,{headings:list}).state,'review');
 }
 assert.equal(summarizeThread(path,{headings:[heading('Mentions',0),heading('Planned developments',1)]}).state,'plan');
});
test('X010 sources keep old settings and require an isolated folder',()=>{
 const load=(foreshadowing?:string)=>loadNativePreferences({sources:{book:{chapter:'Draft',foreshadowing}}}).sources.book!;
 assert.equal(threadFolder('book',load()),'book/Foreshadowing');
 assert.equal(threadFolder('.',load('Notes/Threads')),'Notes/Threads');
 assert.equal(load('../escape').chapter,'Draft');
 for(const folder of ['.','Draft','Draft/Sub','StoryLine','Character'])assert.equal(threadFolder('.',load(folder)),'');
 assert.equal(threadFolder('.',{...DEFAULT_SOURCES,world:'Foreshadowing/World'}),'');
});
test('X010 indexes lazily once, coalesces changes, removes stale paths and stops on release',async()=>{
 const reads:string[]=[];
 const index=new ThreadIndex({
  paths:folder=>folder==='Foreshadowing'?[path,'Foreshadowing/Sub/Bell.md','Other/Bell.md','Foreshadowing/x.excalidraw.md']:null,
  cache:file=>{reads.push(file);return {};}
 },()=>{});
 index.select('.',DEFAULT_SOURCES);
 assert.equal(reads.length,0);
 const close=index.acquire(),last=index.acquire();
 assert.equal(reads.length,2);
 close();index.update(path);index.update(path);index.update('Other/Bell.md');
 await pause(60);
 assert.deepEqual(reads.slice(2),[path]);
 index.remove('Foreshadowing/Sub',true);
 assert.equal(index.rows.size,1);
 index.update(path);index.remove(path,false);
 index.select('Other',DEFAULT_SOURCES);
 assert.equal(index.missing,true);
 assert.equal(index.rows.size,0);
 index.update('Other/'+path);last();
 await pause(60);
 assert.equal(reads.length,3);
 assert.equal(index.rows.size,0);
});
test('X010 closes a large initial batch without publishing stale results',async()=>{
 const index=new ThreadIndex({paths:()=>Array.from({length:401},(_,i)=>'Foreshadowing/'+i+'.md'),cache:()=>null},()=>{});
 index.select('.',DEFAULT_SOURCES);
 const close=index.acquire();
 assert.equal(index.loading,true);assert.equal(index.rows.size,200);
 close();await pause(10);assert.equal(index.rows.size,0);assert.equal(index.loading,false);
});
