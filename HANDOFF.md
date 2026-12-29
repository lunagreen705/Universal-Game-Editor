# 開發交接

- 版本：0.7.0
- 本版：安全離線 Word/TXT/MD 手稿預覽與作者採用；素材資料夾唯讀盤點／草稿候選、視覺化布林整數列舉條件／效果；中立可攜 checkpoint 與 Web/Godot/Unity/Unreal 文字存檔嚴格雙向橋接、純文字改稿指紋核准回復；Godot RPG/資料表原生擴充；完整 Venus v3.7.5 遷移唯讀診斷，而非無損移植聲明。
- 驗收：0.6 [主線三平台與 Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52448187841)、[Ren’Py 即時影音 Windows/Linux 原生](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52448191932) 全通過。0.7 隔離版 26 個 Node 測試、9 套真實離線 Chromium、ZIP 核對、兩次實際 Godot 4.8 含 RPG/表格 headless 驗收均通過；遠端待驗。
- 限制：Unity/C# 編譯器及 Unreal Editor 未具合法已裝工具鏈，不冒稱原生或封裝通過；Unreal 需作者建立 UI/地圖，Godot 圖示或 CJK 真機仍待驗。Ren’Py 非即時影音及各引擎未支援能力維持拒絕。可攜存檔使用文字路線，不反序列化原生 pickle；同目標不同選項無法唯一辨識時拒絕。Venus 遷移診斷可提出候選名稱而不執行動態劇情。
- 下一步：續做本機獨立 CLI 匯出、定時 Ren’Py 影音、通用敘事留痕／證物查詢／讀者回顧及語系/玩家可及性，更新跨平台能力驗收。原 IWT/Venus 原始倉庫不改動。
