import assert from 'node:assert/strict';
import test from 'node:test';
import {chapterFromPath, discoverNovels, emptyData, emptyScene, loadDeskData, normalizedRoot, safeName, type DeskData} from '../src/model';
import {NovelRepository, type StoragePort} from '../src/repository';

function fixture() {
  const original: Record<string, string> = {'Novel/書甲/第002章_後來.md': '# 後來\n\n第二章原文', 'Novel/書甲/第001章_開始.md': '# 開始\n\n第一章原文', 'Novel/書甲/Index.md': '# 目錄', 'Novel/書乙/書乙_001.md': '# 另一部書'};
  const files = {...original}; const folders = ['Novel', 'Novel/書甲', 'Novel/書乙'];
  let saved: unknown = null;
  const writes: string[] = [];
  const port: StoragePort = {
    loadData: async () => saved,
    saveData: async data => {saved = structuredClone(data);},
    list: async () => ({folders, files: Object.keys(files).map(path => ({path}))}),
    read: async path => {const file = files[path]; if (file === undefined) throw new Error('missing file'); return file;},
    createFolder: async path => {folders.push(path); writes.push(path);},
    createFile: async (path, content) => {if (path in files) throw new Error('exists'); files[path] = content; writes.push(path);},
    exportFile: async (name, content) => {const path = `exports/${name}.md`; files[path] = content; writes.push(path); return path;},
  };
  return {original, files, writes, port, repo: new NovelRepository(port), saved: () => saved};
}

