# Godot 4.8 靜態影音轉接器（獨立模組）

此模組擴充既有 Godot 敘事轉接器，而不修改其原本的劇本／事件／RPG 及唯讀資料表核心。產出隔離可執行 Godot 專案，需作者本機 Godot 4.8；不含 SDK 或既有兩款遊戲內容。

## 輸出與合約

- `UGEGodotAV.preflight(project,{media:[{id,mime,bytes}]})`：核心格式、素材、支援範圍、路線預檢。
- `UGEGodotAV.neededMedia(project)`：所有演出引用的素材 ID（固定順序）。
- `UGEGodotAV.compile(project,{media})`：回傳隔離 Godot 專案檔案 map，傳給 `UGEPackage.zip(files)` 即可。既有基礎 `main.gd`、`runtime.gd` 不改；新增 `av_main.gd` 繼承原 UI，切換到新入口、將舞台狀態及素材描述加入 `story.json`，將 URL-safe canonical 媒體檔放入 `uge_media/<asset-id>.<ext>`。
- `UGEGodotAV.buildGraph(project,{media})`：可檢閱擴展的全部資料節點、媒體描述、邊及舞台快照。圖中無可執行的作者程式碼。

預檢接受：
- `at=0` 且 `durationMs` 不存在或為零的 sprite.set/remove、camera.set、transition cut；角色組件、正規化錨點、圖層、縮放、透明度、鏡頭及同時刻 cue 原順序延續。以 16:9 舞台保留常用作者預覽的相對位置，實際影像像素捨入及引擎顯示精度可能不同。
- `audio.play` 循環 true、`audio.stop`、`audio.volume`，均限立即執行。四個獨立 Godot AudioStreamPlayer，16-bit 整數 PCM WAV 完整循環；每次前進真的進入一頁時，重新執行該頁音軌指令（含同檔重播），而非每次畫面重畫重播。
- 既有 Godot 核心支援的劇本、型別狀態、一次事件、RPG 交易／RNG、唯讀型別資料表，透過基礎 adapter 驗證和生成，不另創規則語義。

拒絕：
- 任一明定頁演出時間、非零 at／durationMs、動畫 fade／flash、單次音效／不循環音軌、非 16-bit PCM WAV 音檔；不同時間軸請使用 Web 或支援相應子集的轉接器。不要將 unsupported 功能自行靜默降級。
- 素材引用型資料欄（base adapter 無對應資料表到資產庫的原生連接）、未知字段及既有基礎 adapter 不能實現的功能。
- 不支援原生單次音軌還原精準讀取點。循環音軌按 Godot 播放實時走；返回／讀檔／重啟依快照恢復邏輯來源、循環、音量，從音檔開頭播放。音檔未提供、解碼失敗會明確報錯，不保證樣本級 seek 或從 Web 毫秒音頻游標無縫接續。

## 舞台與可攜路線

引用素材清冊先以完整原專案驗證；由原 Godot adapter 將僅抽掉 AV 資料的專案編譯為完整敘事／事件／RPG 圖。對其可達節點進一步擴展成：

```text
(base story node ID, canonical projected stage)
```

進入一個實際台詞頁時，使用中立 UGE direction runtime 編譯即時 cue；只保留邏輯舞台（圖層、鏡頭、音軌來源/音量/loop、cut），排除不等於 Godot 實時播放位置的 elapsedMs。選項、繼續、結束節點不會重複進頁 cue。兩條路徑匯入同一劇情狀態但不同圖層或音軌時，維持不同擴展 node；因此原生存檔仍可保存實際路徑，且同一循環音樂不會使圖因無限累計 elapsedMs 耗盡。輪播、重進頁面重播的音軌指令另外記錄在擴展 node。擴展最大 50,000 節點、24 MiB，超限拒絕不完整輸出。

Godot 原生用既有 runtime 的 adjacency 驗證存檔、回退與重啟；畫面由當前 node 的舞台資料渲染。同層依 slot 順序，背景 cover、一般圖層 contain 並向底部對齊，expression 角色組件使用比 body 小的盒型，鏡頭用共同的 normalized center 與 zoom 公式。每個 slot 用裁切控制項配真實 TextureRect；舞台本身 clip 且保持 16:9 比例。前進執行音軌命令，回退／讀檔重建目前舞台音軌，結局停止實際音訊播放。

存檔 fingerprint 納入 adapter 版本、原專案 canonical 資料與實際媒體位元組；任何素材內容或演出改動不能默默沿用基礎版或早期材質存檔。這是版本防混用，不是密碼學驗證。

## 實際素材合約

只接受作者明確傳入的核准 `{id,mime,bytes}`；不自動讀清冊路徑、下載遠端資源或攜帶其他專案私人素材。不打包未使用的清冊項目（警告）；重複、未引用、未核准、缺檔、格式不符的供應位元組全部拒絕。
- PNG/JPEG/靜態 WebP：核對簽章、讀取尺寸、限制 ≤8192每邊且 ≤16M pixels、單檔 8 MiB；PNG 拒絕 APNG chunk、WebP 拒絕 ANIM/ANMF。實際載入時用 Godot Image API 解碼，尺寸與預檢不一致則報錯。
- 16-bit integer PCM WAV，mono/stereo、8k～192kHz、完整 RIFF/chunk 範圍、對齊的 data、合法 byte rate 及非空 sample frame；單檔 16 MiB。原生 `AudioStreamWAV.load_from_file` 確認實際解碼及 sample rate、channels、length 後設定完整檔循環。
- 總素材 ≤32 MiB；ZIP 由共用安全 ZIP32 打包器另行檢查路徑及大小。素材實物檢查不是作者授權判定或內容安全掃描；approved 是作者的清冊標記，且需實際供應檔案。

## 驗收

- `node --test tests/godot-av.test.cjs`：全部擴展 node 敘事位置與 core 對應、left/right merge 舞台區別、跨頁方向 runtime 對照、循環有限狀態、原 base runtime/UI 保留、資料表、媒體位元組 ZIP、修訂變更，及非核准／缺件／簽章／尺寸／PCM 格式／動畫／時序拒絕。本機通過。
- `python tests/godot_av_native.py`（`GODOT` 可指定執行檔）：已在本機 **Godot 4.8.stable.official.6b1d9928d** 真實執行生成的 main.tscn，PNG/JPEG/WebP 真解碼並掛載 TextureRect、WAV 真解碼與播放／完整循環、16:9 舞台、normalized 錨點、camera、透明度、音量、左右分支及合流乃至結局；實際原生回退、重啟、存檔、載入、偽造路線拒絕皆通過。測試媒體為自製色塊與無聲 PCM，不含歌曲。原版 native 軌道退出時明確停止和釋放；探索中強制 `--quit-after` 在 loop 發聲期間退出可能產生 Godot 內部播放物件警告，正式 QA 改為實際場景正常清理再退出，測試無警告。
- 尚未執行此新模組的遠端 Windows/Linux CI 或跨平台原生發布打包；此驗收不等於完整版 Godot 遊戲引擎輸出。

原生 API 參照：[Godot 4.8 AspectRatioContainer](https://docs.godotengine.org/en/4.8/classes/class_aspectratiocontainer.html)、[TextureRect](https://docs.godotengine.org/en/4.8/classes/class_texturerect.html)、[AudioStreamWAV](https://docs.godotengine.org/en/4.8/classes/class_audiostreamwav.html)。
