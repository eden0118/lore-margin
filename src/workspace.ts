import {t} from './i18n';
import {characterCount, emptyScene, moveChapter, readableTitle, STATUS_LABELS, type Chapter, type Character, type Novel, type Scene, type SceneStatus} from './model';
import {NovelRepository} from './repository';

export interface WorkspaceHost {
  renderMarkdown(source: string, target: HTMLElement, path: string): Promise<void>;
  openEditor(path: string): Promise<void>;
  prompt(title: string, value?: string): Promise<string | null>;
  confirm(title: string, message: string): Promise<boolean>;
  notify(message: string): void;
}
type Panel = 'chapters' | 'reader' | 'inspector';
type Inspector = 'scene' | 'characters';

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', text?: string): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}
export function button(text: string, onClick: () => void, className = ''): HTMLButtonElement {
  const el = element('button', `nd-button ${className}`, text);
  el.type = 'button'; el.addEventListener('click', onClick); return el;
}
function icon(name: 'book' | 'up' | 'down' | 'next' | 'previous'): SVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('fill', 'none'); svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.6'); svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(svg.namespaceURI, 'path');
  const paths = {book: 'M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-2-1-6-2-10 1Zm0 0v15', up: 'm6 14 6-6 6 6', down: 'm6 10 6 6 6-6', next: 'm9 5 7 7-7 7', previous: 'm15 5-7 7 7 7'};
  p.setAttribute('d', paths[name]); svg.append(p); return svg;
}
export function iconButton(name: Parameters<typeof icon>[0], label: string, onClick: () => void): HTMLButtonElement {
  const el = button('', onClick, 'nd-icon-button'); el.append(icon(name)); el.setAttribute('aria-label', label); el.title = label; return el;
}
export function field(label: string, value: string, multi = false): {wrapper: HTMLLabelElement; input: HTMLInputElement | HTMLTextAreaElement} {
  const wrapper = element('label', 'nd-field'); wrapper.append(element('span', 'nd-field-label', label));
  const input = multi ? element('textarea', 'nd-input') : element('input', 'nd-input');
  input.value = value;
  if (input instanceof HTMLTextAreaElement) input.rows = label === t("摘要") ? 3 : 2;
  wrapper.append(input); return {wrapper, input};
}

export class NovelWorkspace {
  private bookPath = '';
  private chapterPath = '';
  private query = '';
  private panel: Panel = 'reader';
  private inspector: Inspector = 'scene';
  private editingCharacter: Character | null = null;
  private dirty = false;
  private token = 0;
  private disposed = false;
  private status = '';
  constructor(private root: HTMLElement, readonly repo: NovelRepository, private host: WorkspaceHost) {}

