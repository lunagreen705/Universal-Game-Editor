# Web 敘事、音畫與 RPG 事件輸出（P3a）

`UGEWeb.compile(project, options)` 產生**單一 HTML 檔案**。不是工作台的連結，不需要網路、Node、Playwright、外掛或伺服器；存到本機後直接用現代瀏覽器開啟即可試玩。角色名稱、場次、正文、台詞頁效果、條件選項、接場、結局、布林／範圍整數／列舉狀態以及 P1b 事件、RPG 動作由資料驅動。

## 操作與語義

- 開場與頁面進入、選項選擇時，依序執行 core 的狀態效果與 P1b 事件。一次觸發事件依 ID 記錄，回到舊場次不重複觸發；每次觸發事件可依條件重複。整數加值採上下限箝制。
- 依目前狀態顯示可用選項，最後一頁後才進入分支或接場。先執行 `UGEWeb.preflight(project, options)` 取得驗證結果；有非法引用、無可用分支的死路、RPG 路線事件動作失敗或路線掃描超限時拒絕輸出。未抵達場次及循環無結局會提出警告。
- 回退恢復讀者那一步的完整邏輯狀態，包括已觸發的一次事件、RPG 狀態（含 RNG、人物數值、庫存、裝備、時鐘、戰鬥資訊）及頁演出起始狀態。重新開始會重置路線。
- 匯出/匯入存檔（`.uge-save.json`）可跨瀏覽器傳遞。存檔記錄專案 ID、依中立資料（含 RPG 定義與種子）及所嵌入素材位元組計算的版本指紋、穩定選項 ID／一般前進的操作紀錄；載入重新執行全部操作而不是相信外部寫入的變數或舞台狀態。無效操作、格式、專案／版本／素材內容不符或超限時保持現況不變。上限 10,000 步、2 MiB。版本指紋是內容相容性保護，不是密碼學簽章；新版改稿的存檔遷移未實作。
- 瀏覽器快存是可選的本機單槽（可能受 file://／隱私模式限制）。遇儲存空間受限時仍可使用可攜 JSON。

## 音畫演出與選擇的素材實檔

`UGEWeb.requiredMedia(project)` 回傳使用 sprite.set 或 audio.play cue 的素材 ID 清單。作者透過介面自行選取本機對應素材檔，明確供應位元組，不由清冊的路徑發出 HTTP/file 讀取：

```js
// file 為作者明確選擇的 File，而 id 是清冊上的已核准素材 ID。
const options = {
  media: [{id: 'approved_sprite', mime: file.type, bytes: new Uint8Array(await file.arrayBuffer())}]
};
const {errors, warnings} = UGEWeb.preflight(project, options);
if (!errors.length) {
  // 顯示 warnings 供作者審視，將 HTML 另存於本機。
  const html = UGEWeb.compile(project, options);
}
```

- 僅接受已核准且具安全相對路徑的素材；對每個使用的 ID 檢查對應 MIME、路徑副檔名、檔頭簽章、實際位元組大小。位元組可為 Uint8Array 或 ArrayBuffer；圖片單檔 8 MiB、音訊 16 MiB、總計 32 MiB。缺件、重複、未核准、超限、未知或未被引用的額外**實檔**均拒絕。未被演出引用的作者清冊項目不要求供應檔案，預檢明確警告不會嵌入它們。
- 圖片格式允許 PNG、JPEG、WebP、GIF、AVIF；音訊允許 WAV、OGG、MP3、M4A、FLAC，按副檔名核對固定 MIME 白名單。SVG、HTML、未知 MIME、URL 字串皆拒絕。檔頭核對不是完整解碼；瀏覽器實際不支援該檔案／編碼時，播放介面顯示解碼錯誤而不假報成功。
- 使用與編輯器同源的固定 `UGEDirection.portableRuntime`，逐時抽樣每頁圖層、立繪件、座標、比例、透明度、鏡頭、轉場及四條音軌的播放／停止／循環／音量漸變。頁演出結束舞台會延續到下頁、選項及結局；回退或讀檔由邏輯路線重建同一頁起始狀態，重新演出該頁。動畫進行中點下一頁會快轉至邏輯終值，再進下一步；存檔不保存畫格的毫秒位置。
- 音訊預設不發聲，讀者點擊「啟用聲音」後才嘗試播放。受瀏覽器自動播放政策、解碼器與畫面刷新率影響；在頁尾等待時聲音可自然延續，到下頁依邏輯時間重新定位。實時音訊與畫格採近似同步，不是製作軟體等級的採樣精準同步，也未承諾 GIF 內部動畫逐格回退。
- 所有嵌入資產均為白名單 data URI（作者明確提供的二進位資料）；不需要將任何原始素材公開上傳，不連外。

## 作者事件 RPG 與讀者狀態

