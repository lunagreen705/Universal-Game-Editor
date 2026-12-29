# 事件引擎 P1b

本模組在既有 schemaVersion 1 新增可選 `events` 陣列，不需改寫舊專案。新專案預設為空陣列。最大事件數 256，單事件條件與效果各最多 64 項，ID 唯一。只支援既有布林／整數／列舉狀態比較和設定／有界增減效果；不執行任意程式碼。

```json
{
  "id": "first_meeting",
  "name": "初次見面",
  "trigger": {"kind": "page_enter", "target": "page_intro"},
  "once": true,
  "when": [{"variable": "met", "op": "eq", "value": false}],
  "effects": [{"variable": "met", "op": "set", "value": true}]
}
```

觸發對象是明確的實體穩定 ID，而非標題或索引：

| trigger.kind | target | 發生時間 |
|---|---|---|
| scene_enter | 場次 ID | 初次開始、選擇或自動接續抵達時；第一頁原有效果之前 |
| page_enter | 頁 ID | 進入正文頁時；該頁原有效果之後 |
| choice | 選項 ID | 玩家實際選擇可用選項，其原有效果之後、目標場次之前 |

同一觸發器依 `events` 陣列順序執行。每個事件用當時更新過的狀態比對條件；先前事件的效果會影響後續事件。`once: true` 只在條件成立並執行後消耗一次，`once: false` 每次觸發皆可重新比對。條件失敗不消耗，一次性事件不因重返場次而重置。事件改變變數不會遞迴觸發任意其他事件，沒有計時器、非同步外部 I/O 或腳本注入。

試讀快照 `{scene,index,state,firedEvents,ended}` 新增 `firedEvents`（已執行的一次性事件 ID、字典序排序）。一般遊戲變數仍在 `state`，事件 ID 不污染變數名稱。自動接續／選項／頁面移動保留此資訊；回退必須整體恢復快照，不能只恢復變數。舊試讀快照沒有此欄位時以空清單處理，只有不含事件的舊專案具有完整回放相容。

路線掃描與試讀共用場次進入／頁面事件／選項事件函式。去重鍵包含場次、普通變數和已執行的一次性事件集合，避免將變數相等但未來事件行為不同的路線誤合併。一次性事件的組合可能放大狀態空間，因此保留路線掃描上限（預設 10,000）；達上限時 `truncated` 為真，不聲稱未抵達位置為不可達。

瀏覽器載入順序為 `catalog.js`、`events.js`、`core.js`；CommonJS 自動載入。新增事件可使用 `UGEEvents.event(id,name,kind,target,once)`，可用的 trigger kinds 在 `UGEEvents.KINDS`。 `node --test tests/events.test.cjs` 涵蓋順序、條件、重入、回退、一次歷史的路線掃描、舊 schema、非法資料或未知引用。此階段尚未實作 Ren’Py 事件原生輸出與其他引擎，轉接器遇非空事件陣列須明確拒絕，不能默默丟棄。
