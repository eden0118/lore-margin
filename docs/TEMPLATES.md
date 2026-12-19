# 筆記模板

啟用 Obsidian 的 Templates 核心外掛，將 `templates/` 裡需要的 Markdown 範本放入 Templates 指定的資料夾。建立筆記後插入範本，再在 Properties 補上需要的值。模板資料夾應與故事來源資料夾分開。

| 範本 | 用途 |
| --- | --- |
| [`Foreshadowing.md`](../templates/Foreshadowing.md) | 以檔名記錄一條伏筆，分區記錄章節線索與發展計畫，不需 Properties。見[使用教學](../src/guides/zh-TW.md#伏筆與懸念)。 |
| `Chapter.md` | 章節及正文。 |
| `Character.md` | 人物概述、背景與選填肖像。 |
| `Faction.md` | 不需套用特定分類的世界觀筆記。 |
| `Family.md` | 家族背景與家族層級的關聯。人物用 `nd-families` 連結。 |
| `Country.md` | 國家、聯盟或其他政體，使用 `nd-setting-kind: polity`。 |
| `Territory.md` | 領地或行政區。 |
| `Organization.md` | 機構或團體。 |
| `Unit.md` | 隊伍，與所屬組織分開。人物用 `nd-units` 連結。 |

範本只提供通用欄位與段落。家族、所屬、人物關係及自訂欄位可按作品需要另外加入。不用的屬性可留空或移除，既有筆記不需要重套。型別、可用連結及事件欄位見 [插件教學](../src/guides/zh-TW.md)。
