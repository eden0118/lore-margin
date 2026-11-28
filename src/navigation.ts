import {t, language, onLanguageChanged} from './i18n';
import {STATUS_LABELS, moveChapter, type Novel} from './model';
import {NovelRepository} from './repository';
import {button, element, iconButton, type WorkspaceHost} from './workspace';
export type NavigationHost = Pick<WorkspaceHost, 'prompt' | 'confirm' | 'notify'> & {openChapter(path: string): Promise<void>};
export class ChapterNavigation {
  private query = '';
  private chapterPath = '';
  private unsubscribe?: () => void;
  private stopLanguage?: () => void;
  constructor(private root: HTMLElement, private repo: NovelRepository, private host: NavigationHost) {}
  async start(): Promise<void> {
    this.stopLanguage = onLanguageChanged(() => {this.render();});
    this.root.classList.add('novel-desk', 'novel-navigation');
    try {await this.repo.initialize(); this.unsubscribe = this.repo.subscribe(() => this.render()); this.render();} catch (error) {this.fail(error);}
  }
  destroy(): void {this.stopLanguage?.(); this.unsubscribe?.(); this.root.replaceChildren();}
  setActiveFile(path: string): void {if (this.chapterPath === path) return; this.chapterPath = path; this.render();}
  private get book(): Novel | undefined {return this.repo.novels.find(n => n.path === this.repo.data.selectedBook) ?? this.repo.novels[0];}
  private action(fn: () => Promise<void>): () => void {return () => {void fn().catch(e => this.fail(e));};}
  private fail(error: unknown): void {const message = error instanceof Error ? error.message : t("操作未完成。"); this.host.notify(message);}
  private render(): void {
    this.root.lang = language();
    this.root.replaceChildren(); const book = this.book;
    const panel = element('div', 'nd-chapters');
    const picker = element('label', 'st-book-label'); picker.append(element('span', 'nd-sr-only', t("章節所屬小說")));
    const select = element('select', 'nd-select'); select.setAttribute('aria-label', t("章節所屬小說"));
    if (!this.repo.novels.length) select.append(element('option', '', t("尚無小說")));
    for (const novel of this.repo.novels) {const option = element('option', '', novel.title); option.value = novel.path; select.append(option);} select.value = book?.path ?? '';
    select.addEventListener('change', this.action(async () => {this.query = ''; await this.repo.selectBook(select.value);})); picker.append(select); panel.append(picker);
    const tools = element('div', 'st-nav-actions');
    tools.append(button(t("新增小說"), this.action(async () => {const name = await this.host.prompt(t("新小說名稱")); if (name !== null) await this.repo.createNovel(name);})), button(t("資料夾"), this.action(async () => {const root = await this.host.prompt(t("小說根目錄"), this.repo.data.root); if (root !== null) await this.repo.setRoot(root);})), button(t("重新整理"), this.action(async () => {await this.repo.refresh();})));
    panel.append(tools);
    const heading = element('div', 'nd-panel-heading'); heading.append(element('h2', '', t("章節")), element('span', 'nd-count', `${book?.chapters.length ?? 0}`)); panel.append(heading);
    const label = element('label', 'nd-search-label'); label.append(element('span', 'nd-sr-only', t("搜尋章節")));
    const search = element('input', 'nd-input'); search.type = 'search'; search.placeholder = t("搜尋章名或章號"); search.value = this.query; search.setAttribute('aria-label', t("搜尋章節")); label.append(search); panel.append(label);
    const list = element('div', 'nd-chapter-list'); list.setAttribute('role', 'list'); panel.append(list); this.rows(list, book);
    search.addEventListener('input', () => {this.query = search.value; this.rows(list, book);});
    const add = button(t("＋ 新增章節"), this.action(async () => {if (!book) return; const title = await this.host.prompt(t("章節標題")); if (title !== null) {const path = await this.repo.createChapter(book, title); await this.host.openChapter(path);}}), 'nd-add-chapter');
    add.disabled = !book || this.repo.getBook(book.path).mode !== 'writing'; if (add.disabled) add.title = t("參考模式保護章節原文"); panel.append(add);
    if (book) panel.append(button(this.repo.getBook(book.path).mode === 'reference' ? t("參考模式 · 原文受保護") : t("創作模式"), this.action(async () => {
      const current = this.repo.getBook(book.path).mode;
      if (current === 'reference' && !await this.host.confirm(t("開啟創作模式？"), t("開啟後可新增章節，並在原生編輯器編寫正文。"))) return;
      await this.repo.setMode(book.path, current === 'reference' ? 'writing' : 'reference');
    }), 'st-mode-button'));
    panel.append(element('p', 'nd-root-caption', `${this.repo.data.root}/`)); this.root.append(panel);
  }
  private rows(list: HTMLElement, book: Novel | undefined): void {
    list.replaceChildren(); if (!book) {list.append(element('p', 'nd-empty-caption', t("選擇作品資料夾，或建立第一部小說。"))); return;}
    const filtered = book.chapters.filter(c => `${c.filename} ${c.title}`.toLowerCase().includes(this.query.toLowerCase()));
    if (!filtered.length) list.append(element('p', 'nd-empty-caption', this.query ? t("沒有符合的章節。") : t("這部小說還沒有章節。")));
    for (const chapter of filtered) {
      const row = element('div', 'nd-chapter-row'); row.dataset.path = chapter.path; row.setAttribute('role', 'listitem');
      if (chapter.path === this.chapterPath) row.classList.add('is-active');
      const pick = button('', this.action(async () => {await this.host.openChapter(chapter.path);}), 'nd-chapter-pick');
      pick.setAttribute('aria-current', String(chapter.path === this.chapterPath));
      pick.append(element('span', 'nd-chapter-number', chapter.number === null ? '·' : String(chapter.number).padStart(2, '0')));
      const copy = element('span', 'nd-chapter-copy'); copy.append(element('span', 'nd-chapter-title', chapter.title));
      const scene = this.repo.getBook(book.path).scenes[chapter.path];
      copy.append(element('span', 'nd-chapter-summary', scene?.summary || '')); pick.append(copy);
      const dot = element('span', `nd-status-dot nd-status-${scene?.status ?? 'planned'}`); dot.title = STATUS_LABELS[scene?.status ?? 'planned']; pick.append(dot); row.append(pick);
      const index = book.chapters.findIndex(c => c.path === chapter.path);
      const actions = element('div', 'nd-order-buttons');
      for (const [direction, icon, title] of [[-1, 'up', t("上移")], [1, 'down', t("下移")]] as const) {
        const move = iconButton(icon, `${title}「${chapter.title}」`, this.action(async () => {const target = book.chapters[index + direction]; if (target) await this.repo.saveOrder(book.path, moveChapter(book.chapters.map(c => c.path), chapter.path, target.path));}));
        move.disabled = !book.chapters[index + direction]; actions.append(move);
      }
      row.append(actions); list.append(row);
    }
  }
}
