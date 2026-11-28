import {type DeskData} from './model';

// Original, synthetic fiction: never copied from the user's reference novels.
export const DEMO_FILES: Record<string, string> = {
  'Novel/霧港來信/Index.md': '# 霧港來信\n\n這是獨立示範小說。',
  'Novel/霧港來信/第001章_最後一班渡輪.md': `# 最後一班渡輪

渡輪駛進霧裡時，沈禾把那封沒有寄件人的信又讀了一遍。

紙上的字跡很熟悉。每一個轉折，每一道停頓，都像是母親還坐在餐桌對面，用那支漏墨的鋼筆寫著購物清單。可是母親已經離開十二年了。

「再十分鐘就到了。」船員敲了敲窗框。雨水沿著他的袖口落下，在地板上聚成一小片暗色。

沈禾收起信，望向窗外。港口的燈塔只亮了半邊，山坡上的房子像一排被遺忘的盒子。她記得這裡的每一條路，卻想不起自己最後一次離開時，有沒有回過頭。

碼頭上站著一個人。

那人撐著黑傘，傘面微微傾斜，露出一截深藍色的圍巾。渡輪還沒靠岸，沈禾就認出了那條圍巾。是她十七歲那年親手織的，最後一排針腳歪得不像話。

陸遙沒有揮手，只往前走了一步。

「我以為妳不會回來。」她說。

沈禾的手指停在口袋裡，隔著布料摸到信封尖銳的邊角。她忽然明白，真正讓她害怕的從來不是這座島，而是島上那些一直沒有說完的話。

「我也是。」她回答。

港口的鐘響了六下。霧在她們之間散開，又慢慢聚攏。`,
  'Novel/霧港來信/第002章_舊書店的燈.md': `# 舊書店的燈

舊書店還在原來的巷子裡，只是招牌上的「拾光」二字，少了一點金色的漆。

陸遙推開門。門上的銅鈴沒有響，像是早就學會了替人保守秘密。

「周先生說，樓上的房間一直留著。」她把鑰匙放在櫃台上，沒有看沈禾。

窗邊有一盆快要枯掉的薄荷。沈禾伸手碰了碰葉子，想起母親曾說，植物總是比人誠實，需要水的時候，從來不會假裝自己沒事。

書架最底層，一本舊航海圖旁露出白色的紙角。她抽出那張紙，看見和信封上一樣的日期。

十二年前的十一月，最後一天。`,
  'Novel/霧港來信/第003章_雨停之前.md': `# 雨停之前

天還沒有亮，沈禾便被樓下的談話聲驚醒。

她披上外套，走到樓梯轉角。周先生站在門口，手裡捏著一本從未見過的藍色帳冊。

「她不該知道的。」老人說。

陸遙沉默了很久。雨水拍打著屋簷，像有人耐心地數著剩下的時間。`,
  'Novel/霧港來信/第004章_另一個名字.md': `# 另一個名字

帳冊裡的名字排得整整齊齊，每一筆都對應一艘船、一個日期，和一個沒有回來的人。

沈禾翻到最後一頁。母親的名字旁邊，被人用鉛筆輕輕寫下另一個名字。

她念出那三個字，忽然聽見門外的腳步停了。`,
  'Novel/霧港來信/第005章_往北的潮汐.md': `# 往北的潮汐

潮水退到防波堤外的時候，她們沿著石階走向燈塔。

「妳真的想知道嗎？」陸遙問。

沈禾沒有回答。她握緊那封信，看著海面慢慢升起的光。

這次，她不會再搭上離開的船。`,
  'Novel/沿海手記/沿海手記_001.md': '# 潮聲\n\n這是參考模式的示範章節。讀者可以整理人物與摘要，正文保持不變。\n\n他把地圖攤開，發現每一座燈塔都指向同一個地方。',
  'Novel/沿海手記/沿海手記_002.md': '# 遠方\n\n海風把信紙吹到窗邊，未乾的墨在紙上留下了淡淡的藍。',
};
export const DEMO_DATA: DeskData = {
  schema: 1, root: 'Novel', selectedBook: 'Novel/霧港來信', books: {
    'Novel/霧港來信': {
      mode: 'writing', order: [], lastChapter: 'Novel/霧港來信/第001章_最後一班渡輪.md',
      characters: [
        {id: 'shen-he', name: '沈禾', aliases: '小禾', motivation: '找出母親留下這封信的原因。', details: '二十九歲，圖書修復師。離島十二年，習慣先觀察再說話。'},
        {id: 'lu-yao', name: '陸遙', aliases: '阿遙', motivation: '保護沈禾，也守住當年的承諾。', details: '留在島上的舊友。經營渡輪售票處，知道每一班船的來去。'},
        {id: 'mr-zhou', name: '周先生', aliases: '老周', motivation: '讓舊書店裡的往事繼續沉睡。', details: '拾光書店的老闆，保管著一本藍色帳冊。'},
      ],
      focusBeatId: 'beat-truth',
      outline: [
        {id: 'beat-return', title: '讓沈禾回到島上', section: '第一幕：返鄉', notes: '透過母親的信建立返鄉動機，留下「誰寄出這封信」的疑問。', chapterPath: 'Novel/霧港來信/第001章_最後一班渡輪.md', status: 'finished'},
        {id: 'beat-reunion', title: '重逢後的距離感', section: '第一幕：返鄉', notes: '陸遙想接近，沈禾卻把話留在心裡。讓圍巾與鑰匙代替直接告白。', chapterPath: 'Novel/霧港來信/第002章_舊書店的燈.md', status: 'revising'},
        {id: 'beat-truth', title: '讓沈禾開始懷疑陸遙', section: '第二幕：追索', notes: '在樓梯上聽見隱瞞的對話。推進信任裂痕，但暫時不揭露陸遙守約的理由。', chapterPath: 'Novel/霧港來信/第003章_雨停之前.md', status: 'draft'},
        {id: 'beat-ledger', title: '帳冊裡的另一個名字', section: '第二幕：追索', notes: '把母親失蹤與渡輪名單連起來，鋪設下一段調查。', chapterPath: 'Novel/霧港來信/第004章_另一個名字.md', status: 'planned'},
      ],
      timeline: [
        {id: 'event-past', title: '母親失蹤，沈禾離島', timeLabel: '十二年前・十一月末', location: '霧港', notes: '背景事件，在第四章以帳冊線索回溯；不按讀者看到的先後排序。', chapterPath: 'Novel/霧港來信/第004章_另一個名字.md', characterIds: ['shen-he', 'lu-yao']},
        {id: 'event-ferry', title: '沈禾返鄉，與陸遙重逢', timeLabel: '第一天・18:00', location: '渡輪碼頭', notes: '沈禾帶著信下船；陸遙知道信的來歷，沒有說出口。', chapterPath: 'Novel/霧港來信/第001章_最後一班渡輪.md', characterIds: ['shen-he', 'lu-yao']},
        {id: 'event-shop', title: '書店裡找到相同日期', timeLabel: '第一天・夜晚', location: '拾光書店', notes: '沈禾只知道日期重合，尚未見過藍色帳冊。', chapterPath: 'Novel/霧港來信/第002章_舊書店的燈.md', characterIds: ['shen-he', 'lu-yao']},
        {id: 'event-whisper', title: '沈禾聽見隱瞞的對話', timeLabel: '第二天・清晨', location: '拾光書店', notes: '讓沈禾開始懷疑，但她還不知道全部真相。', chapterPath: 'Novel/霧港來信/第003章_雨停之前.md', characterIds: ['shen-he', 'lu-yao', 'mr-zhou']},
      ],
      characterStates: [
        {id: 'state-shen-ferry', characterId: 'shen-he', eventId: 'event-ferry', location: '渡輪碼頭', goal: '確認信件是否與母親有關。', knowledge: '知道母親已失蹤十二年；不知道誰寄信，也不知道帳冊。', condition: '長途移動後疲憊，對返鄉保持戒心。', relationships: '與陸遙疏遠十二年，仍保留熟悉感。', lifeStatus: 'alive', concern: '', resolved: false},
        {id: 'state-shen-shop', characterId: 'shen-he', eventId: 'event-shop', location: '拾光書店', goal: '找出信件日期與書店的關係。', knowledge: '知道日期重合，還沒看到帳冊；不應提前說出帳冊裡的名字。', condition: '開始不安，但沒有足夠證據指控任何人。', relationships: '暫時接受陸遙幫忙，尚未恢復信任。', lifeStatus: 'alive', concern: '修稿時檢查：沈禾若直接指控陸遙寄信，是否已鋪足她得知線索的過程？', resolved: false},
        {id: 'state-lu-ferry', characterId: 'lu-yao', eventId: 'event-ferry', location: '渡輪碼頭', goal: '先讓沈禾安全回到書店。', knowledge: '知道寄信的人與十二年前的承諾；不確定沈禾知道多少。', condition: '緊張，以簡短回應掩飾。', relationships: '想靠近沈禾，但害怕追問。', lifeStatus: 'alive', concern: '', resolved: false},
      ],
      scenes: {
        'Novel/霧港來信/第001章_最後一班渡輪.md': {summary: '一封沒有寄件人的信，讓沈禾重返離開十二年的島嶼。', purpose: '建立返鄉動機，讓沈禾與陸遙重逢。', location: '霧港・渡輪碼頭', pov: 'shen-he', characterIds: ['shen-he', 'lu-yao'], status: 'finished'},
        'Novel/霧港來信/第002章_舊書店的燈.md': {summary: '書店裡出現了與信件日期相同的線索。', purpose: '引出書店與失蹤事件的關係。', location: '拾光書店', pov: 'shen-he', characterIds: ['shen-he', 'lu-yao'], status: 'revising'},
        'Novel/霧港來信/第003章_雨停之前.md': {summary: '沈禾無意間聽見一段不該聽見的對話。', purpose: '', location: '', pov: '', characterIds: ['mr-zhou', 'lu-yao'], status: 'draft'},
      },
    },
    'Novel/沿海手記': {mode: 'reference', order: [], characters: [], scenes: {}},
  },
};
