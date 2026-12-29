# 開發交接

- 版本：0.4.0（六路平行整合）
- 本版：P1b 事件；P1c 角色圖層、鏡頭、轉場、四軌音效時間軸、核准素材的本機路徑／檔頭／blob 試演；P2a RPG／背包／裝備／交易／行程／骰子／回合戰鬥規則及獨立試驗場；P2b 圖形分支、引用安全改名／刪除、撤銷重做與專案別復原；P3a 可獨立離線遊玩的 Web 劇本／事件／路線回放輸出；P4 兩款舊編輯器的嚴格子集導入及阻擋報告。整合介面均已接入。
- 驗收：0.2 [三平台與 Linux Chromium CI](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52445191249) 通過；0.3 [CI](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52445755460) 正在執行。0.4 本機 8 套 Node 及 4 套實際離線 Chromium 通過，還待遠端驗收。
- 限制：RPG 測試場與劇情狀態尚未串接；演出可取樣及本機預覽、尚非原生引擎播放；Web 不支援影音與 RPG 會拒絕；Ren’Py 文字子集未原生驗收；其他引擎未有完整輸出；舊版只接受明示可轉譯子集，未完整移植；本機復原非跨分頁原子鎖。
- 下一步：先確認 0.3/0.4 遠端 CI。接著 RPG 動作與事件合約、整合演出試讀／Web 素材打包與回放一致性、審閱及語系、引擎適配與實機驗收。嚴格更新 [驗收路線](docs/roadmap.md) 與 [能力矩陣](docs/feature-matrix.md)。兩個原始遊戲與素材均不改動。
