// Build-time text shared only by the three published Composio Google Skills.
// Each generated Skill remains self-contained.
export const googleTrialServices = new Set(["gmail", "google-drive", "google-classroom"]);

export function googleTrialPrompt(name) {
  return `開始試用 ${name}（我同意透過 Composio 啟動此服務的 Google 授權）`;
}

export function googleTrialStart(name) {
  return `### 開始試用：只啟動 ${name} 的授權

如果 Codex 明確帶入使用者對此外掛按下「開始試用」（有些版本顯示「立即試用」）的動作及所選服務，或使用者送出「${googleTrialPrompt(name)}」等明確指示，就視為同意啟動本次 ${name} 授權。Codex 原生「幫我用 ${name} 技能設定 ${name}」的使用者訊息，如果實際標註的是此外掛及其設定 Skill，也算首次啟動，不再重複詢問。光是安裝、開啟外掛、未送出的預填文字，或無法確定所指服務的「開始試用」，都不算同意；訊號不明時請使用者送出上述提示，不建立連線。

「開始試用」只允許為這個服務啟動授權流程，不等於已登入 Composio、在 Google 同意頁批准權限，或同意讀取內容、執行寫入、升級方案及替其他服務授權。操作登入與同意頁由使用者在自己的瀏覽器完成。

若必須先登入 Composio，記住本次已選服務及啟動意圖，在同一對話接續。使用者回覆「已完成」或「繼續認證」時先查實際狀態；只在能確認仍是原本明確啟動且未取消的流程時接續。「繼續認證」可以在本次流程內補發一次無法交接的授權網址，不是替使用者同意 Google 授權，也不涵蓋其他服務。`;
}

const googleIdentityChecks = {
  googledrive: "從實際工具找 Drive 的唯讀自身帳號資訊（about.get 或等效工具）。按實際 schema 只請求目前帳號的身分欄位（例如支援 fields 時用 user(emailAddress,displayName)），不列出或讀取任何檔案。",
  google_classroom: "從實際工具找 Classroom 的唯讀自身帳號資料（userProfiles.get 或等效工具）；若 schema 支援，指定目前帳號 me，而不是其他人。若既有授權未回傳 emailAddress，明確說信箱未驗證，不為了顯示信箱自動要求額外權限，也不查課程、作業或名冊。",
};

export const googleConsentBoundary = "密碼、驗證碼與 Passkey 只由使用者在服務的外部瀏覽器輸入。不得讀取、索取或回傳 Token、secret 或含授權碼的 OAuth 回呼網址；已核對的初始授權網址只放在本次的一般助手回覆，不另存到檔案、日誌或分享。";

export const googleStatusQuery = "先確認實際工具 schema 提供唯讀的 list 或等效的純查詢。若該版本只能查詢兼建立連線、沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢。查狀態不保證回傳授權網址。若工具回傳 session_id，依實際 schema 在本次後續查詢、新增、接續與驗證沿用同一個 session_id，不在接續時另開 session。";

export function googleMcpLogin(name) {
  return `若此外掛已登入且工具可用，沿用現有連線。若只是沒有載入工具，先確認此外掛已啟用，必要時開啟新對話；不能從缺工具推斷尚未登入或未授權 ${name}。

確認需要登入 Composio 時，只有 Codex 原生登入流程確實提供可交接給本輪使用者、屬於此外掛本次登入的有效初始授權網址，才在一般助手回覆單獨貼上經核對的完整 HTTPS 網址，請使用者「複製網址到自己的預設瀏覽器中完成登入，完成後回覆『已完成』」。不要貼 OAuth 回呼網址，也不要用 Google 服務的授權網址代替這個登入網址。

僅限已確認 Composio MCP 尚未登入、且不是 Google 授權已啟動的情況：若拿不到本次初始網址，請使用者在 Codex 桌面版的「外掛程式」找到 ${name}，依此外掛顯示的「連線／登入」提示開始，使用畫面提供的外部瀏覽器選項或複製初始網址，在自己的瀏覽器完成後回覆「已完成」。若畫面沒有登入入口，或沒有外部瀏覽器選項也拿不到網址，只說明目前限制、請使用者提供畫面；不猜網址，不把入口指向通用登入頁。Google 授權已是 INITIATED／pending 時一律走下方網址交接，不回外掛重新登入。

不要求使用者開啟 PowerShell 或終端機、執行命令、另加全域 MCP 或貼回瀏覽器回呼網址。告訴使用者之後也可回覆「繼續認證」接續本次流程。收到「已完成」或「繼續認證」後，先確認此外掛的 Composio MCP 已可用，再只查 ${name} 的授權狀態；若仍未登入，就沿用有效的本次登入入口，不把任何回覆當成已登入或同意重新授權。不要在 MCP 未連上時呼叫 Google 授權工具。`;
}

