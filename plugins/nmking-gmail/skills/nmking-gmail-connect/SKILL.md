---
name: nmking-gmail-connect
description: "Onboard and use the bundled Gmail MCP server. Complete this plugin's user-owned login, verify the selected account, and use its actual MCP tools without adding duplicate global servers."
---

# Gmail MCP

此外掛包含真正的 MCP 宣告。優先使用此外掛提供的獨立 MCP 識別名稱 `nmking-gmail`，不重複執行 codex mcp add、不覆寫使用者的全域設定，也不改用內建連接器或 CLI 後宣稱 MCP 成功。

## 現行連線

先讀 [connection.json](references/connection.json)，這是本版實際端點、傳輸與登入方式。
透過 Composio 第三方 MCP：先登入 Composio，再只授權 gmail。不是 Google 官方 MCP；不同服務的帳號和權限需分別確認。

先檢查現有登入與授權。此引導只使用使用者電腦的預設瀏覽器；不透過 Codex 內建瀏覽器，也不接管 Codex 原生連線按鈕。

## 安裝後登入與查證

### 1. 先檢查 Composio 登入

只使用此外掛的 `nmking-gmail` MCP。若現有登入有效，直接沿用，不重新登入或登出。只有確定未登入時，才讓使用者在自己的電腦上使用下方的外部瀏覽器流程。Composio 登入成功不等於 Gmail 已授權。

先裝 Drive 或 Classroom、再裝 Gmail 也可以，不限制安裝順序。不要把其他外掛的登入狀態當成 `nmking-gmail` 的登入狀態，也不複製它們的憑證或要求重新授權它們。若 Gmail 的 MCP 需要登入，請使用者沿用原本的 Composio 帳號；登入後先查本帳號的 Gmail 連線，有相符的 ACTIVE 就沿用。Drive、Classroom 的授權不能代替 Gmail；沒有 Gmail 授權才請使用者確認是否新增 Gmail。

- 已確認本機 CLI 可用、能找到 `nmking-gmail`、且與桌面外掛使用相同設定時，請使用者在本機終端機執行 `codex mcp login nmking-gmail`，由 CLI 請作業系統開啟預設瀏覽器。若 CLI 未自動開啟，請使用者從終端機複製初始授權網址到自己的預設瀏覽器，不在對話中點開。
- 若目前 CLI 支援 `--no-browser`，使用者也可自行在本機終端機執行 `codex mcp login nmking-gmail --no-browser`。把初始授權網址複製到預設瀏覽器；若終端機提示回呼，回呼網址只能貼回本機 CLI 的隱藏輸入，不可貼進對話。
- Windows 市集版若找不到 CLI、設定檔不一致、或無法確認原生按鈕會開外部瀏覽器，停止登入並回報目前限制。不要嘗試未驗證的按鈕、遠端主機、Codex 內建瀏覽器或另加全域 MCP 作替代。登入完成後重新確認此外掛的 MCP 狀態。

### 2. 只查 Gmail，先沿用現有授權

用該 MCP 的實際 schema。第一個 Composio meta-tool 用 `COMPOSIO_SEARCH_TOOLS`，查詢語意只限「確認 Gmail 連線與唯讀帳號驗證工具」。接著呼叫 `COMPOSIO_MANAGE_CONNECTIONS` 的 `list`，只查 toolkit `gmail`。即使共用入口列出其他工具，也忽略；不要替其他 toolkit 開授權。

- **一個相符的 ACTIVE 帳號**：沿用，直接到步驟 5，不要求再次授權。若使用者指定信箱而連線身分不明，先以唯讀驗證核對；不同信箱就停止並請使用者選擇，不擅自切換或新增。
- **多個 ACTIVE 帳號**：請使用者選擇本次要驗證的帳號。確認前不新增、不替使用者做選擇、不執行 Gmail 工具。
- **本次連線為 initiated／pending**：保留現有嘗試，等待使用者完成後到步驟 4；只沿用仍有效的本次連結。狀態不明、等待逾時或清單未讀取成功，不等於沒有連線；先重查，不重送新增。
- **沒有可用或待完成的 Gmail 連線**：才到步驟 3。已確認過期或 FAILED 時，說明原因，等使用者選擇是否重試；取消則停止本次 Gmail 流程，保留原有 MCP 登入和其他授權，不自動重試。

### 3. 單次同意後，在預設瀏覽器授權 Gmail

先確認有可用的外部瀏覽器路徑。要新增或重授權時只詢問一次：「Gmail 透過第三方 Composio 連線。Google 授權可能允許讀取、寄送、修改或刪除郵件，請以 Google 同意頁實際列出的權限為準。是否繼續授權 Gmail？」本引導的驗證只查帳號，不代表 OAuth 本身是唯讀。

