# AI 開發工作流程

適用 LoreMargin 的規劃、實作、修復、驗證與交接。持續規則及檢查執行授權依 [AGENTS](../AGENTS.md)，文件分工依 [DOCUMENTATION](DOCUMENTATION.md)。純規劃只交規劃，review 只檢查指定範圍；實作、發布與外部操作沿用本輪授權。

## 選擇規格深度

本專案是具有本機資料及行動相容邊界的 Obsidian 插件，先採 [Spec Guide](specs/GUIDE.md) 的 `feature.md`＋`task.md`，不依頁數預建分層規格。

| 情況 | 先行產物與方法 | 必要證據方向 |
| --- | --- | --- |
| 局部、低影響且需求清楚 | 原 Task 的簡版規格；無既有 Task 的小修改可記交付摘要 | 可觀察結果及受影響案例 |
| 新功能、跨模組或重要行為改變 | Feature Spec＋Task，明列資料、契約、例外與依賴 | 完整使用情境及失敗／恢復 |
| Bug 或舊行為不清 | 原問題內記重現、實際／預期、根因與修復邊界 | 重現案例及受影響回歸 |
| 資料格式、儲存或相容性變更 | 明列不變量、舊資料、失敗保存、遷移／回復；適用時用 TDD／契約測試 | 成功、失敗、舊資料及重試 |
| 技術或互動未知 | 有界 Spike／Prototype：問題、範圍、證據、退出條件 | 能決定採用／停止的最小實驗 |

選法及理由記入原 Spec／Task：風險與未知、先行產物、輔助方法、驗收證據及重新評估條件。已有案例直接沿用；驗收理解有落差時先列前置／操作／結果，重大未知先取得證據再定契約。

## Task 切片與就緒檢查

以最小完整成果切片。例如「作者新增人物時間點狀態，儲存後在對應事件查看」應一起包含表單、規則、保存／讀回及失敗恢復；欄位、按鈕、儲存函式留在同一 Task 的 checklist。只有獨立情境、明確契約、不同前置或重大未知才拆分並說明理由。

實作前確認：

- 目標、行為、非目標及驗收可判定；假設、待決與依賴清楚。
- 已讀相關程式、設定與測試；影響模組及資料／平台邊界可辨識。
- 近期 Task 能交付完整成果；重大未知有退出條件。
- 每個必要案例有檢查方式、環境及證據位置；檢查授權可辨識。

這是 Agent 自查，無需逐步人工批准。缺口只阻擋依賴它的工作。

## 執行與互動走查

1. 讀取任務來源與工作區狀態，依 AGENTS 確認分支及授權。
2. 選規格深度、補齊 readiness 缺口；原有已確認規格直接沿用。
3. 完成切片並持續同步原 Spec／Task。發現方案不成立時，回寫證據及新決策。
4. 依授權執行必要檢查、修正範圍內失敗並複驗；通過即交付，不自動擴大全專案測試。
5. 更新證據及受影響文件，回報完成與待驗範圍，不自動開下一輪工作。

主動選用 session 已提供的適用 skill，先讀其 SKILL.md；同用途擇一，互補可搭配。缺少 skill 沿用既有工具並說明替代方式，不自行安裝或擴大工作。是否委派、啟停服務及執行檢查依 AGENTS。

已有瀏覽器示範時沿用 `preview/story-preview.ts` 與正式側欄元件走查，不另建完整 UI。`preview/main.ts` 的早期工作台僅供比較；不可當成正式插件入口。明示 localStorage／假資料、未接線能力及取消／失敗／恢復。走查發現回原 Spec，區分必要缺漏、改善提案與新未知。原生 dock、Markdown 編輯器、Vault 行為須另用 Obsidian 驗證；iPad 觸控、軟鍵盤及同步須另取得真機證據。

## 工程規範

