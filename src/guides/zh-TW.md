# LoreMargin 使用說明

## 開始調閱

1. 在「側欄選項 → 來源資料夾」指定章節、角色、世界觀、事件和伏筆的位置。新安裝以目前 Vault 為範圍。
2. 選頁籤並搜尋筆記。「開啟原始筆記」會在 Obsidian 開啟文件。用原生 Properties 填欄位，正文繼續寫 Markdown。
3. 若要從插件新增筆記，先在「側欄選項」開啟創作模式。這個開關不限制原生編輯器。也可自行建立筆記，再用 Obsidian 的 Templates 核心外掛插入安裝包內 `templates/` 的範本。將範本放在 Templates 指定的資料夾，與故事來源分開。

側欄標題旁可換邊。更多工具含事件編排與地圖關聯。要查看原生局部圖，先啟用 Obsidian 的關聯圖核心外掛。地圖連結由 Excalidraw 開啟。

## 伏筆與懸念

在檔案總管建立 `Foreshadowing`，或在「來源資料夾 → 伏筆來源」指定獨立資料夾。子資料夾也會納入。新增一份以伏筆命名的筆記，例如 `北塔的第二聲鐘.md`，插入 `Foreshadowing.md` 模板或照下例填寫。檔名就是標題，不需要 Properties。

```markdown
## 已提及內容

- [[Chapter 01]] 守鐘人說，北塔每晚只敲一次鐘。
- [[Chapter 07]] 渡船離岸後，船夫又聽見一聲鐘響。

## 預計發展

- [ ] 揭露第二聲鐘來自河底的舊城。
- [ ] 讓船夫循聲找到舊城入口。
```

到「伏筆」搜尋檔名。選取後按「開啟原始筆記」，在原生編輯器追加章節或勾選已寫出的發展。章節可重複，純文字章名也能保留。若章節同名，請寫完整路徑，例如 `[[Chapter/上卷/Chapter 01]]`。

進度只計算「預計發展」的任務。沒有任務時列為待規劃。全部完成後從「顯示全部」找回，取消勾選就會回到預設清單。若顯示需檢查，確認兩個二級標題各出現一次且順序正確，勾選符號只用 `[ ]`、`[x]` 或 `[X]`。英文標題 `Mentions` 和 `Planned developments` 也可使用。

## 舊版設定

若曾安裝 Novel Desk 試用版，先停用舊插件並備份 `.obsidian/plugins/novel-desk/data.json`。安裝 LoreMargin 後，在首次啟用前將備份副本放到 `.obsidian/plugins/lore-margin/data.json`。若新插件已有設定，先備份新舊兩份檔案，再決定保留哪份。

筆記、附件與舊匯出檔不必搬移。LoreMargin 不會自動複製舊設定。若曾為舊插件設定快捷鍵，請在 Obsidian 重新指定給 LoreMargin。

## 筆記與來源

| `nd-type` | 預設來源 |
| --- | --- |
| `chapter` | `Chapter` |
| `character` | `Character` |
| `world-setting` | `Faction` |
| `event` | `StoryLine` |

可在「側欄選項」調整來源。路徑相對於 Vault，子資料夾也會納入。`.` 只包含根目錄直屬的 Markdown。章節、角色與世界觀可依來源辨識，來源重疊時請明確填寫 `nd-type`。事件須標記為 `event`。`nd-archived: true` 會將筆記從一般調閱排除，不會刪除檔案。無須填寫 `nd-id`。

## 連結

YAML 的筆記連結請加引號。同名筆記應使用完整的 Vault 相對路徑。別名只改顯示文字。

```yaml
nd-type: character
nd-image: "[[Attachments/portrait.png]]"
nd-families:
  - "[[Faction/Family/Family Name|Family Name]]"
```

| 欄位 | 型別與用途 |
| --- | --- |
| `nd-characters`、`nd-world-notes` | 連結清單，分別指向角色、世界觀筆記。 |
| `nd-families`、`nd-countries`、`nd-territories` | 連結清單，分別記錄家族、政體與領地。 |
| `nd-organizations`、`nd-units` | 連結清單，分別記錄組織與隊伍；隊伍連結須指向 `unit`。 |
| `nd-spouses`、`nd-parents`、`nd-siblings` | 連結清單，指向人物筆記。 |
| `nd-serves` | 連結清單，只指向效力的家族或人物，不代表成員身分。 |
| `nd-related-notes` | 一般參考連結清單，只在需要時填寫，不代表特定關係。 |
| `nd-map-links` | Excalidraw 圖面或元素連結清單。 |

