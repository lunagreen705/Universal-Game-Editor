# RenPy Graph AV：獨立視覺狀態圖

本輸出器將既有 RenPy Graph 的精確作者事件、RPG 及敘事互動圖與確定性視覺取樣合併為獨立專案。既有 RenPy、RenPy Graph、Web 匯出器不變，不覆寫正式遊戲。

## API

- `UGERenpyGraphAV.neededMedia(project)`：實際引用的素材 ID。
- `UGERenpyGraphAV.preflight(project,{media:[{id,mime:'image/png',bytes:Uint8Array|ArrayBuffer}]})`：拒絕未核准、缺少、超限、重複、未引用、非允許格式及功能。
- `UGERenpyGraphAV.buildGraph(project,options)`：獨立 `uge-renpy-graph-av` schema 1 及 AV revision 的資料狀態圖。
- `UGERenpyGraphAV.compile(project,options)`：檔名到字串／位元組的對照，含 `game/uge_graph.json`、固定 runtime/shell RPY、`game/uge_media/<id>.png` 與 README。匯出後解壓到新資料夾，須自行使用 RenPy SDK（不包含在輸出內）。

## 支援及限制

- 已核准的靜態 PNG，CRC 和 chunk 長度檢查，圖檔不超過 8 MiB、每邊 8192px、1600 萬個像素（16 Mi pixels），總量 32 MiB。實際圖像解碼由 RenPy SDK 執行；未引用的素材只留作者原清冊，不打包。
- 即時與 50ms 網格的立繪設定／移除、角色圖層與位置、透明度／比例、鏡頭、cut/fade/flash 轉場。取樣來自同一 UGEDirection 邏輯；無 cue 頁面繼承上頁舞台終值。
- 每個圖節點包含可重現的舞台取樣，分支匯合時也保留不同來源舞台，即使 RPG／互動狀態完全相同。24 MiB 狀態圖與 50,000 節點、10,000 步路線上限拒絕不完整匯出。
- 劇本、RPG、敘事互動行為、型別資料表與合法選項沿用已有圖輸出器。沒有作者提供的 Python 表達式或任意執行程式；只有固定引擎程式碼與資料。
- 本版明確**不支援音訊 cue、玩家直接自由指令、非 PNG 素材、資料表素材引用欄位**；依需求用其他輸出器。無法用「只把不支援部分移除」的方式冒充完整輸出。
- 原生舞台以 720×405 窗格放在故事閱讀區，保留狀態／互動／資料表頁籤。50ms 取樣的視覺邏輯確定，但實機牆鐘、畫面 fit、捨入受引擎影響。提前翻頁進入上頁的舞台終值；回退或載入復原路線與舞台資料，未承諾原頁播放的毫秒位置。路線存檔綁定完整來源及圖像位元組版本；不同版本禁止混用。

## 驗收

```sh
node --test tests/renpy-graph-av.test.cjs
python tests/renpy_graph_av_native.py --parity-only
python tests/renpy_graph_av_native.py /path/to/renpy-sdk
```

前兩項已通過：Core RPG 與互動兩分支逐節點相等、每一方向取樣相等、同敘事狀態不同舞台分裂、CRC／MIME／未核准等拒絕、真正輸出 Python 的 route/save/load/rollback parity。第三項執行 RenPy 原生 lint 與畫面／計時器／存讀回退測試；只有實際 SDK 測試通過後才能標記原生驗收。

原生驗收：Ren’Py 8.6.2 Windows/Linux 的 SDK lint、真實視覺狀態圖 UI、路線、定時演出、回退與存讀均通過 [私有 QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454003858)。
