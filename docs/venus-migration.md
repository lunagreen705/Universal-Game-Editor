# Venus-Dream：隔離式規則元件轉換（非完整遊戲移植）

這個工具在 [完整快照唯讀盤點](venus-audit.md) 與 [嚴格靜態匯入](legacy-import.md) 之後，提供更進一步的**明確選取、可核對、可回到原稿的局部規則對照**。來源使用原編輯器合法匯出的 `venus.json`（`venus-dream` schemaVersion 1）。不執行原遊戲、不可將快照解讀成任意 JavaScript，也不讀媒體。程式及測試不含原作場景、文字或數值。

## 為什麼只有規則元件？

唯讀核對了 Venus-Dream `Source/runtime360.js` 的 `read360`、`choices360`、`operate360`，`Source/core.js` 的 `base`、`increment`、`chooseCore337`、`getScene` 和 `Source/ledger337.js` 的規則來源選擇，再檢查 `Content/rules/systems.json`、`Ports/README.md` 所載的初值及上下限結構。

原遊戲對場景、旅伴、物品、世界時段、關係、角色、回憶、規則覆寫、結算、敘事補丁、歷史與跨章節資料均另有引擎層。因此即使一個選項的旗標／整數部分可等價，也**不**代表該選項或整部遊戲的完整執行結果等價。此模組不輸出原作可玩版本，不提供原生狀態或存檔轉換，不猜測被省略的原生規則。

## 目前精確子集

- 初值只讀來源明定的布林 `content.systems.initial.flags`、有界整數 `initial.relation / initial.attr`、隱藏值來源 `project.rules337.base`（未覆寫則 `content.edition.rules337.base`）。未宣告旗標的 undefined 不當成 false，無效作者覆寫不偷換為出廠設定。這些是來源**宣告的初值**，不聲稱原引擎後續 `weave / initCompany / initPack / apprenticeship` 等初始化後仍相同。
- `content.scenes[].choices[]` 必須為普通 main 幕，且有明確、唯一的來源 `choiceId` 和固定場次去向。選項正文、角色、去向、媒體及原作品內容不轉入候選工程。
- 條件：`when:true`、`cond:true`、已定型布林 `$get`、`$op:["&&",...]`、對單一已定型葉的 `!`、`===` 或整數 `< <= > >=` 與相同型別常值（支援反向比較）。所有接受的表達式都可確定產生布林；`when` 的 truthy 及 `cond` 的「只有 false 才隱藏」因而等價。UGE AND 比較器直接對應，禁止任意運算。
- 作用：`h / rel / attr` 靜態整數增減轉成 UGE `add`，沿用來源明定且在 UGE -999..999 內的 clamp 範圍；`flags` 明定布林常值轉 `set`。增減幅度遵守 UGE 上限。
- 明確拒絕未宣告旗標、數值跨型別或越界比較、OR、`$context / $if / $index / $spread`、任意未知 expression、動態 set、動態文字／去向／provider／stage、檢定、金錢、時段、職業、角色、其他未知選項欄位。尤其 `attr.con` 的增減另會改變 HP/maxHP，不能假裝單一 attr add 等價，所以拒絕。
- 每個選項若任何部分不支援，該選項的 `when/effects` 均為 null，不輸出半套規則。原始文本不出現在報告，只有身份鍵、欄位路徑、型別規則及阻礙。

## 使用方式

瀏覽器先載入 `core.js` 與其依賴、`review.js`，再載入 `venus-migration.js`；Node 使用 `require('./src/venus-migration.js')`。

```js
const all = UGEVenusMigration.preview(sourceJson);
// 逐條列出 sourceScene / sourceChoice / pointer / status / blockers。
// 只選作者確認要核對的 ready 元件。
const keys = [all.choices.find(c => c.status === 'ready').key];
const selected = UGEVenusMigration.preview(sourceJson, {choiceKeys: keys});
console.log(selected.variables, selected.choices, selected.blockers);
// 真正採用前，再核對兩份指紋和作者選定的目標空白規則選項。
const proposal = UGEVenusMigration.materialize(sourceJson, authorTargetProject, {
  approved: true,
  choiceKeys: keys,
  sourceFingerprint: selected.source.fingerprint,
  targetFingerprint: UGEReview.fingerprint(authorTargetProject),
  bindings: [{sourceChoiceKey: keys[0], targetChoiceId: '<作者選定的既有 UGE 選項 ID>'}]
});
console.log(proposal.diff, proposal.addedVariables);
// proposal.project 是分離的新 UGE 候選；原始 source/target 未變動。
// 作者可再次核對並另存；模組不會自動寫回任何檔案或倉庫。
```

- `preview` 可選 `sceneIds` 或 `choiceKeys`（穩定來源身份 hash，不依正文／陣列序號）。`complete` 表示盤點未超限；`materializable` 只表示所選**規則元件**均合格且有非空可轉換規則，不是可移植原遊戲。即使合格，`adoptable:false` 與 `wholeGameEquivalent:false` 永遠保留。
- `materialize` 必須給明確 approval、來源／目標版本 SHA-256 指紋、非空的來源命令選取、逐條人工指定的 UGE 選項鍵。會從原始來源重新計算，拒絕任何過期版本、漏選／重複綁定、不支援元件、既有規則／互動條件／觸發事件的目標選項、變數碰撞與結果不通過 UGE 驗證。目標必須是一個作者獨立建立的 UGE 工程片段。
- 結果只新增所用變數、寫入尚空白的目標選項 when/effects，回傳 before/after 差異、來源／目標／候選指紋。無任何自動替換場次、覆蓋目標已寫規則、來源寫回或原作遊戲聲稱。
- 來源限制 20 MiB；最多盤點 2,000 選項、64 規則/選項、10,000 阻礙及 8 MiB 選項報告，任何超限都會標記 incomplete、阻擋採用。UGE 全工程變數仍限 64。

## 驗收

`node --test tests/venus-migration.test.cjs`：合成小型範圍逐值枚舉來源布林/整數狀態，比對 UGE 選項可見性及 clamp/set 結果；確認作者覆寫優先順序、缺值不猜測、來源及目標非破壞、指紋審閱、身份重排、精確阻擋未支援 expression、動態規則和整個選項、禁止部分採用。未在實際 Venus 原生播放器上移植完整遊戲或驗收。完整來源仍應使用盤點器及原引擎驗收。
