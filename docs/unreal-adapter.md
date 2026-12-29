# Unreal Engine 5 通用敘事、RPG 與互動轉接器

本版交付獨立 Unreal C++ 專案的原始碼模組、Blueprint 可呼叫的敘事元件，以及可安全解析的完整狀態圖、唯讀型別資料圖鑑。支援作者安排的 RPG／敘事互動事件、條件選項、實際解析語氣變體。沒有假造 Unreal 的 .uasset、地圖或 UI Widgets；未安裝 Unreal Editor 的環境只驗收同一元件所使用的引擎無關 C++17 核心。**原生 Unreal 建置、Blueprint 載入及封裝尚待實際引擎驗證**。

## 輸出與使用

`UGEUnreal.compile(project)` 回傳檔案集合，可用 UGE 的 ZIP32 匯出。瀏覽器需先載入 `core.js` 及 `godot-adapter.js`；Node 可直接 require。 `preflight(project)` 與 `buildGraph(project)` 明確提供檢核及精確狀態圖。

解壓到獨立目錄，使用已安裝的 Unreal Engine 5 與其 C++ 開發工具：

1. 開啟 `UniversalNarrative.uproject`，依引擎提示生成／建置專案 C++ 模組。
2. 建立地圖或在專案內建立 Actor 並加入 `UgeNarrativeComponent`，在 BeginPlay 會讀取 `Content/UGE/story.uge`。
3. Blueprint UI 使用 `GetStoryTitle`、`GetCurrentNode`（類型、場次、說話者、正文、公開位置 JSON、RPG 狀態 JSON、可見互動投影 JSON）、`GetAvailableChoices`（Action＋Label）更新畫面。
4. 呼叫 `Advance(Action)` 前進；一般頁面／自動接續 Action 是空字串，選項則用提供的 ID，不自行推測。
5. `Rollback()`、`Restart()` 做回退或重新開始；`SaveText()`／`LoadSaveText()` 產生或載入可攜路線存檔字串。在實際專案自行將字串放入 Blueprint SaveGame 或其他本地存檔方式；元件不管理磁碟存檔槽。
6. `IsStoryReady()`／`GetLastError()` 回報載入狀態及錯誤。每次以回傳成功值決定是否刷新畫面。

`Config/DefaultGame.ini` 提供故事資料的 NonUFS staging 設定；發行前務必在目標 Unreal 版本驗證實際封裝可讀取這個資料檔。

## RPG、敘事互動與唯讀資料圖鑑

與 Godot 轉接器共用 `UGEGodot.buildGraph`：以現有 Core 實際展開確切場次、敘事變數、條件選項、普通事件、RPG 與敘事互動的完整狀態及可見資料。Unreal 不再詮釋作者腳本或動態計算事件；所有可以影響未來行為的 Core 狀態均參與底層圖節點識別，包括 RNG、庫存、交易、時間、戰鬥、已觸發一次事件、互動旗標與留痕順序。

- 只有作者安排的事件觸發共同 RPG／互動規則，預檢拒絕規則、引用、交易、互動動作及路線失敗。讀者只能沿可用圖邊前進，元件不提供任意自行交易、移動、戰鬥、檢索、寫筆記或規則注入。
- `GetCurrentNode().RpgStateJson` 提供當前完整 RPG 狀態（非 RPG 作品為空字串）；作者可設計 Blueprint 角色、庫存、裝備或時鐘檢視。RPG 數值均可見，無隱藏角色／數值策略。
- `GetCurrentNode().InteractionViewJson` 由真正 `Interaction.view` 生成（非互動作品為空字串）：已取得留痕、語氣分數、揭露／收集證物、已找到紀錄標題及已閱讀紀錄文字、解鎖筆記、手記與檢索歷史。實際台詞使用 `Core.dialogue`。
- `GetCurrentNode().PositionJson` 是公開普通敘事位置、變數、已觸發事件和 RPG 的 JSON，刻意移除 raw interaction state；沒有新增功能的作品位置 JSON 維持原樣。內部精確 `positionJson` 仍包含完整 Core 狀態供圖與驗收，不由一般 Blueprint-facing API 顯示 raw interaction。
- 原始故事資料仍可被讀者自行檢查，條件揭露不是加密，不能宣稱保密或防作弊。

