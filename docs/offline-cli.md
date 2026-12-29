# 離線 CLI 匯出與環境檢查

這兩個工具用來在不開工作台、不安裝額外套件的情況下，將已儲存的 UGE 中立專案 JSON 轉換成可審查的匯出成果。CLI 不連外、下載、安裝或執行遊戲引擎，不改寫來源 JSON、素材或工作台倉庫。

## 匯出

需要本機 Node.js 18+（以專案測試環境 Node 24 驗證）。

```sh
node tools/export.cjs --help
node tools/export.cjs --engine web --project /games/source/project.json --output /exports/game.html
node tools/export.cjs --engine renpy --project /games/source/project.json --media-root /games/source/assets-root --output /exports/game-renpy.zip
node tools/export.cjs --engine godot --project /games/source/project.json --output /exports/game-godot.zip
node tools/export.cjs --engine godot-av --project /games/source/project.json --media-root /games/source/assets-root --output /exports/game-godot-av.zip
node tools/export.cjs --engine unity --project /games/source/project.json --output /exports/game-unity.zip
node tools/export.cjs --engine unreal --project /games/source/project.json --output /exports/game-unreal.zip
```

Windows PowerShell 範例：

```powershell
node .\tools\export.cjs --engine web --project "C:\Games\MyProject\project.json" --media-root "C:\Games\MyProject\MediaRoot" --output "C:\Exports\game.html"
```

- 三個必要參數：`--engine`、`--project`、`--output`。支援 web（單檔 HTML）、renpy、godot、godot-av、unity、unreal（各自的專案 ZIP，並非原生執行檔）。其中 godot-av 是明確選用的 Godot 4.8 靜態音畫輸出（不是自動切換引擎模式）。任一未支援的資料語義、事件或演出，由該轉接器拒絕輸出。
- 來源為已存在、合法 UTF-8 的中立 JSON，大小上限 20 MiB。輸出目錄必須事先存在；CLI 不建立額外目錄。Web 使用 `.html`，其他引擎使用 `.zip`。
- 匯出前執行相同轉接器的預檢，有錯誤拒絕；無錯誤才建立檔案。成功後 stdout 為 JSON 報告，包含引擎、實際檔案路徑、大小、素材數量和所有 warnings（例如內容可見性、未抵達場次或未驗證的動態能力）。請閱讀 warnings。執行碼 0 表示實際已寫入匯出成果，非引擎建置成功；非 0 表示失敗。

## 明確的素材根目錄

僅 Web、Ren’Py 和明確指定的 Godot AV 接受 `--media-root`。如專案含 `sprite.set` 或 `audio.play` 等引用核准素材的演出 cue，必須自行指定該根目錄，不能從 JSON 位置推猜。

例如清冊路徑 `images/intro.png` 時，檔案必須位於 `<media-root>/images/intro.png` 下，且核准狀態、素材種類、副檔名、檔頭與轉接器能力一致。

- 只按實際引用 ID 讀取核准影音素材，不掃描根目錄、不讀取其餘清冊內容、不搜尋其他磁碟或網路。
- 以相對路徑、安全媒體檔名、實體路徑、一般檔案及無符號連結／junction 的逐層檢查防止越界。可以明確指定一個指向本機資料夾的根路徑；其實體根目錄是讀取邊界。
- 每圖 8 MiB、每音訊 16 MiB、總計 32 MiB。檔案型別依白名單副檔名判定，由檔頭及轉接器再次核對。這不是完整影音解碼驗證；編碼可播放性仍以實際目標引擎為準。一般 Godot（非 AV 模式）、Unity、Unreal 當前轉接器不接受這個參數，不會偷偷丟棄實檔。
- 檢查開啟後檔案型別、大小、實體路徑與檔案身分；遇到讀取中可識別的變動則拒絕。CLI 假定作者掌控本機資料，不能取代對惡意且並行修改檔案系統的強制隔離沙箱。

### Godot AV 靜態音畫模式

使用 `--engine godot-av` 明確啟用原生 Godot 4.8 的靜態舞台與循環音訊；只打包其轉接器支援的音畫能力：

