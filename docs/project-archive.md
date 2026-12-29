# 0.12 作者專案封包（Project Archive）

需作者明確挑選本機檔案，不會自動掃描目錄或讀取清冊路徑，亦不會向網路抓取任何音畫。**不同於工作區 JSON 封包或引擎輸出 ZIP**，此封包保存完整目前專案 JSON、選定的核准圖片／音訊，以及檔案完整性清單。原始專案、歷史及工作區登錄不會被改寫。

## 操作

1. 查看核准素材清冊（素材必須為 approved、路徑安全且不碰撞、圖片／音訊）。介面列出已知使用位置數量（演出 cue、資料表素材欄位、角色組件變體），不推測未知擴充欄位。即使沒有上述使用位置，已核准清冊中的素材仍可手動選取，因為清冊本身即為明確專案參照。
2. 逐筆指定本機檔案，檔名需和清冊末段完全相同。選擇表明作者有意將該檔內容對應至此素材 ID，**檔名相同本身不代表內容正確**。系統檢查副檔名對應的二進位檔頭，但不是完整媒體解碼、惡意內容分析、劇本核准、版權或授權檢查。
3. 確認後下載 author ZIP。所有素材選擇預設空白且目前專案變動後會清除；允許僅封裝 JSON。沒選的核准素材不包含。
4. 另一台電腦可選擇封包進行驗證，查看獨立專案候選、已包含／未包含素材，並逐一明確下載。下載素材使用檔名；清冊中的相對路徑顯示在候選畫面，應由作者放入適當目錄。沒有自動解壓、採用、開啟、登錄、寫回或覆蓋原有檔案。

## ZIP profile and verification

- UGEPackage writer, ZIP32 stored (method 0), UTF-8, no extras/comments/descriptors/directories/symlinks; other ZIP variants rejected intentionally, including externally re-compressed archives.
- Entries: `manifest.json`, `project.json`, and exact `media/<catalog relative path>` selected media. JSON is UGEReview canonical JSON (so duplicate/malleable JSON is rejected).
- Manifest format `uge-project-archive`, version 1, project ID/file/byte size/SHA-256 and media ID/kind/path/file/byte size/SHA-256. Each byte hash uses standard SHA-256 on actual bytes, not filename or base64. Manifest binds exact bytes but is not digitally signed; malicious replacement with recomputed hashes is not prevented. CRC32 and header consistency, canonical paths, case/NFC aliases, path prefix conflicts, local record ranges, exact entries and known approved IDs are also verified.
- Default and fixed limits: archive 64 MiB, project 2 MiB, manifest 512 KiB, each media 16 MiB, selected media 256. Bounded STORE parsing does not decompress. WAV/OGG/MP3/M4A/FLAC and PNG/JPEG/WebP/GIF/AVIF header checks follow direction module; no codec playback promise.

## Integration API

`UGEProjectArchive.inspect(project)` yields project identity/fingerprint and eligible/excluded asset rows. `await pack(project,[{id,bytes:Uint8Array}])` generates ZIP bytes; `await unpack(bytes)` yields detached `{project,manifest,media:[{id,path,kind,bytes}],missing,excluded}`. All I/O outside module; no mutation of input project or caller bytes. Browser requires secure-context WebCrypto (including modern Chromium file://), Node uses built-in WebCrypto.
`UGEProjectArchiveUI.mount(container,{getProject})` renders explicit selection and detached import. It has no adoption callback by design. The root may remount to refresh selection against project fingerprint.
