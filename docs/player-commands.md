# 0.10｜頁面授權的玩家終端與手記命令

玩家直接互動與作者排好的事件不同。玩家只能在作者明確授權的台詞頁輸入搜尋詞、閱讀已找到的紀錄、撰寫／修訂手記。它仍然是可保存及重播的確定性資料命令，不是任意遊戲程式、任意 NPC 動作或任意 RPG 指令。

## 專案資料契約

原 schemaVersion 1 中立專案的可選頂層欄位：

```json
{
  "playerCommands": {
    "schemaVersion": 1,
    "pages": [
      {
        "page": "terminal_page",
        "actions": ["search", "read_record", "write_note", "revise_note"]
      },
      {
        "page": "later_page",
        "actions": ["write_note"]
      }
    ]
  }
}
```

- 必須先啟用合法的 `interaction`；未宣告（或 null）視為無直接互動。每個 page 必須是唯一有效的既有台詞頁 ID、在專案中只有一筆權限，actions 為 1–4 個不重複的上述 ID。最多 512 個授權頁。
- 權限附著在**目前台詞頁**，不是場次、選項等待位置、下一場自動接續位置或結局。未授權頁、已結束位置均不能使用玩家命令；即使手動修改 UI 按鈕也會由純 reducer 再次檢查。
- 四個操作只使用互動模組既有語義：搜尋是控制詞彙（最多 8 個、正規化、精確匹配）；讀取紀錄仍須先找到且符合條件；閱讀效果由作者既有配置原子執行。手記使用穩定 ID、標題最多 256 字元、正文最多 4096 字元、禁止非法控制字元。手記不是作者鎖定的 note 清冊；`write_note`／`revise_note` 僅修改玩家個人 journal 中的資料，仍受 journal 上限與 ID 檢查。
- 不提供直接 set_flag、trace_add、揭露/收集證物、解鎖作者筆記、RPG 裝備/交易/時鐘/攻擊等命令。只有「閱讀」可依作者明定的 record 效果改變這些已有授權的互動結果；玩家不能提交任意效果、跨模組注入或改寫作者原始設定。
- 直接玩家操作不重新觸發 page_enter、scene_enter 或 once event。成功時只更新 `position.interaction`，保留完整 core 位置、普通變數、RPG/RNG、已觸發事件集合；失敗則不修改任何狀態。後續 Core.available / Core.dialogue / Core.next 依更新後狀態運作，因此讀取取得的資訊可以解鎖作者原先設計的條件選項或語氣變體。

## 指令與存讀檔

命令版本 2：

```json
{"type":"advance","choice":null}
{"type":"advance","choice":"choice_id"}
{"type":"interaction","action":{"type":"search","query":"A-17 窗格"}}
{"type":"interaction","action":{"type":"read_record","record":"archive"}}
{"type":"interaction","action":{"type":"write_note","note":"player_note_1","title":"回憶","text":"我的手記"}}
{"type":"interaction","action":{"type":"revise_note","note":"player_note_1","title":"回憶","text":"修訂內容"}}
```

只有以上明定欄位及型別可使用。舊版路線 v1 的 null 或選項 ID 字串可以**明確**轉成 v2 advance 命令；v2 有直接互動時不能降成 v1，不能偷偷遺失玩家輸入。

存檔採相同的版本封套形狀：

```json
{"format":"uge-player-save","saveVersion":2,"project":"project_id","revision":"內容相容指紋","route":[{"type":"advance","choice":null}]}
```

`revision` 取完整中立專案的版本指紋（非密碼學簽章），Web 另依既有機制加入嵌入素材位元組指紋。載入要求相同專案／版本／格式，從 Core.start 重放每項命令，原始保存位置與任意玩家傳入 state 都不可直接可信。成功前全程候選重放，失敗原進度不動。路線最多 10,000 步、v2 存檔最多 2 MiB、單命令最多 32 KiB。回退還原前一個完整位置（包含每次互動命令）；手記與終端結果同樣可回退。

## API（src/player-commands.js）

