# 開發交接

- 版本：0.6.0（第三輪五引擎）
- 本版：Web 使用同一套可攜 RPG 核心，執行敘事事件的交易／裝備／戰鬥／旅行、存讀回放，顯示 RPG 與唯讀資料圖鑑；Ren’Py 增加核准素材與即時音畫子集的隔離專案 ZIP；Unity／Unreal 敘事事件工程輸出；IWT 核准 CSV 與部分即時鏡頭／背景／循環音軌嚴格導入；引擎預檢及工作區導覽、載入編輯歷史；長路線與資料表索引。跨引擎輸出與素材不支援項明示阻擋。
- 驗收：0.2–0.4 遠端 CI 通過；0.5 [整庫三平台＋Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52446940054) 與 [Windows/Linux 原生 Ren’Py 文字事件](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52446957983) 全通過。0.6 本機 20 個 Node 測試、7 套離線 Chromium、實際 Godot 4.8 headless、獨立 C++17 編譯/執行、Python ZIP 核對均已通過；Ren’Py 影音原生與最新 CI 待驗。合成 18,001 頁/6,001 狀態掃描 349→24 ms，同機一次比較且完整結果等同。
- 限制：Unity Editor/C# 編譯器及 Unreal Editor 尚未具備合法已安裝工具鏈，不宣稱完成原生編譯或封裝；Unreal 現需作者在引擎建立 UI 與地圖。Ren’Py 只支援即時影音，其餘 timed/tween 明確拒絕；Godot、Unity、Unreal 只支援敘事/事件子集，未驗 CJK、圖像或成品打包；Web RPG 由作者事件驅動且資料圖鑑可見，非任意動作沙盒。Venus 完整動態舊資料、原生語系與正式發布未完成。
- 下一步：核對 Ren’Py 音畫與最新 CI；Word/TXT/MD 手稿安全匯入、跨引擎中立 checkpoint、Venus 完整移植診斷；逐步擴展各引擎能力、性能和桌面發行準備。IWT/Venus 原始專案不改動。
