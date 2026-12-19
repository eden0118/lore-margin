import {ThreadIndex,type ThreadPort} from './foreshadowing';
import {t} from './i18n';
import {DEFAULT_SOURCES, composition, inside, inSource, buildNoteLabels, referenceLabel, parseNativeNote, type NativeNote, type NoteResult, type SourceFolders} from './native-model';
export interface NativeIndexPort {paths(book:string):string[]; metadata(path:string):Record<string,unknown>|null}
/** Shared metadata only index; no note text, attachments, polling, or persistence. */
export class NativeIndex {
 ready=false;bookRevision=0;book='';sources:SourceFolders=DEFAULT_SOURCES;loading=false;progress=0;total=0;
 private entries=new Map<string,NoteResult>();private listeners=new Set<()=>void>();private generation=0;private timer:ReturnType<typeof setTimeout>|undefined;
 private labels?:ReadonlyMap<string,string>;
 private snapshot?:{notes:NativeNote[];issues:{path:string;message:string}[]};
 private held?:{generation:number;paths:ReadonlySet<string>};
 readonly threads:ThreadIndex;
 constructor(private port:NativeIndexPort,private onReset?:()=>void,threadPort?:ThreadPort){
  this.threads=new ThreadIndex(threadPort??{paths:()=>null,cache:()=>null},()=>this.notify());
 }
 subscribe(listener:()=>void):()=>void {this.listeners.add(listener);return()=>{this.listeners.delete(listener);if(!this.listeners.size)this.release();};}
 private emit(dataChanged=true):void {if(dataChanged){this.snapshot=undefined;this.labels=undefined;}if(this.timer!==undefined)return;this.timer=setTimeout(()=>{this.timer=undefined;for(const fn of this.listeners)fn();},60);}
 async select(book:string,sources:SourceFolders=DEFAULT_SOURCES):Promise<void>{
  const generation=++this.generation;if(this.book!==book)this.bookRevision++;this.book=book;this.sources={...DEFAULT_SOURCES,...sources};this.threads.select(book,this.sources);this.entries.clear();this.snapshot=undefined;this.labels=undefined;this.onReset?.();this.ready=false;this.loading=true;this.progress=0;const paths=this.port.paths(book).filter(path=>this.accepts(path));this.total=paths.length;this.emit();
  for(let i=0;i<paths.length;i++){if(generation!==this.generation)return;const path=paths[i]!;this.entries.set(path,parseNativeNote(path,book,this.port.metadata(path),this.sources));this.progress=i+1;if((i+1)%200===0){this.emit();await new Promise<void>(resolve=>setTimeout(resolve,0));}}
  if(generation===this.generation){this.loading=false;this.ready=true;this.emit();}
 }
 private accepts(path:string):boolean {
  return path.endsWith('.md')&&!path.endsWith('.excalidraw.md')&&inside(path,this.book)&&(this.book!=='.'||[this.sources.chapter,this.sources.character,this.sources.world,this.sources.event??'StoryLine'].some(folder=>inSource(path,this.book,folder)));
 }
 note(path:string):NativeNote|undefined{return this.entries.get(path)?.note;}
 label(path:string):string{return (this.labels??=buildNoteLabels(this.data.notes.map(note=>note.path))).get(path)??referenceLabel(path);}
 update(path:string):void {this.threads.update(path);if(!this.listeners.size||!this.book||!this.accepts(path)||this.held?.generation===this.generation&&this.held.paths.has(path))return;this.entries.set(path,parseNativeNote(path,this.book,this.port.metadata(path),this.sources));this.emit();}
 holdUpdates(paths:ReadonlySet<string>):(saved:ReadonlyMap<string,Record<string,unknown>>)=>void {
  const held={generation:this.generation,paths};this.held=held;
  return saved=>{
   if(this.held!==held)return;
   this.held=undefined;
   if(held.generation!==this.generation||!this.listeners.size)return;
   for(const path of paths){
    if(!this.entries.has(path))continue;
    const cached=this.port.metadata(path),committed=saved.get(path);
    const fm=committed&&(!cached||cached['nd-composition-order']!==committed['nd-composition-order'])?committed:cached;
    this.entries.set(path,parseNativeNote(path,this.book,fm,this.sources));
   }
   this.emit();
  };
 }
 remove(path:string,folder=false):void{this.threads.remove(path,folder);let changed=this.entries.delete(path);if(folder)for(const at of this.entries.keys())if(inside(at,path)){this.entries.delete(at);changed=true;}if(changed)this.emit();}
 notify():void{this.emit(false);}
 /** Only invalid cached entries need their diagnostic messages rebuilt. No full vault rescan. */
 relocalize():void{for(const[path,result]of this.entries)if(result.issues.length)this.entries.set(path,parseNativeNote(path,this.book,this.port.metadata(path),this.sources));this.emit();}
 resolvePending():void{this.threads.resolvePending();for(const[path,result]of this.entries)if(result.pending)this.update(path);}
 cancel():void{this.generation++;this.loading=false;this.emit();}
 release():void{this.threads.select("",this.sources);this.generation++;this.ready=false;this.loading=false;this.entries.clear();this.snapshot=undefined;this.labels=undefined;this.onReset?.();if(this.timer!==undefined)clearTimeout(this.timer);this.timer=undefined;}
 get data():{notes:NativeNote[];issues:{path:string;message:string}[]}{
  if(this.snapshot)return this.snapshot;const candidates:NativeNote[]=[],issues:{path:string;message:string}[]=[];
  for(const[path,result]of this.entries){for(const message of result.issues)issues.push({path,message});if(result.pending)issues.push({path,message:t("等待 Obsidian metadata；可稍後重新整理。")});if(result.note){candidates.push(result.note);}}
  const notes=candidates.sort(composition);return this.snapshot={notes,issues};
 }
}
