# IWT：隔離式條件、留痕最近使用順序與語氣元件轉換

本工具補足 [嚴格舊專案匯入](legacy-import.md) 中無法直接轉換的 IWT 留痕及選項語氣；只接受本機作者選擇的 `iwt-story-logic` schema 1 JSON，或 schema 1 `iwt-workspace.logic`。原始 IWT 倉庫保持唯讀。實作及測試沒有嵌入原作場景、正文、角色名稱或素材；僅使用核對過的 schema 技術鍵。

## 為什麼不直接使用 UGEInteraction.trace_add？

已唯讀核對 IWT 現行 GitHub `editor/story-core.js` 的 `ACTORS`、`initial/apply/permitted/tone/available`、`matchCommand`，以及原腳本錨點合約和原生編譯前置效果。IWT 每次 trace 效果都**先移除已有角色再附到尾端**，由舊至新排列；語氣版本取最新且有對應文字的角色。UGEInteraction 的 trace_add 則刻意只首次取得、重複不會重排，因此直接映射會改變選項語氣。

本工具用通用有界布林旗標等價編碼 IWT 的最近取得順序：

- 5 個已取得（presence）旗標，初始皆 false。
- 10 個無序角色對的方向旗標，記錄該對中哪一角色更新。當角色 X 取得／再次取得時，設 presence[X] 並寫所有涉及 X 的方向為「X 更新」；其他對不變。
- 由已取得角色與方向旗標可唯一重建原本舊→新的序列；未取得的角色自然比已取得者舊。這是精確的靜態 set 規則，不需要執行來源 JS 或假定 UGE 原有 trace 的語義；`decodeTraceOrder(encoding,state)` 可在作者工具核對順序一致性。這些是保留的編碼旗標，不能讓其他人工規則任意寫成不可能狀態。
- 同一效果列表中若多次取得留痕，最後每一對及存在旗標的值即原本逐次 remove/append 結果；因旗標與留痕效果分離，合法純 set 可合併到列表尾端，不改普通旗標順序及 clamp。
- 原 `when:{kind:'trace',actor,has}` 轉成 presence eq；原有布林／有界整數旗標比較及 set/add 仍按源型別和範圍。來源上限與轉換後 UGE 上限均檢查，任何一項錯誤會拒絕整條規則。

### 選項語氣：顯示等價但不聲稱保存來源選項身份

若來源 choiceRule 有語氣角色 A、B 等，選項拆成同目標、同效果、原條件加互斥條件的 sibling choices。A 的條件是已取得 A 且 A 比每個**其他候選語氣角色**更新；若其他候選角色尚未取得，此條件自然成立。沒有任何候選角色已取得才呈現預設版本。對所有可達順序恰一個分支符合，等價來源 newest-matching 邏輯。

預覽只列角色技術鍵、文字 SHA-256 指紋和新增條件，不複製原作正文。若作者另行 `approveToneLabels:true`，在本機 user-supplied JSON 中選取的語氣／預設選項文字才會進入分離候選；不含此批准則拒絕把作者文本帶入。來源選項本無獨立 ID；預設 sibling 保留目標選項 ID，其他以來源規則與語氣角色穩定生成。原作選項的存檔、回溯命令鍵及其他引擎引用不視為等價；目標已有 choice event、互動條件、效果或額外欄位不得拆分或覆寫。

## 粒度與未移植部分

- 頁規則依來源場次、索引及原文/發言者/原頁穩定 ID 錨點核對。若是穩定頁 ID，規則鍵可跨重新排列保持；無獨立選項 ID 的 choiceRule 用來源場次鍵加索引並明示局部身份，不能宣稱跨選項重排相容。來源索引／文本／頁 ID 或去向不符即阻擋，不猜測錨點。
- 此工具是**局部規則元件**，由作者自己建構的目標 UGE 頁及選項手動綁定；選取的來源普通變數、留痕編碼與規則才移植。如果未選的原作規則也會取得留痕或改旗標，不能宣稱原作整條路線已移植。通用互動的 trace UI 不自動套用該 recency 編碼。
- 原 IWT `interactions` 終端 alias 是以 ASCII 指令正規化去挑當下已可用選項，不是 UGE 搜尋後讀紀錄；檢索的雙證物展示不等於 UGE reveal/collect、schedule 介面也不同。原檔沒有等價「閱讀紀錄→解鎖手記」的通用效果契約；不從顯示或 alias 猜出這些規則。因此只列為 unmapped，沒有自動生成假終端、假收藏或假筆記。
- `cueRules`、`continuityRules`、`fixedEnding`、本地化、角色／構圖與其他演出需另行對照或使用狹義 AV 匯入，不能以這套規則片段取代。來源其他內容原封保留。

## API

瀏覽器依序載入 `core.js`（含依賴）、`review.js`、`iwt-migration.js`；Node `require('./src/iwt-migration.js')`。

```js
const report = UGEIWTMigration.preview(sourceJson);
// 明確選取 ready 元件，再指定作者建立的目標頁／選項。
const keys = [report.rules.find(row => row.status === 'ready').key];
const selected = UGEIWTMigration.preview(sourceJson, {ruleKeys: keys});
const candidate = UGEIWTMigration.materialize(sourceJson, targetProject, {
  approved: true,
  approveToneLabels: false, // 只有選語氣版本且作者另行批准才可 true
  ruleKeys: keys,
  sourceFingerprint: selected.source.fingerprint,
  targetFingerprint: UGEReview.fingerprint(targetProject),
  bindings: [{sourceRuleKey: keys[0], targetPageId: '<作者指定的既有頁 ID>'}]
});
// 選項綁定使用 targetChoiceId 而非 targetPageId。
console.log(candidate.diff, candidate.addedVariables);
// 僅回傳獨立候選 project；沒有任何原檔或倉庫的寫回。
```

預覽回傳 `materializable`、`rules`（身份、狀態、原欄位定位、阻礙、候選 when/effects/toneVariants）、`variables`、`traceEncoding`、`unmapped`、來源指紋。若任何選定規則不合格，該選擇不可部分採用；不含可採用非空規則也會阻擋。`adoptable:false`、`wholeGameEquivalent:false` 始終保留。

實際產生候選須有來源與目標指紋、明確批准、非空規則鍵、每項唯一且手動指定的目標頁/選項；從來源重新計算，拒絕過期、覆寫、局部採用、身份碰撞、目標已有同觸發事件或超限。回傳 before/after 規則差異（語氣文字只列指紋）、新增變數、候選指紋和隔離的 project，不自動發布／保存。來源 20 MiB、最多 2,000 規則及 8 MiB 報告；每條 UGE 規則最多 64、全工程變數最多 64。

## 驗收

`node --test tests/iwt-migration.test.cjs`：合成角色技術鍵的全部 326 種留痕序列與每次 5 種重複取得（1,630 個後續轉移）逐項比對 recency 重建、恰一個語氣標籤、原旗標 clamp/set；語氣部分角色不匹配最新時正確回落；實際 UGE Core 分支與路線檢查；穩定頁重新排序、來源錨點、未知值、指紋、拒絕部分套用及明確文本批准。沒有驗收 IWT 原生全遊戲移植。
