---
name: nmking-google-classroom-connect
description: "Onboard and use the bundled Google Classroom MCP server. Complete this plugin's user-owned login, verify the selected account, and use its actual MCP tools without adding duplicate global servers."
---

# Google Classroom MCP

此外掛包含真正的 MCP 宣告。優先使用此外掛提供的獨立 MCP 識別名稱 `nmking-google-classroom`，不重複執行 codex mcp add、不覆寫使用者的全域設定，也不改用內建連接器或 CLI 後宣稱 MCP 成功。

## 現行連線

先讀 [connection.json](references/connection.json)，這是本版實際端點、傳輸與登入方式。
透過 Composio 第三方 MCP：先登入 Composio，再只授權 google_classroom。不是 Google 官方 MCP；不同服務的帳號和權限需分別確認。

使用者要求連接時，可在此外掛介面啟動登入，或執行 `codex mcp login nmking-google-classroom`。這是已安裝外掛的識別名稱，不需要另加全域伺服器。

## 安裝後登入與查證

### 1. 先檢查 Composio 登入與既有授權

只用此外掛已宣告的 MCP；已登入 Composio 就沿用。登入 Composio 與授權 Google Classroom 是兩個步驟，其他 Google 服務的授權不能代替。

先使用目前的 `COMPOSIO_SEARCH_TOOLS` 確認此服務及其唯讀身分工具，再讀 `COMPOSIO_MANAGE_CONNECTIONS` 實際 schema。只為 toolkit `google_classroom` 做唯讀 `list`。先確認實際工具 schema 提供唯讀的 list 或等效的純查詢。若該版本只能查詢兼建立連線、沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢。 不要替其他 toolkit 開授權。

- 相同帳號且 ACTIVE 時先沿用；多個帳號時先請使用者選擇。不要為已可用的連線重新授權。
- 授權等待中就接續；若仍有本次有效網址，按步驟 2 交接，不再 add。查詢失敗或狀態不明，不當成沒有連線。
- 只有確定沒有可用或待完成的連線，或確認失敗／過期且使用者選擇重試時，才說明 Composio 第三方與 Google 同意頁的權限。取得明確同意、再查一次狀態，確認仍沒有可用或待完成連線才使用該工具實際 schema，對 `google_classroom` 單獨執行一次 `add`。保留本次帳號識別與等待狀態，不另存授權網址。

### 2. 提供本次授權網址，結束本輪

從本次 toolkit 的結構化結果取得 `redirect_url`，不要只引用工具輸出的 instruction。核對是原始 Composio HTTPS 授權網址：主機須完全符合 `connect.composio.dev` 或 `app.composio.dev`，路徑以 `/link/` 開頭且有識別值，不含網址帳密、自訂連接埠或片段。不開啟或改寫網址，不拼接到 shell 指令。若缺少有效網址，回報無法提供連結，不編造網址、不再次新增。

取得有效網址後，立即在同一輪的一般助手回覆（本輪最終回覆）依下列格式交接。即使工具區收合也要看得見；不放進工具輸出、進度、可折疊區、行內反引號或程式碼區塊。中間一行必須替換成原樣完整網址，不截短；不要把「點擊」當必要步驟。只在對應的使用者對話顯示，不提供回呼網址。

> 請複製網址到瀏覽器中完成授權（請用你自己的預設瀏覽器，不要直接在 Codex 內點開）。
>
> ［本次 Google Classroom 授權的完整網址，單獨一行］
>
> 此連結限時有效。完成後請回覆「已完成」。

送出等待授權的回覆後結束本輪；不要輪詢、呼叫等待工具或執行服務工具，也不要自動操作瀏覽器。等使用者回覆後再查狀態；本輪結束不代表授權完成。

### 3. 使用者回來後重新查證

收到使用者回覆「已完成」後，下一輪先用 `COMPOSIO_MANAGE_CONNECTIONS` 的唯讀 `list` 查 toolkit `google_classroom`，不先輪詢或新增。先確認實際工具 schema 提供唯讀的 list 或等效的純查詢。若該版本只能查詢兼建立連線、沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢。

- 本次連線仍為 INITIATED／pending：回報仍在等授權，讓使用者完成後再回覆。只沿用已知仍有效的原連結，不重送新增。
- FAILED／確認過期：說明原因，重新查狀態並取得使用者明確同意後才重新授權。查詢失敗、沒有列出本次連線或使用者取消，都不自動新增。
- 核對本次選定的 `ACCOUNT_ID` 確為 ACTIVE，再執行服務的唯讀身分驗證。若新增時未回傳 ID，需從連線清單辨認本次帳號；有多個 ACTIVE 或帳號不明時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替。

只有本次選定的 ACTIVE 帳號才可執行唯讀身分驗證。先取得實際工具及 schema，確實綁定 `ACCOUNT_ID`；不能確認帳號或回應失敗時，不報成功。不用檔案、課程內容或寫入操作當作連線測試。

## 任務與驗證界線

- 先確認正確帳號與任務。密碼、驗證碼與 Passkey 只由使用者在服務的外部瀏覽器輸入。不得讀取、索取或回傳 Token、secret 或含授權碼的 OAuth 回呼網址；已核對的初始授權網址只放在本次的一般助手回覆，不另存到檔案、日誌或分享。
- 安裝只加入此外掛的 MCP，不自動替使用者確認 OAuth 同意、購買方案、啟用 GCP 或建立計費資源。新增／擴大權限仍須當次確認。
- OAuth 成功、工具清單或唯讀只代表各自階段，不是完整操作通過。寫入、刪除、部署與費用依本次任務授權，完整測試前先確認新建測試資料及清理範圍。
- 執行前讀目前工具清單與完整 schema；401／403／缺工具／帳號不符時停止該步並回報，不盲目重試或以另一方案補做。寫入結果不明先讀回，避免重複建立。
- [service.md](references/service.md) 與同目錄 service.json 保留舊版公開規格、CLI 選項及歷史測試結果。它們不是本版登入結果；若歷史端點或安裝命令與 connection.json 不同，以現行連線檔和已捆綁 MCP 為準，不照舊命令重複加伺服器。
- 保留原 test_result 日期與限制，依 report_contract 分別回報驗證結果及剩餘物件。不把 MCP 設定、套件安裝或原個人連線的測試誤稱為本外掛已通過帳號操作。

此套件由 NMKING 包裝，非服務供應商官方外掛；不代表 NMKING Chat 已完成相同整合。
