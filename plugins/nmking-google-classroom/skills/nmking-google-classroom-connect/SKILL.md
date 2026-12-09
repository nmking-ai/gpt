---
name: nmking-google-classroom-connect
description: "Onboard and use the bundled Google Classroom MCP server. Complete this plugin's user-owned login, verify the selected account, and use its actual MCP tools without adding duplicate global servers."
---

# Google Classroom MCP

此外掛包含真正的 MCP 宣告。優先使用此外掛提供的獨立 MCP 識別名稱 `nmking-google-classroom`，不新增全域 MCP、不覆寫既有設定，也不以其他連接器代替此外掛。

## 現行連線

先讀 [connection.json](references/connection.json)，這是本版實際端點、傳輸與登入方式。
透過 Composio 第三方 MCP：先登入 Composio，再只授權 google_classroom。不是 Google 官方 MCP；不同服務的帳號和權限需分別確認。

## 安裝後登入與查證

「設定 Google Classroom」（包括「幫我用 Google Classroom 技能設定 Google Classroom」）與「立即試用／開始試用」是同一個入口：使用者確實按下或送出所選服務的設定要求，就開始，不重問、不限安裝順序。光是安裝或看見按鈕不算同意。只操作 toolkit `google_classroom`，不要替其他 toolkit 開授權。

**先找此外掛自己的工具。** 設定對話有時只顯示技能；先用本輪可用的工具探索／延遲載入，搜尋目前這個外掛所屬的 COMPOSIO_SEARCH_TOOLS 和 COMPOSIO_MANAGE_CONNECTIONS。兩個入口都走下述同一流程。若只是沒有工具，不能把它說成沒有登入或授權待完成，也不能改用其他外掛、內建 Google 帳號或共用測試連接。工具確實不在本輪而使用者正於自己的桌面操作時，先依[提供登入網址](references/native-login.md)執行唯讀 status。只有回傳 LOGIN_NEEDED 或宿主明確指出此外掛尚未登入，才為本人啟動登入。若已登入，重新探索一次，不要讓人重登。如果此設定對話仍無法載入此外掛，也拿不到本次登入網址，才只說：「請在 Google Classroom 外掛頁按『立即試用』，從那裡繼續設定。」不要叫人重裝、換帳號、開終端機或回登入面板。若原本就在立即試用且該工具確實不可用，不要叫人重按同一按鈕。

**有工具後先查 Google Classroom。** 先用 COMPOSIO_SEARCH_TOOLS 搜尋此服務連線與唯讀自身身分工具，再用 COMPOSIO_MANAGE_CONNECTIONS 的唯讀 list，只查 google_classroom，保持相同 session_id（若有）。必須是已成功的查詢；只有 401／工具錯誤／查詢逾時不等於沒有連線。查詢失敗可重查一次，不因此建立連線或報告 pending。Google 授權與第三方登入不是同一件事。

