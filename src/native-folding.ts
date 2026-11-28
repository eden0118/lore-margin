/** Fold only the selected rendered note, never source Markdown or embedded note internals. */
let serial=0;
export function foldHeadings(root:HTMLElement,collapsed:Set<string>,label:(open:boolean,title:string)=>string):void{
 const stack:{level:number;body:HTMLElement}[]=[],occurrences=new Map<string,number>();const present=new Set<string>(),prefix='nd-heading-'+(++serial)+'-';let count=0;
 for(const node of Array.from(root.childNodes)){
  const element=node.nodeType===1?node as HTMLElement:undefined;
  const heading=element&&(/^H[1-6]$/.test(element.tagName)?element:Array.from(element.children).find(child=>/^H[1-6]$/.test(child.tagName)) as HTMLElement|undefined);
  if(heading&&count<256){
   const level=Number(heading.tagName[1]),title=heading.textContent?.trim()||'',occurrence=occurrences.get(title)??0;occurrences.set(title,occurrence+1);const key=title+'\0'+occurrence;present.add(key);
   while(stack.length&&stack.at(-1)!.level>=level)stack.pop();
   const section=root.ownerDocument.createElement('section'),content=root.ownerDocument.createElement('div');section.className='nd-native-fold-section';content.id=prefix+count++;content.hidden=collapsed.has(key);
   const parent=stack.at(-1)?.body??root;parent.append(section);section.append(node,content);
   const toggle=root.ownerDocument.createElement('button');toggle.type='button';toggle.className='clickable-icon nd-native-fold-toggle';toggle.setAttribute('aria-controls',content.id);
   const refresh=()=>{const open=!content.hidden;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',label(open,title));};refresh();
   toggle.addEventListener('click',()=>{content.hidden=!content.hidden;if(content.hidden)collapsed.add(key);else collapsed.delete(key);refresh();});heading.classList.add('nd-native-fold-heading');heading.append(toggle);stack.push({level,body:content});
  }else(stack.at(-1)?.body??root).append(node);
 }
 for(const key of collapsed)if(!present.has(key))collapsed.delete(key);
}
