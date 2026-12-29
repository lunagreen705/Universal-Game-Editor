# Universal Game Editor（暫名）

獨立、引擎無關的遊戲內容製作工具。吸收 IWT Editor 與《維納斯之夢》編輯器的完整功能優點，重新設計通用模型，而非把兩套程式嵌入第三個介面。現有兩個遊戲倉庫不改動。

## 0.12.0 通用敘事與私人離線製作工作台

Windows 使用 `UGE-Editor.cmd`，Linux/macOS 執行 `sh UGE-Editor.sh`（或直接開啟 `index.html`），無需網路或安裝套件。建立場次、頁面、角色、旗標、分支及效果，檢核、試讀、匯入／另存通用 JSON。另提供 Ren’Py 基礎文字與條件分支 RPY 輸出。本版新增素材清冊與審核狀態、具型別資料表與跨表／角色／素材參照。資料表欄位與列可視覺化調整並保留進階 JSON；場次、頁面、選項都有條件事件與一次性觸發，素材檔案本身未內嵌或核對。新增圖形分支、撤銷重做、本機復原、演出 cue 與時間軸、獨立 RPG 規則測試場、可直接離線試玩的 Web 單檔輸出，以及舊版 IWT / Venus 的嚴格資料導入檢查。尚非完整替代兩套編輯器：RPG 已可由劇情事件驅動；Web 可嵌入核准音畫素材並離線播放；Ren’Py 支援文字／事件，Godot 敘事子集已真正原生 headless 測試。Web 已能執行 RPG 劇情事件和唯讀資料庫；Unity/Unreal 可匯出獨立專案（僅 Unreal 的 engine-independent C++ 已編譯驗證，實際 Unity／Unreal Editor 尚未驗收）。Ren’Py 即時與 50ms 邏輯定時視覺子集已通過 Windows/Linux 原生 QA；Godot 已新增 RPG 事件、敘事互動與唯讀資料表，以及獨立靜態影音轉接器，均有 Godot 4.8 原生 headless 驗收。新增 Word／TXT／MD 安全手稿預覽、視覺化條件效果、素材資料夾草稿採用、Venus 完整遷移診斷及跨引擎文字存檔橋接。新增通用角色留痕、作者預寫語氣差分、證物／記錄／筆記與安全查詢，並納入 Web 事件執行、文字閱讀器（字速／自動／跳讀／回顧／減動態）、本機立繪技術對照、離線命令列匯出及環境偵測。完整舊專案移植與正式發行尚未完成。

0.12 新增動態玩家命令 v2 可攜進度橋接、核准圖片／音訊與作者專案完整性封包、職業成長與獎勵技能的可視化編輯、IWT 留痕順序與語氣規則精確選定元件轉換；Godot 定時音效獨立模式（50ms 邏輯、循環與單次音效、非樣本級同步）；Ren’Py Graph AV 合併作者 RPG／互動狀態和定時 PNG 視覺，Ren’Py 8.6.2 Windows/Linux 實際原生驗收通過。

0.11 新增離線多專案工作區、逐項核准封包復原；世界有向地圖及 NPC 行程、實際 RPG 快照路線試算；核准立繪角色造型組件及普通 cue 插入；Web 成品可切換完整核准翻譯且不改玩法與存檔；Godot 4.8 50ms 定時視覺；Venus 嚴格選定規則轉換及指紋綁定獨立候選（不是完整移植）。

0.10 新增逐頁作者授權玩家自由查詢／讀檔／手記、Web v2 命令存讀與回退（未啟用仍使用 v1）；職業、經驗值、成長、獎勵、技能學習及冷卻；作者連貫性規則、固定結局、SHA-256 原稿錨點與最短失敗路線。Ren’Py 獨立狀態圖輸出支援 RPG／互動及型別資料表，與原有影音轉接器隔離；Windows/Linux SDK 8.6.2 原生互動、存讀及回退已驗；Unity/Unreal 狀態圖加入 RPG、敘事互動及唯讀資料表。自由玩家輸入不能由有限作者路線掃描證明全部可行。

