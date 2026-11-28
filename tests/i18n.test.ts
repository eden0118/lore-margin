import {afterEach, test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
import {en} from '../src/locales/en';
import {language, languagePreference, resolveLanguage, setLanguage, t, onLanguageChanged} from '../src/i18n';
import {loadNativePreferences, parseNativeNote, eventTime, CHARACTER_RELATIONS} from '../src/native-model';
import {NativeIndex} from '../src/native-index';
import {relationRows} from '../src/native-relations';

afterEach(() => setLanguage('zh-TW', 'en'));

test('language preference supports explicit choices, old settings and host fallback', () => {
  assert.equal(languagePreference(undefined), 'auto');
  assert.equal(languagePreference('fr'), 'auto');
  assert.equal(loadNativePreferences({language: 'en'}).language, 'en');
  assert.equal(loadNativePreferences({language: 'invalid'}).language, 'auto');
  for (const host of ['zh', 'zh-TW', 'zh-cn', 'ZH_HK']) assert.equal(resolveLanguage('auto', host), 'zh-TW');
  for (const host of ['en', 'fr', 'ja', '']) assert.equal(resolveLanguage('auto', host), 'en');
  assert.equal(resolveLanguage('en', 'zh-TW'), 'en');
  assert.equal(resolveLanguage('zh-TW', 'en'), 'zh-TW');
});

test('switches update messages while parameters stay opaque and subscriptions are released', () => {
  let updates = 0;
  const stop = onLanguageChanged(() => updates++);
  setLanguage('en', 'zh');
  assert.equal(language(), 'en');
  assert.equal(t('章節 · {0}', ['世界觀 <script>{0}</script>']), 'Chapter · 世界觀 <script>{0}</script>');
  assert.equal(t('not a message key'), 'not a message key');
  assert.equal(CHARACTER_RELATIONS['nd-parents'], 'Parents');
  setLanguage('en', 'en');
  assert.equal(updates, 1);
  stop();
  setLanguage('zh-TW', 'en');
  assert.equal(updates, 1);
  assert.equal(CHARACTER_RELATIONS['nd-parents'], '父母');
});

test('English dates and reverse spouse labels stay consistent without changing source notes', () => {
  const make = (name: string, props: Record<string, unknown>) => parseNativeNote('Novel/Test/Character/'+name+'.md', 'Novel/Test', {'nd-type': 'character', 'nd-id': name, ...props}).note!;
  const first = make('世界觀', {'nd-spouses': ['[[Other]]']}), second = make('Other', {'nd-spouses': ['[[世界觀]]']});
  const before = JSON.stringify([first, second]);
  setLanguage('en', 'zh-TW');
  const rows = relationRows(first, [first, second], value => ({path: value.includes('Other') ? second.path : first.path}));
  assert.equal(rows.length, 1);
  assert.equal(rows[0]!.label, 'Spouse');
  assert.equal(JSON.stringify([first, second]), before);
  assert.equal(eventTime({...first, year: 300, month: 2, day: 5, timeKind: 'approx'}), 'Approx. Year 300, month 2, day 5');
  assert.equal(eventTime({...first, year: null}), 'Date undecided');
});

test('language changes rebuild only invalid metadata diagnostics, without reading note bodies', async () => {
  let reads = 0;
  const index = new NativeIndex({paths: () => ['N/T/Character/valid.md', 'N/T/Character/bad.md'], metadata: path => {reads++; return path.endsWith('bad.md') ? {'nd-type':'broken'} : {'nd-type':'character','nd-id':'good'};}});
  const stop = index.subscribe(() => {});
  await index.select('N/T');
  assert.match(index.data.issues[0]!.message, /nd-type 未知/);
  setLanguage('en', 'zh');
  index.relocalize();
  assert.equal(reads, 3);
  assert.match(index.data.issues[0]!.message, /Unknown or invalid nd-type/);
  stop();
});

test('English catalog covers all static interface calls and preserves every placeholder', () => {
  const slots = (value: string) => [...value.matchAll(/\{\d+\}/g)].map(m => m[0]).sort();
  for (const [key, value] of Object.entries(en)) {
    assert.deepEqual(slots(value), slots(key), key);
    assert(value.trim(), key);
    assert(!/[\u3400-\u9fff]/.test(value), key);
  }
  for (const filename of fs.readdirSync('src').filter(name => name.endsWith('.ts') && name !== 'demo.ts')) {
    const source = ts.createSourceFile(filename, fs.readFileSync('src/'+filename, 'utf8'), ts.ScriptTarget.Latest, true);
    function visit(node: ts.Node): void {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 't') {
        const key = node.arguments[0];
        if (key && ts.isStringLiteral(key)) assert(Object.hasOwn(en, key.text), filename+': '+key.text);
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
});
