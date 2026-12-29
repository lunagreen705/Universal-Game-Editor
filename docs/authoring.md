# 通用場次圖與作者歷史

## 圖形分支

`UGEGraph.analyze(project)` 接收既有 schemaVersion 1，輸出原始場次節點與兩種連結（自動 / 選項）、可重現的座標、強連通分量與循環、從入口未連通的節點、無法結構性抵達結局的節點、缺失引用。只描述**結構圖**，不代表條件一定成立。既有 `UGE.scan` 仍負責旗標和條件的實際可達性分析。無出口循環是作者檢查資訊，不代表所有循環都是錯誤。

在瀏覽器依序載入 `src/graph.js` 與 `src/graph-ui.js`，使用：

```js
UGEGraphUI.render(document.getElementById('sceneGraph'), project, {
  selected: sceneId,
  onSelect: id => { /* 切換當前場次，重繪 */ }
});
```

SVG 節點支援滑鼠、鍵盤 Enter/Space、可捲動大圖，無外部素材；結構錯誤仍顯示診斷。循環同層、未連通節點集中於另一欄，不以位置宣告劇情條件。重複連結有線條與標籤，詳細選項依原編輯表編修。

圖形編輯方法皆傳回**新專案物件**，不動原始資料：

- `renameTitle(project,id,title)` 改顯示名稱，不破壞穩定 ID。
- `renameScene(project,oldId,newId)` 僅在作者明確變更穩定 ID 時使用；檢查重名、入口、自動接續、選項與 scene_enter 事件，其他擴充若可能引用舊 ID 則拒絕，以免靜默丟資料。
- `inbound(project,id)` 回報入口、其他節點的連入邊以及可能引用場次/頁面/選項的事件。
- `deleteScene(project,id,{redirectTo})` 刪除場次（包含其頁面與選項）前，要先顯示影響並獲得明確重新導向。若有事件依賴則需先修正事件，不能自動改變事件語意。不可刪除最後一場。未參照的場次可省略 redirectTo。外掛欄位若疑似依賴場次或其頁面、選項 ID，拒絕刪除；不猜測未知 schema。

## Undo/Redo 與本機復原

```js
const history = UGEHistory.create(project, { limit: 40, storage: localStorage });
history.commit(projectWithEdits);
const status = history.metadata();   // canUndo, canRedo, count, bytes
project = history.undo();            // 無可撤銷時傳回同一內容的複本
project = history.redo();
const saved = history.saveRecovery(); // 檢查 saved.ok；失敗提示另存
const recovery = history.readRecovery(); // 不修改目前專案
const restored = history.restoreRecovery(); // 顯式操作，成功才使用 restored.project
const backup = history.exportJournal(); // JSON 格式，可另存
project = history.importJournal(backup); // 必須同專案 ID；顯式替換歷史
```

快照以 JSON 格式複製，拒絕非 JSON 值、跨專案歷史、無效資料、超大快照。可保留暫時無效的作者草稿；遊戲專案檢查仍由 core 驗證。undo 後的新變更建立另一條歷史分支並回報丟棄的 redo 數量；預設保留 40 個快照與約 2 MiB UTF-16 資料。容量滿時捨棄最早版本並回報 `evicted`，單一專案過大直接拒絕，呼叫端應提示作者另存。

每個專案以獨立 ID 儲存復原資料。新工作階段遇到既有舊復原資料會拒絕覆寫；須由作者先明確選擇復原、另存或清除。另一個視窗更新時，讀取/比較後拒絕覆寫；此為本機 Storage 的樂觀防碰撞檢查，非資料庫式跨分頁原子鎖。若 quota、瀏覽器隱私模式或檔案來源禁止 localStorage，回報 `storage_unavailable` 並提供 JSON 備份，不假裝儲存成功。

重新開啟編輯器時可透過 `UGEHistory.discover(storage)` 取得作過復原寫入的各專案清單，再用 `UGEHistory.openRecovery(storage,id,{limit,byteLimit})` 明確選擇；成功包含 `project`、`manager`。舊專案切換應新建 history manager，不共用 ID。清除儲存可使用 `clearRecovery()`，若已有別的工作階段更新，會拒絕；明確同意捨棄時才使用 `clearRecovery({force:true})`。

## 驗收

`node --test tests/authoring.test.cjs`：圖形循環、不可達、結局、重名及重導向；場次事件引用和擴充欄位防護；歷史界限、撤銷重做、分支、復原檔往返、跨視窗衝突、讀寫失敗、超限與非 JSON 資料防護。

## 0.13 作者導覽

工作台新增 5 步製作流程：專案／手稿 → 劇本與演出 → 素材與規則 → 試讀與檢核 → 引擎輸出。小螢幕預設收合引擎工具列，可按需要展開；各焦點只隱藏無關工作區、不移除資料。匯出後保留最近一次輸出手動下載連結，避免瀏覽器限制連續下載時遺失操作。製作就緒報告提供實際阻擋與未證能力，不等同發布核准。