- 技術與版本以 `package.json`、lockfile、`tsconfig.json` 及建置設定為準。使用現有 TypeScript、DOM 與 Tailwind CSS v4，沿用相鄰程式風格，不為格式統一改寫無關內容。目前無 lint／formatter script。
- 模組分工依 [architecture.md](architecture.md#模組與儲存)。純模型與故事規則不依賴 Obsidian；儲存經 `StoragePort`，原生整合留在 `src/main.ts`。瀏覽器預覽與本機腳本不可滲入正式插件。
- `src/model.ts` 是資料型別與正規化來源；新增欄位考慮舊資料預設值及未知 schema。交易維持先持久化、再更新記憶體，失敗可恢復並繼續後續操作；UI 失敗保留可重試輸入。
- 世界歷史與原生筆記的新契約以 PRD 及 [ADR 0001](decisions/0001-native-markdown.md) 為目標，現有 model／JSON 是尚待演進的實作基線。先定日期精度、部分順序、筆記來源、引用及遷移，再改程式；外部筆記修改與未存表單衝突須保護，快取不可覆寫作者原文。
- 涉及索引、時間線、關聯、圖片或新依賴時，依 [PRD 7.1–7.2](PRD.md#71-輕量與資源限制) 在原 Spec／Task 記讀寫範圍、載入時機、增量失效、呈現／快取上限及清理方式，並選受影響的 AC38–45。效能檢查須沿用授權；未量測或預算未定時保留待驗，不把程式設計意圖當成效能結果。
- 元件優先沿用 `navigation.ts`、`sidebar.ts`、`workspace.ts` 的既有工具與模式；事件、訂閱、視圖資源隨生命週期清理。相同業務規則由資料層負責，避免只靠表單限制。
- 樣式來源集中於 `src/styles.css`，以 Tailwind v4 編譯成根目錄 `styles.css`，限制在插件容器；沿用 Obsidian 主題及既有語意變數。正式側欄與早期原型各有樣式範圍，修改時核對受影響的元件。數值以程式為準，外觀意圖依 [design.md](design.md)。不預設引入 UI library 或動畫套件。
- 面板寬度取決於宿主 dock，不只看整個視窗寬度。窄面板、長文字、放大與軟鍵盤下維持可操作；觸控不依賴 hover，排序保留按鈕；分頁與表單有語意標記、標籤及可見焦點。
- 動效沿用既有 CSS，尊重 reduced motion；功能結果不依賴動畫。修改共用樣式需考慮明暗主題與預覽／原生差異。

## 命令與驗證選擇

命令定義的唯一來源是 [package.json](../package.json)；本表提供用途及副作用，執行授權依 AGENTS。啟停服務由工程師處理；Playwright 自動啟動 preview 的範圍也須包含在本輪授權。

| 變更／目的 | 現有命令 | 條件與影響 |
| --- | --- | --- |
| TypeScript 型別 | `npm run typecheck` | 型別檢查不能證明實際流程 |
| 模型、儲存、故事規則 | `npm test` | 核心行為測試，案例依 `tests/*.test.ts` |
| 側欄、瀏覽器互動 | `npm run test:ui` | 首次用 `npx playwright install chromium` 安裝對應版本。測試會啟動／重用 preview 並產生測試輸出。 |
| 插件建置 | `npm run build` | 產生根目錄 `main.js`；不等於驗收 |
| 原生行為 | build 後執行 `node scripts/verify-obsidian-package.mjs --from-build` | 用獨立設定與合成 Vault 啟動 Obsidian，不封裝。要驗證封裝內容時才執行 `npm run test:obsidian`。證據留在該次暫存目錄。 |
| 本機封裝 | `npm run package` | 包含 build，寫入 `dist/lore-margin/` 與對應 ZIP。封裝目錄及檔名以 `manifest.json` 的插件 ID 為準。封裝內的 README 沿用專案根目錄的雙語內容。不包含發布。 |
| 實際 iPad | 人工操作，尚無 script | 獨立測試 Vault 的觸控、軟鍵盤、側欄及同步 |

開發先執行 `npm ci`。使用 `npm run dev` 監看插件程式，或 `npm run preview` 查看獨立瀏覽器原型。測試、文件範例與發布資產只使用合成資料。公開前檢查版本歷史與封裝名單，不能只看工作區。GitHub Release 標籤須與 `manifest.json` 版本一致。附上可手動安裝的插件 ZIP，以及供 Obsidian 讀取的獨立 `main.js`、`manifest.json`、`styles.css`。GitHub 自動附上的原始碼 ZIP 不是安裝包。

## 狀態與交付

工作狀態只記原 Task／指定 Issue：`planned → in-progress → verifying → done`。必要驗證未執行保持 `verifying`；條件不足為 `blocked`，附原因與恢復條件。驗證失敗可回 `in-progress`。決策的 accepted 與工作完成分開。

交付記錄：Task／案例 ID、負責 Agent、版本或 diff 範圍、變更檔案、實際結果與證據、未驗／受阻項及下一步。歷史證據見 [verification.md](verification.md)，不可當成本輪已執行結果。

只有本輪明確指定獨立驗收才交由未參與實作的 Agent：先固定受驗版本、案例、環境及資料操作授權；只記通過／不通過／未驗／受阻，不修改產品或放寬標準。受驗版本改變時停止受影響案例，交回實作者修正後再複驗。
