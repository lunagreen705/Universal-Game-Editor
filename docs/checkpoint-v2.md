# 可攜進度 v2：動態玩家指令

v2 是獨立於既有 `checkpoint.js` v1 的可攜進度工具。它保存玩家自己輸入的檢索、閱讀檔案、撰寫／修訂手記以及普通前進／選項。**不轉換為只有選項 ID 的 v1 或固定狀態圖。** Godot、Unity、Unreal、Ren'Py 等本版無自由命令支援的轉接器明確拒絕；不宣稱原生存檔相容。

## 格式

```json
{
  "format": "uge-portable-checkpoint",
  "schemaVersion": 2,
  "projectId": "my_game",
  "revision": "<完整中立專案修訂>",
  "webRevision": null,
  "webLocaleRevision": null,
  "entry": {"scene":"intro","page":"opening","kind":"page"},
  "route": [
    {
      "from":{"scene":"intro","page":"opening","kind":"page"},
      "command":{"type":"interaction","action":{"type":"search","query":"Ａ-１７ 窗格"}},
      "to":{"scene":"intro","page":"opening","kind":"page"}
    }
  ],
  "position": {"scene":"intro","index":0,"state":{},"firedEvents":[],"ended":false}
}
```

上例 `position` 僅示意；真實存檔包含完整 Core 位置，包括 RPG、互動、事件與變數（如適用）。查詢原文與手記文字不經翻譯、簡化、合併或省略。每一步包含穩定場次／頁面錨點。相同頁面上不同互動必須各自保存。載入先重新執行全部命令，檢查授權、選項可用性、位置錨點和完整狀態見證；從不直接信任存檔內的位置。兩個 Web／獨立執行器在 Web 綁定時逐步對照結果及狀態。這是相容性與正確性檢查，不是簽章、防作弊或加密。

上限沿用 PlayerCommands（10,000 步、2 MiB 指令存檔、單指令 32 KiB）；中立包裝另設 8 MiB、JSON 深度 128。只讀完整 JSON 檔案，不執行其中的程式碼，不讀取二進位或原生引擎存檔。存檔可能含讀者私人手記，應由讀者自行決定分享對象。

## API（CommonJS / UGECheckpointV2）

```js
const K = require('./src/checkpoint-v2.js');
const cp = K.create(project, [
  {type:'interaction',action:{type:'search',query:'A-17'}},
  {type:'interaction',action:{type:'read_record',record:'archive'}}
]);
const neutralText = K.serialize(project, cp);
const checked = K.verify(project, neutralText); // checkpoint, position, commands

const nativePlayer = K.exportSave(project, checked.checkpoint, 'player');
const restored = K.importSave(project, nativePlayer, {engine:'player'});

// 明確提供實際 Web 匯出的選項，包括素材實檔，沒有素材則用 {}。
const webOptions = {};
const webBound = K.bindWeb(project, restored, webOptions);
const nativeWeb = K.exportSave(project, webBound, 'web', {webOptions});
const received = K.importSave(project, nativeWeb, {engine:'web',webOptions});
const verified = K.verify(project, received, {webOptions});

// 獨立玩家原生格式沒有 Web 媒體欄位，須主動確認才可輸出。
const standalone = K.exportSave(project, verified.checkpoint, 'player',
  {webOptions,acknowledgeUnboundPlayer:true});
```

- `create(p,commands,{webOptions})` 直接建立 Web 綁定中立存檔。
- `importSave(p,raw,{engine,webOptions?})` 明確宣告原生格式（`web` 或 `player`），只接受原生 v2。獨立玩家來源可以在輸入時提供 `webOptions` 明確建立綁定。
- `bindWeb` 只接受未綁定的中立存檔，並在指定 Web 執行器完整重放。不允許把既有 Web 綁定偷偷替換成其他素材組合。
- `verify`、`serialize`、`exportSave` 對 Web 綁定進度必須提供相同匯出選項；未綁定進度明確不能直接轉 Web。
- Web 來源使用原生實際版本指紋，包含專案及核准素材的 MIME/位元組。中立包裝額外綁定提供的語系清冊。**目前 Web 原生存檔的版本指紋不含語系清冊**，因此匯入舊 Web 原生 v2 時無法從該檔案證明當初使用了哪份翻譯；匯入者必須明確提供原始匯出選項。中立檔建立後必須維持該語系選項。閱讀偏好、語系選擇、時間動畫進度、音量等不屬於 Core 敘事狀態，也不在原生路線存檔內。
- v2 只支援原本就具有 v2 玩家直接命令的 Web 專案。獨立播放器可驗證沒有自由互動的普通專案，但需要 v1 Web／圖轉接器時使用原本 v1 工作流；不提供有損自動降版。
- 不支援跨專案、改稿後自動恢復、或自由玩家輸入的窮舉可達性證明。

## 驗證

`node --test tests/checkpoint-v2.test.cjs`：獨立 PlayerCommands 及與 Web HTML 共用的實際可攜執行器逐步重放、完整狀態（RPG、事件、互動、手記、選項）、原生 v2 匯入匯出、錯誤媒體位元組、綁定與拒絕降版。使用合成資料與 1×1 PNG，不讀取真實遊戲素材。並非原生引擎測試。
