# 開發交接

- 版本：0.5.0（第二輪平行整合）
- 本版：RPG 視覺化表單、事件動作與種子、完整交易失敗回退與路線掃描；共享演出 runtime、敘事舞台實際本機音畫回放、跨頁與回退；Web 單檔內嵌核准圖片／音軌與演出回放；作者差異 SHA-256 核准、語系清冊與另存翻譯版；Godot 4 敘事引擎原生 headless／可攜 ZIP 輸出；Ren’Py 文字與事件產碼及獨立原生 QA；一鍵本機瀏覽器啟動器。
- 驗收：0.2 [CI](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52445191249) 通過；0.3 [CI](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52445755460)、0.4 [CI](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52446149483) 三平台核心通過，瀏覽器待驗。0.5 本機 Node 15 個測試與 6 套實際離線 Chromium、Python ZIP 解壓、Godot 4.8 實際原生 headless 通過；Ren’Py 產碼測試通過、SDK 雙平台尚待遠端。
- 限制：完整 RPG 輸出、遊戲內語系切換、素材完整解碼與其他引擎演出、Unity／Unreal 原生尚未完成。Godot 只支援敘事/事件子集，未驗 CJK 顯示或桌面/行動包；Web 目前拒絕 RPG 與資料表。舊版只接受明示可轉譯子集。
- 下一步：核對各 CI 並修復；接著 Web RPG／資料語義輸出、Ren’Py 原生驗收及演出接入、Unity/Unreal 合法工具鏈評估與適配器、舊資料進階轉譯、性能與桌面發行準備。IWT/Venus 原始專案仍不改動。
