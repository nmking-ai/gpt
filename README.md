# NMKING 外掛市集

供 Codex 引入的 Git 市集。**63 個來自 OpenAI 公開市集清單的外掛，加上 6 個 NMKING 自有外掛，共 69 項。**
官方清單項目直接指向原作者的固定 Git 版本；本儲存庫不重包或重新發布第三方外掛程式碼。

目前上架的 6 個 NMKING 自有外掛都**包含真正的 MCP 宣告**，不只提供操作指南。
安裝後 Codex 可直接載入該服務的 MCP，並提供登入引導；不必另外手動新增伺服器。
每個套件有不同的 `nmking-<service>` MCP 識別名稱，不覆寫既有全域設定。

帳號授權仍須由使用者在瀏覽器核對並確認。安裝設定、登入完成、工具可用與實際操作成功
是不同階段，不代表所有服務都已替新使用者授權或完成實測。

## 加入市集

在 Codex「外掛程式 → 新增外掛市集」填入：

| 欄位 | 內容 |
| --- | --- |
| 來源 | `nmking-ai/gpt` |
| Git 參照 | `main`；固定版本可用 `v0.5.10` |
| 稀疏路徑 | 留空 |

加入後選擇 **NMKING 外掛市集**，只安裝需要的服務，再於該外掛選擇連接／登入。不要只取
`plugins/nmking-connect`，那是舊版整合包；若使用稀疏路徑，需包含
`.agents/plugins` 及所需的個別外掛目錄。

支援相關命令的 Codex CLI 也可使用，例如只安裝 Padlet：

```sh
codex plugin marketplace add nmking-ai/gpt --ref main
codex plugin add nmking-padlet@nmking-plugins
codex mcp login nmking-padlet
```

已加入 `main` 市集時，先更新清單：

```sh
codex plugin marketplace upgrade nmking-plugins
```

新安裝請使用正式來源 `nmking-ai/gpt`。市集內部名稱仍是 `nmking-plugins`，來源切換不會變更外掛授權。

固定在舊版的 Git 參照需改成 `main` 或 `v0.5.10`，才會取得新版外掛。更新市集不會自動安裝或解除
安裝外掛、更換登入身分、共用授權，或替換已安裝的包。可在外掛介面個別管理已安裝的服務。

## 官方清單項目

