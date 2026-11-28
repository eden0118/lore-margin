import {t} from './i18n';
import {loadNativePreferences, type NativePreferences} from './native-model';
export type Mode = 'reference' | 'writing';
export type SceneStatus = 'planned' | 'draft' | 'revising' | 'finished';
export const STATUS_LABELS: Record<SceneStatus, string> = {get planned(){return t("構思中");}, get draft(){return t("草稿");}, get revising(){return t("修訂中");}, get finished(){return t("已完成");}};
export interface Chapter {path: string; filename: string; title: string; number: number | null}
export interface Novel {path: string; title: string; chapters: Chapter[]}
export interface Character {id: string; name: string; aliases: string; motivation: string; details: string}
export interface Scene {summary: string; purpose: string; location: string; pov: string; characterIds: string[]; status: SceneStatus}
export interface OutlineBeat {id: string; title: string; section: string; notes: string; chapterPath: string; status: SceneStatus}
export interface StoryEvent {id: string; title: string; timeLabel: string; location: string; notes: string; chapterPath: string; characterIds: string[]}
export interface CharacterState {id: string; characterId: string; eventId: string; location: string; goal: string; knowledge: string; condition: string; relationships: string; lifeStatus: 'unknown' | 'alive' | 'dead'; concern: string; resolved: boolean}
export interface BookData {mode: Mode; order: string[]; scenes: Record<string, Scene>; characters: Character[]; lastChapter?: string; outline?: OutlineBeat[]; timeline?: StoryEvent[]; characterStates?: CharacterState[]; focusBeatId?: string}
export interface DeskData {native?: NativePreferences; schema: 1; root: string; selectedBook: string; books: Record<string, BookData>}
export interface FileInfo {path: string}

