# 開發交接

- 版本：0.10.0
- 本版：逐頁授權自由玩家指令與 Web v2 路線存讀；可選 RPG 職業成長、獎勵、技能學習及冷卻；作者連貫性、固定結局、正文 SHA-256 原稿錨點、失敗最短見證；Ren’Py 獨立狀態圖；Unity/Unreal RPG、互動與型別資料表；跨引擎既有文字路線橋接擴充。
- 0.9 驗收：[三平台及真實離線 Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52450794416) 全通過。Ren’Py 原影音 50ms [Windows/Linux](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52449219370) 已驗；Godot 4.8 四組原生 headless 0.9 已驗。0.10 本機 C++17、Node、Python parity 及 Chromium 驗收；遠端 QA 尚待核對。
- 限制：Ren’Py Graph 是獨立無影音的狀態圖，Python parity 已驗、實際 SDK 待確認；Unity/Unreal Ed​​itor 尚未原生編譯與封裝（純 C++17 已驗，Unity C# 尚待合法工具）；自由玩家命令暫限 Web/獨立試玩，非全路線窮盡證明；通用舊版存檔不丟棄玩家指令，明確拒絕動態專案。Godot 靜態影音不保證音訊樣本播放位置，定時／單次音效待做。
- 下一步：完成原生 SDK QA、各平台影音進一步能力、完整可遷移來源語義與明確相容範圍。IWT/Venus 原始倉庫不改動。私人 ZIP 非公開發布。
