# Rluo Padoru Clicker
# 本人已嚴肅投降 GPT 大人![me](assets/1562009.jpg "Magic Gardens")
絕大多數代碼&擴充文檔皆為GPT大人所做。

繁體中文聖誕增量遊戲。點擊主角、購置設備、收集成就，升滿所有升級後轉生。首次達到轉生等級 50 即通關，之後仍可遊玩。

## 本機預覽

使用 Node.js 22，在專案根目錄執行 `npm run dev`，前往 [本機遊戲](http://127.0.0.1:5173/)。開發伺服器只監聽本機。直接以 file 協定開啟 HTML 無法正常載入模組與 JSON。

- 空白鍵點擊，1～5 選取購買數量。A、S、R 分別開啟成就、統計、轉生，T 開啟技能樹，M 靜音，F 切換全螢幕，Esc 關閉視窗。
- 手機以分頁切換設備、升級及轉生，其他功能在右上角選單。
- [子目錄預覽](http://127.0.0.1:5173/demo/) 與根目錄使用同一個正式遊戲存檔。[測試工具](http://127.0.0.1:5173/tools/lab/) 使用獨立資料庫。測試模式可調整資源、設備、升級、轉生等級與時間，觸發事件、測試成就或刻意損壞測試存檔。
- 每 15 秒自動存檔，存檔頁支援手動儲存、匯出、匯入與還原。清除網站資料會刪除本機備份。換瀏覽器、裝置或網域前先匯出文字檔。存檔碼的內建金鑰隨遊戲提供，不能用來保管機密。
- 存檔格式 v2 自動讀取 v1 主檔、備份與存檔碼，依歷次轉生補發技能點。舊版遊戲無法讀取新版存檔。
- [轉生技能樹](docs/rebirth-skills.md)每次轉生取得 1 點，轉生配點期間可免費洗點與使用三組預設。首次通關後已解鎖的技能會提高單次轉生上限，最多 56 級。

## 靜態網站檔案

正式站只需 `index.html`、`assets/`、`css/`、`data/`、`js/`、`vendor/`，保留相對目錄及檔名大小寫。使用 HTTPS 並供應正確的 JavaScript、JSON、字型及音訊 MIME 類型。更新版本時一起替換程式與資料，讓瀏覽器重新驗證快取。無需執行 Node.js 服務，測試工具不列入正式發行檔。

## 開發與驗收

| 指令 | 用途 |
|---|---|
| `npm test` | 使用 Node.js 測試規則、數值及存檔 |
| `npm ci` | 安裝 Playwright 測試依賴 |
| `npx playwright install chromium firefox webkit` | 準備瀏覽器執行檔，主機另須具備對應的共享函式庫 |
| `npm run e2e` | Chromium 自動驗收，測試自行啟動暫時的本機網站 |
| `ENGINE=firefox npm run e2e` 或 `ENGINE=webkit npm run e2e` | 使用其他引擎測試，可透過 BROWSER_PATH 指定可執行檔 |
| `npm run balance` | 以正式經濟模組重跑四類玩家各 100 組種子，覆寫 docs/simulation.json |
| `npm run balance -- 1` | 每類試跑一組，不覆寫正式結果 |
| `npm run balance -- --skills` | 獨立執行技能樹平衡驗收，四類玩家、八種流派、兩種策略各 100 組，逐筆寫入帶時間戳記的 docs/skills-simulation-*.jsonl |

測試截圖輸出到 /tmp。首版一般玩家的驗收結果請見[經濟模擬](docs/balance.md#正式模組離線模擬)。遊戲設計詳見[規格書](spec.md)、[成就清單](docs/achievements.md)及[用語表](GLOSSARY.md)。

## 素材與授權

主角、Padoru.mp3 與 50 張 16×16 圖示沿用原專案素材。雪村與小屋使用本專案繪製的 SVG。decimal.js 10.6.0 的授權位於 vendor/decimal-LICENCE.md。以 Fontsource 發布的 Noto Sans TC 及 Noto Emoji 提供本機字型，授權位於 assets/fonts/TC-LICENSE 及 assets/fonts/LICENSE。
