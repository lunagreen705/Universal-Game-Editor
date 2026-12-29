# 多專案工作區｜明確註冊與可攜封包

工作區是本機離線作者工具的獨立登錄清冊，不等於作業系統檔案資料夾、Git、遊戲本身、立即開啟的編輯稿或單專案的 Undo/Redo 復原。只有作者明確按下註冊目前專案或選取本機 JSON 才加入清冊；保存當下的 JSON 完整快照、指紋、標題、ID、日期及場次／角色數。若作者提供與登錄快照目前游標相符的歷史檔，也可一併保留；不自動掃描其他本機資料或選取復原資料。

## 介面

在瀏覽器載入 `core.js`、`review.js`、`history.js` 後，載入 `workspace.js`、`workspace-ui.js`：

```js
const manager = UGEWorkspace.create({ storage: localStorage });
manager.register(project); // 明確註冊；不會開啟
manager.list();            // 只取登錄 metadata
const selected = manager.open(project.id); // {project,journal,metadata} 的獨立複本
// UI 將 selected.project/journal 交主編輯器，主編輯器自行處理未另存提示。
```

```js
UGEWorkspaceUI.mount(document.getElementById('workspace'), {
  getProject: () => currentProject,
  getJournal: () => currentJournal?.exportJournal(), // 選用；與專案當下 JSON 必須相符
  onOpen: (project, journal, metadata) => {
    // 由主編輯器提示未另存，作者同意後切換；
    // 取消時 return false，工作區登錄不受影響。
  }
});
```

`register(project,{journal?,expectedEntryFingerprint?})`：同 ID 且相同內容／歷史不重複寫入；相同專案且**未提供**歷史參數時保留原相符歷史。若改稿、新歷史或明確指定 null（移除隨附歷史），而同 ID 登錄已存在，必須明確核准目前 `entryFingerprint` 才替換登錄。原始 JSON 檔、目前未註冊工作稿與獨立本機復原資料不被更改。可透過 `remove(id,{expectedEntryFingerprint})` 明確移除登錄，並不刪除原專案檔。

## 封包：先核對，再逐筆核准

```js
const bundle = manager.exportBundle(); // 全部登錄；或指定 ID 陣列
const inspected = UGEWorkspace.inspectBundle(receivedJson);
const plan = manager.planRestore(receivedJson);
// 顯示 baselineFingerprint、reportFingerprint，以及每筆 new/identical/conflict。
// 作者明確核准選取的項目才呼叫：
manager.applyRestore(plan, {
  reportFingerprint: plan.reportFingerprint,
  add: ['核准的新增ID'],
  replace: [{
    id: '核准的同ID替換',
    currentEntryFingerprint: '目前登錄的精確指紋',
    incomingEntryFingerprint: '來源登錄的精確指紋'
  }]
});
```

工作區封包為 `uge-workspace-bundle` schemaVersion 1：每個專案、歷史及登錄的 canonical UTF-8 SHA-256，加上整體封包指紋。JSON 重複欄位（含 Unicode 跳脫後相同的鍵）、重複專案 ID、未知封包欄位、失效指紋、無效核心結構、專案／歷史不符或容量越界一律拒絕。驗證整份輸入後產生獨立計畫，不會因讀取檔案、預覽或有部分合法資料而默默採用。

一個計畫只對應一個本機工作區基準與一個封包；其後本機新增、替換、移除或其他工作階段更新，須重新檢查計畫。新增和替換是分開的明確核准清單，未選、相同內容及未核准衝突均保留，不能借用新增授權覆寫同 ID 登錄。完成復原只更新工作區清冊，不自動開啟任何專案、不修改主編輯器正在編寫的稿件。

封包不包含二進位美術／音訊、原 TXT/Markdown/DOCX、遊戲存檔、未註冊工作稿或瀏覽器的所有歷史。可選的歷史是已明確提供的一份 UGE 作者歷史資料，使用既有 History 驗證 ID／容量／游標及目前快照；歷史中的曾經無效草稿可能保留，不能當成已驗收可玩版本。

## 本機儲存、上限及失敗

預設每工作區最多 32 專案、每專案 2 MiB UTF‑8、整體可攜封包 16 MiB、本機清冊 4 MiB 的 UTF‑8／UTF‑16 檢查；歷史預設最多 40 快照、2 MiB 的 UTF‑16 資料。所有匯入、註冊、替換均先完整驗證最終清冊並核對容量，再以**單一** localStorage 鍵寫入整份新狀態（無逐檔一半成功）。瀏覽器實際 quota 可能更小，尤其與獨立歷史共用來源空間；寫入失敗回報，不宣告成功、不採用尚未持久化的記憶體狀態。已存在的無效本機清冊不會被重設或覆蓋。可明確使用暫存工作區並另存封包。

讀取／寫入前比較本機原始資料，寫後再核對，並行更動時阻擋並要求 `refresh()`。這是 localStorage 的樂觀衝突防護，不是可跨分頁鎖定的資料庫；若同時寫入發生競爭，可能需要重新讀取，不宣告原子跨程序 CAS 保證。單一寫入的資料本身不會留下選取清單的一部分。使用者需把可攜封包另存到自己的本機文件以長期備份。

`node --test tests/workspace.test.cjs` 驗證獨立登錄、明確替換、精確歷史、重複 JSON／身份鍵、全封包與登錄指紋、選擇性復原、未核准項目不寫入、單次儲存交易、quota／並行與容量失敗。 `python tests/workspace_browser.py` 以真實離線 Chromium 的合成主介面驗證註冊、重載持久化、封包下載／預覽／逐筆核准、同 ID 衝突、委派主編輯器切換與取消、移除，不連外網、不實際改舊專案。
