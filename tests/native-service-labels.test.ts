import test from 'node:test';
import assert from 'node:assert/strict';
import {referenceLabel,buildNoteLabels,CHARACTER_RELATIONS} from '../src/native-model';
import {setLanguage,t} from '../src/i18n';
test('display labels preserve aliases and subpaths without changing the target link',()=>{
 const original='[[Novel/作品/Character/人物.md#經歷|自訂名字]]';assert.equal(referenceLabel(original),'自訂名字');assert.equal(original,'[[Novel/作品/Character/人物.md#經歷|自訂名字]]');
 assert.equal(referenceLabel('[[Novel/作品/Character/人物.md#經歷]]'),'人物#經歷');assert.equal(referenceLabel('[[Novel/作品/地圖.excalidraw.md#^mark]]'),'地圖.excalidraw#^mark');
 const paths=['Character/甲.md','Faction/甲.md','Archive/Faction/甲.md','Novel/乙.md','甲.md'];
 assert.deepEqual([...buildNoteLabels(paths).values()],['Character/甲','Faction/甲.md','Archive/Faction/甲','乙','甲.md']);
});
test('service labels follow the selected interface language',()=>{
 try{setLanguage('en','en');assert.equal(CHARACTER_RELATIONS['nd-serves'],'Serves');assert.equal(t('效力人物'),'Serving characters');}finally{setLanguage('zh-TW','zh-TW');}
 assert.equal(CHARACTER_RELATIONS['nd-serves'],'服務對象');
});