- PNG／JPEG／靜態 WebP 圖片：每邊不超過 8192 像素，面積不超過 16 Mi 像素；16-bit 整數 PCM WAV（單聲道／雙聲道、8–192 kHz）循環音軌。檔頭之外再核對圖片尺寸／靜態格式及 WAV chunk 結構。
- 演出 cue 必須在進頁時立即執行（`at:0`、無時長或 0），轉場僅支援 cut，音軌必須 `loop:true`；延遲、內插、漸變、明定頁演出時長、單次音效及不支援的影音格式明確拒絕。需要這些效果時可選擇相容的 Web 轉接器。
- 轉接器將核准素材實檔置入 ZIP 中的 `uge_media/`，並輸出舞台狀態圖，存讀與回退恢復邏輯舞台／循環來源。音訊從頭重播，不承諾精準音訊時間 seek。完整能力及原生驗收說明見 [Godot AV 文件](godot-av.md)。CLI 產物本身沒有啟動 Godot。

## 保護輸出目的地

請建立與來源、素材及 UGE 倉庫分離的輸出資料夾，再指定一個**尚不存在**的檔名。輸出不得位於來源 JSON 的上層目錄（專案目錄）、指定素材根目錄、或 UGE 原始碼倉庫內，並同時比較使用者路徑與實體路徑，額外保守核對大小寫（包含 Unicode 正規化）。即使目的地透過其他資料夾的符號連結指向這些區域也拒絕。路徑已存在、同名舊檔或懸空符號連結都拒絕，不覆寫。

產出完成建立單一檔案，以 exclusive create (`wx`) 保護目的地。一般寫入錯誤會嘗試刪除確認身分相同的本次未完整成果，而不刪除其他檔案；強制中止或突發斷電可能留下部分檔案，重試請選擇另一個新檔名或先由作者自行清理。輸出上限 100 MiB。

## Doctor：已提供或 PATH 工具檢查

```sh
python tools/doctor.py
python tools/doctor.py --probe-node-version
python tools/doctor.py --godot /path/to/godot --renpy /path/to/renpy.sh
python tools/doctor.py --unity /path/to/Unity --unreal /path/to/UnrealEditor
```

報告執行中的 Python 版本與路徑，檢查 PATH 上的 Node、Godot、Ren’Py、Unity、Unreal，或者作者透過 `--node`、`--godot`、`--renpy`、`--unity`、`--unreal` 明確指定的可執行檔路徑。不追查其他資料夾，不讀取授權憑證。（部分 SDK 在 PATH 外安裝，未找到不等於未安裝。）

預設只看檔案類型、實體位置與可執行特徵，**不啟動任何引擎或外部程序**。明確使用 `--probe-node-version` 時才對實際檔名為 node/node.exe 的 Node 執行 `--version`（不經 shell、4 秒上限），檢查是否達 Node 18。Doctor 結果中的 `executable_found` 只是發現一個可執行檔，不代表能開啟授權、相容版本、原生編譯或正式遊戲已測試。缺少 PATH 上的可選工具仍回傳完整報告；明確指定無效路徑回傳非 0。

## 測試

```sh
node --test tests/cli-export.test.cjs
python tools/doctor.py --probe-node-version
```

CLI 測試以真正的 Node 子程序在臨時獨立來源、素材與輸出資料夾建立 Web HTML 及五種 ZIP（含 Godot AV），核對 ZIP 檔案項目、內嵌 PNG／PCM WAV 位元組及 Godot AV 舞台圖；拒絕不支援格式、延遲 cue、單次音軌和錯誤 PCM 結構、來源保持原樣、拒絕覆寫、無效 JSON、大小、路徑、媒體檔頭、符號連結／junction 越界，以及 Doctor 不啟動模擬的引擎。Windows 無符號連結權限或 Node 測試環境沒有 Python 時，相應子案例明確跳過；其他項目不受影響。此測試只確認 CLI 產物與保護措施，不啟動 Unity／Unreal 等引擎，也不冒充原生編譯驗收。

0.10：另可使用 `--engine renpy-graph` 產生獨立無影音 RPG／敘事互動／型別資料表狀態圖 ZIP，不需 --media-root。原 Ren’Py 影音輸出維持獨立。

0.11：另可使用 `--engine godot-timed`，支援 50ms 取樣視覺演出及即時循環 PCM WAV，媒體參數同 Godot AV。

0.12：新增 `--engine godot-timed-audio` 及 `--engine renpy-graph-av`；使用各自獨立能力合約及核准素材根目錄。Ren’Py Graph AV 僅支援 PNG 視覺，Godot 音訊僅限合約 PCM。

0.13 新增 `--engine godot-reader`（既有定時音畫加上原生閱讀器）及 `--engine renpy-graph-av-audio`（PNG 與即時 PCM WAV）。明確核准素材、輸出檔保護與各格式上限保持不變。