export function googleAuthorizationReply(service, toolkit) {
  return `新增授權的工具一回傳，就在同一輪取出本次 toolkit 的結構化結果中的 \`redirect_url\`（例如 \`data.results.${toolkit}.redirect_url\`；以實際 schema 為準）。如外層有 MCP 包裝，檢查 \`structuredContent\` 和 \`content\` 的文字項目；文字是 JSON 時先解析原始內容，不把「已完成請求」等摘要當成回傳內容，也不要只引用工具輸出的 instruction。若成功的單一服務新增結果只用文字顯示本次授權網址，可沿用其中唯一、明確且通過下方核對的原網址；有矛盾或多個候選就不擅自選。取得網址就直接交接，不先再查狀態、不先呼叫其他工具。

若查詢只回傳 INITIATED／pending，就查看同一對話中同一服務、同一筆授權嘗試的原始工具回傳；有連線 ID 時一併核對。不能辨認是哪一筆，或網址屬於不同使用者、服務或嘗試，就不交接。

核對是仍可用的原始 Composio HTTPS 授權網址：主機須完全符合 \`connect.composio.dev\` 或 \`app.composio.dev\`，路徑以 \`/link/\` 開頭且有識別值，不含網址帳密、自訂連接埠、片段或 OAuth 回呼的授權碼。不開啟或改寫網址，不拼接到 shell 指令。

- **已是相符的 ACTIVE**：沿用並做唯讀身分驗證，不新增。**找到本次有效原網址**：直接按下方格式貼出，不重送新增、不叫使用者回外掛登入。
- **本次網址確實取不回或已失效**：在使用者明確啟動 ${service} 授權的同一輪，或之後在同一流程要求「繼續認證」「重啟驗證」「再取一次」等同義操作時，先唯讀查同一個使用者、服務及本次授權進度。相符 ACTIVE 就沿用；若取回有效原網址就貼出。查詢成功、能辨認唯一的本次授權嘗試、確定未用過補發且沒有其他有效或身分不明的待完成連線時，直接依實際 schema 用 \`add\` 只為 \`${toolkit}\` 補發一次，不要求使用者再回覆固定句子。只看到 pending、查詢失敗或歷史不明都不夠；能辨認本次嘗試並確實取不回網址就可以補發，不必等到確定已過期。判定失效則需要供應商回報、回傳的有效期限已過，或使用者確認原頁顯示失效。
- **一次上限**：在呼叫 \`add\` 補發前，把本次流程的補發標記為已使用，後續回合沿用同一記錄。超時、回傳結果不明、沒拿到網址或被服務拒絕，都算已嘗試；換到新回合、連線 ID 改變或再次要求繼續認證都不重置。只在本次對話保留非機密的嘗試識別及是否補發；補發的新嘗試屬於同一流程，接續時辨認它，不拿另一筆 ACTIVE 頂替。若無法確認是否已補發、帳號或待完成的連線不明、使用者取消，或供應商阻擋，就停止新增並說明原因。不猜或拼接網址，不強制重連、登出、刪除舊連線或要求回外掛重新登入。

取得有效網址後，立即在同一輪的一般助手回覆（本輪最終回覆）依下列格式交接。即使工具區收合也要看得見；不放進工具輸出、進度、可折疊區、行內反引號或程式碼區塊。中間一行必須替換成原樣完整網址，不截短；不要把「點擊」當必要步驟。只在對應的使用者對話顯示，不提供回呼網址。

> 請複製網址到瀏覽器中完成授權（請用你自己的預設瀏覽器，不要直接在 Codex 內點開）。
>
> ［本次 ${service} 授權的完整網址，單獨一行］
>
> 此連結限時有效。完成後請回覆「已完成」；想接續先前流程，可回覆「繼續認證」。

送出等待授權的回覆後結束本輪；不要輪詢、呼叫等待工具或執行服務工具，也不要自動操作瀏覽器。等使用者回覆後再查狀態；本輪結束不代表授權完成。`;
}

