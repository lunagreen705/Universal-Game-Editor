# RPG 可攜執行核心

`src/rpg.js` 的遊戲規則集中在單一具名、純函式工廠 `portableRuntime()`。Node CommonJS 與瀏覽器全域 `UGERPG` 都從同一工廠取得原有 API，沒有另維護第二套 Web 版公式。

```js
const R = require('./src/rpg.js');
const freshRuntime = R.portableRuntime();
// 與 R.initial / R.apply 等相同：
const state = freshRuntime.initial(project, 42);
const next = freshRuntime.apply(project, state, {type:'wait',minutes:20});
```

Web adapter 可從建置時可信的函式來源取得獨立工廠本文，而不讀取或執行作者資料中的任意程式碼：

```js
const runtimeFactorySource = R.portableRuntime.toString();
// 由匯出器將其當作固定程式碼嵌入 JS；不是專案輸入或規則文字。
```

該本文是獨立的 JavaScript 函式運算式（將其括號包住後呼叫即可建立 runtime），不依賴外部 module、require、DOM、網路、系統時鐘或 Math.random。回傳完整原 API：`empty`、`validate`、`initial`、`validateState`、`apply`、`effectiveStat`、`location`、`MAX_CLOCK`；另提供 `describeActor(project,state,actorId)`，一次驗證即傳回該角色獨立的狀態摘要（actor、character、location、stats 為有效值、baseStats、items、equipment、coins），適用於玩家狀態面板。最外層 Node／瀏覽器公開實例另有 `portableRuntime` 本身。

不改事件、進度、狀態資料結構及 RNG；專案及試玩存檔仍是 JSON。輸出器仍須對資料有效性、未支援能力及匯出目標進行獨立驗證。整合語義以 [rpg.md](rpg.md) 為準。

## 驗收

`node --test tests/rpg.test.cjs tests/rpg-portable.test.cjs`

額外的可攜測試於無 require／DOM／fetch／module 且禁止動態程式碼產生的獨立 Node VM 執行相同函式本文。比較原生及隔離執行實例的資料驗證、種子、交易、裝備、消耗、地區、行動順序、擲骰、戰鬥、存檔重載及錯誤拒絕（包括操作前輸入內容不變）。實際瀏覽器或各遊戲引擎整合由其 adapter 端另行驗收。

## 0.10 可選職業／獎勵／技能成長

相同可信工廠同時包含可選 `rpg.progression` 的規則與靜態檢查；新增 `progressionEmpty`、`progressionActionValid`、`knownSkills`、`describeProgression`。可選設定 absent/null 不改變原 JSON 形狀；啟用時 progression 狀態隨原 RPG 進度一起保存。隔離 VM 回歸另外測試了里程碑 XP 成長、固定授權獎勵、技能學習支付、戰鬥冷卻、無效交易拒絕及 JSON 重播一致性。詳細 schema 與動作語義見 [rpg.md](rpg.md)。