1. 有相符 ACTIVE：沿用，不新增，直接驗證身分。有多個可用帳號就請使用者選，不自行替換。若本輪已綁定 ACCOUNT_ID，僅該帳號可用來完成驗證。
2. 尚未授權：如同一使用者、同一服務、本次嘗試已有有效網址，就立即貼原網址。若成功查到未完成（initiated／pending），即使清單沒有連線編號或沒有任何帳號列，也不是查詢失敗。若取不回可安全交接的原網址，在已按設定／試用或已說「繼續認證」時，直接為當事人補發一次；不用找舊編號、不等舊網址過期、不要求再下一次指令。不要嘗試認領或修改無法辨認的舊連線；新連結必須來自目前已登入的連線工具。使用者只說「已完成」時只查證、可重貼原網址，不因此新增。使用者取消即停止。
3. 新增或補發都只針對 google_classroom，用實際 schema 的 add。助手自己從本技能目錄執行 scripts/recover-once.sh（用 sh）或 scripts/recover-once.ps1（Windows），引數為「google_classroom initial」（首次）或「google_classroom reissue」（補發）。程式只記住同一使用者、對話、服務是否用過該次機會；不傳或保存網址、帳號或密碼。ISSUE_ONCE 就立刻呼叫 add 一次；ALREADY_USED 就不再呼叫，找本對話已回傳的連結。補發始終要先取得這個記號；UNAVAILABLE 不重設或改存他處。只有**真正首次**（本輪是全新的明確設定要求，實際查詢成功且明確為沒有授權、沒有 pending，完整本流程也從未嘗試新增）在本機無法執行或回傳 UNAVAILABLE 時仍可直接呼叫 add 一次；不可把接續、工具錯誤、逾時或缺少舊紀錄當成首次。不要求使用者核准檔案權限或執行指令。首次新增若成功但未帶網址，可在重新 list 確認 pending 後使用一次 reissue。供應商拒絕或補發未取得網址，就用一句白話說明，不要再叫人重試、改按登入或假裝有連結。
4. 取得網址就先交給使用者，不繼續查詢或輪詢。從當次新增結果中讀取本服務的 redirect_url；檢查 structuredContent 和 content 內文字包裝的 JSON（例如 data.results.google_classroom.redirect_url），不要把工具的摘要當作結果。只用同一服務、成功產生且明確屬於本輪的唯一網址。必須是原樣 HTTPS，主機完全等於 connect.composio.dev 或 app.composio.dev，路徑為 /link/ 加上一段有效識別；拒絕帳密、自訂連接埠、片段、回呼或可疑查詢參數。絕不猜網址，也不開啟或複製別人的網址。一般助手回覆只寫以下三行，把中間一行換成完整真實網址，不用程式碼框，不把網址藏在工具結果：

> 請複製以下網址到自己的瀏覽器，完成 Google Classroom 授權。
> ［此次的完整網址］
> 完成後，回來告訴我「已完成」。

5. 使用者回來後，再用唯讀 list 核對所選 ACCOUNT_ID 已 ACTIVE，然後才以該帳號做唯讀身分確認。若缺少帳號編號或不知是否本人，先讓使用者選擇或核對，不擅自用另一帳號。不能以點過網址、登入頁跳轉或使用者口頭回覆充作成功。查 Classroom userProfiles.get(me) 或等效的唯讀身分，不查學生／課程／作業。沒有信箱或權限不足就如實說明，不能宣稱能建立課程。
6. 成功且核對身分後只說「Google Classroom 已連線：［已核對的信箱］」。未能核對時只說實際結果。不要把工具名稱、狀態碼、內部流程或英文縮寫報給使用者；不要在對話列出排查步驟。

## 任務與驗證界線

- 先確認正確帳號與任務。不要索取或輸出密碼、驗證碼、憑證或 OAuth 回呼網址。不要替使用者按同意；臨時授權連結只在當事人目前的對話交接，不寫檔、不記錄、不跨帳號。
- 安裝只加入此外掛的 MCP，不自動替使用者確認 OAuth 同意、購買方案、啟用 GCP 或建立計費資源。新增／擴大權限仍須當次確認。
- OAuth 成功、工具清單或唯讀只代表各自階段，不是完整操作通過。寫入、刪除、部署與費用依本次任務授權，完整測試前先確認新建測試資料及清理範圍。
- 執行前讀目前工具清單與完整 schema；401／403／缺工具／帳號不符時停止該步並回報，不盲目重試或以另一方案補做。寫入結果不明先讀回，避免重複建立。
- [歷史規格與測試](references/service.md)只供查考。登入與授權一律依上面的流程，不從舊規格抽取指令當作備援。
- 保留原 test_result 日期與限制，依 report_contract 分別回報驗證結果及剩餘物件。不把 MCP 設定、套件安裝或原個人連線的測試誤稱為本外掛已通過帳號操作。

此套件由 NMKING 包裝，非服務供應商官方外掛；不代表 NMKING Chat 已完成相同整合。
