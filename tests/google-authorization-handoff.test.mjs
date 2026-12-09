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
    assert.match(skill, /尚未建立 Google 連線.*不需再問一次.*回覆本身不是新的同意/);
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

  test(`${name}: pending handoff reuses the original link and requires an explicit single replacement`, async () => {
    const skill = await readSkill(id);
    assert.ok(skill.includes(`data.results.${toolkit}.redirect_url`));
    assert.match(skill, /INITIATED／pending.*同一對話中同一服務、同一筆授權嘗試的原始工具回傳.*網址屬於不同使用者、服務或嘗試，就不交接/);
    assert.match(skill, /找到有效原網址.*直接.*貼出原網址，不重送新增、不叫使用者回外掛登入/);
    assert.ok(skill.includes(`為 ${name} 再取一次連結`));
    assert.match(skill, /沒拿到原網址，且未確認失效.*不等於已失效.*不回外掛登入、不自動新增/);
    assert.match(skill, /確認原網址失效.*expires_at.*才說.*原授權網址已失效，要重新產生一次嗎/);
    assert.match(skill, /使用者明確要求為本服務再取一次.*先唯讀查同一個使用者、服務及本次授權進度.*相符 ACTIVE 就沿用.*取回有效原網址就貼出/);
    assert.match(skill, /能辨認唯一的本次嘗試已失效或確實取不回網址.*沒有其他有效或無法判斷的待完成連線.*明確使用 `add`/);
    assert.match(skill, /不得用強制重連、登出或刪除舊連線.*補發最多一次.*結果不明或連線上限阻擋.*不再補發/);
    assert.match(skill, /「開始試用」及「繼續認證」都不是補發同意/);
    assert.match(skill, /僅限已確認 Composio MCP 尚未登入、且不是 Google 授權已啟動的情況.*「連線／登入」提示/);
  });

  test(`${name}: user reply resumes with a read-only check for the same toolkit and account`, async () => {
    const skill = await readSkill(id);
    const required = "收到使用者回覆「已完成」或「繼續認證」後，下一輪先用 `COMPOSIO_MANAGE_CONNECTIONS` 的唯讀 `list` 查 toolkit `" +
      toolkit + "`，不先輪詢或新增";
    assert.ok(skill.includes(required));
    assert.match(skill, /「繼續認證」只表示接續並查狀態，不代表已授權或同意重新授權/);
    assert.match(skill, /沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢/);
    assert.match(skill, /回傳 session_id.*查詢、新增、接續與驗證沿用同一個 session_id，不在接續時另開 session/);
    assert.match(skill, /INITIATED／pending.*找回並貼出有效原連結.*找不到且未明確要求再取一次.*不重送新增、不回外掛登入.*已明確要求為本服務再取一次，改走上面的單次補發規則/);
    assert.match(skill, /FAILED 或疑似過期.*不以一次工具錯誤當作失效/);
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
