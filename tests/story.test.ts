import assert from 'node:assert/strict';
import test from 'node:test';
import {DEMO_DATA} from '../src/demo';
import {characterConcerns, characterStateAt} from '../src/story';
import {emptyData, loadDeskData, type DeskData} from '../src/model';
import {NovelRepository, type StoragePort} from '../src/repository';
const path = 'Novel/霧港來信';
function book() {return structuredClone(DEMO_DATA.books[path]!);}
test('story chronology is independent of reading order and never leaks future character knowledge', () => {
  const data = book();
  assert.ok(data.timeline?.[0]?.chapterPath.includes('第004章'));
  assert.equal(characterStateAt(data, 'shen-he', 'event-past'), undefined);
  assert.ok(characterStateAt(data, 'shen-he', 'event-ferry')?.knowledge.includes('不知道帳冊'));
  assert.ok(characterStateAt(data, 'shen-he', 'event-shop')?.knowledge.includes('日期重合'));
  assert.equal(characterStateAt(data, 'shen-he', 'event-whisper')?.eventId, 'event-shop');
  assert.equal(characterStateAt(data, 'shen-he', 'missing'), undefined);
});
test('character checks expose specific conditions and author flags instead of asserting OOC', () => {
  const data = book();
  assert.deepEqual(characterConcerns(data, 'shen-he', 'event-ferry'), []);
  const state = data.characterStates?.find(s => s.id === 'state-shen-shop'); assert.ok(state);
  state.location = '外島'; state.lifeStatus = 'dead';
  const concerns = characterConcerns(data, 'shen-he', 'event-shop');
  assert.equal(concerns.length, 3);
  assert.ok(concerns.some(c => c.evidence.includes('外島') && c.evidence.includes('拾光書店')));
  assert.ok(concerns.some(c => c.kind === 'author'));
  state.resolved = true;
  assert.equal(characterConcerns(data, 'shen-he', 'event-shop').some(c => c.kind === 'author'), false);
});
test('reordering the story timeline changes the time lookup, not the chapter files or scene order', () => {
  const data = book();
  const events = data.timeline!; const ferry = events.find(e => e.id === 'event-ferry')!; const shop = events.find(e => e.id === 'event-shop')!;
  data.timeline = [shop, ferry];
  assert.equal(characterStateAt(data, 'shen-he', 'event-ferry')?.eventId, 'event-ferry');
  data.characterStates = data.characterStates?.filter(s => s.eventId !== 'event-ferry');
  assert.equal(characterStateAt(data, 'shen-he', 'event-ferry')?.eventId, 'event-shop');
});
test('outline, timeline and per-timepoint states survive storage without any manuscript writes', async () => {
  let saved: DeskData = emptyData(); let writes = 0;
  const port: StoragePort = {loadData: async () => saved, saveData: async d => {saved = structuredClone(d);}, list: async () => ({folders: [path], files: []}), read: async () => '', createFolder: async () => {writes++;}, createFile: async () => {writes++;}, exportFile: async () => {writes++; return '';}};
  const repo = new NovelRepository(port); await repo.initialize();
  await repo.saveCharacter(path, {id: 'c', name: '主角', aliases: '', motivation: '', details: ''});
  await repo.saveBeat(path, {id: 'b', title: '追查真相', section: '第二幕', notes: '讓主角開始懷疑', chapterPath: '', status: 'draft'});
  await repo.focusBeat(path, 'b');
  await repo.saveEvent(path, {id: 'e', title: '收到信', timeLabel: '第一天', location: '家中', notes: '', chapterPath: '', characterIds: ['c']});
  await repo.saveCharacterState(path, {id: 's', characterId: 'c', eventId: 'e', goal: '確認寄件人', location: '家中', knowledge: '還不知道真相', condition: '', relationships: '', lifeStatus: 'alive', concern: '', resolved: false});
  const restored = new NovelRepository(port); await restored.initialize();
  assert.equal(restored.getBook(path).focusBeatId, 'b');
  assert.equal(characterStateAt(restored.getBook(path), 'c', 'e')?.knowledge, '還不知道真相');
  assert.equal(writes, 0);
  await assert.rejects(repo.deleteEvent(path, 'e'), /已儲存的人物狀態/);
  await assert.rejects(repo.saveCharacterState(path, {id: 'bad', characterId: 'missing', eventId: 'e', goal: '', location: '', knowledge: '', condition: '', relationships: '', lifeStatus: 'unknown', concern: '', resolved: false}), /有效的人物/);
});
test('older data gains optional story fields while keeping original character and scene annotations', () => {
  const original = {schema: 1, root: 'Novel', selectedBook: path, books: {[path]: {characters: [{id: 'c', name: '作者的人物', aliases: '', motivation: '原始設定', details: ''}], scenes: {'Novel/霧港來信/1.md': {summary: '保留摘要', status: 'draft'}}}}};
  const migrated = loadDeskData(original);
  assert.equal(migrated.books[path]?.characters[0]?.motivation, '原始設定');
  assert.equal(migrated.books[path]?.scenes['Novel/霧港來信/1.md']?.summary, '保留摘要');
  assert.deepEqual(migrated.books[path]?.timeline, []);
});
