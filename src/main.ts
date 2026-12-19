import {CharacterLayoutEditor} from './character-layout-settings';
import {t, onLanguageChanged, languagePreference} from './i18n';
import {addIcon, removeIcon, ItemView, Modal, Notice, Plugin, PluginSettingTab, Setting, TFile, TFolder, Vault, WorkspaceLeaf, normalizePath, type Command} from 'obsidian';
import {LORE_MARGIN_ICON, LORE_MARGIN_MARK} from './brand-icon';
import {NovelRepository, type StoragePort} from './repository';
import {type DeskData} from './model';
import {StorySidebar} from './sidebar';
import {NativeVault} from './native-vault';
import {NativeLauncher} from './native-launcher';
import {RetiredNavigationView} from './native-retired-view';
import {NATIVE_NAV, NATIVE_CONTEXT, NATIVE_LIBRARY, NativeContextView, NativeLibraryView, type LibraryMode, type ReferenceMode} from './native-views';

const STORY_VIEW = 'novel-desk-story';
const CHAPTER_VIEW = 'novel-desk-chapters';
class ConfirmModal extends Modal {
  private complete = false;
  constructor(app: Plugin['app'], private title: string, private message: string, private resolve: (value: boolean) => void) {super(app);}
  onOpen(): void {
    this.setTitle(this.title); this.contentEl.createEl('p', {text: this.message});
    const buttons = this.contentEl.createDiv('modal-button-container');
    buttons.createEl('button', {text: t("取消")}).onclick = () => this.close();
    buttons.createEl('button', {text: t("確認"), cls: 'mod-cta'}).onclick = () => {this.complete = true; this.resolve(true); this.close();};
  }
  onClose(): void {if (!this.complete) this.resolve(false); this.contentEl.empty();}
}

