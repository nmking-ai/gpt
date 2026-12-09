import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readCatalog, skillPath } from "../scripts/build-service-plugins.mjs";
import { onboardingMarkdown, readConnections } from "../scripts/mcp-connections.mjs";
import { root } from "../scripts/sync-connect.mjs";

const { services } = await readCatalog();
const { services: profiles } = await readConnections();
const packagedSkill = (id) => readFile(new URL(skillPath(id) + "SKILL.md", root), "utf8");
const gmail = await packagedSkill("gmail");
const steps = gmail.split(/^### \d+\. /m).slice(1);
const [login, status, authorize, resume, verify] = steps;

test("Gmail ships the Gmail-specific instructions with the existing MCP alias and transport", () => {
  const service = services.find(({ id }) => id === "gmail");
  assert.equal(gmail, onboardingMarkdown(service, profiles.gmail));
  assert.equal(steps.length, 5);
  assert.equal(profiles.gmail.server, "nmking-gmail");
  assert.equal(profiles.gmail.url, "https://connect.composio.dev/mcp");
  assert.doesNotMatch(gmail, /codex mcp (?:login|add)|--no-browser|cua\.createBrowserTab/);
});

test("Gmail keeps an existing MCP login and routes a missing login through the desktop UI", () => {
  assert.match(login, /現有登入有效，直接沿用，不重新登入或登出/);
  assert.match(login, /若拿不到本次初始網址.*Codex 桌面版.*Gmail.*「連線／登入」提示/);
  assert.match(login, /不要求使用者開啟 PowerShell 或終端機、執行命令、另加全域 MCP/);
  assert.match(authorize, /請複製網址到瀏覽器中完成授權（請用你自己的預設瀏覽器，不要直接在 Codex 內點開）/);
  assert.match(authorize, /不開啟或改寫網址，不拼接到 shell 指令/);
});

test("existing ACTIVE Gmail is reused; multiple accounts require choice before use", () => {
  assert.match(status, /第一個 Composio meta-tool 用.*COMPOSIO_SEARCH_TOOLS.*COMPOSIO_MANAGE_CONNECTIONS.*list.*gmail/);
  assert.match(status, /一個相符的 ACTIVE 帳號.*直接到步驟 5，不要求再次授權/);
  assert.match(status, /不同信箱就停止並請使用者選擇，不擅自切換或新增/);
  assert.match(status, /多個 ACTIVE 帳號.*確認前不新增、不替使用者做選擇、不執行 Gmail 工具/);
});

test("Drive-first and Classroom-first installs do not import credentials or require those services to reconnect", async () => {
  assert.match(login, /先裝 Drive 或 Classroom、再裝 Gmail 也可以，不限制安裝順序/);
  assert.match(login, /不複製它們的憑證或要求重新授權它們/);
  assert.match(login, /沿用原本的 Composio 帳號；登入後先查本帳號的 Gmail 連線/);
  assert.match(login, /Drive、Classroom 的授權不能代替 Gmail/);
  for (const id of ["google-drive", "google-classroom"]) {
    const other = await packagedSkill(id);
    assert.ok(other.includes("toolkit `" + profiles[id].toolkit + "`"));
    assert.match(other, /相同帳號且 ACTIVE 時先沿用；多個帳號時先請使用者選擇/);
    assert.doesNotMatch(other, /先裝 Drive 或 Classroom、再裝 Gmail/);
  }
});

test("pending, expired, cancelled, and unknown authorization outcomes remain separate", () => {
  assert.match(status, /initiated／pending.*保留現有嘗試.*不重送新增/);
  assert.match(status, /按步驟 3 的原網址交接規則處理/);
  assert.match(status, /使用者取消，就停止本次 Gmail 流程，保留原有 MCP 登入和其他授權，不自動重試/);
  assert.match(authorize, /已確認的「開始試用」或其他明確啟動意圖，不再重複詢問；新增前再查一次 Gmail 連線.*若仍無 ACTIVE 或待完成連線.*才依實際 schema 呼叫一次.*add.*只含/);
  assert.match(resume, /收到使用者回覆「已完成」或「繼續認證」後，下一輪先用.*COMPOSIO_MANAGE_CONNECTIONS.*list.*gmail/);
  assert.doesNotMatch(resume, /COMPOSIO_WAIT_FOR_CONNECTIONS/);
  assert.match(resume, /核對本次選定的.*ACCOUNT_ID.*確為 ACTIVE/);
  assert.match(resume, /Google 授權待完成仍按步驟 3 交接網址/);
  assert.match(resume, /不拿其他既有 ACTIVE 帳號頂替/);
});

test("Gmail missing-link recovery stays inside the known flow and consumes one replacement before dispatch", () => {
  assert.match(authorize, /在使用者明確啟動 Gmail 授權的同一輪.*之後在同一流程要求「繼續認證」「重啟驗證」「再取一次」/);
  assert.match(authorize, /先唯讀查同一個使用者、服務及本次授權進度.*相符 ACTIVE 就沿用.*取回有效原網址就貼出/);
  assert.match(authorize, /查詢成功.*唯一的本次授權嘗試.*確定未用過補發.*沒有其他有效或身分不明的待完成連線.*用 `add` 只為 `gmail` 補發一次/);
  assert.match(authorize, /不要求使用者再回覆固定句子/);
  assert.match(authorize, /只看到 pending、查詢失敗或歷史不明都不夠/);
  assert.match(authorize, /在呼叫 `add` 補發前.*補發標記為已使用.*後續回合沿用同一記錄/);
  assert.match(authorize, /超時、回傳結果不明、沒拿到網址或被服務拒絕，都算已嘗試/);
  assert.match(authorize, /換到新回合、連線 ID 改變或再次要求繼續認證都不重置/);
  assert.match(authorize, /無法確認是否已補發、帳號或待完成的連線不明、使用者取消，或供應商阻擋.*停止新增/);
  assert.match(authorize, /不強制重連、登出、刪除舊連線或要求回外掛重新登入/);
});

test("Gmail completion-only replies verify rather than reissue or wait", () => {
  assert.match(resume, /「繼續認證」等請求是接續已啟動的本服務流程.*符合上方條件即可直接補發一次/);
  assert.match(resume, /只回覆「已完成」是要求查證，不單獨觸發補發/);
  assert.match(resume, /僅回覆「已完成」時.*告知還未完成.*可以回覆「繼續認證」接續/);
  assert.match(resume, /查詢失敗、沒有列出本次連線或使用者取消，都不因補發而新增/);
  assert.match(authorize, /取得網址就直接交接，不先再查狀態、不先呼叫其他工具/);
  assert.match(authorize, /同一輪的一般助手回覆（本輪最終回覆）/);
  assert.match(authorize, /結束本輪；不要輪詢、呼叫等待工具或執行服務工具/);
  assert.doesNotMatch(gmail, /WAIT_FOR_CONNECTIONS/);
});

test("success requires a successful account-bound read and not merely OAuth or listing tools", () => {
  assert.match(authorize, /第三方 Composio.*讀取、寄送、修改或刪除郵件/);
  assert.match(verify, /GMAIL_GET_PROFILE.*GMAIL_WHO_AM_I.*綁定本輪選定的 ACTIVE/);
  assert.match(verify, /內層失敗、沒回傳信箱或與使用者指定信箱不符，不宣稱成功，也不讀信作替代/);
  assert.match(verify, /僅在收到成功的帳號資料且符合選定身分後回覆/);
  assert.doesNotMatch(verify, /GMAIL_FETCH_EMAILS|GMAIL_SEND_EMAIL/);
});
