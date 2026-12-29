# Unity 敘事 Runtime：獨立 .NET C# 編譯及執行驗收

本測試用真正 .NET 8 SDK 編譯 Unity 匯出器原樣生成的 `Assets/Scripts/NarrativeRuntime.cs`，以 C# 直接呼叫生成程式的建構、路由、存檔、回退、互動與資料表讀取。它**不是 Unity Editor 驗收**，也不編譯依賴原生 GameObject / IMGUI / UnityEditor 的 `UGEPlayer.cs` 與編輯器工具。

唯一替代依賴是測試目錄內暫時生成的 `UnityEngine.JsonUtility`，由 .NET 的真實 `System.Text.Json` 欄位序列化提供最小必要方法。生成遊戲的 C# 原始碼未修改，替代器不會進入遊戲匯出。Unity 的特殊序列化、原生引擎、畫面、字型及平台檔案相容性仍未經證實；完整驗收須使用合法安裝的 Unity Editor 及既有 `tests/unity_native.py`。

## 執行

已安裝 .NET 8 SDK、Node.js、Python 的離線環境：

```sh
python tests/unity_dotnet_native.py
```

使用暫存目錄與空 NuGet 套件來源（不下載第三方套件、不登入、不安裝 Unity）。若 SDK 不存在、編譯失敗、功能驗證失敗或未得到 C# 成功標記，腳本會失敗，不會回報跳過即通過。測試不可自行下載 SDK；CI 可使用事先安裝的 .NET 8。

## 實際斷言

- 合成 legacy、features、cycle 三個工程，由正式 Unity 匯出器生成 JSON 及 C#。另以原 Core 計算每條邊，建立獨立路由參考與快照，對照所有可達節點；逐邊測試合法操作、顯示、回退、快照和歷史。
- 每一可達位置的存檔在原 Runtime、新 Runtime 中重新載入；拒絕不合法 action、壞 JSON、錯修訂、跨專案、未知節點、合法節點間不存在的跳躍、過大的存檔；錯誤不改當前路徑。
- RPG 交易精確金錢、作者留痕次序對話、證據/未讀/已讀解鎖視圖及回退、Unicode 文字、正負 JS 最大安全整數、布林、明確 null/缺值區別、防禦性副本。
- 原 Core 生成循環工程，走到 10,000 筆歷史上限，拒絕超限前進和不合法超限存檔，驗證恰好上限仍可存檔、還原。
- 以 JavaScript 原始圖為基準測試 C# 拒絕不相容圖版本、無效入口、重複節點、未知邊、無效 action。

本機目前未安裝 .NET SDK，只能驗證測試 fixture 生成與 Python 腳本語法，不能宣稱 C# 測試已在本機通過。CI 或有 SDK 的電腦必須實際執行以上命令並確認 `UGE_DOTNET_RUNTIME_OK`；該標記代表獨立 C# Runtime 驗收，而非 Unity Editor 驗收。

實際結果：[GitHub .NET 8 Runtime QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52454827949) 成功，回報 Build succeeded 與 UGE_DOTNET_RUNTIME_OK。原生 Unity Editor 不在本驗收範圍內。
