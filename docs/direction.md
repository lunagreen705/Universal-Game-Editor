# P1c｜中立演出時間軸

本文件是通用遊戲編輯器的跨引擎演出契約。此模組不含引擎程式、不連線、無外部相依、無任意腳本執行。採用專案 schema 1 的既有 `page.cues` 陣列，另允許選填 `page.direction={durationMs:…}`。

## 資料結構

所有 cue 共用全專案唯一 `id`、頁面相對時間 `at`（整數毫秒，0～600000）、固定 `type`。頁最多 256 個 cue，同時刻以作者陣列順序處理；不存在隱藏的優先級或任意程式。省略 `page.direction` 時，自動時長為最晚 cue 結束與 1000 ms 的最大值；指定時長不得短於 cue 結束。時間範圍代表設計中的演出測試，不鎖定遊戲的正文閱讀時間。

| 類型 | 其他欄位 | 說明 |
|---|---|---|
| `sprite.set` | `slot`, `asset`, `layer`, `x`, `y`, `scale`, `opacity`, 選填 `character`, `role`, `durationMs` | 新增或取代圖層；同 slot 已存在時可對 x/y/scale/opacity 線性內插；換圖及 layer 即時。 |
| `sprite.remove` | `slot` | 移除圖層及相關內插，不存在則無操作。 |
| `camera.set` | `x`, `y`, `zoom`, 選填 `durationMs` | 視野中心與縮放，連續可中斷的線性內插。 |
| `transition` | `style`（fade/flash/cut）, `color`（六位 hex）, `durationMs` | fade 遮罩透明度 0→1→0，flash 1→0，cut 為立即清除；非 cut 時長 > 0，cut = 0。 |
| `audio.play` | `channel`, `asset`, `loop`（布林）, `volume` | 同軌取代，從播放 0 ms 開始。 |
| `audio.stop` | `channel` | 停止本軌，清除來源及邏輯播放位置。 |
| `audio.volume` | `channel`, `volume`, 選填 `durationMs` | 變更本軌音量，可使用內插；尚未播放仍可設定其邏輯音量。 |

x/y 皆正規化為 0～1，預覽圖層使用底部中點（背景採中心）。scale 0.1～4，camera zoom 0.5～4，opacity/volume 0～1，layer 是 0～99 整數。同 layer 使用 slot 字典序以維持固定的前後景。角色組件以不同 slot 組合，選填 role 取 `background/body/expression/accessory/foreground`；character 選填指向實際角色 ID。音軌為 `bgm/ambience/sfx/voice`，每軌同時一個來源。不宣稱支援多音源混音、視訊、語音辨識或引擎特效。

例：
```json
[
  {"id":"cue_nora","at":0,"type":"sprite.set","slot":"actor","asset":"art_nora","layer":10,"x":0.4,"y":1,"scale":1,"opacity":1,"role":"body","character":"nora"},
  {"id":"cue_zoom","at":300,"type":"camera.set","x":0.4,"y":0.5,"zoom":1.5,"durationMs":900},
  {"id":"cue_bgm","at":0,"type":"audio.play","channel":"bgm","asset":"music_intro","loop":true,"volume":0.5}
]
```
以上為格式示範，需使用專案內實際核准的 ID。

## 驗證、取樣、內插

- `UGEDirection.validate(project)` 回傳 `{errors,warnings}`，與既有專案驗證合併。位置／型別錯誤、未知欄位、ID 重複、錯誤角色／素材、超限時間均拒絕。素材須 `approved`、類型正確，安全的專案相對路徑及白名單副檔名；不允許網址、父路徑、SVG、Windows 保留名、百分號等。
- `initial()` 建立初始空白舞台、置中鏡頭及四個預設音軌。
- `compilePage(project,page,prior=initial())` 要求 page 為 project 中實際頁物件；驗證整個演出專案後回傳 JSON 可序列化的 timeline（排序 cue、初始狀態、時長與 `end` 狀態）。不修改 project 或 prior。
- `sample(timeline,ms)` 以固定規則重新取樣同一 timeline；超過時長的取樣截至末端。前一頁的 `end` 可作為下一頁 prior。取樣結果含圖層、鏡頭、各軌的來源／音量／循環／邏輯耗時、轉場透明度。重疊內插從衝突 cue 當時的值開始，後來設定打斷先前同一目標。第一個新 sprite 直接顯現，只有同 slot 已存在時搬移內插。
- 版控／回退應保存對應頁面或重播實際選擇路徑；不能將任意 JSON 當作已編譯 timeline。敘事路線掃描不模擬圖像或音訊裝置；效果與正文狀態須用不同模組。
- 原生引擎尚未落實這些語義，含 cue 或 direction 設定的專案輸出到不支援的 adapter 必須明示拒絕，不應忽略。

## 本機素材、舞台介面

`auditFileManifest(project, descriptors)` 核對作者明確選擇的清單：`{path,size,type,head?}`，path 為專案根目錄相對路徑，head 選填為檔頭 `Uint8Array`。回傳 `errors,warnings,verified,headerVerified`。圖片支援 PNG/JPEG/WebP/GIF/AVIF；音訊支援 WAV/OGG/MP3/M4A/FLAC。檔案要存在、非空、MIME 相符（空白或 binary MIME 記警告）、無大小寫衝突；檔頭存在時核對對應格式簽章。檔頭只是最小識別，不等於完整解碼、內容雜湊或原生相容。未核准或非媒體清冊項目不查檔。

HTML 必須依序載入 catalog.js、direction.js、direction-ui.js（其餘核心模組順序依 app 所需）。
`UGEDirectionUI.mount(container,{project,page,onChange,prior})` 掛載單頁面板。container 應保持相同 DOM 元素、page 直接來自 project；onChange 由主工作台保存並重新 render，選填 prior 為前頁結束狀態。提供 cue 預設建立、JSON 逐項編輯、同刻時序調整、刪除、預覽拖拉。可選本機**專案根目錄**，以相對路徑、大小、MIME 與 32 bytes 檔頭核對，核對通過之媒體以瀏覽器 blob 來源顯示。從不直接把清冊 path 丟給網路或任意讀檔；未選檔時以占位圖層表示位置。可手動載入本機音檔試聽，不會自動播放。選擇的檔案留在該編輯器會話內、未嵌入 JSON。卸載或換專案撤銷 object URL。

瀏覽器試演仍是分鏡參考，不保證任何平台的字型、圖層混色、真正解碼與聲畫同步；各引擎輸出轉接需獨立實測。

## 驗收記錄

- Node：`node --test tests/direction.test.cjs`，核對 cue 固定順序、角色與圖層、鏡頭／立繪／音量內插、中斷與跨頁狀態、轉場、錯誤拒絕、安全檔案路徑及本機檔頭；通過。
- 離線 Chromium：在獨立 widget fixture 操作新建立繪及鏡頭 cue、JSON 改參數、拖拉時間取樣、選取含真實 PNG 的本機資料夾、檔頭核對、blob 預覽、卸載及刪除；通過。整體工作台整合與各引擎原生驗收由總整合測試另記。
