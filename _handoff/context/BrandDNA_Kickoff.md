# BrandDNA 開工基準

2026 年 11 月 18 日｜團隊討論稿

## 我們要驗證的事

BrandDNA 要和真實餐車洽談、試用並解決營運問題，並以 U-start 創新創業計畫為申請目標。團隊目前優先看行銷分析。廷宇希望驗證會員與回購的價值。先把商家現有的行銷操作做順，再用訪談和試用決定功能的優先順序。

## 第一輪建議

| 優先級 | 工作 | 驗收或升級條件 |
|---|---|---|
| P0 | 取得與學長共識，建立隔離的本機或測試環境。訪談 3 家餐車，完成 1 條商家 UI／UX 流程。 | 店家能自行完成一次指定任務，記下卡住的位置、耗時、求助次數和店家是否願意再用。 |
| P1 | 依訪談結果選一個分析用途，例如看出哪類貼文值得再做，或從出攤計畫產生一篇可用貼文。 | 至少有店家願意用自己的實際營運情境試用，說得出它如何改變下一次決策。 |
| P2 | 會員、回購、分群推播。現有功能先留著，待團隊決定是否擴做。 | 確認店家有回購問題、願意經營會員、有合適的資料和聯絡方式，再決定最小試做內容。 |

先用「輸入出攤地點、日期與主打品項 → 產生一篇可編輯的貼文 → 複製發布或排程」作為第一條 UI／UX 候選。若訪談顯示店家主要困難是看不懂成效，改以「看懂上次結果 → 決定下次發什麼」為主。

## 餐車訪談紀錄

請店家說明最近一次實際出攤，並在願意的情況下展示平常用的工具。

- 地點和活動怎麼定？消息怎麼通知熟客？最近一次花多久？
- 怎麼知道貼文、活動或優惠有沒有帶來客人？拿不到什麼資料？
- 有沒有做回購或集點？上一次想找回曾來過的客人時怎麼做？
- 現有做法最常在哪一步卡住？如果挑一家試用，下次出攤願不願意一起測這一步？

每場留下現行流程、實際痛點、可觀察的指標、是否願意試用。對外簡報使用可公開或匿名的資料。

## 開發與 GitHub

- 目前新版是 [migration/foodtruck](https://github.com/ShaoYu625/BrandDNA/tree/migration/foodtruck)，基準提交 `13598c0`。預設 `main` 還是 Flask 初版，[PR #1](https://github.com/ShaoYu625/BrandDNA/pull/1) 尚待合併。
- 新版採 Nunjucks、原生 JavaScript／CSS、TypeScript Worker、Cloudflare Pages、D1 和 Durable Objects。試跑時先確認 Pages 指向本機 Worker。
- 沒有原倉庫寫入權限時，從新版建立個人工作分支，commit 後推到自己的 fork，再提 PR。PR #1 合併後，後續工作以新版 main 為基準。首個 PR 放入修改理由、手機與桌機前後對照及驗收步驟。
- 廷宇的 GitHub 學習順序為 branch → commit → push → PR → review。第一次用自己的設計、提交和 PR 紀錄完成真實貢獻。
- 和學長確認第一輪分工、誰審 PR、誰管測試與正式部署，以及署名、作品集、程式和品牌素材的使用範圍。

## U-start 準備

截至 2026 年 11 月 18 日，官方網站顯示 115 年度期程，尚未查到 116 年度第一階段須知。前一年度規則可用於估算，不代替新年度公告。校方窗口可先詢問臺北市立大學研發處研發企劃組，確認校內收件、是否輔導送件、團隊資格與文件。

提案資料從訪談、現行做法及成本、原型實測、試用意願、付費意願與團隊分工累積。把實測成果、店家意願和仍待驗證的假設寫清楚。

[U-start 官方網站](https://ustart.yda.gov.tw/) · [臺北市立大學創新育成辦法](https://hesp.utaipei.edu.tw/var/file/108/1108/img/1985/327979589.pdf)

## 個人 GitHub 首頁草稿

> Hi, I’m Eric. I’m a marketing and management student at the University of Taipei. I build tools for campus operations, live events, and marketing analysis. My projects include a photo booth for campus events, ODFlow for student organizations, and a cross-border e-commerce marketing dashboard.

建議首頁先放三項作品。每項用一兩句說明問題、你的工作和能看的成果。

- [ODFlow Web Demo](https://github.com/yiyu0501/odflow-web-demo)
- [校園拍貼機](https://github.com/yiyu0501/photobooth_yiyu)
- [Viva Victors 行銷儀表板](https://github.com/yiyu0501/Marketing-Dashboard_VivaVictors)

BrandDNA 待第一項正式貢獻完成後，附上 PR 或可公開的設計說明。
