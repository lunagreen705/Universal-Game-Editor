# Unity 跨引擎敘事轉接器（原生驗收待補）

## 打開專案

`UGEUnity.compile(project)` 傳回「相對路徑 → UTF-8 文字」的獨立 Unity 專案檔案集合。可由編輯器下載 ZIP 後解壓至空資料夾，使用 Unity Hub/Open 選定含 `Assets`、`Packages`、`ProjectSettings` 的根目錄，開啟 `Assets/Scenes/Main.unity` 並 Play。選單 `UGE/Open Narrative Scene` 可開啟主場景、補上 build entry；它從不自動覆寫無法匯入的場景或改動其他場景清單。

工程以 Unity **2022.3 LTS** 的初版版本檔與內建 IMGUI、JSON 序列化模組為目標，沒有第三方套件。C# 以 `RuntimeInitializeOnLoadMethod` 啟動獨立敘事 UI；不需手動擴充原作或加入未知腳本。這是針對該 API 系列生成的草稿工程，目前無法確認實機匯入或版本相容性。

## 能力和語義

- `preflight(project)` 提供錯誤警告；`buildGraph(project)` 將 Godot 轉接器共用的精確 UGE 可達狀態圖轉為 Unity `JsonUtility` 的具名 DTO 陣列。每個節點保留原始 UGE `snapshotJson`、旗標 JSON、已觸發 once 事件和合法邊；所有條件、變數範圍、事件效果及分支已在原核心計算。
- Unity 端 `NarrativeRuntime` 只沿宣告邊行走。UI 使用純文字標籤，不插入任何作者內容至 C# 源碼。讀取存檔時以原工程 ID、修訂指紋、起始點和每個轉移驗證路徑，成功後才套用，錯誤不改現有狀態。未知 JSON 欄位不參與狀態；這是相容性門檻而非防篡改，不是多人遊戲服務。
- 上限 50,000 狀態節點、24 MB 圖、10,000 回溯紀錄。不支援 RPG、資料表、素材、聲音、演出 cue、任意未知專案欄位及死路／截斷路線；拒絕匯出避免無聲漏失。
- 本版不含 Unity prefab/Animator/序列化場景視覺、原生 RPG、CJK 字型調整、Unity Player 安裝包、其他 Unity 版本／平台驗證。可自己操作 Unity 原生專案但尚無逆向匯入。
- 存檔放在 Unity `Application.persistentDataPath`；同一工程 ID+指紋分離各版本。替換既有存檔若失敗則報錯，不先刪除原存檔；仍須在目標平台驗證 `File.Replace` 能力。

## 測試與狀態

已執行 `node --test tests/unity-adapter.test.cjs`：完整狀態圖與原核心每條邊比對、once 事件循環、DTO 保真、確定性輸出、靜態專案結構/ZIP、未知欄位和未支援機制拒絕。測試用合成資料。

**截至本版，雲端環境沒有可用 Unity Editor，也沒有 dotnet/csc/mcs/mono C# 編譯器。尚未編譯執行 C#，不能宣稱原生 Unity 已驗收。** 已附後續可跑的原生批次測試：在已安装且合法啟用的 Unity Editor 環境，指定 `UNITY_EDITOR` 後執行 `python tests/unity_native.py`。它從生成工程匯入並編譯 C#，呼叫 `UGE.UGEEditorTools.Verify`，實際測試進出合法路線、回溯、存檔復原與不相容拒絕。若沒有合法安裝或驗證標記，腳本會失敗而非假裝通過。此測試不下載、不申請授權或登入。
