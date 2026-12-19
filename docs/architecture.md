# 系統架構

LoreMargin 在 Obsidian 原生編輯器旁提供調閱與輔助工具。作者資料以 Vault 內的 Markdown 為主，Properties 保存結構化欄位，圖片使用 Vault 附件。新安裝以一個 Vault 為索引範圍，舊多作品設定仍按原範圍載入。

## 模組與儲存

| 邊界 | 職責 |
| --- | --- |
| `main.ts`、`native-vault.ts` | 註冊插件與工作區分頁，將檔案、metadata、連結、Markdown 預覽及圖譜操作接到 Obsidian API。 |
| `native-index.ts`、`native-model.ts` | 共用 metadata 索引與欄位解讀。初次載入與增量更新使用同一來源規則，同一快照共用顯示標籤。 |
| `native-views.ts`、`native-graph.ts` | 呈現調閱、事件編排等視圖，與原生局部關聯圖同步。原生 Markdown 分頁與全域圖譜設定由 Obsidian 管理。 |
| `repository.ts` | 經 `StoragePort` 序列化儲存。原生偏好以欄位更新，保存其他設定與舊資料。 |

插件的 `data.json` 保存來源、語言、側欄位置及角色卡配置等偏好。既有 JSON 故事資料仍由舊版工具維護，沒有自動遷移、合併或雙向同步。插件 ID 為 `lore-margin`。舊試用版的設定不自動搬移，內部視圖 ID 仍保留以相容舊工作區。瀏覽器原型與開發腳本不是正式插件的執行依賴。

## 讀取與寫入

- 索引只讀 Obsidian metadata，按配置的來源篩選並隨檔案事件更新。視圖按需讀取已選筆記的正文，僅載入目前顯示的角色肖像。
- 筆記身分使用 Vault 相對路徑。同名筆記透過資料夾區分，改名與連結維護交由 Obsidian。無效欄位只提示，不自動改寫。
- 正文在原生編輯器修改。插件只有在創作模式才建立筆記，遇到同名檔案不覆寫。參考模式不是對原生編輯器的鎖定。
- 事件編排由 `event-order.ts` 計算排序欄位的變更，`native-vault.ts` 透過 Obsidian 原生 Properties 寫入，並在結束時一次更新受影響的索引。資料仍以各事件筆記為準，沒有獨立的排序副本。

欄位契約見 [插件教學](../src/guides/zh-TW.md)。長期決策見 [原生 Markdown](decisions/0001-native-markdown.md) 與 [單 Vault 範圍](decisions/0002-one-vault-one-novel.md)。

## 伏筆索引（X010）

伏筆筆記沿用 Vault 相對路徑與目前作品範圍。現有 `NativeIndexPort.metadata` 接收 Properties，無法單靠這些欄位判斷正文中的勾選進度。由 `native-vault.ts` 在首次調閱伏筆時讀取來源內的 Obsidian 標題與清單 metadata，交由 `foreshadowing.ts` 的純函式依 [X010 解析契約](specs/X010-foreshadowing/feature.md) 計算摘要。若宿主資料不足，顯示待確認，禁止退回全庫正文掃描。

`native-index.ts` 持有共用的 `ThreadIndex`，每個來源檔案留一份路徑、狀態和計數摘要。排序後的清單與同名標籤在摘要異動時失效。分批處理初次載入，合併同一路徑的變更通知。改名、移入、移出與刪除同步更新受影響項。切換作品或來源時取消舊工作，丟棄遲到結果。最後一個伏筆視圖退出時停止背景處理並釋放伏筆摘要與訂閱。

`native-views.ts` 透過 `foreshadowing-view.ts` 按頁呈現，僅為目前選取的筆記載入正文。首版由原生編輯器負責新建、修改與保存。插件不保存第二份正文或進度，不增加執行依賴。宿主解析的驗證範圍見 [X010 任務](specs/X010-foreshadowing/task.md)。
