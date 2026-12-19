# 驗證紀錄

2026-11-28 的更名前 beta.16 工作區在 Obsidian 1.15.1（macOS）使用獨立合成 Vault 驗證。結果僅對應當時實作，不代表後續修改已重驗。

| 入口 | 結果 |
| --- | --- |
| `npm run typecheck`、`npm run build` | 通過 |
| `npm test` | 76 項通過，含來源範圍、設定並行儲存及舊資料相容 |
| `npm run test:ui` | 11 項通過，含桌面和窄欄瀏覽器預覽 |
| `node scripts/verify-obsidian-package.mjs --from-build` | 14 項通過，含肖像異動、側欄換邊、儲存失敗回復及局部圖保留 |
| `node scripts/verify-native-preview.mjs` | 13 項通過，為 Chromium 宿主模擬，非原生驗收 |

重跑方式見 [開發工作流程](AI_WORKFLOW.md)。腳本會將合成 Vault 結果、記錄與截圖輸出至該次暫存目錄。LoreMargin 改名後的桌面安裝與舊設定移轉尚未重驗。真機行動端、Excalidraw 實際定位及同步未驗。

## LoreMargin 1.0.0 封裝

`npm run package` 已產生插件及合成示範 Vault 的 ZIP。兩個壓縮檔通過 CRC 檢查。插件包的 13 個項目與發布名單一致，含 MIT 授權、雙語 README、內嵌教學的程式及模板。此結果只涵蓋封裝，不等同重新執行桌面或功能驗收。

## StoryLine 拖曳排序

2026-11-30 在 `fix/storyline-reorder` 的 X003-T02 工作區差異上測試，基底為 `be5ae00`。原生驗收使用 macOS Obsidian 1.15.1、獨立設定及合成 Vault。

| 入口 | 結果 |
| --- | --- |
| `npm run typecheck` | 通過 |
| `npm test` | 83 項通過 |
| `npm run test:ui` | Chromium 11 項通過 |
| `node scripts/verify-native-preview.mjs` | Chromium 宿主模擬 13 項通過 |
| `npm run test:obsidian` | 建置、封裝及原生桌面 17 項通過 |
| `unzip -tq` | 插件與合成 Vault 的 ZIP 均通過 CRC 檢查 |

原生測試覆蓋桌面雙欄、窄欄雙向跨頁、背景重畫不中斷拖曳、取消、鍵盤替代、重開讀回以及原生寫入失敗與外部排序值衝突。日期、受測事件正文及合成章節維持原值。原生及模擬明細各存在該次暫存目錄的 `result.json`。未驗 iPad 真機觸控、跨裝置同步與長篇拖曳延遲。

### 2026-12-19 合併前複驗

X003-T02（X003-AC10–11）在 `0232250` 提交前的同一份工作區完成複驗。上表各項命令均通過，單元 83 項、Chromium UI 11 項、宿主模擬 13 項、Obsidian 桌面 17 項。原生驗收使用獨立設定與合成 Vault，未記錄渲染錯誤。暫存證據為 `lore-margin-preview-wLywbo/result.json` 與 `lore-margin-obsidian-epWghO/result.json`。

插件版本維持 1.0.0，最低 Obsidian 版本為 1.14.4。兩個 ZIP 通過 CRC 檢查，插件 13 個檔案與示範 Vault 20 個檔案逐一比對封裝目錄一致。未驗 iPad 真機、跨裝置同步及長篇 Vault 拖曳延遲。
