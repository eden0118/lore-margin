import {t, language, onLanguageChanged} from './i18n';
import {emptyBook, STATUS_LABELS, type BookData, type Character, type CharacterState, type Novel, type OutlineBeat, type StoryEvent, type SceneStatus} from './model';
import {NovelRepository} from './repository';
import {characterConcerns, characterStateAt, newId} from './story';
import {button, element, field, type WorkspaceHost} from './workspace';
export type StoryHost = Pick<WorkspaceHost, 'confirm' | 'notify'> & {openChapter(path: string): Promise<void>};
type Tab = 'outline' | 'timeline' | 'characters';
type Edit = {kind: 'beat'; item: OutlineBeat} | {kind: 'event'; item: StoryEvent} | {kind: 'character'; item: Character} | {kind: 'state'; item: CharacterState};
export class StorySidebar {
  private tab: Tab = 'outline';
  private bookPath = '';
  private chapterPath = '';
  private eventId = '';
  private characterId = '';
  private editing: Edit | null = null;
  private dirty = false;
  private following = true;
  private pendingPath = '';
  private unsubscribe?: () => void;
  private stopLanguage?: () => void;
  constructor(private root: HTMLElement, readonly repo: NovelRepository, private host: StoryHost) {}
  async start(): Promise<void> {
    this.stopLanguage = onLanguageChanged(() => {if (!this.dirty) this.render();});
    this.root.classList.add('novel-desk', 'novel-story-sidebar');
    try {
      await this.repo.initialize(); this.bookPath = this.repo.data.selectedBook || this.repo.novels[0]?.path || '';
      this.unsubscribe = this.repo.subscribe(() => {if (!this.dirty) {const selected = this.repo.data.selectedBook; if (selected && selected !== this.bookPath) {this.bookPath = selected; this.chapterPath = ''; this.eventId = ''; this.editing = null;} this.render();}});
      this.render();
    } catch (error) {this.fail(error);}
  }
  destroy(): void {this.stopLanguage?.(); this.unsubscribe?.(); this.root.replaceChildren();}
  async syncToFile(path: string): Promise<void> {
    if (!this.following) return;
    const book = this.repo.novels.find(n => n.chapters.some(c => c.path === path)); if (!book) return;
    if (this.bookPath === book.path && this.chapterPath === path) return;
    if (this.dirty) {this.pendingPath = path; const status = this.root.querySelector('.st-context'); if (status) status.textContent = t("正文已切換；儲存或取消後同步側欄。"); return;}
    const changed = this.bookPath !== book.path || this.chapterPath !== path;
    this.bookPath = book.path; this.chapterPath = path;
    if (changed) {this.editing = null; this.eventId = [...(this.data.timeline ?? [])].reverse().find(e => e.chapterPath === path)?.id ?? '';}
    if (this.repo.data.selectedBook !== book.path) await this.repo.selectBook(book.path);
    this.render();
  }
  private get book(): Novel | undefined {return this.repo.novels.find(n => n.path === this.bookPath);}
  private get data(): BookData {return this.bookPath ? this.repo.getBook(this.bookPath) : emptyBook();}
  private action(fn: () => Promise<void>): () => void {return () => {void fn().catch(e => this.fail(e));};}
  private fail(error: unknown): void {const message = error instanceof Error ? error.message : t("操作未完成。"); this.host.notify(message); const node = element('p', 'nd-error', message); node.setAttribute('role', 'alert'); this.root.prepend(node);}
  private async mayLeave(): Promise<boolean> {if (!this.dirty) return true; const ok = await this.host.confirm(t("尚未儲存"), t("要捨棄目前的設定修改嗎？正文不受影響。")); if (ok) this.dirty = false; return ok;}
  private async endEdit(): Promise<void> {this.editing = null; this.dirty = false; const pending = this.pendingPath; this.pendingPath = ''; if (pending) await this.syncToFile(pending); else this.render();}
  private edit(edit: Edit): void {this.editing = edit; this.render();}
  private chapterPicker(label: string, value: string): {wrapper: HTMLLabelElement; select: HTMLSelectElement} {
    const wrapper = element('label', 'nd-field'); wrapper.append(element('span', 'nd-field-label', label));
    const select = element('select', 'nd-select'); const none = element('option', '', t("尚未對應章節")); none.value = ''; select.append(none);
    for (const chapter of this.book?.chapters ?? []) {const option = element('option', '', `${chapter.number === null ? '' : `${chapter.number} · `}${chapter.title}`); option.value = chapter.path; select.append(option);} select.value = value; wrapper.append(select); return {wrapper, select};
  }
  private chapterLink(path: string): HTMLElement | null {
    const chapter = this.book?.chapters.find(c => c.path === path); if (!chapter) return null;
    return button(`${chapter.number === null ? '' : t("第 {0} 章 · ", [chapter.number])}${chapter.title}`, this.action(async () => {await this.host.openChapter(path);}), 'st-chapter-link');
  }
  private render(): void {
    this.root.lang = language();
    this.root.replaceChildren();
    const shell = element('div', 'st-shell');
    const header = element('header', 'st-header');
    const label = element('label', 'st-book-label'); label.append(element('span', 'nd-sr-only', t("故事所屬小說")));
    const select = element('select', 'nd-select'); select.setAttribute('aria-label', t("故事所屬小說"));
    if (!this.repo.novels.length) select.append(element('option', '', t("尚無小說")));
    for (const novel of this.repo.novels) {const option = element('option', '', novel.title); option.value = novel.path; select.append(option);} select.value = this.bookPath;
    select.addEventListener('change', this.action(async () => {if (!await this.mayLeave()) {select.value = this.bookPath; return;} this.bookPath = select.value; this.chapterPath = ''; this.eventId = ''; this.editing = null; await this.repo.selectBook(select.value); this.render();})); label.append(select); header.append(label);
    const followLabel = element('label', 'st-follow'); const follow = element('input'); follow.type = 'checkbox'; follow.checked = this.following; follow.addEventListener('change', () => {this.following = follow.checked;}); followLabel.append(follow, element('span', '', t("跟隨目前章節"))); header.append(followLabel);
    const chapter = this.book?.chapters.find(c => c.path === this.chapterPath);
    header.append(element('p', 'st-context', chapter ? t("正在寫：{0}", [chapter.title]) : t("從左側開啟章節，或選擇作品整理故事。"))); shell.append(header);
    const tabs = element('div', 'st-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', t("故事工具"));
    const values = [['outline', t("大綱")], ['timeline', t("時間線")], ['characters', t("人物")]] as const;
    for (const [value, name] of values) {
      const tab = button(name, this.action(async () => {if (!await this.mayLeave()) return; this.tab = value; this.editing = null; this.render();}));
      tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', String(this.tab === value)); tab.tabIndex = this.tab === value ? 0 : -1;
      tab.id = `story-tab-${value}`;
      tab.addEventListener('keydown', event => {if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const index = values.findIndex(v => v[0] === this.tab); const next = event.key === 'Home' ? 0 : event.key === 'End' ? 2 : (index + (event.key === 'ArrowRight' ? 1 : -1) + 3) % 3; const item = values[next]; if (item) void this.action(async () => {if (!await this.mayLeave()) return; this.tab = item[0]; this.editing = null; this.render(); this.root.querySelector<HTMLButtonElement>(`#story-tab-${item[0]}`)?.focus();})();});
      tabs.append(tab);
    }
    shell.append(tabs);
    const content = element('div', 'st-content'); content.setAttribute('role', 'tabpanel'); content.tabIndex = 0; content.id = `story-panel-${this.tab}`; content.setAttribute('aria-labelledby', `story-tab-${this.tab}`); shell.append(content);
    if (!this.book) content.append(element('p', 'nd-empty-caption', t("先從小說章節側欄選擇作品資料夾。")));
    else if (this.editing) this.renderForm(content, this.editing);
    else if (this.tab === 'outline') this.renderOutline(content);
    else if (this.tab === 'timeline') this.renderTimeline(content);
    else this.renderPeople(content);
    this.root.append(shell);
  }
  private renderOutline(target: HTMLElement): void {
    const beats = this.data.outline ?? [];
    const focus = beats.find(b => b.id === this.data.focusBeatId) ?? beats.find(b => b.status !== 'finished');
    const focusBox = element('section', 'st-focus'); focusBox.append(element('p', 'st-eyebrow', t("目前推進")));
    focusBox.append(element('h2', '', focus?.title || t("接下來，故事要往哪裡走？")));
    if (focus) {focusBox.append(element('p', '', focus.notes || t("替這段情節記下目的與下一步。"))); const link = this.chapterLink(focus.chapterPath); if (link) focusBox.append(link); focusBox.append(button(t("編輯這段大綱"), () => this.edit({kind: 'beat', item: {...focus}})));}
    target.append(focusBox);
    const toolbar = element('div', 'st-section-heading'); toolbar.append(element('h2', '', t("故事大綱")), button(t("＋ 新增"), () => this.edit({kind: 'beat', item: {id: newId(), title: '', section: '', notes: '', chapterPath: this.chapterPath, status: 'planned'}}))); target.append(toolbar);
    const list = element('ol', 'st-outline-list');
    let section = '';
    for (const [index, beat] of beats.entries()) {
      const item = element('li', `st-beat ${beat.status === 'finished' ? 'is-finished' : ''}`); item.dataset.id = beat.id;
      if (beat.section && beat.section !== section) {item.append(element('p', 'st-section-label', beat.section)); section = beat.section;}
      const title = element('div', 'st-item-title'); title.append(element('span', 'st-ordinal', String(index + 1).padStart(2, '0')), element('h3', '', beat.title)); item.append(title);
      if (beat.notes) item.append(element('p', 'st-notes', beat.notes));
      const meta = element('div', 'st-item-meta'); meta.append(element('span', `st-status st-status-${beat.status}`, STATUS_LABELS[beat.status])); const link = this.chapterLink(beat.chapterPath); if (link) meta.append(link); item.append(meta);
      const actions = element('div', 'st-item-actions');
      actions.append(button(t("編輯"), () => this.edit({kind: 'beat', item: {...beat}})), button(beat.id === this.data.focusBeatId ? t("目前目標") : t("設為目標"), this.action(async () => {await this.repo.focusBeat(this.bookPath, beat.id);})), button(beat.status === 'finished' ? t("重新開啟") : t("完成"), this.action(async () => {await this.repo.saveBeat(this.bookPath, {...beat, status: beat.status === 'finished' ? 'draft' : 'finished'}); if (this.data.focusBeatId === beat.id && beat.status !== 'finished') await this.repo.focusBeat(this.bookPath, beats.find((b, i) => i > index && b.status !== 'finished')?.id ?? '');})));
      this.orderButtons(actions, index, beats.length, direction => this.repo.moveBeat(this.bookPath, beat.id, direction)); item.append(actions); list.append(item);
    }
    target.append(list); if (!beats.length) target.append(element('p', 'nd-empty-caption', t("先記下一個你想推進的情節。大綱不必與章節一對一。")));
  }
  private orderButtons(parent: HTMLElement, index: number, length: number, move: (direction: -1 | 1) => Promise<void>): void {
    const up = button(t("上移"), this.action(async () => {await move(-1);})); const down = button(t("下移"), this.action(async () => {await move(1);})); up.disabled = index === 0; down.disabled = index === length - 1; parent.append(up, down);
  }
  private renderTimeline(target: HTMLElement): void {
    target.append(element('p', 'st-explanation', t("依故事實際發生的先後排列。章節可以倒敘；「十二年前」或虛構曆法也能使用。")));
    const heading = element('div', 'st-section-heading'); heading.append(element('h2', '', t("故事時間線")), button(t("＋ 新增事件"), () => this.edit({kind: 'event', item: {id: newId(), title: '', timeLabel: '', location: '', notes: '', chapterPath: this.chapterPath, characterIds: []}}))); target.append(heading);
    const list = element('ol', 'st-timeline');
    for (const [index, event] of (this.data.timeline ?? []).entries()) {
      const item = element('li', `st-event ${event.chapterPath === this.chapterPath ? 'is-current' : ''}`); item.dataset.id = event.id;
      item.append(element('p', 'st-time', event.timeLabel || t("時間點 {0}", [index + 1])), element('h3', '', event.title));
      if (event.location) item.append(element('p', 'st-event-location', event.location)); if (event.notes) item.append(element('p', 'st-notes', event.notes));
      const link = this.chapterLink(event.chapterPath); if (link) item.append(link);
      const names = event.characterIds.map(id => this.data.characters.find(c => c.id === id)?.name).filter(Boolean); if (names.length) item.append(element('p', 'st-cast-text', names.join('、')));
      const actions = element('div', 'st-item-actions'); actions.append(button(t("編輯事件"), () => this.edit({kind: 'event', item: structuredClone(event)})), button(t("對照人物"), () => {this.eventId = event.id; this.tab = 'characters'; this.render();}));
      this.orderButtons(actions, index, this.data.timeline?.length ?? 0, direction => this.repo.moveEvent(this.bookPath, event.id, direction)); item.append(actions); list.append(item);
    }
    target.append(list); if (!this.data.timeline?.length) target.append(element('p', 'nd-empty-caption', t("新增第一件事，再連結它出現在哪一章。排序由你決定，不會用日期文字猜測。")));
  }
  private renderPeople(target: HTMLElement): void {
    const heading = element('div', 'st-section-heading'); heading.append(element('h2', '', t("人物卡")), button(t("＋ 新增人物"), () => this.edit({kind: 'character', item: {id: newId(), name: '', aliases: '', motivation: '', details: ''}}))); target.append(heading);
    if (!this.data.characters.length) {target.append(element('p', 'nd-empty-caption', t("先新增人物的固定設定，再記錄不同時間點的狀態。"))); return;}
    const characterLabel = element('label', 'nd-field'); characterLabel.append(element('span', 'nd-field-label', t("人物")));
    const select = element('select', 'nd-select'); if (!this.data.characters.some(c => c.id === this.characterId)) this.characterId = this.data.characters[0]?.id ?? '';
    for (const c of this.data.characters) {const option = element('option', '', c.name); option.value = c.id; select.append(option);} select.value = this.characterId; select.addEventListener('change', () => {this.characterId = select.value; this.render();}); characterLabel.append(select); target.append(characterLabel);
    const character = this.data.characters.find(c => c.id === this.characterId); if (!character) return;
    const base = element('section', 'st-person-base'); base.append(element('h3', '', character.name)); if (character.aliases) base.append(element('p', 'st-muted', t("稱呼：{0}", [character.aliases])));
    this.definition(base, t("長期動機"), character.motivation); this.definition(base, t("個性與行為邊界"), character.details); base.append(button(t("編輯固定設定"), () => this.edit({kind: 'character', item: {...character}}))); target.append(base);
    const timeLabel = element('label', 'nd-field'); timeLabel.append(element('span', 'nd-field-label', t("對照的故事時間點")));
    const time = element('select', 'nd-select'); const blank = element('option', '', t("選擇時間點")); blank.value = ''; time.append(blank);
    for (const event of this.data.timeline ?? []) {const option = element('option', '', `${event.timeLabel ? `${event.timeLabel} · ` : ''}${event.title}`); option.value = event.id; time.append(option);} time.value = this.eventId; time.addEventListener('change', () => {this.eventId = time.value; this.render();}); timeLabel.append(time); target.append(timeLabel);
    const event = this.data.timeline?.find(e => e.id === this.eventId);
    if (!event) {target.append(element('p', 'st-explanation', t("先在時間線建立事件，便能查看這個人物「當時」的動機、知情與狀態。"))); return;}
    const state = characterStateAt(this.data, character.id, event.id);
    const at = element('section', 'st-person-state'); at.append(element('h3', '', t("這個時間點的人物")));
    if (state) {
      const anchor = this.data.timeline?.find(e => e.id === state.eventId);
      at.append(element('p', 'st-muted', state.eventId === event.id ? t("此事件已記錄狀態") : t("沿用較早紀錄：{0}；尚未補記的變化不會自行推測。", [anchor?.title ?? t("未命名事件")])));
      for (const [label, value] of [[t("當下目標"), state.goal], [t("所在位置"), state.location], [t("已知資訊"), state.knowledge], [t("身體／心理狀態"), state.condition], [t("關係狀態"), state.relationships]] as const) this.definition(at, label, value);
      this.definition(at, t("存活狀態"), {unknown: t("未設定"), alive: t("在世"), dead: t("已死亡")}[state.lifeStatus]);
    } else at.append(element('p', 'st-explanation', t("尚無此時點或更早的狀態紀錄；不會使用未來事件的設定。")));
    at.append(button(state?.eventId === event.id ? t("編輯此時點狀態") : t("記錄此時點狀態"), () => this.edit({kind: 'state', item: {id: state?.eventId === event.id ? state.id : newId(), characterId: character.id, eventId: event.id, location: state?.location ?? '', goal: state?.goal ?? '', knowledge: state?.knowledge ?? '', condition: state?.condition ?? '', relationships: state?.relationships ?? '', lifeStatus: state?.lifeStatus ?? 'unknown', concern: state?.eventId === event.id ? state.concern : '', resolved: state?.eventId === event.id ? state.resolved : false}})));
    const link = this.chapterLink(event.chapterPath); if (link) at.append(link); target.append(at);
    const checks = characterConcerns(this.data, character.id, event.id);
    const warnings = element('section', 'st-concerns'); warnings.append(element('h3', '', t("OOC 與合理性對照")));
    if (!checks.length) warnings.append(element('p', 'st-explanation', t("目前沒有已記錄條件的提醒。這不代表人物一定合理；請同時對照固定設定、當下動機與正文。")));
    for (const check of checks) {const item = element('div', 'st-concern'); item.append(element('strong', '', check.title), element('p', '', check.evidence)); warnings.append(item);} target.append(warnings);
  }
  private definition(target: HTMLElement, label: string, value: string): void {const group = element('div', 'st-definition'); group.append(element('span', 'nd-field-label', label), element('p', '', value || t("尚未記錄"))); target.append(group);}
  private renderForm(target: HTMLElement, edit: Edit): void {
    const titles = {beat: t("大綱內容"), event: t("時間線事件"), character: t("人物固定設定"), state: t("人物在此時點的狀態")};
    target.append(element('h2', 'st-form-title', titles[edit.kind]));
    const form = element('form', 'nd-form'); form.addEventListener('input', () => {this.dirty = true;}); form.addEventListener('change', () => {this.dirty = true;});
    let save: () => Promise<void>;
    if (edit.kind === 'beat') {
      const title = field(t("大綱標題"), edit.item.title); title.input.required = true; const section = field(t("階段／幕（選填）"), edit.item.section); const notes = field(t("要推進的情節與目的"), edit.item.notes, true); const chapter = this.chapterPicker(t("對應章節"), edit.item.chapterPath);
      const statusLabel = element('label', 'nd-field'); statusLabel.append(element('span', 'nd-field-label', t("進度"))); const status = element('select', 'nd-select'); for (const [value, text] of Object.entries(STATUS_LABELS)) {const option = element('option', '', text); option.value = value; status.append(option);} status.value = edit.item.status; statusLabel.append(status);
      form.append(title.wrapper, section.wrapper, notes.wrapper, statusLabel, chapter.wrapper);
      save = () => this.repo.saveBeat(this.bookPath, {...edit.item, title: title.input.value.trim(), section: section.input.value.trim(), notes: notes.input.value, chapterPath: chapter.select.value, status: status.value as SceneStatus});
    } else if (edit.kind === 'event') {
      const title = field(t("事件名稱"), edit.item.title); title.input.required = true; const time = field(t("時間標記"), edit.item.timeLabel); time.input.placeholder = t("例如：十二年前、第三天傍晚"); const location = field(t("事件地點"), edit.item.location); const notes = field(t("事件內容"), edit.item.notes, true); const chapter = this.chapterPicker(t("出現章節"), edit.item.chapterPath);
      form.append(title.wrapper, time.wrapper, location.wrapper, notes.wrapper, chapter.wrapper);
      const group = element('fieldset', 'nd-cast'); group.append(element('legend', '', t("出場人物"))); const selected: {id: string; input: HTMLInputElement}[] = [];
      for (const person of this.data.characters) {const label = element('label', 'nd-checkbox-label'); const input = element('input'); input.type = 'checkbox'; input.checked = edit.item.characterIds.includes(person.id); label.append(input, element('span', '', person.name)); group.append(label); selected.push({id: person.id, input});} form.append(group);
      save = () => this.repo.saveEvent(this.bookPath, {...edit.item, title: title.input.value.trim(), timeLabel: time.input.value, location: location.input.value, notes: notes.input.value, chapterPath: chapter.select.value, characterIds: selected.filter(x => x.input.checked).map(x => x.id)});
    } else if (edit.kind === 'character') {
      const name = field(t("人物姓名"), edit.item.name); name.input.required = true; const aliases = field(t("別名與稱呼"), edit.item.aliases); const motivation = field(t("長期動機"), edit.item.motivation, true); const details = field(t("個性、價值觀與行為邊界"), edit.item.details, true); form.append(name.wrapper, aliases.wrapper, motivation.wrapper, details.wrapper);
      save = () => this.repo.saveCharacter(this.bookPath, {...edit.item, name: name.input.value, aliases: aliases.input.value, motivation: motivation.input.value, details: details.input.value});
    } else {
      const state = edit.item;
      const goal = field(t("當下目標"), state.goal, true); const location = field(t("所在位置"), state.location); const knowledge = field(t("已知資訊"), state.knowledge, true); const condition = field(t("身體／心理狀態"), state.condition, true); const relationships = field(t("關係狀態"), state.relationships, true); const concern = field(t("待確認的 OOC／合理性疑點"), state.concern, true);
      const lifeLabel = element('label', 'nd-field'); lifeLabel.append(element('span', 'nd-field-label', t("存活狀態"))); const life = element('select', 'nd-select'); for (const [value, text] of [['unknown', t("未設定")], ['alive', t("在世")], ['dead', t("已死亡")]]) {const option = element('option', '', text); option.value = value ?? ''; life.append(option);} life.value = state.lifeStatus; lifeLabel.append(life);
      const resolvedLabel = element('label', 'nd-checkbox-label'); const resolved = element('input'); resolved.type = 'checkbox'; resolved.checked = state.resolved; resolvedLabel.append(resolved, element('span', '', t("這筆作者疑點已處理")));
      const eventLabel = element('label', 'nd-field'); eventLabel.append(element('span', 'nd-field-label', t("狀態時間點"))); const event = element('select', 'nd-select'); for (const point of this.data.timeline ?? []) {const option = element('option', '', `${point.timeLabel} · ${point.title}`); option.value = point.id; event.append(option);} event.value = state.eventId; eventLabel.append(event);
      form.append(eventLabel, goal.wrapper, location.wrapper, knowledge.wrapper, condition.wrapper, relationships.wrapper, lifeLabel, concern.wrapper, resolvedLabel);
      save = () => this.repo.saveCharacterState(this.bookPath, {...state, eventId: event.value, goal: goal.input.value, location: location.input.value, knowledge: knowledge.input.value, condition: condition.input.value, relationships: relationships.input.value, lifeStatus: life.value as CharacterState['lifeStatus'], concern: concern.input.value, resolved: resolved.checked});
    }
    const actions = element('div', 'st-form-actions'); const submit = element('button', 'nd-button nd-primary', t("儲存")); submit.type = 'submit'; actions.append(submit, button(t("取消"), this.action(async () => {if (await this.mayLeave()) await this.endEdit();})));
    const exists = edit.kind === 'beat' ? this.data.outline?.some(x => x.id === edit.item.id) : edit.kind === 'event' ? this.data.timeline?.some(x => x.id === edit.item.id) : false;
    if (exists && (edit.kind === 'beat' || edit.kind === 'event')) actions.append(button(t("刪除"), this.action(async () => {if (!await this.host.confirm(t("刪除這筆設定？"), t("只移除外掛裡的這筆大綱或事件，不會刪除章節正文。"))) return; if (edit.kind === 'beat') await this.repo.deleteBeat(this.bookPath, edit.item.id); else await this.repo.deleteEvent(this.bookPath, edit.item.id); await this.endEdit();}), 'st-delete'));
    form.append(actions); form.addEventListener('submit', event => {event.preventDefault(); submit.disabled = true; void this.action(async () => {try {await save(); await this.endEdit(); this.host.notify(t("設定已儲存，正文保持不變。"));} finally {submit.disabled = false;}})();}); target.append(form);
  }
}
