# 私人離線編輯器包

`python tools/package_editor.py --output /path/out/UGE-Editor.zip` 建立新的私人 ZIP。Windows 可指定其他既存資料夾下的新檔，不覆寫倉庫檔案或已有 ZIP。只列入固定根目錄文件／入口、src 程式、docs 文件、tools 的工具檔；不掃描作者遊戲、工作區、個人歷史、素材、引擎 SDK、憑證、cache、Git 歷史或 CI 產物。

包內 `MANIFEST.json` 記錄版本、每個檔案長度與 SHA-256；ZIP 使用固定日期與排序，對同一組源檔可重現相同 bytes。寫出前實際解壓/核對 CRC 及內容，寫出採 exclusive create。仍應由作者自行確認下載來源、平台及引擎版本。這不是公開發行、不是原生引擎遊戲成品、也不是自動授權任何媒體。

解壓後雙擊 Windows `UGE-Editor.cmd` 或直接用瀏覽器開 `index.html`。Linux/macOS 可 `sh UGE-Editor.sh`；各引擎專案輸出按照對應引擎手冊。純作者工具不依賴帳號或網路。

`python tests/editor_package.py` 驗證可重現 ZIP、manifest SHA-256、完整解壓與拒絕覆寫。
