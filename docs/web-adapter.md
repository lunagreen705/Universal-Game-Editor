# Web 文字敘事輸出（P3a 初版）

`UGEWeb.compile(project)` 產生**單一 HTML 檔案**。不是工作台的連結，也不需要網路、Node、Playwright、外掛或伺服器；存到本機後直接用現代瀏覽器開啟即可試玩。角色名稱、場次、正文、台詞頁效果、條件選項、接場、結局、布林／範圍整數／列舉狀態以及 P1b 事件均由資料驅動。

## 操作與語義

- 開場與頁面進入、選項選擇時，依序執行 core 的狀態效果與 P1b 事件。一次觸發事件依 ID 記錄，回到舊場次不重複觸發；每次觸發事件可依條件重複。整數加值採上下限箝制。
- 依目前狀態顯示可用選項，最後一頁後才進入分支或接場。先執行 `UGEWeb.preflight(project)` 以取得驗證結果；有非法引用、無可用分支的死路或路線掃描超限時拒絕輸出。未抵達場次及循環無結局會提出警告。
- 回退恢復讀者那一步的完整狀態，包括已觸發的一次事件。重新開始會重置路線。
- 匯出/匯入存檔（`.uge-save.json`）可跨瀏覽器傳遞。儲存格式記錄專案 ID、依中立資料計算的版本指紋、及穩定選項 ID／一般前進的操作紀錄；載入重新執行全部操作而不是相信外部寫入的變數。無效操作、格式、專案／版本不符或超限時保持現況不變。上限為 10,000 步、2 MiB。版本指紋是內容相容性保護，不是密碼學簽章；新版改稿的存檔遷移未實作。
- 瀏覽器快存是可選的本機單槽（可能受 file://／隱私模式限制）。遇儲存空間受限時仍可使用可攜 JSON。

## 保護與限制

- 角色、台詞、選項等是惰性 JSON 內容，以 textContent 顯示；嵌入 JSON 會跳脫 HTML 敏感字元、U+2028/2029，不執行劇本字串。固定腳本無 eval，輸出頁面 CSP 封阻外部載入、網路與外部表單。
- 素材清冊與實檔、資料表、圖層／聲音／鏡頭等演出 cue、RPG、任何未契約化的額外資料欄位全部明確拒絕，不假裝已支援。另存已開發的工作台功能不代表這個轉接器已支援。
- 目前輸出為基礎文字型瀏覽器遊戲，非完整 Web 產品、非正式發行，無自訂 UI、美術或原生引擎對照。

## API

- `UGEWeb.preflight(project) -> {errors,warnings}`
- `UGEWeb.compile(project) -> string`；遇 errors 時拋錯。整合工作台時建議先顯示 warnings，確保作者能看到未抵達場次等問題。
- `UGEWeb.createRuntime(project)`：供 Node/回歸使用，提供 `snapshot()`、`advance(choiceId|null)`、`options()`、`view()`、`rollback()`、`restart()`、`serialize()`、`load(jsonString)`。它與輸出 HTML 共用同一個固定 runtime 函式，而中立 core 是預檢及語義對照來源。

瀏覽器工作台應在 core 後載入 `src/web-adapter.js`。輸出按鈕下載 compile 回傳的文字並使用 `.html` 副檔名，不需額外外部使用者程式。

## 驗收

```sh
node --test tests/web-adapter.test.cjs
CHROMIUM_PATH=/path/to/chromium python tests/web_adapter_browser.py
```

Node 測試包括逐步比對 core 的 scene/index/state/firedEvents/ended，分支門檻與整數限制，事件一次／每次、回退與改稿拒絕、存檔失敗的原子性及不支援能力拒絕。實際離線 Chromium 以 file:// 入口操作匯出網頁，驗證惡意文字保持字面顯示、沒有外部請求及 JS 注入、分支、雙端存讀／回退與不合法存檔。其他實體瀏覽器／行動裝置及正式引擎輸出仍待各別驗收。
