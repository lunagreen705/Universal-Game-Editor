# Unreal Engine 5 通用敘事轉接器

本版交付獨立 Unreal C++ 專案的原始碼模組、Blueprint 可呼叫的敘事元件，以及可安全解析的編碼狀態圖。沒有假造 Unreal 的 .uasset、地圖或 UI Widgets；未安裝 Unreal Editor 的環境只驗收同一元件所使用的引擎無關 C++17 核心。**原生 Unreal 建置、Blueprint 載入及封裝尚待實際引擎驗證**。

## 輸出與使用

`UGEUnreal.compile(project)` 回傳檔案集合，可用 UGE 的 ZIP32 匯出。瀏覽器需先載入 `core.js` 及 `godot-adapter.js`；Node 可直接 require。 `preflight(project)` 與 `buildGraph(project)` 明確提供檢核及精確狀態圖。

解壓到獨立目錄，使用已安裝的 Unreal Engine 5 與其 C++ 開發工具：

1. 開啟 `UniversalNarrative.uproject`，依引擎提示生成／建置專案 C++ 模組。
2. 建立地圖或在專案內建立 Actor 並加入 `UgeNarrativeComponent`，在 BeginPlay 會讀取 `Content/UGE/story.uge`。
3. Blueprint UI 使用 `GetStoryTitle`、`GetCurrentNode`（類型、場次、說話者、正文、完整位置 JSON）、`GetAvailableChoices`（Action＋Label）更新畫面。
4. 呼叫 `Advance(Action)` 前進；一般頁面／自動接續 Action 是空字串，選項則用提供的 ID，不自行推測。
5. `Rollback()`、`Restart()` 做回退或重新開始；`SaveText()`／`LoadSaveText()` 產生或載入可攜路線存檔字串。在實際專案自行將字串放入 Blueprint SaveGame 或其他本地存檔方式；元件不管理磁碟存檔槽。
6. `IsStoryReady()`／`GetLastError()` 回報載入狀態及錯誤。每次以回傳成功值決定是否刷新畫面。

`Config/DefaultGame.ini` 提供故事資料的 NonUFS staging 設定；發行前務必在目標 Unreal 版本驗證實際封裝可讀取這個資料檔。

## 能力與安全

與 Godot 轉接器共用 `UGEGodot.buildGraph`：以現有 UGE 核心實際展開確切的場次、敘事變數、條件選項和普通事件，以完整位置為節點；Unreal 不再詮釋作者腳本或動態計算事件。無需複製兩套引擎規則，也不會因引擎語法差異忽略事件或改變劇情。僅支援此精確圖的同一功能子集：布林／整數／列舉、選項、一次及重複觸發事件、可重放狀態與回退。RPG、資產與實檔、資料表、演出 cue、未支援擴展欄位均拒絕匯出；路線掃描或節點上限不足時亦拒絕。

資料檔使用固定格式 `UGE-UNREAL-GRAPH/1`，UTF-8 欄位以 canonical base64 放在獨立行，非作者輸入的 C++ 原始碼。解析器限制 UTF-8、NUL、節點數、邊數、長度、字元和型態，驗證所有邊目標及每個節點唯一的 Action；最多 50,000 個節點、底層圖 24 MiB、資料編碼 48 MiB。原始文字有 NUL 或不合法 UTF-16 時事前明確拒絕，避免轉換時靜默改寫。

存檔文字固定標頭 `UGE-UNREAL-SAVE/1`、projectId、revision、路線節點數以及節點路徑。限制 10,000 個位置及 1 MiB，載入時核對專案／版本、起點、每一步實際存在的合法邊、尾端資料。不存在／非相鄰節點及過時版本的存檔被拒絕，原進度保持不變。圖重新載入失敗也不改動已載入的資料與進度。revision 是相容性指紋，不是加密簽章；故事資料本身仍視為作品原始檔，讀者若修改資料就等於改變作品，不能宣稱防作弊或防竄改。

## 測試與未驗收事項

`UGE_REQUIRE_CPP=1 node --test tests/unreal-adapter.test.cjs` 需本機 GCC 或 Clang。測試生成實際 C++17 檔案，以 `-Wall -Wextra -Werror -pedantic -fno-exceptions` 編譯執行，不使用 Unreal 的任何授權套件，確認 Unicode／正文顯示、UGE 核心位置與 C++ 路徑逐一步一致、普通事件與變數、選項、回退、重啟、存檔重播、非法跳轉拒絕、圖解析錯誤交易性，以及 ZIP 匯出與不支援功能拒絕均通過。找不到 C++17 編譯器時預設明示只跑 JS 測試；設定上述環境變數則嚴格失敗。

**不是原生 Unreal 測試**：須有合法、已安裝 Unreal Engine 5 及平台 C++ 開發環境才能驗證 UBT/UHT、Blueprint API、地圖／UI 接入與封裝資料路徑。先在專案內正確打開並建置元件，建立繪本式 UI，再用相同測試劇本逐步比對，不在未驗證前宣稱已完成跨平台遊戲發行。