父母、配偶、家族等關係來自明確連結，不從姓名、正文提及或家族身分自行推斷。連結無效或超出目前作品時，插件提示檢查原筆記。

## 角色與世界觀

- `nd-image` 是角色卡的選填文字，指向單一 Vault 附件。支援 PNG、JPEG、WebP、GIF、AVIF。圖片無法載入時仍可閱讀正文。若也要在正文顯示圖片，另外插入原生嵌入語法 `![[Attachments/portrait.png]]`。
- `nd-location`、`nd-role` 是純文字清單。`nd-sex`、`nd-ao`、`nd-level` 仍接受單一文字，但通用範本不預填這些欄位。
- `nd-setting-kind` 是世界觀分類。內建篩選包括 `polity`、`territory`、`family`、`organization`、`unit`。舊值 `country` 與 `polity` 歸為同類，關聯欄位仍為 `nd-countries`。
- `nd-info` 可記簡介，`nd-leaders` 可列人物負責人。隊伍預覽把有值的簡介、負責人及所屬列在正文上方。負責人連結不等同成員關係。
- 其他 `nd-` 欄位可用文字、數字、布林值及簡單清單。角色頁籤的「屬性與分類」設定顯示名稱與分組，不改筆記內容。複雜或超出預覽上限的值請開原始筆記查看。

## 事件編排

從「更多工具 → 事件編排」開啟事件卡片。在「側欄選項」啟用創作模式後，抓住卡片把手，拖到另一張卡片的上半部或下半部，分別放在它之前或之後。也可點「上移／下移」。插件會保存新順序，不用手動改屬性。想跨頁時，拖到清單兩端的相鄰頁投放區。

編排順序不代表故事年代。要改日期、顏色或標籤，從卡片開「原生編輯／Properties」。

| 欄位 | 型別與用途 |
| --- | --- |
| `nd-time-kind` | 文字，`point`（預設）、`period` 或 `approx`。 |
| `nd-year`、`nd-month`、`nd-day` | 虛構曆法的整數。月與日必須為正數，且須依年、月、日順序填寫。 |
| `nd-end-year` | 整數，只用於 `period`，不得早於起始年。 |
| `nd-composition-order` | 非負整數，值越小越前面。排序不代表故事年代。 |
| `nd-chapter` | 單一章節連結。 |
| `nd-characters`、`nd-world-notes`、`nd-regions` | 角色、世界觀與區域連結清單。 |
| `nd-color`、`nd-label` | 加引號的六位 HEX 顏色，以及選填文字標籤。 |

事件關係使用連結清單。`nd-before` 早於、`nd-after` 晚於、`nd-continues` 延續自、`nd-causes` 導致、`nd-same-time` 同時、`nd-parallel` 並行。日期未知可省略，無須填入推測值。

### 事件卡片顏色

`nd-color` 控制卡片左側色條，未填時使用目前主題的強調色。`nd-label` 是卡片顯示的文字。顏色沒有預設含義，可自行用於主線、支線或回憶。建議同時填標籤，讓讀者不用只看顏色辨認。相同顏色不會改變順序，也不會建立事件關係。

```yaml
nd-type: event
nd-composition-order: 20
nd-color: "#42A5A0"
nd-label: "支線"
```

## 關係與局部圖

先啟用 Obsidian 的關聯圖核心外掛。在調閱側欄選「關係」，選擇「聚焦家族」或「筆記關係」，選好對象後點「開啟並連動局部圖」。也可在角色或世界觀預覽點「在原生圖譜查看」。

- **聚焦家族**　顯示所選家族及透過 `nd-families` 明確連結的角色。用「家族標示色」選擇高亮顏色。它不改事件卡片、筆記屬性或全域圖譜設定。
- **筆記關係**　以所選筆記為中心，只顯示直接關聯。若切換聚焦方式，需重新連動。點「解除圖譜連動」可停止側欄更新，已開的圖譜會保留。

## 地圖關聯

把 Excalidraw 的圖面或元素內部連結加到筆記的 `nd-map-links` 清單，再從「更多工具 → 地圖關聯」開啟。圖面編輯仍在 Excalidraw。
