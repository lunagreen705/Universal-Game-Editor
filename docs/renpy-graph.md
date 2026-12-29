# Ren’Py Graph｜精確敘事／RPG／互動資料獨立輸出

這是獨立於既有 Ren’Py 腳本／影音 adapter 的資料圖輸出。它沿用 Godot adapter 的完整中立 Core 狀態圖生成器，而不是另外實作 RPG 公式、事件觸發、條件、對話變體或互動邏輯。適用於需要 Ren’Py 原生閱讀介面，且使用 RPG／互動事件與型別資料表的專案。

## 輸出 API

- `UGERenpyGraph.preflight(project)` 回傳 `{errors,warnings}`。任何資產清冊、影音 cue、明定演出時長皆拒絕；不進行靜默刪減，需選原 Ren’Py 影音 adapter 或其他適合的平台。既有 Core 格式、路線圖、事件動態失敗、死路及未支援欄位照基礎 adapter 一併驗證。
- `UGERenpyGraph.buildGraph(project)` 回傳獨立 `uge-renpy-graph` 格式、schema 1、adapter 特定修訂識別。保留 Godot Graph 的每個完整節點，包括 Core position、合法 edges、resolved display、可見 interactionView 及唯讀 tables；最大 50,000 節點／24 MiB，無法完整驗證時明示拒絕。
- `UGERenpyGraph.compile(project)` 產生交給 `UGEPackage.zip(files)` 的檔案 map：
```
game/uge_graph.json
game/uge_graph_runtime.rpy
game/uge_graph_shell.rpy
README.txt
```
解壓到獨立目錄，使用已安裝 Ren’Py SDK 開啟（不包含 SDK、其他遊戲資產或正式專案）。不覆寫原有 Ren’Py 轉接器或兩款既有遊戲。

### 精確狀態／路線

神韻排序、RNG、交易、一次性事件和普通變數均由 Core 真正求值，所有路線圖節點從輸出前驗證的可達狀態產生。即使同一場次頁碼、普通變數及 once flags 相同，只有完整 RPG／互動狀態等價才可以合流。Native runtime 不重新猜測任何條件，只依當前節點列出的 action/target 邊前進；非法 action、無效路線、跨修訂存檔不會取得新狀態。

Native `call screen` 閱讀介面提供作者解析後的台詞、說話角色、實際合法選項、Back／Restart／Save／Load。按一般 Back 返回上一個 route node；原生 rollback 恢復 Ren’Py 關聯的互動 checkpoint。路徑以每步重新賦值的新清單保存，不修改舊 route。路線上限 10,000 節點，可返回／重啟；不存在選項的結局提供返回或重啟。

Native `FileSave/FileLoad` 存檔以專案 ID 及 adapter 修訂隔離目錄。 `after_load` 再核對儲存的修訂 ID 及每一步 route adjacency，避免用合法 node id 跳過條件。只應載入自己信任的 Ren’Py 原生存檔（原生格式是 pickle，這不是非信任存檔的安全沙盒）。另有開發用純 API `uge_graph_save_text(route)` 與 `uge_graph_restore_text(raw)`，以 1 MiB 上限的 JSON 儲存／恢復 route，嚴格核對 format、schema、projectId、revision、重複鍵、入口、節點存在性及 adjacency；這兩個函數可供未來工作台 portable-save UI 使用，本版主要玩家介面使用原生 Save/Load，不宣稱已提供 JSON 檔案選擇器。

### 唯讀資料與顯示

- 故事顯示取 Core 已解析的 author variant；作者文字全部位於 JSON，沒有插入任何可執行 Python 或 screen-language 源碼。動態文本使用 `substitute False`，花括號轉為字面值，禁止將文字視作 Ren’Py tag／連結或變數插值。
- State / RPG 面板為當前變數、once IDs 與 RPG snapshot 的唯讀展示，交易、RNG 或戰鬥事件仍由 Core/作者事件決定，不提供自由即時戰鬥或任意修改數值。
- Notes / Evidence 面板只取當前節點的 `interactionView` 投影，不向 screen 傳 raw interaction。已發現未讀記錄只見標題，揭露/閱讀/解鎖後才可在該節點顯示相應內容；未揭露且所有路徑均不可達的秘密內容不被打包。然而這是本機圖資料而非 DRM：可手動檢視輸出 JSON 的人仍能瀏覽未來可達路線的節點。
- Tables 面板唯讀顯示 table 欄位規格與每頁最多八筆 row；JSON 原本的安全整數、布林、字串、null 及 row/character ID reference 均保留（不轉為浮點）。Python 標準 JSON 解析精確保留 JS safe integer。每段展示文字最多 2,500 字元，可翻頁看完整資料；輸出到 screen 的節點和表資料為 defensive copy 或專用投影，不能修改圖。
- 控制介面為最小原生測試殼；中文正文及全量正式遊戲 UI 仍需取得對應授權字體、視覺設計與平台驗收。

## 驗收

- `node --test tests/renpy-graph.test.cjs`：共同完整 RPG＋互動 fixture、兩個 trace-order 分支到相同場次、交易／RNG 分離、resolved author variant、合法 choice gating、已揭露資料、未可達秘密內容不打包、精確 tables、原 Core 每條邊、原 Godot graph parity、固定 RPY/資料分離、影音和失敗路線拒絕、可重現 ZIP 文件圖。本機通過。
- `python tests/renpy_graph_native.py --parity-only`：執行實際生成 RPY 的 Python init runtime（只替換引擎開檔 API）對兩條 Core 路徑逐步驗證、作者對話、互動投影、RPG snapshot、最大安全整數、備份資料不可修改、portable route 回退/重啟/匯出/恢復、非法動作/捷徑/錯誤版本/重複鍵拒絕。本機通過。
- `python tests/renpy_graph_native.py <SDK 路徑>`：完整生成 Ren’Py 專案的 lint 與 native Testcase，開啟實際閱讀畫面、點選 route edges、揭露 projection/讀取 table 頁、測試括號與花括號字面文字、AB/BA 作者變體與 RPG/交易分歧、choice gated action、原生 rollback、native Save/Load、Back／Restart。SDK 尚未在本機安裝；新增 SDK Windows/Linux 驗收等待私有遠端 native CI，不能提前宣稱通過。

原生 API 參照：[File access](https://renpy.org/doc/html/file_python.html)、[Screen Language](https://renpy.org/doc/html/screens.html)、[Text](https://renpy.org/doc/html/text.html)、[Saving/Loading/Rollback](https://renpy.org/doc/html/save_load_rollback.html)、[Automated Testing](https://renpy.org/doc/html/testcases.html)。

0.11 原生修正：作者選項及表格名稱使用非插值的 text 子節點；選項／表格分頁按鈕不放進可拖曳 viewport。Windows/Linux Ren’Py 8.6.2 真實 SDK lint、原生互動、存讀與回退雙平台通過（[QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52453215323)）。
