# X002 — 原生筆記讀取與寫入邊界

[ADR 0001](../../decisions/0001-native-markdown.md) 定義作者內容來源，欄位由 [GUIDE](../../../src/guides/zh-TW.md) 維護。來源範圍依 [X009](../X009-vault-properties-sidebar/feature.md)，調閱與局部圖依 [X003](../X003-native-reference/feature.md)。

- **X002-AC01–03**　以原生 Markdown 和 Properties 讀取章節、角色、世界觀與事件。屬性不合法時提示，不寫回原文；切換來源不混入其他作品。
- **X002-AC04–06**　事件日期可留空，先後及構想順序分開。章節、角色、世界觀、事件及地圖連結交宿主開啟。地圖僅提供連結，不改圖面。
- **X002-AC07–09**　只有創作模式可由插件新增筆記，不覆寫同名檔案。保留原生編輯器、舊 JSON 與資料路徑，不執行遷移。停用插件後原生內容仍可開啟。

結果見 [驗收紀錄](task.md)。
