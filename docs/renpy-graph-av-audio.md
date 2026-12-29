# RenPy Graph AV Audio（獨立精確狀態圖）

此輸出器在 RenPy Graph AV 的 PNG 及 50ms 視覺演出上加入頁入口音訊；原有輸出器完全保留。

## API
- `UGERenpyGraphAVAudio.neededMedia(project)`：引用的圖像和音訊 ID。
- `preflight(project,{media:[{id,mime,bytes:Uint8Array|ArrayBuffer}]})`。
- `buildGraph(project, options)`：格式 `uge-renpy-graph-av-audio`，版本及檔案指紋獨立。
- `compile(project,options)`：隔離 RenPy 專案檔案對照，PNG／WAV 放在 `game/uge_media`。SDK 不含在內。

## 精確契約
- 已核准靜態 PNG + PCM WAV（16-bit 整數、mono/stereo、8k–192kHz、完整 RIFF chunk bounds，fmt chunk 為 16 bytes）。WAV 每檔最多 16 MiB，全部圖片與音訊合計最多 32 MiB。單次聲音／語音最多 30 秒。來源實檔必須明確提供，無外部下載。
- BGM、環境音：頁入口即時循環播放、停播、即時音量。SFX、語音：每通道每頁至多一次即時 play 或 stop；播放時設定音量。禁止延時、內插、單次循環、不循環背景聲、獨立單次通道音量 cue、未知音訊類型與非 WAV。
- 保留原有完整 RPG／調查／互動狀態和分支、舞台視覺與 50ms 取樣規則；分支匯合若循環音樂或音量不同，會形成不同音訊狀態圖節點。檔案與來源指紋包含音訊位元組，防止不同版本混用存檔。
- 前進：執行新頁面明確指定的 cue 一次，非頁節點不重放。循環延續至下一頁指定替換、停播或音量變更；單次音訊可自然播完，直到其他 cue 停止它。Restart 為新遊戲可播放入口單次聲音。
- Graph Back 及載入：停止全部通道，重建該路線背景循環／音量，從頭播；**不會由轉接器重播舊的單次 SFX／語音**。停用 RenPy 歷史 rollback，以避免引擎自己回復音訊歷史；使用畫面 Graph Back 可精確還原路線。並非取樣級同步，不保存循環播放位置或瞬態音訊進度。Runtime 3 採用原生視窗中的獨立 JSON Save/Load：在 RenPy 配置的版本專屬存檔資料夾，以暫存檔、fsync 和原子替換寫入固定名稱 uge-audio-route-slot.json（單槽、最多 1 MiB）；載入驗證完整路線、來源版本及鄰接關係後才更換目前進度，讀取失敗維持原狀。主選單也能載入同一槽。此版本停用 RenPy pickle 存檔、原生自動存檔和 Sync，避免引擎復活已播完的單次音效。SDK 驗收仍需確認實際音軌停止。
- 同樣拒絕自由玩家指令與資產引用型別資料表，僅採作者核准事件路線。延伸狀態圖仍受 24 MiB、50,000 節點／10,000 步路線限制。

## 驗收
```sh
node --test tests/renpy-graph-av-audio.test.cjs
python tests/renpy_graph_av_audio_native.py --parity-only
python tests/renpy_graph_av_audio_native.py /path/to/renpy-sdk
```
前兩項驗證原 Core 狀態、循環音訊與 UGEDirection 終值一致，PCM 檢查、大小及限制；實際輸出 Python 的 forward／restore／start 及命令呼叫契約。第三項為真正 SDK 及原生通道的播放、存讀、回退測試，通過之前不標記原生驗收。測試音檔全部為自行生成的 PCM 靜音，無受保護音樂。

原生結果：[Ren’Py 8.6.2 Windows/Linux 私人 QA](https://github.com/lunagreen705/Universal-Game-Editor/actions/runs/52455658697) 兩平台成功，實際 Save／Load JSON 路線、精確 RPG 狀態、背景音軌恢復、舊單次音效不重播均驗收。
