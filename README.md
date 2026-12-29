# Universal Game Editor（暫名）

獨立、引擎無關的遊戲內容製作工具。吸收 IWT Editor 與《維納斯之夢》編輯器的完整功能優點，重新設計通用模型，而非把兩套程式嵌入第三個介面。現有兩個遊戲倉庫不改動。

## 0.3.0 事件與視覺化資料工作台

直接開啟 `index.html`，無需網路或安裝套件。建立場次、頁面、角色、旗標、分支及效果，檢核、試讀、匯入／另存通用 JSON。另提供 Ren’Py 基礎文字與條件分支 RPY 輸出。本版新增素材清冊與審核狀態、具型別資料表與跨表／角色／素材參照。資料表欄位與列可視覺化調整並保留進階 JSON；場次、頁面、選項都有條件事件與一次性觸發，素材檔案本身未內嵌或核對。尚非完整替代兩套編輯器。

`node --test tests/*.test.cjs`：核心、資料清冊與基礎輸出器測試。
`python tests/browser_test.py`、`python tests/workbench_browser.py`：需預裝 Playwright 與 Chromium，真實離線工作台回歸。

[功能吸收矩陣](docs/feature-matrix.md) · [架構與分期](docs/architecture.md) · [成品驗收路線](docs/roadmap.md) · [交接](HANDOFF.md)

原始專案與輸出物分離；任何尚未支援的引擎能力應明確報錯，不默默丟資料。Godot、Unity、Unreal 及網頁完整輸出器均列為後續項目，不能視為已驗收。