明確同意後再查一次 Gmail 連線，避免重複建立；若仍無可用或待完成連線，才依實際 schema 呼叫一次 `COMPOSIO_MANAGE_CONNECTIONS` 的 `add`，只含 `gmail`，不擴大範圍。保留本次嘗試與回傳的帳號識別（如果有），不要持久保存完整授權網址、回呼、Token 或 secret。

對本次 Gmail 回傳的 `redirect_url`，核對是 Composio 的 HTTPS 授權頁（`connect.composio.dev` 或 `app.composio.dev` 的 `/link/`，不可有網址帳密或自訂連接埠）；不自行改寫。若目前執行環境提供**已知會在使用者電腦上開預設瀏覽器**的操作，就用它開啟；否則僅提供目前使用者複製原網址到自己預設瀏覽器的文字備援，**不要當成可能進入內嵌分頁的可點擊連結**。不拼接網址成 shell 指令，也不使用 Codex 內建瀏覽器、內嵌分頁或自動操作登入、帳號選擇及 Google 同意畫面。

### 4. 回到原流程，重新查證狀態

使用者在外部瀏覽器完成後，接續原流程，不再要求相同的同意。若當前 schema 提供 `COMPOSIO_WAIT_FOR_CONNECTIONS`，只等待 `gmail`；若沒有，直接查 Gmail 清單。等待結果不是授權證明；無論是否有等待工具，都要再次呼叫 `COMPOSIO_MANAGE_CONNECTIONS` 的 `list`，確認本次連線的 `ACCOUNT_ID` 已為 ACTIVE，再往下。若新增時未提供 ID，重新列出並核對這次授權的帳號；不明確時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替。

仍在等待時就回報未完成，不反覆輪詢或重建。若確認網址過期，重試前重新查清單，使用者確認後只重做步驟 3 的 Gmail 授權，不重作 Composio MCP 登入。若 401，指出是哪一段需要重新驗證；若 403，指出是權限不足，不偷換另一個帳號。取消時保留有效的 MCP 和其他既有授權。

### 5. 用實際 Gmail 工具做唯讀帳號驗證

只從目前插件的實際工具及 schema 選用 `GMAIL_GET_PROFILE` 或 `GMAIL_WHO_AM_I` 其中一個，按照 Composio 實際參數綁定本輪選定的 ACTIVE `ACCOUNT_ID`，不要猜參數、使用預設帳號或硬編碼 ID。若工具不存在、不能綁定帳號、回應內層失敗、沒回傳信箱或與使用者指定信箱不符，不宣稱成功，也不讀信作替代。

僅在收到成功的帳號資料且符合選定身分後回覆：「Gmail 已連線並驗證成功：［實際信箱］（ACTIVE）」，有顯示名稱才補上。註明只做身分驗證，沒有讀取、修改、刪除或寄送郵件。

共用 Composio 端點的服務限制不因這份引導而改變；本流程只操作 Gmail。

## 任務與驗證界線

- 先確認正確帳號與任務。密碼、驗證碼與 Passkey 只由使用者在服務的外部瀏覽器輸入。不得讀取、索取或回傳 Token、secret 或含授權碼的 OAuth 回呼網址；初始 Gmail 授權連結只可提供給目前使用者作本次開啟，不另存、記錄或分享。
- 安裝只加入此外掛的 MCP，不自動替使用者確認 OAuth 同意、購買方案、啟用 GCP 或建立計費資源。新增／擴大權限仍須當次確認。
- OAuth 成功、工具清單或唯讀只代表各自階段，不是完整操作通過。寫入、刪除、部署與費用依本次任務授權，完整測試前先確認新建測試資料及清理範圍。
- 執行前讀目前工具清單與完整 schema；401／403／缺工具／帳號不符時停止該步並回報，不盲目重試或以另一方案補做。寫入結果不明先讀回，避免重複建立。
- [service.md](references/service.md) 與同目錄 service.json 保留舊版公開規格、CLI 選項及歷史測試結果。它們不是本版登入結果；若歷史端點或安裝命令與 connection.json 不同，以現行連線檔和已捆綁 MCP 為準，不照舊命令重複加伺服器。
- 保留原 test_result 日期與限制，依 report_contract 分別回報驗證結果及剩餘物件。不把 MCP 設定、套件安裝或原個人連線的測試誤稱為本外掛已通過帳號操作。

此套件由 NMKING 包裝，非服務供應商官方外掛；不代表 NMKING Chat 已完成相同整合。
