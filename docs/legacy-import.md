# 舊專案匯入｜非破壞、明確能力門檻

## 開發介面

瀏覽器：先載入 `src/core.js`（含其依賴），再載入 `src/legacy-import.js`。
Node：`const legacy = require('./src/legacy-import.js')`。

`legacy.importData(jsonTextOrObject, {castNames: {speakerKey: "顯示名稱"}})`

返回 `{format, ok, project, report: {errors, warnings, unsupported, counts, mappings}}`。
`ok === true` 才能採用 `project`；它是獨立新物件，從不修改輸入或舊倉庫。任何未支援且帶語義的欄位均阻止生成可玩的工程，返回 `project: null`。`report.errors` / `unsupported` / `warnings` 以 `{path, why}` 定位。失敗時仍提供已辨識的 ID 對照與數量，供遷移作業盤點；絕非完整移植成功。驗證通過仍要作者核對實際文字、角色顯示名稱與路線。無讀檔之外的副作用，不執行外來表達式或指令。

## IWT

依原始 `editor/core.js`、`timeline-core.js`、`story-core.js`、`workspace-core.js`（已核對現行 schema 1）：

- 直接支援劇本草稿 `{schema:1,title,entry,scenes}`：場次、頁、角色鍵、選項和自動接續。旁白對應 null；原格式只有角色鍵，若未傳入 `castNames` 則以來源鍵作顯示名稱並提醒作者。
- `kind: iwt-story-logic, schema:1`：當演出清單及未移植功能為空時，可移植旗標布林/有界整數、錨點符合的頁面 set/add 效果、選項旗標比較與 set/add 效果。先比對原文、說話者、去向與既有頁 ID，不猜測錯位錨點。
- `kind: iwt-direction` 只接受空的構圖／cue；`kind: iwt-workspace` 若有角色設定、構圖草稿或翻譯則阻擋，請從原工作台另存劇本或條件 JSON。
- 留痕、語氣版本、演出、特定互動、固定終點條件、敘事檢核、本地化目前不會自動移植。錯誤和缺件不會被靜默吞掉。
- 原有穩定 `sceneKey` 與 `pageId` 保留；未啟用穩定頁面模式的舊稿，從來源場次鍵＋位置穩定產生 ID。IWT schema 1 選項無獨立 ID，現以場次鍵＋選項位置生成；台詞或選項重排可能影響位置型 ID。平行輸入多次結果一致，偵測 ID 衝突即阻擋。

## Venus-Dream

核對 `Source/portable360.js`、`Ports/README.md`、`Source/README.md`、`Content/story/scenes.json`、`Content/rules/systems.json`、`Project/project.json` 的格式及欄位型別。原編輯器「匯出移植資料」下載 `venus.json`，根契約是 `format:"venus-dream", schemaVersion:1, version, content, project, presentation`。原 `Project/project.json` 是 `venus-studio-2` 的作者覆寫，單獨使用沒有原作場景，必須阻擋。

目前實作**靜態最小子集**：`content.systems.entry`、普通 `kind:"main"` 的靜態場次、無效果的 `choiceId/text/to` 靜態選項、原專案 ID/標題，並使用來源命令鍵生成確定性選項 ID。若有 `editor` 目錄則只提示，不拿預覽代替原作。原版完整的 v3.7.5 快照有動態行為、地方事件、各類狀態和演出，會返回可定位的未支援清單而非假裝可玩；最小子集測試用合成資料，不包含任何遊戲內容。

仍須後續實現：白名單表達式（`$get/$if/$op/$context` 等）、狀態前置與結算次序、角色／旅伴／命令／物件／RPG／日程／事件、作者補丁、後三部動態路線、素材演出、存檔與回溯等才可完整移植。任何現階段不可表達的欄位均保留於原來源檔案，使用者不得以本次轉換取代來源檔。

## 測試

`node --test tests/legacy-import.test.cjs` 測試確定性、穩定 ID、錨點拒絕、布林及整數的真實核心狀態/分支、非破壞性、格式判斷、未知欄位/動態邏輯阻擋、Venus 最小靜態子集。沒有採用原作資料或素材作为測試內容。完整遊戲遷移尚未驗收。
