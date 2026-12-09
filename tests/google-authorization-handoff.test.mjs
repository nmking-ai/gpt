import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { pluginPath, skillName, skillPath } from "../scripts/build-service-plugins.mjs";
import { root } from "../scripts/sync-connect.mjs";

const readSkill = (id) => readFile(new URL(skillPath(id) + "SKILL.md", root), "utf8");
const services = [
  ["gmail", "Gmail", "gmail"],
  ["google-drive", "Google Drive", "googledrive"],
  ["google-classroom", "Google Classroom", "google_classroom"],
];

function policyBullet(skill, title) {
  const prefix = `- **${title}**：`;
  const start = skill.indexOf(prefix);
  assert.notEqual(start, -1, `missing policy bullet: ${title}`);
  const end = skill.indexOf("\n", start);
  return skill.slice(start, end === -1 ? undefined : end);
}

for (const [id, name, toolkit] of services) {
  test(`${name}: selected trial intent is scoped once; prefill is not authorization`, async () => {
    const path = pluginPath(id);
    const [skill, portableText, legacyText, agentYaml] = await Promise.all([
      readSkill(id),
      readFile(new URL(path + "plugin.json", root), "utf8"),
      readFile(new URL(path + ".codex-plugin/plugin.json", root), "utf8"),
      readFile(new URL(skillPath(id) + "agents/openai.yaml", root), "utf8"),
    ]);
    const prompt = `開始試用 ${name}（我同意透過 Composio 啟動此服務的 Google 授權）`;
    assert.deepEqual(JSON.parse(portableText).extensions["com.openai"].interface.defaultPrompt, [prompt]);
    assert.deepEqual(JSON.parse(legacyText).interface.defaultPrompt, [prompt]);
    assert.ok(agentYaml.includes(`使用 $${skillName(id)}：${prompt}`));
    assert.ok(skill.includes(`使用者送出「${prompt}」`));
    assert.ok(skill.includes(`幫我用 ${name} 技能設定 ${name}`));
    assert.match(skill, /實際標註的是此外掛及其設定 Skill，也算首次啟動/);
    assert.match(skill, /安裝、開啟外掛、未送出的預填文字.*都不算同意/);
    assert.match(skill, /只允許為這個服務啟動授權流程.*不等於.*在 Google 同意頁批准權限/);
    assert.match(skill, /只在能確認仍是原本明確啟動且未取消的流程時接續/);
    assert.match(skill, /「繼續認證」可以在本次流程內補發一次.*不是替使用者同意 Google 授權.*不涵蓋其他服務/);
    assert.match(skill, /新增前再查一次.*仍無 ACTIVE 或待完成連線.*執行一次|新增前再查一次.*仍無 ACTIVE 或待完成連線.*呼叫一次/);
    assert.match(skill, /既有嘗試的重產只依/);
  });

  test(`${name}: no user terminal instructions at install or Composio sign-in`, async () => {
    const [skill, readme] = await Promise.all([readSkill(id), readFile(new URL(pluginPath(id) + "README.md", root), "utf8")]);
    assert.doesNotMatch(skill + readme, /codex (?:mcp|plugin) |--no-browser/);
    assert.match(skill, /原生登入流程確實提供可交接給本輪使用者.*本次登入的有效初始授權網址.*複製網址到自己的預設瀏覽器/);
    assert.match(skill, /若拿不到本次初始網址.*「連線／登入」提示.*不猜網址/);
    assert.match(skill, /「繼續認證」接續本次流程.*不把任何回覆當成已登入或同意重新授權/);
    assert.match(skill, /不要在 MCP 未連上時呼叫 Google 授權工具/);
  });

  test(`${name}: complete copy-first URL in the visible turn reply, then stop`, async () => {
    const skill = await readSkill(id);
    assert.match(skill, /結構化結果中的 `redirect_url`.*不要只引用工具輸出的 instruction/);
    assert.match(skill, /`structuredContent` 和 `content` 的文字項目.*文字是 JSON 時先解析原始內容/);
    assert.match(skill, /成功的單一服務新增結果.*其中唯一、明確且通過下方核對.*有矛盾或多個候選就不擅自選.*不先再查狀態、不先呼叫其他工具/);
    assert.match(skill, /HTTPS 授權網址.*主機須完全符合.*connect\.composio\.dev.*app\.composio\.dev.*\/link\/.*不含網址帳密/);
    assert.match(skill, /同一輪的一般助手回覆（本輪最終回覆）/);
    assert.match(skill, /不放進工具輸出、進度、可折疊區、行內反引號或程式碼區塊/);
    assert.ok(skill.includes([
      "> 請複製網址到瀏覽器中完成授權（請用你自己的預設瀏覽器，不要直接在 Codex 內點開）。",
      ">",
      `> ［本次 ${name} 授權的完整網址，單獨一行］`,
      ">",
      "> 此連結限時有效。完成後請回覆「已完成」；想接續先前流程，可回覆「繼續認證」。",
    ].join("\n")));
    assert.match(skill, /送出等待授權的回覆後結束本輪；不要輪詢、呼叫等待工具或執行服務工具，也不要自動操作瀏覽器/);
    assert.match(skill, /不得讀取、索取或回傳 Token、secret 或含授權碼的 OAuth 回呼網址/);
  });

  test(`${name}: the same authorized flow may replace a missing or expired URL once without a fixed reply`, async () => {
    const skill = await readSkill(id);
    const reuse = policyBullet(skill, "已是相符的 ACTIVE");
    const replacement = policyBullet(skill, "本次網址確實取不回或已失效");
    assert.ok(skill.includes(`data.results.${toolkit}.redirect_url`));
    assert.match(skill, /INITIATED／pending.*同一對話中同一服務、同一筆授權嘗試的原始工具回傳.*網址屬於不同使用者、服務或嘗試，就不交接/);
    assert.match(reuse, /ACTIVE.*沿用並做唯讀身分驗證，不新增/);
    assert.match(reuse, /找到本次有效原網址.*直接.*貼出，不重送新增、不叫使用者回外掛登入/);
    assert.ok(replacement.includes(`在使用者明確啟動 ${name} 授權的同一輪`));
    assert.match(replacement, /同一流程要求「繼續認證」「重啟驗證」「再取一次」等同義操作/);
    assert.match(replacement, /先唯讀查同一個使用者、服務及本次授權進度.*相符 ACTIVE 就沿用.*取回有效原網址就貼出/);
    assert.match(replacement, /查詢成功.*唯一的本次授權嘗試.*確定未用過補發.*沒有其他有效或身分不明的待完成連線.*直接依實際 schema/);
    assert.ok(replacement.includes(`用 \`add\` 只為 \`${toolkit}\` 補發一次`));
    assert.match(replacement, /不要求使用者再回覆固定句子/);
    assert.match(replacement, /只看到 pending、查詢失敗或歷史不明都不夠/);
    assert.match(replacement, /能辨認本次嘗試並確實取不回網址就可以補發，不必等到確定已過期/);
    assert.match(replacement, /判定失效則需要供應商回報、回傳的有效期限已過，或使用者確認原頁顯示失效/);
    assert.doesNotMatch(skill, /原授權網址已失效，要重新產生一次嗎|「開始試用」及「繼續認證」都不是補發同意|找不到且未明確要求再取一次/);
    assert.match(skill, /僅限已確認 Composio MCP 尚未登入、且不是 Google 授權已啟動的情況.*「連線／登入」提示/);
  });

  test(`${name}: the replacement cap is consumed before dispatch and survives uncertain outcomes`, async () => {
    const skill = await readSkill(id);
    const cap = policyBullet(skill, "一次上限");
    assert.match(cap, /在呼叫 `add` 補發前.*補發標記為已使用.*後續回合沿用同一記錄/);
    assert.match(cap, /超時、回傳結果不明、沒拿到網址或被服務拒絕，都算已嘗試/);
    assert.match(cap, /換到新回合、連線 ID 改變或再次要求繼續認證都不重置/);
    assert.match(cap, /只在本次對話保留非機密的嘗試識別及是否補發/);
    assert.match(cap, /補發的新嘗試屬於同一流程.*接續時辨認它.*不拿另一筆 ACTIVE 頂替/);
    assert.match(cap, /無法確認是否已補發、帳號或待完成的連線不明、使用者取消，或供應商阻擋.*停止新增/);
    assert.match(cap, /不猜或拼接網址，不強制重連、登出、刪除舊連線或要求回外掛重新登入/);
  });

  test(`${name}: user reply resumes with a read-only check for the same toolkit and account`, async () => {
    const skill = await readSkill(id);
    const required = "收到使用者回覆「已完成」或「繼續認證」後，下一輪先用 `COMPOSIO_MANAGE_CONNECTIONS` 的唯讀 `list` 查 toolkit `" +
      toolkit + "`，不先輪詢或新增";
    assert.ok(skill.includes(required));
    assert.match(skill, /「繼續認證」等請求是接續已啟動的本服務流程.*符合上方條件即可直接補發一次/);
    assert.match(skill, /只回覆「已完成」是要求查證，不單獨觸發補發.*兩者都不代表 Google 授權成功/);
    assert.match(skill, /沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢/);
    assert.match(skill, /回傳 session_id.*查詢、新增、接續與驗證沿用同一個 session_id，不在接續時另開 session/);
    assert.match(skill, /INITIATED／pending.*先找回並貼出有效原連結.*取不回時.*「繼續認證」.*單次補發/);
    assert.match(skill, /僅回覆「已完成」時.*告知還未完成.*可以回覆「繼續認證」接續/);
    assert.match(skill, /FAILED 或疑似過期.*不以一次工具錯誤當作失效/);
    assert.match(skill, /查詢失敗、沒有列出本次連線或使用者取消，都不因補發而新增/);
    assert.match(skill, /核對本次選定的 `ACCOUNT_ID` 確為 ACTIVE，再執行服務的唯讀身分驗證/);
    assert.match(skill, /有多個 ACTIVE 或帳號不明時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替/);
    assert.doesNotMatch(skill, /WAIT_FOR_CONNECTIONS/);
  });
}

test("unlisted Composio plugins are not opted into the Google-specific reply flow", async () => {
  for (const id of ["github", "google-calendar"]) {
    const skill = await readSkill(id);
    assert.doesNotMatch(skill, /同一輪的一般助手回覆|請複製網址到瀏覽器中完成授權|開始試用/);
  }
});

test("Drive and Classroom verify only the chosen account's identity", async () => {
  const [drive, classroom] = await Promise.all([readSkill("google-drive"), readSkill("google-classroom")]);
  assert.match(drive, /about\.get.*user\(emailAddress,displayName\).*不列出或讀取任何檔案/);
  assert.match(classroom, /userProfiles\.get.*目前帳號 me.*未回傳 emailAddress.*不為了顯示信箱自動要求額外權限.*不查課程、作業或名冊/);
});
