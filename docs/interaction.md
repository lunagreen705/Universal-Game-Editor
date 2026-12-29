# 通用敘事互動：留痕、證物、查詢、筆記與措辭

`src/interaction.js` 提供離線、引擎無關、受作者宣告控制的純敘事規則。這是一個可用在不同題材的能力模組，不包含任何遊戲原作、角色或美術。沒有 AI 猜測或自動改寫劇本、沒有好感度強制覆蓋人格、自動對外查詢、程式指令解譯或檔案 I/O。純劇本不需要啟用此模組。

## 專案設定

中立專案可選 `interaction`；未設定或 null 的舊專案保持有效。啟用時使用 `UGEInteraction.empty()` 建立完整結構；所有清單必須是陣列，未支援的欄位會被拒絕。

| 項目 | 資料結構 |
|---|---|
| flags | `{id,initial:boolean}`，模組內布林旗標 |
| tones | `{id,name,initial}`，有界語氣權重 -100～100 |
| traces | `{id,name,character,when:[],effects:[]}`；character 為現有 project.characters ID 或 null；effect 為 `{tone,op:'set'|'add',value}`，tone 參照上方權重，value -100～100 |
| evidence | `{id,title,text,initiallyRevealed:boolean,revealWhen:[],collectWhen:[]}`，顯露與實際收集是分開的步驟 |
| records | `{id,title,text,tokens:[],when:[],effects:[]}`，作者預先建立的查詢紀錄；tokens 為 1～64 個控制字詞；effects 在首次成功讀取時依序執行 |
| notes | `{id,title,text,initiallyUnlocked:boolean,when:[]}`，作者預先撰寫的筆記／後續線索 |
| dialogue | `{page,variants:[{id,tone,text,when:[]}]}`，引用 project.scenes.pages 的全域頁 ID。tone 可為 null；variants 為作者原文依比對優先順序排列 |

狀態 ID 使用中立 ID 合約。每個清單至多 512 筆、個別條件／效果／對話 variants 至多 64 筆；正文與筆記文字也有安全上限。所有 ID、外部角色／頁參照、條件與效果的參照都檢驗。人物本來的資料及頁面的發言者不被留痕改寫。

### 條件合約

`when` 等條件清單採 **AND**，空陣列永遠符合。

| kind | 固定欄位與意義 |
|---|---|
| flag | `{kind:'flag',flag,value:boolean}` |
| trace | `{kind:'trace',trace,present:boolean}` |
| trace_order | `{kind:'trace_order',traces:['a','b'],mode:'subsequence'|'prefix'|'exact'}`；subsequence 為依序出現（可間隔），prefix 為從第一個痕跡開始，exact 為全部順序相同 |
| evidence | `{kind:'evidence',evidence,status:'hidden'|'revealed'|'collected'}`；已收集也視為已顯露 |
| record | `{kind:'record',record,read:boolean}`；搜尋找到標題並不代表已讀 |
| note | `{kind:'note',note,unlocked:boolean}` |
| tone | `{kind:'tone',tone,op:'eq'|'ne'|'lt'|'lte'|'gt'|'gte',value}` |

來源角色只是留痕的描述參照，而非修改角色本人。留痕 **依取得先後順序**累積，每痕跡僅首次加入，重複加入不改變順序；不是最近互動的人強迫覆蓋其他人。語氣由原始權重與留痕效果依順序重新計算，每步 clamp 至 -100～100。比如 A 設定某權重為 20，B 加 30，A→B 為 50，B→A 為 20；權重只供作者條件使用，不代表玩家價值或其他角色好感。

`resolveDialogue(project,state,pageId)` 若存在作者已宣告的對話 variants，從第一筆開始依序比對，取第一個符合者的原文；無符合者回到原頁台詞。**發言者保持原值**，不根據權重自動生成句子。無條件 variant 放在其他 variants 前會收到遮蔽警告。

## 終端機與證物

