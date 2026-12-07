import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { pluginPath, skillPath } from "../scripts/build-service-plugins.mjs";
import { root } from "../scripts/sync-connect.mjs";

const readSkill = (id) => readFile(new URL(skillPath(id) + "SKILL.md", root), "utf8");
const services = [
  ["gmail", "Gmail", "gmail"],
  ["google-drive", "Google Drive", "googledrive"],
  ["google-classroom", "Google Classroom", "google_classroom"],
];

for (const [id, name, toolkit] of services) {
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
    assert.match(skill, /結構化結果取得 `redirect_url`，不要只引用工具輸出的 instruction/);
    assert.match(skill, /HTTPS 授權網址.*主機須完全符合.*connect\.composio\.dev.*app\.composio\.dev.*\/link\/.*不含網址帳密/);
    assert.match(skill, /若缺少有效網址.*不編造網址、不再次新增/);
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

  test(`${name}: user reply resumes with a read-only check for the same toolkit and account`, async () => {
    const skill = await readSkill(id);
    const required = "收到使用者回覆「已完成」或「繼續認證」後，下一輪先用 `COMPOSIO_MANAGE_CONNECTIONS` 的唯讀 `list` 查 toolkit `" +
      toolkit + "`，不先輪詢或新增";
    assert.ok(skill.includes(required));
    assert.match(skill, /「繼續認證」只表示接續並查狀態，不代表已授權或同意重新授權/);
    assert.match(skill, /沒有可確認的唯讀模式，停止並說明，不能拿預設操作或 add 代替查詢/);
    assert.match(skill, /INITIATED／pending.*已知仍有效的原連結，不重送新增/);
    assert.match(skill, /FAILED／確認過期.*重新查狀態並取得使用者明確同意後才重新授權/);
    assert.match(skill, /核對本次選定的 `ACCOUNT_ID` 確為 ACTIVE，再執行服務的唯讀身分驗證/);
    assert.match(skill, /有多個 ACTIVE 或帳號不明時請使用者選擇，不拿其他既有 ACTIVE 帳號頂替/);
    assert.doesNotMatch(skill, /WAIT_FOR_CONNECTIONS/);
  });
}

test("unlisted Composio plugins are not opted into the Google-specific reply flow", async () => {
  for (const id of ["github", "google-calendar"]) {
    const skill = await readSkill(id);
    assert.doesNotMatch(skill, /同一輪的一般助手回覆|請複製網址到瀏覽器中完成授權/);
  }
});
