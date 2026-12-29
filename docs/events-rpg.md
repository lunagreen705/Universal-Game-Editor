# 事件連接 RPG（P2a）

通用 schemaVersion 1 維持相容：沒有 RPG 的作品維持原有事件和試讀快照。啟用 `rpg` 的作品可選填專案根欄位 `rpgSeed`，它是正整數 1–4294967295；預設為 1，不使用時鐘或隨機裝置。沒有啟用 RPG 時不能指定此種子。可用既有 RPG 定義和交易動作，不執行任意腳本。

## 事件資料

```json
{
  "id": "visit_shop",
  "name": "進入商店",
  "trigger": {"kind": "page_enter", "target": "page_shop"},
  "once": true,
  "when": [{"variable": "met", "op": "eq", "value": true}],
  "effects": [],
  "rpgActions": [
    {"type": "trade", "actor": "hero", "shop": "shop", "item": "potion", "direction": "buy", "quantity": 1}
  ]
}
```

`rpgActions` 是可選陣列；存在時必須已啟用有效的 RPG 設定，最大 64 項。只接受 `UGERPG.apply` 定義的動作：

| type | 必要欄位 |
|---|---|
| equip | actor, item |
| unequip | actor, slot |
| consume | actor, item |
| trade | actor, shop, item, direction, quantity |
| check | actor, stat, sides, difficulty |
| wait | minutes |
| travel | actor, to |
| combat_start | teams |
| attack | actor, target, skill |
| pass | actor |

靜態驗證核對動作欄位、實體引用、基本型別、範圍。是否有足夠道具、新時間或當前位置是否可以交易、是否輪到當前角色等動態約束交由真正的 RPG 規則引擎執行，不能假設所有路線均有相同 RPG 狀態。

事件觸發位置及順序仍依 [事件引擎](events.md)。每一事件先檢查既有狀態條件，先套用其一般敘事效果，再按陣列順序逐一執行 RPG 動作。所有事件執行與本次移動在呼叫者快照上皆為交易式：中途任何 RPG 動作失敗，`UGE.start`／`UGE.next` 拋出錯誤而不傳回局部成功快照，既有變數、角色狀態、庫存、時間、RNG 和一次性 ID 均不變；事件只有整個動作序列成功才消耗 once。錯誤 `code === 'UGE_RPG_EVENT'`，另外含 `eventId`、零起算 `actionIndex`、`trigger`、`detail`，便於編輯器指出問題。

此版仍以一般敘事狀態的條件表達式觸發事件；RPG 檢定的回傳值綁定變數、RPG 數值直接參與敘事比較與條件分支屬後續擴展。目前只有 `RPG.apply` 回傳的下一個 RPG state 會整合到試讀快照。

## 試讀與路線掃描

啟用 RPG 時 `pos.rpg` 含完整 RPG state，含 RNG、庫存、裝備、角色數值、戰鬥及時間。回退或保存必須攜帶整體快照：普通變數、firedEvents 和 RPG state。舊版不含 RPG 的試讀快照相容；舊版含 RPG 定義但未保存 RPG state 不能重建已過的動作，須重新試讀。

路線去重鍵包含完整 RPG state（物件鍵排序，陣列原次序）、一般變數、已執行一次性事件、場次，所以相同劇本文字但不同時間或 RNG／庫存者不會誤合併。每條動態失敗路線留下 `eventFailures` 記錄與 `errors`，並繼續探索其他可用路線。達掃描上限時 `truncated=true`，有失敗或截斷時 `incomplete=true`；皆不聲明不可達場次為已證明（`unreachable=[]`）。成功找到的結局仍列出，並非全部路線通過。固定種子的掃描只驗證此作品種子下的執行，不證明不同種子的所有隨機結果。

`node --test tests/events-rpg.test.cjs` 涵蓋固定種子、回退重放、一次性事件、動態失敗交易、安全資料驗證，以及時鐘不同但普通敘事狀態相同的分支。其他引擎若尚未實作這套 RPG 語義，須拒絕該作品或清楚標示不支援，不能默默忽略事件。
