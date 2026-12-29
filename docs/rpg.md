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

## 可選職業、經驗值、等級獎勵、技能學習與冷卻（0.10）

舊專案不必修改：`rpg.progression` 未設定或為 null，原本的 `R.empty()`、JSON 存檔、戰鬥行為和角色摘要保持原樣。明確啟用時使用 `UGERPG.progressionEmpty()`，得到完整可選結構：

| 欄位 | 元素結構 |
|---|---|
| classes | `{id,name,milestones:[{xp,statGains:{statId:nonnegativeInteger},skills:[skillId]}]}`（職業／職類名稱自由定義；1～128 個等級門檻，首個 xp=0，後續嚴格遞增） |
| profiles | `{actor,class,xp}`（指定原有 RPG 角色、職業及初始 XP；同一角色只能有一個明確職業） |
| rewards | `{id,name,classes:[classId],minLevel,once:boolean,xp,coins,items:{itemId:positiveInteger}}`（作者明確宣告的獎勵） |
| learnables | `{skill,classes:[classId],minLevel,coins,items:{itemId:positiveInteger}}`（作者明確宣告的可學技能、資格及成本） |
| cooldowns | `{skill,rounds}`（戰鬥中使用該技能後，禁止接下來 1～20 個完整輪次再用同一技能；角色各自計算） |

classes 空清單作為獎勵／技能資格時表示所有已配置職業的角色，並不包含未配置 profiles 的角色。minLevel 為 1～128；XP、貨幣、數值及物品數量均為有界整數，XP 不會減少。每個清單最多 512 項、職業門檻最多 128 屆；所有角色、職業、能力、技能、物品參照皆須已存在。每個職業至少有一個門檻；同職業的里程碑不重複授予同一技能。職業固定由作者配置，不猜測角色身分，也不提供自動轉職或重置已取得的成長。冷卻可以用在沒有職業設定的普通敵人身上。

### 等級與技能

- level 由目前 XP 達到的里程碑數量直接得出（首階 level 1）。初始 XP 已達成的里程碑一律按宣告順序套用一次；後續獎勵只套用新跨越的里程碑。
- statGains 加到角色現有基礎能力值並依原有能力 min/max 截斷；不改寫能力定義的上限（例如 HP 成長／恢復增加的是當前 HP，不是偷偷改變最大 HP）。
- 可用技能為初始 actor.skills、已達成職業里程碑的技能以及玩家已成功支付成本學習的技能之聯集。戰鬥只允許當前可用技能，不推測技能或加入自動成長。
- 冷卻回合數是「本輪以後禁止幾個完整輪次」：在第 1 輪使用 cooldown=1 的技能，第 2 輪不能再次使用，第 3 輪恢復。命中或未命中都進入冷卻。到期自動清除；戰鬥結束或開始新戰鬥清空。沒有替戰鬥自行發經驗或物品獎勵，設計師可把明確獎勵動作配置在劇情事件中。

### 作者授權的交易

```js
{type:'grant_reward',actor:'hero',reward:'quest_reward'}
{type:'learn_skill',actor:'hero',skill:'new_skill'}
```

`grant_reward` 只按已配置獎勵 ID 授予 XP、金幣、物品，**不接受呼叫者自訂數目**。核對角色職業、等級資格、one-time 領取記錄和數值容量；once=true 每名角色至多一次，once=false 為作者明確設定的可重複領取。若任何資源會溢位、資格不符、或已領取則整筆交易失敗，保持原始進度。獎勵成功跨多級時按順序套用所有新里程碑，並回報升級前後及新增的技能。

`learn_skill` 僅學習已配置資格的技能；核對目前職業與等級、未學過該技能、貨幣以及物品成本。已裝備物品占用一份庫存，不可拿該份支付成本。任何失敗皆不修改原始狀態。兩種成長操作皆不在進行中的戰鬥裡使用。其他動作、技能與 XP 資料均不可由任意程式自動執行。

可選狀態為：

```js
progression: {
  profiles: {
    hero: {class:'reader', xp:12, learned:['new_skill'], claimed:['quest_reward']}
  },
  cooldowns: {
    hero: {new_skill:3}  // 第 3 輪可再次使用
  }
}
```

狀態不重複儲存可推導出的 level；已學技能、領取紀錄及冷卻皆被完整保存及校驗。啟用職業資料的舊 RPG 快照（沒有 progression 狀態）不可假設成已完成成長，必須重新開始或經由明確遷移。

- `progressionActionValid(project,action)`：供事件／匯出器做靜態的精確欄位、角色職業及授權定義參照檢查。完整專案仍須通過 validate；當前等級、成本、一次性及戰鬥狀態由 apply 動態檢查。
- `knownSkills(project,state,actor)`：傳回當前可用技能 ID。
- `describeProgression(project,state,actor)`：未啟用回傳 null，啟用時傳回 class/className/xp/level/nextXp、knownSkills/learnedSkills/claimedRewards、cooldowns 的獨立 JSON（未配置職業的角色仍可有基本技能及冷卻）；`describeActor` 僅啟用時附有相同 progression 摘要。

Node RPG 規則、舊快照相容、作者獎勵／技能／冷卻和隔離 VM 可攜一致性測試均實際通過。引擎或編輯器應明確接入可選設定、靜態動作驗證和狀態摘要後才支援；尚無此能力的 adapter 必須拒絕啟用的 progression，不得悄悄漏掉成長、冷卻或獎勵。
