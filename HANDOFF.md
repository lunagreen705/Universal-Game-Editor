# 開發交接

- 版本：0.9.0
- 本版：Godot 4.8 支援作者敘事互動、選項條件及可見資料投影；獨立 Godot 靜態影音轉接器、媒體圖分支擴展，保持原生存讀回退；Godot AV 文字進度橋接、作者 UI／CLI 影音輸出；可重現私人離線編輯器 ZIP 與逐檔 SHA256，無作者專案/素材；Web 成品新增閱讀字速、手動/自動/已讀跳過、回顧、偏好與音量等讀者工具。
- 驗收：0.8 [三平台及 Chromium](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52450082779) 全通過；Ren’Py 即時與 [50ms 定時視覺 Windows/Linux QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52449219370) 通過。0.9 隔離版 36 個 Node 測試、12 套真實離線 Chromium、Python ZIP 與私有包驗證、52 組 Python/JS 定時採樣、3 組 Godot 劇情/RPG/互動及 1 組 Godot 靜態影音原生 headless 回歸通過；遠端待驗。
- 限制：Godot 靜態影音只支援立即 cue、核准圖像與循環 PCM WAV，其他媒體/定時明確拒絕；不能恢復樣本級播放位置。Unity/Unreal Editor 仍未原生編譯與封裝，其他引擎未支援能力不自動放寬。互動目前是作者宣告條件／事件；完整 Venus 動態語義及正式移植尚待做。私人 ZIP 不含引擎 SDK，不是公開發布。
- 下一步：驗證 0.9、適用各引擎進一步支援及玩家可及性及合法 SDK 實機驗收；完整來源遷移應按功能診斷逐項對照。IWT/Venus 原始倉庫仍不改動。
