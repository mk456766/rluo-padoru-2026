Original prompt: 開始實作（依 spec.md v1.0.0）

- 依規格匯入 10 種設備、11 種升級、100 項成就、事件與文案。完成核心、存檔、介面、手機操作、測試工具和雪村 SVG。
- 模擬 400 組均完成，詳見 docs/balance.md 與 docs/simulation.json。
- 修正重新整理的分頁交接、備份輪替、存檔損壞還原、繁中標點及音效解碼問題。
- 13 組 Node.js 測試通過。瀏覽器測試使用 Playwright（Browser plugin not available），本機 WebKit 另需共享函式庫。
- 後續若有實機可補測 iOS、Android、macOS 及 Windows 的觸控、音訊、鎖屏恢復及各自近兩個版本。尚未部署。
- 最後一輪 Chromium 156、Firefox 157、WebKit 27.2 均通過。確認手機模擬與桌面流程，Chromium 加測音效播放數、備份輪替、損壞復原及舊分頁寫入阻擋。
- 靜態發行包包含 202 個檔案，解壓後透過子目錄測試點擊及購買成功。未提交或部署。
- 點擊改為距上次有效輸入至少 ceil(1000 / cps) 毫秒，預設 50 ms。持續每 10 ms 送入一次、共 10 秒，得到 200 次收益，均相隔 50 ms。15 組規則測試通過。
