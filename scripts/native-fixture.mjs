// Public, synthetic trial story. No private novel content.
const note=(type,extra,body)=>{
 if(type==='character'){
  for(const field of ['nd-location','nd-role'])if(!new RegExp('^'+field+':','m').test(extra))extra+=field+': []\n';
  body=body.replace(/^# [^\n]+\n+/,'');
  for(const field of ['nd-families','nd-countries','nd-territories','nd-organizations','nd-units','nd-serves'])if(!new RegExp('^'+field+':','m').test(extra))extra+=field+': []\n';
 }
 const kind=extra.match(/^nd-setting-kind: ([^\n]+)/m)?.[1];
 const fields=kind==='family'?['nd-countries','nd-territories','nd-organizations']:kind==='territory'?['nd-countries']:kind==='organization'?['nd-countries','nd-territories']:[];
 for(const field of fields)if(!new RegExp('^'+field+':','m').test(extra))extra+=field+': []\n';
 return `---\nnd-type: ${type}\n${extra}${type==='chapter'?'':'nd-map-links: []\n'}---\n\n${body}\n`;
};
export const NATIVE_DEMO_FILES={
 'Chapter/001_碼頭來信.md':note('chapter','','# 碼頭來信\n\n林舟收起渡船送來的信，抬頭望向港口的鐘樓。\n\n遠處，海關已經封鎖了北側碼頭。\n\n[[Character/林舟]] 與 [[Faction/Territory/霧港]] 都是普通筆記。'),
 'Chapter/002_燈塔.md':note('chapter','','# 燈塔\n\n這章沒有指定對照清單，仍可從側欄手動查全部角色與世界觀。'),
 'Character/林舟.md':note('character','aliases:\n  - 阿舟\nnd-related-notes:\n  - "[[Faction/Territory/霧港]]"\n','# 林舟\n\n## 背景\n\n在霧港長大，受託送出一封信。\n\n## 個性與動機\n\n他習慣先觀察環境，再決定是否相信對方。\n\n相關設定：[[Faction/Territory/霧港]]。'),
 'Character/沈禾.md':note('character','nd-related-notes: []\n','# 沈禾\n\n燈塔管理員，熟悉海霧中的航道。'),
 'Faction/Territory/霧港.md':note('world-setting','nd-setting-kind: territory\nnd-related-notes:\n  - "[[Faction/Organization/海關]]"\n','# 霧港\n\n## 地理\n\n潮汐會暫時淹沒北側碼頭的通路。\n\n## 制度\n\n船隻由 [[Faction/Organization/海關]] 登記。\n\n地圖請自行在 Excalidraw 載入圖片並標記，再把複製的圖面／元素連結加入本筆記的 nd-map-links 清單。'),
 'Faction/Organization/海關.md':note('world-setting','nd-setting-kind: organization\nnd-related-notes: []\n','# 海關\n\n負責港口的進出登記。它的命令通常由鐘樓傳達。'),
 'StoryLine/收到信.md':note('event','nd-time-kind: point\nnd-year: null\nnd-composition-order: 10\nnd-color: "#42a5a0"\nnd-label: 主線\nnd-chapter: "[[Chapter/001_碼頭來信]]"\nnd-characters:\n  - "[[Character/林舟]]"\nnd-world-notes:\n  - "[[Faction/Territory/霧港]]"\n','# 收到信\n\n先記事件，日期尚未確定。'),
 'StoryLine/海關封港.md':note('event','nd-time-kind: point\nnd-year: null\nnd-composition-order: 20\nnd-color: "#cf8b4a"\nnd-label: 港口線\nnd-parallel:\n  - "[[StoryLine/收到信]]"\nnd-characters: []\nnd-world-notes: []\n','# 海關封港\n\n與收到信的情節並行，作者還沒有指定是否同時發生。'),
 'StoryLine/前往燈塔.md':note('event','nd-time-kind: approx\nnd-year: 300\nnd-composition-order: 30\nnd-color: "#8b7cf6"\nnd-label: 主線\nnd-after:\n  - "[[StoryLine/收到信]]"\nnd-chapter: "[[Chapter/002_燈塔]]"\nnd-characters:\n  - "[[Character/沈禾]]"\nnd-world-notes: []\n','# 前往燈塔\n\n日期只知道約略年份，沒有補造月日。'),
 'StoryLine/燈塔熄燈.md':note('event','nd-time-kind: point\nnd-year: 300\nnd-composition-order: 40\nnd-color: "#6599cf"\nnd-label: 燈塔線\nnd-characters: []\nnd-world-notes: []\n','# 燈塔熄燈\n\n尚未決定它與前往燈塔的確切先後，卡片位置不代表歷史事實。'),
};
