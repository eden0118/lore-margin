import {renderThreads,threadSelection} from './foreshadowing-view';
import {characterLayout,categoryName,groupCharacterFields} from './character-layout';
import {t, language, onLanguageChanged} from './i18n';
import {Component, DropdownComponent, ColorComponent, Setting, ItemView, Menu, setIcon, MarkdownRenderer, Notice, type TAbstractFile, type ViewStateResult, type WorkspaceLeaf} from 'obsidian';
import {button, element} from './workspace';
import {NativeVault} from './native-vault';
import {eventOrderDrag} from './event-order-drag';
import type {EventMove} from './event-order';
import {NativeNotePicker, type NoteChoice} from './native-picker';
import {foldHeadings} from './native-folding';
import {preparePreviewTables} from './native-preview';
import {LORE_MARGIN_ICON} from './brand-icon';
import {RELATIONS, eventTime, matchesKind, contextReferences, referenceLabel, linkText, worldSettingCategory, type NativeNote, type NoteKind} from './native-model';
import {familyNotes, familyMemberNotes, relationRows, type RelationRow} from './native-relations';
import GUIDE_ZH from './guides/zh-TW.md';
import GUIDE_EN from './guides/en.md';
export const NATIVE_NAV='novel-desk-native-chapters',NATIVE_CONTEXT='novel-desk-native-context',NATIVE_LIBRARY='novel-desk-native-library';
export type LibraryMode='timeline'|'maps'|'guide';
export type ReferenceMode='characters'|'world'|'events'|'foreshadowing'|'relations';
const LABELS:Record<LibraryMode,string>={get timeline(){return t("事件編排");},get maps(){return t("地圖關聯");},get guide(){return t("使用教學");}};
const PAGE_SIZE=60;
export interface NativeActions {launcher():void; library(mode:LibraryMode):Promise<void>; context(mode?:ReferenceMode):Promise<void>;moveContext?(from:WorkspaceLeaf):Promise<void>}
function run(operation:()=>Promise<unknown>):void{void operation().catch(error=>new Notice(String(error)));}
function noteButton(text:string,operation:(newTab:boolean)=>Promise<void>,cls='nd-native-link'):HTMLButtonElement{const b=button(text,()=>{},cls);b.addEventListener('click',e=>run(()=>operation(e.metaKey||e.ctrlKey)));return b;}
function nativeDropdown(host:HTMLElement,label:string,options:{value:string;text:string}[],value:string,onChange:(value:string)=>void,fieldClass=''):DropdownComponent{
 const wrapper=element('label',fieldClass?'nd-native-field '+fieldClass:'nd-native-field');wrapper.append(element('span','',label));const dropdown=new DropdownComponent(wrapper);dropdown.selectEl.setAttribute('aria-label',label);for(const option of options)dropdown.addOption(option.value,option.text);dropdown.setValue(value).onChange(onChange);host.append(wrapper);return dropdown;
}
abstract class NativeView extends ItemView {
 protected dirty=true;protected token=0;protected markdown?:Component;protected observer?:ResizeObserver;private stop?:()=>void;
 constructor(leaf:WorkspaceLeaf,protected service:NativeVault,protected actions:NativeActions){super(leaf);}
 async onOpen():Promise<void>{this.contentEl.addClass('nd-native');this.register(onLanguageChanged(()=>{this.redraw();}));this.stop=this.service.index.subscribe(()=>{this.dirty=true;this.repaint();});this.registerEvent(this.app.workspace.on('layout-change',()=>this.repaint()));this.registerEvent(this.app.workspace.on('file-open',file=>{this.fileOpened(file?.path);this.dirty=true;this.repaint();}));await this.service.ensure();this.repaint();}
 protected repaint():void{if(!this.dirty||!this.containerEl.isShown())return;this.dirty=false;this.token++;this.observer?.disconnect();this.observer=undefined;if(this.markdown){this.removeChild(this.markdown);this.markdown=undefined;}const scroll=this.contentEl.scrollTop;this.contentEl.empty();this.contentEl.lang=language();this.draw();this.contentEl.scrollTop=scroll;}
 refresh():void{this.redraw();}
 protected redraw():void{this.dirty=true;this.repaint();}
 protected abstract draw():void;
 protected fileOpened(_path:string|undefined):void{}
 protected component():Component{const c=new Component();this.addChild(c);this.markdown=c;return c;}
 async onClose():Promise<void>{this.token++;this.stop?.();this.observer?.disconnect();if(this.markdown)this.removeChild(this.markdown);}
 protected progress(target:HTMLElement):void{const index=this.service.index;if(index.loading){const box=element('p','nd-native-muted',t("正在載入 {0} / {1} 筆 metadata", [index.progress, index.total]));box.setAttribute('role','status');box.append(button(t("停止載入"),()=>index.cancel()));target.append(box);}}
}
export class NativeLibraryView extends NativeView {
 mode:LibraryMode='timeline';private query='';private page=0;
 private drag?:ReturnType<typeof eventOrderDrag>;private orderStatus='';private status?:HTMLElement;
 private dragSources?:NativeVault['index']['sources'];
 private orderSave?:AbortController;private announcement?:ReturnType<typeof setTimeout>;
 private cards=new Map<string,{note:NativeNote;card:HTMLLIElement;language:string}>();
 async onClose():Promise<void>{this.drag?.dispose();this.orderSave?.abort();clearTimeout(this.announcement);this.cards.clear();this.status=undefined;await super.onClose();}
 protected repaint():void{
  // Keep the capture owner mounted during an unrelated or delayed metadata notification.
  if(this.drag?.tracking()&&this.mode==='timeline'&&this.service.writing&&this.service.index.ready&&this.dragSources===this.service.index.sources)return;
  const active=this.contentEl.ownerDocument.activeElement,control=active?.closest<HTMLButtonElement>('[data-event-step]');
  const path=control&&this.contentEl.contains(control)?control.closest<HTMLElement>('[data-path]')?.dataset.path:undefined;
  const token=this.token;super.repaint();
  if(path&&token!==this.token)this.focusEvent(path,control!.dataset.eventStep!);
 }
 private focusEvent(path:string,direction:string):void{
  const card=this.cards.get(path)?.card;
  const controls=Array.from(card?.querySelectorAll<HTMLButtonElement>('[data-event-step]:not(:disabled)')??[]);
  const focus=controls.find(control=>control.dataset.eventStep===direction)??controls[0]??card?.querySelector<HTMLButtonElement>('.nd-native-event-title');
  if(focus){card?.scrollIntoView({block:'nearest',inline:'nearest'});focus.focus({preventScroll:true});}
 }
 private get visibleEvents():NativeNote[]{
  const query=this.query.toLocaleLowerCase();return this.service.events.filter(note=>!query||(note.title+' '+note.path).toLocaleLowerCase().includes(query));
 }
 private async saveMove(move:EventMove,direction?:string):Promise<void>{
  if(this.service.orderingEvents||this.orderSave)return;
  const query=this.query,book=this.service.book,sources=this.service.index.sources;
  const controller=new AbortController();this.orderSave=controller;
  try{
   if(!await this.service.moveEvent(move,controller.signal))return;
   if(this.mode!=='timeline'||book!==this.service.book||sources!==this.service.index.sources||!this.status?.isConnected)return;
   const notes=this.visibleEvents,index=notes.findIndex(note=>note.path===move.path);
   if(this.query===query&&index>=0)this.page=Math.floor(index/PAGE_SIZE);
   this.redraw();
   if(index>=0){
    clearTimeout(this.announcement);this.orderStatus='';
    if(this.status)this.status.textContent='';
    const message=t('已將「{0}」移到第 {1} 位。',[notes[index]!.title,this.service.events.findIndex(note=>note.path===move.path)+1]);
    this.announcement=setTimeout(()=>{this.orderStatus=message;if(this.status)this.status.textContent=message;},500);
    if(direction)this.focusEvent(move.path,direction);
    else this.cards.get(move.path)?.card.scrollIntoView({block:'nearest',inline:'nearest'});
   }
  }catch(error){new Notice(t('無法儲存事件順序。{0}',[error instanceof Error?error.message:String(error)]));}
  finally{this.orderSave=undefined;}
 }
 private stepEvent(path:string,direction:-1|1):void{
  const notes=this.visibleEvents,index=notes.findIndex(note=>note.path===path),anchor=notes[index+direction];
  if(index>=0&&anchor)void this.saveMove({path,anchor:anchor.path,side:direction===-1?'before':'after'},String(direction));
 }
 getViewType():string{return NATIVE_LIBRARY;}getDisplayText():string{return LABELS[this.mode];}getIcon():string{return this.mode==='timeline'?'git-branch':this.mode==='maps'?'map':'notebook';}
 getState():Record<string,unknown>{return {mode:this.mode};}
 async setState(value:unknown,result:ViewStateResult):Promise<void>{
  if(value&&typeof value==='object'&&'mode'in value){if(value.mode==='characters'||value.mode==='world'){await super.setState(value,result);const mode=value.mode;const timer=window.setTimeout(()=>run(async()=>{if(this.leaf.view!==this)return;await this.actions.context(mode);if(this.leaf.view===this)await this.leaf.setViewState({type:'empty'});}),0);this.register(()=>window.clearTimeout(timer));return;}if(Object.hasOwn(LABELS,String(value.mode)))this.mode=value.mode as LibraryMode;}
  await super.setState(value,result);this.redraw();
 }