清單來自 [OpenAI 的一般市集](https://github.com/openai/plugins/blob/981b02c0c44058b595f3b4180002c3ae3c806d40/.agents/plugins/marketplace.json) 與
[API Key 市集](https://github.com/openai/plugins/blob/981b02c0c44058b595f3b4180002c3ae3c806d40/.agents/plugins/api_marketplace.json)。
去重後的來源清單記錄 66 項（62 項指向 OpenAI 儲存庫，4 項指向原合作夥伴的儲存庫）。
兩份清單同名時使用一般市集的項目；原名稱、分類和安裝時／使用時的授權設定均保留。
每項來源與版本均記錄在 [catalog/openai-marketplaces.json](catalog/openai-marketplaces.json)。

本市集的 Google 服務只列 NMKING 的 Gmail、Google Drive、Google Classroom。
Google Calendar、Google Colab 不列在新版市集，匯入的 Gmail、Calendar、Drive 也不列；
非 Google 項目不變。例如 Vercel 仍只上架 `vercel`，`nmking-vercel` 原始包保留在
儲存庫與舊版標籤。這不會改變 OpenAI 官方市集。從自訂市集選裝上游包
不等於透過 Codex 內建的 OpenAI 市集安裝；帳號功能、工具、授權和可用性仍受客戶端、
工作區政策和供應商限制。如果需要官方內建身分或已連結的帳號，請從 OpenAI 原生市集選用。

## 登入方式

| 服務 | 安裝後的登入方式 |
| --- | --- |
| Padlet、Kahoot!、Netlify | 連接官方遠端 MCP，由 Codex 啟動 OAuth，使用者在瀏覽器登入並確認權限。 |
| Gmail、Google Drive、Google Classroom | 透過 Composio 第三方 MCP；由每位使用者先登入 Composio，再個別確認所選 Google 服務與帳號的授權。 |

## 6 項 NMKING 服務

| 圖示 | 服務 | 獨立外掛名稱 |
| --- | --- | --- |
| ![Padlet](plugins/nmking-padlet/skills/nmking-padlet-connect/assets/icon.svg) | [Padlet](plugins/nmking-padlet/README.md) | `nmking-padlet` |
| ![Kahoot!](plugins/nmking-kahoot/skills/nmking-kahoot-connect/assets/icon.svg) | [Kahoot!](plugins/nmking-kahoot/README.md) | `nmking-kahoot` |
| ![Netlify](plugins/nmking-netlify/skills/nmking-netlify-connect/assets/icon.svg) | [Netlify](plugins/nmking-netlify/README.md) | `nmking-netlify` |
| ![Google Classroom](plugins/nmking-google-classroom/skills/nmking-google-classroom-connect/assets/icon.svg) | [Google Classroom](plugins/nmking-google-classroom/README.md) | `nmking-google-classroom` |
| ![Google Drive](plugins/nmking-google-drive/skills/nmking-google-drive-connect/assets/icon.svg) | [Google Drive](plugins/nmking-google-drive/README.md) | `nmking-google-drive` |
| ![Gmail](plugins/nmking-gmail/skills/nmking-gmail-connect/assets/icon.svg) | [Gmail](plugins/nmking-gmail/README.md) | `nmking-gmail` |

例如安裝 Padlet 後，在新對話輸入：

> 完成 Padlet MCP 的登入連線。沿用正確帳號，先做唯讀確認；需要新增或擴大權限時，先讓我確認。

Gmail、Google Drive、Google Classroom 沿用 **Composio 第三方 MCP** 方案，不是 Google 官方 MCP。
可按任意順序安裝。個別外掛先查同一 Composio 帳號下對應服務已有的授權，有相符的 ACTIVE 連線就沿用；
先裝 Drive 不會替 Gmail 授權，Gmail 也不會重做 Drive 授權。若 Codex 要求登入 Gmail 的 MCP，
沿用原本的 Composio 帳號，再由 Gmail 引導查現有 Gmail 授權。

三款的引導都不要求使用者執行指令。Composio 尚未連線時，依 Codex 外掛的原生連線提示；
Google 授權網址由一般回覆交付，請複製到自己的瀏覽器。完成後回覆「已完成」；也可以回覆「繼續認證」接續查證。
Google 授權若已開始，不必回外掛重新登入。有有效原網址就沿用；若取不回，可在同一對話明確要求為該服務再取一次連結。外掛會先查狀態，不會取消已連線的帳號。
點「開始試用」若只開啟預填對話，請送出畫面上的文字；這同意啟動所選服務的授權，但不替你在 Google 同意頁批准權限。
三者仍用原本的共用入口，
市集下架其他服務不會限制共用入口能探索的工具。本版不更換授權或 MCP 端點，
也不代表已重新完成 Windows 市集版的 Google OAuth 驗收。
實際端點、傳輸與登入方式以各外掛的 `references/connection.json` 為準，
不能把舊規格的安裝命令再加成重複的全域 MCP。

## 新增與更新

往後新服務一律建立獨立外掛。各自管理版本、圖示、MCP 設定、登入 Skill 與服務文件；
不再只加進舊版總覽。請看 [新增服務規則](docs/ADDING_A_SERVICE.md)。

使用 Node.js 20.19 以上版本，不需 npm 相依套件：

```sh
npm run build:services
npm test
npm run check
```

平常建置與檢查不連網、不執行帳號授權。`catalog/openai-marketplaces.json` 固定上游外掛來源，
`catalog/services.json` 控制 NMKING 的清單、各服務版本與同服務的來源選擇
（`superseded_by` 使用上游、`prefer_local` 保留原 NMKING 套件）。
`listed: false` 只下架 NMKING 套件，`exclude_upstream` 排除指定上游項目；不刪除原始包或來源清冊。
`catalog/connections.json` 控制現行 MCP 端點、傳輸與登入方式。產生 portable `mcp.json`
及相容格式 `.mcp.json`，並在 manifest 中明確引用；不把憑證寫進套件。
每個外掛自己的 `references/service.md`、`service.json` 保留歷史文件，建置不會從舊包覆寫它們。
只修改某項服務時，僅提高該服務版本，再建置與驗證。

`sync:connect` 是舊版整合包的公開文件匯入器，不會發布到各獨立外掛。
不要為了更新文件而改寫原有 `tested_on`、執行 Google 授權或重跑真實資源測試。

## 舊版與來源

舊版 [NMKING Connect 整合包](plugins/nmking-connect/) 與固定標籤 `v0.1.0`、`v0.1.1` 保留，
但新版主清單不再列舊整合包。未在現行市集上架的 7 個 NMKING 套件與文件也保留：
[Canva](plugins/nmking-canva/README.md)、[GitHub](plugins/nmking-github/README.md)、
[Notion](plugins/nmking-notion/README.md)、[Vercel](plugins/nmking-vercel/README.md)、
[Cloudflare](plugins/nmking-cloudflare/README.md)、
[Google Colab](plugins/nmking-colab/README.md)、[Google Calendar](plugins/nmking-google-calendar/README.md)。
需要舊清單時，可參考 [v0.4.0 固定版](https://github.com/nmking-ai/gpt/tree/v0.4.0)
或仍列有 Calendar、Colab 的 [v0.5.1 固定版](https://github.com/nmking-ai/gpt/tree/v0.5.1)。
切換市集版本不會替使用者解除安裝或轉移 OAuth；切換套件時請依客戶端提示個別核對授權。
需要舊整合包時可使用原固定版本；新使用者請選個別服務。

- [原始網頁連線規格](https://ai.nmking.io/connect)
- [圖示來源與授權](third_party/simple-icons/README.md)

本儲存庫是 **使用者自行加入的自訂市集**，不是 OpenAI 內建公開目錄的上架／審查結果。
NMKING 自有指南由 NMKING 整理，非第三方服務供應商官方外掛；上游外掛仍由原作者發布。
品牌名稱與商標屬各自權利人。

## 版本紀錄

- `0.5.10`：Gmail `0.2.8`、Drive 與 Classroom `0.2.6`。安裝後的「設定」與外掛頁的「立即試用」使用同一個服務；需要授權就把網址貼在對話。若該版桌面程式無法在設定對話載入服務，會直接指向「立即試用」，不用重新安裝或更換帳號。

- `0.5.9`：Gmail `0.2.7`、Drive 與 Classroom `0.2.5`。回覆「繼續認證」即可接續；已有有效網址就貼原網址，確認同一筆授權取不回網址就直接補發一次，完整網址貼在對話供複製。「已完成」只查證，不觸發補發。不改 MCP 端點或 Google 權限。
- `0.5.8`：Gmail `0.2.6`、Drive 與 Classroom `0.2.4`。從原始授權工具回傳直接交接網址，缺網址時支援使用者明確要求單次補發；不改 MCP 端點、既有授權或市集清單。
- `0.5.7`：Gmail `0.2.5`、Drive 與 Classroom `0.2.3`。「開始試用」明確指定服務；待完成的授權會在對話交接有效原網址，僅在確認失效且使用者同意後重產一次；最後只驗證該服務的帳號。MCP 端點及市集清單不變。
- `0.5.6`：Gmail `0.2.4`、Drive 與 Classroom `0.2.2`。登入改走外掛介面，不再提示終端機指令；「繼續認證」只接續查證，不重送授權。MCP 端點及市集清單不變。
- `0.5.5`：Gmail `0.2.3`、Drive 與 Classroom `0.2.1`。新授權的網址放在一般助手回覆，請使用者複製到預設瀏覽器；回覆「已完成」後先查狀態，不在背景等待。MCP 端點及市集清單不變。
- `0.5.4`：Gmail 套件 `0.2.2`，只簡化安裝畫面的說明。授權引導、MCP 設定與市集清單不變。
- `0.5.3`：Gmail 套件 `0.2.1`，新增預設瀏覽器引導、既有授權沿用及唯讀身分驗證；
  不限制 Drive、Classroom、Gmail 的安裝順序，其他套件與市集清單不變。
- `0.5.2`：Google 服務只保留 Gmail、Drive、Classroom，皆沿用 Composio；從本市集下架 Calendar、Colab，其他 66 項不變。
- `0.5.1`：恢復 NMKING Gmail、Google Calendar、Google Drive 原套件，並從本市集清單移除同服務的 3 個上游項目。保留 63 個上游及 8 個 NMKING 項目；Classroom、Colab 與其餘外掛不變。
- `0.5.0`：從最新清單下架 8 個已有上游版本的 NMKING 重複項目，保留 66 個上游項目及 5 個 NMKING 項目。
- `0.4.0`：合併兩份公開 Codex 官方市集清單，新增 66 個有固定來源的外掛項目；13 個 NMKING 包不變。
- `0.3.0`：13 個服務加入真正的 MCP 宣告，外掛各為 `0.2.0`；包含 12 個遠端 OAuth 連線及 1 個官方 Colab 本機 MCP，附個別登入引導。
- `0.2.0`：主市集拆為 13 個可獨立安裝的服務圖示；每個服務外掛初版為 `0.1.0`。
- `0.1.1`：補上舊整合包的清單、輸入區與 Skill 圖示。
- `0.1.0`：首次發布 13 項服務的整合指南。

## 聯絡

小霸王有限公司 · [NMKING AI Gateway](https://ai.nmking.io)

- LINE：[@nmkingtw](https://line.me/R/ti/p/%40nmkingtw)
- Email：nmkingtw@gmail.com
