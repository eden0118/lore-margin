/** Browser-only public API adapter for the shared editor. Never imported by the plugin. */
interface TextOptions {inputEl:HTMLInputElement;setValue(value:string):TextOptions;setPlaceholder(value:string):TextOptions;onChange(fn:(value:string)=>void):TextOptions}
interface DropdownOptions {selectEl:HTMLSelectElement;addOption(value:string,label:string):DropdownOptions;setValue(value:string):DropdownOptions;onChange(fn:(value:string)=>void):DropdownOptions}
export class Setting {
 private info=document.createElement('div');private control=document.createElement('div');
 constructor(host:HTMLElement){const row=document.createElement('div');row.className='wireframe-setting-item';this.info.className='wireframe-setting-info';this.control.className='wireframe-setting-control';row.append(this.info,this.control);host.append(row);}
 setName(name:string):this{const text=document.createElement('div');text.textContent=name;this.info.append(text);return this;}
 setDesc(description:string):this{const text=document.createElement('small');text.textContent=description;this.info.append(text);return this;}
 addText(build:(input:TextOptions)=>void):this{const input=document.createElement('input');input.type='text';this.control.append(input);const api:TextOptions={inputEl:input,setValue(value){input.value=value;return api;},setPlaceholder(value){input.placeholder=value;return api;},onChange(fn){input.addEventListener('input',()=>fn(input.value));return api;}};build(api);return this;}
 addDropdown(build:(dropdown:DropdownOptions)=>void):this{const select=document.createElement('select');this.control.append(select);const api:DropdownOptions={selectEl:select,addOption(value,label){select.add(new Option(label,value));return api;},setValue(value){select.value=value;return api;},onChange(fn){select.addEventListener('change',()=>fn(select.value));return api;}};build(api);return this;}
}
export abstract class FuzzySuggestModal<T> {
 inputEl=document.createElement('input');limit=60;emptyStateText='';private dialog=document.createElement('dialog');
 constructor(_app:unknown){}
 setPlaceholder(value:string):void{this.inputEl.placeholder=value;}
 abstract getItems():T[];abstract getItemText(item:T):string;abstract onChooseItem(item:T):void;
 open():void{
  const label=this.inputEl.getAttribute('aria-label')??this.inputEl.placeholder;this.dialog.setAttribute('aria-label',label);this.inputEl.type='text';this.inputEl.autofocus=true;
  const results=document.createElement('div');results.className='note-lookup-results host-action-list';
  const refresh=()=>{results.replaceChildren();const query=this.inputEl.value.toLocaleLowerCase(),items=this.getItems().filter(item=>this.getItemText(item).toLocaleLowerCase().includes(query)).slice(0,this.limit);for(const item of items){const choice=document.createElement('button');choice.type='button';choice.textContent=this.getItemText(item);choice.addEventListener('click',()=>{this.close();this.onChooseItem(item);});results.append(choice);}if(!items.length)results.textContent=this.emptyStateText;};
  this.inputEl.addEventListener('input',refresh);this.inputEl.addEventListener('keydown',event=>{if(event.isComposing)return;if(event.key==='Enter'){event.preventDefault();results.querySelector('button')?.click();}else if(event.key==='ArrowDown'){event.preventDefault();results.querySelector('button')?.focus();}});
  const heading=document.createElement('h1');heading.textContent=label;this.dialog.append(heading,this.inputEl,results);this.dialog.addEventListener('close',()=>this.dialog.remove(),{once:true});document.body.append(this.dialog);refresh();this.dialog.showModal();
 }
 close():void{if(this.dialog.open)this.dialog.close();else this.dialog.remove();}
}
