# Unity 跨引擎敘事轉接器（原生驗收待補）

## 打開專案

`UGEUnity.compile(project)` 傳回「相對路徑 → UTF-8 文字」的獨立 Unity 專案檔案集合。可由編輯器下載 ZIP 後解壓至空資料夾，使用 Unity Hub/Open 選定含 `Assets`、`Packages`、`ProjectSettings` 的根目錄，開啟 `Assets/Scenes/Main.unity` 並 Play。選單 `UGE/Open Narrative Scene` 可開啟主場景、補上 build entry；它從不自動覆寫無法匯入的場景或改動其他場景清單。

工程以 Unity **2022.3 LTS** 的初版版本檔與內建 IMGUI、JSON 序列化模組為目標，沒有第三方套件。C# 以 `RuntimeInitializeOnLoadMethod` 啟動獨立敘事 UI；不需手動擴充原作或加入未知腳本。這是針對該 API 系列生成的草稿工程，目前無法確認實機匯入或版本相容性。

## 能力和語義

- `preflight(project)` 提供錯誤警告；`buildGraph(project)` 將 Godot 轉接器共用的精確 UGE 可達狀態圖轉為 Unity `JsonUtility` 的具名 DTO 陣列。每個節點保留原始 UGE `snapshotJson`、旗標 JSON、已觸發 once 事件和合法邊；所有條件、變數範圍、事件效果及分支已在原核心計算。不另將 RPG／敘事互動規則直譯 C#。
- RPG：新增 `rpgJson` 完整 RPG 狀態快照（角色、庫存、裝備、金錢、位置、種子、RNG、戰鬥與時間），圖中的每條作者事件路線已有精確狀態，UI 僅顯示並沿邊操作。未加入任意自由 RPG 操作介面。
- 作者敘事互動：`interactionView` 保留核心 `Interaction.view` 的可見投影；為 `JsonUtility` 相容將 toneScores 轉為 ID/value 陣列，其餘投影保留。以 `hasInteraction` 區分有互動的節點和舊資料。對話已由核心 `Core.dialogue` 解析作者宣告的變體。原生 C# 「敘事互動紀錄（唯讀）」只讀該節點投影：已取得留痕、語氣數值、已揭露證據、已找到紀錄標題（已讀才顯示正文字）、已解鎖手記、個人手記及搜尋詞。不是自由輸入終端。
- 資料圖鑑：可藉 `TableSummaries()`、`GetTable(id)`、`GetRow(tableId,rowId)` 讀取防禦性副本。DTO 使用具名欄位、列與儲存格陣列，`type` 保留來源型別，`isNull` 表示明確 null；原稿缺值則不產生儲存格。整數以 C# long 保存 JS 安全整數範圍，布林及文字/角色/跨表 ID 分別映射，不用字串猜測型別。UI 提供切換表、欄位摘要及資料列 ID 查詢，不修改來源資料。
- Unity 端 `NarrativeRuntime` 只沿宣告邊行走。UI 使用純文字標籤，不插入任何作者內容至 C# 源碼。讀取存檔時以原工程 ID、修訂指紋、起始點和每個轉移驗證路徑，成功後才套用，錯誤不改現有狀態。舊無擴充特性的圖 DTO、節點 ID、指紋及存檔封裝均保持不變；RPG/互動狀態仍由完整快照區分。這是相容性門檻而非防篡改。
- **可見性不是加密**：離線狀態圖中其他可達節點仍可能包含未來可見的正文和狀態。本版只設計當前 UI 不讀 raw interaction 內容，不聲稱防劇透或秘密儲存。
- 上限 50,000 狀態節點、24 MB 圖、10,000 回溯紀錄；轉成 Unity DTO 時逐項累計 UTF-8 大小並檢查最終容量。不支援素材、聲音、演出 cue、任意未知欄位、失敗 RPG/互動事件以及死路／截斷路線；拒絕匯出避免無聲漏失。
- 本版不含 Unity prefab/Animator/序列化場景視覺、自由原生 RPG 操作、CJK 字型調整、Unity Player 安裝包、其他 Unity 版本／平台驗證。可自己操作 Unity 原生專案但尚無逆向匯入。
- 存檔放在 Unity `Application.persistentDataPath`；同一工程 ID+指紋分離各版本。替換既有存檔若失敗則報錯，不先刪除原存檔；仍須在目標平台驗證 `File.Replace` 能力。

## 測試與狀態

已執行 `node --test tests/unity-adapter.test.cjs`：完整狀態圖與原核心每條邊及位置快照比對、once 事件循環、RPG 不同 RNG/交易路線、型別 DTO（最大安全整數、布林、跨表引用、缺值和 null 區分）、留痕順序及作者對話變體、當前已讀/解鎖投影、確定性輸出、靜態專案結構/ZIP、未知欄位／失敗交易／超限拒絕。測試用合成資料。

**截至本版，雲端環境沒有可用 Unity Editor，也沒有 dotnet/csc/mcs/mono C# 編譯器。尚未編譯執行 C#，不能宣稱原生 Unity 已驗收。** 在已安裝且合法啟用的 Unity Editor 環境，指定 `UNITY_EDITOR` 後執行 `python tests/unity_native.py`。腳本從舊敘事及擴充功能兩套生成工程匯入、編譯 C#，再實際測試合法路線、RPG 交易狀態、型別欄位與防禦性副本、作者互動可見性、回退、存檔復原與不相容拒絕。如果沒有合法安裝或正確驗證標記，腳本會失敗而非假裝通過。此測試不下載、不申請授權或登入。此處僅檢查 Python 測試腳本語法及 JS 資料驗證，尚未執行 Unity 二進位測試。

0.13：真實 .NET 8 SDK 編譯生成 Runtime，使用 test-only JsonUtility shim，執行完整狀態與存檔測試通過；詳細見 [獨立 C# 驗收](unity-dotnet.md)。Unity Editor／原生 JsonUtility／封裝仍未驗。
