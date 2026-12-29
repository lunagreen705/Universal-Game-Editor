# 敘事影音演出播放與回放

P1c 的作者時間軸是資料來源；本播放模組以同一個確定性 runtime 真正跟隨試讀進入頁面、回退、播放、暫停及時間取樣。沒有引擎 SDK、網路或任意腳本。

## 主試讀流程

先載入 catalog.js → direction.js → direction-player.js；Node 可 require direction-player.js。劇情仍由 story core 及事件模組主導，影音僅跟著實際選擇的頁面路徑。

```js
const D = UGEDirectionPlayer;
let direction = D.enter(project, D.create(project), actualEntryPage);
const player = D.mount(document.getElementById("narrative-stage"), {
  project, session: direction, autoPlay: true,
  onChange: value => { direction = value; },
  showFileControls: false // 若主工作台提供統一素材資料夾控制
});
// 與敘事狀態一同存入本頁歷史
const stageSnapshot = D.snapshot(direction);
// C.next 結果進入實際新頁：先確定其 id，不重複進入同頁
direction = D.enter(project, direction, actualNextPageId);
player.setSession(direction, {autoplay: true});
// 回退時將敘事快照與影音快照一同恢復，再顯示但不自動重播
direction = D.restore(project, stageSnapshot);
player.setSession(direction, {autoplay: false});
```

- `create(project)` 建立純資料 session，驗證演出、專案與頁 ID。
- `enter(project,session,actualPageOrId)` 納入實際頁 ID 並開始於 0ms；重進同一頁表示真的重播新一次，而非因 UI 重畫又進入一次。為使遊戲狀態獨立於玩家閱讀速度，進入下一頁時**承接上一頁設計末端狀態**，即使玩家跳過其動畫。選項或結束畫面可先 `finish(session)` 凍結上一頁末端，但非任意新頁。
- `seek(session,ms)` 回傳時間改動後的新 session（截至末端），`sample(session)` 回傳舞台、鏡頭、各音軌、遮罩狀態，`finish(session)` 取最後的時間。
- `snapshot(session)` 回傳 JSON 可搬移的輕量產物：專案/版本、演出相關資料 drift stamp、頁 ID 路徑（最多 4096）、目前時間。沒有本機檔案、Blob URL、任意執行狀態或編譯後內容。
- `restore(project,snapshot)` 先核對與本專案相符，再用實際頁重新編譯、重播先前路徑末端與當前時間。格式、頁數、時間超界或演出定義變更會拒絕。drift stamp 是改動偵測而非密碼學安全簽章。敘事選擇與變數相容性仍須由敘事核心檢查；演出路線不代表遊戲授權路線。
- `direction.js` 提供固定源碼且無外部閉包的 `portableRuntime() -> {initial,compile,sample}`；`compile(page,prior)` 僅接受 adapter 事先驗證的頁。正常作者 API `compilePage(project,page,prior)` 先驗證，再使用同一 runtime；為靜態 HTML adapter 可嵌入這個固定函數原始碼，不依賴網路、eval 或遊戲資料作程式碼。

## 舞台播放介面

`mount(container,{project,session,onChange,autoPlay,showFileControls})` 使用穩定容器。成功回傳 controller：`getSession()`、`setSession(next,{autoplay})`、`play()`、`pause()`、`seek(ms)`、`setFiles(entries)`、`destroy()`。同一 DOM 容器及同一 project 物件的再次 mount 保留媒體資源及音訊開關，只更新 callback 與 session；新的專案物件則撤銷舊資源。onChange 回報即時純 session，主工作台可更新變數，不必每幀重畫整個工作台。

使用 requestAnimationFrame 真實推進設計時間；拖曳時間及跳頁、重播與快照恢復會同步可見圖層和音軌。暫停與頁面演出末端停止音訊時間，避免玩家任意閱讀停留造成非確定狀態；這是離線試讀規則，不是完整遊戲長時間 BGM 規劃。音軌依已驗證 cue 設置來源、循環、音量及邏輯播放位置；以媒體時長計算循環位置並校正大於 250ms 的漂移。其聲畫精度不是專業音訊排程保證。瀏覽器禁自動播放或格式解碼失敗時，顯示狀態，仍可正常閱讀和試演。

媒體只由作者明確挑選專案根資料夾，或主工作台提供已挑選的 `[{path:"相對路徑",file:File|Blob}]` 給 async `controller.setFiles(entries)`（不接受 URL／任意路徑）。例如：

```js
const entries = [...folderInput.files]
 .filter(f => f.webkitRelativePath.includes("/"))
 .map(f => ({path:f.webkitRelativePath.slice(f.webkitRelativePath.indexOf("/")+1),file:f}));
const report = await player.setFiles(entries);
```

使用共用的路徑、清冊核准狀態、存在性、大小、MIME、前 32 bytes 檔頭驗證；通過檔頭核對的本機媒體才以 blob URL 顯示／播放。未選擇或未核准的素材只以占位圖層或提示表示，絕不利用清冊路徑抓取網站。音訊必須操作者手動啟用、點播放，並受瀏覽器及 OS 的支援限制；切換頁面和回退仍保留會話選取素材。卸載／換專案／destroy 暫停音訊並撤銷 blob URL，快照不會記錄或洩漏本機檔案內容。

## 驗收

- `node --test tests/direction-player.test.cjs`：純 session、立即跳頁仍承接末端、精準 rollback、資料變更／錯誤頁／超長路徑拒絕、固定獨立 source runtime 與作者 runtime 逐樣本對照，通過。
- `python tests/direction_player_browser.py`：真實離線 Chromium、合成一像素 PNG 與一秒無聲 PCM WAV、頭部核對及實際解碼、手動授權音訊後播放、暫停、拖曳、跨頁末端接續、快照回退、跨頁保存媒體選取、統一選檔介面及卸載、無 HTTP 請求，通過。
- 此模組不是 Ren’Py/Godot/Unity/Unreal SDK 實跑測試；各平台輸出需獨立完成。專業音訊混音、編碼相容、背景 BGM 跨停留實時延續、完整素材內容雜湊驗證留待後續規格。
