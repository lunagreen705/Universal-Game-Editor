# 擴充狀態圖進度橋接

`checkpoint-graph.js` 支援既有中立 v1 作者路線與六個獨立輸出轉接器的文字路線存檔；舊版 `checkpoint.js` API 不變。

| engine | 實際原生文字格式 | 原始匯出圖 |
|---|---|---|
| `godot-timed` | `uge-godot-save` | `story.json` |
| `godot-timed-audio` | 同上 | `story.json` |
| `godot-reader` | 同上（reader 專屬修訂） | `story.json` |
| `renpy-graph` | `uge-renpy-route` | `game/uge_graph.json` |
| `renpy-graph-av` | 同上 | `game/uge_graph.json` |
| `renpy-graph-av-audio` | 同上（文字 JSON slot） | `game/uge_graph.json` |

兩種格式都有 `schema:1`、`projectId`、`revision`、`route`，路線為含入口的節點 ID 陣列。**RenPy 對接的是匯出程式內 `uge_graph_save_text` / `uge_graph_restore_text` 助手的文字 API，不是 RenPy 二進位／pickle 或一般遊戲存檔，純 Graph／Graph AV 不宣稱原生畫面提供文字檔匯入匯出按鈕。RenPy Graph AV Audio 的 Save／Load 使用實際單一有界文字 slot `uge-audio-route-slot.json`，本橋接輸出的就是其文字格式。**

## 程式介面

```js
const B = require('./src/checkpoint-graph.js'); // browser: UGECheckpointGraph
const engine = 'godot-timed-audio';
const mediaOptions = {media: approvedMediaBytes};
const source = B.importSave(project, saveText, {
  engine, mediaOptions, sourceGraph: originalExportedStoryJson
});
// source: {source, checkpoint}；checkpoint 是既有中立 v1 資料
const targetSave = B.exportSave(project, source.checkpoint, engine, {mediaOptions});
```

- 媒體引擎必須傳入實際核准素材，無素材時仍須明確傳入 `mediaOptions:{}`。純 RenPy Graph 不接受素材資料。
- 匯入建議提供原始匯出的 JSON 文字 `sourceGraph`；只在已確知生成器版本與素材一致時改用 `currentGraph:true`。若兩者都提供，原始圖仍必須完全一致。
- 呼叫所選實際轉接器重建狀態圖（包含完整媒體位元組導出的修訂、舞台繼承、時間影格、音訊命令和節點順序），逐節點比較完整 Core 敘事狀態，包括 RPG、互動及事件。原始狀態圖所有 JSON 欄位均須一致；不根據相似場景推測舊 ID。
- 路線節點格式不記錄選項 ID。若多個選項通往同一節點，匯入、匯出都拒絕，避免不能完整還原的有損轉換。
- 拒絕重複 JSON 欄位、錯誤版本、媒體不符、非相鄰節點、超限及不支援引擎。最多 1 MiB 原生存檔文字、24 MiB 圖檔、10,000 個含入口節點。
- 中立 v1 是作者敘事路線，**不保存來源媒體綁定或原生牆鐘進度**。目標引擎的媒體選項由作者明確提供並驗證；不能由中立路線反推來源素材。換引擎不能自動補足不支援的音訊或視覺功能，實際轉接器會拒絕。
- 不支援動態玩家命令或 v2 降版；使用 checkpoint-v2 的 Web 或獨立播放器工作流。
- 修訂為相容性校驗，不是密碼簽章、加密或防作弊。

## 驗證

`node --test tests/checkpoint-graph.test.cjs` 使用合成 PNG、靜音 PCM WAV，驗證六引擎實際產出的圖、原生 JSON 存檔形狀、CPU Python 執行真實 RenPy 文字存檔及 AV Audio 原子 JSON slot 助手（stub 資源讀檔與暫存 savedir，不執行 SDK），完整狀態／選項回放、跨視覺引擎路線、音訊延遲命令與媒體變更、重複欄位、跳步、歧義路線及動態指令拒絕。這組測試不聲稱在 Godot／RenPy 原生 SDK 內重新執行引擎畫面。
