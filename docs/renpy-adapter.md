# Ren’Py 轉接器｜原生文字、即時影音與定時視覺

## 相容範圍與輸出方式

Ren’Py 轉接器支援中立劇本、角色、布林／整數／列舉、頁面效果、選項條件與效果、場次／頁面／選項事件。一次性事件旗標以 `uge_fired` 追蹤，透過重新賦值而非修改舊清單，使 Ren’Py 原生回退與存檔可追蹤。順序與核心一致：場次事件→頁效果→頁事件→演出→台詞；選項效果→選項事件→目標場次事件。

- `UGERenpy.compile(project)`：原先的 **單一 RPY 文字子集**；若有素材、演出 cue、明定頁時長、資料表等必須拒絕，避免單一腳本缺少檔案及舞台。
- `UGERenpy.neededMedia(project)`：清單列出 `sprite.set` 與 `audio.play` 引用的素材 ID。
- `UGERenpy.preflight(project,{media:[{id,mime,bytes}]})`：驗證全專案、支援範圍、素材及全路線掃描；回傳 `{errors,warnings}`。
- `UGERenpy.buildProject(project,{media:[{id,mime,bytes}]})`：產生可傳給 `UGEPackage.zip(files)` 的隔離專案檔案集合（路徑對應文字或 Uint8Array）。ZIP 解壓到新目錄後以已安裝的 Ren’Py SDK 開啟；SDK、正式美術／正篇、既有遊戲的存檔不隨包。空素材文字專案也可匯出完整隔離 ZIP。
- 輸出自帶最小原生 Start／Next／Back／Save／Load／Choice 介面，提供技術試玩而非正式遊戲 UI。中文正文仍需確認引擎可用字體，若使用自訂字體，須由作者依法提供並另行設定。存檔目錄包含專案 ID 與 adapter 版本、專案/媒體修訂指紋，降低不同改稿及生成器版本存檔互混（不是加密或身份認證）。

### 即時與定時視覺子集

| 模組 | 支援語義 | 不支援／限制 |
|---|---|---|
| `sprite.set/remove` | 進頁立即或在指定時刻新增／取代／移除；slot、layer、角色、role、正規化位置、縮放、透明度保留；同 layer 依 slot 排序。同 slot 已存在時可線性內插；新 slot 直接出現。 | 像素與圖像解碼精度依原生引擎。 |
| `camera.set` | 正規化中心位置、縮放立即設定或線性內插；重疊內插以當前值開始並打斷舊目標。圖層與鏡頭邏輯參數跨頁保存。 | 原生 fit、像素捨入與裁切可與預覽不同。 |
| `transition` | `cut` 立即，`fade` 遮罩 0→1→0、`flash` 1→0；顏色／遮罩／時長按共用取樣語義。 | 未知轉場不支援；遮罩只蓋住舞台，不蓋台詞 UI。 |
| `audio.play/stop/volume` | 四條獨立 native channel：bgm、ambience、sfx、voice；進頁時間 0 的播放、停止、循環與即時音量，邏輯狀態跨頁保存。 | 非零音軌 at 或正音量內插時長**明確拒絕**。原生音訊以閱讀互動實時為準，並非 Web 試演的固定毫秒；精準聲畫同步請選 Web。 |
| 頁面與事件 | 同時刻 cue 依原陣列順序；允許明定頁時長；時間軸邏輯取樣及存讀為 50ms step。每頁結束／玩家提前繼續均承接設計末端，避免閱讀速度改變後頁舞台。 | 視覺 cue 的 at、durationMs 及明定頁時長均須為 50ms 的整數倍；非網格值拒絕，不偷偷四捨五入。原生 timer 真實播放速度受實機渲染與交互影響，不保證毫秒級牆鐘或音訊同步。 |

#### 邏輯取樣、回退與錄存

定時視覺以獨立純 Python sampler 轉譯共用 JS runtime 的取樣語義。每次取樣都用上一頁末端狀態、按固定順序的 cue 及邏輯毫秒重建舞台；不得修改 prior 或作者資料。頁面進入後，台詞與舞台一起呈現，原生畫面 timer 以 0.05 秒嘗試推進 50 個邏輯毫秒，達到 authored end 即停止。所有視覺內插、替換、轉場與重疊中止均按邏輯時鐘求值。介面被原生 modal 遮住時 timer 暫停；低效能裝置可能比 authored wall time 慢，此模式不稱為 sample-accurate。跨頁進入、選項及提前下一頁前先凍結當頁 authored end。

