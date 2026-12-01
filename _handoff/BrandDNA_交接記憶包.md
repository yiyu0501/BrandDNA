# BrandDNA 交接記憶包

## 專案
- 行動餐車經營工作台，原始碼：github.com/ShaoYu625/BrandDNA，基準 commit `13598c0`（學長開發，部署在 Cloudflare）。
- 結構：`api/`（Worker + D1）、`pages/`（Cloudflare Pages），示範店家「海海人生行動餐車」（帳號 haihai）。
- 倉庫沒有 LICENSE；之後修改或延伸前，已決定先跟學長討論。

## 已完成的程式修正（以修正檔交付，尚未推送或部署）
1. 依賴鎖定：wrangler 4.164.0、workers-types 5.20261117.1、執行期測試用 miniflare 4.20260730.0。
2. 本機開發不再連到正式站：兩份 Pages 設定的 API 位址都指向正式 Worker，新增 `dev:foodtruck:api`、`dev:foodtruck:pages` 等指令改走 `127.0.0.1:8787`。
3. 移除沒有作用的 `TRUCK_MERCHANT_AUTH` 設定。
4. 出車預告：不再帶入已結束的場次、第一行不再是指令文字、排程晚於出攤時會提醒；共用邏輯在 `pages/static/truck/outing-timing.mjs`。
5. `api/src/routes/truck.ts`（1,824 行）拆成 `api/src/truck/` 底下 8 個模組，原路徑保留為對外介面。
6. 總覽頁改為以餐車照片為主角的版面。
7. 測試 73 個全過，型別檢查通過。

檔案：`branddna-fixes-vs-13598c0.patch`（`git apply` 套到 13598c0）、`BrandDNA-fixed-source.zip`。

## 待團隊處理
- 正式站預設密碼寫在公開的 README，需由部署者更改。
- PBKDF2 20,000 次是配合 Workers 免費方案 CPU 上限的刻意設定。
- 品牌照片來自新巨輪官網，僅限示範，公開使用前需取得授權。

## 下一步：整個 UI/UX 重建
- 全部打掉重做，成為一套一致的系統，不要分裂感。
- 要有地圖感、報表感、零售電商感；喜歡 Mini Motorways 風格的地圖概念。
- 登入後的主畫面以自己的餐車為主角，在地圖般的路上顯示下一站，同時保留主要功能。
- 風格：帥氣、真實、可商業化，以真實商業產品為依據再加入創意；避免玩具化、兒童化、遊戲化，以及 AI 生成感。
- 之後的功能（現在不做）：一年回顧，看這一年去過的所有地方。

## 2026-12-01 進度（本機 `/Users/yiyu/海海人生`，本機 git，尚未推送）
- 修正版原始碼已解開在專案根目錄，建立本機 git（基準 commit「Baseline」）。
- UI／UX 重建第一輪完成：tokens（含深色模式）、首頁示意路線圖、手機底部分頁列、說明收合、對比修正。細節見 `docs/開發紀錄.md`、`CHANGELOG.md`。
- 本機啟動：`.claude/launch.json` 的 foodtruck-api（8787）與 foodtruck-pages（8788）；改完前端後跑 `npm run render:pages`。
- 待辦：登入頁與顧客點餐頁目視檢查、各頁版面再重排、交付前 UI／UX 審查、e2e（需安裝 Playwright 瀏覽器）。