- 使用與編輯器核心相同的固定 `UGERPG.portableRuntime`。啟用 `p.rpg` 後，依 `p.rpgSeed`（未指定預設 1）初始化純資料狀態。在已支援的事件位置 `scene_enter`／`page_enter`／`choice`，按清單順序、觸發條件和一次／每次策略執行 `rpgActions`。目前動作：裝備／卸下、消耗品、交易、能力檢定、等待、旅行、開始戰鬥、攻擊、略過回合。
- 與 core 相同：普通旗標效果及全部 RPG 動作在整段觸發成功前皆為獨立候選狀態；失敗不改動讀者現有 RPG 狀態、已觸發事件集合、劇情位置與路線歷史。預檢包含所有可掃描路線的事件執行錯誤，拒絕已知不合法交易、回合／時段／地點錯誤等。
- 讀者 RPG 狀態面板顯示時鐘、戰鬥回合／勝負、角色所在位置、金幣、道具、裝備、基礎與實際能力值，亦以分頁顯示本步實際 RPG 動作結果（例如檢定骰值、難度、成功失敗與戰鬥傷害）。這些結果是讀者可查閱的作者事件結果，存讀及回退由路線重播得出相同狀態與本步結果。
- 面板是唯讀的遊戲狀態檢視：讀者必須透過作者安排的劇情與選項觸發行動，不提供額外任意交易、移動、戰鬥操作、AI 或未定義的檢定結果轉換／分支語法；使用共同核心的現有條件。RPG 全角色、數值與本步動作結果目前均可被讀者看見，預檢會警告作者，不提供角色或數值的隱藏策略。

## 唯讀型別資料圖鑑

- 合法 `p.tables` 定義可隨 HTML 一同保存，讀者能展開「資料圖鑑」，選擇資料表並每頁閱讀 25 列。字串、整數、布林為文字，空值顯示「—」；角色引用、素材引用與跨列引用顯示名稱／穩定 ID（素材同時標示核准狀態）。所有名稱與字串皆用 textContent 呈現，不會執行其中 HTML。素材的資料表引用只顯示名稱與 ID，不下載或播放該實檔；只有實際音畫 cue 使用的檔案才需供應。
- 圖鑑不是動態資料庫，不提供寫入資料表、計算式、調查任務狀態或依劇情隱藏列。全部表與列可展開閱讀，請作者不要把不宜向讀者公開的資料放入匯出專案；預檢明確提示。

## 保護、限制與 API

- 角色、台詞、選項等是惰性 JSON 內容，以 textContent 顯示；嵌入 JSON 跳脫 HTML 敏感字元、U+2028/2029，不執行劇本字串。固定腳本無 eval，CSP 僅以生成時的安全隨機 nonce 允許該固定腳本；外部載入、網路、表單與事件屬性腳本均封阻，只允許白名單的資料 URI 圖片及音訊。若瀏覽器無安全隨機 API 則拒絕生成。
- 未契約化的額外資料欄位及非法型別／引用明確拒絕，不假裝已支援。另存已開發的工作台功能不代表這個轉接器已支援；只輸出共同核心與已契約化的功能。
- 目前是 Web 敘事、演出與作者 RPG 事件玩家，不是完整 Web 產品、非正式發行，無自訂 UI、任意資料邏輯或全部原生引擎對照。

- `UGEWeb.requiredMedia(project) -> string[]`：使用中的圖片／聲音素材 ID。
- `UGEWeb.preflight(project, options?) -> {errors,warnings}`
- `UGEWeb.compile(project, options?) -> string`；遇 errors 時拋錯。整合工作台時建議先顯示 warnings，確保作者能看到未抵達場次及不嵌入的清冊項目。
- `UGEWeb.createRuntime(project, options?)`：供 Node/回歸使用，提供 `snapshot()`、`advance(choiceId|null)`、`options()`、`view()`、`rollback()`、`restart()`、`serialize()`、`load(jsonString)`、`direction()`、`directionAt(ms)`、`rpgState()` 與 `rpgLog()`。後兩者回傳獨立資料快照，不能改變玩家狀態。它與輸出 HTML 共用同一個固定 runtime 函式，中立 core 是預檢及語義對照來源，演出使用同一份 `UGEDirection.portableRuntime`，RPG 使用同一份 `UGERPG.portableRuntime`。

瀏覽器工作台應在 core、direction 和 RPG 後載入 `src/web-adapter.js`。輸出按鈕下載 compile 回傳的文字並使用 `.html` 副檔名，不需額外外部使用者程式。

## 驗收

```sh
node --test tests/web-adapter.test.cjs
CHROMIUM_PATH=/path/to/chromium python tests/web_adapter_browser.py
```

Node 測試逐步對照 core 的 scene/index/state/firedEvents/ended、分支與整數限制、事件一次／每次、回退與改稿拒絕、存檔失敗原子性及未支援能力拒絕；另逐樣比對 UGEDirection 的頁演出與延續狀態，測試核准素材、MIME、檔頭、位元組大小、素材變更拒絕、缺件與重複檢查；另逐步比對核心 RPG 完整狀態、種子、交易、檢定、地點、戰鬥與回退，驗證路線動作失敗預檢拒絕、唯讀資料型別與引用。實際離線 Chromium 以 file:// 開啟匯出之 HTML：惡意文字保持字面顯示，無外部請求或 JS 注入；分支、存讀與回退；實際解碼內嵌 PNG 與無聲 PCM WAV，測試鏡頭、立繪位置／透明度、音訊 opt-in、音量、循環、停止、舞台延續、回退及讀檔；實際 RPG 狀態面板、檢定與戰鬥結果、交易後庫存、時間推進、存讀重播及型別圖鑑分頁，惡意內容不執行。其他實體瀏覽器、行動裝置、全部影音格式和正式引擎輸出仍待各別驗收。