export function emptyScene(): Scene {return {summary: '', purpose: '', location: '', pov: '', characterIds: [], status: 'planned'};}
export function emptyBook(): BookData {return {mode: 'reference', order: [], scenes: {}, characters: [], outline: [], timeline: [], characterStates: []};}
export function emptyData(): DeskData {return {schema: 1, root: 'Novel', selectedBook: '', books: {}};}
export function normalizedRoot(input: string): string {
  const root = input.trim().replace(/\\/g, '/').replace(/\/+$/, '');
  if (!root || root.startsWith('/') || root.split('/').some(s => !s || s === '.' || s === '..') || root.startsWith('.obsidian')) {
    throw new Error(t("請填入 Vault 內的資料夾，例如 Novel；不接受系統絕對路徑。"));
  }
  return root;
}
export function safeName(input: string): string {
  const name = input.trim();
  if (!name || name === '.' || name === '..' || name.startsWith('.') || /[\\/:*?"<>|\u0000-\u001f]/u.test(name) || name.length > 100) {
    throw new Error(t("名稱須為 1–100 個字元，且不能包含路徑或檔名保留符號。"));
  }
  return name;
}
export function chapterFromPath(filePath: string): Chapter {
  const filename = filePath.split('/').at(-1) ?? filePath;
  const stem = filename.replace(/\.md$/i, '');
  const match = stem.match(/^第\s*(\d+)\s*[章回節][\s_－—-]*(.*)$/u)
    ?? stem.match(/^(\d+)[\s_－—-]+(.*)$/u)
    ?? stem.match(/.*?[_\s-]+第\s*(\d+)\s*[章回節][\s_－—-]*(.*)$/u)
    ?? stem.match(/.*?_(\d+)(?:[_\s-]+(.*))?$/u);
  const number = match?.[1] !== undefined ? Number(match[1]) : null;
  const title = match?.[2]?.trim() || (number !== null ? `第 ${number} 章` : stem);
  return {path: filePath, filename, title, number};
}
const natural = new Intl.Collator('zh-Hant', {numeric: true, sensitivity: 'base'});
export function orderedChapters(chapters: Chapter[], savedOrder: string[]): Chapter[] {
  const rank = new Map(savedOrder.map((p, i) => [p, i]));
  return [...chapters].sort((a, b) => {
    const ar = rank.get(a.path); const br = rank.get(b.path);
    if (ar !== undefined || br !== undefined) return (ar ?? Infinity) - (br ?? Infinity);
    if (a.number !== null && b.number !== null && a.number !== b.number) return a.number - b.number;
    return natural.compare(a.filename, b.filename);
  });
}
export function discoverNovels(rootInput: string, folders: string[], files: FileInfo[], books: Record<string, BookData>): Novel[] {
  const root = normalizedRoot(rootInput);
  const prefix = `${root}/`;
  return folders.filter(p => p.startsWith(prefix) && !p.slice(prefix.length).includes('/') && !p.slice(prefix.length).startsWith('.'))
    .map(p => ({path: p, title: p.slice(prefix.length), chapters: orderedChapters(files
      .filter(f => f.path.startsWith(`${p}/`) && !f.path.slice(p.length + 1).includes('/') && !/^(index|readme)\.md$/i.test(f.path.slice(p.length + 1)))
      .map(f => chapterFromPath(f.path)), books[p]?.order ?? [])}))
    .sort((a, b) => natural.compare(a.title, b.title));
}
export function moveChapter(order: string[], from: string, target: string): string[] {
  const result = [...new Set(order)];
  const a = result.indexOf(from); const b = result.indexOf(target);
  if (a < 0 || b < 0 || a === b) return result;
  result.splice(a, 1); result.splice(b, 0, from);
  return result;
}
export function chapterFilename(chapters: Chapter[], title: string): string {
  const number = Math.max(0, ...chapters.map(c => c.number ?? 0)) + 1;
  return `第${String(number).padStart(3, '0')}章_${safeName(title)}.md`;
}
export function stripFrontmatter(source: string): string {return source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/u, '');}
export function characterCount(source: string): number {return [...stripFrontmatter(source).replace(/^#+\s*/gm, '').replace(/\s/gu, '')].length;}
export function readableTitle(source: string, fallback: string): string {return stripFrontmatter(source).match(/^#\s+(.+)$/mu)?.[1]?.trim() || fallback;}

function record(value: unknown): value is Record<string, unknown> {return typeof value === 'object' && value !== null && !Array.isArray(value);}
function string(value: unknown): string {return typeof value === 'string' ? value : '';}
export function loadDeskData(raw: unknown): DeskData {
  if (!record(raw)) return emptyData();
  if (raw.schema !== undefined && raw.schema !== 1) throw new Error(t("此外掛資料來自較新的版本，請更新 LoreMargin；原資料不會覆寫。"));
  const data = emptyData();
  try {data.root = normalizedRoot(string(raw.root) || 'Novel');} catch {data.root = 'Novel';}
  data.selectedBook = string(raw.selectedBook);
  if (raw.native !== undefined) data.native = loadNativePreferences(raw.native);
  if (!record(raw.books)) return data;
  for (const [path, value] of Object.entries(raw.books)) {
    if (!record(value)) continue;
    const book = emptyBook();
    book.mode = value.mode === 'writing' ? 'writing' : 'reference';
    book.order = Array.isArray(value.order) ? [...new Set(value.order.filter((s): s is string => typeof s === 'string'))] : [];
    book.lastChapter = string(value.lastChapter);
    book.characters = Array.isArray(value.characters) ? value.characters.filter(record).filter(c => string(c.id) && string(c.name)).map(c => ({id: string(c.id), name: string(c.name), aliases: string(c.aliases), motivation: string(c.motivation), details: string(c.details)})) : [];
    book.focusBeatId = string(value.focusBeatId);
    book.outline = Array.isArray(value.outline) ? value.outline.filter(record).filter(b => string(b.id)).map(b => ({id: string(b.id), title: string(b.title), section: string(b.section), notes: string(b.notes), chapterPath: string(b.chapterPath), status: Object.hasOwn(STATUS_LABELS, string(b.status)) ? b.status as SceneStatus : 'planned'})) : [];
    book.timeline = Array.isArray(value.timeline) ? value.timeline.filter(record).filter(e => string(e.id)).map(e => ({id: string(e.id), title: string(e.title), timeLabel: string(e.timeLabel), location: string(e.location), notes: string(e.notes), chapterPath: string(e.chapterPath), characterIds: Array.isArray(e.characterIds) ? e.characterIds.filter((s): s is string => typeof s === 'string') : []})) : [];
    book.characterStates = Array.isArray(value.characterStates) ? value.characterStates.filter(record).filter(s => string(s.id) && string(s.characterId) && string(s.eventId)).map(s => ({id: string(s.id), characterId: string(s.characterId), eventId: string(s.eventId), location: string(s.location), goal: string(s.goal), knowledge: string(s.knowledge), condition: string(s.condition), relationships: string(s.relationships), lifeStatus: s.lifeStatus === 'alive' || s.lifeStatus === 'dead' ? s.lifeStatus : 'unknown', concern: string(s.concern), resolved: s.resolved === true})) : [];
    if (record(value.scenes)) for (const [chapter, scene] of Object.entries(value.scenes)) {
      if (!record(scene)) continue;
      const status = string(scene.status);
      book.scenes[chapter] = {summary: string(scene.summary), purpose: string(scene.purpose), location: string(scene.location), pov: string(scene.pov), characterIds: Array.isArray(scene.characterIds) ? scene.characterIds.filter((s): s is string => typeof s === 'string') : [], status: Object.hasOwn(STATUS_LABELS, status) ? status as SceneStatus : 'planned'};
    }
    data.books[path] = book;
  }
  return data;
}
