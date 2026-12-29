# 作者差異審閱與本地化

## 審閱

審閱工具不會寫回原稿、Git 或磁碟。先匯入同一專案 ID 的基準和候選版本，兩者均須通過核心結構／引用檢查。格式與 ID 保留，不靠頁面標題或陣列位置辨認角色、場次、台詞頁和選項。

瀏覽器先載入 `core.js`，再載入 `review.js`，或在 Node 使用 `require('./src/review.js')`：

```js
const patch = UGEReview.prepare(currentProject, candidateProject);
console.log(patch.summary, patch.changes, patch.reportFingerprint);
// UI 必須先完整顯示差異及指紋，作者明確核准此報告時才呼叫：
const approval = UGEReview.approve(patch, authorConfirmedFingerprint);
const newProject = UGEReview.apply(currentProject, patch, approval);
// 回傳獨立候選複本；作者介面可再另存，原本的 currentProject 未變。
```

- 以穩定 ID 呈現增、刪、欄位更新與父場次／順序移動。不將刪除加新增自動猜成 ID 改名。欄位差異用 `{present,value}` 區分不存在、null、false、空字串。
- 報告含完整候選快照，不是可任意執行的 JSON Patch 指令；所有欄位（包括非圖形的資料表、規則及未知擴充）全數保留，並以專案層級差異呈現。
- `baseFingerprint`、`candidateFingerprint`、`reportFingerprint` 以 sorted-key canonical JSON 的 UTF‑8 SHA‑256 計算，陣列順序保留。修改基準、候選或報告任一內容，均需重新審閱。套用前重新計算完整差異，驗證核准與基準精確匹配。
- `approve` 需要明確提供完整報告指紋，不接受省略或候選指紋，且無差異時拒絕核准。此為作者介面確認工具，不是帳號認證、數位簽章或惡意第三方身份證明。
- 不執行或安裝任意程式。無效來源、失效引用、超過 20 MiB 報告與非 JSON 資料安全拒絕。

## 本地化

瀏覽器依序載入 `review.js`、`localization.js`。翻譯清冊使用獨立 JSON，可交給翻譯者，不將原文替換到正在編輯的專案。此版範圍是專案標題、角色名稱、場次標題、頁面正文、選項文字。資料表任意字串、變數、事件程式、素材路徑、資產審核、圖層等不被猜測為翻譯文字，完全保留。

```js
const catalog = UGELocalization.exportCatalog(sourceProject, {
  sourceLocale: 'zh-TW', targetLocale: 'en-US'
});
// JSON 檔中只編輯 entries[].translation；保留 key、source、sourceFingerprint、
// projectId、語系及清冊指紋。
const report = UGELocalization.importCatalog(sourceProject, completedCatalog);
console.log(report.translated, report.untranslated);
const localizedCopy = UGELocalization.apply(sourceProject, report.catalog);
```

每個清冊項目的永久鍵例如 `page/page_id/text`；排序不依原稿頁面位置。新增、刪除、變更文字或 ID，清冊的來源指紋會失效，須重新匯出。調整場次、頁面、選項順序不影響文字清冊，因此只移動文字不必重新翻譯；但作者仍需檢查角色關係或劇情語境改變。來源範圍及每筆文字的 SHA-256 指紋獨立驗證，缺少、多出、重複、錯綁 ID 或原文被擅改均拒絕匯入。語系使用 BCP 47 正規化，來源與目標必須不同。

`translation:null` 表示尚未翻譯；不可用空白覆蓋非空原文。預設禁止套用不完整清冊；須由作者明確選擇 `{allowIncomplete:true}` 才以原文保底。不完整清冊仍必須保留所有翻譯鍵，並不可省略資料。套用建立獨立變體，不改原專案，所有 ID、原本分支、條件及擴充欄位保持一致。請另存語系變體，不覆寫原文。此模組不宣告遊戲執行階段語系切換或各引擎翻譯檔輸出已完成。

## 測試

`node --test tests/review.test.cjs`：與 Node SHA256 對照（中文、emoji、Unicode combining 字符、長文本），排序一致性、完整資料與未知欄位、場次移動和頁面新增、人工核准與報告／候選／基準竄改拒絕；語系正規化、全部翻譯鍵、原文保底、Unicode、重複缺失錯綁 ID、改動後過期拒絕、原始專案不動。
