# Venus-Dream 完整快照遷移盤點（唯讀）

支援原編輯器「匯出移植資料」的 `venus.json`（`format:"venus-dream", schemaVersion:1`），包含 `content`、`project` (`venus-studio-2`)、`presentation`。不用舊 `Project/project.json` 取代快照，也不需要安裝、執行舊遊戲或匯入原作素材。

此工具**不產生可玩的 UGE 專案**。原本 `UGELegacy.importData` 的嚴格轉換門檻完全保留；唯有少量靜態來源子集在另一個明確匯入流程可能合格。

## 介面

在瀏覽器依序載入 `core.js`（含所有依賴）、`legacy-import.js`、`review.js`、`venus-audit.js`，或用 Node `require('./src/venus-audit.js')`：

```js
const audit = UGEVenusAudit.audit(portableJsonString, { includeDraft: true });
// 顯示摘要，不寫回原專案。不需要名稱候選時可設 includeDraft:false。
console.log(audit.summary, audit.strict, audit.issues);
const exchangeReport = JSON.stringify(audit, null, 2);
// 由作者自行另存報告，不是遊戲檔、不可直接打開試玩。
```

- `ok`：根格式能進行盤點，不表示遷移成功、內容無誤。
- `complete`：未達盤點容量上限。若為 false，此報告不完整，不可作為完整移植依據。
- `source`：來源版本、作品 ID/標題、canonical UTF-8 SHA-256 指紋，方便同版本審閱。
- `tables`：每張來源表、邏輯路徑、領域與原因、筆數、身份鍵種類、欄位狀態統計、逐實體欄位型別與遷移門檻。遞迴盤點子表與未知欄位；表格內表達式由獨立清單計數，不執行。
- `references`：場次去向、角色模板、地方事件／商店地點、商品商店／買方、記憶持有人、旅程幕及本地選項鍵等已證實可定位的參照。未找到靜態對象以 `runtime_or_missing` 標記：可能是原引擎動態命令或缺件，不猜測、不假造節點。找到鍵也不表示其執行語義移植完成。
- `expressions`：原 `$get/$if/$op/$index/$spread/$context` 與未知運算子的數量及來源定位；純 JSON 盤點，不求值。
- `issues`：未知區段、重複/缺身份、缺失靜態參照、未知運算子或容量錯誤。
- `strict`：實際嚴格匯入器產出的 `eligible / blockers / errors / warnings`；不回傳其候選專案。
- `draft`：可選的名稱候選清單，格式為 `uge-venus-metadata-draft`、`adoptable:false`、`notRunnable:true`。不含劇本或 RPG 狀態，不能自動採用。

## 身份與對照

每筆來源資料保留原始 `sourceId`、JSON Pointer（實際檔案路徑），及 `key`（來源表＋上層身份＋來源鍵的 SHA-256 前 128 位元）。場次 ID、原作 choiceId、本地旅程命令鍵、改稿行 ID、作者事件 ID／節點 ID 與明確字典鍵不依陣列順序；無正式穩定 ID 的 tuple、地方事件選項或一般序列，只能標記 `identity:"position"` 並保留序號，不宣告重排相容。重複 ID 會產生 blocker；相關名稱候選也移出草稿。唯一身份鍵是盤點定位，不是替代原生存檔鍵或 `useKey`。

## 欄位狀態

| 狀態 | 意義 |
|---|---|
| source_header | 來源契約與容器，不表示遊戲已移植 |
| static_subset | 既有嚴格子集驗證過的靜態欄位種類，仍受整份輸入前置條件 |
| identity_only | 可對應來源身份，執行語義需另做 |
| draft_metadata | 靜態名稱可列為不採用的獨立候選 |
| collection / empty_collection | 子表另盤點；空集合也不假定可刪 |
| editor_only | 原作者目錄或預覽資訊；不可替代實際場景 |
| runtime_expression | 需要原白名單表達式、短路與具名狀態查詢 |
| needs_mapping | 原生結算、劇情、資料或媒體語義仍待映射 |
| unknown | 未辨識區段／欄位，需確認後才能遷移 |

## 實際來源格式核對

唯讀核對 Venus-Dream `Source/portable360.js`、`Content/manifest.json`、`Source/content360.cjs`、`Source/core.js`、`Source/runtime360.js`、`Source/author375.js`、`Ports/README.md`，以及 manifest 的各 JSON 構造、`Project/project.json` 欄位與原生覆寫邏輯。主要盤點群組如下：

- scenes／variants／dialogue：靜態場次、命令識別、動態版、具名查詢、原生選項可見性及手記；不能用 editor 目錄替代。
- edition／actors／world：身世、關係、招募、勢力、地點、時間、價格及原生世界狀態。
- systems／chapter／defaults：能力初始值上下限、人格、裝備、檢定、難度、規則來源優先級及出廠補齊。
- effects／journey／journeyWriting／relics：分期結算順序、四季、證物、試煉、跨部回溯、動態場景與本地命令鍵、行囊及奇物規則。
- project actors、events、zones、shops、wares、foes、careers、memories、patches、journeyPatches、rules337：作者覆寫及原始資料不能簡單合併，尤其資料欄位同名並不保證原生語義相同。
- project media/theatre 與 presentation portraits/choices/album/vera：媒體索引、授權、出現／解鎖條件、演出和圖鑑，不以已存在索引假定檔案存在或玩法完成。

## 名稱候選清冊

只擷取來源快照中明確靜態標籤，供作者人工核對：

- `content.actors.people`／`project.actors[].name` → 角色名稱候選；
- `content.world.places` 的四欄 tuple 第一欄、`project.zones[].name` → 地點名稱候選；原座標可附為未套用的來源資訊；
- `content.systems.goods`、`project.wares`、`content.relics.goods/relics` 名稱 → 道具名稱候選。

每個候選有不重複的草稿 ID、來源身份及 pointer、`unresolvedFields`。相同類型和來源 ID 的原始／作者版本只形成 `matchingCandidates`，**不合併、不選勝者**；商價、數量、裝備槽、治療、道具效果、特殊 null 價格、來源與使用條件等完全不會轉成通用 RPG 規則。盤點者須保留完整原快照與引擎規則，不能以盤點報告取代原始檔。

## 容量與驗收

盤點接受 20 MiB 以內合法 JSON；報告上限 16,000 實體、110,000 欄位、5,000 表、4,000 表達式定位與 5,000 問題／參照，各類超限明確標記 `complete:false`，停止聲稱完整。來源正文不複製進報告，僅列來源 ID、位置、型別及盤點理由（選做名稱草稿含靜態名稱）。不求值任何來源表達式，不執行引擎，不讀媒體。

`node --test tests/venus-audit.test.cjs` 使用合成資料覆蓋：純靜態與引擎擴充、未知欄位／未知運算子、缺失參照、角色與物件原始／覆寫並列、穩定鍵重排、重複身份拒絕、Unicode、過大／無效輸入與來源不變。實際 v3.7.5 manifest 檔案也曾在唯讀暫存記憶體組成來源結構盤點，可在上限之內完成；不是正式 App/venus.json 建置或遊戲移植驗收。沒有將原作場景、台詞、素材或數值資料納入 UGE 測試或程式。
