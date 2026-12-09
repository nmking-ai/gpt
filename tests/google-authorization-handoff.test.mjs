import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { pluginPath, skillPath } from "../scripts/build-service-plugins.mjs";
import { root } from "../scripts/sync-connect.mjs";

const selected = [
  ["gmail", "Gmail", "gmail"],
  ["google-drive", "Google Drive", "googledrive"],
  ["google-classroom", "Google Classroom", "google_classroom"],
];
const asText = (s) => readFile(new URL(s, root), "utf8");
const getSkill = (id) => asText(skillPath(id) + "SKILL.md");
const readJson = async (s) => JSON.parse(await asText(s));

for (const [id, label, toolkit] of selected) {
  test(label + ": both install formats and the start button select the same self-contained flow", async () => {
    const dir = pluginPath(id);
    const c = await readJson(dir + ".codex-plugin/plugin.json");
    const extension = (await readJson(dir + "plugin.json")).extensions["com.openai"];
    assert.equal(extension.onboardingSkill, c.extensions["com.openai"].onboardingSkill);
    assert.equal(c.onboardingSkill, extension.onboardingSkill);
    assert.equal(dir + c.onboardingSkill.slice(2), skillPath(id) + "SKILL.md");
    assert.deepEqual(extension.interface.defaultPrompt, c.interface.defaultPrompt);
    const [prompt] = c.interface.defaultPrompt;
    assert.match(prompt, /試用|連線|授權|設定/);
    assert.ok(prompt.includes(label));
    const yaml = await asText(skillPath(id) + "agents/openai.yaml");
    assert.ok(yaml.includes(prompt));
    const profile = await readJson(skillPath(id) + "references/connection.json");
    assert.equal(profile.toolkit, toolkit);
    const deps = yaml.match(/^dependencies:\s*\n([\s\S]*?)(?=^\S|$(?![\s\S]))/m)?.[1];
    assert.ok(deps, "the Skill itself must request tools, not just the plugin's trial button");
    assert.match(deps, /^  tools:\s*$/m);
    assert.equal(deps.match(/^    - type:\s*["']?mcp["']?\s*$/gm)?.length, 1);
    assert.equal(deps.match(/^      value:\s*["']?([^"'\s]+)["']?\s*$/m)?.[1], profile.server);
    assert.equal(deps.match(/^      url:\s*["']?([^"'\s]+)["']?\s*$/m)?.[1], profile.url);
    assert.match(deps, /^      transport:\s*["']?streamable_http["']?\s*$/m);
    assert.ok((await getSkill(id)).includes(toolkit));
  });

  test(label + ": an independently copied plugin can actually reserve exactly one lost-link replacement", async (t) => {
    const scratch = await mkdtemp(join(tmpdir(), "nmking-standalone-"));
    t.after(() => rm(scratch, { recursive: true, force: true }));
    const copy = join(scratch, "installed package");
    await cp(fileURLToPath(new URL(pluginPath(id), root)), copy, { recursive: true });
    const plugin = JSON.parse(await readFile(join(copy, ".codex-plugin", "plugin.json")));
    const skillDir = dirname(join(copy, plugin.onboardingSkill));
    const [md, ref] = await Promise.all([
      readFile(join(skillDir, "SKILL.md"), "utf8"),
      readFile(join(skillDir, "references", "native-login.md"), "utf8"),
    ]);
    assert.match(md, /native-login\.md/);
    assert.match(md, /recover-once/);
    assert.match(ref, /登入|授權/);
    for (const [, script] of ref.matchAll(/`(scripts\/[a-z0-9-]+\.(?:mjs|sh|ps1))`/g)) {
      assert.ok((await readFile(join(skillDir, script))).length, "broken native-login reference: " + script);
    }
    for (const ext of ["sh", "ps1"]) {
      assert.ok((await readFile(join(skillDir, "scripts", "recover-once." + ext))).length > 0);
    }
    // Fresh local user, new conversation, no OAuth/keys or real profile. Each invocation
    // is a new process; memory of previous turns is deliberately unavailable.
    const target = join(scratch, "private user");
    await mkdir(target, { mode: 0o700 });
    const win = process.platform === "win32";
    const host = win ? "powershell.exe" : "/bin/sh";
    const script = join(skillDir, "scripts", "recover-once." + (win ? "ps1" : "sh"));
    const pre = win ? ["-NoLogo", "-NoProfile", "-NonInteractive", "-File"] : [];
    const env = { PATH: process.env.PATH, HOME: target, USERPROFILE: target, LOCALAPPDATA: target,
      XDG_STATE_HOME: target, CODEX_THREAD_ID: randomUUID() };
    if (win) Object.assign(env, { SystemRoot: process.env.SystemRoot, TEMP: target, TMP: target });
    const reserve = (stage) => {
      const ran = spawnSync(host, [...pre, script, toolkit, stage], { cwd: copy, env, encoding: "utf8", timeout: 15000 });
      assert.ifError(ran.error);
      return ran.stdout.trim();
    };
    // No prior initial receipt is deliberately set: this is the observed migrated/
    // pending-without-an-ID case. It gets one replacement, not zero and not two.
    assert.equal(reserve("reissue"), "ISSUE_ONCE");
    assert.equal(reserve("reissue"), "ALREADY_USED");
  });

  test(label + ": authorization guidance keeps returning users on the same tool and exposes a visible link", async () => {
    const skill = await getSkill(id);
    for (const token of ["COMPOSIO_SEARCH_TOOLS", "COMPOSIO_MANAGE_CONNECTIONS", "redirect_url",
                         "connect.composio.dev", "app.composio.dev", "/link/", "ACTIVE", "已完成", "繼續認證"]) {
      assert.ok(skill.includes(token), token);
    }
    assert.match(skill, /初次|首次|initial/);
    assert.match(skill, /reissue/);
    assert.match(skill, /複製.{0,36}瀏覽器/);
    assert.doesNotMatch(skill, /請(?:使用者)?(?:在|回到?|返回).{0,35}(?:外掛程式|外掛面板).{0,30}「連線／登入」/);
    assert.doesNotMatch(skill, /請(?:使用者)?(?:自行|手動)?(?:打開|開啟|執行)(?:\s|「)*(?:PowerShell|終端機|codex mcp)/i);
    assert.doesNotMatch(skill, /只看到 pending、查詢失敗或歷史不明都不夠|查詢成功、能辨認唯一的本次授權嘗試、確定未用過補發/);
    // Example messages for end users must not leak the internal protocol or the
    // fact that a test-only command is available to an engineer.
    const quoted = skill.split("\n").filter((line) => /^>/.test(line)).join("\n");
    assert.match(quoted, /複製.*瀏覽器/);
    assert.match(quoted, /^> [^\n]*完整網址[^\n]*$/m);
    assert.match(quoted, /已完成/);
    assert.doesNotMatch(quoted, /\b(?:MCP|OAuth|TOKEN|INITIATED|PENDING|ADD|ACTIVE|ACCOUNT_ID|redirect_url|PowerShell)\b/i);
  });

  test(label + ": distinguish missing tools at setup from a real authorization already in progress", async () => {
    const md = await getSkill(id);
    assert.ok(md.includes("幫我用 " + label + " 技能設定 " + label));
    assert.match(md, /工具探索|延遲載入/);
    assert.match(md, /不能.{0,26}(?:沒有|尚未)登入.{0,20}(?:待完成|未授權)/);
    const fallback = md.match(/「(請在 [^「」\n]*外掛頁按[^「」\n]*立即試用[^「」\n]*)」/);
    assert.ok(fallback?.[1].includes(label), "last-resort CTA names this plugin's own trial entry");
    assert.doesNotMatch(fallback[1], /登入|重裝|MCP|PENDING|PowerShell/i);
    assert.match(md, /不要叫人重按同一按鈕|不再請.*(?:試用|按).{0,8}(?:按鈕|一次)/);
    assert.match(md, /查詢失敗.{0,40}不.{0,10}(?:建立|新增)/);
    assert.match(md, /只說「已完成」.{0,12}只查證.{0,24}不.{0,8}新增/);
    assert.match(md, /有多個.{0,12}帳號.{0,16}(?:請使用者選|讓使用者選)/);
    assert.match(md, /使用者取消.{0,10}停/);
  });
}

test("other plugins do not pick up this release's Google authorization routines", async () => {
  for (const id of ["github", "google-calendar"]) {
    assert.doesNotMatch(await getSkill(id), /recover-once|native-login\.md/);
  }
});

test("Drive and Classroom do a read-only check of the selected identity, not course or file content", async () => {
  const [drive, classroom] = await Promise.all([getSkill("google-drive"), getSkill("google-classroom")]);
  assert.match(drive, /about\.get|GOOGLEDRIVE_GET_ABOUT|GET_ABOUT/i);
  assert.match(classroom, /userProfiles\.get|GET_USER_PROFILE/i);
  assert.doesNotMatch(drive, /GOOGLEDRIVE_LIST_FILES|GOOGLEDRIVE_DOWNLOAD_FILE/);
  assert.doesNotMatch(classroom, /GOOGLE_CLASSROOM_LIST_COURSES|GOOGLE_CLASSROOM_CREATE_COURSE/);
});
