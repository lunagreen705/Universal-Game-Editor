# Ren’Py 轉接器｜文字與即時影音

## 相容範圍與輸出方式

Ren’Py 轉接器支援中立劇本、角色、布林／整數／列舉、頁面效果、選項條件與效果、場次／頁面／選項事件。一次性事件旗標以 `uge_fired` 追蹤，透過重新賦值而非修改舊清單，使 Ren’Py 原生回退與存檔可追蹤。順序與核心一致：場次事件→頁效果→頁事件→即時演出→台詞；選項效果→選項事件→目標場次事件。

- `UGERenpy.compile(project)`：原先的 **單一 RPY 文字子集**；若有素材、演出 cue、明定頁時長、資料表等必須拒絕，避免單一腳本缺少檔案及舞台。
- `UGERenpy.neededMedia(project)`：清單列出 `sprite.set` 與 `audio.play` 引用的素材 ID。
- `UGERenpy.preflight(project,{media:[{id,mime,bytes}]})`：驗證全專案、支援範圍、素材及全路線掃描；回傳 `{errors,warnings}`。
- `UGERenpy.buildProject(project,{media:[{id,mime,bytes}]})`：產生可傳給 `UGEPackage.zip(files)` 的隔離專案檔案集合（路徑對應文字或 Uint8Array）。ZIP 解壓到新目錄後以已安裝的 Ren’Py SDK 開啟；SDK、正式美術／正篇、既有遊戲的存檔不隨包。空素材文字專案也可匯出完整隔離 ZIP。
- 輸出自帶最小原生 Start／Next／Back／Save／Load／Choice 介面，提供技術試玩而非正式遊戲 UI。中文正文仍需確認引擎可用字體，若使用自訂字體，須由作者依法提供並另行設定。存檔目錄包含專案 ID 與專案/媒體修訂指紋，降低不同改稿版本存檔互混（不是加密或身份認證）。

### 即時演出子集

| 模組 | 支援語義 | 不支援／限制 |
|---|---|---|
| `sprite.set/remove` | 進頁按作者排序立即新增／取代／移除；slot、layer、角色、role、位置、縮放、透明度保留；同 layer 依 slot 排序。 | 任意時間位移、漸變、預測中的影像像素差異。 |
| `camera.set` | 正規化中心位置及縮放立即套用至各圖層；圖層與鏡頭的邏輯參數跨頁保存。 | 推拉內插與精確像素對齊；原生 fit、像素捨入與裁切可與預覽不同。 |
| `transition` | 只有 `cut`，即時切換，無動畫。 | fade、flash、其他動畫轉場不支援。 |
| `audio.play/stop/volume` | 四條獨立 native channel：bgm、ambience、sfx、voice；播放、停止、循環與即時音量，邏輯狀態跨頁保存。 | 不支援音量內插、定時排程與樣本級同步。原生播放以閱讀互動實時為準，並非 Web 試演的固定毫秒；精準音訊時間需選 Web。 |
| 頁面與事件 | 同時刻 cue 依原陣列順序；每頁狀態用新資料結構保存，演出畫面由保存狀態重建。 | 任一 `at!==0`、正 `durationMs` 或 `page.direction` 明定時長皆拒絕，不默默取消演出。 |

這是靜態／頁入即時的隔離 Ren’Py adapter，未宣稱完成 Web 的動畫時間軸。未支援的 RPG、資料表、額外欄位亦拒絕。原生回退與存讀需維持敘事世界及邏輯舞台；音軌實際時鐘、解碼器與精準 seek 不保證跨引擎等價。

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

- `node --test tests/renpy.test.cjs`：現有一次事件、路線狀態與產碼順序；新增核准素材、即時圖層與鏡頭、cut、原生音軌指令、檔案集合／ZIP、實際 PNG 及 PCM WAV fixture、素材大小／MIME／簽章／遺漏／非核准拒絕、延時與動畫拒絕、修訂存檔隔離。已在本機通過。
- PNG Fixture 為自製 2×2 RGB 圖、WAV 為 2 秒單聲道無聲 PCM（不含任何歌曲）；本機分別用 PIL 與 Python wave 完整讀取確認。
- `python tests/renpy_native.py <sdk-path>`：保留原生敘事事件、選項、回退與存讀 fixture；另建立完整隔離 AV 專案，以其自己生成的 shell 進入頁面，驗證圖片解碼、圖層可見、鏡頭及 native 音軌指令狀態、cut、選項、後頁移除與停止、回退恢復邏輯舞台、存讀。由 SHA256 核對 SDK 的私有 native CI 執行；本地沒有 SDK，新增 AV 原生尚待執行，不能提前宣稱跨平台通過。

參照原生引擎正式 API：[Transform properties](https://renpy.org/doc/html/transform_properties.html)、[Audio](https://renpy.org/doc/html/audio.html)、[Screen Language](https://renpy.org/doc/html/screens.html)、[Automated Testing](https://renpy.org/doc/html/testcases.html)。
