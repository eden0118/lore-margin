import {t} from './i18n';

export interface PropertyCategory {id:string;name:string}
export interface PropertyDefinition {key:string;label:string;group:string}
export interface CharacterLayout {version:1;groups:PropertyCategory[];properties:PropertyDefinition[]}
export const NON_CARD_PROPERTIES=new Set(['nd-id','nd-type','nd-setting-kind','nd-archived','nd-image','nd-chapter','nd-time-kind','nd-year','nd-month','nd-day','nd-end-year','nd-composition-order','nd-color','nd-label','nd-before','nd-after','nd-continues','nd-causes','nd-same-time','nd-parallel','nd-characters','nd-world-notes','nd-regions','nd-related-notes','nd-map-links']);
export function categoryName(group:PropertyCategory):string{const labels:Record<string,string>={basic:t('基本資料'),relations:t('親屬關係'),affiliations:t('隸屬資料')};return group.name||(Object.hasOwn(labels,group.id)?labels[group.id]!:group.id);}
export function propertyLabel(key:string):string{
 const names:Record<string,string>={'nd-sex':t('性別'),'nd-ao':'AO','nd-level':t('等級'),'nd-location':t('城市／地點'),'nd-role':t('職稱'),'nd-families':t('所屬家族'),'nd-parents':t('父母'),'nd-siblings':t('兄弟姊妹'),'nd-spouses':t('配偶'),'nd-countries':t('國家'),'nd-territories':t('領地'),'nd-organizations':t('組織'),'nd-units':t('隊伍'),'nd-serves':t('服務對象')};
 return names[key]??key.replace(/^nd-/,'');
}
export function defaultCharacterLayout():CharacterLayout{
 const keys={basic:['sex','ao','level','location','role'],relations:['families','parents','siblings','spouses'],affiliations:['countries','territories','organizations','units','serves']};
 return {version:1,groups:Object.keys(keys).map(id=>({id,name:''})),properties:Object.entries(keys).flatMap(([group,fields])=>fields.map(key=>({key:'nd-'+key,label:'',group})))};
}
export function cardPropertyKey(key:string):boolean{
 return key.length>3&&key.length<=83&&key.startsWith('nd-')&&!/\s/u.test(key)&&![':', '[', ']', '{', '}', '#', ',', '"', "'", '`', String.fromCharCode(92), '/', '?'].some(char=>key.includes(char))&&!NON_CARD_PROPERTIES.has(key);
}
export function validateCharacterLayout(raw:unknown):CharacterLayout{
 const fail=():never=>{throw new Error(t('角色卡定義不合法：需有基本資料分類、唯一的 nd- 屬性名稱及有效分類；最多 12 分類、96 屬性。'));};
 if(!raw||typeof raw!=='object')return fail();const data=raw as Record<string,unknown>;
 if(data.version!==1||!Array.isArray(data.groups)||!data.groups.length||data.groups.length>12||!Array.isArray(data.properties)||data.properties.length>96)return fail();
 const ids=new Set<string>();const groups=data.groups.map(item=>{
  if(!item||typeof item!=='object'||typeof item.id!=='string'||!/^[a-z][a-z0-9-]{0,63}$/.test(item.id)||ids.has(item.id)||typeof item.name!=='string'||item.name.trim().length>64)return fail();
  if(!item.name.trim()&&!['basic','relations','affiliations'].includes(item.id))return fail();ids.add(item.id);return {id:item.id,name:item.name.trim()};
 });if(!ids.has('basic'))return fail();
 const seen=new Set<string>();const properties=data.properties.map(item=>{
  if(!item||typeof item!=='object'||typeof item.key!=='string'||!cardPropertyKey(item.key.trim())||seen.has(item.key.trim())||typeof item.label!=='string'||item.label.trim().length>80||typeof item.group!=='string'||!ids.has(item.group))return fail();
  const key=item.key.trim();seen.add(key);return {key,label:item.label.trim(),group:item.group};
 });return {version:1,groups,properties};
}
export function characterLayout(raw:unknown):{layout:CharacterLayout;invalid:boolean}{
 if(raw===undefined)return {layout:defaultCharacterLayout(),invalid:false};
 try{return {layout:validateCharacterLayout(raw),invalid:false};}catch{return {layout:defaultCharacterLayout(),invalid:true};}
}
/** Pure ordering over existing bounded fields; this never interprets values as graph edges. */
export function groupCharacterFields<T extends {key:string}>(fields:T[],layout:CharacterLayout):{category:PropertyCategory;fields:{field:T;label:string}[]}[]{
 const byKey=new Map(fields.map(field=>[field.key,field])),seen=new Set<string>();
 return layout.groups.map(category=>{
  const grouped:{field:T;label:string}[]=[];
  for(const definition of layout.properties){if(definition.group!==category.id)continue;const field=byKey.get(definition.key);if(field){grouped.push({field,label:definition.label||propertyLabel(definition.key)});seen.add(field.key);}}
  if(category.id==='basic')for(const field of fields)if(!layout.properties.some(definition=>definition.key===field.key)&&!seen.has(field.key)){grouped.push({field,label:propertyLabel(field.key)});seen.add(field.key);}
  return {category,fields:grouped};
 }).filter(group=>group.fields.length>0);
}
