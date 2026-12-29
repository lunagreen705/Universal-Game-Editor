# Universal Game Editor（暫名）

獨立、引擎無關的遊戲內容製作工具。吸收 IWT Editor 與《維納斯之夢》編輯器的完整功能優點，重新設計通用模型，而非把兩套程式嵌入第三個介面。現有兩個遊戲倉庫不改動。

## 0.7.0 手稿、移植與五引擎工作台

Windows 使用 `UGE-Editor.cmd`，Linux/macOS 執行 `sh UGE-Editor.sh`（或直接開啟 `index.html`），無需網路或安裝套件。建立場次、頁面、角色、旗標、分支及效果，檢核、試讀、匯入／另存通用 JSON。另提供 Ren’Py 基礎文字與條件分支 RPY 輸出。本版新增素材清冊與審核狀態、具型別資料表與跨表／角色／素材參照。資料表欄位與列可視覺化調整並保留進階 JSON；場次、頁面、選項都有條件事件與一次性觸發，素材檔案本身未內嵌或核對。新增圖形分支、撤銷重做、本機復原、演出 cue 與時間軸、獨立 RPG 規則測試場、可直接離線試玩的 Web 單檔輸出，以及舊版 IWT / Venus 的嚴格資料導入檢查。尚非完整替代兩套編輯器：RPG 已可由劇情事件驅動；Web 可嵌入核准音畫素材並離線播放；Ren’Py 支援文字／事件，Godot 敘事子集已真正原生 headless 測試。Web 已能執行 RPG 劇情事件和唯讀資料庫；Unity/Unreal 可匯出獨立專案（僅 Unreal 的 engine-independent C++ 已編譯驗證，實際 Unity／Unreal Editor 尚未驗收）。Ren’Py 即時影音子集已通過 Windows/Linux 原生；Godot 已新增 RPG 事件與唯讀資料表並原生 headless 驗收。新增 Word／TXT／MD 安全手稿預覽、視覺化條件效果、素材資料夾草稿採用、Venus 完整遷移診斷及跨引擎文字存檔橋接。完整舊專案移植與正式發行尚未完成。

`node --test tests/*.test.cjs`：核心、資料清冊與基礎輸出器測試。
`python tests/browser_test.py`、`python tests/workbench_browser.py`、`python tests/integration_browser.py`、`python tests/web_adapter_browser.py`：需預裝 Playwright 與 Chromium，真實離線工作台回歸。

[功能吸收矩陣](docs/feature-matrix.md) · [架構與分期](docs/architecture.md) · [成品驗收路線](docs/roadmap.md) · [交接](HANDOFF.md)

原始專案與輸出物分離；任何尚未支援的引擎能力應明確報錯，不默默丟資料。Unity／Unreal 原生編譯、Godot 完整演出及 Ren’Py RPG／定時演出、遊戲內語系切換列為後續項目，不能視為已驗收。

## 模組手冊

[事件](docs/events.md) · [電影化演出](docs/direction.md) · [RPG](docs/rpg.md) · [RPG 視覺化編輯](docs/rpg-ui.md) · [作者工作流](docs/authoring.md) · [Web 輸出](docs/web-adapter.md) · [舊資料導入](docs/legacy-import.md) · [RPG＋事件](docs/events-rpg.md) · [演出回放](docs/direction-player.md) · [審閱與語系](docs/review-localization.md) · [Ren’Py](docs/renpy-adapter.md) · [Godot](docs/godot-adapter.md) · [Unity](docs/unity-adapter.md) · [Unreal](docs/unreal-adapter.md) · [長路線效能](docs/performance.md) · [可攜 RPG](docs/rpg-portable.md) · [手稿](docs/manuscript.md) · [可攜存檔](docs/checkpoint.md) · [素材與規則表單](docs/asset-workbench.md) · [Venus 遷移診斷](docs/venus-audit.md)
