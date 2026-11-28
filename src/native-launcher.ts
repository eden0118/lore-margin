import {DropdownComponent, Modal, Setting, type App, type ButtonComponent} from 'obsidian';
import {t, language} from './i18n';
import type {NativeVault} from './native-vault';
import type {LibraryMode, ReferenceMode} from './native-views';

export interface LauncherActions {
 library(mode:LibraryMode):Promise<void>;
 context(mode?:ReferenceMode):Promise<void>;
}

/** Host-owned task picker. No views or author files change until a task is chosen. */
export class NativeLauncher extends Modal {
 private selectedBook:string;
 private busy=false;
 private closed=false;
 private buttons:{button:ButtonComponent;needsBook:boolean}[]=[];
 private dropdown?:DropdownComponent;
 private error?:HTMLElement;
 private stop?:()=>void;
 private controller=new AbortController();
 constructor(app:App,private service:NativeVault,private actions:LauncherActions){
  super(app);
  const books=service.books(),active=app.workspace.getActiveFile()?.path;
  this.selectedBook=books.find(book=>book===service.book)||books.find(book=>book===service.prefs.book)||books.find(book=>active?.startsWith(book+'/'))||books[0]||'';
 }
 onOpen():void{
  this.closed=false;this.stop=this.service.index.subscribe(()=>{});this.setTitle(t('LoreMargin 工作選單'));this.modalEl.addClass('nd-native-launcher-modal');this.contentEl.lang=language();
  this.contentEl.createEl('p',{text:t(this.service.singleVault?'目前 Vault 就是這部小說；選擇要使用的工具。':'先選作品，再選這次要做的事。不需要先開章節。'),cls:'setting-item-description'});
  if(!this.service.singleVault)new Setting(this.contentEl).setName(t('目前作品')).addDropdown(dropdown=>{
   this.dropdown=dropdown;dropdown.addOption('',t('選擇作品'));for(const book of this.service.books())dropdown.addOption(book,book.split('/').at(-1)!);
   dropdown.setValue(this.selectedBook).onChange(value=>{this.selectedBook=value;this.setDisabled(false);});dropdown.selectEl.setAttribute('aria-label',t('目前作品'));
  });
  if(!this.service.books().length)this.contentEl.createEl('p',{text:t('還沒有作品。先設定作品根目錄，或閱讀使用教學建立資料夾。'),cls:'setting-item-description'});
  const choices:[string,string,boolean,()=>Promise<void>][]=[
   ['StoryLine・事件編排','先安排發生什麼事與先後，再補日期；每件事件是一篇 StoryLine 筆記。',true,()=>this.actions.library('timeline')],
   ['地圖・Excalidraw 關聯','查看圖面與故事的連結；載入底圖、繪製及標記在 Excalidraw 完成。',true,()=>this.actions.library('maps')],
   ['角色與世界觀調閱','在右側查看普通筆記，中央文件保持不變。',true,()=>this.actions.context('characters')],
   ['家族與角色關係','查看 YAML 親屬與隸屬關係，並開啟原生家族關聯圖。',true,()=>this.actions.context('relations')],
   ['使用教學','查看資料夾分工、Properties 範例與模板使用方式。',false,()=>this.actions.library('guide')],
   ['來源資料夾','設定作品的 Chapter、Character、Faction 與 StoryLine 來源。',false,async()=>{this.close();this.service.configure();}],
  ];
  for(const [name,description,needsBook,operation]of choices)new Setting(this.contentEl).setName(t(name)).setDesc(t(description)).addButton(button=>{
   button.setButtonText(t('開啟')).onClick(()=>{void this.choose(operation,needsBook);});button.buttonEl.setAttribute('aria-label',t('開啟：{0}',[t(name)]));this.buttons.push({button,needsBook});
  });
  const help=this.contentEl.createEl('details');help.createEl('summary',{text:t('第一次使用')});const steps=help.createEl('ol');
  for(const text of ['從 Obsidian 檔案總管開啟 Chapter 筆記；右側隨時調閱設定。','使用模板或原生 Properties 設定 nd-type 與關聯。','要排情節選 StoryLine；要用地圖選 Excalidraw 關聯。新增筆記時再啟用創作模式。'])steps.createEl('li',{text:t(text)});
  this.error=this.contentEl.createEl('p',{cls:'nd-native-warning'});this.error.setAttribute('role','alert');this.error.hidden=true;
  new Setting(this.contentEl).addButton(button=>button.setButtonText(t('關閉')).onClick(()=>this.close()));this.setDisabled(false);
 }
 private setDisabled(busy:boolean):void{
  this.busy=busy;this.dropdown?.setDisabled(busy);for(const {button,needsBook}of this.buttons)button.setDisabled(busy||(needsBook&&!this.selectedBook));this.contentEl.setAttribute('aria-busy',String(busy));
 }
 private async choose(operation:()=>Promise<void>,needsBook:boolean):Promise<void>{
  if(this.busy||(needsBook&&!this.selectedBook))return;this.setDisabled(true);if(this.error)this.error.hidden=true;
  try{
   if(this.selectedBook&&this.service.book!==this.selectedBook)await this.service.select(this.selectedBook,this.controller.signal);
   if(this.closed)return;await operation();if(!this.closed)this.close();
  }catch(error){if(!this.closed&&this.error){this.error.textContent=t('無法開啟工作：{0}',[String(error)]);this.error.hidden=false;}}
  finally{if(!this.closed)this.setDisabled(false);}
 }
 onClose():void{this.closed=true;this.controller.abort();this.stop?.();this.stop=undefined;this.buttons=[];this.dropdown=undefined;this.error=undefined;this.contentEl.empty();}
}
