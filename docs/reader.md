# 閱讀模式、設定與可及性

本模組提供 **獨立、可選的 UGE 閱讀預覽**，不替換作者原來的劇本編輯工作台、電影化演出試讀或各引擎輸出器。純閱讀核心 `UGEReader` 用既有 Core 執行敘事，另加文字揭露、已讀記錄、回退與偏好；`UGEReaderUI` 是可掛載/銷毀、範圍受限的 DOM 閱讀器。仍須由各遊戲成品整合實際 UI、音量及可及性功能。

## 回放與閱讀紀錄

`UGEReader.create(project,{preferences,storage,namespace})` 使用作者專案的隔離 JSON 快照，後續編輯不會偷偷改變試讀路線。完整 Core position（包括普通變數、已觸發一次事件、RPG 狀態、敘事互動狀態）仍由 Core 計算。 `reader.current()` 取得該狀態副本；`view()` 依目前穩定場次與頁 ID 提供顯示正文、逐字揭露的 `visibleText`、說話者 ID／顯示名、已解析的語氣／變體 ID、可用選項、是否可回退及模式。選項使用穩定 ID，不依標題推測。若作品存在敘事互動設定，閱讀正文及語氣使用 `Core.dialogue(project,position)` 實際解析，讀者不自行推測或改寫角色語句。

`backlog()` 包含目前路線上的頁面，每次訪問都有唯一 `visit`（當下路線位置）、場次、頁、角色與完整正文。 `revealed=false` 代表當前頁還沒顯示完整，UI 只顯示已揭露部分。回退截除未採用的後續路線，再走同一路徑不會重複殘留；真正的循環重訪則保留分別的頁面訪問。例如從左支線回退到選項後選擇右支線，閱讀紀錄不會混入左支線正文。

已讀集合使用穩定 page ID（語氣變體用 page ID + ":" + variant ID），只在該頁/變體完整顯示後標記；原文已讀不代表同頁新語氣變體已讀。在同一作品試讀工作階段中，即使回退、丟棄某個分支或重新開始也保留已讀資訊。已讀只影響閱讀體驗，不是遊戲條件或作弊防護。重新開始以原作品入口重建狀態、清除目前路線與紀錄，保留已讀及偏好，模式回到手動。

## 手動、文字速度、自動與跳過已讀

純核心沒有計時器。呼叫端明確傳入 `tick(elapsedMs)`（整數毫秒 0–60,000），因此結果可重現、可測試。

- `manual`：逐字顯示。 `advance(null)` 在文字未完全出現時先顯示全文；再次前進才發生 Core 路線移動。 `reveal()` 只顯示全文，不移動。
- `auto`：逐字完成後等待 `autoDelayMs`，繼續頁面或非選項接續。到選項必須人工指定選項 ID；等待期間不自動選擇。作者選擇後可繼續自動模式。
- `skipRead`：只跳過先前完整閱讀的頁／語氣變體，已讀頁立即顯示並等待 `skipDelayMs`；遇到未讀頁或選項即切回手動，不跳過未讀內容、不代替玩家選擇。
- 回退／重新開始／故事完結停止自動或跳讀。若 Core 事件發生錯誤，自動模式停止並拋出錯誤，已完成路線仍保留，未成功的轉移不被算作完成。

文字揭露使用 Unicode code point（不截斷 UTF-16 surrogate pair；組合字符與複雜 emoji 序列不宣稱逐字素精確）。字速進度以整數千分之一字保存，拆分相同毫秒量在未觸及暫停或上限時等價。每次 tick 最多前進 64 步，避免零延遲循環鎖住 UI；回傳 `advanced`、`capped`、`remainingMs`，呼叫端決定未消耗的時間。整體路線最多 10,000 步。

## 閱讀偏好

`reader.preferences()` 回傳副本，`setPreferences(partial)` 核對所有新值再一起更新。

| 名稱 | 預設 | 有效範圍／行為 |
|---|---|---|
| textSpeed | 40 | 0–240 字/秒，0 立即顯示 |
| autoDelayMs | 1200 | 0–10,000 毫秒 |
| skipDelayMs | 100 | 0–3,000 毫秒 |
| masterVolume | 1 | 0–1 |
| musicVolume | 0.8 | 0–1 |
| soundVolume | 1 | 0–1 |
| voiceVolume | 1 | 0–1 |
| reducedMotion | false | 立即顯示文字，不做逐字動態 |
| highContrast | false | 閱讀預覽高對比樣式 |
| fontScale | 1 | 0.75–2 閱讀正文字體縮放 |

