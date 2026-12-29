# Godot 4 跨引擎敘事輸出

## 開啟遊戲
在 Universal Game Editor 匯出 Godot 檔案集合（或用 Node 中的 `UGEGodot.compile(project)` 取得「相對路徑 → UTF-8 文字」對照）。將 `project.godot`、`main.tscn`、`main.gd`、`runtime.gd`、`story.json` 保存至同一獨立專案根目錄；`README.txt` 為說明。用 Godot 4 開啟 `project.godot`，執行主場景。工具不下載引擎、不改動現有 Godot 專案，也不需要外部網路。

## 能力契約
- `UGEGodot.preflight(project)` 返回 `{errors,warnings}`。`buildGraph(project)` 產生帶狀態快照的獨立狀態圖；`compile(project)` 返回上述檔案對照，錯誤或超限直接拋出。
- 不是另一份規則直譯器：匯出時使用同一個 UGE 核心的 `start/next/available` 逐一計算所有可達狀態和合法轉移。圖節點由場次、頁索引、型別狀態、一次事件集合與結束狀態組成，因此布林／整數上下限／列舉、條件、效果、事件順序、once 消耗與循環皆由原核心計算，不會因不同語言重實作而改義。
- Native Godot 的 GDScript 只沿合法邊切換、顯示純文字台詞與選擇，並儲存可回退路徑。作者文字與邏輯不產生任意 GDScript 執行內容，圖 JSON 和程式分離。存檔包含工程 ID、版本指紋及已走路徑；載入會驗證每一跳，不能直接指定不可達節點，且錯誤不改現有狀態。指紋是相容性檢查，不是加密或防作弊。
- 目前圖最多 50,000 節點、JSON 24 MB、遊玩回溯最多 10,000 步；超限直接拒絕，不截斷路線。先使用 UGE 既有路線掃描，死路／掃描超限同樣拒絕；若有未達場次或無結局循環，preflight 提示。
- 未支援的資料庫、RPG、素材、聲音及視覺 cue、其他未知欄位等阻擋輸出，不會假裝可玩。Godot 可自行接替輸出後的演出層；若需將其回寫通用編輯器，目前尚未實作。
- 這是一個 Godot 4 可執行敘事子集，不是通用 RPG 完成版，也不是打包完整 Godot 桌面／行動遊戲；平台匯出模板、UI 排版實機（含 CJK 字型）及其他 Godot 版本需後續測試。

## 驗收
- `node --test tests/godot-adapter.test.cjs`：獨立合成循環／分支案例，全圖每條邊對照原核心、once 事件集合、資料確定性、原輸入不變及能力拒絕。
- `python tests/godot_native.py`：必須使用本機已安裝的 Godot 4（可指定 `GODOT`），測試真正匯出到臨時目錄，啟動主場景及原生 GDScript，逐項比對核心狀態快照，驗證存檔往返、回退、假跳／不相容存檔與非法選項拒絕。沒有執行網路下載。
- 已用本機 **Godot 4.8.stable** headless 完整通過以上測試。未宣稱圖形畫面或其他平台已實機驗收。
