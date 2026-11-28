import type {RelationGraph} from './native-relations';
export interface GraphState extends Record<string,unknown> {file?:string;options?:Record<string,unknown>}
export interface GraphTarget {key:object;read():GraphState;write(state:GraphState):Promise<void>;discard():void}
export interface GraphHost {targets():GraphTarget[];create():GraphTarget;reveal(target:GraphTarget):Promise<void>}
/** Controls one public localgraph ViewState, without touching its engine or global settings. */
export class NativeGraphSession {
 private target?:GraphTarget;private revision=0;private pending?:()=>Promise<void>;private cancelPending?:()=>void;private running=false;private groups=new WeakMap<object,unknown>();
 constructor(private host:GraphHost){}
 get connected():boolean{return Boolean(this.target&&this.host.targets().some(t=>t.key===this.target!.key));}
 disconnect():void{this.revision++;this.target=undefined;this.cancelPending?.();this.pending=undefined;this.cancelPending=undefined;}
 open(plan:RelationGraph,center:string,color:string):Promise<boolean>{return this.apply(plan,center,color,true);}
 update(plan:RelationGraph,center:string,color:string):Promise<boolean>{return this.apply(plan,center,color,false);}
 private async drain():Promise<void>{if(this.running)return;this.running=true;try{while(this.pending){const job=this.pending;this.pending=undefined;this.cancelPending=undefined;await job();}}finally{this.running=false;}}
 private apply(plan:RelationGraph,center:string,color:string,open:boolean):Promise<boolean>{
  const revision=this.revision;
  const job=async()=>{
   if(revision!==this.revision)return false;
   const existing=this.host.targets();let target=this.target&&existing.find(t=>t.key===this.target!.key);let created=false;
   if(!target){if(!open){this.target=undefined;return false;}target=existing[0];if(!target){target=this.host.create();created=true;}}
   const state=target.read(),previous=this.groups.get(target.key),same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
   const groups=Array.isArray(state.options?.colorGroups)?state.options.colorGroups.filter(group=>previous===undefined||!same(group,previous)):[];
   const group=plan.groupQuery?{query:plan.groupQuery,color:{a:1,rgb:parseInt(color.slice(1),16)}}:undefined;
   if(group)groups.unshift(group);
   try{
    await target.write({...state,file:center,options:{...state.options,search:plan.search,colorGroups:groups,localJumps:1,localBacklinks:true,localForelinks:true,localInterlinks:true}});
    const stored=target.read();if(stored.file!==center||stored.options?.search!==plan.search||!same(stored.options?.colorGroups,groups))throw new Error('Local graph ViewState did not retain filters or groups');
    if(group)this.groups.set(target.key,group);else this.groups.delete(target.key);
    if(revision!==this.revision)return false;
    this.target=target;if(open)await this.host.reveal(target);return true;
   }catch(error){if(this.target?.key===target.key)this.disconnect();if(created)target.discard();throw error;}
  };
  return new Promise<boolean>((resolve,reject)=>{this.cancelPending?.();this.cancelPending=()=>resolve(false);this.pending=async()=>{try{resolve(await job());}catch(error){reject(error);}};void this.drain();});
 }
}
