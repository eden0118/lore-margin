import type {CachedMetadata} from 'obsidian';
import {inside, scopedPath, buildNoteLabels, DEFAULT_SOURCES, type SourceFolders} from './native-model';

export const FORESHADOWING=DEFAULT_SOURCES.foreshadowing!;
export type ThreadState='pending'|'review'|'plan'|'open'|'partial'|'closed';
export interface Thread {path:string;state:ThreadState;done:number;total:number}
type Position={position:{start:{line:number}}};
export interface ThreadMetadata {
 headings?:readonly (Position & {heading:string;level:number})[];
 listItems?:readonly (Position & {task?:string})[];
}
export function threadFolder(book:string,sources:SourceFolders):string {
 const folder=sources.foreshadowing??FORESHADOWING;
 const key=folder.toLowerCase();
 if(!book||folder==='.'||[sources.chapter,sources.character,sources.world,sources.event??'StoryLine'].some(other=>
  other!=='.'&&(other.toLowerCase()===key||inside(other.toLowerCase(),key)||inside(key,other.toLowerCase()))))return '';
 return scopedPath(book,folder);
}
export function summarizeThread(path:string,cache:ThreadMetadata|null):Thread {
 const empty=(state:ThreadState):Thread=>({path,state,total:0,done:0});
 if(!cache)return empty('pending');
 const headings=cache.headings??[];
 const section=(zh:string,en:string)=>headings.filter(h=>h.level===2&&(h.heading.trim()===zh||h.heading.trim()===en));
 const history=section('已提及內容','Mentions'),plans=section('預計發展','Planned developments');
 if(history.length!==1||plans.length!==1)return empty('review');
 const start=plans[0]!.position.start.line;
 if(history[0]!.position.start.line>=start)return empty('review');
 const end=headings.find(h=>h.level<=2&&h.position.start.line>start)?.position.start.line??Infinity;
 let done=0,total=0;
 for(const item of cache.listItems??[]){
  const line=item.position.start.line;
  if(line<=start||line>=end||item.task===undefined)continue;
  if(item.task==='x'||item.task==='X')done++;
  else if(item.task!==' ')return empty('review');
  total++;
 }
 return {path,done,total,state:!total?'plan':!done?'open':done===total?'closed':'partial'};
}

export interface ThreadPort {
 paths(folder:string):string[]|null;
 cache(path:string):CachedMetadata|null;
}

/** Views share one lazy, metadata-only collection. A missing folder differs from an empty folder. */
export class ThreadIndex {
 readonly rows=new Map<string,Thread>();
 folder='';missing=false;loading=false;progress=0;total=0;
 private listing?:{rows:Thread[];names:ReadonlyMap<string,string>};
 get list(){
  if(!this.listing){
   const rows=Array.from(this.rows.values());
   const names=buildNoteLabels(rows.map(row=>row.path));
   const collator=new Intl.Collator(undefined,{numeric:true});
   rows.sort((a,b)=>collator.compare(names.get(a.path)!,names.get(b.path)!));
   this.listing={rows,names};
  }
  return this.listing;
 }
 private users=0;
 private waiting=new Set<string>();
 private batch?:ReturnType<typeof setTimeout>;
 private pending=new Set<string>();
 constructor(private port:ThreadPort,private notify:()=>void){}
 acquire():()=>void{
  if(++this.users===1)this.reload();
  return ()=>{if(--this.users===0)this.clear();};
 }
 select(book:string,sources:SourceFolders):void{
  this.folder=threadFolder(book,sources);
  this.reload();
 }
 private clear():void{
  clearTimeout(this.batch);this.batch=undefined;this.pending.clear();this.waiting.clear();this.rows.clear();this.listing=undefined;
  this.progress=this.total=0;this.loading=this.missing=false;
 }
 reload():void{
  this.clear();
  if(!this.users||!this.folder)return;
  const files=this.port.paths(this.folder);
  this.missing=files===null;
  for(const path of files??[])if(this.accepts(path))this.pending.add(path);
  this.total=this.pending.size;
  this.flush();
 }
 private accepts(path:string):boolean{
  return !!this.folder&&inside(path,this.folder)&&path.endsWith('.md')&&!path.endsWith('.excalidraw.md');
 }
 private read(path:string):void{
  this.waiting.delete(path);
  try{
   const entry=summarizeThread(path,this.port.cache(path));
   if(entry.state==='pending')this.waiting.add(path);
   this.rows.set(path,entry);
  }
  catch{this.rows.set(path,{path,state:'review',done:0,total:0});}
 }
 private flush():void{
  this.batch=undefined;this.listing=undefined;
  let remaining=200;
  for(const path of this.pending){
   this.pending.delete(path);this.read(path);this.progress++;
   if(!--remaining)break;
  }
  this.loading=this.pending.size>0;
  if(this.loading)this.batch=setTimeout(()=>this.flush(),0);
  this.notify();
 }
 folderCreated(path:string):void{
  if(this.users&&this.missing&&this.folder===path){this.missing=false;this.notify();}
 }
 update(path:string):void{
  if(!this.users||!this.accepts(path))return;
  this.missing=false;
  if(!this.pending.size)this.total=this.progress=0;
  if(!this.pending.has(path)){this.pending.add(path);this.total++;}
  if(this.batch===undefined)this.batch=setTimeout(()=>this.flush(),30);
 }
 remove(path:string,folder:boolean):void{
  if(!this.users||!this.folder)return;
  if(folder&&(path===this.folder||inside(this.folder,path))){this.clear();this.missing=true;this.notify();return;}
  const matches=(at:string)=>at===path||(folder&&inside(at,path));
  let changed=false;
  if(folder){
   for(const at of this.pending)if(matches(at)){this.pending.delete(at);this.total--;}
   for(const at of this.rows.keys())if(matches(at)){this.waiting.delete(at);this.rows.delete(at);changed=true;}
  }else{
   if(this.pending.delete(path))this.total--;
   this.waiting.delete(path);changed=this.rows.delete(path);
  }
  if(changed){this.listing=undefined;this.notify();}
 }
 resolvePending():void{for(const path of this.waiting)this.update(path);}
}
