# 角色立繪組件與作者造型清冊

這是可選的**作者端**角色組件／造型登記，不是圖像生成器、差分繪製工具或自動對齊工具。原本角色、核准圖檔、透明底、人物頭身、角色神韻或構圖都由作者決定；不自動裁切、修圖、合成圖檔、推測站位、辨認服裝或假定兩張圖能自然重疊。核准素材清冊提供安全引用；實際檔案是否存在、可解碼或符合透明底／腳底／人體比例，仍由既有素材查核及作者試演確認。

## 格式與限制

`p.characterComponents` 是可選欄位（沒有清冊時不需放入）；版本 1：

```json
{
  "schemaVersion": 1,
  "profiles": [
    {
      "character": "hero",
      "components": [
        {
          "slot": "hero_body",
          "kind": "pose",
          "role": "body",
          "layer": 10,
          "variants": [
            {
              "id": "idle",
              "name": "基本姿勢",
              "asset": "approved_body",
              "x": 0.5,
              "y": 1,
              "scale": 1,
              "opacity": 1
            }
          ]
        },
        {
          "slot": "hero_face",
          "kind": "expression",
          "role": "expression",
          "layer": 30,
          "variants": [
            {
              "id": "smile",
              "name": "微笑",
              "asset": "approved_face",
              "x": 0.55,
              "y": 0.7,
              "scale": 0.4,
              "opacity": 1
            }
          ]
        }
      ],
      "looks": [
        {
          "id": "happy",
          "name": "微笑造型",
          "parts": [
            {"slot": "hero_body", "variant": "idle"},
            {"slot": "hero_face", "variant": "smile"}
          ]
        },
        {
          "id": "plain",
          "name": "僅基本姿勢",
          "parts": [
            {"slot": "hero_body", "variant": "idle"},
            {"slot": "hero_face", "variant": null}
          ]
        }
      ]
    }
  ]
}
```

- `character` 必須是既有角色 ID；每個角色一份 profile。所有 slot 在清冊內全域唯一，防止不同角色互相覆寫。slot ID 穩定，可透過不同造型在同一 slot 明確更換素材。
- `kind` 是作者分類：pose（姿勢）、expression（表情）、clothing（服裝）、accessory（配件）；不據此推測渲染尺寸。作者須明確指定既有演出 `role`：body、expression 或 accessory，各角色原有演出框尺寸／錨點仍依 Direction runtime。Layer 是 0–99 的整數，每個角色內不同 slot 不可同層；跨角色的實際舞台層次請由作者配置。
- 每個變體只引用既有清冊中已核准的圖片 asset ID，其相對路徑須符合 `UGEDirection.safeMediaPath` 與白名單格式。不得使用網址、絕對／越界路徑、未核准候選素材或任意腳本。幾何欄位全部必填：x/y 0–1、scale 0.1–4、opacity 0–1，皆遵循既有演出語義，不自行用素材像素或圖片角色推算。
- 每個造型必須明確為 profile 的**全部 slot** 指定一個該 slot 已登記變體，或明確指定 `null` 立即移除。省略某一層或採用他層變體均拒絕，絕不默認某個差分。全部 null 是作者主動隱藏該角色組件的造型。
- 允許作者先建立空 profile／空變體清單，再填入合法造型；空或不完整的造型不可編譯。新增 slot 後既有造型也必須明確更新每一個選擇，不自動將新層設定為任何狀態。
- 最多 256 profiles、每 profile 64 組件、每組件 128 變體、每 profile 128 造型、總共 20,000 個變體。ID、欄位、型別、容量與引用嚴格核對；未知欄位拒絕。

## 編譯與插入頁演出

`UGECharacterComponents.compileLook(project,{character,look,at,durationMs,batchId})` 只產生普通 cue 預覽，不改動作品。批次 ID 由作者指定（最長 58 字元）；生成的 cue ID 為 `batchId_1` 等，按明確圖層順序穩定排列。每個有選擇的 slot 產生既有 `sprite.set`，含 asset、layer、x/y、scale、opacity、character、role 與明確時長；null 產生 `sprite.remove`，即時移除而不暗中做淡出。全部移除時時長必須 0。設定 cue 的漸變只有既有同 slot 圖層時按 Direction 規則生效，並非新圖自動做人像變形。

```js
const preview = UGECharacterComponents.compileLook(project, {
  character:"hero", look:"happy", at:0, durationMs:0, batchId:"shot_one"
});
const result = UGECharacterComponents.insertLook(project, {
  scene:"opening", page:"intro",
  character:"hero", look:"happy", at:0, durationMs:0, batchId:"shot_one"
});
// result.project 是新的完整作品；result.cues 是新插入的普通演出 cue。
```

插入需要實際場次與頁 ID，先驗證既有演出及角色清冊，再複製作品、附加 cue 並再次通過 Direction 檢核。若同批 ID 重複、該頁同時序已有相同 slot 或相同設定圖層、全劇本既有該 slot 的設定屬另一角色或未明確指定角色、頁演出 cue 超過容量、作者已指定的頁時長不足，一律拒絕且原稿不變。不同時間同 slot 可明確變換造型；不推測先前分支的舞台狀態，也不覆蓋或刪除原有 cue。一般 cue 的圖層排序、位置與回放仍交由現有 Direction 核心。

## 明確建立執行副本

清冊資料只是作者端的快捷製作器；沒有插入的 look **不是執行遊戲行為**。各引擎不應靜默捨棄未知 `characterComponents` 欄位。作者確實完成選定場次的普通 cue 插入並同意保留執行內容後，才能另建立執行副本：

```js
const {project: runtimeProject, warnings} =
  UGECharacterComponents.runtimeProjection(authorProject, {
    acknowledgeAuthoringOnly:true
  });
```

此動作重驗清冊及 Direction、只在新副本省略作者端清冊，保留已插入的普通演出、人物、素材與其他資料；回報未插入造型不會成為遊戲演出。原作者作品和清冊不動。引擎依其既有能力處理普通 cue 及實際核准素材檔；不支援演出的引擎仍拒絕而不假造效果。

## 作者介面

```js
const panel = UGECharacterComponentsUI.mount(host, {
  project, page: selectedPage,
  onChange(nextProject) { /* 由主工作台採用並記錄歷史 */ }
});
// 切換工作區或作品：
panel.destroy();
```

依序建立角色 profile、指定 slot／layer／用途／渲染角色、挑選核准素材並明確輸入幾何、逐層選擇完整 look，然後檢視普通 cue 並明確插入目前頁。可進階使用完整 JSON 明確修改或移除資料；無效匯入保持原內容可修正，不默默重置。所有合法修改傳回新作品副本，由宿主工作台管理提交、復原與版本歷史。選擇清冊或編輯造型不會自動改寫頁面；不讀取或上傳真實圖像。

## 驗收

`node --test tests/character-components.test.cjs` 核對安全核准素材引用、穩定 slot 與明確 layer、角色所有權、完整造型、顯式移除、幾何與既有 Direction.sample 的真實回放、中途切換與漸變、不可覆寫原稿、同時序重複／ID／容量／時長拒絕，及明確執行副本保留普通 cue；使用合成 1×1 PNG 驗證可支援的 Web 匯出。

`CHROMIUM_PATH=/path/to/chromium python tests/character_components_browser.py` 實際離線 Chromium 操作作者面板：建立角色／組件／核准變體／完整造型、預覽與插入／移除、同時序拒絕、資料修正、原作品不變、執行副本及銷毀，確認沒有外部請求。未以正式人物圖檔、未核准差分或真實圖片內容進行改造。