 protected draw():void{
  this.drag?.dispose();this.drag=undefined;this.status=undefined;if(this.mode!=='timeline')this.cards.clear();
  const host=this.contentEl;host.classList.toggle('nd-native-guide',this.mode==='guide');const heading=element('div','nd-native-heading');if(this.mode!=='guide')heading.append(element('h1','',LABELS[this.mode]));heading.append(button(t('工作選單'),()=>this.actions.launcher()));host.append(heading);
  if(this.mode==='guide'){const body=element('article','markdown-rendered');host.append(body);const token=this.token;void MarkdownRenderer.render(this.app,language()==='en'?GUIDE_EN:GUIDE_ZH,body,'',this.component()).then(()=>{if(token!==this.token)return;for(const node of body.querySelectorAll<HTMLElement>('pre,table')){node.tabIndex=0;node.setAttribute('role','region');node.setAttribute('aria-label',node.tagName==='PRE'?t("YAML 範例，可選取複製及捲動"):t("欄位規則，可左右捲動"));}}).catch(error=>{if(token===this.token)body.append(element('p','nd-native-warning',String(error)));});return;}
  host.append(element('p','nd-native-muted',this.service.singleVault?t("目前 Vault 的小說資料"):this.service.book||t("請從小說章節側欄選擇作品。")));this.progress(host);
  const toolbar=element('div','nd-native-toolbar');const search=element('input');search.type='search';search.placeholder=t("搜尋筆記名稱或路徑");search.setAttribute('aria-label',t("搜尋本作品筆記"));search.value=this.query;
  search.addEventListener('input',()=>{this.query=search.value;this.page=0;const start=search.selectionStart;this.redraw();const next=this.contentEl.querySelector<HTMLInputElement>('input[type=search]');next?.focus();if(next&&start!==null)try{next.setSelectionRange(start,start);}catch{/* Search input selection differs by browser. */}});toolbar.append(search);
  const kind:NoteKind='event';
  if(this.mode!=='maps'){const create=button(t("新增事件"),()=>this.service.createDialog(kind));create.disabled=!this.service.writing;toolbar.append(create);}host.append(toolbar);
  if(this.mode==='maps'){this.renderMaps(host);return;}
  const notes=this.visibleEvents;
  const pages=Math.max(1,Math.ceil(notes.length/PAGE_SIZE));this.page=Math.min(this.page,pages-1);host.append(element('p','nd-native-muted',t("{0} 筆 · {1} / {2} 頁", [notes.length, (this.page+1), pages])));
  const visible=notes.slice(this.page*PAGE_SIZE,(this.page+1)*PAGE_SIZE);
  const canOrder=this.service.writing&&this.service.index.ready&&!this.service.orderingEvents;
  host.append(element('p','nd-native-muted',t(this.service.orderingEvents?'正在儲存事件順序…':!this.service.index.ready?'筆記載入完成後即可排序。':this.service.writing?'拖曳把手或用上移／下移調整編排順序，不會修改日期。':'到側欄選項啟用創作模式，即可拖曳或用按鈕排序。')));
  if(this.service.orderingEvents&&this.orderSave)host.append(button(t('停止儲存順序'),()=>this.orderSave?.abort()));
  const region=element('div','nd-event-order'),list=element('ol','nd-native-timeline');list.setAttribute('aria-label',t("事件構想順序"));
  this.status=element('p','nd-event-order-status',this.orderStatus);this.status.setAttribute('role','status');host.append(this.status,region);
  const offset=this.page*PAGE_SIZE,previous=notes[offset-1],next=notes[offset+PAGE_SIZE],lastCards=this.cards;
  this.cards=new Map();
  if(canOrder&&previous)region.append(this.pageDrop(previous,'previous'));
  region.append(list);
  for(const [i,note] of visible.entries()){
   const existing=lastCards.get(note.path);
   // Keep rendered cards across order-only updates so note controls are not recreated.
   const card=existing&&existing.language===language()&&this.sameEventCard(existing.note,note)?existing.card:this.eventCard(note);
   this.cards.set(note.path,{note,card,language:language()});
   this.eventReferences(card.querySelector<HTMLElement>('.nd-event-references')!,note);
   const actions=card.querySelector<HTMLElement>('.nd-event-sort-actions')!;
   actions.hidden=!this.service.writing;
   const grip=actions.querySelector<HTMLElement>('.nd-event-grip')!;
   grip.hidden=!canOrder||notes.length<2;
   card.dataset.eventDrop=note.path;
   for(const control of actions.querySelectorAll<HTMLButtonElement>('[data-event-step]'))control.disabled=!canOrder||!notes[offset+i+Number(control.dataset.eventStep)];
   list.append(card);
  }
  if(canOrder&&next)region.append(this.pageDrop(next,'next'));
  if(canOrder&&notes.length>1){
   this.dragSources=this.service.index.sources;
   this.drag=eventOrderDrag(region,host,move=>{void this.saveMove(move);},()=>this.repaint());
  }
  this.pack(list);

  if(!notes.length)host.append(element('p','nd-native-muted',t("沒有符合的筆記。請檢查來源資料夾與 YAML；可開使用規則查看完整範例。")));
  if(pages>1){const nav=element('nav','nd-native-actions');nav.setAttribute('aria-label',t("筆記分頁"));const previous=button(t("上一頁"),()=>{this.page--;this.redraw();}),next=button(t("下一頁"),()=>{this.page++;this.redraw();});previous.disabled=this.page===0;next.disabled=this.page>=pages-1;nav.append(previous,next);host.append(nav);}
  this.diagnostics(host);
 }
 private sameEventCard(a:NativeNote,b:NativeNote):boolean{
  return a===b||a.title===b.title&&a.color===b.color&&a.label===b.label&&eventTime(a)===eventTime(b);
 }
 private pageDrop(note:NativeNote,edge:'previous'|'next'):HTMLElement{
  const target=element('div','nd-event-page-drop',t(edge==='previous'?'放到上一頁最後一張之前':'放到下一頁第一張之後'));
  target.dataset.eventDrop=note.path;target.dataset.edge=edge;return target;
 }
 private eventCard(note:NativeNote):HTMLLIElement{
  const card=element('li','nd-native-event');card.dataset.path=note.path;if(note.color)card.style.setProperty('--nd-event-color',note.color);card.append(element('p','nd-native-event-time',eventTime(note)),noteButton(note.title,newTab=>this.service.open(note.path,newTab),'nd-native-event-title'));
  if(note.color||note.label)card.append(element('p','nd-native-muted',note.label||note.color));
  card.append(element('div','nd-event-references'));
  const actions=element('div','nd-native-actions');actions.append(noteButton(t("原生編輯／Properties"),newTab=>this.service.open(note.path,newTab)),button(t("側欄對照"),()=>run(async()=>{await this.actions.context();for(const leaf of this.app.workspace.getLeavesOfType(NATIVE_CONTEXT))if(leaf.view instanceof NativeContextView)leaf.view.inspectEvent(note.path);})));
  const sorting=element('div','nd-native-actions nd-event-sort-actions'),grip=element('span','nd-event-grip');
  setIcon(grip,'grip-vertical');grip.title=t('拖曳排序');grip.setAttribute('aria-hidden','true');
  sorting.append(grip);
  for(const direction of [-1,1] as const){
   const label=direction===-1?'上移':'下移',step=button(t(label),()=>this.stepEvent(note.path,direction));
   step.dataset.eventStep=String(direction);step.setAttribute('aria-label',t(direction===-1?'上移「{0}」':'下移「{0}」',[note.title]));sorting.append(step);
  }
  card.append(actions,sorting);return card;
 }
 private eventReferences(container:HTMLElement,note:NativeNote):void{
  container.replaceChildren();
  if(note.chapter){const chapter=this.service.reference(note.chapter,note.path,'chapter');container.append(chapter.file?noteButton(t("章節 · {0}", [chapter.file.basename]),newTab=>this.service.open(chapter.file!.path,newTab,chapter.subpath),'nd-native-chapter-badge'):element('p','nd-native-warning',chapter.error));}
  let count=0;
  for(const [key,label] of Object.entries(RELATIONS)){
   const links=note.links[key]??[];
   for(const value of links.slice(0,Math.max(0,12-count))){const ref=this.service.reference(value,note.path,'event');container.append(element('p',ref.file?'nd-native-relation':'nd-native-warning',label+' · '+(ref.file?.basename??ref.label)+(ref.error?'：'+ref.error:'')));}
   count+=links.length;
  }
  if(count>12)container.append(element('p','nd-native-muted',t("另有 {0} 項關係，請開原始筆記查看完整清單。", [count-12])));
 }
 private pack(list:HTMLOListElement):void{
  const layout=()=>{if(!this.containerEl.isShown())return;const cards=Array.from(list.children) as HTMLElement[],wide=list.clientWidth>=620;list.classList.toggle('is-packed',wide);if(!wide){list.style.removeProperty('block-size');for(const c of cards){c.style.removeProperty('inset-block-start');c.style.removeProperty('inset-inline-start');}return;}
   const heights=cards.map(c=>c.offsetHeight),bottom=[0,34];let top=0;for(let i=0;i<cards.length;i++){const side=i%2;top=Math.max(bottom[side]!,i?top+14:0);cards[i]!.style.setProperty('inset-block-start',top+'px');cards[i]!.style.setProperty('inset-inline-start',side?'calc(50% + 14px)':'0');bottom[side]=top+heights[i]!+18;}list.style.setProperty('block-size',Math.max(...bottom)+'px');};
  this.observer=new ResizeObserver(layout);this.observer.observe(list);for(const card of Array.from(list.children))this.observer.observe(card);layout();
 }
 private renderMaps(host:HTMLElement):void{
  host.append(element('p','nd-native-muted',t("在 Excalidraw 自行載入底圖、標記，再把完整圖面／元素連結放進 nd-map-links。此處只開啟連結。")));
  const refs=this.service.index.data.notes.filter(n=>!n.archived).flatMap(n=>(n.links['nd-map-links']??[]).map(value=>({note:n,value}))).filter(ref=>(ref.note.title+' '+ref.value).includes(this.query));let count=0;
  for(const {note,value}of refs.slice(0,60)){const ref=this.service.reference(value,note.path,'map'),row=element('div','nd-native-map-row');row.append(element('span','',note.title));if(ref.file)row.append(noteButton(ref.label,newTab=>this.service.openReference(value,note.path,'map',newTab)));else row.append(element('p','nd-native-warning',ref.label+'：'+ref.error));host.append(row);count++;}
  if(!count)host.append(element('p','nd-native-muted',t("目前沒有地圖關聯。直接在角色／世界觀／事件的原生 Properties 新增 nd-map-links 清單。")));if(refs.length>60)host.append(element('p','nd-native-muted',t("顯示前 60 筆，共 {0} 筆；請搜尋縮小範圍。", [refs.length])));
 }
 private diagnostics(host:HTMLElement):void{const issues=this.service.diagnostics;if(!issues.length)return;const details=element('details','nd-native-diagnostics');details.append(element('summary','',t("有 {0} 項屬性／來源提醒（原檔保留）", [issues.length])));for(const issue of issues.slice(0,60)){const row=element('p','nd-native-warning');row.append(noteButton(issue.path,newTab=>this.service.open(issue.path,newTab)),document.createTextNode('：'+issue.message));details.append(row);}if(issues.length>60)details.append(element('p','',t("只顯示前 60 項；修正後會更新。")));host.append(details);}
}
export class NativeContextView extends NativeView {
 private notePicker?:NativeNotePicker;private worldCategory='';private graphMode:'family'|'note'='family';private toolMenu?:Menu;private focusFrame?:number;private graphTimer?:number;private graphSource?:object;private graphWasConnected=false;
 private releaseContext?:()=>void;
 private releaseThreads?:()=>void;
 private threadState=threadSelection();
 protected repaint():void{
  const search=this.contentEl.querySelector<HTMLInputElement>('.nd-thread-search');
  const focus=search&&search===search.ownerDocument.activeElement;
  super.repaint();
  if(focus&&!search.isConnected){
   const next=this.contentEl.querySelector<HTMLInputElement>('.nd-thread-search');
   next?.focus({preventScroll:true});next?.setSelectionRange(search.selectionStart,search.selectionEnd);
  }
 }
 private portrait?:{host:HTMLElement;note:NativeNote;link?:string;file?:string};private portraitFrame?:number;
 async onOpen():Promise<void>{
  this.releaseContext=this.service.attachContext();
  await super.onOpen();
  if(!this.releaseContext)return;
  this.registerEvent(this.app.workspace.on('layout-change',()=>{if(this.graphWasConnected!==this.service.graphConnected){this.graphWasConnected=this.service.graphConnected;if(this.mode==='relations')this.redraw();}}));
  const onAttachmentChange=(file:TAbstractFile)=>this.portraitChanged(file);
  this.registerEvent(this.app.vault.on('create',onAttachmentChange));
  this.registerEvent(this.app.vault.on('modify',onAttachmentChange));
  this.registerEvent(this.app.vault.on('delete',onAttachmentChange));
  this.registerEvent(this.app.vault.on('rename',(file,oldPath)=>this.portraitChanged(file,oldPath)));
 }
 async onClose():Promise<void>{
  this.releaseThreads?.();this.releaseThreads=undefined;
  this.notePicker?.close();if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);this.releaseContext?.();this.releaseContext=undefined;this.portrait=undefined;
  if(this.portraitFrame!==undefined)window.cancelAnimationFrame(this.portraitFrame);
  this.toolMenu?.hide();if(this.focusFrame!==undefined)window.cancelAnimationFrame(this.focusFrame);await super.onClose();
 }
 private mode:ReferenceMode='characters';private selected='';private subpath='';private chapter='';private event='';private book='';private family='';private center='';private familyColor='#42a5a0';private bookRevision=-1;
 getViewType():string{return NATIVE_CONTEXT;}getDisplayText():string{return t("故事調閱");}getIcon():string{return LORE_MARGIN_ICON;}
 captureContext(){return {threadState:{...this.threadState},book:this.book,bookRevision:this.bookRevision,mode:this.mode,selected:this.selected,subpath:this.subpath,chapter:this.chapter,event:this.event,worldCategory:this.worldCategory,graphMode:this.graphMode,family:this.family,center:this.center,familyColor:this.familyColor,foldedPath:this.foldedPath,foldedHeadings:new Set(this.foldedHeadings)};}
 restoreContext(state:ReturnType<NativeContextView['captureContext']>):void{
  if(state.book===this.service.book&&state.bookRevision===this.service.index.bookRevision){Object.assign(this,state);this.redraw();}
 }
 selectTool(mode:ReferenceMode):void{if(this.mode!==mode){this.mode=mode;this.selected='';this.subpath='';}this.redraw();}
 inspectEvent(path:string):void{this.event=path;this.selected='';this.redraw();}
 private inspectNote(path:string,subpath=''):void{this.worldCategory='';const note=this.service.index.data.notes.find(n=>n.path===path);if(note)this.mode=note.kind==='character'?'characters':note.kind==='world-setting'?'world':note.kind==='event'?'events':this.mode;this.selected=path;this.subpath=subpath;this.redraw();}
 protected fileOpened(path:string|undefined):void{const note=this.service.index.data.notes.find(n=>n.path===path);if(note?.kind==='chapter'){this.chapter=path!;this.event='';this.selected='';this.subpath='';}else if(this.mode!=='relations'&&note&&(note.kind==='character'||note.kind==='world-setting')){this.mode=note.kind==='character'?'characters':'world';this.selected=note.path;this.subpath='';}}
 protected draw():void{
  this.portrait=undefined;
  if(this.mode!=='foreshadowing'||!this.service.book){this.releaseThreads?.();this.releaseThreads=undefined;}
  if(this.book!==this.service.book||this.bookRevision!==this.service.index.bookRevision){if(this.book&&this.book!==this.service.book){if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);this.service.disconnectGraph();}this.threadState=threadSelection();this.book=this.service.book;this.bookRevision=this.service.index.bookRevision;this.chapter='';this.event='';this.selected='';this.subpath='';this.family='';this.center='';}
  if(this.service.graphConnected&&(this.center||this.family)&&this.graphSource!==this.service.index.data){this.graphSource=this.service.index.data;this.scheduleGraphUpdate();}
  const host=this.contentEl,active=this.app.workspace.getActiveFile()?.path;const chapter=this.service.index.data.notes.find(n=>n.path===active&&n.kind==='chapter');
  if(chapter&&chapter.path!==this.chapter){this.chapter=chapter.path;this.selected='';this.subpath='';this.event='';}
  const context=this.service.index.data.notes.find(n=>n.path===(this.event||this.chapter));
  this.toolMenu?.hide();this.toolMenu=undefined;
  const heading=element('div','nd-native-heading');heading.append(element('h3','',t('故事調閱')));
  const more=button('',()=>{
   if(this.toolMenu){this.toolMenu.hide();return;}
   const menu=new Menu().setUseNativeMenu(false).setParentElement(more);this.toolMenu=menu;let movedFocus=false,invoked=false;const menuWindow=more.ownerDocument.defaultView!;const observePointer=()=>{movedFocus=true;};const observeTab=(event:KeyboardEvent)=>{if(event.key==='Tab')movedFocus=true;};menuWindow.addEventListener('pointerdown',observePointer,true);menuWindow.addEventListener('keydown',observeTab,true);
   for(const [mode,title]of Object.entries(LABELS))menu.addItem(item=>item.setTitle(title).setIcon(mode==='timeline'?'git-branch':mode==='maps'?'map':'book-open').onClick(()=>{invoked=true;run(()=>this.actions.library(mode as LibraryMode));}));
   menu.addSeparator();menu.addItem(item=>item.setTitle(t('第一次使用')).setIcon('help-circle').onClick(()=>{invoked=true;this.actions.launcher();}));
   menu.onHide(()=>{menuWindow.removeEventListener('pointerdown',observePointer,true);menuWindow.removeEventListener('keydown',observeTab,true);if(this.toolMenu===menu)this.toolMenu=undefined;more.setAttribute('aria-expanded','false');if(!movedFocus){if(this.focusFrame!==undefined)window.cancelAnimationFrame(this.focusFrame);this.focusFrame=window.requestAnimationFrame(()=>{this.focusFrame=undefined;if(!invoked&&!movedFocus&&!this.toolMenu&&this.containerEl.isShown())this.contentEl.querySelector<HTMLButtonElement>('.nd-native-more')?.focus({preventScroll:true});});}});
   more.setAttribute('aria-expanded','true');const rect=more.getBoundingClientRect();menu.showAtPosition({x:rect.left,y:rect.bottom},more.ownerDocument);
  },'clickable-icon nd-native-more');
  setIcon(more,'ellipsis');more.setAttribute('aria-label',t('更多工具'));more.setAttribute('aria-haspopup','menu');more.setAttribute('aria-expanded','false');more.title=t('更多工具');
  more.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();if(!this.toolMenu)more.click();}});
  if(this.actions.moveContext){
   const toRight=this.leaf.getRoot()===this.app.workspace.leftSplit;
   const move=button('',()=>run(()=>this.actions.moveContext!(this.leaf)),'clickable-icon nd-native-dock-switch');
   const label=toRight?t('移到右側欄'):t('移到左側欄');
   move.setAttribute('aria-label',label);move.title=label;setIcon(move,toRight?'panel-right':'panel-left');
   heading.append(move);
  }
  heading.append(more);host.append(heading);
  if(!this.service.singleVault)nativeDropdown(host,t('目前作品'),[{value:'',text:t('選擇作品')},...this.service.books().map(book=>({value:book,text:book.split('/').at(-1)!}))],this.service.book,value=>{if(value)run(()=>this.service.select(value));});
  const workOptions=element('details');workOptions.append(element('summary','',t(this.service.singleVault?'側欄選項':'作品選項')));
  new Setting(workOptions).setName(t('創作模式')).setDesc(t('允許插件新增筆記及調整事件編排，正文仍使用原生編輯器。')).addToggle(toggle=>{toggle.setValue(this.service.writing).setDisabled(!this.service.book);toggle.toggleEl.setAttribute('aria-label',t('啟用此作品創作模式'));toggle.onChange(value=>run(async()=>{try{await this.service.setWriting(value);}finally{this.redraw();}}));});
  const config=element('div','nd-native-actions');config.append(button(t('來源資料夾'),()=>this.service.configure()),button(t('重新整理'),()=>run(()=>this.service.book?this.service.index.select(this.service.book,this.service.sources):this.service.ensure())));
  const createChapter=button(t('新增章節'),()=>this.service.createDialog('chapter'));createChapter.disabled=!this.service.writing;config.append(createChapter);workOptions.append(config);host.append(workOptions);
  host.append(element('p','nd-native-muted',context?t("目前章節／事件：{0}", [context.title]):t("隨時調閱角色與世界觀；內容仍是原生筆記。")));
  const tools=element('div','nd-native-context-tools');tools.setAttribute('role','group');tools.setAttribute('aria-label',t("故事調閱工具"));const modes=[['characters',t("角色")],['world',t("世界觀")],['events',t("事件")],['foreshadowing',t("伏筆")],['relations',t("關係")]] as const;
  for(const [value,label]of modes){const b=button(label,()=>{this.mode=value;this.selected='';this.subpath='';this.redraw();});b.setAttribute('aria-pressed',String(this.mode===value));b.dataset.tool=value;tools.append(b);}host.append(tools);
  this.progress(host);if(!this.service.book)return;
  if(this.mode==='foreshadowing'){
   this.releaseThreads??=this.service.index.threads.acquire();
   const token=this.token;
   renderThreads(host,this.service,this.threadState,()=>this.redraw(),()=>token===this.token);
   return;
  }
  if(this.mode==='relations'){this.renderGraph(host);return;}
  if(this.mode==='characters')host.append(button(t('屬性與分類'),()=>this.service.configureCharacterLayout(),'nd-native-configure-properties'));
  const kind=this.mode==='characters'?'character':this.mode==='world'?'world-setting':'event';const all=this.service.index.data.notes.filter(n=>matchesKind(n,kind,this.service.book,this.service.sources)&&!n.archived);const referenceContext=context&&kind!=='event'?contextReferences(context,kind):{values:[],legacy:false},refs=referenceContext.values;
  const options:{path:string;subpath:string;label:string}[]=[];for(const value of refs){const ref=this.service.reference(value,context!.path,kind);if(ref.file)options.push({path:ref.file.path,subpath:ref.subpath,label:t(referenceContext.legacy?'舊世界觀 · {0}{1}':this.mode==='world'&&context?.kind==='chapter'?'本章家族 · {0}{1}':'本段 · {0}{1}',[ref.label,''])});else host.append(element('p','nd-native-warning',ref.label+'：'+ref.error));}
  if(this.mode==='events'&&this.chapter)for(const note of all){const ref=note.chapter?this.service.reference(note.chapter,note.path,'chapter'):undefined;if(ref?.file?.path===this.chapter)options.push({path:note.path,subpath:'',label:t("本章 · {0}", [this.service.index.label(note.path)])});}
  const listed=new Set(options.filter(option=>!option.subpath).map(option=>option.path));
  for(const note of all)if(!listed.has(note.path))options.push({path:note.path,subpath:'',label:this.service.index.label(note.path)});
  if(refs.length&&context?.kind==='chapter')host.append(element('p','nd-native-muted',t(this.mode==='characters'?'本章已關聯 {0} 位角色；可逐一查看，調閱不改動多選清單。':referenceContext.legacy?'舊章節世界觀引用仍保留，可改用 nd-families 指定家族。':'本章已關聯 {0} 個家族；可逐一查看，調閱不改動多選清單。',[refs.length])));
  let filtered=options;
  if(this.mode==='world'){
   const categories=[{value:'polity',text:t('政體')},{value:'territory',text:t('領地')},{value:'family',text:t('家族')},{value:'organization',text:t('組織')},{value:'unit',text:t('隊伍')}];
   const byPath=new Map(all.map(note=>[note.path,note]));
   const categoryFor=(note:NativeNote|undefined)=>worldSettingCategory(note?.settingKind);
   const current=byPath.get(this.selected);
   if(this.worldCategory&&current)this.worldCategory=categoryFor(current);
   const category=nativeDropdown(host,t('世界觀分類'),[{value:'',text:t('全部分類')},...categories,{value:'other',text:t('其他')}],this.worldCategory,value=>{
    const hadFocus=host.ownerDocument.activeElement?.matches('.nd-native-world-category>select');
    this.worldCategory=value;this.selected='';this.subpath='';this.redraw();
    if(hadFocus)host.querySelector<HTMLSelectElement>('.nd-native-world-category>select')?.focus({preventScroll:true});
   },'nd-native-world-category');
   const arrow=element('span','nd-native-picker-arrow nd-native-category-arrow');setIcon(arrow,'chevron-down');arrow.setAttribute('aria-hidden','true');category.selectEl.after(arrow);
   if(this.worldCategory)filtered=options.filter(option=>categoryFor(byPath.get(option.path))===this.worldCategory);
  }
  this.picker(host,t('側欄查看對象'),filtered,this.selected+this.subpath,option=>{this.selected=option.path;this.subpath=option.subpath;this.redraw();});
  const create=button(t(kind==='character'?"新增角色卡":kind==='world-setting'?"新增世界觀":"新增事件"),()=>this.service.createDialog(kind));create.disabled=!this.service.writing;host.append(create);
  if(!this.selected){host.append(element('p','nd-native-muted',refs.length?t("「本段」來自 YAML 指定，其餘筆記仍可手動查閱。"):t("可直接選筆記查看，不需要先開章節。")));return;}
  const path=this.selected,subpath=this.subpath;host.append(noteButton(t("開啟原始筆記"),newTab=>this.service.open(path,newTab,subpath)));
  const world=kind==='world-setting'?all.find(note=>note.path===path):undefined;
  if(world){host.append(this.graphButton(path));if(world.settingKind==='unit')this.renderUnitFields(host,world);}
  this.renderRelations(host,path);
  const preview=element('article','markdown-rendered nd-native-preview'),token=this.token,component=this.component();host.append(preview);
  preview.addEventListener('click',e=>{const a=(e.target as Element).closest<HTMLAnchorElement>('a.internal-link');if(!a)return;const href=a.dataset.href??a.getAttribute('href');if(!href)return;e.preventDefault();e.stopPropagation();const ref=this.service.reference(href.startsWith('#')?path+href:href,path);if(!ref.file){new Notice(ref.error??t("連結無法解析"));return;}if(ref.file.extension!=='md'||ref.file.path.endsWith('.excalidraw.md')){run(()=>this.service.open(ref.file!.path,e.metaKey||e.ctrlKey,ref.subpath));return;}this.inspectNote(ref.file.path,ref.subpath);},true);
  void this.service.preview(path,preview,component,subpath).then(()=>{if(token!==this.token)component.unload();else{component.register(preparePreviewTables(preview,index=>t('表格 {0}，可水平捲動',[index])));const key=path+subpath;if(this.foldedPath!==key){this.foldedPath=key;this.foldedHeadings.clear();}foldHeadings(preview,this.foldedHeadings,(open,title)=>t(open?'收合「{0}」':'展開「{0}」',[title]));}}).catch(error=>{if(token===this.token)preview.append(element('p','nd-native-warning',String(error)));});
 }
 private picker(host:HTMLElement,label:string,choices:NoteChoice[],selected:string,onChoose:(choice:NoteChoice)=>void):void{
  const group=element('div','nd-native-field'),caption=element('span','',label);
  const current=choices.find(choice=>choice.path+choice.subpath===selected);
  const trigger=button('',()=>{
   this.notePicker?.close();const token=this.token,revision=this.service.index.bookRevision;
   this.notePicker=new NativeNotePicker(this.app,choices,label,choice=>{
    if(token!==this.token||revision!==this.service.index.bookRevision)return;
    onChoose(choice);
   });this.notePicker.open();
  },'nd-native-picker');trigger.setAttribute('aria-label',label+'：'+(current?.label??t('搜尋並選擇…')));trigger.setAttribute('aria-haspopup','dialog');trigger.disabled=!choices.length;
  const value=element('span','nd-native-picker-value',current?.label??t('搜尋並選擇…')),arrow=element('span','nd-native-picker-arrow');setIcon(arrow,'chevron-down');arrow.setAttribute('aria-hidden','true');trigger.setAttribute('data-selected',String(Boolean(current)));trigger.append(value,arrow);
  group.append(caption,trigger);host.append(group);
  if(!choices.length)host.append(element('p','nd-native-muted',t('沒有符合的筆記。')));
 }
 private graphButton(path:string):HTMLButtonElement{return button(t('在原生圖譜查看'),()=>run(()=>this.service.openRelationshipGraph(path).then(()=>{})));}
 private renderUnitFields(host:HTMLElement,note:NativeNote):void{
  const section=element('section','nd-native-unit-facts'),list=element('dl','nd-native-facts');
  let limited=note.unitSummary?.limited??false;
  const valueRow=(label:string,property:string)=>{const row=element('div','nd-native-relation-row'),value=element('dd');row.dataset.property=property;row.append(element('dt','',label),value);list.append(row);return value;};
  if(note.unitSummary?.info)valueRow(t('簡介'),'nd-info').textContent=note.unitSummary.info;
  const seen=new Set<string>();
  const fields=[
   ['nd-leaders',t('負責人'),note.unitSummary?.leaders??[],'character'],
   ['nd-countries',t('所屬國家'),note.links['nd-countries']??[],'world-setting'],
   ['nd-territories',t('所屬領地'),note.links['nd-territories']??[],'world-setting'],
   ['nd-organizations',t('所屬組織'),note.links['nd-organizations']??[],'world-setting'],
   ['nd-related-notes',t('相關筆記'),note.links['nd-related-notes']??[],undefined],
  ] as const;
  for(const [field,label,values,kind]of fields){
   let value:HTMLElement|undefined;if(values.length>16)limited=true;
   for(const raw of values.slice(0,16)){
    const ref=this.service.reference(raw,note.path,kind);
    const key=ref.file?ref.file.path+ref.subpath:linkText(raw);
    if(field==='nd-related-notes'&&seen.has(key))continue;seen.add(key);
    if(value)value.append(document.createTextNode('、'));else value=valueRow(label,field);
    if(!ref.file){value.append(element('span','nd-native-warning',referenceLabel(raw)));continue;}
    const file=ref.file;value.append(noteButton(referenceLabel(raw),newTab=>{
     if(newTab||file.extension!=='md'||file.path.endsWith('.excalidraw.md'))return this.service.open(file.path,newTab,ref.subpath);
     this.inspectNote(file.path,ref.subpath);return Promise.resolve();
    }));
   }
  }
  if(list.childElementCount||limited){
   section.setAttribute('aria-label',t('隊伍資料'));section.append(list);
   if(limited)section.append(element('p','nd-native-muted',t('部分屬性超出預覽範圍或使用複雜格式，請開原始筆記查看。')));
   host.append(section);
  }
 }
 private foldedPath='';private foldedHeadings=new Set<string>();
 private renderPortrait(host:HTMLElement,note:NativeNote):void{
  if(!note.portrait)return;
  const portrait={host:element('div','nd-native-portrait-slot'),note,link:note.portrait.link?this.service.portraitPath(note):undefined};
  this.portrait=portrait;host.append(portrait.host);this.paintPortrait(portrait);
 }
 private paintPortrait(portrait:NonNullable<NativeContextView['portrait']>):void{
  const {host,note,link}=portrait,file=link?this.service.portraitFile(link,note.path):undefined;
  portrait.file=file?.path;
  const message=()=>element('p','nd-native-muted nd-native-portrait-warning',t('無法顯示角色肖像。請在原始筆記檢查 nd-image。'));
  if(!file){host.replaceChildren(message());return;}
  const img=element('img','nd-native-portrait');
  img.alt=t('{0} 的肖像',[note.title]);img.width=192;img.height=256;img.decoding='async';
  img.addEventListener('error',()=>img.replaceWith(message()),{once:true});
  img.src=this.app.vault.getResourcePath(file);host.replaceChildren(img);
 }
 private portraitChanged(file:TAbstractFile,oldPath?:string):void{
  const portrait=this.portrait;if(!portrait?.link||!portrait.host.isConnected)return;
  const affects=(path:string)=>portrait.file?path===portrait.file||portrait.file.startsWith(path+'/'):path===portrait.link||path.endsWith('/'+portrait.link)||Boolean(portrait.link?.startsWith(path+'/'));
  if(!affects(file.path)&&!(oldPath&&affects(oldPath)))return;
  if(this.portraitFrame!==undefined)window.cancelAnimationFrame(this.portraitFrame);
  this.portraitFrame=window.requestAnimationFrame(()=>{this.portraitFrame=undefined;if(this.portrait===portrait)this.paintPortrait(portrait);});
 }
 private renderRelations(host:HTMLElement,path:string):void{
  const notes=this.service.index.data.notes,note=notes.find(n=>n.path===path);if(!note||note.kind==='world-setting')return;
  if(note.kind==='character'){this.renderPortrait(host,note);this.renderCharacterFields(host,note,notes);host.append(this.graphButton(note.path));}
  if(note.kind!=='character'&&(note.customProperties?.length||note.customLimited)){const section=element('details','nd-native-custom-properties');section.open=true;section.append(element('summary','',t('基本資料')));const list=element('dl','nd-native-facts');for(const field of note.customProperties??[]){const row=element('div','nd-native-relation-row');const values=element('dd');for(const [index,value]of field.values.entries()){if(index)values.append(document.createTextNode('、'));const ref=value.startsWith('[[')?this.service.reference(value,path):undefined;if(ref?.file){const file=ref.file;values.append(noteButton(referenceLabel(value),newTab=>newTab||file.extension!=='md'||file.path.endsWith('.excalidraw.md')?this.service.open(file.path,newTab,ref.subpath):Promise.resolve(this.inspectNote(file.path,ref.subpath))));}else values.append(document.createTextNode(value));}row.append(element('dt','',field.name),values);list.append(row);}section.append(list);if(note.customLimited)section.append(element('p','nd-native-muted',t('部分屬性超出預覽範圍或使用複雜格式，請開原始筆記查看。')));host.append(section);}
  if(note.kind!=='character')return;
  const rows=relationRows(note,notes,(value,source)=>this.service.resolveRelation(value,source)).filter(row=>row.reverse);if(!rows.length)return;const box=element('section','nd-native-relations');box.append(element('h4','',t('反向關係')));
  for(const row of rows.slice(0,60)){const item=element('div','nd-native-relation-row');item.append(element('span','',row.label));if(row.target)item.append(button((row.value.includes('|')?referenceLabel(row.value):this.service.index.label(row.target)+(row.subpath??'')),()=>this.inspectNote(row.target!,row.subpath),'nd-native-link'));else item.append(element('span','nd-native-warning',row.value+'：'+row.error));box.append(item);}if(rows.length>60)box.append(element('p','nd-native-muted',t("另有 {0} 項，請開原筆記與其反向連結查看。", [(rows.length-60)])));
  host.append(box);
 }
 private cardPath='';private cardFolded=new Set<string>();
 private renderCharacterFields(host:HTMLElement,note:NativeNote,notes:NativeNote[]):void{
  if(this.cardPath!==note.path){this.cardPath=note.path;this.cardFolded.clear();}
  const rows=relationRows(note,notes,(value,source)=>this.service.resolveRelation(value,source)).filter(row=>!row.reverse),visible=rows.slice(0,60);
  const fields:{key:string;values:string[];relations?:RelationRow[]}[]=(note.customProperties??[]).map(field=>({key:'nd-'+field.name,values:field.values}));
  for(const [key,values]of [['nd-location',note.location],['nd-role',note.role]] as const)if(values?.length)fields.push({key,values:values.slice(0,16).map(value=>value.slice(0,512))});
  for(const key of new Set(visible.map(row=>row.field!))){const relations=visible.filter(row=>row.field===key);fields.push({key,values:[],relations});}
  const groups=groupCharacterFields(fields,characterLayout(this.service.prefs.characterLayout).layout);
  for(const {category,fields:grouped}of groups){
   const section=element('details','nd-native-property-group');section.dataset.category=category.id;section.open=!this.cardFolded.has(category.id);const summary=element('summary','',categoryName(category));summary.addEventListener('click',event=>{if(event.defaultPrevented)return;if(section.open)this.cardFolded.add(category.id);else this.cardFolded.delete(category.id);});section.append(summary);
   section.addEventListener('toggle',()=>{if(this.cardPath!==note.path||!section.isConnected)return;if(section.open)this.cardFolded.delete(category.id);else this.cardFolded.add(category.id);});const list=element('dl','nd-native-facts');
   for(const {field,label}of grouped){const row=element('div','nd-native-relation-row'),value=element('dd');row.dataset.property=field.key;row.append(element('dt','',label),value);
    if(field.relations)for(const [index,relation]of field.relations.entries()){if(index)value.append(document.createTextNode('、'));if(relation.target)value.append(button(relation.value.includes('|')?referenceLabel(relation.value):this.service.index.label(relation.target),()=>this.inspectNote(relation.target!,relation.subpath),'nd-native-link'));else value.append(element('span','nd-native-warning',relation.value+'：'+relation.error));}
    else for(const [index,text]of field.values.entries()){if(index)value.append(document.createTextNode('、'));const ref=text.startsWith('[[')?this.service.reference(text,note.path):undefined;if(ref?.file){const file=ref.file;value.append(noteButton(referenceLabel(text),newTab=>newTab||file.extension!=='md'||file.path.endsWith('.excalidraw.md')?this.service.open(file.path,newTab,ref.subpath):Promise.resolve(this.inspectNote(file.path,ref.subpath))));}else value.append(document.createTextNode(text));}
    list.append(row);
   }section.append(list);host.append(section);
  }
  if(note.customLimited||rows.length>60)host.append(element('p','nd-native-muted',t('部分屬性超出預覽範圍或使用複雜格式，請開原始筆記查看。')));
 }
 private scheduleGraphUpdate():void{
  if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);if(!this.service.graphConnected||!(this.center||this.family))return;
  this.graphTimer=window.setTimeout(()=>{this.graphTimer=undefined;run(async()=>{try{await this.service.openRelationshipGraph(this.center,this.family,this.familyColor,false);}catch(error){this.service.disconnectGraph();this.redraw();throw error;}});},180);
 }
 private renderGraph(host:HTMLElement):void{
  const notes=this.service.index.data.notes.filter(n=>!n.archived),resolve=(value:string,source:string)=>this.service.resolveRelation(value,source),families=familyNotes(notes,resolve),all=notes.filter(n=>n.kind==='character'||n.kind==='world-setting');
  if(this.family&&!families.some(n=>n.path===this.family)){this.family='';this.center='';if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);this.service.disconnectGraph();}if(this.center&&!all.some(n=>n.path===this.center))this.center='';
  nativeDropdown(host,t('聚焦方式'),[{value:'family',text:t('聚焦家族')},{value:'note',text:t('筆記關係')}],this.graphMode,value=>{this.graphMode=value==='note'?'note':'family';this.family='';this.center='';if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);this.service.disconnectGraph();this.redraw();});
  const choices=(this.graphMode==='family'?families:all).map(n=>({path:n.path,subpath:'',label:this.service.index.label(n.path)}));
  this.picker(host,t(this.graphMode==='family'?'聚焦家族':'圖譜中心'),choices,this.graphMode==='family'?this.family:this.center,choice=>{
   if(this.graphMode==='family'){this.family=choice.path;this.center=choice.path;}else{this.family='';this.center=choice.path;}
   this.scheduleGraphUpdate();this.redraw();
  });
  if(this.graphMode==='family'){
   const color=element('label','nd-native-field');color.append(element('span','',t('家族標示色')));new ColorComponent(color).setValue(this.familyColor).onChange(value=>{this.familyColor=value;this.scheduleGraphUpdate();});host.append(color);
   if(this.family){
    const members=familyMemberNotes(notes,this.family,resolve),section=element('section','nd-native-relations');section.append(element('h4','',t('家族成員（{0}）',[members.length])));
    section.append(noteButton(t('開啟家族筆記'),newTab=>this.service.open(this.family,newTab)));
    const list=element('ul');for(const member of members.slice(0,60)){const item=element('li');item.append(button(this.service.index.label(member.path),()=>this.inspectNote(member.path),'nd-native-link'));list.append(item);}section.append(list);
    if(members.length>60)section.append(element('p','nd-native-muted',t('另有 {0} 位成員，請在角色搜尋查看。',[members.length-60])));
    if(!members.length)section.append(element('p','nd-native-muted',t('尚無明確家族成員。請在角色的 nd-families 加入此家族的筆記連結。')));
    host.append(section);
   }
   host.append(element('p','nd-native-muted',t('只顯示家族與 nd-families 明確連結的角色；服務對象與同姓不視為家族成員。')));
  }else host.append(element('p','nd-native-muted',t('以選定筆記為中心，只顯示直接關聯的節點。')));
  this.graphWasConnected=this.service.graphConnected;
  const status=element('p','nd-native-muted',t(this.service.graphConnected?'側欄已連動局部圖；變更篩選或顏色會直接更新。':'先選擇聚焦對象，再開啟並連動局部圖。'));status.setAttribute('role','status');host.append(status);
  const open=button(t('開啟並連動局部圖'),()=>run(async()=>{await this.service.openRelationshipGraph(this.center,this.family,this.familyColor);this.scheduleGraphUpdate();this.redraw();}));open.disabled=!this.center;host.append(open);
  if(this.service.graphConnected)host.append(button(t('解除圖譜連動'),()=>{if(this.graphTimer!==undefined)window.clearTimeout(this.graphTimer);this.service.disconnectGraph();this.redraw();}));
  if(this.center){const plan=this.service.graphPlan(this.center,this.family);if(plan.truncated)host.append(element('p','nd-native-muted',t('圖譜顯示 {0} / {1} 個節點；請縮小中心／家族範圍。',[plan.paths.length,plan.total])));}
  host.append(element('p','nd-native-muted',t('重用已開啟的原生局部圖；選擇其他家族或調整顏色會更新同一分頁。切換聚焦方式會解除連動，再按開啟套用。')));
 }
}
