# 作者敘事連貫性檢核

可選 `p.continuity={rules:[],fixedEnding:null}`。UGEContinuity.anchor(project,phase,{scene,page?,choice?}) 依穩定 ID、原台詞與說話者（含差分文字）、選項文字／去向、場次名與首末頁 SHA-256 錨定；改稿後明確重新綁定。rule(project,id,title,phase,location) 產生規則，severity:error/warning，when/require 各 {narrative:[],interaction:[]}，必要條件至少一項；支援 C.allowed 的變數比較與 UGEInteraction 的原生條件。fixedEnding 使用 anchor(project,'post_end',{scene:id})；結局規則可 scene:*。

pre_scene/page/choice/end 是 C.start/C.next 原子轉移前的來源快照；首場使用 C.initial、RPG.initial、Interaction.initial。post_scene/page/choice/end 是成功返回的目的快照。post_choice 已包含選項事件、目的場次及首頁效果；無法觀察的中間點不假造。

scan(project,{cap,maxTransitions,maxStateBytes,maxWitnessSteps}) BFS 使用實際 C.start/C.next/C.available，完整狀態（含一次事件、RPG、互動）去重。每個規則列 hits、checked、failures、status、最短轉移見證；pre 見證的 attempt 尚未執行，post 見證含完成轉移。未觸發必要規則不算通過；警告分級。固定結局列到達、意外、缺失或未知；死路及不能到達任何結局的可達狀態另列。循環有出口不等於所有無限遊玩路線必然結束。超限、核心動作失敗、見證報告截斷標明 incomplete:true, ok:false；唯讀，不改原稿或運行狀態。

自由互動命令未窮盡，不能作為完整連貫性證明。原專案保留作者規則；通過完整檢核後可明確選擇另存執行專案，遊戲引擎不擅自忽略規則。node --test tests/continuity.test.cjs 驗證原子邊界、最短 BFS 重播、互動、旗標、未觸發規則、陳舊錨點、固定結局、死路／循環、轉移錯誤及容量限制。
