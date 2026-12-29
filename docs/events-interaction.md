# 敘事互動與中立劇情事件整合

本階段將 [留痕／證物／查詢／筆記](interaction.md) 接入原有 scene_enter / page_enter / choice 事件系統。舊純劇情與 RPG 專案的資料、路線、事件語義和存檔形狀不變。專案明確啟用 `interaction` 才會出現獨立互動狀態。

## 作者配置

原劇情事件新增兩個**可選**欄位，只有啟用敘事互動才有效：

```js
{
  id: 'read_archive',
  name: 'Reading the archive',
  trigger: {kind:'choice',target:'choose_archive'},
  once: true,
  when: [{variable:'permission',op:'eq',value:true}],
  effects: [{variable:'seen_terminal',op:'set',value:true}],
  interactionWhen: [{kind:'trace',trace:'habit_a',present:true}],
  interactionActions: [
    {type:'set_flag',flag:'access',value:true},
    {type:'search',query:'w-17'},
    {type:'read_record',record:'diagram'}
  ]
}
```

`interactionWhen` 是同一次觸發的額外 **AND** 條件：原 `when` 與它都符合才執行。互動條件格式、資料定義、狀態、動作見 [interaction.md](interaction.md)。所有欄位採嚴格靜態型別和參照檢查，不認識的動作、參照或額外欄位拒絕（即使該事件條件永遠不符合）。

選項也可增加 `interactionWhen`，與原 `when` 一起比對；不允許直接在選項中寫入 `interactionActions`，而須將選項的 ID 綁定 `choice` 觸發事件，保留事件順序及一次性規則。場次、台詞頁與專案層不支援直接放置這兩欄位，也會明確拒絕而不默默忽略。未啟用互動設定時，即使空的互動條件／動作陣列也不可保留。暫無主劇情路線上的任意玩家自由文字操作；作者可用明確選擇與事件動作呈現查詢／收集／留痕。

## 事件順序與交易語義

- 進入場次：依事件清單順序執行 scene_enter，再進入第一頁。
- 進入台詞頁：先套用既有頁面 effects，再進行對應 page_enter 事件。
- 選擇項目：先檢查原變數及敘事互動條件；成功選擇後先套用原選項 effects，再執行 choice 事件並進入目標場次。

每個匹配的事件，先依據目前狀態核對原 `when` 與 `interactionWhen`（以及 once 狀態），執行順序固定：

1. 普通變數 effects。
2. 原 RPG 動作（如果有）按原順序。
3. 敘事互動動作（如果有）按作者宣告順序。
4. 所有動作均成功才消耗該事件的 once。

下一個事件使用前一事件的完整新狀態。任何 RPG 或敘事互動動作失敗則整個單次前進／選擇操作不提交；此前同一操作的所有文案條件效果、旗標、RPG RNG／庫存／數值、互動留痕／證物／查詢紀錄及 once 均保留上一個成功的快照。起始場次失敗則不能建立半成品。事件的互動條件不符合時不消耗 once。

例如事件讀紀錄時先設立旗標、顯露證物再收集；若最後收集條件不成立，該紀錄不記為成功讀取，之前的 RPG 或敘事狀態變動也整筆撤回。

## API、試讀快照與遇錯路線

- `Core.start(p)`（有設定時）除了原位置及 RPG 進度還有 `pos.interaction`，其格式為 `uge-interaction-state`；`Core.next(p,pos,choiceId)` 原子地提交新位置；`Core.available(p,pos)` 返回同時符合兩套條件的選項。
- `Core.dialogue(p,pos)` 返回 `{page,speaker,text,tone,variant}`。當前頁面事件已執行後，才使用作者宣告的第一個符合條件的台詞差分；原台詞頁、角色、原稿不會被修改。無符合者走原文、tone/variant 為 null。結束或選擇位置回傳 null。
- `Interaction.bindingValidator(p)` 回傳 `conditions(list)` 及 `actions(list)`，給作者工具進行靜態條件與動作配置核對並傳回錯誤陣列。
- 沒有啟用 interaction 的位置不附 interaction 欄位。啟用後必須有完整有效的 JSON 快照；舊快照缺少互動欄位或資料被竄改，明確拒絕，需重新開始。
- 路線掃描採用完整位置入場狀態的 canonical key（場次、普通變數、once 集合、RPG 狀態與完整互動狀態）。物件欄位順序不影響等價，陣列順序（特別是留痕取得順序／查詢紀錄）保留。兩條路線的普通變數即使相同，但互動歷史不同也不混為一談。
- 動態事件錯誤帶 `code='UGE_INTERACTION_EVENT'`、`eventId`、`actionIndex`（零起算）、`trigger:{kind,target}`、`detail`；RPG 原錯誤碼保留。掃描發現動態錯誤時 `incomplete=true`、`eventFailures`（互動錯誤含 `module:'interaction'`）及對應錯誤訊息，並不把未完整探索的路線誤標為不可到達。掃描上限也會清楚回報 truncated／incomplete。

這些是中立執行器與試讀功能；每個遊戲引擎須另行證明對應能力，不支援 interaction 的輸出器必須拒絕此設定，不得悄悄捨棄作者的条件或台詞差分。

## 驗收

`node --test tests/events-interaction.test.cjs tests/events-rpg.test.cjs tests/events.test.cjs tests/interaction.test.cjs`。

新增測試覆蓋原效果到互動條件的順序、once 遲來條件、正式作者措辭差分與 fallback、兩類選項條件 AND、RPG 與敘事互動共同回滾（兩個方向）、路線收斂與不同留痕順序獨立路線、動態錯誤標註、靜態參照與舊快照拒絕。原純劇情及 RPG 事件回歸仍應通過。
