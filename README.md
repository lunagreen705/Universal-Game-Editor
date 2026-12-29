# Universal Game Editor（暫名）

獨立、引擎無關的離線遊戲內容製作工作台。吸收 IWT Editor 與《維納斯之夢》編輯器的功能優點，以同一份通用資料編寫劇本、演出、規則與素材，再輸出到不同遊戲引擎。兩款原始遊戲的倉庫與正式內容保持獨立。

## 0.13.0｜快速開始

1. 解壓私人編輯器 ZIP，Windows 開啟 `UGE-Editor.cmd`；Linux/macOS 執行 `sh UGE-Editor.sh`，或直接開啟 `index.html`。
2. 建立或開啟專案 JSON，在工作區選擇專案、劇本、資料／RPG 或試讀／引擎。
3. 編寫劇本與選項、設定角色及核准素材，使用分支圖、事件、演出時間軸、RPG 與敘事互動。
4. 用製作就緒報告檢查結構、路線、原稿錨點、素材與目標引擎限制；不完整的項目不當作已通過。
5. 另存原稿及本機作者素材封包，明確產生支援的引擎輸出副本。輸出後使用合法安裝的目標引擎試玩。

不需要帳號、網路或安裝額外套件即可使用編輯器核心；目標引擎 SDK 另行安裝。ZIP 不包含作者原稿、素材、遊戲或引擎 SDK。

## 製作能力

| 區域 | 能力 |
|---|---|
| 劇本 | 場次／台詞、分支圖、型別變數、事件與回放、Word/TXT/MD 導入、原稿連貫性及最短失敗路線 |
| 美術與演出 | 核准素材、透明立繪技術對照、角色組件及造型、圖層／鏡頭／50ms 音畫與舞台預覽 |
| RPG 與世界 | 世界有向圖／日程、物品交易、裝備、檢定、回合戰鬥、職業／獎勵／技能／冷卻、事件可視化表單 |
| 敘事互動 | 有序留痕、語氣變體、證物、紀錄、查詢、筆記、作者逐頁授權的玩家命令 |
| 專案管理 | 多專案註冊、Undo/Redo、本機復原、版控審閱、工作區封包、核准素材封包與 SHA-256 |
| 發行準備 | 完整預檢報告、翻譯清冊、Web 成品語系、可攜文字進度、離線 CLI、私人包 |

## 目標引擎與驗收範圍

- **Web**：實際離線 Chromium，劇本、音畫、RPG、資料表、作者與玩家互動、閱讀偏好及語系、v2 指令存檔。
- **Ren’Py**：8.6.2 Windows/Linux 原生劇本與影音、50ms 定時視覺、獨立 RPG／敘事互動狀態圖及 PNG 視覺組合。狀態圖影音聲音模式獨立 JSON 路線存讀，Windows/Linux 原生已驗；即時 PCM 音軌。
- **Godot**：4.8 原生敘事、RPG／互動、靜態及定時視覺、定時 PCM 音效、原生閱讀器模式。時間精度為邏輯步進，非音訊樣本級同步。
- **Unity**：隔離專案，資料圖、RPG、敘事互動、型別資料表。真實 .NET 8 C# 編譯及執行驗收（僅獨立 Runtime 與 test-only JsonUtility shim）；Unity Editor、原生序列化、場景及封裝尚待合法 SDK 驗收。
- **Unreal**：隔離工程和實際 C++17 編譯測試，RPG、敘事互動、型別資料表；Unreal Editor、UHT 與原生封裝尚未驗收。

作者自由輸入不能由有限固定路線窮盡；固定圖轉接器會拒絕自由命令。各 adapter 不默默丟棄資料。IWT、Venus 遷移工具只接受明確證明等價的選定元件，**不是完整遊戲移植**。正式發布仍需總監審核。

## 驗收與命令列

[0.13 最終跨平台 QA 全通過](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52456252374)；73 項核心測試、25 套離線 Chromium、ZIP 與各原生引擎的獨立驗收證據見 [驗收清單](docs/acceptance.md)。

- `node --test`：核心、各 adapter、存檔及資料契約。
- `python tests/browser_test.py`、`python tests/workbench_browser.py`：需已安裝 Playwright／Chromium。完整測試清單見 `.github/workflows/qa.yml`。
- `node tools/export.cjs --engine web --project /path/story.json --output /another-folder/game.html`：離線引擎輸出；需相容 Node.js，素材使用 `--media-root`，輸出須與來源分離。
- `python tools/doctor.py`：僅檢查工具可用性，不下載、不啟動商業 SDK。
- `python tools/package_editor.py --output /path/out/UGE-Editor.zip`：私人可重現工作台包、逐檔 SHA-256。

## 文件導航

[開發交接](HANDOFF.md) · [能力矩陣](docs/feature-matrix.md) · [架構](docs/architecture.md) · [驗收路線](docs/roadmap.md) · [驗收清單與界線](docs/acceptance.md) · [作者工作流](docs/authoring.md) · [製作就緒報告](docs/readiness.md)

- 劇本： [事件](docs/events.md) · [連貫性](docs/continuity.md) · [手稿](docs/manuscript.md) · [審閱及語系](docs/review-localization.md)
- 美術： [素材](docs/asset-workbench.md) · [角色組件](docs/character-components.md) · [演出](docs/direction.md) · [演出回放](docs/direction-player.md)
- 規則： [RPG](docs/rpg.md) · [RPG 事件表單](docs/rpg-event-ui.md) · [成長](docs/progression-ui.md) · [世界地圖](docs/world-map.md) · [敘事互動](docs/interaction.md) · [玩家命令](docs/player-commands.md)
- 工作區： [多專案](docs/workspace.md) · [作者素材封包](docs/project-archive.md) · [舊資料導入](docs/legacy-import.md) · [IWT 規則](docs/iwt-migration.md) · [Venus 診斷](docs/venus-audit.md) · [Venus 規則](docs/venus-migration.md)
- 引擎： [Web](docs/web-adapter.md) · [Web 語系](docs/web-locales.md) · [Ren’Py](docs/renpy-adapter.md) · [Ren’Py Graph](docs/renpy-graph.md) · [Ren’Py Graph AV](docs/renpy-graph-av.md) · [Ren’Py Graph AV Audio](docs/renpy-graph-av-audio.md)
- 引擎續： [Godot](docs/godot-adapter.md) · [Godot AV](docs/godot-av.md) · [定時視覺](docs/godot-timed.md) · [定時音效](docs/godot-timed-audio.md) · [Godot 閱讀器](docs/godot-reader.md) · [Unity](docs/unity-adapter.md) · [C# 獨立驗收](docs/unity-dotnet.md) · [Unreal](docs/unreal-adapter.md)
- 其他： [閱讀器](docs/reader.md) · [進度 v1](docs/checkpoint.md) · [動態 v2](docs/checkpoint-v2.md) · [新版狀態圖進度](docs/checkpoint-graph.md) · [效能](docs/performance.md) · [離線 CLI](docs/offline-cli.md) · [私人包](docs/private-package.md)