音量設定屬通用作者/讀者偏好，核心不直接播放聲音。UI mount 的 `onVolume(preferences)` callback 供已支援的音效引擎套用，實際混音仍由遊戲/演出負責。

可用自訂 Web Storage 相容物件（例如明確傳入 localStorage）；若存取失敗或格式/版本/值不正確，安全回到預設並回報原因，不刪除原始資料。只有呼叫 `reader.savePreferences()` 或 `UGEReader.savePreferences(storage,preferences,key)` 才寫入，寫後讀回核對。 `preferenceLoad()` 供 UI 顯示載入狀態；儲存鍵預設 `uge-reader-preferences-v1`，不是跨站同步或雲端儲存。

## 保存閱讀工作階段

`serialize()` 產生具 projectId／revision 的版本化文字資料、每一步的穩定 from/to 場次頁與選項 ID、完整終點 Core 快照、已讀集合、偏好與文字揭露/停留進度。 `restore(raw)` 從原入口重播全部命令，再核對穩定位置及終點完整狀態，驗證偏好、已讀頁／變體 ID 和字速進度後才替換目前路線。異版、未知頁、非法選項、偽造變數/RPG 或超過 8 MiB 的存檔被拒絕，原試讀不改動。已讀集合可包含先前被放棄的分支，因此只能檢查已宣告頁／變體 ID 與一致性，不以它作遊戲規則或完整遊玩歷史證明。

此為閱讀器工作階段格式，與引擎可攜 checkpoint 不同；需要跨引擎路線橋接時應使用已驗證的 `UGECheckpoint`（可從 reader.route() 取出 action 命令）。

## 獨立閱讀器 UI

```js
const session = UGEReader.create(project,{storage:window.localStorage});
const preview = UGEReaderUI.mount(container,session,{
  animate:true,
  onVolume:p=>applyAudioPreferences(p), // 可選，實際音效控制屬呼叫端
  onError:e=>console.warn(e.message)
});
// 切回其他預覽：
preview.destroy();
```

掛載只加入指定容器的閱讀區域、計時動畫、閱讀設定及紀錄；`destroy()` 移除其 DOM、動畫和事件監聽（不清除專案或已讀資料）。不與其他主試讀介面共享操作，在同一畫面切換前應先銷毀原閱讀預覽／暫停相競的其他 preview。可 `animate:false` 後以 `preview.tick(ms)` 明確控制。

`keyboardAction(event)` 僅提出有限動作，預覽只監聽本身範圍，不取代整份文件的鍵盤操作。預設 Enter／空白／→／PgDn 前進，←／PgUp／Backspace 回退，Esc 停止播放；選項由原生按鈕選擇。不攔截輸入、按鈕、連結、選單、contenteditable、輸入法組字、修飾鍵、連續重覆按鍵。單鍵 a/s/b（自動、跳讀、閱讀紀錄）需明確設定 `characterShortcuts:true`，且僅在閱讀區域範圍啟用。逐字顯示不會逐字觸發語音輔助提示，完整頁／選擇／結尾才更新 aria-live。支援焦點外框、高對比、字體縮放及減少動態，未宣稱全面 WCAG 認證。

## 測試

`node --test tests/reader.test.cjs` 實際驗證字速拆分、兩步揭露／前進、完整 Core 路線與 RPG 失敗、手動／自動／跳過已讀、回退截除、真正循環訪問、Core 語氣變體與不同已讀身份、工作階段復原、非法資料不改動、儲存失敗與鍵盤範圍限制。

`python tests/reader_ui_browser.py`（可設定 `CHROMIUM_PATH`）真實離線 Chromium 驗證 DOM 掛載、局部鍵盤、外部輸入不受影響、選項及回退紀錄、偏好調整／本機保存、銷毀和重新掛載、真實逐字動畫，以及真正 Core 語氣變體的畫面顯示。這個閱讀預覽仍不是各原生引擎的最終閱讀 UI。
