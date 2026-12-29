# 引擎無關路線存檔與跨引擎橋接

本版新增 `uge-portable-checkpoint`（schemaVersion 1），只記錄可由作者專案重新執行的路線，不直接相信存檔內的 RPG 狀態或變數。適用於同一作品在 UGE 編輯器試讀和支援的遊戲輸出之間保存進度、驗證回放及受控制的純文字改稿復原。

## 可攜格式

- `projectId`：穩定作品 ID，不使用檔名或作品標題判定。
- `revision`：精確、鍵順序無關的專案 JSON 指紋，與現行 Godot/Unity/Unreal 展開圖的 project revision 相同。這是相容性護欄、不是加密簽章或防作弊。
- `entry`：穩定場次 ID、頁 ID（決策／接續／結尾位置時 null）和位置種類。
- `route`：每一步記錄 `from`／`to` 穩定位置與 `action`（null 為自然前進，選項 ID 為決策）；不以畫面文字或僅索引辨識選項。
- `position`：完整 UGE Core 結果快照，包含敘事變數、有序一次性事件 ID，以及啟用 RPG 時的角色、物品、戰鬥、時鐘、RNG 等。僅作重播見證，永不直接安裝到遊戲執行狀態。

載入時從正式入口依序執行 Core 命令，核對每一步的穩定場次／頁面／選項及完整終點狀態。過期或其他專案、版本、人為修改的狀態、選項不合法、回放中 RPG 動作失敗、結尾後多走一步均拒絕。每份可攜存檔最多 10,000 步、8 MiB UTF-8；不包含原生遊戲記憶體、處理序或執行中音畫的時間進度。音畫可依引擎支援由路線重建，但不是保存當前音效秒數。

## API

瀏覽器先載入 Core、Web、Godot、Unity、Unreal 轉接器，再載入 `checkpoint.js`。Node 可 `require('./src/checkpoint.js')`。

```js
const K = UGECheckpoint;
const checkpoint = K.create(project, [null, "choice_follow", null]);
const validated = K.verify(project, checkpoint);
const fileText = K.serialize(project, validated.checkpoint);
const restored = K.verify(project, fileText);
// restored.commands 供工作台完整重播；restored.position 是重播結果副本。
```

`verify` 不更改專案或原存檔。 `revision(project)` 取得來源版本指紋。

## 引擎文字存檔橋接

| 來源／目的 | 實際格式 | 條件 |
|---|---|---|
| Web | JSON `format:uge-web-save, saveVersion:1, project, revision, route` | 真正 Web runtime 載入與每一步 Core 完整狀態對照。具 RPG、媒體／演出作品適用該引擎既有實作；引用媒體的作品需提供原本精確素材位元組，以核對 Web 匯出中的獨立媒體指紋。 |
| Godot | JSON `format:uge-godot-save, schema:1, projectId, revision, route` | 同版本真實 `story.json`，完整狀態圖相鄰節點路徑。Godot 目前支援已展開 RPG 完整狀態和唯讀資料表，兩者均於來源圖比對中保留。 |
| Unity | JSON `format:uge-unity-save, schema:1, projectId, revision, route` | 同版本真實 `Assets/Resources/UGEStory.json`，完整狀態圖相鄰節點路徑。 |
| Unreal | `UGE-UNREAL-SAVE/1` 逐行文字 | 同版本真實 `Content/UGE/story.uge`，projectId、revision、節點數、整數節點順序嚴格核對。 |

Godot／Unity／Unreal 路徑只含展開圖節點 ID，沒有作者選項 ID，且 project revision 並不包含圖生成器版本。因此匯入必須另外提供原遊戲匯出資料檔文字 `sourceGraph`，並與現行轉接器重新生成的狀態圖精確比對（JSON 使用鍵序無關比較；Unreal 容許 LF／CRLF 差異）。若來源明確知道是現行版本剛匯出的狀態圖，可顯式使用 `currentGraph:true`；未知舊版來源不可只依 project fingerprint 猜測節點。

若同一節點有兩個不同作者選項到同一下一位置，該引擎存檔無法唯一還原選項歷史，橋接雙向都拒絕。可以在原引擎正常玩，卻不能宣稱能無損橋接這條路線。每步相鄰節點與 Core 狀態需完全一致，拿目標引擎的實際 adapter 生成狀態圖；不支援 RPG／表格／演出／素材的引擎不會藉橋接繞過拒絕。不解析 Ren'Py native/pickle、Unity native slot、任何非本模組實際格式的二進位存檔。

```js
const {source, checkpoint} = K.importSave(project, originalSaveText, {
  sourceGraph: originalExportGraphText // Godot/Unity/Unreal 必要
});
const targetText = K.exportSave(project, checkpoint, "web");
```

Web 具有嵌入式媒體時使用 `{webOptions:{media:[{id,mime,bytes}]}}`，`bytes` 是原本素材的 Uint8Array/ArrayBuffer。沒有匹配原始媒體即拒絕。Web 最多 10,000 前進命令；三個圖引擎歷史包含入口，最多 9,999 次前進，且存檔小於 1 MiB。跨引擎行為等價性驗收基於既有真實 Core/Web 及各 adapter 實際產出的狀態圖和存檔格式；Unity/Unreal 引擎原生驗收仍依轉接器文件。

## 純文字改稿復原

原作品版本及原可攜存檔必須保存，以便驗證來源版本的狀態，不從新版本猜測：

```js
const review = K.reviewTextRevision(oldProject, editedProject, oldCheckpoint);
// review.changes 提供實際舊、新文字與穩定欄位位置，供作者審閱。
// 只有作者確實審閱才執行以下步驟：
const updated = K.recoverTextRevision(oldProject, editedProject, oldCheckpoint, {
  reviewed:true,
  sourceRevision:review.sourceRevision,
  targetRevision:review.targetRevision
});
```

僅允許作品標題、角色顯示名、場次標題、台詞正文和選項顯示文字變更。不允許穩定 ID、發言者 ID、順序、連結、規則、變數與初值、事件、RPG、素材、演出或其他專案資料變更。兩版重新逐步執行同一命令，要求每步完整狀態和穩定位置完全相等；明確指定審閱的兩版指紋以防擅自接受另一版改稿。不覆蓋舊存檔，也不宣告任意跨版本通用。

## 驗收

`node --test tests/checkpoint.test.cjs` 涵蓋現行實際 Web runtime、各三種圖引擎 adapter 生成的素材圖與文字存檔橋接、事件與狀態等價、Web/Godot 的 RPG RNG/時間與唯讀資料表，Web 素材位元組版本、重播篡改、過期版本、非法跳轉、歧義選項、原生存檔拒絕與明確審閱的文字改稿。這套測試驗證資料與執行語義，並不把 Unity/Unreal 原生建置或任意現有遊戲的原生存檔宣稱為已支援。

0.9 Godot AV：新增 `godot-av` 匯出目標，使用目前核准實際素材與擴展 stage 圖（aN 節點）。讀回須原始圖精確相等或明確確認為目前圖；修訂指紋綁定素材 bytes。由同一通用 authored choice 路線重放，不猜測未能唯一辨識的分支，也不恢復音軌樣本游標。

0.10：RPG／資料表作者路線可經 Unity／Unreal 新版精確狀態圖橋接，原生編譯限度見各 adapter。Web 動態玩家命令 v2 明確拒絕使用本 v1 通用橋接，須保留原 Web 命令存檔，避免查詢或筆記被遺失。