test('one direct child folder is one novel; index, nested notes and other roots are excluded', () => {
  const novels = discoverNovels('Novel', ['Novel/甲', 'Novel/乙', 'Novel/甲/人物', 'Novel/.cache', 'Other/丙'], [
    {path: 'Novel/甲/Index.md'}, {path: 'Novel/甲/第10章_十.md'}, {path: 'Novel/甲/第2章_二.md'}, {path: 'Novel/甲/人物/角色.md'}, {path: 'Other/丙/第1章.md'},
  ], {});
  assert.deepEqual(new Set(novels.map(n => n.title)), new Set(['甲', '乙']));
  assert.deepEqual(novels.find(n => n.title === '甲')?.chapters.map(c => c.number), [2, 10]);
  assert.equal(novels.find(n => n.title === '乙')?.chapters.length, 0);
});
test('existing web novel filename patterns and prologue zero remain supported without renaming', () => {
  for (const [name, number, title] of [['第001章_故夢.md', 1, '故夢'], ['小說_019.md', 19, '第 19 章'], ['小說 - 第12章.md', 12, '第 12 章'], ['001_古玩店風波.md', 1, '古玩店風波'], ['第000章_序.md', 0, '序']] as const) {
    const parsed = chapterFromPath(`Novel/甲/${name}`);
    assert.equal(parsed.number, number); assert.equal(parsed.title, title); assert.equal(parsed.filename, name);
  }
});
test('system paths and path traversal cannot become project roots or file names', () => {
  for (const input of ['/example/Novel', '../Novel', 'Novel/../secret', 'Novel//book', '.obsidian/plugins']) assert.throws(() => normalizedRoot(input));
  for (const name of ['../secret', 'a/b', '.obsidian', '', 'x\ny']) assert.throws(() => safeName(name));
  assert.equal(normalizedRoot('Novel/'), 'Novel');
});
test('reference mode refuses chapter creation before any file operation', async () => {
  const f = fixture(); await f.repo.initialize();
  const book = f.repo.novels.find(n => n.path === 'Novel/書甲'); assert.ok(book);
  await assert.rejects(f.repo.createChapter(book, '不能寫入'), /參考模式/);
  assert.deepEqual(f.writes, []); assert.deepEqual(f.files, f.original);
});
test('ordering, scene metadata and characters persist separately from original markdown', async () => {
  const f = fixture(); await f.repo.initialize(); const book = f.repo.novels.find(n => n.path === 'Novel/書甲'); assert.ok(book);
  const order = [...book.chapters].reverse().map(c => c.path);
  await f.repo.saveOrder(book.path, order);
  await f.repo.saveScene(book.path, order[0]!, {...emptyScene(), summary: '只在外掛裡的摘要'});
  await f.repo.saveCharacter(book.path, {id: 'c1', name: '人物甲', aliases: '小甲', motivation: '找出真相', details: ''});
  const reloaded = new NovelRepository(f.port); await reloaded.initialize();
  assert.deepEqual(reloaded.novels.find(n => n.path === 'Novel/書甲')?.chapters.map(c => c.path), order);
  assert.equal(reloaded.getBook(book.path).scenes[order[0]!]!.summary, '只在外掛裡的摘要');
  assert.equal(reloaded.getBook('Novel/書乙').characters.length, 0);
  assert.deepEqual(f.writes, []); assert.deepEqual(f.files, f.original);
});
test('only explicit writing mode permits creation; original chapters are never overwritten', async () => {
  const f = fixture(); await f.repo.initialize(); const book = f.repo.novels.find(n => n.path === 'Novel/書甲'); assert.ok(book);
  await f.repo.setMode(book.path, 'writing');
  assert.equal(await f.repo.createChapter(book, '新的一章'), 'Novel/書甲/第003章_新的一章.md');
  for (const [path, source] of Object.entries(f.original)) assert.equal(f.files[path], source);
  assert.equal(f.writes.length, 1);
});
test('export follows metadata order and writes only a separate output', async () => {
  const f = fixture(); await f.repo.initialize(); let book = f.repo.novels.find(n => n.path === 'Novel/書甲'); assert.ok(book);
  await f.repo.saveOrder(book.path, [...book.chapters].reverse().map(c => c.path)); book = f.repo.novels.find(n => n.path === 'Novel/書甲')!;
  const path = await f.repo.compile(book); const output = f.files[path]!;
  assert.ok(output.indexOf('第二章原文') < output.indexOf('第一章原文'));
  assert.ok(!output.includes('# 目錄'));
  assert.deepEqual(f.writes, ['exports/書甲.md']);
  for (const [path, source] of Object.entries(f.original)) assert.equal(f.files[path], source);
});
test('concurrent metadata edits serialize without dropping one another; failed save leaves memory unchanged', async () => {
  const f = fixture(); await f.repo.initialize();
  await Promise.all([
    f.repo.saveScene('Novel/書甲', 'Novel/書甲/第001章_開始.md', {...emptyScene(), summary: 'A'}),
    f.repo.saveCharacter('Novel/書甲', {id: 'c', name: 'B', aliases: '', motivation: '', details: ''}),
  ]);
  assert.equal(f.repo.getBook('Novel/書甲').characters.length, 1);
  assert.equal(f.repo.getBook('Novel/書甲').scenes['Novel/書甲/第001章_開始.md']?.summary, 'A');
  const before = structuredClone(f.repo.data);
  f.port.saveData = async () => {throw new Error('storage full');};
  await assert.rejects(f.repo.setMode('Novel/書甲', 'writing'), /storage full/);
  assert.deepEqual(f.repo.data, before);
});
test('corrupt metadata is normalized, and future schemas are not silently overwritten', () => {
  assert.throws(() => loadDeskData({schema: 2}), /較新/);
  const data = loadDeskData({schema: 1, root: '../bad', books: {'Novel/甲': {mode: 'anything', characters: [{}], scenes: {'Novel/甲/1.md': {status: 'toString', characterIds: [1, 'valid']}}}}});
  assert.equal(data.root, 'Novel'); assert.equal(data.books['Novel/甲']?.mode, 'reference');
  assert.equal(data.books['Novel/甲']?.scenes['Novel/甲/1.md']?.status, 'planned');
  assert.deepEqual(data.books['Novel/甲']?.scenes['Novel/甲/1.md']?.characterIds, ['valid']);
  assert.deepEqual(loadDeskData(undefined), emptyData());
  const typed: DeskData = data; assert.equal(typed.schema, 1);
});
test('native preference writes preserve raw legacy and unknown author fields and recover after failure', async () => {
  const f=fixture();
  const raw={schema:1,root:'Novel',selectedBook:'Novel/書甲',books:{'Novel/書甲':{mode:'reference',customAuthorData:{notes:['keep']}}},unknownTop:{value:'also keep'}};
  await f.port.saveData(raw as unknown as DeskData);await f.repo.initialize();
  const native={scope:'vault' as const,book:'Novel/書甲',writing:[],sources:{}};
  await f.repo.patchNativePreferences(native,'Novel');
  assert.deepEqual(f.saved(),{...raw,native});
  const save=f.port.saveData;f.port.saveData=async()=>{throw new Error('save failed');};
  await assert.rejects(f.repo.patchNativePreferences({...native,writing:['Novel/書甲']},'Novel'),/save failed/);assert.deepEqual(f.repo.data.native,native);
  f.port.saveData=save;await f.repo.patchNativePreferences({...native,writing:['Novel/書甲']},'Novel');assert.deepEqual((f.saved() as DeskData).books,raw.books);
});

test('queued native settings merge across writers and preserve unknown source fields',async()=>{
 const f=fixture(), book='Novel/One', other='Novel/Two';
 const sources={chapter:'Drafts',character:'People',world:'World'};
 await f.port.saveData({schema:1,root:'Novel',selectedBook:'',books:{},native:{book,writing:[],sources:{[book]:{...sources,extra:true},[other]:{chapter:'Parts',extra:true}},future:true}} as unknown as DeskData);
 const writing=(path:string)=>(native:NonNullable<DeskData['native']>)=>({writing:[...native.writing,path]});
 await Promise.all([
  f.repo.patchNativePreferences({sidebarSide:'left'}),
  f.repo.patchNativePreferences(writing(book)),
  f.repo.patchNativePreferences({sources:{[book]:{...sources,chapter:'Chapters'}}},'Works'),
  f.repo.patchNativePreferences(writing(other)),
  f.repo.patchNativePreferences({book:other}),
  f.repo.patchNativePreferences({sidebarSide:'right'})
 ]);
 const saved=f.saved() as DeskData;
 assert.equal(saved.root,'Works');
 assert.deepEqual(saved.native,{book:other,writing:[book,other],sources:{[book]:{...sources,chapter:'Chapters',extra:true},[other]:{chapter:'Parts',extra:true}},future:true,sidebarSide:'right'});
 assert.equal(f.repo.data.native?.sidebarSide,'right');
});
