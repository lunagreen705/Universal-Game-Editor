# 0.13 驗收清單與界線

此表用實測證據，而非功能名稱或虛構完成百分比。相同通用專案依目標引擎能力選擇獨立輸出；未支援項目拒絕，不靜默刪除。

| 目標 | 可獨立交付的能力 | 驗收／剩餘條件 |
|---|---|---|
| P1 資料與素材 | 型別清冊、跨表引用、核准、實檔盤點、立繪對照、角色造型組件、素材封包 | Node／離線瀏覽器；作者正式美術與核准仍由 A 組／總監決定 |
| P1 事件與演出 | 場次、頁、選項事件；有序、可重入、回放；鏡頭圖層、轉場、時間軸、音軌 | Web 實際瀏覽器、Ren’Py 與 Godot 各自已驗子集；音訊不承諾樣本級精準 |
| P2 劇本與規則 | 分支圖、連貫性、固定結局、世界地圖、行程、戰鬥、職業、表單、留痕與調查、讀者指令 | 真正 Core 與實際使用者介面；未窮盡的自由指令不能當成全路線已證明 |
| P2 作者工作流 | 本機多專案、撤銷／復原、候選審閱、核准素材封包、語系清冊、Web 遊戲內語系、就緒報告 | 真實離線 Chromium，匯出不改原稿；正式翻譯文字、審閱決定須作者核准 |
| P3 Web | 敘事、音畫、RPG、資料表、直接互動與 v2 存檔、閱讀偏好 | 真實 Chromium；無外部網路 |
| P3 Ren’Py | 基礎劇本、50ms 視覺、精確 RPG／互動狀態圖、視覺及立即 PCM 音訊獨立模式 | 8.6.2 Linux/Windows 已驗基礎、狀態圖、Graph AV、即時 PCM Graph AV Audio（獨立 JSON 槽） |
| P3 Godot | 原生精確圖、靜態及定時視覺、定時 PCM 聲音、原生讀者工具 | 4.8 實際 native；音軌與視覺時間非樣本級重放 |
| P3 Unity | 精確資料圖、RPG／互動、資料表、獨立 Runtime（C#） | 真 .NET 8 編譯與執行，使用 test-only JsonUtility shim；合法 Unity Editor、原生序列化及封裝需實際環境 |
| P3 Unreal | 完整資料圖、RPG／互動、型別 Blueprint 查詢、獨立 C++ Runtime | 真 C++17 編譯與執行；合法 Unreal Editor、UHT、封裝須原生環境 |
| P4 舊資料 | 嚴格靜態遷移、Venus 完整來源診斷、選定旗標/數值條件效果、IWT 重複留痕與語氣選定元件等價轉換 | 合成、來源讀取及等價測試；任意表達式、專屬遊戲 UI、未選規則、完整正式原作尚未移植，不自動採用 |
| P4 私人工作台 | Windows/macOS/Linux Node 回歸，真實離線 browser 可運行，私人可重現 ZIP、CLI、使用手冊、資源檢查 | 工作台不含原稿/原作素材/SDK；最終遊戲成品發行需總監各項驗收 |

## 最終還需要什麼

1. Unity / Unreal 原生驗收：合法已安裝的 Editor、可執行專案與各目標硬體。獨立語言 Runtime 測試不等於引擎驗收。
2. 完整舊遊戲移植：明確選定 IWT / Venus 正式來源版本、各專屬動態行為的作者決策及實際內容核准。不可為了相容而猜測、移除或改寫原作語義。
3. 發行：正式素材、劇本與翻譯核准，真實玩家/硬體試玩，以及總監最終放行。私人編輯工具包並非公開遊戲發行。
4. 按實際故事需要新增其他通用能力；現有固定圖平台不假裝支援所有自由 RPG／玩家輸入、所有影音格式、任意腳本或任意引擎。

目前版本的可操作範圍已形成同一套通用離線工作流，後續不宜僅堆疊模組名稱而犧牲作者使用性。

## 最終驗收證據（0.13.0）

- [Windows/macOS/Linux 73 項 Node 與 25 套真實離線 Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52456252374)：全部通過（已驗程式 commit dba2b27）。
- [Ren’Py 8.6.2 Windows/Linux 含 Graph AV Audio](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52455658697)：全部通過，包含真實 JSON 路線存讀與固定音效復原。
- [Unity 獨立 .NET 8 Runtime](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454827949)：編譯執行成功，非 Unity Editor。
- Godot 4.8 基礎／RPG／敘事互動、靜態和定時視覺、定時音訊及原生閱讀器各於本機實際執行通過。C++17 Runtime 在 Linux/Windows CI 實際編譯和執行。
- 私人 ZIP 含固定版本及逐檔 SHA-256，非公開遊戲發行。
