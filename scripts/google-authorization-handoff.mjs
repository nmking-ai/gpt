// Build-time text shared only by the three published Composio Google Skills.
// Each generated Skill remains self-contained.
export const googleConsentBoundary = "密碼、驗證碼與 Passkey 只由使用者在服務的外部瀏覽器輸入。不得讀取、索取或回傳 Token、secret 或含授權碼的 OAuth 回呼網址；已核對的初始授權網址只放在本次的一般助手回覆，不另存到檔案、日誌或分享。";

export const googleStatusQuery = "先確認實際工具 schema 提供唯讀的 list 或等效的純查詢。若該版本只能查詢兼建立連線、沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢。";

export function googleMcpLogin(name) {
  return `若此外掛已登入且工具可用，沿用現有連線。若只是沒有載入工具，先確認此外掛已啟用，必要時開啟新對話；不能從缺工具推斷尚未登入或未授權 ${name}。

確認需要登入 Composio 時，只有 Codex 原生登入流程確實提供可交接給本輪使用者、屬於此外掛本次登入的有效初始授權網址，才在一般助手回覆單獨貼上經核對的完整 HTTPS 網址，請使用者「複製網址到自己的預設瀏覽器中完成登入，完成後回覆『已完成』」。不要貼 OAuth 回呼網址，也不要用 Google 服務的授權網址代替這個登入網址。

若拿不到本次初始網址，請使用者在 Codex 桌面版的「外掛程式」找到 ${name}，依此外掛顯示的「連線／登入」提示開始，使用畫面提供的外部瀏覽器選項或複製初始網址，在自己的瀏覽器完成後回覆「已完成」。若畫面沒有登入入口，或沒有外部瀏覽器選項也拿不到網址，只說明目前限制、請使用者提供畫面；不猜網址，不把入口指向通用登入頁。

不要求使用者開啟 PowerShell 或終端機、執行命令、另加全域 MCP 或貼回瀏覽器回呼網址。告訴使用者之後也可回覆「繼續認證」接續本次流程。收到「已完成」或「繼續認證」後，先確認此外掛的 Composio MCP 已可用，再只查 ${name} 的授權狀態；若仍未登入，就沿用有效的本次登入入口，不把任何回覆當成已登入或同意重新授權。不要在 MCP 未連上時呼叫 Google 授權工具。`;
}

export function googleAuthorizationReply(service) {
  return `從本次 toolkit 的結構化結果取得 \`redirect_url\`，不要只引用工具輸出的 instruction。核對是原始 Composio HTTPS 授權網址：主機須完全符合 \`connect.composio.dev\` 或 \`app.composio.dev\`，路徑以 \`/link/\` 開頭且有識別值，不含網址帳密、自訂連接埠或片段。不開啟或改寫網址，不拼接到 shell 指令。若缺少有效網址，回報無法提供連結，不編造網址、不再次新增。

取得有效網址後，立即在同一輪的一般助手回覆（本輪最終回覆）依下列格式交接。即使工具區收合也要看得見；不放進工具輸出、進度、可折疊區、行內反引號或程式碼區塊。中間一行必須替換成原樣完整網址，不截短；不要把「點擊」當必要步驟。只在對應的使用者對話顯示，不提供回呼網址。

> 請複製網址到瀏覽器中完成授權（請用你自己的預設瀏覽器，不要直接在 Codex 內點開）。
>
> ［本次 ${service} 授權的完整網址，單獨一行］
>
> 此連結限時有效。完成後請回覆「已完成」；想接續先前流程，可回覆「繼續認證」。

送出等待授權的回覆後結束本輪；不要輪詢、呼叫等待工具或執行服務工具，也不要自動操作瀏覽器。等使用者回覆後再查狀態；本輪結束不代表授權完成。`;
}

export function resumeGoogleAuthorization(toolkit) {
  return `收到使用者回覆「已完成」或「繼續認證」後，下一輪先用 \`COMPOSIO_MANAGE_CONNECTIONS\` 的唯讀 \`list\` 查 toolkit \`${toolkit}\`，不先輪詢或新增。「繼續認證」只表示接續並查狀態，不代表已授權或同意重新授權。${googleStatusQuery}

- 本次連線仍為 INITIATED／pending：回報仍在等授權，讓使用者完成後再回覆。只沿用已知仍有效的原連結，不重送新增。
- FAILED／確認過期：說明原因，重新查狀態並取得使用者明確同意後才重新授權。查詢失敗、沒有列出本次連線或使用者取消，都不自動新增。
- 核對本次選定的 \`ACCOUNT_ID\` 確為 ACTIVE，再執行服務的唯讀身分驗證。若新增時未回傳 ID，需從連線清單辨認本次帳號；有多個 ACTIVE 或帳號不明時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替。`;
}

export function googleServiceOnboarding(name, toolkit) {
  return `### 1. 先檢查 Composio 登入與既有授權

只用此外掛已宣告的 MCP；已登入 Composio 就沿用。登入 Composio 與授權 ${name} 是兩個步驟，其他 Google 服務的授權不能代替。

${googleMcpLogin(name)}

先使用目前的 \`COMPOSIO_SEARCH_TOOLS\` 確認此服務及其唯讀身分工具，再讀 \`COMPOSIO_MANAGE_CONNECTIONS\` 實際 schema。只為 toolkit \`${toolkit}\` 做唯讀 \`list\`。${googleStatusQuery} 不要替其他 toolkit 開授權。

- 相同帳號且 ACTIVE 時先沿用；多個帳號時先請使用者選擇。不要為已可用的連線重新授權。
- 授權等待中就接續；若仍有本次有效網址，按步驟 2 交接，不再 add。查詢失敗或狀態不明，不當成沒有連線。
- 只有確定沒有可用或待完成的連線，或確認失敗／過期且使用者選擇重試時，才說明 Composio 第三方與 Google 同意頁的權限。取得明確同意、再查一次狀態，確認仍沒有可用或待完成連線才使用該工具實際 schema，對 \`${toolkit}\` 單獨執行一次 \`add\`。保留本次帳號識別與等待狀態，不另存授權網址。

### 2. 提供本次授權網址，結束本輪

${googleAuthorizationReply(name)}

### 3. 使用者回來後重新查證

${resumeGoogleAuthorization(toolkit)}

只有本次選定的 ACTIVE 帳號才可執行唯讀身分驗證。先取得實際工具及 schema，確實綁定 \`ACCOUNT_ID\`；不能確認帳號或回應失敗時，不報成功。不用檔案、課程內容或寫入操作當作連線測試。`;
}