- 終端搜尋限定作者宣告的關鍵 token。輸入 1～8 個以空白分隔的受控字詞，NFKC 正規化、大小寫不敏感、全文詞元精確 AND 比對。例：`Ａ-１７ Gothic 窗格` 可對應 `a-17`, `gothic`, `窗格`。不做子字串猜測、正規表示式、網址、shell 或 SQL。中文字詞須由作者登錄；查詢本身永不發外部請求。
- `query` 是純預覽，`search` 是正式狀態動作；搜尋列出目前符合條件的紀錄 ID、標題及已讀狀態。搜尋僅發現標題，內文須 `read_record`。第一次讀取必須先找到紀錄且仍符合存取條件；成功後永久保留已讀知識，即使旗標改變也能重讀。
- 紀錄首次讀取可依序執行 `set_flag`、`reveal_evidence`、`collect_evidence`、`unlock_note`。先標記當前紀錄已讀再執行效果，讓條件可要求「已讀此紀錄」。任何一項失敗則整筆操作不提交，包括此前旗標變動與已讀狀態。
- 直接顯露證物時需通過 revealWhen；收集需先顯露且通過 collectWhen。作者可明確宣告初始已顯露／解鎖的證物與筆記。已顯露、已收集、已讀、已解鎖狀態皆保留，不因後續條件不符合而消失。筆記除了作者撰寫的解鎖內容外，可由玩家主動新增／修改個人筆記；不會取代作者筆記。

## 執行 API 與資料例

`UGEInteraction`（瀏覽器全域）／`require('./src/interaction.js')`：

- `validate(project)`：傳回 `{errors,warnings}`，可由編輯器的中立 validator 合併。舊專案未啟用時無錯誤。
- `initial(project)`：建立獨立 JSON 狀態。
- `validateState(project,state)`：驗證 schema、project.id、旗標、留痕順序、收集／已讀子集、查詢歷史及個人筆記快照。仍須由完整存檔機制檢查專案指紋及版本相容，不從快照推測過去事件。
- `apply(project,state,action)`：回傳 `{state,result}`，具有不可變、原子的交易語義；未支援的欄位與動作拒絕，錯誤時不更改作者資料、原狀態或任何先前輸入。
- `matches(project,state,conditions)`、`toneScores(project,state)`、`resolveDialogue(project,state,pageId)`、`query(project,state,text)`：純檢查、語氣、作者台詞及搜尋。
- `view(project,state)`：供玩家介面使用的資料，僅包含取得的留痕、語氣權重、已顯露證物、已找到紀錄的標題（已讀才包含正文）、已解鎖作者筆記、個人筆記及查詢紀錄。所有可編輯的狀態與資料均為獨立 JSON，不回傳可變參照。
- `portableRuntime()`：與 RPG 相同的自包含可信工廠本文，可供經獨立驗收的轉接器嵌入；不是執行專案輸入的程式碼。

```js
{type:'trace_add',trace:'habit_a'}
{type:'set_flag',flag:'access',value:true}
{type:'reveal_evidence',evidence:'window'}
{type:'collect_evidence',evidence:'window'}
{type:'search',query:'w-17 窗格'}
{type:'read_record',record:'archive'}
{type:'unlock_note',note:'reminder'}
{type:'write_note',note:'my_note',title:'自記',text:'明天檢查圖紙'}
{type:'revise_note',note:'my_note',title:'自記',text:'已檢查圖紙'}
```

最近 50 次查詢保存於 JSON，最舊查詢紀錄在上限時淘汰，但已找到／已讀紀錄不淘汰。個人筆記最多 256 筆，每段最多 4096 字元，只有明確新增或修改操作可更動，不會自動生成或覆寫。

## 驗收與整合邊界

`node --test tests/interaction.test.cjs` 驗證兩種留痕取得順序、作者台詞 fallback／優先比對、Unicode 詞元、搜尋／讀取限制、旗標及證物／筆記、紀錄交易回滾、個人筆記、限制與錯誤拒絕、JSON 重播及獨立 Node VM 工廠語義一致性。

本模組提供純資料規則，不自動接入現有劇情事件、編輯器 UI、試讀快照或各遊戲引擎。整合時應將 interaction 進度視為獨立狀態；明確宣告各事件可呼叫的 action，快照需保存 traceOrder 的原順序並由作者核對條件。未支援該能力的輸出器必須明確拒絕含 interaction 設定的專案，避免無聲遺失劇本語義。
