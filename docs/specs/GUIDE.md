# Feature Spec 與 Task 規範

本指南定義新功能與重要行為變更的文件格式。規格深度、切片及 readiness 依 [AI_WORKFLOW](../AI_WORKFLOW.md)，授權依 [AGENTS](../../AGENTS.md)。本頁供維護者查契約。使用者請看 [README](../../README.md) 與[插件 GUIDE](../../src/guides/zh-TW.md)。

## 結構與識別

只為已選定的近期切片建立：

```text
docs/specs/
├── GUIDE.md
└── X001-<feature>/
    ├── feature.md
    └── task.md
```

首次使用前搜尋既有 ID，取下一個未用編號；ID 穩定保留，不代表優先序或依賴。案例可用 `X001-AC01`、任務可用 `X001-T01`。資料夾 slug 使用小寫英文及連字號。低影響小改動沿用原 Task，不強制新增功能目錄。

建立首份功能規格時，在本檔下方功能索引加入 ID、目標摘要、Spec 與 Task 連結；索引不另存進度。跨功能順序與依賴記原 Task／指定 tracker。

## feature.md 必要內容

只記現行範圍、行為、資料保護、相容限制與可判定的驗收。新提案或未實作項目獨立標示。改行為時直接更新現行契約，不在同一檔案追加相互取代的版本。欄位和使用步驟引用 GUIDE，不複寫。

## task.md 必要內容

記實際受驗範圍、環境、命令、結果及未驗項目。驗收只用合成資料，私人筆記、截圖、機器路徑或交談過程不放公開儲存庫。歷次演進查 Git，不另建同內容的歷史頁。

## 擴充與拆分

只有共用業務規則、跨功能依賴、資料邊界或協作已使單篇難以維護時，才改為 `<feature>/overview.md` 加能力規格；有獨立頁面需求才建立 `pages/`。拆分保留需求／案例／Task ID、有效證據及引用，每段規則維持一個來源，不因拆檔改完成狀態。

## 功能索引

產品需求與驗收目標先查 [PRD](../PRD.md)，沿用其 ND-FR／AC ID 建立追溯；現有能力查 [README](../../README.md)、[系統架構](../architecture.md) 與 [設計樣式](../design.md)。後續依選定切片逐步補規格，不回填虛構的歷史任務或驗收。

| ID | 目標 | 規格 | 工作與證據 |
| --- | --- | --- | --- |
| X002 | 可安裝的原生 YAML 試用版：metadata 索引、章節對照及原生筆記 | [feature.md](X002-native-yaml/feature.md) | [task.md](X002-native-yaml/task.md) |
| X003 | 可換邊的故事調閱、事件與原生局部圖 | [feature.md](X003-native-reference/feature.md) | [task.md](X003-native-reference/task.md) |
| X004 | Tailwind CSS v4 自訂介面與中英雙語 | [feature.md](X004-tailwind-i18n/feature.md) | [task.md](X004-tailwind-i18n/task.md) |
| X005 | 章節多角色／家族與原生創作模板 | [feature.md](X005-chapter-cast-family/feature.md) | [task.md](X005-chapter-cast-family/task.md) |
| X007 | 原生工作選單、獨立任務入口與開始使用指引 | [feature.md](X007-native-launcher/feature.md) | [task.md](X007-native-launcher/task.md) |
| X008 | 原生自訂屬性、文字清單與 Heading 收合，移除持久化 id 要求 | [feature.md](X008-native-properties/feature.md) | [task.md](X008-native-properties/task.md) |
| X009 | 單 Vault 的來源範圍與相容性 | [feature.md](X009-vault-properties-sidebar/feature.md) | [task.md](X009-vault-properties-sidebar/task.md) |
| X010 | 伏筆與懸念的章節紀錄、預計發展與未收斂清單 | [feature.md](X010-foreshadowing/feature.md) | [task.md](X010-foreshadowing/task.md) |

X001（早期原型）與 X006（一次性資料整理）已退役，ID 不重用。