  async start(): Promise<void> {
    this.root.classList.add('novel-desk');
    this.root.append(element('p', 'nd-loading', t("正在開啟小說工作台…")));
    try {
      await this.repo.initialize();
      this.bookPath = this.repo.novels.some(n => n.path === this.repo.data.selectedBook) ? this.repo.data.selectedBook : this.repo.novels[0]?.path ?? '';
      this.chooseInitialChapter(); this.render();
    } catch (error) {this.showError(error);}
  }
  destroy(): void {this.disposed = true; this.token++; this.root.replaceChildren(); this.root.classList.remove('novel-desk');}
  private get book(): Novel | undefined {return this.repo.novels.find(n => n.path === this.bookPath);}
  private get chapter(): Chapter | undefined {return this.book?.chapters.find(c => c.path === this.chapterPath);}
  private chooseInitialChapter(): void {
    const last = this.repo.getBook(this.bookPath).lastChapter;
    this.chapterPath = this.book?.chapters.find(c => c.path === last)?.path ?? this.book?.chapters[0]?.path ?? '';
  }
  private action(fn: () => Promise<void>): () => void {return () => {void this.run(fn);};}
  private async run(fn: () => Promise<void>): Promise<void> {
    try {await fn();} catch (error) {this.showError(error);}
  }
  private showError(error: unknown): void {
    const message = error instanceof Error ? error.message : t("操作未完成，請稍後重試。");
    this.host.notify(message);
    const old = this.root.querySelector('.nd-error'); old?.remove();
    const box = element('div', 'nd-error', message); box.setAttribute('role', 'alert'); this.root.prepend(box);
  }
  private async mayLeave(): Promise<boolean> {
    if (!this.dirty) return true;
    const leave = await this.host.confirm(t("尚有未儲存的設定"), t("要捨棄這次修改並切換嗎？章節原文不受影響。"));
    if (leave) this.dirty = false;
    return leave;
  }
  private markDirty(form: HTMLFormElement): void {
    form.addEventListener('input', () => {this.dirty = true; const status = form.querySelector('.nd-save-hint'); if (status) status.textContent = t("尚未儲存");});
    form.addEventListener('change', () => {this.dirty = true;});
  }
  private render(): void {
    if (this.disposed) return;
    this.token++;
    this.root.replaceChildren();
    const shell = element('div', 'nd-shell'); shell.dataset.panel = this.panel;
    shell.append(this.renderToolbar(), this.renderMobileNav());
    const body = element('div', 'nd-body');
    body.append(this.renderChapters(), this.renderReader(), this.renderInspector());
    shell.append(body);
    const footer = element('footer', 'nd-footer');
    footer.append(element('span', '', this.status || t("一個資料夾，一部小說。")));
    const status = element('span', '', this.book ? t("{0} 章 · {1} 位人物", [this.book.chapters.length, this.repo.getBook(this.bookPath).characters.length]) : t("從小說資料夾開始"));
    footer.append(status); shell.append(footer); this.root.append(shell);
  }
  private renderToolbar(): HTMLElement {
    const bar = element('header', 'nd-toolbar');
    const identity = element('div', 'nd-identity'); identity.append(icon('book'), element('span', 'nd-brand', t("小說工作台"))); bar.append(identity);
    const label = element('label', 'nd-book-picker'); label.append(element('span', 'nd-sr-only', t("目前小說")));
    const select = element('select', 'nd-select'); select.setAttribute('aria-label', t("目前小說"));
    if (!this.repo.novels.length) {const option = element('option', '', t("尚無小說")); select.append(option);}
    for (const book of this.repo.novels) {const option = element('option', '', book.title); option.value = book.path; select.append(option);}
    select.value = this.bookPath;
    select.addEventListener('change', this.action(async () => {
      if (!await this.mayLeave()) {select.value = this.bookPath; return;}
      await this.repo.selectBook(select.value); this.bookPath = select.value; this.query = ''; this.editingCharacter = null; this.chooseInitialChapter(); this.render();
    })); label.append(select); bar.append(label);
    if (this.book) {
      const mode = this.repo.getBook(this.bookPath).mode;
      const modeButton = button(mode === 'reference' ? t("參考模式") : t("創作模式"), this.action(async () => {
        if (!await this.mayLeave()) return;
        const target = mode === 'reference' ? 'writing' : 'reference';
        if (target === 'writing' && !await this.host.confirm(t("開啟創作模式？"), t("開啟後可新增章節，並在 Obsidian 編輯此小說。原有內容不會自動修改。"))) return;
        await this.repo.setMode(this.bookPath, target); this.render();
      }), `nd-mode nd-mode-${mode}`);
      modeButton.title = mode === 'reference' ? t("目前保護章節原文，點此設定創作模式") : t("可新增與編輯章節，點此回到參考模式"); bar.append(modeButton);
    }
    const tools = element('div', 'nd-toolbar-actions');
    tools.append(button(t("重新整理"), this.action(async () => {
      if (!await this.mayLeave()) return;
      await this.repo.refresh();
      if (!this.book) this.bookPath = this.repo.novels[0]?.path ?? '';
      if (!this.chapter) this.chooseInitialChapter();
      this.status = t("已重新讀取資料夾"); this.render();
    })), button(t("資料夾"), this.action(async () => {
      if (!await this.mayLeave()) return;
      const root = await this.host.prompt(t("小說根目錄（Vault 內的相對路徑）"), this.repo.data.root);
      if (root === null) return;
      await this.repo.setRoot(root); this.bookPath = this.repo.novels[0]?.path ?? ''; this.chooseInitialChapter(); this.query = ''; this.render();
    })), button(t("新增小說"), this.action(async () => {
      if (!await this.mayLeave()) return;
      const name = await this.host.prompt(t("新小說名稱")); if (name === null) return;
      this.bookPath = await this.repo.createNovel(name); this.chapterPath = ''; this.query = ''; this.status = t("小說已建立，可以開始新增章節"); this.render();
    }), 'nd-primary'));
    bar.append(tools); return bar;
  }
  private renderMobileNav(): HTMLElement {
    const nav = element('nav', 'nd-mobile-nav'); nav.setAttribute('aria-label', t("工作台面板"));
    for (const [value, label] of [['chapters', t("章節")], ['reader', t("正文")], ['inspector', t("設定")]] as const) {
      const tab = button(label, () => {this.panel = value; const shell = this.root.querySelector<HTMLElement>('.nd-shell'); if (shell) shell.dataset.panel = value; nav.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === tab)));});
      tab.setAttribute('aria-pressed', String(this.panel === value)); nav.append(tab);
    }
    return nav;
  }
  private renderChapters(): HTMLElement {
    const sidebar = element('aside', 'nd-chapters'); sidebar.setAttribute('aria-label', t("章節列表"));
    const heading = element('div', 'nd-panel-heading'); heading.append(element('h2', '', t("章節")), element('span', 'nd-count', String(this.book?.chapters.length ?? 0))); sidebar.append(heading);
    const searchLabel = element('label', 'nd-search-label'); searchLabel.append(element('span', 'nd-sr-only', t("搜尋章節")));
    const search = element('input', 'nd-input nd-search'); search.type = 'search'; search.placeholder = t("搜尋章名或章號"); search.value = this.query; search.setAttribute('aria-label', t("搜尋章節")); searchLabel.append(search); sidebar.append(searchLabel);
    const list = element('div', 'nd-chapter-list'); list.setAttribute('role', 'list'); sidebar.append(list);
    this.renderChapterRows(list);
    search.addEventListener('input', () => {this.query = search.value; this.renderChapterRows(list);});
    const add = button(t("＋ 新增章節"), this.action(async () => {
      if (!this.book || !await this.mayLeave()) return;
      const title = await this.host.prompt(t("章節標題")); if (title === null) return;
      this.chapterPath = await this.repo.createChapter(this.book, title); this.panel = 'reader'; this.status = t("章節已建立"); this.render();
    }), 'nd-add-chapter');
    add.disabled = !this.book || this.repo.getBook(this.bookPath).mode !== 'writing';
    if (add.disabled) add.title = t("參考模式保護原文；切換創作模式後可新增章節");
    sidebar.append(add);
    sidebar.append(element('p', 'nd-root-caption', t("作品位置：{0}/", [this.repo.data.root])));
    return sidebar;
  }
  private renderChapterRows(list: HTMLElement): void {
    list.replaceChildren();
    const book = this.book;
    if (!book) {list.append(element('p', 'nd-empty-caption', t("選擇小說根目錄，或建立你的第一部小說。"))); return;}
    const query = this.query.trim().toLocaleLowerCase();
    const chapters = book.chapters.filter(c => `${c.title} ${c.filename} ${c.number ?? ''}`.toLocaleLowerCase().includes(query));
    if (!chapters.length) list.append(element('p', 'nd-empty-caption', query ? t("沒有符合的章節。") : t("這部小說還沒有章節。")));
    for (const chapter of chapters) {
      const row = element('div', 'nd-chapter-row'); row.setAttribute('role', 'listitem'); row.dataset.path = chapter.path;
      if (chapter.path === this.chapterPath) row.classList.add('is-active');
      const pick = button('', this.action(async () => {await this.selectChapter(chapter.path);}), 'nd-chapter-pick');
      pick.setAttribute('aria-current', chapter.path === this.chapterPath ? 'true' : 'false');
      pick.append(element('span', 'nd-chapter-number', chapter.number !== null ? String(chapter.number).padStart(2, '0') : '·'));
      const title = element('span', 'nd-chapter-copy'); title.append(element('span', 'nd-chapter-title', chapter.title));
      const meta = this.repo.getBook(book.path).scenes[chapter.path];
      title.append(element('span', 'nd-chapter-summary', meta?.summary || t("尚未填寫摘要"))); pick.append(title);
      const status = element('span', `nd-status-dot nd-status-${meta?.status ?? 'planned'}`); status.title = STATUS_LABELS[meta?.status ?? 'planned']; pick.append(status); row.append(pick);
      const movements = element('div', 'nd-order-buttons');
      const position = book.chapters.findIndex(c => c.path === chapter.path);
      const up = iconButton('up', t("上移「{0}」", [chapter.title]), this.action(async () => {await this.move(chapter.path, position - 1);}));
      const down = iconButton('down', t("下移「{0}」", [chapter.title]), this.action(async () => {await this.move(chapter.path, position + 1);}));
      up.disabled = position === 0; down.disabled = position === book.chapters.length - 1; movements.append(up, down); row.append(movements);
      row.draggable = true;
      row.addEventListener('dragstart', event => {event.dataTransfer?.setData('application/x-novel-desk-chapter', chapter.path); if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';});
      row.addEventListener('dragover', event => {if (event.dataTransfer?.types.includes('application/x-novel-desk-chapter')) event.preventDefault();});
      row.addEventListener('drop', event => {
        const from = event.dataTransfer?.getData('application/x-novel-desk-chapter'); if (!from) return;
        event.preventDefault(); void this.run(async () => {if (!await this.mayLeave()) return; await this.repo.saveOrder(book.path, moveChapter(book.chapters.map(c => c.path), from, chapter.path)); this.status = t("已儲存閱讀順序，原檔名保持不變"); this.render();});
      }); list.append(row);
    }
  }
  private async selectChapter(path: string): Promise<void> {
    if (path === this.chapterPath || !await this.mayLeave()) return;
    this.chapterPath = path; this.panel = 'reader'; this.editingCharacter = null;
    this.render(); await this.repo.saveLastChapter(this.bookPath, path);
  }
  private async move(path: string, target: number): Promise<void> {
    const book = this.book; const next = book?.chapters[target];
    if (!book || !next || !await this.mayLeave()) return;
    await this.repo.saveOrder(book.path, moveChapter(book.chapters.map(c => c.path), path, next.path));
    this.status = t("已儲存閱讀順序，原檔名保持不變"); this.render();
  }
  private renderReader(): HTMLElement {
    const reader = element('main', 'nd-reader'); reader.setAttribute('aria-label', t("小說正文"));
    const book = this.book; const chapter = this.chapter;
    const tools = element('div', 'nd-reader-toolbar');
    const title = element('span', 'nd-reader-label', chapter ? chapter.filename.replace(/\.md$/i, '') : t("正文")); tools.append(title);
    const actions = element('div', 'nd-reader-actions');
    const position = book?.chapters.findIndex(c => c.path === chapter?.path) ?? -1;
    const previous = iconButton('previous', t("上一章"), this.action(async () => {const p = book?.chapters[position - 1]; if (p) await this.selectChapter(p.path);}));
    const next = iconButton('next', t("下一章"), this.action(async () => {const p = book?.chapters[position + 1]; if (p) await this.selectChapter(p.path);}));
    previous.disabled = position <= 0; next.disabled = !book || position < 0 || position >= book.chapters.length - 1;
    actions.append(previous, next);
    const edit = button(t("編輯正文"), this.action(async () => {if (chapter && this.repo.getBook(this.bookPath).mode === 'writing') await this.host.openEditor(chapter.path);}));
    edit.disabled = !chapter || this.repo.getBook(this.bookPath).mode !== 'writing'; if (edit.disabled) edit.title = t("參考模式保護原文"); actions.append(edit);
    const compile = button(t("匯出全文"), this.action(async () => {if (!book || !await this.mayLeave()) return; const path = await this.repo.compile(book); this.status = t("已匯出：{0}", [path]); this.host.notify(this.status); this.render();}));
    compile.disabled = !book?.chapters.length; actions.append(compile); tools.append(actions); reader.append(tools);
    const body = element('div', 'nd-reader-scroll'); body.tabIndex = 0; body.setAttribute('aria-label', t("正文閱讀區"));
    const article = element('article', 'nd-manuscript'); body.append(article); reader.append(body);
    if (!chapter) {
      article.classList.add('nd-empty-reader'); article.append(icon('book'), element('h1', '', book ? book.title : t("給故事一個開始")), element('p', '', book ? t("從左側選擇章節，或在創作模式新增第一章。") : t("選擇小說資料夾，讓章節、人物與靈感各就其位。")));
      return reader;
    }
    article.append(element('p', 'nd-loading', t("正在讀取章節…")));
    const current = this.token;
    void this.repo.port.read(chapter.path).then(async source => {
      if (this.disposed || current !== this.token) return;
      article.replaceChildren();
      const meta = element('div', 'nd-document-meta');
      meta.append(element('span', '', `${position + 1} / ${book?.chapters.length ?? 0}`), element('span', '', t("{0} 字元（不含空白）", [characterCount(source).toLocaleString()]))); article.append(meta);
      const content = element('div', 'nd-prose'); article.append(content);
      if (!/^#\s/m.test(source)) content.append(element('h1', '', readableTitle(source, chapter.title)));
      await this.host.renderMarkdown(source, content, chapter.path);
    }).catch(error => {if (!this.disposed && current === this.token) {article.replaceChildren(element('p', 'nd-error', error instanceof Error ? error.message : t("無法讀取章節。")));}});
    return reader;
  }
  private renderInspector(): HTMLElement {
    const panel = element('aside', 'nd-inspector'); panel.setAttribute('aria-label', t("場景與人物設定"));
    const tabs = element('nav', 'nd-inspector-tabs'); tabs.setAttribute('aria-label', t("設定類型"));
    for (const [value, label] of [['scene', t("場景")], ['characters', t("人物")]] as const) {
      const tab = button(label, this.action(async () => {if (!await this.mayLeave()) return; this.inspector = value; this.editingCharacter = null; this.render();}));
      tab.setAttribute('aria-pressed', String(this.inspector === value)); tabs.append(tab);
    }
    panel.append(tabs);
    const content = element('div', 'nd-inspector-scroll'); panel.append(content);
    if (!this.book) {content.append(element('p', 'nd-empty-caption', t("選擇小說後，可在此整理場景與人物。"))); return panel;}
    if (this.inspector === 'scene') this.renderSceneForm(content); else this.renderCharacters(content);
    return panel;
  }
  private renderSceneForm(target: HTMLElement): void {
    const chapter = this.chapter; if (!chapter) {target.append(element('p', 'nd-empty-caption', t("選擇章節，記下這場戲的目的。"))); return;}
    const data = this.repo.getBook(this.bookPath);
    const scene = data.scenes[chapter.path] ?? emptyScene();
    target.append(element('h2', 'nd-inspector-title', t("這一場戲")), element('p', 'nd-caption', t("記下情節與人物，章節原文保持不變。")));
    const form = element('form', 'nd-form'); this.markDirty(form);
    const summary = field(t("摘要"), scene.summary, true); const purpose = field(t("場景目的"), scene.purpose, true); const location = field(t("地點"), scene.location);
    form.append(summary.wrapper, purpose.wrapper);
    const statusLabel = element('label', 'nd-field'); statusLabel.append(element('span', 'nd-field-label', t("寫作狀態")));
    const status = element('select', 'nd-select');
    for (const [key, label] of Object.entries(STATUS_LABELS)) {const option = element('option', '', label); option.value = key; status.append(option);} status.value = scene.status; statusLabel.append(status);
    form.append(statusLabel, location.wrapper);
    const povLabel = element('label', 'nd-field'); povLabel.append(element('span', 'nd-field-label', t("視角人物")));
    const pov = element('select', 'nd-select'); const none = element('option', '', t("未指定")); none.value = ''; pov.append(none);
    for (const character of data.characters) {const option = element('option', '', character.name); option.value = character.id; pov.append(option);} pov.value = scene.pov; povLabel.append(pov); form.append(povLabel);
    const group = element('fieldset', 'nd-cast'); group.append(element('legend', '', t("出場人物")));
    const characterInputs: {id: string; input: HTMLInputElement}[] = [];
    if (!data.characters.length) group.append(element('p', 'nd-caption', t("先到「人物」新增角色，再與章節連結。")));
    for (const character of data.characters) {const label = element('label', 'nd-checkbox-label'); const input = element('input'); input.type = 'checkbox'; input.checked = scene.characterIds.includes(character.id); label.append(input, element('span', '', character.name)); group.append(label); characterInputs.push({id: character.id, input});} form.append(group);
    const footer = element('div', 'nd-form-footer'); const save = element('button', 'nd-button nd-primary', t("儲存場景")); save.type = 'submit'; const hint = element('span', 'nd-save-hint', data.scenes[chapter.path] ? t("已儲存") : t("尚未儲存")); hint.setAttribute('aria-live', 'polite'); footer.append(save, hint); form.append(footer);
    form.addEventListener('submit', event => {event.preventDefault(); save.disabled = true; void this.run(async () => {
      const next: Scene = {summary: summary.input.value, purpose: purpose.input.value, location: location.input.value, pov: pov.value, status: status.value as SceneStatus, characterIds: characterInputs.filter(c => c.input.checked).map(c => c.id)};
      try {await this.repo.saveScene(this.bookPath, chapter.path, next); this.dirty = false; this.status = t("場景資訊已儲存"); this.render();} finally {save.disabled = false;}
    });}); target.append(form);
  }
  private renderCharacters(target: HTMLElement): void {
    const data = this.repo.getBook(this.bookPath);
    const heading = element('div', 'nd-panel-heading'); heading.append(element('h2', '', t("人物設定")), element('span', 'nd-count', String(data.characters.length))); target.append(heading);
    if (this.editingCharacter) {this.renderCharacterForm(target, this.editingCharacter); return;}
    target.append(element('p', 'nd-caption', t("這部小說的人物與別名，隨時在正文旁查看。")));
    target.append(button(t("＋ 新增人物"), () => {this.editingCharacter = {id: globalThis.crypto?.randomUUID?.() ?? `character-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: '', aliases: '', motivation: '', details: ''}; this.render();}, 'nd-add-character'));
    if (!data.characters.length) target.append(element('div', 'nd-empty-character', t("誰會出現在你的故事裡？先新增一位人物。")));
    for (const character of data.characters) {
      const card = element('section', 'nd-character-card'); card.append(element('h3', '', character.name));
      if (character.aliases) card.append(element('p', 'nd-character-aliases', t("別名：{0}", [character.aliases])));
      if (character.motivation) card.append(element('p', 'nd-character-motivation', character.motivation));
      if (character.details) card.append(element('p', 'nd-character-details', character.details));
      const appearances = this.book?.chapters.filter(c => {const scene = data.scenes[c.path]; return scene?.characterIds.includes(character.id) || scene?.pov === character.id;}) ?? [];
      const linked = element('div', 'nd-appearances'); linked.append(element('span', 'nd-field-label', t("已關聯 {0} 章", [appearances.length])));
      for (const chapter of appearances) linked.append(button(chapter.title, this.action(async () => {await this.selectChapter(chapter.path);}), 'nd-link-button'));
      card.append(linked, button(t("編輯人物"), () => {this.editingCharacter = {...character}; this.render();})); target.append(card);
    }
  }
  private renderCharacterForm(target: HTMLElement, character: Character): void {
    const form = element('form', 'nd-form'); this.markDirty(form);
    const name = field(t("姓名"), character.name); name.input.required = true; name.input.maxLength = 100;
    const aliases = field(t("別名／稱呼"), character.aliases); const motivation = field(t("動機與目標"), character.motivation, true); const details = field(t("人物設定"), character.details, true);
    form.append(name.wrapper, aliases.wrapper, motivation.wrapper, details.wrapper);
    const actions = element('div', 'nd-form-footer'); const save = element('button', 'nd-button nd-primary', t("儲存人物")); save.type = 'submit';
    actions.append(save, button(t("取消"), this.action(async () => {if (!await this.mayLeave()) return; this.editingCharacter = null; this.render();})), element('span', 'nd-save-hint', '')); form.append(actions);
    form.addEventListener('submit', event => {event.preventDefault(); save.disabled = true; void this.run(async () => {try {
      await this.repo.saveCharacter(this.bookPath, {...character, name: name.input.value, aliases: aliases.input.value, motivation: motivation.input.value, details: details.input.value});
      this.dirty = false; this.editingCharacter = null; this.status = t("人物設定已儲存"); this.render();
    } finally {save.disabled = false;}});}); target.append(form);
  }
}