export default class LoreMarginPlugin extends Plugin {
  repository!: NovelRepository;
  native!: NativeVault;
  private launcher?: NativeLauncher;
  private contextMove?:Promise<void>;
  private localizedCommands: {command: Command; key: string}[] = [];
  private localizedCommand(command: Omit<Command, 'name'>, key: string): void {
    this.localizedCommands.push({command: this.addCommand({...command, name: t(key)}), key});
  }
  async onload(): Promise<void> {
    const port: StoragePort = {
      loadData: () => this.loadData(),
      saveData: (data: DeskData) => this.saveData(data),
      list: async () => ({folders: this.app.vault.getAllLoadedFiles().filter((f): f is TFolder => f instanceof TFolder).map(f => f.path), files: this.app.vault.getMarkdownFiles().map(f => ({path: f.path}))}),
      read: async path => {const file = this.app.vault.getAbstractFileByPath(path); if (!(file instanceof TFile)) throw new Error(t("找不到章節；檔案可能已移動，請重新整理。")); return this.app.vault.cachedRead(file);},
      createFolder: async path => {
        if (this.app.vault.getAbstractFileByPath(path)) throw new Error(t("已存在同名資料夾或檔案。"));
        const parts = path.split('/');
        for (let i = 1; i <= parts.length; i++) {const folder = parts.slice(0, i).join('/'); if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);}
      },
      createFile: async (path, source) => {if (this.app.vault.getAbstractFileByPath(path)) throw new Error(t("已有同名章節；不會覆寫原檔。")); await this.app.vault.create(normalizePath(path), source);},
      exportFile: async (name, source) => {
        const folder = 'LoreMargin Exports';
        if (!this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);
        const base = `${folder}/${name}-${new Date().toISOString().replace(/[:.]/g, '-')}`;
        let output = `${base}.md`; let n = 1;
        while (this.app.vault.getAbstractFileByPath(output)) output = `${base}-${n++}.md`;
        await this.app.vault.create(output, source); return output;
      },
    };
    this.repository = new NovelRepository(port);
    this.native = new NativeVault(this.app, this.repository);
    await this.native.load();
    addIcon(LORE_MARGIN_ICON,LORE_MARGIN_MARK);this.register(()=>removeIcon(LORE_MARGIN_ICON));
    const actions = {launcher: () => this.openLauncher(), library: (mode: LibraryMode) => this.openLibrary(mode), context: (mode?: ReferenceMode) => this.openContext(mode),moveContext:(from:WorkspaceLeaf)=>this.moveContext(from)};
    this.registerView(NATIVE_NAV, leaf => new RetiredNavigationView(leaf,NATIVE_NAV));
    this.registerView(NATIVE_CONTEXT, leaf => new NativeContextView(leaf, this.native, actions));
    this.registerView(NATIVE_LIBRARY, leaf => new NativeLibraryView(leaf, this.native, actions));
    this.registerEvent(this.app.metadataCache.on('changed', file => this.native.index.update(file.path)));
    this.registerEvent(this.app.metadataCache.on('resolved', () => this.native.index.resolvePending()));
    this.registerEvent(this.app.vault.on('create',file=>{if(file instanceof TFolder)this.native.index.threads.folderCreated(file.path);}));
    this.registerEvent(this.app.vault.on('delete', file => this.native.index.remove(file.path,file instanceof TFolder)));
    this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {this.native.index.remove(oldPath,file instanceof TFolder);
      if(file instanceof TFile)this.native.index.update(file.path);
      else if(file instanceof TFolder){
       this.native.index.threads.folderCreated(file.path);
       Vault.recurseChildren(file,child=>{if(child instanceof TFile)this.native.index.update(child.path);else if(child instanceof TFolder)this.native.index.threads.folderCreated(child.path);});
      }}));
    this.registerView(STORY_VIEW, leaf => new StoryView(leaf, this));
    this.registerView(CHAPTER_VIEW, leaf => new RetiredNavigationView(leaf,CHAPTER_VIEW));
    this.addSettingTab(new LanguageSettings(this));
    const ribbon = this.addRibbonIcon(LORE_MARGIN_ICON, t('開啟 LoreMargin'), () => {void this.activate().catch(error=>new Notice(String(error)));});
    ribbon.classList.add('nd-ribbon-entry');
    this.register(onLanguageChanged(() => {
      ribbon.setAttribute('aria-label', t('開啟 LoreMargin'));
      for (const {command, key} of this.localizedCommands) command.name = this.manifest.name + ': ' + t(key);
      for (const type of [NATIVE_CONTEXT, NATIVE_LIBRARY, STORY_VIEW]) {
        for (const leaf of this.app.workspace.getLeavesOfType(type)) {
          void leaf.setViewState({type, state: leaf.view.getState()}).catch(error => new Notice(String(error)));
        }
      }
    }));
    this.localizedCommand({id: 'open-launcher', callback: () => {void this.activate().catch(error=>new Notice(String(error)));}}, '開啟 LoreMargin');
    this.localizedCommand({id: 'native-launcher', callback: () => this.openLauncher()}, '開啟工作選單');
    this.localizedCommand({id: 'open-sidebars', callback: () => {void this.activate();}}, '開啟右側故事工具');
    this.localizedCommand({id: 'open-legacy', callback: () => {void this.activateLegacy();}}, '開啟舊版故事工具（JSON）');
    for (const [mode, name] of [['timeline','開啟事件編排'],['characters','開啟角色卡'],['world','開啟世界觀'],['maps','開啟地圖關聯'],['guide','使用教學']] as const) this.localizedCommand({id: 'native-'+mode, callback: () => {void this.openLibrary(mode).catch(error => new Notice(String(error)));}}, name);
    this.localizedCommand({id: 'native-relations', callback: () => {void this.openContext('relations').catch(error => new Notice(String(error)));}}, '開啟角色關係');
    this.localizedCommand({id: 'native-context', callback: () => {void this.openContext().catch(error => new Notice(String(error)));}}, '開啟故事調閱側欄');
    this.localizedCommand({id: 'native-sources', callback: () => this.native.configure()}, '設定小說來源資料夾');
    this.registerEvent(this.app.workspace.on('file-open', file => {if (file) void this.syncFile(file.path).catch(error => {new Notice(String(error));});}));
  }
  openLauncher(): void {
    this.launcher?.close();
    this.launcher = new NativeLauncher(this.app, this.native, {library: mode => this.openLibrary(mode), context: mode => this.openContext(mode)});
    this.launcher.open();
  }
  async activate(): Promise<void> {await this.openContext();}
  async openContext(mode?: ReferenceMode): Promise<void> {
    await this.contextMove;
    const workspace=this.app.workspace,side=this.native.prefs.sidebarSide??'right';
    const leaves=workspace.getLeavesOfType(NATIVE_CONTEXT);
    const existing=leaves.find(leaf=>leaf.getRoot()===(side==='left'?workspace.leftSplit:workspace.rightSplit))??leaves[0];
    const leaf=existing??await workspace.ensureSideLeaf(NATIVE_CONTEXT,side,{active:true,split:false,reveal:true});
    if(existing)await workspace.revealLeaf(existing);
    if(mode&&leaf.view instanceof NativeContextView)leaf.view.selectTool(mode);
  }
  moveContext(from:WorkspaceLeaf):Promise<void>{
    if(this.contextMove)return this.contextMove;
    this.contextMove=this.relocateContext(from).finally(()=>{this.contextMove=undefined;});
    return this.contextMove;
  }
  private async relocateContext(from:WorkspaceLeaf):Promise<void>{
    const original=from.view;
    if(!(original instanceof NativeContextView))return;
    const workspace=this.app.workspace, side=from.getRoot()===workspace.leftSplit?'right':'left';
    const root=side==='left'?workspace.leftSplit:workspace.rightSplit;
    const existing=workspace.getLeavesOfType(NATIVE_CONTEXT).find(leaf=>leaf!==from&&leaf.getRoot()===root);
    const target=existing??(side==='left'?workspace.getLeftLeaf(false):workspace.getRightLeaf(false));
    if(!target||target===from)throw new Error(t('目前無法移動故事調閱側欄。'));
    const previous=target.view instanceof NativeContextView?target.view.captureContext():undefined;
    try{
      if(!existing)await target.setViewState({type:NATIVE_CONTEXT,active:false});
      if(!(target.view instanceof NativeContextView)||from.view!==original)throw new Error(t('目前無法移動故事調閱側欄。'));
      target.view.restoreContext(original.captureContext());
      await workspace.revealLeaf(target);
      await this.repository.patchNativePreferences({sidebarSide:side});
      if(from.view===original)from.detach();
    }catch(error){
      if(!existing&&(target.view instanceof NativeContextView||target.view.getViewType()==='empty'))target.detach();
      else if(previous&&target.view instanceof NativeContextView)target.view.restoreContext(previous);
      if(from.view===original)await workspace.revealLeaf(from).catch(()=>{});
      throw error;
    }
  }
  async openLibrary(mode: LibraryMode | 'characters' | 'world'): Promise<void> {
    if(mode==='characters'||mode==='world'){await this.openContext(mode);return;}
    const existing = this.app.workspace.getLeavesOfType(NATIVE_LIBRARY).find(leaf => leaf.view instanceof NativeLibraryView && leaf.view.mode === mode);
    const leaf = existing ?? this.app.workspace.getLeaf('tab');
    await leaf.setViewState({type: NATIVE_LIBRARY, active: true, state: {mode}});
    await this.app.workspace.revealLeaf(leaf);
    if (leaf.view instanceof NativeLibraryView) leaf.view.refresh();
  }
  onunload(): void {this.launcher?.close();this.native?.disconnectGraph();this.native?.index.release();}
  async activateLegacy(): Promise<void> {
    const main = this.app.workspace.getMostRecentLeaf();
    await this.app.workspace.ensureSideLeaf(STORY_VIEW, 'right', {active: true, split: false, reveal: true});
    const file = this.app.workspace.getActiveFile(); if (file) await this.syncFile(file.path);
    if (main) this.app.workspace.setActiveLeaf(main, {focus: true});
  }
  async syncFile(path: string): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(STORY_VIEW)) if (leaf.view instanceof StoryView) await leaf.view.syncFile(path);
  }
  async openChapter(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path); if (!(file instanceof TFile)) throw new Error(t("找不到章節，請重新整理。"));
    const book = this.repository.novels.find(n => n.chapters.some(c => c.path === path));
    const leaf = this.app.workspace.getMostRecentLeaf() ?? this.app.workspace.getLeaf('tab');
    await leaf.openFile(file, {state: {mode: book && this.repository.getBook(book.path).mode === 'writing' ? 'source' : 'preview'}});
  }

}
class StoryView extends ItemView {
  private story?: StorySidebar;
  constructor(leaf: WorkspaceLeaf, private plugin: LoreMarginPlugin) {super(leaf);}
  getViewType(): string {return STORY_VIEW;}
  getDisplayText(): string {return t("故事大綱、時間線與人物");}
  getIcon(): string {return 'notebook-pen';}
  async onOpen(): Promise<void> {
    this.contentEl.empty(); this.contentEl.addClass('novel-desk-view');
    this.story = new StorySidebar(this.contentEl, this.plugin.repository, {openChapter: path => this.plugin.openChapter(path), confirm: (title, text) => new Promise(resolve => new ConfirmModal(this.app, title, text, resolve).open()), notify: text => {new Notice(text);}});
    await this.story.start(); const file = this.app.workspace.getActiveFile(); if (file) await this.story.syncToFile(file.path);
  }
  async syncFile(path: string): Promise<void> {await this.story?.syncToFile(path);}
  async onClose(): Promise<void> {this.story?.destroy();}
}
class LanguageSettings extends PluginSettingTab {
  private layoutEditor?:CharacterLayoutEditor;
  hide():void{this.layoutEditor?.close();this.layoutEditor=undefined;}
  constructor(private plugin: LoreMarginPlugin) {super(plugin.app, plugin);}
  display(): void {
    this.layoutEditor?.close();
    this.containerEl.empty();
    new Setting(this.containerEl).setName(t('介面語言')).setDesc(t('跟隨 Obsidian，或指定本插件的語言；小說內容與 YAML 不翻譯。')).addDropdown(dropdown => {
      dropdown.addOption('auto', t('跟隨 Obsidian')).addOption('zh-TW', '繁體中文').addOption('en', 'English');
      dropdown.setValue(this.plugin.native.prefs.language ?? 'auto');
      dropdown.selectEl.setAttribute('aria-label', t('介面語言'));
      dropdown.onChange(value => {
        dropdown.setDisabled(true);
        void this.plugin.native.setLanguage(languagePreference(value)).then(() => this.display()).catch(error => {
          dropdown.setValue(this.plugin.native.prefs.language ?? 'auto').setDisabled(false);
          new Notice(String(error));
        });
      });
    });
    this.layoutEditor??=new CharacterLayoutEditor(this.plugin.native);this.layoutEditor.mount(this.containerEl);
  }
}