定時頁的 timeline、cursor、舞台狀態全是 Ren’Py 可回退的資料，先調用原生 `retain_after_load()` 再進入正文交互，以保存當下演出進度。存檔恢復應從保存的邏輯游標繼續，而不是任意追趕 OS 時鐘；原生 rollback 回到互動 checkpoint（選單為上一頁的 authored endpoint；回到頁面會依原生頁開始狀態重播），這與 Web 的「按下返回時恢復歷史精確毫秒」不同。原生不是逐幀回退工具。不得對原生音軌時間/解碼器位置承諾 Web 等同。

未支援的 RPG、資料表、額外欄位亦拒絕。若需要 1ms 級邏輯排程、音量內插、聲畫鎖時，改用 Web 轉接器。此 adapter 定時視覺目前仍需 native CI 驗收，不能提前宣稱 SDK 跨平台成功。

### 核准素材

作者需明確選擇本機素材檔實際 bytes（Uint8Array／ArrayBuffer），不接受 URL 或從清冊路徑自動下載。僅打包 cue 引用且標記 approved 的素材，嚴格核對專案相對路徑、安全 ID、副檔名、MIME 與 64 bytes 內檔頭；圖片 PNG/JPEG/WebP 單檔 ≤8 MiB；音訊 WAV/OGG/MP3 單檔 ≤16 MiB；合計 ≤32 MiB。未引用、重複供應、格式不合與未核准一律拒絕；未引用清冊本身可保留並以警告告知不打包。檔頭不是完整解碼保證。

轉接器自主建立固定輸出路徑 `game/uge_media/<asset-id>.<ext>` 並複製實際位元組；不使用輸入路徑當輸出檔名，不允許相對路徑逃逸。ZIP 不採用作者任意來源程式碼。輸出例：
```
game/generated.rpy
game/uge_direction.rpy
game/uge_shell.rpy
game/uge_media/actor.png
game/uge_media/theme.ogg
README.txt
```

## 驗收

- `node --test tests/renpy.test.cjs`：一次事件、路線狀態及產碼順序；核准素材、即時圖層／鏡頭／cut、原生音軌、檔案集合／ZIP、PNG 與 PCM WAV fixture、素材拒絕、修訂存檔隔離、定時視覺合約、非法 50ms 網格值和 timed audio 拒絕。本機通過。
- `python tests/renpy_native.py --parity-only`：直接執行生成 RPY 中的純 Python sampler（僅替換原生音軌 API 為無副作用 stub），以共享 JS runtime 生成的 52 個對照樣本驗證圖層、鏡頭、內插中斷、同時刻順位、fade／flash／cut、跨頁與尾端取樣；驗證 prior/cues 未變動。本機通過。
- PNG Fixture 為自製 2×2 RGB 圖、WAV 為 2 秒單聲道無聲 PCM（不含歌曲）；本機 PIL 與 Python wave 完整讀取已確認。
- `python tests/renpy_native.py <sdk-path>`：保留已於 0.6 通過 Windows/Linux 的原生敘事事件及即時影音測試；另生成定時 visual fixture，檢查舞台定時更新、遮罩、mid-page Save/Load 游標、終點與提早 Next、選單、回退及跨頁邏輯舞台。定時視覺新增 fixture 已通過 SHA256 核對 SDK 的 [Windows/Linux 私有原生 QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52449219370)；本地沒有 SDK，原生證據來自該遠端雙平台實際測試。

原生引擎正式 API：[Transform properties](https://renpy.org/doc/html/transform_properties.html)、[Audio](https://renpy.org/doc/html/audio.html)、[Screen Language](https://renpy.org/doc/html/screens.html)、[Save/load and rollback](https://renpy.org/doc/html/save_load_rollback.html)、[Automated Testing](https://renpy.org/doc/html/testcases.html)。
