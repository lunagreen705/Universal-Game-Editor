# P2a｜中立 RPG／世界規則

`src/rpg.js` 是無依賴、可離線使用的資料驅動純函式模組。支援 Node CommonJS `require('./src/rpg.js')` 與瀏覽器全域 `UGERPG`。不依賴遊戲引擎、不使用任意程式或網路。

## 資料合約（schema 1 擴充）

在原來的 neutral project 協定中加入可選 `rpg` 欄位。沒有該欄位、或為 null 的舊專案仍有效，未啟用 RPG。啟用可用 `UGERPG.empty()` 得到完整的空結構。該模組只處理下列欄位，不認識的欄位拒絕而不是忽略。所有 ID 採原核心相同的小寫 ASCII ID，不能使用 prototype 保留詞。數值全部為有界整數。

| 欄位 | 各元素格式 |
|---|---|
| stats | `{id,name,min,max,initial}`，上下界 ±1,000,000 |
| slots | 裝備部位 ID 字串陣列（至多 32） |
| items | `{id,name,kind:'material'}`；裝備 `{id,name,kind:'equipment',slot,bonuses:{statId:delta}}`；消耗品 `{id,name,kind:'consumable',effects:{statId:delta}}`。HP 不得作為裝備加成 |
| actors | `{id,character,stats:{statId:value},items:{itemId:quantity},coins,location,equipment:{slot:itemId},schedule:[],skills:[]}`。角色必須引用 project.characters 的唯一 ID；stats 未列者取預設 |
| shops | `{id,actor,offers:[{item,buy,sell}]}`；價格以「玩家視角」買入或賣出，null 代表不交易，sell ≤ buy；庫存及現金皆由店主實際持有 |
| locations | `{id,name}` |
| routes | `{id,from,to,minutes}`，單向路線、耗時 1–1440 分鐘；反向須另外明定 |
| skills | `{id,name,attackStat,defenseStat,damageCount,damageSides,damageBonus}`，由角色技能 ID 清單宣告可用 |
| hpStat | 指向最小值 0、最大值 >0 的 stats ID；null 代表不啟用戰鬥 |

`schedule` 是單日循環區間陣列，每項 `{start,end,location}`，以午夜至 1440 分鐘為基準、左閉右開、時間順序不重疊。未落於區間則使用 actor 的基礎所在地。帶有時段表的 NPC 不接受手動 travel；時間推進自行依表呈現位置。此規則不等於實體移動動畫；也不會自動觸發劇情。

## API

- `validate(project)`：`{errors,warnings}`，可由核心 validator 合併，無 RPG 時返回空。
- `initial(project,seed=1)`：建立獨立 JSON 狀態。seed 為非零 32-bit unsigned 整數。
- `validateState(project,state)`：檢查狀態格式、專案 ID、型別、完整 actor 集合、有效數值／關聯、戰鬥狀態等。
- `effectiveStat(project,state,actorId,statId)`：基礎值 + 裝備加成 (依定義上下界截斷)。
- `location(project,state,actorId)`：現在的時段表或基礎所在位置。
- `apply(project,state,action)`：純交易，回傳 `{state,result}`（新的獨立 JSON 物件）。任何錯誤拋 exception，原始專案、狀態、RNG 不會變；不支援的 action/欄位拒絕。存檔後原樣載回可重現骰子，建議引擎轉接器以 JSON roundtrip + project 指紋（目前本模組只檢查 project.id 及資料結構）管理真實版本相容。

動作：

```js
{type:'equip',actor:'hero',item:'sword'}
{type:'unequip',actor:'hero',slot:'hand'}
{type:'consume',actor:'hero',item:'potion'}
{type:'trade',actor:'hero',shop:'shop_id',item:'potion',direction:'buy',quantity:2}
{type:'check',actor:'hero',stat:'attack',sides:20,difficulty:18}
{type:'wait',minutes:30}
{type:'travel',actor:'hero',to:'forest'}
{type:'combat_start',teams:[['hero'],['enemy']]}
{type:'attack',actor:'hero',target:'enemy',skill:'slash'}
{type:'pass',actor:'hero'}
```

裝備占用庫存一個，不能出售已裝備的那一份；同部位新裝備自動取代前一份。交易需買賣雙方同地、庫存足夠、現金足夠，任一條件失敗即完整回滾。金額、庫存或數值不得溢位。消耗品效果修改基礎 stat 並依界限截斷。旅行消耗路線耗時、時鐘不超過 5,256,000 分鐘。檢定以 xorshift32 非加密用途 PRNG 與 rejection sampling 擲骰，擲骰 + effectiveStat ≥ difficulty 為成功；不是賭博用途。

戰鬥至多兩個隊伍、各最多八名，開始時全部要同地且 HP >0。順序為隊伍陣列的順序，回合只能由當前存活角色攻擊敵方活著的角色或 pass。命中為 d20 + attackStat ≥ 目標 defenseStat；命中傷害為 damageCount × 各 d(damageSides) + damageBonus，HP 下限 0。跳過倒地角色、一隊全倒時寫入 winner (0 或 1)；保留完成戰鬥結果直到下一次成功交易。戰鬥進行中不允許其他類型動作，時間不自動前進。不包括 AI、自動戰鬥策略、技能冷卻或進階敵人行為，這些應另行擴充安全資料合約與測試。

## 目前驗收與整合邊界

`node --test tests/rpg.test.cjs`：驗證 stat／裝備／道具／交易、時間行程、RNG 可重播、戰鬥、JSON 重新載入、資料與行動拒絕，以及原始輸入不變。此模組不自動接入對話事件、視覺作者介面或各引擎輸出；根編輯器整合時須保留狀態欄位、提供明確 UI 及執行規則。尚未支援本模組的輸出器應拒絕包含非空 RPG 設定的專案，而非遺失 RPG 語義。
