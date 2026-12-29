# 本機 Word／文字手稿導入

點選工作台的「檢查 Word/文字手稿」，選擇 UTF-8 `.txt`、`.md`／`.markdown` 或 `.docx`。先顯示驗證報告和抽取原文；成功也**不自動覆寫專案**。只有作者明確按「採用手稿為新專案」時，才開始新的中立遊戲草稿；原始手稿不會改動。原文預覽供作者核對，請保留原始 Word 文件。

## 純文字標記

標記均從行首辨識，不從自然語言推測角色、動作、選項或劇情走向。

```text
@title 範例手稿
@character guide 引路人
@entry intro

@scene intro 月台
@page first_line
@speaker guide: 請在這裡等待。

未標記正文原樣保留為旁白。
［鏡頭：遠景］
未知角色：這一行仍會完整保留。
@next ending

@scene ending 車廂
【角色：旅客】這是一句明確標記的台詞。
```

- `@scene stable_id 場次名稱`、`# 場次：標題`／`## Scene: Title`（明確 Markdown 場次標記）、`CH01_SC01｜標題` 都可建立場次。一般 Markdown 標題保留原文，不猜測為場次。
- `@character stable_id 顯示名稱` 可先宣告角色（不因名字含空格而拆開），`@speaker stable_id: 台詞` 只指向已宣告的角色。未宣告的 ID 原行保留、列入報告；`【角色：姓名】台詞` 明確標記名稱，可建立角色或對應唯一同名者。未知或含糊的名稱標記不推測後續行。
- `@page stable_id` 指定下一個正文頁 ID，空白分隔列不會消耗它；不可未完成即開始新場次／另一個頁 ID。未指定 ID 時按穩定序位產生，避免與全文明確 ID 衝突。
- `@entry scene_id` 明確指定入口，缺少時以第一場為入口。 `@next scene_id` 是唯一會建立接續路線的文字標記。缺少它的多場次保留為獨立場次、作者自行連接；無法解析的接續或重複 ID 拒絕匯入，不創造假資料。
- 未標記的連續正文合併為一個旁白頁，保留換行和縮排；純空白分隔行只在原文預覽保留，不另建台詞頁。明確標記只適用該行，未標記的下一行仍為旁白。一般台詞不會因冒號自動配角。任何未辨識的 @ 指令、角色標記、一般 Markdown 標題或選項式文字都以原文保留，並顯示警示。標記本身若欲作為普通文字可縮排。
- 舞台／演出／選項備忘保留為純文字，有明確警示及逐行報告；不生成 cue、素材、旗標或選項。
- 明確 ID 必須符合中立 ID 合約；未指定 ID 的場次、台詞頁與明確角色依出現序位確定性配置。由相同來源名稱及文字重複導入，會得到相同專案內容（含 ID）。
- 報告為人工核對用途。大量警示只顯示前 2000 筆逐行備忘，所有未辨識正文仍在匯入稿與原文預覽中，不截斷劇情內容。

## Word DOCX 支援與限制

僅讀取本機 ZIP 內的 `word/document.xml` 可見正文，支援未壓縮或 deflate、UTF-8 OpenXML、段落、手動換行、定位字元、表格及簡單內容控制。表格依原本行列順序以純文字展平，定位字元分隔儲存格；已插入／移入的 Word 修訂保留，已刪除／移出的文字用明確 `[Word 修訂刪除：…]` 備忘保留以供校對，不當作確定的正式修改。欄位指令從不執行、局部文字與不支持的正文物件用明確備忘／警告呈現。圖片、嵌入物、頁首頁尾、註腳及批註等非正文媒體不製成遊戲素材；此限制顯示於報告。

安全界線：

- 檔案上限 20 MiB；至多 4096 ZIP entries，逐項有限制（單項 16 MiB、XML 8 MiB，宣告解壓總量 64 MiB）；TXT/MD 及抽取正文最多 5 MiB、20 萬行、1000 場次、20,000 台詞頁。
- 所有 ZIP 檔頭與中央目錄、大小、局部 CRC 或資料描述符、解壓大小及 CRC 均核對；拒絕 ZIP64、多磁碟、未知壓縮、加密、重名／大小寫衝突、檔名穿越、重疊與未宣告資料。
- ZIP 只在記憶體讀取，不落地解壓、不執行任何 ZIP 內容。所有 XML parts 由無實體解析器／無網路功能的有限 XML parser 檢查：拒絕 DTD、ENTITY、未知 XML 宣告、外部處理指令與 XInclude；僅解碼標準 XML 文字及數字實體。深度、節點數、屬性及命名空間數均具安全上限。
- 拒絕 VBA/ActiveX 巨集／內容類型、外部關聯、危險外部欄位、關聯穿越套件根。Word 含網路超連結時先由作者自行另存純文字或移除外部關聯，再重新檢查。匯入器本身永遠不會發出任何相關網路請求。
- Node 使用內建 zlib；瀏覽器使用 DecompressionStream。若瀏覽器不支援 deflate-raw，請使用新版支援瀏覽器或另存 UTF-8 TXT。不是 Word 排版／圖片忠實轉換工具。

## API 與驗收

`UGEManuscript.inspectText(raw,{format:'txt'|'md',sourceName,title})` 同步；`inspectFile(file, options)`、`inspectBytes(bytes,{format,sourceName,title})` 非同步：

```js
const result = await UGEManuscript.inspectFile(file);
if (result.report.ok) {
  // 先顯示 report、sourceText；經作者明確同意後才另建專案。
  const proposedProject = result.project;
}
```

傳回 `{project,sourceText,report}`，任何讀取或驗證錯誤時 project 為 null；不留半成品。Node 測試 `node --test tests/manuscript.test.cjs` 覆蓋場次、角色、頁與表格、種種 ZIP/XML 錯誤及指令／巨集拒絕。實際工作台離線 Chromium 回歸 `python tests/manuscript_browser.py`（可指定 CHROMIUM_PATH）從 Word／文字檔選擇到預覽、作者採用、另存驗證，檢查原始來源未修改、無任何外部網路請求。
