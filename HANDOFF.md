# 開發交接

- 版本：0.13.0
- 本版：製作就緒報告，實際引擎預檢及人工驗收界線；RPG 事件視覺化動作與順序編輯；新版圖引擎文字路線進度橋接；Godot 原生閱讀器；Ren’Py Graph AV Audio 即時 PCM WAV 音軌模式；Unity 獨立 C# Runtime 實際 .NET 8 編譯／執行。
- 0.12 [三平台及22套離線瀏覽器](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454788966) 全通過（64 Node）；[Ren’Py Graph AV 原生雙平台](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454003858) 通過；Godot 4.8 定時音效實際原生通過。0.13 [真正 .NET 8 C# 編譯執行](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454827949) 成功，使用 test-only JsonUtility shim，非 Unity Editor；Godot 閱讀器原生通過。[新 Ren’Py Graph AV Audio Windows/Linux 原生](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52455658697) 通過；使用精確可攜 JSON 槽取代會復活舊音效的 native pickle 音訊狀態。[最終主線 QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52456252374) 全通過：Windows/macOS/Linux 73 項 Node、25 套真實離線 Chromium 流程、ZIP/manifest 及 Python parity。
- 仍待真人／引擎條件：合法安裝 Unity、Unreal Editor，原生工作區及封裝、各目標 OS 實際發行；完整 IWT／Venus 舊遊戲的動態語義、正式作者內容、資產核准及完整遷移驗收；Ren’Py 新音訊限即時 loop/one-shot（非樣本級）；自由玩家命令只在 Web／獨立試玩時可執行；傳統固定圖引擎拒絕自由命令；不假裝路線掃描能驗證任意自由輸入。
- 私人 ZIP 只含工具，不包含兩原始遊戲／原稿／素材，原倉庫保持不變。正式版本發行與最終遊戲內容由總監確認。
