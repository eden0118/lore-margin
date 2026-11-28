import {t} from './i18n';
import {validateCharacterLayout,type CharacterLayout} from './character-layout';
import {loadNativePreferences,type NativePreferences} from './native-model';
import {chapterFilename, discoverNovels, emptyBook, emptyData, loadDeskData, normalizedRoot, safeName, type BookData, type Character, type CharacterState, type DeskData, type FileInfo, type Novel, type OutlineBeat, type Scene, type StoryEvent} from './model';
import {moveStoryItem} from './story';

function isRecord(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}

export interface StoragePort {
  loadData(): Promise<unknown>;
  saveData(data: DeskData): Promise<void>;
  list(): Promise<{folders: string[]; files: FileInfo[]}>;
  read(path: string): Promise<string>;
  createFolder(path: string): Promise<void>;
  createFile(path: string, source: string): Promise<void>;
  exportFile(name: string, source: string): Promise<string>;
}
export class NovelRepository {
  data: DeskData = emptyData();
  novels: Novel[] = [];
  private queue: Promise<void> = Promise.resolve();
  private listeners = new Set<() => void>();
  constructor(readonly port: StoragePort) {}
  async initialize(): Promise<void> {this.data = loadDeskData(await this.port.loadData()); await this.refresh();}
  async refresh(): Promise<void> {
    const {folders, files} = await this.port.list();
    this.novels = discoverNovels(this.data.root, folders, files, this.data.books);
    this.emit();
  }
  subscribe(listener: () => void): () => void {this.listeners.add(listener); return () => this.listeners.delete(listener);}
  private emit(): void {for (const listener of this.listeners) {try {listener();} catch (error) {console.error('[LoreMargin] View update failed', error);}}}
  getBook(path: string): BookData {return this.data.books[path] ?? emptyBook();}
  async transaction(change: (draft: DeskData) => void): Promise<void> {
    const operation = this.queue.then(async () => {
      const draft = structuredClone(this.data);
      change(draft);
      await this.port.saveData(draft);
      this.data = draft;
      this.emit();
    });
    this.queue = operation.catch(() => undefined);
    return operation;
  }
  async saveCharacterLayout(input:CharacterLayout):Promise<void>{return this.patchNativePreferences({characterLayout:validateCharacterLayout(input)});}
  /** Apply against the latest saved preferences without replacing unrelated data. */
  async patchNativePreferences(patch:Partial<NativePreferences>|((latest:NativePreferences)=>Partial<NativePreferences>),rootInput?:string):Promise<void>{
    const changes=typeof patch==='function'?patch:structuredClone(patch);
    const rootOverride=rootInput===undefined?undefined:normalizedRoot(rootInput);
    const operation=this.queue.then(async()=>{
      const raw=await this.port.loadData(),loaded=loadDeskData(raw);
      const source=isRecord(raw)?raw:emptyData();
      const latest=loaded.native??loadNativePreferences(undefined);
      const previous=isRecord(source.native)?source.native:latest;
      const delta=typeof changes==='function'?changes(latest):changes;
      const native:Record<string,unknown>={...previous,...delta};
      if(delta.sources){
        const sources=isRecord(previous.sources)?{...previous.sources}:{};
        for(const [book,folders] of Object.entries(delta.sources))sources[book]={...(isRecord(sources[book])?sources[book]:{}),...folders};
        native.sources=sources;
      }
      const root=rootOverride??loaded.root;
      // The persisted object carries raw legacy fields, not just the normalized DeskData view.
      await this.port.saveData({...source,schema:1,root,native} as unknown as DeskData);
      this.data={...this.data,root,native:loadNativePreferences(native)};this.emit();
    });this.queue=operation.catch(()=>undefined);return operation;
  }
  private async updateBook(path: string, change: (book: BookData) => void): Promise<void> {
    await this.transaction(data => {const book = data.books[path] ?? emptyBook(); change(book); data.books[path] = book;});
  }
  async setRoot(root: string): Promise<void> {const normalized = normalizedRoot(root); await this.transaction(d => {d.root = normalized; d.selectedBook = '';}); await this.refresh();}
  async selectBook(path: string): Promise<void> {await this.transaction(d => {d.selectedBook = path;});}
  async setMode(path: string, mode: 'reference' | 'writing'): Promise<void> {await this.updateBook(path, b => {b.mode = mode;});}
  async saveScene(book: string, chapter: string, scene: Scene): Promise<void> {await this.updateBook(book, b => {b.scenes[chapter] = structuredClone(scene);});}
  async saveOrder(book: string, order: string[]): Promise<void> {await this.updateBook(book, b => {b.order = [...order];}); await this.refresh();}
  async saveLastChapter(book: string, chapter: string): Promise<void> {await this.updateBook(book, b => {b.lastChapter = chapter;});}
  async saveCharacter(book: string, character: Character): Promise<void> {
    if (!character.name.trim()) throw new Error(t("請填寫人物姓名。"));
    await this.updateBook(book, b => {
      if (b.characters.some(c => c.id !== character.id && c.name.trim() === character.name.trim())) throw new Error(t("這部小說已有相同姓名的人物，請編輯現有的人物。"));
      const cleaned = {...character, name: character.name.trim()};
      const index = b.characters.findIndex(c => c.id === character.id);
      if (index < 0) b.characters.push(cleaned); else b.characters[index] = cleaned;
    });
  }
  async saveBeat(book: string, beat: OutlineBeat): Promise<void> {
    if (!beat.title.trim()) throw new Error(t("請填寫大綱標題。"));
    await this.updateBook(book, b => {const list = b.outline ?? []; const i = list.findIndex(x => x.id === beat.id); if (i < 0) list.push({...beat}); else list[i] = {...beat}; b.outline = list;});
  }
  async focusBeat(book: string, id: string): Promise<void> {await this.updateBook(book, b => {b.focusBeatId = id;});}
  async moveBeat(book: string, id: string, direction: -1 | 1): Promise<void> {await this.updateBook(book, b => {b.outline = moveStoryItem(b.outline ?? [], id, direction);});}
  async deleteBeat(book: string, id: string): Promise<void> {await this.updateBook(book, b => {b.outline = (b.outline ?? []).filter(x => x.id !== id); if (b.focusBeatId === id) b.focusBeatId = '';});}
  async saveEvent(book: string, event: StoryEvent): Promise<void> {
    if (!event.title.trim()) throw new Error(t("請填寫事件標題。"));
    await this.updateBook(book, b => {const list = b.timeline ?? []; const i = list.findIndex(x => x.id === event.id); if (i < 0) list.push({...event}); else list[i] = {...event}; b.timeline = list;});
  }
  async moveEvent(book: string, id: string, direction: -1 | 1): Promise<void> {await this.updateBook(book, b => {b.timeline = moveStoryItem(b.timeline ?? [], id, direction);});}
  async deleteEvent(book: string, id: string): Promise<void> {await this.updateBook(book, b => {
    if ((b.characterStates ?? []).some(s => s.eventId === id)) throw new Error(t("此事件有已儲存的人物狀態，請先調整狀態的時間點，再刪除事件。"));
    b.timeline = (b.timeline ?? []).filter(x => x.id !== id);
  });}
  async saveCharacterState(book: string, state: CharacterState): Promise<void> {
    await this.updateBook(book, b => {
      if (!b.characters.some(c => c.id === state.characterId) || !(b.timeline ?? []).some(e => e.id === state.eventId)) throw new Error(t("請先選擇有效的人物與故事時間點。"));
      const list = b.characterStates ?? []; const source = list.findIndex(s => s.id === state.id); const target = list.findIndex(s => s.characterId === state.characterId && s.eventId === state.eventId);
      if (source >= 0 && target >= 0 && source !== target) throw new Error(t("目標時點已有人物狀態，請直接編輯該時點的紀錄。"));
      const i = source >= 0 ? source : target;
      if (i < 0) list.push({...state}); else list[i] = {...state}; b.characterStates = list;
    });
  }
  async createNovel(name: string): Promise<string> {
    const path = `${this.data.root}/${safeName(name)}`;
    if (this.novels.some(n => n.path === path)) throw new Error(t("已有同名小說，請使用其他名稱。"));
    await this.port.createFolder(path);
    await this.setMode(path, 'writing');
    await this.refresh(); await this.selectBook(path);
    return path;
  }
  async createChapter(book: Novel, title: string): Promise<string> {
    if (this.getBook(book.path).mode !== 'writing') throw new Error(t("參考模式不會新增或修改章節；請先切換創作模式。"));
    const filename = chapterFilename(book.chapters, title);
    const path = `${book.path}/${filename}`;
    await this.port.createFile(path, `# ${title.trim()}\n\n`);
    if (this.getBook(book.path).order.length) await this.updateBook(book.path, b => {b.order.push(path);});
    await this.refresh(); return path;
  }
  async compile(book: Novel): Promise<string> {
    const chapters: string[] = [];
    for (const chapter of book.chapters) chapters.push((await this.port.read(chapter.path)).trim());
    return this.port.exportFile(safeName(book.title), `# ${book.title}\n\n${chapters.join('\n\n---\n\n')}\n`);
  }
}
