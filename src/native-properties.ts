/** A bounded display projection; author metadata remains owned by Obsidian. */
export interface CustomProperty {name:string;values:string[]}
export function customProperties(metadata:Record<string,unknown>,reserved:ReadonlySet<string>):{fields:CustomProperty[];limited:boolean}{
 const fields:CustomProperty[]=[];let checked=0,remaining=8192,limited=false;
 for(const name in metadata){
  if(!Object.hasOwn(metadata,name))continue;
  if(++checked>128){limited=true;break;}
  if(!name.startsWith('nd-')||reserved.has(name))continue;
  if(fields.length>=24||remaining<=0){limited=true;break;}
  const raw=metadata[name];if(raw===undefined||raw===null)continue;
  const label=name.slice(3,83);if(name.length>83)limited=true;if(remaining<=label.length){limited=true;break;}remaining-=label.length;
  const input=Array.isArray(raw)?raw:[raw],values:string[]=[];
  if(input.length>16)limited=true;
  for(const value of input.slice(0,16)){
   if(!['string','number','boolean'].includes(typeof value)||typeof value==='number'&&!Number.isFinite(value)){limited=true;continue;}
   const text=String(value),shown=text.slice(0,Math.min(512,remaining));if(shown!==text)limited=true;
   if(shown){values.push(shown);remaining-=shown.length;}if(!remaining)break;
  }
  if(values.length)fields.push({name:label,values});
 }
 return {fields,limited};
}
