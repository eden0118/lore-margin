import {FORESHADOWING,threadFolder} from './foreshadowing';
import {CharacterLayoutEditor} from './character-layout-settings';
import {type CharacterLayout} from './character-layout';
import {NativeGraphSession,type GraphTarget} from './native-graph';
import {t, setLanguage, type LanguagePreference} from './i18n';
import {Component, MarkdownRenderer, Modal, Notice, Setting, TFile, TFolder, getLanguage, type ButtonComponent, parseLinktext, normalizePath, type App,type WorkspaceLeaf} from 'obsidian';
import {loadDeskData, normalizedRoot, safeName, stripFrontmatter} from './model';
import {NovelRepository} from './repository';
import {NativeIndex} from './native-index';
import {DEFAULT_SOURCES, scopedPath, diagnoseReferences, matchesKind, inside, linkText, referenceLabel, loadNativePreferences, parseNativeNote, sourceFolder, type NativePreferences, type NativeNote, type NoteKind, type SourceFolders} from './native-model';
import {relationshipGraph, type RelationGraph} from './native-relations';
import {planEventMove,saveEventOrder,type EventMove} from './event-order';
import {button, element, field} from './workspace';
export interface Reference {file?:TFile; subpath:string; error?:string; label:string}
const PORTRAIT_FORMATS=new Set(['png','jpg','jpeg','webp','gif','avif']);
const ORDER='nd-composition-order';
export class NativeVault {
 private graphSession?:NativeGraphSession;private contexts=0;
 readonly index:NativeIndex;private startup?:Promise<void>;private diagnosticSource?:object;private diagnosticCache:{path:string;message:string}[]=[];
 constructor(readonly app:App,readonly repo:NovelRepository){this.index=new NativeIndex({paths:()=>this.app.vault.getMarkdownFiles().map(f=>f.path),metadata:path=>{const f=this.app.vault.getAbstractFileByPath(path);return f instanceof TFile?(this.app.metadataCache.getFileCache(f)?.frontmatter??(this.app.metadataCache.getFileCache(f)?{}:null)):null;}},()=>{this.diagnosticSource=undefined;this.diagnosticCache=[];},{
   paths:folder=>{
    const root=app.vault.getAbstractFileByPath(folder);
    if(!(root instanceof TFolder))return null;
    const files:string[]=[],stack=[root];
    while(stack.length)for(const item of stack.pop()!.children){
     if(item instanceof TFolder)stack.push(item);
     else if(item instanceof TFile&&item.extension==='md')files.push(item.path);
    }
    return files;
   },
   cache:path=>{
    const file=app.vault.getAbstractFileByPath(path);
    return file instanceof TFile?app.metadataCache.getFileCache(file):null;
   }
  });}
 async load():Promise<void>{this.repo.data=loadDeskData(await this.repo.port.loadData());setLanguage(this.prefs.language??'auto',getLanguage());}
 async setLanguage(value:LanguagePreference):Promise<void>{await this.repo.patchNativePreferences({language:value});setLanguage(value,getLanguage());this.diagnosticSource=undefined;this.index.relocalize();}
 get prefs():NativePreferences{return this.repo.data.native??loadNativePreferences(null);}
 get root():string{return this.repo.data.root;}
 get singleVault():boolean{return this.prefs.scope==='vault';}
 get book():string{return this.index.book;}
 get writing():boolean{return this.prefs.writing.includes(this.book);}
 orderingEvents=false;
 get events():NativeNote[]{return this.index.data.notes.filter(note=>note.kind==='event'&&!note.archived);}
 async moveEvent(move:EventMove,signal:AbortSignal):Promise<boolean>{
  if(!this.writing||!this.index.ready||this.orderingEvents)return false;
  const book=this.book,sources=this.index.sources,revision=this.index.bookRevision,changes=planEventMove(this.events,move);
  if(!changes)throw new Error(t('無法分配有效的事件排序值。'));
  if(!changes.length)return false;
  const conflict=()=>new Error(t('事件或來源已變更，請重新整理後重試。'));
  const files=new Map([...changes.map(change=>change.path),move.anchor].map(path=>{
   const file=this.app.vault.getAbstractFileByPath(path);
   if(!(file instanceof TFile))throw conflict();
   return [path,file] as const;
  }));
  const anchor=files.get(move.anchor)!,anchorTime=anchor.stat.mtime,anchorIsWritten=changes.some(change=>change.path===move.anchor);
  const stillActive=()=>!signal.aborted&&this.book===book&&this.index.sources===sources&&this.index.bookRevision===revision&&this.index.ready&&this.writing;
  const activeFile=(path:string)=>{
   const file=files.get(path)!;
   if(this.app.vault.getAbstractFileByPath(path)!==file)throw conflict();
   return file;
  };
  const snapshots=new Map<string,Record<string,unknown>>();
  this.orderingEvents=true;
  const publish=this.index.holdUpdates(new Set(changes.map(change=>change.path)));
  this.index.notify();
  try{
   await saveEventOrder(changes,async change=>{
    if(!stillActive()||activeFile(move.anchor)!==anchor||!anchorIsWritten&&anchor.stat.mtime!==anchorTime)throw conflict();
    const file=activeFile(change.path);
    let before:unknown;
    let saved:Record<string,unknown>|undefined;
    await this.app.fileManager.processFrontMatter(file,(fm:Record<string,unknown>)=>{
     if(!stillActive()||activeFile(change.path)!==file)throw conflict();
     const note=this.index.note(change.path);
     // Verify the actual frontmatter, not a stale metadata snapshot.
     const current=parseNativeNote(change.path,book,fm,sources).note;
     if(!note||current?.kind!=='event'||current.archived||current.order!==change.previous)throw conflict();
     before=fm[ORDER];fm[ORDER]=change.order;saved={...fm};
    });
    if(saved)snapshots.set(change.path,saved);
    return before;
   },async(change,before)=>{
    snapshots.delete(change.path);
    const file=activeFile(change.path);
    let restored:Record<string,unknown>|undefined;
    await this.app.fileManager.processFrontMatter(file,(fm:Record<string,unknown>)=>{
     if(activeFile(change.path)!==file||fm[ORDER]!==change.order)throw conflict();
     if(before===undefined)delete fm[ORDER];else fm[ORDER]=before;
     restored={...fm};
    });
    if(restored)snapshots.set(change.path,restored);
   },()=>{if(!stillActive())throw conflict();});
   return true;
  }catch(error){
   if(error instanceof AggregateError)throw new Error(t('排序未完整保存，部分事件無法回復。請確認目前順序後再試。'));
   if(signal.aborted)return false;
   throw error;
  }finally{
   this.orderingEvents=false;
   publish(snapshots);
   this.index.notify();
  }
 }
 books():string[]{if(this.singleVault)return ['.'];const root=this.app.vault.getAbstractFileByPath(this.root);return root instanceof TFolder?root.children.filter((f):f is TFolder=>f instanceof TFolder&&!f.name.startsWith('.')).map(f=>f.path).sort((a,b)=>a.localeCompare(b,'zh-Hant',{numeric:true})):[];}
 get sources():SourceFolders{return this.prefs.sources[this.book]??DEFAULT_SOURCES;}
 async ensure():Promise<void>{if(this.startup)await this.startup;if(this.index.ready)return;const books=this.books(),active=this.app.workspace.getActiveFile()?.path;const book=books.find(b=>b===this.prefs.book)??books.find(b=>active&&inside(active,b))??books[0];if(!book)return;this.startup=this.index.select(book,this.prefs.sources[book]??DEFAULT_SOURCES).finally(()=>{this.startup=undefined;});await this.startup;}
 async select(book:string,signal?:AbortSignal):Promise<void>{if(signal?.aborted)return;if(!this.books().includes(book))throw new Error(t("請選擇作品根目錄下的作品資料夾。"));const previous=this.book;await this.repo.patchNativePreferences({book});if(previous!==book)this.disconnectGraph();if(signal?.aborted)return;await this.index.select(book,this.prefs.sources[book]??DEFAULT_SOURCES);}
 async setCharacterLayout(layout:CharacterLayout):Promise<void>{await this.repo.saveCharacterLayout(layout);this.index.notify();}
 async setWriting(value:boolean):Promise<void>{
  const book=this.book;if(!book)return;
  await this.repo.patchNativePreferences(latest=>{const writing=latest.writing.filter(b=>b!==book);if(value)writing.push(book);return {writing};});this.index.notify();
 }
 reference(value:string,source:string,kind?:NoteKind|'map'):Reference{
  const raw=value.startsWith('[[')?linkText(value):value.split('|')[0]??value;const parts=parseLinktext(raw),label=referenceLabel(value);
  if(!parts.path)return {subpath:parts.subpath,label,error:t("請使用有檔案路徑的完整連結。")};
  const file=this.app.metadataCache.getFirstLinkpathDest(parts.path,source);if(!file)return {subpath:parts.subpath,label,error:t("找不到連結目標；請開原文修正。")};
  if(!inside(file.path,this.book))return {subpath:parts.subpath,label,error:t("連結超出目前作品，未納入故事資料。")};
  if(kind==='map'&&!file.path.endsWith('.excalidraw.md')&&file.extension!=='excalidraw')return {subpath:parts.subpath,label,error:t("地圖引用須指向 Excalidraw 圖面或標記。")};
  if(kind&&kind!=='map'){const note=this.index.note(file.path);if(!note||!matchesKind(note,kind,this.book,this.sources))return {subpath:parts.subpath,label,error:t("目標未辨識為所需筆記類型，請檢查屬性與來源。")};}
  return {file,subpath:parts.subpath,label:value.includes('|')?label:this.index.label(file.path)+parts.subpath};
 }
 portraitPath(note:NativeNote):string|undefined{
  const link=note.kind==='character'?note.portrait?.link:undefined;
  if(!link)return;
  const {path,subpath}=parseLinktext(linkText(link));
  if(path&&!subpath)return path;
 }
 portraitFile(path:string,source:string):TFile|undefined{
  const resolved=this.app.metadataCache.getFirstLinkpathDest(path,source);
  const file=resolved??this.app.vault.getAbstractFileByPath(path);
  if(file instanceof TFile&&this.app.vault.getAbstractFileByPath(file.path)===file&&inside(file.path,this.book)&&PORTRAIT_FORMATS.has(file.extension.toLowerCase()))return file;
 }
 async open(path:string,newTab=false,subpath=''):Promise<void>{const file=this.app.vault.getAbstractFileByPath(path);if(!(file instanceof TFile))throw new Error(t("找不到筆記，可能已改名或刪除。"));await this.app.workspace.openLinkText(file.path+subpath,file.path,newTab?'tab':false);}
 async openReference(value:string,source:string,kind?:NoteKind|'map',newTab=false):Promise<void>{const ref=this.reference(value,source,kind);if(!ref.file)throw new Error(ref.error);await this.open(ref.file.path,newTab,ref.subpath);}
 async preview(path:string,target:HTMLElement,component:Component,subpath=''):Promise<void>{
  if(!inside(path,this.book))throw new Error(t("對照筆記不屬於目前作品。"));const file=this.app.vault.getAbstractFileByPath(path);if(!(file instanceof TFile))throw new Error(t("來源筆記已不存在。"));
  if(file.stat.size>512*1024){target.append(element('p','nd-native-muted',t("此筆記較大，請開原始筆記閱讀。側欄不預載完整內容。")));return;}
  let source=await this.app.vault.cachedRead(file);const meta=this.app.metadataCache.getFileCache(file);
  if(subpath.startsWith('#^')){const block=meta?.blocks?.[subpath.slice(2)];if(block)source=source.slice(block.position.start.offset,block.position.end.offset);else target.append(element('p','nd-native-warning',t("找不到區塊標記，顯示來源筆記。")));}
  else if(subpath.startsWith('#')){const index=meta?.headings?.findIndex(h=>h.heading===subpath.slice(1))??-1;const heading=meta?.headings?.[index];if(heading){const next=meta?.headings?.slice(index+1).find(h=>h.level<=heading.level);source=source.slice(heading.position.start.offset,next?.position.start.offset);}else target.append(element('p','nd-native-warning',t("找不到標題標記，顯示來源筆記。")));}
  const body=stripFrontmatter(source);await MarkdownRenderer.render(this.app,body.slice(0,65536),target,file.path,component);if(body.length>65536)target.append(element('p','nd-native-muted',t("側欄只預覽前 64 Ki 字元，全文請開原始筆記。")));
 }
 get diagnostics():{path:string;message:string}[]{const data=this.index.data;if(this.diagnosticSource!==data){this.diagnosticSource=data;this.diagnosticCache=[...data.issues,...diagnoseReferences(data.notes,(value,source,kind)=>{const ref=this.reference(value,source,kind);return {path:ref.file?.path,error:ref.error};})];}return this.diagnosticCache;}
 async create(kind:NoteKind,titleInput:string,folderInput:string):Promise<string>{
  if(!this.book||!this.writing)throw new Error(t("請先明確啟用此作品的創作模式。"));const book=this.book,title=safeName(titleInput);if(/[\[\]#^]/.test(title))throw new Error(t("筆記名稱請勿包含連結標記。"));
  const folder=sourceFolder(folderInput),parent=scopedPath(book,folder),path=normalizePath((parent?parent+'/':'')+title+'.md');
  if(!inside(path,book))throw new Error(t("筆記必須位於目前作品。"));if(this.app.vault.getAbstractFileByPath(path))throw new Error(t("已有同名筆記；不會覆寫，請換名稱。"));
  const maxOrder=this.index.data.notes.reduce((max,note)=>note.kind==='event'?Math.max(max,note.order??0):max,0);
  let properties='nd-type: '+kind+'\n';if(kind==='event')properties+='nd-characters: []\nnd-world-notes: []\n';if(kind==='event')properties+='nd-time-kind: point\nnd-year: null\nnd-composition-order: '+(Number.isSafeInteger(maxOrder+10)?maxOrder+10:'null')+'\nnd-color: "#42a5a0"\nnd-label: ""\n';if(kind==='character')properties+='nd-image: null\nnd-role: []\n';if(kind==='world-setting')properties+='nd-related-notes: []\n';if(kind==='event'||kind==='world-setting')properties+='nd-map-links: []\n';
  // Validate placement before making folders or writing a new file.
  const expected=kind==='chapter'?this.sources.chapter:kind==='character'?this.sources.character:kind==='world-setting'?this.sources.world:(this.sources.event??'StoryLine');
  if(folder!==expected&&!(kind==='event'&&expected!=='.'&&folder.startsWith(expected+'/')))throw new Error(t("此類筆記請放在設定的 {0} 來源資料夾。", [expected]));
  if(kind==='event'&&[this.sources.chapter,this.sources.character,this.sources.world].some(s=>s!=='.'&&(folder===s||folder.startsWith(s+'/'))))throw new Error(t("事件請選作品內其他位置，不放在章節／角色／世界觀專用目錄。"));
  const parts=parent?parent.split('/'):[];for(let i=1;i<=parts.length;i++){const at=parts.slice(0,i).join('/'),existing=this.app.vault.getAbstractFileByPath(at);if(existing&&!(existing instanceof TFolder))throw new Error(t("目標位置包含同名檔案。"));if(!existing)await this.app.vault.createFolder(at);}
  if(this.book!==book||!this.writing)throw new Error(t("作品或模式已變更，未建立筆記。"));
  await this.app.vault.create(path,'---\n'+properties+'---\n\n'+(kind==='character'?'':'# '+title+'\n\n'));return path;
 }
 resolveRelation(value:string,source:string):{path?:string;subpath?:string;error?:string}{const ref=this.reference(value,source);return {path:ref.file?.path,subpath:ref.subpath,error:ref.error};}
 graphPlan(center:string,family=''):RelationGraph{return relationshipGraph(this.index.data.notes,this.book,family||center,family,(value,source)=>this.resolveRelation(value,source));}
 private get graph():NativeGraphSession{
  if(!this.graphSession){const wrap=(leaf:WorkspaceLeaf):GraphTarget=>{
   let appliedView:WorkspaceLeaf['view']|undefined,appliedFile:unknown;
   return {
    key:leaf,read:()=>leaf.view.getState(),
    write:async state=>{
     const {pinned}=leaf.getViewState();
     // An unpinned local graph falls back to the active Markdown unless its inner state explicitly supplies a group marker. This does not link the workspace leaf.
     const localState=Object.hasOwn(state,'group')?{...state}:{...state,group:null};
     try{await leaf.setViewState({type:'localgraph',active:false,...(pinned!==undefined?{pinned}:{}),state:localState});}
     finally{if(leaf.view.getViewType()==='localgraph'){appliedView=leaf.view;appliedFile=leaf.view.getState().file;}}
    },
    discard:()=>{if(leaf.view.getViewType()==='empty'||leaf.view===appliedView&&leaf.view.getState().file===appliedFile)leaf.detach();}
   };
  };
   this.graphSession=new NativeGraphSession({targets:()=>{const leaves=this.app.workspace.getLeavesOfType('localgraph').filter(leaf=>leaf.getRoot()===this.app.workspace.rootSplit),recent=this.app.workspace.getMostRecentLeaf();return [...leaves].sort((a,b)=>Number(b===recent)-Number(a===recent)).map(wrap);},create:()=>wrap(this.app.workspace.getLeaf('tab')),reveal:target=>this.app.workspace.revealLeaf(target.key as WorkspaceLeaf)});
  }return this.graphSession;
 }
 attachContext():()=>void{
  this.contexts++;let closed=false;
  return ()=>{if(!closed){closed=true;if(--this.contexts===0)this.disconnectGraph();}};
 }
 get graphConnected():boolean{return this.graphSession?.connected??false;}
 disconnectGraph():void{this.graphSession?.disconnect();}
 async openRelationshipGraph(center:string,family='',color='#42a5a0',open=true):Promise<RelationGraph>{
  if(!/^#[0-9a-f]{6}$/i.test(color))throw new Error(t("高亮顏色須為六位 HEX。"));
  const anchor=family||center,plan=this.graphPlan(anchor,family);
  try{const applied=await(open?this.graph.open(plan,anchor,color):this.graph.update(plan,anchor,color));if(!applied&&!open)return plan;
   if(open&&plan.truncated)new Notice(t("圖譜顯示 {0} / {1} 個節點；請縮小中心／家族範圍。",[plan.paths.length,plan.total]));return plan;
  }catch(error){throw new Error(t("無法開啟原生關聯圖。請啟用 Obsidian「關聯圖」核心外掛，或由原生「開啟局部關聯圖」設定 Groups。{0}",[String(error)]));}
 }
 configureCharacterLayout():void{
  const modal=new Modal(this.app);modal.setTitle(t('角色卡屬性與分類'));modal.contentEl.addClass('nd-native-character-settings');
  const editor=new CharacterLayoutEditor(this);editor.mount(modal.contentEl);modal.onClose=()=>{editor.close();modal.contentEl.empty();};modal.open();
 }
 configure():void{
  const modal=new Modal(this.app);modal.setTitle(t("小說來源資料夾"));modal.contentEl.addClass('nd-native-source-modal');
  const form=element('form'),book=this.book,values={root:this.root,chapter:this.sources.chapter,character:this.sources.character,world:this.sources.world,event:this.sources.event??'StoryLine',foreshadowing:this.sources.foreshadowing??FORESHADOWING};
  if(!this.singleVault)new Setting(form).setName(t("作品庫")).setHeading();
  const input=(name:string,description:string,key:keyof typeof values,placeholder:string)=>{new Setting(form).setName(name).setDesc(description).addText(text=>{text.setValue(values[key]).setPlaceholder(placeholder);text.inputEl.setAttribute('aria-label',name);text.onChange(value=>{values[key]=value;});});};
  if(!this.singleVault)input(t("作品根目錄"),t("Vault 內的父資料夾；每個直接子資料夾代表一部作品。"),'root','Novel');
  new Setting(form).setName(t("目前作品的來源")).setDesc(book||t("先選作品，再設定其來源資料夾。")).setHeading();
  input(t("章節來源"),t("相對於目前作品；. 表示只讀作品根目錄的直接筆記。"),'chapter','Chapter');
  input(t("角色來源"),t("角色卡仍是普通 Markdown，可與世界觀共用既有設定資料夾。"),'character','Character');
  input(t("世界觀來源"),t("世界設定以原生資料夾與筆記整理，不另建立內容庫。"),'world','Faction');
  input(t("事件來源"),t("新建事件放在此資料夾，每件事是一篇筆記；舊事件不自動搬移。"),'event','StoryLine');
  input(t("伏筆來源"),t("請選擇獨立資料夾，包含其中的子資料夾。"),'foreshadowing',FORESHADOWING);
  form.append(element('p','setting-item-description nd-native-source-note',t("不搬檔、不拆分角色，也不改既有 YAML。來源只套用目前作品；若更換作品根目錄，請先選擇新作品再設定來源。")));
  const error=element('p','nd-native-warning');error.setAttribute('role','alert');form.append(error);let save:ButtonComponent|undefined;
  new Setting(form).setClass('nd-native-source-actions').addButton(button=>{button.setButtonText(t("取消")).onClick(()=>modal.close());button.buttonEl.type='button';}).addButton(button=>{save=button;button.setButtonText(t("儲存")).setCta();button.buttonEl.type='submit';});
  form.addEventListener('submit',e=>{e.preventDefault();save?.setDisabled(true);void(async()=>{try{
   if(this.book!==book)throw new Error(t("目前作品已切換，請取消後重新設定。"));
   const sources={chapter:sourceFolder(values.chapter),character:sourceFolder(values.character),world:sourceFolder(values.world),event:sourceFolder(values.event),foreshadowing:sourceFolder(values.foreshadowing)},root=normalizedRoot(values.root);
   if(!threadFolder(book||'.',sources))throw new Error(t('伏筆資料夾不能與其他來源重疊。'));
   await this.repo.patchNativePreferences(book?{sources:{[book]:sources}}:{},this.singleVault?undefined:root);modal.close();
   if(this.books().includes(book))await this.index.select(book,sources);else{this.index.release();this.index.book='';await this.ensure();}this.index.notify();
  }catch(err){error.textContent=String(err);}finally{save?.setDisabled(false);}})();});modal.contentEl.append(form);modal.open();
 }
 createDialog(kind:NoteKind):void{
  const expectedBook=this.book;const modal=new Modal(this.app);modal.setTitle(t({chapter:"建立章節",character:"建立角色卡",'world-setting':"建立世界觀",event:"建立事件"}[kind]));const form=element('form'),title=field(t("筆記名稱"),''),folder=field(t("作品內資料夾"),kind==='event'?(this.sources.event??'StoryLine'):kind==='chapter'?this.sources.chapter:kind==='character'?this.sources.character:this.sources.world);title.input.required=true;if(kind!=='event')folder.input.readOnly=true;
  const error=element('p','nd-native-warning');error.setAttribute('role','alert');const save=element('button','mod-cta',t("建立原生筆記"));save.type='submit';form.append(title.wrapper,folder.wrapper,error,save,button(t("取消"),()=>modal.close()));form.addEventListener('submit',e=>{e.preventDefault();save.disabled=true;void(async()=>{try{if(this.book!==expectedBook)throw new Error(t("作品已切換，請取消後重新建立。"));const path=await this.create(kind,title.input.value,folder.input.value);modal.close();try{await this.open(path);}catch{new Notice(t("筆記已建立：{0}；請由檔案總管開啟。", [path]));}}catch(err){error.textContent=String(err);}finally{save.disabled=false;}})();});modal.contentEl.append(form);modal.open();
 }
}
