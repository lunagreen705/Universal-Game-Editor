# 舊專案匯入｜非破壞、明確能力門檻

## 開發介面

瀏覽器：先載入 `src/core.js`（含其依賴），再載入 `src/legacy-import.js`。
Node：`const legacy = require('./src/legacy-import.js')`。

`legacy.importData(jsonTextOrObject, {castNames: {speakerKey: "顯示名稱"}, iwtAssetCatalog: csvTextOrRows})`

返回 `{format, ok, project, report: {errors, warnings, unsupported, counts, mappings}}`。
`ok === true` 才能採用 `project`；它是獨立新物件，從不修改輸入或舊倉庫。任何未支援且帶語義的欄位均阻止生成可玩的工程，返回 `project: null`。`report.errors` / `unsupported` / `warnings` 以 `{path, why}` 定位。失敗時仍提供已辨識的 ID 對照與數量，供遷移作業盤點；絕非完整移植成功。驗證通過仍要作者核對實際文字、角色顯示名稱與路線。無讀檔之外的副作用，不執行外來表達式或指令。

## IWT

依原始 `editor/core.js`、`timeline-core.js`、`story-core.js`、`workspace-core.js`（已核對現行 schema 1）：

- 直接支援劇本草稿 `{schema:1,title,entry,scenes}`：場次、頁、角色鍵、選項和自動接續。旁白對應 null；原格式只有角色鍵，若未傳入 `castNames` 則以來源鍵作顯示名稱並提醒作者。
- `kind: iwt-story-logic, schema:1`：當未移植功能為空且演出符合下列嚴格子集時，可移植旗標布林/有界整數、錨點符合的頁面 set/add 效果、選項旗標比較與 set/add 效果。先比對原文、說話者、去向與既有頁 ID，不猜測錯位錨點。
- `kind: iwt-direction` 接受下列 0 ms 持續狀態的狹義子集；`kind: iwt-workspace` 若有角色設定、構圖草稿或翻譯則阻擋，請從原工作台另存演出／劇本或條件 JSON。
- 留痕、語氣版本、其餘演出、特定互動、固定終點條件、敘事檢核、本地化目前不會自動移植。錯誤和缺件不會被靜默吞掉。
- 原有穩定 `sceneKey` 與 `pageId` 保留；未啟用穩定頁面模式的舊稿，從來源場次鍵＋位置穩定產生 ID。IWT schema 1 選項無獨立 ID，現以場次鍵＋選項位置生成；台詞或選項重排可能影響位置型 ID。平行輸入多次結果一致，偵測 ID 衝突即阻擋。

### 演出與引用素材（0 ms 持續目標狀態子集）

進一步核對來源 `editor/timeline-core.js`、`editor/asset-core.js`、`editor/timeline-app.js`、`tools/directed_runtime.rpy` 的實際 schema 與執行差異。不下載來源美術或音樂，僅提供已證實的作者 cue 資料轉換。需原匯出檔與使用者另行選取的原 IWT `docs/assets.csv`；演出檔本身沒有媒體路徑及核准記錄。

`iwtAssetCatalog` 支援 BOM／引號／逗號／多行欄位的八欄 CSV 原文字串，或等價解析列
`{id,category,review,use,path,spec,context,note}` 陣列（來源標頭為 id、類別、審核、使用、路徑、規格、場景或事件、備註）。只把 cue 引用且來源 `review=已完成`、`use=引擎`、路徑及媒體種類符合的素材建立成 UGE 核准清冊引用；不複製檔案、不推定其他狀態核准、不讀取原素材。來源規格、用途與備註保留在 notes，報告列出已轉換的引用。獨立素材表其餘列仍在原 CSV，不視為已遷移。

| 可轉換來源 cue／構圖 | UGE 表達與限制 |
|---|---|
| 鏡頭 camera | x/1280、y/720 正規化，倍率保持，僅 duration=0 即時；不接受原本 smoothstep 運鏡 |
| composition | 背景限定無立繪 slots、清冊宣告 1280x720 JPEG、背景類別符合、opacity=1、0 ms；轉成同一背景 slot 的完整舞台圖層替換。其構圖名和 dialogueGuide 是作者元資料，保留在對照報告；未使用的構圖定義拒絕遺失 |
| audio | music→bgm、ambience→ambience、瞬時循環播放／停止／音量，fadeIn/fadeOut/ramp 均為 0，停止／音量不帶素材與循環值。同來源片段在同聲道重複播放或播放場次位於結構循環，一律拒絕，避免原引擎「同循環不重啟」與 UGE「重設時間」差異 |
| cue 錨點 | ID、原場次/頁索引、原文、說話者及有提供的穩定頁 ID 核對；沿用 cue ID，同頁順序保留，報告列明映射 |

所有 cue 必須是 0 ms。立繪透明腳底／裁切、頭像、差分、眨眼、背景半透明、動畫漸變與 IWT smoothstep、遮罩／轉場、震動、玻璃、光影、角色主場、非循環音效、細節聲道、條件 cue、延遲／快轉抑制等不同語義均阻擋整個轉換（不產生半套工程）。清冊的影像尺寸為作者標記、本模組不驗證 JPEG 實檔；請另用 UGE 本機素材驗證，並人工核對視覺與媒體。這是**瞬時持續目標狀態**的資料移植，不是引擎像素、播放相位或完整原生影音一致性驗收。Venus 動態規則與媒體尚未擴充。

## Venus-Dream

核對 `Source/portable360.js`、`Ports/README.md`、`Source/README.md`、`Content/story/scenes.json`、`Content/rules/systems.json`、`Project/project.json` 的格式及欄位型別。原編輯器「匯出移植資料」下載 `venus.json`，根契約是 `format:"venus-dream", schemaVersion:1, version, content, project, presentation`。原 `Project/project.json` 是 `venus-studio-2` 的作者覆寫，單獨使用沒有原作場景，必須阻擋。

目前實作**靜態最小子集**：`content.systems.entry`、普通 `kind:"main"` 的靜態場次、無效果的 `choiceId/text/to` 靜態選項、原專案 ID/標題，並使用來源命令鍵生成確定性選項 ID。若有 `editor` 目錄則只提示，不拿預覽代替原作。原版完整的 v3.7.5 快照有動態行為、地方事件、各類狀態和演出，會返回可定位的未支援清單而非假裝可玩；最小子集測試用合成資料，不包含任何遊戲內容。

仍須後續實現：白名單表達式（`$get/$if/$op/$context` 等）、狀態前置與結算次序、角色／旅伴／命令／物件／RPG／日程／事件、作者補丁、後三部動態路線、素材演出、存檔與回溯等才可完整移植。任何現階段不可表達的欄位均保留於原來源檔案，使用者不得以本次轉換取代來源檔。

## 測試

`node --test tests/legacy-import.test.cjs` 測試確定性、穩定 ID、錨點拒絕、布林及整數的真實核心狀態/分支、非破壞性、格式判斷、未知欄位/動態邏輯阻擋、Venus 最小靜態子集。另外以合成 cue／素材清冊測試來源核准與安全路徑、CSV 多行與引用、鏡頭座標、淡出與一次音效／未知類型拒絕、重複循環播放及 stale 頁錨點阻擋，並用 UGE 演出核心實際取樣背景、鏡頭與音軌持續狀態。沒有採用原作資料或素材作為測試內容。完整遊戲遷移尚未驗收。