export function resumeGoogleAuthorization(toolkit) {
  return `進入 Google 授權階段後，收到使用者回覆「已完成」或「繼續認證」後，下一輪先用 \`COMPOSIO_MANAGE_CONNECTIONS\` 的唯讀 \`list\` 查 toolkit \`${toolkit}\`，不先輪詢或新增。「繼續認證」等請求是接續已啟動的本服務流程，符合上方條件即可直接補發一次。只回覆「已完成」是要求查證，不單獨觸發補發。兩者都不代表 Google 授權成功。${googleStatusQuery}

- 本次連線仍為 INITIATED／pending：先找回並貼出有效原連結；取不回時，收到「繼續認證」就按上方規則單次補發，不把待完成一律當成不能補發。僅回覆「已完成」時，告知還未完成，可以回覆「繼續認證」接續。
- FAILED 或疑似過期：依上方規則查證原網址是否失效，不以一次工具錯誤當作失效。查詢失敗、沒有列出本次連線或使用者取消，都不因補發而新增。
- 核對本次選定的 \`ACCOUNT_ID\` 確為 ACTIVE，再執行服務的唯讀身分驗證。若新增時未回傳 ID，需從連線清單辨認本次帳號；有多個 ACTIVE 或帳號不明時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替。`;
}

export function googleServiceOnboarding(name, toolkit) {
  const identityCheck = googleIdentityChecks[toolkit];
  if (!identityCheck) throw new Error(`Missing identity check for ${toolkit}`);
  return `${googleTrialStart(name)}

### 1. 先檢查 Composio 登入與既有授權

只用此外掛已宣告的 MCP；已登入 Composio 就沿用。登入 Composio 與授權 ${name} 是兩個步驟，其他 Google 服務的授權不能代替。

${googleMcpLogin(name)}

先使用目前的 \`COMPOSIO_SEARCH_TOOLS\` 確認此服務及其唯讀身分工具，再讀 \`COMPOSIO_MANAGE_CONNECTIONS\` 實際 schema。只為 toolkit \`${toolkit}\` 做唯讀 \`list\`。${googleStatusQuery} 不要替其他 toolkit 開授權。

- 相同帳號且 ACTIVE 時先沿用；多個帳號時先請使用者選擇。不要為已可用的連線重新授權。
- 本次授權待完成，或只查到舊嘗試：走步驟 2 的原網址交接規則。查詢失敗或狀態不明，不當成沒有連線。
- 首次新增：已確認本次「開始試用」或其他明確啟動意圖，且查到沒有 ACTIVE 或待完成的連線，才說明這是 Composio 第三方整合、請以 Google 同意頁的權限為準；沿用本次啟動意圖，不再詢問同一件事。新增前再查一次，確認仍無 ACTIVE 或待完成連線，才依實際 schema 對 \`${toolkit}\` 單獨執行一次 \`add\`。既有嘗試的重產只依步驟 2 處理。保留本次帳號識別與等待狀態，不另存授權網址。

### 2. 提供本次授權網址，結束本輪

${googleAuthorizationReply(name, toolkit)}

### 3. 使用者回來後重新查證

${resumeGoogleAuthorization(toolkit)}

只有本次選定的 ACTIVE 帳號才可執行唯讀身分驗證。先取得實際工具及 schema，確實綁定 \`ACCOUNT_ID\`。${identityCheck} 只有工具成功回傳與本次選擇相符的身分，才回報「${name} 已連線並驗證成功」及實際信箱（若有）；若使用者指定信箱但未能核對，不宣稱已驗證該信箱。不用檔案、課程內容或寫入操作當作連線測試。`;
}
