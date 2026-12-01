# 變更紀錄

## 2026-12-01
- 新增 `pages/static/truck/tokens.css`：淺色／深色共用的設計 tokens，商家工作台與顧客點餐頁共用。
- `merchant.css`、`customer.css` 的寫死色碼改為 tokens；文字下限 12.5px。
- 商家首頁重做（`merchant-home.mjs`）：示意路線圖、下一站、今天的數字、待處理、接下來的行程。
- 手機底部分頁列；長說明預設收合；英文標籤改中文。
- 對比調整：accent、success 顏色加深，新增 `--on-accent`。
- 資料中心：新增資料改為可展開列；品牌診斷：人格分數改為橫條圖；貼文工作區：待確認草稿列表置頂。
- 修正：手機分頁列樣式與頁內分頁的 class 衝突。
