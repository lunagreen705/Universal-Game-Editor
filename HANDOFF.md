# 開發交接

- 版本：0.8.0
- 本版：通用敘事留痕、證物/查詢紀錄/筆記與作者預寫語氣差分；事件/選項條件與完整 RPG/互動交易回退，Web 由共享工廠執行；獨立可及性讀者預覽（字速、手動/自動/跳已讀、回顧、存讀、偏好）及語系欄位擴充；立繪本機 alpha／腳底像素技術對照；五引擎 CLI 安全輸出與 Doctor；工作區焦點導覽；Ren’Py 即時及 50ms 邏輯時間定時視覺（音訊仍限即時）。
- 驗收：0.7 [整庫三平台及 Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52449178057) 全通過；Ren’Py 定時視覺支援於 [獨立 QA Windows/Linux](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52449219370) 全通過，另有 52 個生成 Python 與共享 JS 取樣對照。0.8 隔離版 31 個 Node 測試、12 套真實離線 Chromium、Python ZIP 核對、52 個 Python/JS 取樣與原生 Godot 4.8 headless 通過；遠端整庫待驗。
- 限制：互動探索目前透過作者宣告事件與 choice；獨立查詢試驗場不會改正式進度。Web 玩家只顯示已取得資訊，單檔完整資料不等於加密保密。讀者預覽非各成品引擎正式 UI。Unity/Unreal Editor 尚未編譯/原生驗收；其他引擎仍有明確能力邊界。Venus 完整動態語義與正式移植待完成。
- 下一步：0.8 CI；Godot 靜態影音擴充與實際原生，跨引擎敘事互動能力，公開/私人發行前依平台合法 SDK 實機。IWT 與 Venus 原始倉庫不改動。