`GetCatalogTables()` 傳回各表穩定 ID、顯示名、總列數與欄位規格（ID、名稱、型態、必填、跨表引用目標）。`GetCatalogRows(TableId, Offset, Limit)` 傳回零起算的指定列，單次最多 100 列，預設 25；無效表／範圍傳回空陣列。每列／格為 Blueprint USTRUCT：

- Cell `ColumnId`、`Type`、`bPresent`、`bIsNull` 保留型別、缺欄、明確 null；`TextValue` 保存字串或穩定引用 ID，整數以 `IntegerValue` int64 提供完整 JS safe integer（±9,007,199,254,740,991），布林另以 `bBoolValue` 提供。
- 解析器驗證欄／列 ID 唯一性、欄型、必填、整數範圍、布林、跨表列引用存在；原專案 Core 預檢解析角色等引用。無修改、刪除或動態計算，所有合法列均可讀。
- 額外容量限制 512 表／100,000 列／250,000 格（單表最多 10,000 列、64 欄），超限拒絕而非省略。

## 能力、版本與安全

支援布林／範圍整數／列舉、條件分支、一次及重複事件、作者 RPG／互動動作、條件語氣、可重放狀態與回退、唯讀型別資料。素材清冊／實檔、音畫演出 cue、未契約擴展欄位明確拒絕；路線掃描或節點上限不足亦拒絕。

沒有 RPG／敘事互動／資料表的作品沿用既有 `UGE-UNREAL-GRAPH/1` 資料布局。啟用任一新增功能時使用 `UGE-UNREAL-GRAPH/2`，在原標頭後新增有界型別資料圖鑑及各節點公開位置、RPG／互動可見投影欄位；底層完整位置、原圖節點 ID 與相鄰邊保持確切。新版純 C++17 解析器可同時讀取兩種格式，v1 不被靜默重寫。

資料檔 UTF-8 欄位以 canonical base64 放在獨立行，非作者輸入的 C++ 原始碼。解析器限制 UTF-8、NUL、節點數、邊數、長度、字元和型態，驗證所有邊目標及每個節點唯一的 Action；最多 50,000 個節點、底層圖 24 MiB、資料編碼 48 MiB。原始文字有 NUL 或不合法 UTF-16 時事前明確拒絕，避免轉換時靜默改寫。

存檔文字仍固定標頭 `UGE-UNREAL-SAVE/1`、projectId、revision、路線節點數以及節點路徑。限制 10,000 個位置及 1 MiB，載入時核對專案／版本、起點、每一步實際存在的合法邊、尾端資料。不存在／非相鄰節點及過時版本的存檔被拒絕，原進度保持不變。圖重新載入失敗也不改動已載入的資料與進度。revision 是相容性指紋，不是加密簽章；故事資料本身仍視為作品原始檔，讀者若修改資料就等於改變作品，不能宣稱防作弊或防竄改。

## 測試與未驗收事項

`UGE_REQUIRE_CPP=1 node --test tests/unreal-adapter.test.cjs` 需本機 GCC 或 Clang。測試生成實際 C++17 檔案，以 `-Wall -Wextra -Werror -pedantic -fno-exceptions` 編譯執行，不使用 Unreal 的任何授權套件，確認 Unicode／正文顯示、UGE 核心位置與 C++ 路徑逐一步一致、完整 RPG（含 RNG／時鐘）及互動狀態、實際語氣、可見投影與公開狀態（不顯示 raw interaction）、型別資料格與整數／布林／跨表引用／null／缺欄及非法資料拒絕、普通事件與變數、選項、回退、重啟、存檔重播、非法跳轉拒絕、v1／v2 圖解析錯誤交易性，以及 ZIP 匯出與不支援功能拒絕均通過。找不到 C++17 編譯器時預設明示只跑 JS 測試；設定上述環境變數則嚴格失敗。

**不是原生 Unreal 測試**：須有合法、已安裝 Unreal Engine 5 及平台 C++ 開發環境才能驗證 UBT/UHT、Blueprint API、地圖／UI 接入與封裝資料路徑。先在專案內正確打開並建置元件，建立繪本式 UI，再用相同測試劇本逐步比對，不在未驗證前宣稱已完成跨平台遊戲發行。
