import {customProperties,type CustomProperty} from './native-properties';
import {t, languagePreference, type LanguagePreference} from './i18n';
/** Native Markdown metadata contract. No Vault, DOM or plugin persistence. */
export type NoteKind = 'chapter' | 'character' | 'world-setting' | 'event';
export interface SourceFolders {chapter: string; character: string; world: string; event?: string; foreshadowing?:string}
export type SidebarSide = 'left'|'right';
export interface NativePreferences {book: string; writing: string[]; sources: Record<string, SourceFolders>; language?: LanguagePreference; scope?:'vault';characterLayout?:unknown;sidebarSide?:SidebarSide}
export const DEFAULT_SOURCES: SourceFolders = {chapter: 'Chapter', character: 'Character', world: 'Faction', event: 'StoryLine', foreshadowing:'Foreshadowing'};
export const RELATIONS = {get 'nd-before'(){return t("早於");}, get 'nd-after'(){return t("晚於");}, get 'nd-continues'(){return t("延續");}, get 'nd-causes'(){return t("導致");}, get 'nd-same-time'(){return t("同時");}, get 'nd-parallel'(){return t("並行");}} as const;
export const CHARACTER_RELATIONS = {get 'nd-families'(){return t("家族");},get 'nd-countries'(){return t("國家");},get 'nd-territories'(){return t("領地");},get 'nd-organizations'(){return t("組織");},get 'nd-units'(){return t("隊伍");},get 'nd-serves'(){return t("服務對象");},get 'nd-spouses'(){return t("配偶");},get 'nd-parents'(){return t("父母");},get 'nd-siblings'(){return t("兄弟姊妹");}} as const;
export const LINK_FIELDS = ['nd-characters', 'nd-world-notes', 'nd-regions', 'nd-related-notes', 'nd-map-links', ...Object.keys(RELATIONS), ...Object.keys(CHARACTER_RELATIONS)] as const;
export const RESERVED_PROPERTIES:ReadonlySet<string>=new Set([...LINK_FIELDS,'nd-id','nd-type','nd-location','nd-role','nd-setting-kind','nd-archived','nd-image','nd-chapter','nd-time-kind','nd-year','nd-month','nd-day','nd-end-year','nd-composition-order','nd-color','nd-label']);
export interface NativeNote {path: string; title: string; kind: NoteKind; id: string; tagged: boolean; familiesDeclared?: boolean; settingKind: string; archived: boolean; links: Record<string, string[]>; chapter: string; timeKind: string; year: number | null; month: number | null; day: number | null; end: number | null; order: number | null; color: string; label: string; location?:string[]; role?:string[];customProperties?:CustomProperty[];customLimited?:boolean;unitSummary?:UnitSummary;portrait?:{link?:string}}
export interface UnitSummary {info:string;leaders:string[];limited:boolean}
export interface NoteResult {note?: NativeNote; issues: string[]; pending?: boolean}
export function inside(path:string,folder:string):boolean {return folder==='.'?!path.startsWith('/')&&!path.includes('\\')&&!/^[a-zA-Z]+:/.test(path)&&path.split('/').every(part=>Boolean(part)&&part!=='.'&&part!=='..'):path.startsWith(folder+'/');}
export function scopedPath(book:string,folder:string):string{return book==='.'?(folder==='.'?'':folder):(folder==='.'?book:book+'/'+folder);}
export function sourceFolder(input: string): string {
 const value=input.trim().replace(/\\/g,'/').replace(/\/+$/,'');
 if(value==='.')return value;
 if(!value||value.startsWith('/')||value.split('/').some(s=>!s||s==='.'||s==='..'||s.startsWith('.'))||/[\u0000-\u001f:*?"<>|#\[\]]/.test(value))throw new Error(t("來源須為作品內相對資料夾，例如 Chapter；根目錄請填 .。"));return value;
}
export function inSource(path: string, book: string, folder: string): boolean {
 if(folder==='.')return inside(path,book)&&!(book==='.'?path:path.slice(book.length+1)).includes('/');return inside(path,scopedPath(book,folder));
}
export function wikilink(value: unknown): value is string {return typeof value==='string'&&/^\[\[[^\[\]\n]+\]\]$/.test(value)&&!value.includes('://')&&!/^\[\[\//.test(value);}
export function linkText(value: string): string {return value.slice(2,-2).split('|')[0]??'';}
/** Display text is independent from the unambiguous link target. */
export function referenceLabel(value:string):string {
 const raw=value.startsWith('[[')?value.slice(2,-2):value,separator=raw.indexOf('|');
 if(separator>=0&&raw.slice(separator+1).trim())return raw.slice(separator+1);
 return raw.split('|')[0]!.split('/').at(-1)!.replace(/\.md(?=#|$)/,'');
}
export function buildNoteLabels(paths:readonly string[]):ReadonlyMap<string,string>{
 const labels=new Map<string,string>(),groups=new Map<string,string[]>();
 for(const path of paths){const label=referenceLabel(path);labels.set(path,label);const group=groups.get(label);if(group)group.push(path);else groups.set(label,[path]);}
 for(const group of groups.values()){
  if(group.length<2)continue;
  const counts=new Map<string,number>(),suffixes=(path:string)=>{
   const parts=path.replace(/\.md$/,'').split('/'),out:string[]=[];let suffix=parts.pop()!;
   while(parts.length){suffix=parts.pop()+'/'+suffix;out.push(suffix);}
   return out;
  };
  const expanded=group.map(path=>({path,labels:suffixes(path)}));
  for(const {labels} of expanded)for(const label of labels)counts.set(label,(counts.get(label)??0)+1);
  for(const {path,labels:choices} of expanded)labels.set(path,choices.find(choice=>counts.get(choice)===1)??path);
 }
 return labels;
}
export function serviceTarget(note:NativeNote|undefined):boolean {return note?.kind==='character'||note?.kind==='world-setting'&&note.settingKind==='family';}
export function worldSettingCategory(kind:string|undefined):'polity'|'territory'|'family'|'organization'|'unit'|'other'{
 switch(kind){case 'country':case 'polity':return 'polity';case 'territory':case 'family':case 'organization':case 'unit':return kind;default:return 'other';}
}
export function parseNativeNote(path: string, book: string, fm: Record<string, unknown> | null, sources: SourceFolders=DEFAULT_SOURCES): NoteResult {
 const issues:string[]=[];if(!inside(path,book)||!path.endsWith('.md')||path.endsWith('.excalidraw.md'))return {issues};
 if(fm===null)return {issues,pending:true};
 const folderKind:NoteKind|undefined=inSource(path,book,sources.chapter)?'chapter':inSource(path,book,sources.character)?'character':inSource(path,book,sources.world)?'world-setting':undefined;
 const explicit=fm['nd-type'];if(explicit!==undefined&&(typeof explicit!=='string'||!['chapter','character','world-setting','event'].includes(explicit)))return {issues:[t("nd-type 未知或型別錯誤，請開原文檢查。")]};
 const tagged=explicit!==undefined;const kind=tagged?explicit as NoteKind:folderKind;if(!kind)return {issues};
 const ownSource=kind==='chapter'?sources.chapter:kind==='character'?sources.character:kind==='world-setting'?sources.world:null;
 if(tagged&&(ownSource!==null?!inSource(path,book,ownSource):[sources.chapter,sources.character,sources.world].some(folder=>folder!=='.'&&inSource(path,book,folder))))issues.push(t("nd-type 與來源資料夾衝突。"));
 const id=path;
 const list:Record<string,string[]>={};for(const name of LINK_FIELDS){const v=fm[name];if(v===undefined||v===null){list[name]=[];continue;}if(!Array.isArray(v)||!v.every(wikilink)){issues.push(t("{0} 須是加引號的 [[筆記]] 連結清單。", [name]));list[name]=[];}else list[name]=[...v];}
 const number=(name:string,positive=false)=>{const v=fm[name];if(v===undefined||v===null)return null;if(typeof v!=='number'||!Number.isSafeInteger(v)||(positive&&v<1)){issues.push(t("{0} 須是{1}整數，未知請省略或 null。", [name, (positive?t("正"):'')]));return null;}return v;};
 const year=number('nd-year'),month=number('nd-month',true),day=number('nd-day',true),end=number('nd-end-year'),order=number('nd-composition-order');
 if(month!==null&&year===null)issues.push(t("有月份時必須先有年份。"));if(day!==null&&month===null)issues.push(t("有日期時必須先有月份。"));if(order!==null&&order<0)issues.push(t("構想排序不可為負數。"));
 const timeKind=fm['nd-time-kind']??'point';if(typeof timeKind!=='string'||!['point','period','approx'].includes(timeKind))issues.push(t("nd-time-kind 僅接受 point、period、approx。"));
 if(end!==null&&(timeKind!=='period'||(year!==null&&end<year)))issues.push(t("結束年只用於 period，且不可早於開始年。"));
 const chapter=fm['nd-chapter'];if(chapter!==undefined&&chapter!==null&&!wikilink(chapter))issues.push(t("nd-chapter 須為單一 [[章節]] 連結。"));
 const color=fm['nd-color'];if(color!==undefined&&color!==null&&(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)))issues.push(t("nd-color 須為加引號的六位 HEX。"));
 if(fm['nd-label']!==undefined&&fm['nd-label']!==null&&typeof fm['nd-label']!=='string')issues.push(t("nd-label 須為文字。"));
 if(fm['nd-archived']!==undefined&&typeof fm['nd-archived']!=='boolean')issues.push(t("nd-archived 須為 true 或 false。"));
 const image=fm['nd-image'];
 const validImage=wikilink(image);
 const hasImage=image!==undefined&&image!==null&&image!=='';
 if(kind!=='character'&&hasImage&&!validImage)issues.push(t("nd-image 須為附件內部連結。"));
 if(fm['nd-setting-kind']!==undefined&&typeof fm['nd-setting-kind']!=='string')issues.push(t("nd-setting-kind 須為文字。"));
 const textList=(field:string):string[]=>{const value=fm[field];if(value===undefined||value===null)return [];if(typeof value==='string')return value.trim()?[value]:[];if(Array.isArray(value)&&value.every(item=>typeof item==='string'))return value.filter(item=>item.trim());issues.push(t('{0} 須為文字清單，不使用數字或物件。',[field]));return [];};
 const location=textList('nd-location'),role=textList('nd-role');
 const custom=customProperties(fm,RESERVED_PROPERTIES);
 if((list['nd-serves']?.length??0)>0&&kind!=='character')issues.push(t("nd-serves 僅供人物記錄服務對象。"));
 if(issues.length)return {issues};
 const unitInfo=fm['nd-info'],unitLeaders=fm['nd-leaders'];
 const unitSummary:UnitSummary|undefined=kind==='world-setting'&&fm['nd-setting-kind']==='unit'?{
  info:typeof unitInfo==='string'?unitInfo.trim().slice(0,512):'',
  leaders:Array.isArray(unitLeaders)?unitLeaders.slice(0,16).filter(wikilink):[],
  limited:typeof unitInfo==='string'&&unitInfo.trim().length>512||Array.isArray(unitLeaders)&&unitLeaders.length>16
 }:undefined;
 const portrait=kind==='character'&&hasImage?(validImage&&image.length<=512?{link:image}:{}):undefined;
 if(portrait&&!portrait.link)issues.push(t("nd-image 須為附件內部連結。"));
 return {issues,note:{location,role,portrait,unitSummary,customProperties:custom.fields,customLimited:custom.limited,path,title:path.split('/').at(-1)!.replace(/\.md$/,''),kind,id,tagged,familiesDeclared:Object.hasOwn(fm,'nd-families'),settingKind:typeof fm['nd-setting-kind']==='string'?fm['nd-setting-kind']:'',archived:fm['nd-archived']===true,links:list,chapter:typeof chapter==='string'?chapter:'',timeKind:String(timeKind),year,month,day,end,order,color:typeof color==='string'?color:'',label:typeof fm['nd-label']==='string'?fm['nd-label']:''}};
}
export function composition(a:NativeNote,b:NativeNote):number {return (a.order??Infinity)-(b.order??Infinity)||a.path.localeCompare(b.path,'zh-Hant',{numeric:true});}
export function eventTime(note:NativeNote):string {if(note.year===null)return t("日期未定");return t("{0}{1} 年{2}{3}{4}", [(note.timeKind==='approx'?t("約 "):''), note.year, (note.month===null?'':t(" {0} 月", [note.month])), (note.day===null?'':t(" {0} 日", [note.day])), (note.timeKind==='period'?' — '+(note.end===null?t("結束未定"):t("{0} 年", [note.end])):'')]);}
export function loadNativePreferences(value:unknown):NativePreferences {
 const prefs:NativePreferences={book:'',writing:[],sources:{}};if(!value||typeof value!=='object')return {...prefs,scope:'vault'};
 const raw=value as Record<string,unknown>;if(Object.hasOwn(raw,'characterLayout'))prefs.characterLayout=raw.characterLayout;if(raw.scope==='vault')prefs.scope='vault';if(raw.language!==undefined)prefs.language=languagePreference(raw.language);if(typeof raw.book==='string')prefs.book=raw.book;if(Array.isArray(raw.writing))prefs.writing=raw.writing.filter((s):s is string=>typeof s==='string');
 if(raw.sidebarSide==='left'||raw.sidebarSide==='right')prefs.sidebarSide=raw.sidebarSide;
 if(raw.sources&&typeof raw.sources==='object')for(const [book,source]of Object.entries(raw.sources)){try{if(!source||typeof source!=='object')continue;const s=source as Record<string,unknown>;prefs.sources[book]={chapter:sourceFolder(String(s.chapter??'Chapter')),character:sourceFolder(String(s.character??'Character')),world:sourceFolder(String(s.world??'Faction')),...(s.event!==undefined?{event:sourceFolder(String(s.event))}:{})};
 if(typeof s.foreshadowing==='string')prefs.sources[book]!.foreshadowing=sourceFolder(s.foreshadowing);
 }catch{/* Invalid preferences do not change notes. */}}return prefs;
}
export function diagnoseReferences(notes:NativeNote[],resolve:(value:string,source:string,kind?:NoteKind|'map')=>{path?:string;error?:string}):{path:string;message:string}[]{
 const issues:{path:string;message:string}[]=[],byPath=new Map(notes.map(n=>[n.path,n])),events=new Map(notes.filter(n=>n.kind==='event').map(n=>[n.path,n])),edges=new Map<string,string[]>();
 for(const note of notes){const references=Object.entries(note.links).flatMap(([field,values])=>values.map(value=>({field,value})));if(note.chapter)references.push({field:'nd-chapter',value:note.chapter});
  for(const {field,value}of references){const kind:NoteKind|'map'|undefined=field==='nd-characters'||['nd-spouses','nd-parents','nd-siblings'].includes(field)?'character':field==='nd-world-notes'||field==='nd-regions'||['nd-families','nd-countries','nd-territories','nd-organizations','nd-units'].includes(field)?'world-setting':field==='nd-chapter'?'chapter':field==='nd-map-links'?'map':Object.hasOwn(RELATIONS,field)?'event':undefined;const ref=resolve(value,note.path,kind);if(ref.error||!ref.path){issues.push({path:note.path,message:field+' '+value+'：'+(ref.error??t("找不到目標"))});continue;}
   if(field==='nd-units'&&byPath.get(ref.path)?.settingKind!=='unit'){issues.push({path:note.path,message:t('隊伍連結須指向 unit 設定筆記。')});continue;}
   if(field==='nd-serves'&&!serviceTarget(byPath.get(ref.path))){issues.push({path:note.path,message:t("服務對象須為同作品的人物或家族；隊伍成員請使用 nd-units。")});continue;}
   if(['nd-spouses','nd-parents','nd-siblings','nd-serves','nd-units'].includes(field)&&ref.path===note.path){issues.push({path:note.path,message:t("{0} 不可引用自己。", [field])});continue;}
   if(!Object.hasOwn(RELATIONS,field))continue;if(ref.path===note.path){issues.push({path:note.path,message:t("{0} 不可引用自己。", [field])});continue;}
   const other=events.get(ref.path);if(!other)continue;const from=['nd-after','nd-continues'].includes(field)?other:note,to=from===note?other:note;
   if(['nd-before','nd-after','nd-causes','nd-continues'].includes(field)){edges.set(from.path,[...(edges.get(from.path)??[]),to.path]);if(from.year!==null&&to.year!==null&&from.year>to.year)issues.push({path:note.path,message:t("明確年份與 {0} 衝突，請核對原文。", [field])});}
   if(field==='nd-same-time'&&note.year!==null&&other.year!==null&&note.year!==other.year)issues.push({path:note.path,message:t("同時關係的已知年份不同。")});
  }
 }
 // Kahn's algorithm bounds cycle detection without recursive stack growth.
 const degree=new Map<string,number>([...events.keys()].map(path=>[path,0]));for(const targets of edges.values())for(const target of targets)degree.set(target,(degree.get(target)??0)+1);
 const queue=[...degree].filter(([,n])=>!n).map(([path])=>path);for(let i=0;i<queue.length;i++)for(const target of edges.get(queue[i]!)??[]){const remaining=degree.get(target)!-1;degree.set(target,remaining);if(!remaining)queue.push(target);}
 for(const[path,n]of degree)if(n>0)issues.push({path,message:t("先後關係有循環或依賴循環；不自動修正。")});return issues;
}

export function matchesKind(note:NativeNote,kind:NoteKind,book:string,sources:SourceFolders):boolean {if(note.kind===kind)return true;if(note.tagged||kind==='event')return false;return inSource(note.path,book,kind==='chapter'?sources.chapter:kind==='character'?sources.character:sources.world);}

/** A viewing choice never replaces the chapter's multi-value Properties. */
export function contextReferences(note:NativeNote,kind:'character'|'world-setting'):{values:string[];legacy:boolean}{
 if(kind==='character')return {values:note.links['nd-characters']??[],legacy:false};
 if(note.kind==='chapter'&&note.familiesDeclared)return {values:note.links['nd-families']??[],legacy:false};
 return {values:note.links['nd-world-notes']??[],legacy:note.kind==='chapter'};
}
