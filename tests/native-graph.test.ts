import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeGraphSession,type GraphTarget,type GraphState} from '../src/native-graph';
import type {RelationGraph} from '../src/native-relations';
const plan=(name:string,group=true):RelationGraph=>({paths:[name],total:1,truncated:0,familyMembers:group?[name]:[],search:'search-'+name,groupQuery:group?'family-'+name:''});
function setup(){
 let states:GraphState[]=[],reveals=0,created=0,discarded=0;let targets:GraphTarget[]=[];
 const target=(state:GraphState={}):GraphTarget=>{const result:GraphTarget={key:{},read:()=>state,write:async next=>{state=next;states.push(next);},discard:()=>{targets=targets.filter(t=>t!==result);discarded++;}};return result;};
 const graph=new NativeGraphSession({targets:()=>targets,create:()=>{const t=target();targets.push(t);created++;return t;},reveal:async()=>{reveals++;}});
 return {graph,target,get targets(){return targets;},set targets(v:GraphTarget[]){targets=v;},get states(){return states;},get reveals(){return reveals;},get created(){return created;},get discarded(){return discarded;}};
}
test('opening adopts an existing local graph and live updates reuse it without revealing tabs',async()=>{
 const s=setup();s.targets=[s.target()];await s.graph.open(plan('A'),'A','#123456');assert(s.graph.connected);await s.graph.update(plan('B'),'B','#654321');await s.graph.open(plan('C'),'C','#112233');assert.equal(s.created,0);assert.equal(s.targets.length,1);assert.equal(s.reveals,2);assert.equal(s.states.at(-1)?.file,'C');
});
test('color and family changes replace only the managed group and preserve native display options',async()=>{
 const s=setup(),native={query:'tag:#my-group',color:{a:1,rgb:123}};s.targets=[s.target({options:{colorGroups:[native],showTags:true,scale:3}})];await s.graph.open(plan('A'),'A','#123456');await s.graph.update(plan('B'),'B','#654321');const state=s.targets[0]!.read();assert.equal(state.options?.showTags,true);assert.equal(state.options?.scale,3);assert.deepEqual(state.options?.colorGroups,[{query:'family-B',color:{a:1,rgb:0x654321}},native]);await s.graph.update(plan('C',false),'C','#654321');assert.deepEqual(s.targets[0]!.read().options?.colorGroups,[native]);
});
test('disconnect cancels queued updates and preserves the last native graph state',async()=>{
 const s=setup();await s.graph.open(plan('A'),'A','#123456');const before=JSON.stringify(s.states);const update=s.graph.update(plan('B'),'B','#654321');s.graph.disconnect();assert.equal(await update,false);assert.equal(s.graph.connected,false);assert.equal(JSON.stringify(s.states),before);assert.equal(await s.graph.update(plan('C'),'C','#112233'),false);
});
test('a closed or reused graph leaf is never overwritten or recreated by background updates',async()=>{
 const s=setup();await s.graph.open(plan('A'),'A','#123456');s.targets=[];assert.equal(s.graph.connected,false);assert.equal(await s.graph.update(plan('B'),'B','#654321'),false);assert.equal(s.created,1);assert.equal(s.states.length,1);
});
test('updates serialize so a slow earlier request cannot overwrite the newest filter',async()=>{
 const s=setup();let release:()=>void=()=>{};let state:GraphState={};const slow=s.target();slow.read=()=>state;let count=0;slow.write=async next=>{if(++count===1)await new Promise<void>(resolve=>{release=resolve;});state=next;};s.targets=[slow];const first=s.graph.open(plan('A'),'A','#123456');await Promise.resolve();await Promise.resolve();const next=s.graph.update(plan('B'),'B','#654321');release();await Promise.all([first,next]);assert.equal(state.file,'B');assert.equal(s.created,0);
});
test('failed ViewState verification does not destroy an adopted native graph',async()=>{
 const s=setup();const target=s.target();target.write=async()=>{};s.targets=[target];await assert.rejects(s.graph.open(plan('A'),'A','#123456'),/did not retain/);assert.equal(s.discarded,0);assert.equal(s.graph.connected,false);
});
test('disconnect during a slow host write prevents a late connection or focus change',async()=>{
 const s=setup();let release:()=>void=()=>{},state:GraphState={};const t=s.target();t.read=()=>state;t.write=async next=>{await new Promise<void>(resolve=>{release=resolve;});state=next;};s.targets=[t];const pending=s.graph.open(plan('A'),'A','#123456');await Promise.resolve();await Promise.resolve();s.graph.disconnect();release();assert.equal(await pending,false);assert.equal(s.graph.connected,false);assert.equal(s.reveals,0);
});
test('unsupported newly created native graphs are cleaned up without touching other views',async()=>{
 let discarded=0;const t:GraphTarget={key:{},read:()=>({}),write:async()=>{},discard:()=>{discarded++;}};const graph=new NativeGraphSession({targets:()=>[],create:()=>t,reveal:async()=>{throw new Error('must not reveal');}});await assert.rejects(graph.open(plan('A'),'A','#123456'),/did not retain/);assert.equal(discarded,1);assert.equal(graph.connected,false);
});
test('rapid controls retain only one pending update while a host write is slow',async()=>{
 const s=setup();let release:()=>void=()=>{},state:GraphState={},writes:string[]=[];const t=s.target();t.read=()=>state;t.write=async next=>{writes.push(next.file!);if(writes.length===1)await new Promise<void>(resolve=>{release=resolve;});state=next;};s.targets=[t];const open=s.graph.open(plan('A'),'A','#123456');const obsolete=s.graph.update(plan('B'),'B','#123456');const latest=s.graph.update(plan('C'),'C','#654321');assert.equal(await obsolete,false);release();await Promise.all([open,latest]);assert.deepEqual(writes,['A','C']);
});


test('family focus enables incoming membership links and neighbor edges at one hop, preserving native options',async()=>{
 const s=setup();s.targets=[s.target({options:{localBacklinks:false,localForelinks:false,localInterlinks:false,scale:3}})];
 await s.graph.open({...plan('F'),familyFocus:true},'F','#123456');
 const options=s.targets[0]!.read().options!;assert.equal(options.localJumps,1);assert.equal(options.localBacklinks,true);assert.equal(options.localForelinks,true);assert.equal(options.localInterlinks,true);assert.equal(options.scale,3);
});
