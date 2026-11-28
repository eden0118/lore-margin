# LoreMargin

[繁體中文](#繁體中文) · [English](#english)

## 繁體中文

LoreMargin 讓你在 Obsidian 寫作時，直接從側欄查角色、世界設定和事件。正文仍在原生 Markdown 編輯器，不必離開目前章節就能查資料。

### 能做什麼

- **故事調閱**　搜尋並預覽角色、世界觀和事件。側欄可換到左邊或右邊，位置按 Vault 保存。
- **角色卡與世界觀**　角色卡可顯示 Vault 內的肖像，並自訂屬性的名稱、分組和順序。世界觀可按政體、領地、家族、組織或隊伍篩選。隊伍的簡介、負責人和所屬會列在正文前。
- **事件編排**　日期未定也能先排情節。用 `nd-composition-order` 排構想順序，再用 `nd-color` 和 `nd-label` 標記不同故事線。
- **原生局部圖**　以角色或世界觀筆記查看直接關聯，或聚焦家族與明確記錄的成員。家族標示色和事件卡片顏色分開設定。
- **地圖與模板**　從角色、世界觀或事件跳到 Excalidraw 圖面。安裝包附可選用的 Markdown 範本，欄位在 Obsidian 原生 Properties 編輯。

### 開始使用

1. 在 GitHub 的 **Releases** 下載 `lore-margin-1.0.0.zip` 並解壓。將包含 `main.js`、`manifest.json`、`styles.css` 的 `lore-margin` 插件資料夾放入 Vault 的 `.obsidian/plugins/`，再到「設定 → 第三方外掛」啟用 LoreMargin。更新時保留原有的 `data.json`。
2. 點功能列的 LoreMargin 圖示開啟「故事調閱」。要移到另一側，點調閱欄標題旁的換邊圖示。
3. 在「側欄選項 → 來源資料夾」設定筆記位置，再從角色、世界觀、事件或關係頁籤調閱。

### 常用操作

- **加角色肖像**　在 Vault 放入圖片，在角色的 Properties 新增文字屬性 `nd-image`，填 `[[Attachments/portrait.png]]`。再從「角色」頁選該角色。
- **標記事件故事線**　點「更多工具 → 事件編排」，從事件卡片開原始筆記，在 Properties 填 `nd-composition-order`（數字越小越前面）、`nd-color`（例如 `#42A5A0`）和 `nd-label`（例如「支線」）。顏色沒有固定含義，也不決定先後。
- **查看關係**　先啟用 Obsidian 的關聯圖核心外掛。在「關係」頁選「聚焦家族」或「筆記關係」，挑選對象，再按「開啟並連動局部圖」。「家族標示色」只影響局部圖，不影響事件卡片。
- **新增筆記**　可以直接用 Obsidian 新增。若要從插件新增，到「側欄選項」先啟用創作模式，再用對應頁面的新增按鈕。

更多範例、欄位型別和舊版設定移轉步驟都在插件內 **「更多工具 → 使用教學」**。


## English

LoreMargin puts your characters, worldbuilding, and events next to your draft in Obsidian. Look things up in the sidebar without closing the chapter you’re writing. Your draft stays in the native Markdown editor.

### What you can do

- **Story reference** — Search and preview characters, worldbuilding, and events. Move the sidebar to either side. LoreMargin remembers the position for each Vault.
- **Character cards and worldbuilding** — Show a Vault image as a portrait and customize property labels, groups, and order. Filter worldbuilding by polity, territory, family, organization, or unit. Unit previews put the summary, leaders, and affiliations above the note body.
- **Event arrangement** — Plan scenes before deciding their dates. Set `nd-composition-order` to arrange events and use `nd-color` and `nd-label` to mark storylines.
- **Native local graphs** — View direct relationships around a character or worldbuilding note, or focus on a family and its explicitly linked members. Family highlights are separate from event card colors.
- **Maps and templates** — Open Excalidraw drawings from character, worldbuilding, or event notes. The download includes optional Markdown templates that you can edit with Obsidian’s native Properties.

### Get started

1. Download `lore-margin-1.0.0.zip` from **Releases** on GitHub and unzip it. Put the `lore-margin` folder containing `main.js`, `manifest.json`, and `styles.css` in your Vault’s `.obsidian/plugins/`. Enable LoreMargin under **Settings → Community plugins**. Keep your existing `data.json` when updating.
2. Click the LoreMargin ribbon icon to open **Story reference**. Use the move button in the sidebar header to switch sides.
3. Set your note folders under **Sidebar options → Source folders**, then browse the Characters, Worldbuilding, Events, or Relationships tab.

### Common tasks

- **Add a portrait** — Put an image in your Vault. In the character note’s Properties, add the text field `nd-image` and enter `[[Attachments/portrait.png]]`. Select the note in the Characters tab.
- **Mark a storyline** — Open **More tools → Event arrangement**. From an event card, open its note and set `nd-composition-order` (lower numbers come first), `nd-color` (such as `#42A5A0`), and `nd-label` (such as “Subplot”). Colors have no fixed meanings and don’t determine event order.
- **Explore relationships** — Enable Obsidian’s Graph view core plugin. In **Relationships**, choose **Focus on a family** or **Note relationships**, select a note, then choose **Open and connect local graph**. **Family highlight color** affects the graph, not event cards.
- **Create notes** — Use Obsidian’s native editor, or enable writing mode under **Sidebar options** to use LoreMargin’s create buttons.

For more examples, property types, and settings migration, open **More tools → User guide** inside LoreMargin.

---

[MIT License](LICENSE)