`node --test tests/*.test.cjs`：核心、資料清冊與基礎輸出器測試。
`python tests/browser_test.py`、`python tests/workbench_browser.py`、`python tests/integration_browser.py`、`python tests/web_adapter_browser.py`：需預裝 Playwright 與 Chromium，真實離線工作台回歸。

[功能吸收矩陣](docs/feature-matrix.md) · [架構與分期](docs/architecture.md) · [成品驗收路線](docs/roadmap.md) · [交接](HANDOFF.md)

原始專案與輸出物分離；任何尚未支援的引擎能力應明確報錯，不默默丟資料。Unity／Unreal 原生編譯、Godot 樣本級精確同步及其他音訊編碼、Ren’Py 定時音訊、其他原生引擎的自由玩家命令、其他原生引擎內語系切換列為後續項目，不能視為已驗收。

## 模組手冊

[事件](docs/events.md) · [電影化演出](docs/direction.md) · [RPG](docs/rpg.md) · [RPG 視覺化編輯](docs/rpg-ui.md) · [作者工作流](docs/authoring.md) · [Web 輸出](docs/web-adapter.md) · [舊資料導入](docs/legacy-import.md) · [RPG＋事件](docs/events-rpg.md) · [演出回放](docs/direction-player.md) · [審閱與語系](docs/review-localization.md) · [Ren’Py](docs/renpy-adapter.md) · [Godot](docs/godot-adapter.md) · [Unity](docs/unity-adapter.md) · [Unreal](docs/unreal-adapter.md) · [長路線效能](docs/performance.md) · [可攜 RPG](docs/rpg-portable.md) · [手稿](docs/manuscript.md) · [可攜存檔](docs/checkpoint.md) · [素材與規則表單](docs/asset-workbench.md) · [敘事互動](docs/interaction.md) · [事件整合](docs/events-interaction.md) · [閱讀器與可及性](docs/reader.md) · [離線 CLI](docs/offline-cli.md) · [Godot 靜態影音](docs/godot-av.md) · [私人編輯器包](docs/private-package.md) · [Venus 遷移診斷](docs/venus-audit.md) · [作者連貫性](docs/continuity.md) · [玩家命令](docs/player-commands.md) · [Ren’Py 狀態圖](docs/renpy-graph.md) · [工作區](docs/workspace.md) · [世界地圖](docs/world-map.md) · [角色組件](docs/character-components.md) · [Godot 定時視覺](docs/godot-timed.md) · [Web 語系](docs/web-locales.md) · [Venus 局部規則](docs/venus-migration.md) · [動態可攜進度 v2](docs/checkpoint-v2.md) · [作者素材封包](docs/project-archive.md) · [RPG 成長介面](docs/progression-ui.md) · [IWT 局部規則](docs/iwt-migration.md) · [Godot 定時音效](docs/godot-timed-audio.md) · [Ren’Py 狀態圖視覺](docs/renpy-graph-av.md)

## 完全離線的命令列

已有 Node.js 時，可執行 `node tools/export.cjs --engine web --project /path/story.json --output /another-folder/game.html`。支援五引擎、十種輸出模式（含 renpy-graph-av、godot-timed-audio），輸出資料夾須先存在並且與來源／倉庫分離；含媒體時另指定 `--media-root`。
環境檢查 `python tools/doctor.py` 僅檢查工具存在，不下載 SDK、不啟動商業引擎、不保證授權。

Web 成品閱讀器支持作者事件及讀者設定、自動/已讀跳過、回顧、音量與減動態；不會替讀者自動作出選擇。

私人離線編輯器 ZIP：`python tools/package_editor.py --output /path/out/UGE-Editor.zip`。只打包可攜工作台及文件，含逐檔 SHA-256，不夾帶作者專案或素材。