- `UGEPlayerCommands.validate(project)` → `{errors,warnings}`。
- `preflight(project,{supportsPlayerCommands:false})` → capability 契約與作者-only路線診斷；`dynamicRequired`、`dynamicVerified:false`、`requiresReview`、`authoredScan` 明確標示檢查範圍。未聲明支持的轉接器不能匯出有授權頁的專案。
- `permissions(project,pos)` 回傳目前台詞頁授權操作，`anchor(project,pos)` 回傳穩定場次/頁面及位置類別。
- `apply(project,trustedPosition,command)` → `{position,result}`，獨立新資料，不修改舊位置；advance 嚴格要求可前進/有效選項，interaction 使用 `applyInteraction`。單步 reducer 的 position 是可信核心快照，**不接受直接匯入的任意 state**；對外存檔只能使用 replay/load。
- `normalizeCommand`、`normalizeRoute(route,version)`、`readSave(raw,{format,project,revision})`、`writeSave(v2Route,{format,project,revision},version=2)` 為獨立資料契約；讀取合法同版 v1 自動回傳標準 v2 路線。僅 advance 路線可輸出 v1。
- `create(project,route=[],version=2)` → `snapshot()`、`execute(command)`、`advance(choice)`、`rollback()`、`restart()`、`load(raw)`、`serialize()`、`route()`、`canRollback()`、`permissions()`、`interactionView()`、`lastResult()`。輸出及專案皆獨立，外部變更不影響既有工作階段。
- `portableRuntime(C,I)` 固定閉包獨立工廠原始碼，可內嵌到播放器。僅需互動 reducer 與 route helpers 時，可傳 C=null 與確切的 `UGEInteraction.portableRuntime()`；完整 create/replay/preflight/revision 需核心 C。所有狀態讀取結果是 JSON 資料，不執行使用者文字。

## 與 Web 的接入和驗收邊界

離線 Web 播放器支援上述直接互動，按頁面顯示/啟用搜尋、閱讀、撰寫及修訂控制（只以 `Interaction.view` 取得已找到、已揭露或已解鎖的資料）。輸入以文字顯示，無外連；不顯示未找到檔案的標題或未閱讀正文。手記 ID 由本頁新增操作使用尚未佔用的 `player_note_N`，寫入命令本身。直接互動可刷新台詞變體，不重啟頁事件或音畫時間軸；自動播放、跳讀在授權頁停下，留給玩家自行操作。

- 專案具有授權頁時使用 Web `uge-web-save` v2 路線；讀取同專案版本的 v1 advance-only 路線後轉換，不能跨資料改稿直接載入。沒有授權頁的專案維持原本 Web v1 存檔及 null/字串路線格式。
- 跨引擎存檔或固定狀態圖轉接器如沒有實作 v2 玩家命令，必須明確拒絕，不能刪除直接互動命令再聲稱完整移植。
- **Core.scan 只遍歷作者路線，沒有枚舉自由玩家搜尋或手記內容；因此不可能證明所有動態路線。** 動態預檢保留實際可達的作者事件失敗、掃描超限為阻擋；作者-only 無可用選項、不可達或無結局則明確警告，可能有待玩家互動，不代表動態可達或已驗證。作者必須實際重播必要的動態指令路線。玩家自訂手記也可能和作者未來的手記 ID 衝突，後續失敗仍由交易拒絕而非靜默修補。
- HTML 必須攜帶完整作者資料，隱藏內容只在正常玩家介面條件性呈現，非加密保密；不能放入真正需保密資料。

```sh
node --test tests/player-commands.test.cjs tests/web-player-commands.test.cjs
CHROMIUM_PATH=/path/to/chromium python tests/web-player-commands-browser.py
```

核心測試驗證權限、未初始化禁止、非法動作、不可篡改其他領域、普通及 RPG 狀態不重跑、作者條件選項、手記修訂/回退、路線與存檔上限、v1 相容及無效存檔原子失敗。Web Node 測試逐步比對同一純 core session，Chromium 真正離線開啟 HTML 驗證終端、手記、條件出現、授權頁自動播放停下、回退與版本化存讀、惡意文字字面顯示及無外部請求。
