import assert from "node:assert/strict";
import { access, lstat, readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { assertPublicDocument, checkPackage, references, root, serviceIds } from "../scripts/sync-connect.mjs";
import { readCatalog, readOpenAIMarketplace, serviceOutputs } from "../scripts/build-service-plugins.mjs";
import { readConnections } from "../scripts/mcp-connections.mjs";

const read = (path) => readFile(new URL(path, root), "utf8");
const json = async (path) => JSON.parse(await read(path));
const directory = "plugins/nmking-connect/";
const skillRoot = directory + "skills/nmking-service-connect/";
const marketplace = await json(".agents/plugins/marketplace.json");
const portable = await json(directory + "plugin.json");
const compatibility = await json(directory + ".codex-plugin/plugin.json");
const skill = await read(skillRoot + "SKILL.md");
const catalog = await readCatalog();
const services = catalog.services;
const listedServices = services.filter((s) => s.superseded_by === undefined && s.listed !== false);
const upstream = await readOpenAIMarketplace();
const keptGoogle = { "google-classroom": "google_classroom", "google-drive": "googledrive", gmail: "gmail" };
const hiddenUpstreamGoogleIds = ["gmail", "google-calendar", "google-drive"];

test("main marketplace exposes independently registered services, not the legacy aggregate", async () => {
  assert.equal(marketplace.name, "nmking-plugins");
  assert.equal(marketplace.interface.displayName, "NMKING 外掛市集");
  const local = marketplace.plugins.filter((entry) => entry.source.source === "local");
  assert.deepEqual(local.map((p) => p.name), listedServices.map((s) => `nmking-${s.id}`));
  for (const entry of local) {
    assert.deepEqual(entry.source, { source: "local", path: `./plugins/${entry.name}` });
    assert.equal(entry.policy.installation, "AVAILABLE");
    assert.equal(entry.policy.authentication, "ON_INSTALL");
    assert.equal(entry.category, "Productivity");
    await access(new URL(entry.source.path + "/plugin.json", root));
  }
});

test("the reviewed upstream references come first, with pinned sources and no implicit installation", () => {
  const listedUpstream = upstream.plugins.filter(({ name }) => !hiddenUpstreamGoogleIds.includes(name));
  assert.equal(upstream.plugins.length - listedUpstream.length, hiddenUpstreamGoogleIds.length);
  assert.deepEqual(marketplace.plugins.slice(0, listedUpstream.length), listedUpstream);
  assert.equal(marketplace.plugins.length, listedUpstream.length + listedServices.length);
  assert.equal(new Set(marketplace.plugins.map(({ name }) => name)).size, marketplace.plugins.length);
  assert.ok(upstream.plugins.every(({ source, policy }) =>
    source.source !== "local" && source.sha.length === 40 && policy.installation === "AVAILABLE"));
  const index = new Map(upstream.plugins.map((entry) => [entry.name, entry]));
  assert.deepEqual(index.get("vercel").source, {
    source: "git-subdir", url: "https://github.com/openai/plugins.git",
    path: "./plugins/vercel", sha: upstream.openai_commit,
  });
  assert.deepEqual(index.get("build-web-apps").policy, {
    installation: "AVAILABLE", authentication: "ON_USE", products: ["CODEX"],
  });
  assert.equal(index.get("aws-core").source.path, "plugins/aws-core");
  assert.ok(marketplace.plugins.some(({ name }) => name === "vercel"));
});

test("replaced and explicitly unlisted local packages remain on disk but do not appear in the market", async () => {
  const removed = services.filter((s) => s.superseded_by !== undefined);
  assert.deepEqual(removed.map((s) => s.id), [
    "canva", "github", "notion", "vercel", "cloudflare",
  ]);
  assert.deepEqual(listedServices.map((s) => s.id), [
    "padlet", "kahoot", "netlify", ...Object.keys(keptGoogle),
  ]);
  for (const s of removed) {
    assert.equal(s.superseded_by, s.id);
    assert.ok(marketplace.plugins.some(({ name }) => name === s.superseded_by));
    assert.ok(!marketplace.plugins.some(({ name }) => name === `nmking-${s.id}`));
    await access(new URL(`plugins/nmking-${s.id}/plugin.json`, root));
  }
  const unlisted = services.filter((s) => s.listed === false).map((s) => s.id);
  assert.deepEqual(unlisted, ["colab", "google-calendar"]);
  for (const id of unlisted) {
    assert.ok(!marketplace.plugins.some(({ name }) => name === `nmking-${id}` || name === id));
    await access(new URL(`plugins/nmking-${id}/plugin.json`, root));
  }
});

test("only Gmail, Drive, Classroom are listed Google services, all with per-user Composio setup", async () => {
  assert.deepEqual(catalog.exclude_upstream, ["google-calendar"]);
  assert.deepEqual(services.filter((s) => s.prefer_local === true).map((s) => s.id), ["google-drive", "gmail"]);
  assert.deepEqual(marketplace.plugins.map(({ name }) => name).filter((name) =>
    /^(?:nmking-)?(?:google|gmail|colab|youtube|gemini|firebase|notebook-?lm)/.test(name)),
  Object.keys(keptGoogle).map((id) => `nmking-${id}`));
  const { services: profiles } = await readConnections();
  for (const [id, toolkit] of Object.entries(keptGoogle)) {
    assert.ok(!marketplace.plugins.some(({ name }) => name === id));
    assert.ok(marketplace.plugins.some(({ name }) => name === `nmking-${id}`));
    assert.equal(profiles[id].provider, "composio");
    assert.equal(profiles[id].toolkit, toolkit);
    assert.equal(profiles[id].authentication, "oauth_and_toolkit");
    const config = await json(`plugins/nmking-${id}/.mcp.json`);
    const connection = config.mcpServers[`nmking-${id}`];
    assert.equal(new URL(connection.url).hostname, "connect.composio.dev");
    assert.deepEqual(Object.keys(connection).sort(), ["type", "url"]);
  }
});

test("explicit exclusions must reference existing entries and cannot conflict with replacement rules", async () => {
  for (const [exclude_upstream, expected] of [
    ["google-calendar", /must be a list/],
    [["google-calendar", "google-calendar"], /Duplicate excluded/],
    [["made-up-entry"], /Missing upstream entry to exclude/],
    [["gmail"], /Redundant upstream exclusion for gmail/],
    [["github"], /Excluded upstream replacement for github/],
  ]) {
    await assert.rejects(serviceOutputs({ catalog: { ...catalog, exclude_upstream } }), expected);
  }
  const changed = structuredClone(catalog);
  const calendar = changed.services.find((s) => s.id === "google-calendar");
  calendar.prefer_local = true;
  await assert.rejects(serviceOutputs({ catalog: changed }), /Cannot prefer an unlisted service/);
  delete calendar.prefer_local;
  calendar.superseded_by = "google-calendar";
  await assert.rejects(serviceOutputs({ catalog: changed }), /Cannot replace an explicitly unlisted service/);
  delete calendar.superseded_by;
  calendar.listed = true;
  await assert.rejects(serviceOutputs({ catalog: changed }), /listed must be false/);
});

test("generation refuses to delist a different or missing upstream service", async () => {
  const changed = structuredClone(catalog);
  changed.services.find((s) => s.id === "padlet").superseded_by = "vercel";
  await assert.rejects(serviceOutputs({ catalog: changed }));
  changed.services.find((s) => s.id === "padlet").superseded_by = "padlet";
  await assert.rejects(serviceOutputs({ catalog: changed }), /Missing upstream replacement for padlet/);
});

test("generation rejects conflicting, invalid or unmatched local preferences", async () => {
  const changed = structuredClone(catalog);
  const gmail = changed.services.find((s) => s.id === "gmail");
  gmail.superseded_by = "gmail";
  await assert.rejects(serviceOutputs({ catalog: changed }), /Conflicting marketplace preferences for gmail/);
  delete gmail.superseded_by;
  gmail.prefer_local = false;
  await assert.rejects(serviceOutputs({ catalog: changed }), /prefer_local must be true/);
  gmail.prefer_local = true;
  changed.services.find((s) => s.id === "padlet").prefer_local = true;
  await assert.rejects(serviceOutputs({ catalog: changed }), /Missing upstream entry to hide for padlet/);
});

test("legacy aggregate manifests retain identity and presentation", () => {
  assert.equal(portable.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.match(portable.version, /^\d+\.\d+\.\d+$/);
  for (const key of ["name", "version", "description", "author", "homepage", "repository"]) {
    assert.deepEqual(portable[key], compatibility[key], key);
  }
  assert.deepEqual(portable.extensions["com.openai"].interface, compatibility.interface);
  assert.equal(portable.extensions["com.openai"].onboardingSkill, compatibility.onboardingSkill);
  assert.equal(compatibility.skills, "./skills/");
});

test("legacy aggregate icons remain bundled square assets in both themes", async () => {
  const ui = portable.extensions["com.openai"].interface;
  for (const key of ["logo", "logoDark", "composerIcon", "composerIconDark"]) {
    assert.equal(ui[key], "./skills/nmking-service-connect/assets/icon.svg", key);
    const url = new URL(ui[key], new URL(directory, root));
    assert.equal((await lstat(url)).isFile(), true);
    const bytes = await readFile(url);
    assert.ok(bytes.length < 5 * 1024 * 1024);
    const svg = bytes.toString("utf8");
    assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 64 64">/);
    assert.doesNotMatch(svg, /<script|<foreignObject|href=|url\(/i);
  }
  for (const key of ["brandColor", "brandColorDark"]) assert.match(ui[key], /^#[0-9A-F]{6}$/);
});

test("legacy aggregate Skill keeps its bundled icon and unchanged dependencies", async () => {
  const agent = await read(skillRoot + "agents/openai.yaml");
  assert.match(agent, /display_name: "NMKING Connect"/);
  for (const key of ["icon_small", "icon_large"]) {
    assert.ok(agent.includes(`${key}: "./assets/icon.svg"`));
  }
  assert.match(agent, /\$nmking-service-connect/);
  assert.doesNotMatch(agent, /dependencies:|tools:|mcp:/);
  await access(new URL(skillRoot + "assets/icon.svg", root));
});

test("legacy aggregate Skill retains its selective reference routing", async () => {
  const frontmatter = skill.match(/^---\nname: ([a-z0-9-]+)\ndescription: (.+)\n---\n/);
  assert.ok(frontmatter);
  assert.equal(frontmatter[1], "nmking-service-connect");
  assert.ok(JSON.parse(frontmatter[2]).includes("user-selected service"));
  assert.match(skill, /只讀 `references\/services\/\{id\}.md`/);
  assert.match(skill, /不必同時讀取或載入全部 13 項/);
  await access(new URL("index.md", references));
  const names = await readdir(new URL("skills/", new URL(directory, root)));
  assert.deepEqual(names, ["nmking-service-connect"]);
});

test("legacy aggregate remains Skills-only without MCP, hooks or credentials", async () => {
  for (const name of ["mcp.json", ".mcp.json", ".app.json", "hooks", "scripts", ".env", ".codex"]) {
    await assert.rejects(access(new URL(directory + name, root)));
  }
  assert.equal(portable.extensions["com.openai"].hooks, undefined);
  assert.equal(compatibility.mcpServers, undefined);
  assert.match(skill, /取得使用者對選定服務設定的同意後/);
  assert.match(skill, /新增或擴大存取權限時/);
  assert.match(skill, /只算 bootstrap/);
});

test("all thirteen Markdown/JSON pairs retain their source digest and exact contract", async () => {
  const result = await checkPackage();
  assert.equal(result.services, 13);
  assert.equal(result.documents, 26);
  const index = await read(skillRoot + "references/index.md");
  for (const id of serviceIds) assert.ok(index.includes(`services/${id}.md`));
});

test("MCP/CLI alternatives and separate Google identities remain intact", async () => {
  for (const id of ["github", "notion", "vercel", "netlify", "cloudflare"]) {
    const spec = await json(skillRoot + `references/services/${id}.json`);
    assert.equal(spec.service.choice.ask_before_setup, true);
    assert.ok(spec.service.cli_alternative);
  }
  for (const id of ["google-classroom", "google-drive", "google-calendar", "gmail"]) {
    const spec = await json(skillRoot + `references/services/${id}.json`);
    assert.equal(spec.service.provider, "composio");
    assert.equal(spec.composio_protocol.publisher, "third_party_not_google");
    assert.equal(spec.composio_protocol.account_routing.GOOGLE_CLASSROOM_, "CLASSROOM_ACCOUNT_ID");
    assert.equal(spec.composio_protocol.account_routing.GOOGLEDRIVE_, "DRIVE_ACCOUNT_ID");
  }
});

test("packaging does not upgrade historical test results or clear blockers", async () => {
  const classroom = (await json(skillRoot + "references/services/google-classroom.json")).service;
  assert.equal(classroom.test_result.overall, "partial");
  assert.equal(classroom.test_result.teaching_checks.student_visible_95_of_100, "passed");
  assert.equal(classroom.test_result.teaching_checks.student_enrollment_via_mcp, "not_tested");
  assert.match(classroom.test_result.additional_resources.find((s) => s.resource_type === "course").error, /403/);
  for (const id of ["gmail", "google-calendar"]) {
    const s = (await json(skillRoot + `references/services/${id}.json`)).service;
    assert.equal(s.test_result.overall, "not_tested");
    assert.equal(s.test_result.tested_on, undefined);
  }
  const drive = (await json(skillRoot + "references/services/google-drive.json")).service;
  assert.equal(drive.test_result.resource_type, "synthetic_text_file_soft_delete");
});

test("public-document guard rejects credential and private-workspace leakage", () => {
  for (const text of [
    "-----BEGIN OPENSSH PRIVATE KEY-----",
    "ghp_" + "x".repeat(35),
    "https://example.invalid/callback?code=fixture",
    "https://example.invalid/file?X-Amz-Signature=fixture",
    "/Users/example/private",
  ]) assert.throws(() => assertPublicDocument(text));
  assert.doesNotThrow(() => assertPublicDocument("https://mcp.example.invalid/mcp; GITHUB_PAT_TOKEN"));
});

test("README provides Git marketplace setup and does not claim universal directory listing", async () => {
  const readme = await read("README.md");
  assert.match(readme, /codex plugin marketplace add nmking-ai\/plugin --ref main/);
  assert.match(readme, /codex plugin marketplace upgrade nmking-plugins/);
  assert.match(readme, /codex plugin add nmking-padlet@nmking-plugins/);
  assert.match(readme, /不是 OpenAI 內建公開目錄/);
  assert.match(readme, /稀疏路徑 \| 留空/);
});
