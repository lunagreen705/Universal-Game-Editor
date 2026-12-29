# 通用世界工作台：地點、路線、行程與唯讀旅行規劃

在原有 RPG 模組的地點、單向路線及每日角色行程之上提供直接的視覺化工作台。吸收 RPG 地圖與時間規劃的優點，但不引入任何特定遊戲的地圖、人物、地名、數值或故事，也不建立另一套資料模型。

## 可以做什麼

- **世界有向圖**：依既有 location 與 route ID 自動排版，帶有箭頭、旅行分鐘、選定起／終點、人物占地預覽及完整文字清單。節點可用滑鼠、Tab、Enter 或 Space 選取。連通區依忽略箭頭方向的圖元連通性分組，不代表雙向可達。圖形配置不表示實際地理距離或作者地圖座標。大型地圖視覺最多 64 個節點，可優先顯示選定連通區；省略數量明確提示，原資料和文字清單不受影響。
- **結構最短路線**：以作者設定的各單向 route.minutes 當權重，尋找總時間最少的路線。不添加反向路線、不猜測捷徑、不生成直達動作。相同總耗時優先較少段數，再依穩定 route ID 逐段比較。這只是結構分析，不聲稱任何角色現在能出發。
- **精確 RPG 快照規劃**：從畫面提供的目前 RPG 快照，驗證角色實際起點、目的地及完整狀態。進行中的戰鬥、具有每日行程的 NPC（原 RPG 不允許手動旅行）、世界時鐘剩餘時間不足、找不到有向路線等均明確拒絕。若可行，按每條真實路線建立單獨的 `{type:'travel',actor,to}` 並只在私有複本逐步呼叫原 RPG runtime 預檢，顯示路段、總耗時、預計抵達時鐘；不執行原快照的旅行，也不提供未被 RPG 支援的直接跳躍動作。精確逐段模擬上限 128 段，超限仍可看結構規劃。
- **時鐘與每日行程預覽**：可輸入累積分鐘、拖動日內分鐘滑桿或選擇目前 RPG 時鐘；列出每名角色的實際／假定位置、基礎地點及下一個行程邊界。時段每日重複，採起點含、終點不含。未落於時段使用作者初始地點或當前快照的基礎地點。假定時鐘不會推進真實時間、觸發劇情／事件或修改任何存檔。無快照時明確標示作者初始設定。

## 作者編輯

作者明確按下儲存或新增按鈕才變更資料，草稿輸入／路線分析與時間試算均不變更原專案。

- 地點：可新增固定 ID（留空自動產生），修改顯示名稱，但不更改既有 ID。移除只允許沒有路線、角色、行程或作者旅行事件引用的地點，拒絕而不連帶刪除資料。
- 路線：新增／修改／移除指定單向路線。禁止同起終點、重複路線或無效耗時（每段 1–1440 分）。反向需作者另建；路線修改可能影響劇情旅行，需重新試讀及路線掃描。
- 角色初始地點及每日行程：可另選初始地點，編輯排序後的時段草稿，整批儲存。無效地點、重疊時段、超限或其它 RPG／中立專案驗證錯誤會拒絕修改。切換草稿時對未儲存內容提出確認。
- 若專案不完整或現有 RPG 設定有錯誤，先透過原 RPG 編輯器修正。沒有 `onChange` 的嵌入為唯讀，不顯示編輯控制。

## 模組 API

`UGEWorldMap` ／ `require('./src/world-map.js')`：

- `shortestPath(project,from,to)`：結構路線，傳回 `{ok,from,to,totalMinutes,hops:[{route,from,to,minutes}],reason}`。
- `planTravel(project,state,actor,to)`：精確快照規劃，另外回傳 actor、逐段 actions、startTime、endTime。傳入資料及實際快照保持不變；`ok=false` 時 actions 為空。
- `scheduleAt(project,time,state?)`：回傳 time、day、minute、label、mode、actors 與各地點所有角色 IDs；state 可省略，若 time 等於有效快照時鐘，mode 為 `actual`；否則清楚標記假定來源。
- `clock(time)`：有界時鐘格式化。
- `layout(project,{focus,componentOnly}?)`：獨立圖形 DTO、節點和路線、連通區數與省略量。
- `edit(project,operation)`：驗證、複製並產生新的中立 project，回傳 `{project,changed,operation}`；原 project 不變。錯誤拋例外，不提交半成品。

```js
{type:'location_add',id:'town',name:'Town'}
{type:'location_rename',id:'town',name:'New Name'}
{type:'location_remove',id:'town'}
{type:'route_add',id:'north',from:'town',to:'forest',minutes:25}
{type:'route_update',id:'north',from:'town',to:'forest',minutes:30}
{type:'route_remove',id:'north'}
{type:'actor_location',actor:'hero',location:'town'}
{type:'schedule_replace',actor:'npc',schedule:[{start:60,end:120,location:'forest'}]}
```

`UGEWorldMapUI.mount(container,{project,onChange,state})`：整體嵌入；在作者明確提交及純 `edit` 驗證成功後替換 project.rpg，呼叫原工作台 onChange（與原 RPG 作者工作台相同）。瀏覽／試算均唯讀。回傳 `{updateState(snapshot)}`，可供主試讀器在新遊戲位置／回退時更新讀取的快照而不更改作者設定；可傳 null 表示沒有實際 RPG 快照。在同一專案重繪時記住暫時預覽選項，不寫入專案。

## 驗收

- `node --test tests/world-map.test.cjs`：有向加權與平手規則、實際快照逐段旅行／不可出發、無修改證明、時段邊界、圖形省略、長路線預覽上限、保留可選職業模組、嚴格安全編輯及引用保護。
- `python tests/world_map_browser.py`（可指定 CHROMIUM_PATH）：真實離線 Chromium 合成作者資料，鍵盤選取、路線試算、快照更新與時鐘、角色行程、作者明確提交與拒絕、無外部請求。

此工作台不負責遊戲引擎的地理地圖背景、導航動畫、自動移動或 NPC 行程事件。所有引擎資料仍由各 adapter 明確驗收及導出，沒有假裝移植原遊戲的完整導航功能。
