import {t} from './i18n';
import {type BookData, type CharacterState} from './model';
export interface StoryConcern {title: string; evidence: string; kind: 'review' | 'author'}
export function characterStateAt(book: BookData, characterId: string, eventId: string): CharacterState | undefined {
  const events = book.timeline ?? []; const target = events.findIndex(e => e.id === eventId);
  if (target < 0) return undefined;
  const ranks = new Map(events.map((e, i) => [e.id, i]));
  return (book.characterStates ?? []).filter(s => s.characterId === characterId && (ranks.get(s.eventId) ?? Infinity) <= target)
    .sort((a, b) => (ranks.get(b.eventId) ?? -1) - (ranks.get(a.eventId) ?? -1))[0];
}
export function characterConcerns(book: BookData, characterId: string, eventId: string): StoryConcern[] {
  const state = characterStateAt(book, characterId, eventId);
  const event = (book.timeline ?? []).find(e => e.id === eventId);
  if (!state || !event) return [];
  const concerns: StoryConcern[] = [];
  if (event.characterIds.includes(characterId)) {
    if (state.lifeStatus === 'dead') concerns.push({kind: 'review', title: t("存活狀態需確認"), evidence: t("此時點最近的狀態已記錄死亡，但事件仍列為出場人物；請確認是否為回憶、特殊設定或漏記狀態變化。")});
    if (state.location.trim() && event.location.trim() && state.location.trim() !== event.location.trim()) concerns.push({kind: 'review', title: t("位置可能尚未更新"), evidence: t("最近狀態在「{0}」，本事件地點為「{1}」。請確認是否已移動，或需要補記狀態。", [state.location, event.location])});
  }
  if (state.concern && !state.resolved) concerns.push({kind: 'author', title: t("作者標記的 OOC／合理性疑點"), evidence: state.concern});
  return concerns;
}
export function moveStoryItem<T extends {id: string}>(items: T[], id: string, direction: -1 | 1): T[] {
  const copy = [...items]; const from = copy.findIndex(i => i.id === id); const to = from + direction;
  if (from < 0 || to < 0 || to >= copy.length) return copy;
  const item = copy.splice(from, 1)[0]; if (item) copy.splice(to, 0, item); return copy;
}
export function newId(): string {return globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2)}`;}
