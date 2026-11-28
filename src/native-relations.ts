import {t} from './i18n';
import {CHARACTER_RELATIONS, inside, serviceTarget, type NativeNote} from './native-model';
export type ResolveRelation=(value:string,source:string)=>{path?:string;subpath?:string;error?:string};
export interface RelationRow {field?:string;label:string;value:string;source:string;target?:string;subpath?:string;error?:string;reverse:boolean}
export function relationRows(note:NativeNote,notes:NativeNote[],resolve:ResolveRelation):RelationRow[]{
 const rows:RelationRow[]=[],byPath=new Map(notes.map(n=>[n.path,n]));
 for(const [key,label]of Object.entries(CHARACTER_RELATIONS))for(const value of note.links[key]??[]){const target=resolve(value,note.path),resolved=target.path?byPath.get(target.path):undefined,kind=['nd-families','nd-countries','nd-territories','nd-organizations','nd-units'].includes(key)?'world-setting':'character',error=target.error||(key==='nd-units'&&resolved?.settingKind!=='unit'?t("關係目標類型不符，請檢查原生屬性。"):undefined)||((key==='nd-serves'?(!serviceTarget(resolved)||target.path===note.path):resolved?.tagged&&resolved.kind!==kind)?t("關係目標類型不符，請檢查原生屬性。"):undefined);rows.push({field:key,label,value,source:note.path,target:error?undefined:target.path,subpath:target.subpath,error,reverse:false});}
 const seen=new Set(rows.map(row=>row.label+'\0'+row.target));
 for(const other of notes){if(other.path===note.path)continue;for(const [field,label]of [['nd-parents',t("子女")],['nd-spouses',t("配偶")],['nd-siblings',t("兄弟姊妹")],['nd-families',t("家族成員")],['nd-countries',t("國家成員")],['nd-territories',t("領地成員")],['nd-organizations',t("組織成員")],['nd-units',t("隊伍成員")],['nd-serves',t("效力人物")]] as const){
  if(['nd-families','nd-serves'].includes(field)&&other.kind!=='character')continue;
  if(field==='nd-serves'&&!serviceTarget(note))continue;
  for(const value of other.links[field]??[]){if(resolve(value,other.path).path!==note.path)continue;
   const key=label+'\0'+other.path;if(seen.has(key))continue;seen.add(key);
   rows.push({label,value:'[['+other.path+']]',source:other.path,target:other.path,reverse:true});
  }
 }}return rows;
}
export function familyNotes(notes:NativeNote[],resolve:ResolveRelation):NativeNote[]{
 const paths=new Set(notes.filter(n=>n.kind==='world-setting'&&n.settingKind==='family').map(n=>n.path));
 for(const note of notes.filter(n=>n.kind==='character'&&!n.archived))for(const value of note.links['nd-families']??[]){const path=resolve(value,note.path).path;if(path)paths.add(path);}
 return notes.filter(n=>n.kind==='world-setting'&&(!n.settingKind||n.settingKind==='family')&&!n.archived&&paths.has(n.path)).sort((a,b)=>a.title.localeCompare(b.title,'zh-Hant',{numeric:true}));
}
/** Membership is directional character YAML, not a matching surname or a service relationship. */
export function familyMemberNotes(notes:NativeNote[],family:string,resolve:ResolveRelation):NativeNote[]{
 return notes.filter(n=>n.kind==='character'&&!n.archived&&(n.links['nd-families']??[]).some(value=>resolve(value,n.path).path===family)).sort((a,b)=>a.title.localeCompare(b.title,'zh-Hant',{numeric:true}));
}
export function pathSearch(paths:string[]):string {const escape=(s:string)=>s.replace(/[.*+?^${}()|[\]\\/]/g,'\\$&');return 'path:/^(?:'+paths.map(escape).join('|')+')$/';}
export interface RelationGraph {paths:string[];total:number;truncated:number;familyMembers:string[];search:string;groupQuery:string;familyFocus?:boolean}
export function relationshipGraph(notes:NativeNote[],book:string,center:string,family:string,resolve:ResolveRelation,limit=300):RelationGraph{
 const allowed=new Map(notes.filter(n=>inside(n.path,book)&&!n.archived&&(n.kind==='character'||n.kind==='world-setting')).map(n=>[n.path,n]));if(!allowed.has(center))throw new Error(t("請選擇目前作品中的角色或世界觀筆記作圖譜中心。"));
 if(family&&!familyNotes([...allowed.values()],resolve).some(n=>n.path===family))throw new Error(t("家族不屬於目前作品或已封存。"));
 if(family){
  const members=familyMemberNotes([...allowed.values()],family,resolve),all=[family,...members.map(n=>n.path)],paths=all.slice(0,limit);
  return {paths,total:all.length,truncated:Math.max(0,all.length-limit),familyMembers:paths,search:pathSearch(paths),groupQuery:pathSearch(paths),familyFocus:true};
 }
 const edges=new Map<string,Set<string>>();const join=(a:string,b:string)=>{if(a===b||!allowed.has(b))return;if(!edges.has(a))edges.set(a,new Set());if(!edges.has(b))edges.set(b,new Set());edges.get(a)!.add(b);edges.get(b)!.add(a);};
 const members=new Set<string>(family?[family]:[]);
 for(const note of allowed.values())for(const field of [...Object.keys(CHARACTER_RELATIONS),'nd-related-notes'])for(const value of note.links[field]??[]){const path=resolve(value,note.path).path;if(!path)continue;if(field==='nd-serves'&&(note.kind!=='character'||!serviceTarget(allowed.get(path))))continue;join(note.path,path);if(family&&field==='nd-families'&&path===family)members.add(note.path);}
 const result=new Set<string>([center]);let frontier=[center];for(let level=0;level<1;level++){const next:string[]=[];for(const path of frontier)for(const target of edges.get(path)??[]){if(result.has(target))continue;result.add(target);next.push(target);}frontier=next;}
 const paths=[...result].slice(0,limit),visible=new Set(paths),familyMembers=[...members].filter(path=>visible.has(path));
 return {paths,total:result.size,truncated:Math.max(0,result.size-limit),familyMembers,search:pathSearch(paths),groupQuery:familyMembers.length?pathSearch(familyMembers):''};
}
