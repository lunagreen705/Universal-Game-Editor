# 離線 Web 遊戲語系（0.11）

此功能只翻譯作者核准的故事顯示文字，**不會改動專案／遊戲規則／進度**。遊戲播放器可以在同一份 HTML 裡切換語系，不需網路或翻譯服務。

## 作者流程

1. 使用既有 `UGELocalization.exportCatalog(project,{sourceLocale:'zh-TW',targetLocale:'en'})` 匯出清冊。
2. 完成每一項翻譯並由作者核對；不可留 `translation:null` 或用空白覆蓋非空來源。
3. 作者明確選擇清冊後，呼叫 `UGEWeb.approveLocale(project,catalog)`，取得 `{sourceRevision,catalog}` 核准包。這是來源版本綁定的技術資料，不是電子簽名，也不代表應跳過人工譯文審核。
4. 呼叫 `UGEWeb.compile(project,{media:approvedMedia,locales:[approvedPack]})`，或不需要音畫素材時省略 media。清冊完整並且源專案的整份 SHA-256 指紋一致才可嵌入。任何機制、來源文字或識別鍵修改後，即使原翻譯仍適用，也須重新驗證和核准。
5. 可同時供應至多 8 個目標語系；來源語系一致、目標不得重複。語系清冊和實際嵌入內容皆嚴格受 4 MiB 總上限約束；原有影音 32 MiB 上限不變。HTML 包含所有作者故事文本（未公開支線也在檔案中），不是保密容器。

`UGEWeb.preflight(project,{locales:[pack]})` 回報無效、未完成、過期、重複語系、非允許欄位或過大資料，不靜默捨棄。沒有提供語系時，維持原本控制與 v1/v2 存檔格式。

## 顯示範圍與不變項

翻譯沿用 localization.js 明確白名單：作品名、角色名、場次名、台詞、選項、RPG 數值／道具／地點／技能名稱、留痕／語氣名稱、作者證物／紀錄／筆記的標題正文和角色語氣台詞差分。已找到但未閱讀的檔案仍不顯示正文；未取得的資料亦不顯示。歷史對話隨目前語系重新投影，不取代原路線。RPG 狀態、事件動作和所有規則始終在原文專案上計算。

**不翻譯**：程式內建操作介面、資料表／素材清冊文字、玩家姓名與手記內容、搜尋詞彙及檔案 tokens、旗標／角色／資源等識別鍵、條件、腳本效果、事件動作、音畫、音訊本身。跨語系玩家需使用作者設定的原搜尋詞彙；翻譯清冊不能更改遊戲解鎖條件。

讀者語系存在獨立 localStorage 偏好 `uge-web-reader-locale:<projectId>`；若不可存取則本次仍可切換。切換、存檔、讀檔及回退不重新觸發事件，不重新開始舞台演出，也不切換目前語系。語系不寫入存檔、不影響機制指紋或路線；同一原始專案和相同媒體的多語版本與單語版本互相讀取相同進度。切換時停止自動／跳讀並立即顯示當前台詞；已讀標記依語系分開。載入存檔會按既有播放器規則重建目前語系的歷史已讀頁。

## 程式與驗收

`W.createRuntime(project,{locales:[pack]})` 提供 `availableLocales()`、`locale()`、`setLocale(locale)`、`title()`。原本快照、序列化與路線保持原始資料；`view()`、`dialogue()`、`backlog()`、`interactionView()` 是顯示投影。無語系時 `availableLocales()=[]`。所有核准文字透過 inert JSON 安全嵌入並使用 textContent，不允許翻譯內容執行程式碼。

- `node --test tests/web-locales.test.cjs`
- `CHROMIUM_PATH=/path/to/chromium python tests/web_locales_browser.py`

測試包含完整版本過期拒絕、語系白名單、惡意標籤文字、語系切換、動態搜尋原控制詞彙一致、未閱讀正文隱藏、手記原文、v1/v2 存檔完全一致、偏好重新載入、回退、歷史台詞及離線無外部請求。
