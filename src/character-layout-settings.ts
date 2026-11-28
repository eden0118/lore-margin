import {FuzzySuggestModal, Setting, type App} from 'obsidian';
import {t} from './i18n';
import {categoryName,characterLayout,defaultCharacterLayout,propertyLabel,cardPropertyKey,validateCharacterLayout,type CharacterLayout} from './character-layout';
import {type NativeVault} from './native-vault';
import {button,element} from './workspace';

class PropertyPicker extends FuzzySuggestModal<string>{
 constructor(app:App,private keys:string[],private choose:(key:string)=>void){super(app);this.limit=60;this.setPlaceholder(t('搜尋 YAML 屬性名稱'));this.inputEl.setAttribute('aria-label',t('搜尋 YAML 屬性名稱'));this.emptyStateText=t('沒有符合的屬性。');}
 getItems():string[]{return this.keys;}
 getItemText(key:string):string{return key+' '+propertyLabel(key);}
 onChooseItem(key:string):void{this.choose(key);}
}

/** An explicit-save draft; editing definitions never edits author notes. */
export class CharacterLayoutEditor {
 private draft:CharacterLayout;private invalid:boolean;private root=element('form','nd-character-layout-settings');private busy=false;private picker?:PropertyPicker;private revision=0;
 constructor(private service:NativeVault){const result=characterLayout(service.prefs.characterLayout);this.draft=result.layout;this.invalid=result.invalid;}
 close():void{this.revision++;this.picker?.close();}
 mount(host:HTMLElement):void{host.append(this.root);if(!this.busy)this.draw();}
 private redraw(focus?:string):void{this.revision++;this.picker?.close();this.draw();if(focus)this.root.querySelector<HTMLElement>(focus)?.focus();}
 private draw():void{
  const host=this.root;host.replaceChildren();host.setAttribute('aria-label',t('角色卡屬性與分類'));
  host.append(element('h3','',t('角色卡屬性與分類')),element('p','nd-native-muted',t('定義側欄的名稱、分類與順序；值與型別仍在角色筆記的原生 Properties 編輯，不會改寫 YAML。')));
  if(this.invalid)host.append(element('p','nd-native-warning',t('已儲存的分類設定無法辨識，目前使用預設顯示；按儲存才會替換設定。')));
  host.append(element('p','nd-native-muted',t('先新增分類，再新增屬性定義並指定分類，最後儲存。角色筆記有填值時，側欄才會顯示該屬性。')));
  const controls=element('fieldset');controls.append(element('legend','',t('分類與屬性定義')));host.append(controls);const actions=element('div','nd-native-actions');controls.append(actions);
  const refreshNames=()=>{for(const option of host.querySelectorAll<HTMLOptionElement>('option')){const group=this.draft.groups.find(g=>g.id===option.value);if(group)option.textContent=categoryName(group);}};
  for(const [groupIndex,group]of this.draft.groups.entries()){
   const section=element('section','nd-character-layout-group'),heading=element('h4','',categoryName(group));section.dataset.categoryId=group.id;section.append(heading);controls.append(section);
   new Setting(section).setName(t('分類名稱')).setDesc(group.id==='basic'?t('未分類的屬性會放在此分類；可改名但不能刪除。'):t('空白內建名稱會跟隨介面語言。')).addText(text=>{text.setValue(group.name).setPlaceholder(categoryName(group));text.inputEl.maxLength=64;text.inputEl.setAttribute('aria-label',t('分類名稱 {0}',[groupIndex+1]));text.onChange(value=>{group.name=value;heading.textContent=categoryName(group);refreshNames();});});
   const moves=element('div','nd-native-actions');
   const up=button(t('分類上移'),()=>{this.draft.groups.splice(groupIndex,1);this.draft.groups.splice(groupIndex-1,0,group);this.redraw('[data-category-id="'+group.id+'"] input');}),down=button(t('分類下移'),()=>{this.draft.groups.splice(groupIndex,1);this.draft.groups.splice(groupIndex+1,0,group);this.redraw('[data-category-id="'+group.id+'"] input');});up.disabled=groupIndex===0;down.disabled=groupIndex===this.draft.groups.length-1;moves.append(up,down);
   const remove=button(t('刪除分類'),()=>{this.draft.groups.splice(groupIndex,1);for(const property of this.draft.properties)if(property.group===group.id)property.group='basic';this.redraw();});remove.disabled=group.id==='basic';moves.append(remove);section.append(moves);
   const properties=this.draft.properties.filter(property=>property.group===group.id);
   for(const [index,property]of properties.entries()){
    const absolute=this.draft.properties.indexOf(property),details=element('details','nd-character-property-definition'),summary=element('summary','',(property.label||propertyLabel(property.key))+' · '+property.key);details.dataset.propertyIndex=String(absolute);details.append(summary);section.append(details);
    const updateSummary=()=>{summary.textContent=(property.label||propertyLabel(property.key))+' · '+property.key;};
    new Setting(details).setName(t('YAML 屬性名稱')).setDesc(t('使用完整 nd- 名稱；更名只改定義，不會重新命名筆記內的屬性。')).addText(text=>{text.setValue(property.key).setPlaceholder('nd-example');text.inputEl.maxLength=83;text.inputEl.spellcheck=false;text.inputEl.setAttribute('aria-label',t('YAML 屬性名稱 {0}',[absolute+1]));text.onChange(value=>{property.key=value;updateSummary();});});
    new Setting(details).setName(t('顯示名稱')).setDesc(t('留空使用預設名稱；自訂文字不隨介面語言翻譯。')).addText(text=>{text.setValue(property.label).setPlaceholder(propertyLabel(property.key));text.inputEl.maxLength=80;text.inputEl.setAttribute('aria-label',t('顯示名稱 {0}',[absolute+1]));text.onChange(value=>{property.label=value;updateSummary();});});
    new Setting(details).setName(t('所屬分類')).addDropdown(dropdown=>{for(const target of this.draft.groups)dropdown.addOption(target.id,categoryName(target));dropdown.setValue(property.group);dropdown.selectEl.setAttribute('aria-label',t('所屬分類 {0}',[absolute+1]));dropdown.onChange(value=>{property.group=value;this.redraw();});});
    if(property.key==='nd-serves'||property.key==='nd-units')details.append(element('p','nd-native-muted',t(property.key==='nd-serves'?'服務對象只填家族或個人：莊園僕人服務家族，貼身侍女服務個人；不表示隊伍成員。':'隊伍表示角色編制上所屬的單位；與服務哪個家族或個人分開。')));
    const actions=element('div','nd-native-actions');
    const move=(offset:number)=>{const other=properties[index+offset]!,at=this.draft.properties.indexOf(other);[this.draft.properties[absolute],this.draft.properties[at]]=[other,property];this.redraw();};
    const previous=button(t('屬性上移'),()=>move(-1)),next=button(t('屬性下移'),()=>move(1));previous.disabled=index===0;next.disabled=index===properties.length-1;
    actions.append(previous,next,button(t('刪除定義'),()=>{this.draft.properties.splice(absolute,1);this.redraw();}));details.append(actions);
   }
  }
  const addProperty=(key='nd-')=>{if(this.draft.properties.length>=96)return;this.draft.properties.push({key,label:'',group:'basic'});this.redraw();const details=host.querySelector<HTMLDetailsElement>('details[data-property-index="'+(this.draft.properties.length-1)+'"]');if(details){details.open=true;details.querySelector('input')?.focus();}};
  const addGroup=button(t('新增分類'),()=>{const id='group-'+Date.now().toString(36);this.draft.groups.push({id,name:t('新分類')});this.redraw();});addGroup.disabled=this.draft.groups.length>=12;
  const add=button(t('新增屬性定義'),()=>addProperty());add.disabled=this.draft.properties.length>=96;
  const existing=button(t('加入既有屬性'),()=>{
   const revision=this.revision;void this.service.ensure().then(()=>{
    if(revision!==this.revision||!this.root.isConnected||this.busy)return;
    const keys=new Set(defaultCharacterLayout().properties.map(p=>p.key));for(const note of this.service.index.data.notes){if(note.kind!=='character')continue;for(const field of note.customProperties??[]){const key='nd-'+field.name;if(cardPropertyKey(key)&&keys.size<128)keys.add(key);}}
    const available=[...keys].filter(key=>!this.draft.properties.some(property=>property.key===key));
    this.picker?.close();this.picker=new PropertyPicker(this.service.app,available,key=>{if(revision===this.revision&&this.root.isConnected&&!this.busy)addProperty(key);});this.picker.open();
   }).catch(error=>{feedback.setAttribute('role','alert');feedback.textContent=String(error);feedback.focus();});
  });existing.disabled=this.draft.properties.length>=96;
  actions.append(addGroup,add,existing,button(t('恢復預設草稿'),()=>{this.draft=defaultCharacterLayout();this.redraw();}),button(t('放棄變更'),()=>{const current=characterLayout(this.service.prefs.characterLayout);this.draft=current.layout;this.invalid=current.invalid;this.redraw();}));
  const feedback=element('p','nd-character-layout-feedback');feedback.tabIndex=-1;host.append(feedback);
  const save=element('button','mod-cta',t('儲存角色卡設定'));save.type='submit';host.append(save);
  host.onsubmit=event=>{event.preventDefault();if(this.busy)return;let layout:CharacterLayout;
   try{layout=validateCharacterLayout(this.draft);}catch(error){feedback.setAttribute('role','alert');feedback.textContent=String(error);feedback.focus();return;}
   this.busy=true;controls.disabled=true;save.disabled=true;feedback.removeAttribute('role');feedback.textContent=t('儲存中…');
   void this.service.setCharacterLayout(layout).then(()=>{this.invalid=false;feedback.setAttribute('role','status');feedback.textContent=t('角色卡設定已儲存，側欄已更新。');}).catch(error=>{feedback.setAttribute('role','alert');feedback.textContent=t('儲存失敗，草稿保留；請重試。')+' '+String(error);feedback.focus();}).finally(()=>{this.busy=false;controls.disabled=false;save.disabled=false;});
  };
 }
}
