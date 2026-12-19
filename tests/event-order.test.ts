import assert from 'node:assert/strict';
import test from 'node:test';
import {planEventMove,saveEventOrder,type EventMove,type OrderedEvent} from '../src/event-order';

const event=(path:string,order:number|null):OrderedEvent=>({path,order});
function moved(events:OrderedEvent[],request:EventMove):string[] {
 const changes=planEventMove(events,request);
 assert(changes);
 const order=new Map(changes.map(change=>[change.path,change.order]));
 return events.map(note=>({...note,order:order.get(note.path)??note.order}))
  .sort((a,b)=>(a.order??Infinity)-(b.order??Infinity)||a.path.localeCompare(b.path,'zh-Hant',{numeric:true})).map(note=>note.path);
}

test('event move prefers writing a single note and preserves hidden events in the full sequence',()=>{
 const notes=[event('a',10),event('hidden',20),event('b',30),event('c',null)];
 const move={path:'c',anchor:'b',side:'before'} as const;
 assert.deepEqual(planEventMove(notes,move),[{path:'c',previous:null,order:25}]);
 assert.deepEqual(moved(notes,move),['a','hidden','c','b']);
 assert.deepEqual(moved(notes,{path:'a',anchor:'b',side:'after'}),['hidden','b','a','c']);
});

test('dense values, ties, missing order and safe integer endpoints preserve all other relative positions',()=>{
 const notes=[event('a',0),event('b',0),event('c',1),event('d',Number.MAX_SAFE_INTEGER),event('e',null)];
 assert.deepEqual(moved(notes,{path:'e',anchor:'b',side:'before'}),['a','e','b','c','d']);
 assert.deepEqual(moved(notes,{path:'a',anchor:'d',side:'after'}),['b','c','d','a','e']);
 assert.deepEqual(moved(notes,{path:'e',anchor:'a',side:'before'}),['e','a','b','c','d']);
});

test('reordering works across a page boundary in a long sequence with no properties',()=>{
 const notes=Array.from({length:120},(_,i)=>event('event'+i,null));
 const move={path:'event12',anchor:'event97',side:'after'} as const;
 const expected=notes.map(note=>note.path);expected.splice(12,1);expected.splice(97,0,'event12');
 assert.deepEqual(moved(notes,move),expected);
});

test('missing anchor, self drop and existing adjacency do not produce writes',()=>{
 const notes=[event('a',0),event('b',10)];
 for(const [path,anchor] of [['a','missing'],['a','a'],['a','b']] as const)assert.deepEqual(planEventMove(notes,{path,anchor,side:'before'}),[]);
});

const changes=[{path:'a',previous:null,order:0},{path:'b',previous:5,order:10},{path:'c',previous:9,order:20}];
test('failed multi-file save restores previously saved values in reverse order',async()=>{
 const log:string[]=[];
 await assert.rejects(saveEventOrder(changes,async change=>{
  log.push('write '+change.path);if(change.path==='c')throw Error('fixture write failed');return change.previous;
 },async(change,receipt)=>{log.push('restore '+change.path+' '+receipt);},()=>{}),/fixture write failed/);
 assert.deepEqual(log,['write a','write b','write c','restore b 5','restore a null']);
});

test('cancellation at the end restores saved values and reports failed compensation',async()=>{
 const restored:string[]=[];
 await assert.rejects(saveEventOrder(changes,async change=>change.previous,async change=>{
  restored.push(change.path);if(change.path==='b')throw Error('external edit');
 },()=>{throw Error('cancelled');}),AggregateError);
 assert.deepEqual(restored,['c','b','a']);
});
