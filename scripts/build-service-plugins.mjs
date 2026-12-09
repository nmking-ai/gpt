import assert from "node:assert/strict";
import { access, lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { assertPublicDocument, references, root, sha256 } from "./sync-connect.mjs";
import { authenticationSummary, mcpConfigurations, onboardingMarkdown, pluginReadme, readConnections } from "./mcp-connections.mjs";
import { googleTrialPrompt, googleTrialServices } from "./google-authorization-handoff.mjs";

const read = (path) => readFile(new URL(path, root), "utf8");
const json = async (path) => JSON.parse(await read(path));
const format = (value) => JSON.stringify(value, null, 2) + "\n";
export const pluginName = (id) => `nmking-${id}`;
export const skillName = (id) => `${pluginName(id)}-connect`;
export const pluginPath = (id) => `plugins/${pluginName(id)}/`;
export const skillPath = (id) => `${pluginPath(id)}skills/${skillName(id)}/`;

export async function readCatalog() {
  const catalog = await json("catalog/services.json");
  assert.equal(catalog.schema_version, 1);
  assert.match(catalog.marketplace_version, /^\d+\.\d+\.\d+$/);
  assert.ok(catalog.services.length > 0);
  assert.equal(new Set(catalog.services.map((s) => s.id)).size, catalog.services.length);
  for (const service of catalog.services) {
    assert.match(service.id, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.match(service.version, /^\d+\.\d+\.\d+$/);
    assert.match(service.icon, /^[a-z0-9]+$/);
    assert.match(service.accent, /^#[0-9A-F]{6}$/);
    assert.ok(service.name && service.name.length <= 25);
    assert.doesNotMatch(service.name, /[\r\n<>]/);
    if (service.install_description !== undefined) {
      assert.equal(typeof service.install_description, "string");
      assert.ok(service.install_description.length > 0);
      assert.equal(service.install_description, service.install_description.trim());
      assert.doesNotMatch(service.install_description, /[\r\n<>]/);
    }
    if (service.superseded_by !== undefined) assert.equal(service.superseded_by, service.id);
  }
  return catalog;
}

export async function readOpenAIMarketplace() {
  const catalog = await json("catalog/openai-marketplaces.json");
  assert.equal(catalog.schema_version, 1);
  assert.match(catalog.openai_commit, /^[0-9a-f]{40}$/);
  assert.deepEqual(catalog.catalogs.map(({ path }) => path),
    [".agents/plugins/marketplace.json", ".agents/plugins/api_marketplace.json"]);
  assert.ok(catalog.catalogs.every(({ count }) => Number.isSafeInteger(count) && count > 0));
  assert.ok(catalog.plugins.length >= Math.max(...catalog.catalogs.map(({ count }) => count)));
  assert.ok(catalog.plugins.length <= catalog.catalogs.reduce((sum, { count }) => sum + count, 0));
  const names = new Set();
  const openaiSource = "https://github.com/openai/plugins.git";
  for (const entry of catalog.plugins) {
    const { name, source, policy, category } = entry;
    assert.match(name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    assert.ok(!name.startsWith("nmking-") && !names.has(name), name);
    names.add(name);
    assert.match(source.sha, /^[0-9a-f]{40}$/);
    assert.match(source.url, /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\.git$/);
    if (source.source === "git-subdir") {
      const parts = source.path.replace(/^\.\//, "").split("/");
      assert.ok(parts.every((part) => /^[\w.-]+$/.test(part) && part !== "." && part !== ".."), name);
    } else {
      assert.equal(source.source, "url", name);
      assert.equal(source.path, undefined, name);
    }
    if (source.url === openaiSource) {
      assert.equal(source.source, "git-subdir", name);
      assert.match(source.path, /^\.\/plugins\//);
      assert.equal(source.sha, catalog.openai_commit, name);
    }
    assert.equal(policy.installation, "AVAILABLE", name);
    assert.ok(["ON_INSTALL", "ON_USE"].includes(policy.authentication), name);
    assert.equal(typeof category, "string");
    if (policy.products !== undefined) assert.deepEqual(policy.products, ["CODEX"], name);
  }
  return catalog;
}

export function serviceIcon(service, icon) {
  assert.ok(icon);
  assert.match(icon.hex, /^[0-9A-F]{6}$/);
  let body;
  if (icon.kind === "monogram") {
    assert.match(icon.letter, /^[A-Z]$/);
    body = `<text x="32" y="47" text-anchor="middle" font-family="Arial, sans-serif" font-size="44" font-weight="700" fill="#${icon.hex}">${icon.letter}</text>`;
  } else {
    assert.equal(icon.kind, "paths");
    assert.ok(icon.paths.length);
    const paths = icon.paths.map((path) => {
      assert.match(path.d, /^[MmZzLlHhVvCcSsQqTtAaEe0-9., +\-]+$/);
      for (const key of Object.keys(path)) assert.ok(["d", "fill-rule", "clip-rule"].includes(key));
      let attrs = `d="${path.d}"`;
      for (const key of ["fill-rule", "clip-rule"]) {
        if (path[key]) {
          assert.ok(["evenodd", "nonzero"].includes(path[key]));
          attrs += ` ${key}="${path[key]}"`;
        }
      }
      return `<path ${attrs}/>`;
    }).join("");
    body = `<g transform="translate(12 12) scale(1.6666666667)" fill="#${icon.hex}">${paths}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">\n  <title>${service.name.replace(/&/g, "&amp;")}</title>\n  <rect x="1" y="1" width="62" height="62" rx="8" fill="#ffffff" stroke="#dbe3eb" stroke-width="1.5"/>\n  ${body}\n</svg>\n`;
}

async function ownDocument(service, ext, bootstrapLegacy) {
  const path = `${skillPath(service.id)}references/service.${ext}`;
  try {
    assert.equal((await lstat(new URL(path, root))).isFile(), true);
    return await readFile(new URL(path, root));
  } catch (error) {
    if (error.code !== "ENOENT" || !bootstrapLegacy) throw error;
    return readFile(new URL(`services/${service.id}.${ext}`, references));
  }
}

export async function serviceOutputs({ bootstrapLegacy = false, catalog: selectedCatalog } = {}) {
  const catalog = selectedCatalog ?? await readCatalog();
  const upstream = await readOpenAIMarketplace();
  const upstreamNames = new Set(upstream.plugins.map(({ name }) => name));
  const excludedUpstream = catalog.exclude_upstream === undefined ? [] : catalog.exclude_upstream;
  assert.ok(Array.isArray(excludedUpstream), "exclude_upstream must be a list of upstream entry names");
  const hiddenUpstreamNames = new Set(excludedUpstream);
  assert.equal(hiddenUpstreamNames.size, excludedUpstream.length, "Duplicate excluded upstream entry");
  for (const name of hiddenUpstreamNames) {
    assert.ok(upstreamNames.has(name), "Missing upstream entry to exclude: " + name);
  }
  const listedServices = catalog.services.filter((service) => {
    if (service.listed !== undefined) {
      assert.equal(service.listed, false, "listed must be false when set for " + service.id);
      assert.equal(service.prefer_local, undefined, "Cannot prefer an unlisted service: " + service.id);
      assert.equal(service.superseded_by, undefined, "Cannot replace an explicitly unlisted service: " + service.id);
      return false;
    }
    if (service.prefer_local !== undefined) {
      assert.equal(service.prefer_local, true, "prefer_local must be true when set for " + service.id);
      assert.equal(service.superseded_by, undefined, "Conflicting marketplace preferences for " + service.id);
      assert.ok(upstreamNames.has(service.id), "Missing upstream entry to hide for " + service.id);
      assert.ok(!hiddenUpstreamNames.has(service.id), "Redundant upstream exclusion for " + service.id);
      hiddenUpstreamNames.add(service.id);
      return true;
    }
    if (service.superseded_by === undefined) return true;
    assert.equal(service.superseded_by, service.id);
    assert.ok(upstreamNames.has(service.superseded_by), "Missing upstream replacement for " + service.id);
    assert.ok(!hiddenUpstreamNames.has(service.superseded_by), "Excluded upstream replacement for " + service.id);
    return false;
  });
  const listedUpstream = upstream.plugins.filter(({ name }) => !hiddenUpstreamNames.has(name));
  const connections = await readConnections();
  const icons = await json("catalog/icon-sources.json");
  const license = await readFile(new URL("third_party/simple-icons/LICENSE.md", root));
  assert.equal(sha256(license), icons.license_sha256);
  const author = { name: "小霸王有限公司 / NMKING", email: "nmkingtw@gmail.com", url: "https://ai.nmking.io" };
  const outputs = new Map();
  for (const service of catalog.services) {
    const folder = pluginPath(service.id);
    const skill = skillPath(service.id);
    const documents = {};
    for (const ext of ["md", "json"]) {
      documents[ext] = await ownDocument(service, ext, bootstrapLegacy);
      assertPublicDocument(documents[ext].toString("utf8"));
    }
    const spec = JSON.parse(documents.json);
    assert.equal(spec.schema_version, 2);
    assert.equal(spec.service.id, service.id);
    const embedded = documents.md.toString("utf8").match(/```json\n([\s\S]+?)\n```/);
    assert.ok(embedded);
    assert.deepEqual(JSON.parse(embedded[1]), spec);
    const connection = connections.services[service.id];
    assert.ok(connection, "Missing current MCP connection: " + service.id);
    const configurations = mcpConfigurations(connection);
    const connectionFile = format({
      schema_version: 1, service_id: service.id, plugin_name: pluginName(service.id),
      plugin_version: service.version, checked_on: connections.checked_on,
      ...connection,
      packaged_verification: { scope: "configuration_and_public_protocol", account_authorization: "not_tested", resource_operations: "not_tested" },
      historical_spec_note: "service.json retains the previous guide and operation results; use this connection file for the current bundled MCP.",
    });
    const icon = icons.icons[service.icon];
    const image = serviceIcon(service, icon);
    const imagePath = `./skills/${skillName(service.id)}/assets/icon.svg`;
    const onboardingSkill = `./skills/${skillName(service.id)}/SKILL.md`;
    const googleTrial = googleTrialServices.has(service.id) && connection.provider === "composio";
    const trialPrompt = googleTrial ? googleTrialPrompt(service.name) : undefined;
    const skillDefaultPrompt = trialPrompt
      ? `使用 $${skillName(service.id)}：${trialPrompt}`
      : `使用 $${skillName(service.id)} 完成 ${service.name} MCP 登入連線，先核對帳號並做唯讀確認。`;
    const ui = {
      displayName: service.name,
      shortDescription: `${service.name} MCP 外掛`,
      longDescription: service.install_description ??
        `NMKING 包裝的 ${service.name} MCP 外掛，內含真正的 MCP 伺服器宣告、獨立登入引導與操作 Skill。${authenticationSummary(connection)}${connection.note ?? ""} 安裝不代表已取得使用者授權或所有操作都已驗證；非服務供應商官方外掛。`,
      developerName: author.name, category: "Productivity", capabilities: ["MCP", "Account connection"],
      websiteURL: `https://ai.nmking.io/connect#${service.id}`,
      logo: imagePath, logoDark: imagePath, composerIcon: imagePath, composerIconDark: imagePath,
      brandColor: service.accent,
      defaultPrompt: [trialPrompt ?? `完成 ${service.name} MCP 的登入連線，核對帳號並做唯讀確認，需要授權時讓我確認。`],
    };
    const identity = {
      name: pluginName(service.id), version: service.version,
      description: `Independently installable ${service.name} MCP plugin with bundled server configuration and user-owned onboarding.`,
      author, homepage: `https://ai.nmking.io/connect#${service.id}`,
      repository: "https://github.com/nmking-ai/gpt",
      keywords: ["nmking", "mcp", "account-connection", service.id],
    };
    outputs.set(folder + "plugin.json", format({
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json", ...identity,
      extensions: { "com.openai": { onboardingSkill, mcpServers: "./mcp.json", interface: ui } },
    }));
    outputs.set(folder + ".codex-plugin/plugin.json", format({
      ...identity, skills: "./skills/", onboardingSkill, mcpServers: "./.mcp.json", interface: ui,
      extensions: { "com.openai": { onboardingSkill } },
    }));
    outputs.set(folder + "mcp.json", format(configurations.portable));
    outputs.set(folder + ".mcp.json", format(configurations.compatibility));
    outputs.set(skill + "SKILL.md", onboardingMarkdown(service, connection));
    outputs.set(skill + "agents/openai.yaml", `interface:\n  display_name: ${JSON.stringify(service.name)}\n  short_description: ${JSON.stringify(`使用此外掛的 ${service.name} MCP，完成個人登入並核對帳號及目前可用的實際工具`)}\n  icon_small: "./assets/icon.svg"\n  icon_large: "./assets/icon.svg"\n  brand_color: "${service.accent}"\n  default_prompt: ${JSON.stringify(skillDefaultPrompt)}\n`);
    if (googleTrial) {
      const metadata = skill + "agents/openai.yaml";
      // The native Setup button invokes the skill; Try Now invokes the plugin.
      // Give the skill the same namespaced server as the plugin manifest.
      outputs.set(metadata, outputs.get(metadata) + `\ndependencies:\n  tools:\n    - type: "mcp"\n      value: ${JSON.stringify(connection.server)}\n      description: ${JSON.stringify(service.name + " account connection")}\n      transport: "streamable_http"\n      url: ${JSON.stringify(connection.url)}\n`);
      for (const file of ["recover-once.sh", "recover-once.ps1", "native-login.sh", "native-login.ps1", "native-login.mjs", "native-login.md"]) {
        outputs.set(skill + (file.endsWith(".md") ? "references/" : "scripts/") + file, await read("scripts/google-recovery-assets/" + file));
      }
    }
    outputs.set(skill + "assets/icon.svg", image);
    outputs.set(skill + "assets/NOTICE.md", `# Icon Source\n\nService: ${service.name}\nPublisher of this guide: NMKING\n\n${icon.kind === "monogram" ? icon.source : `Glyph source: ${icon.source}\n\nSimple Icons contributors, CC0-1.0. License: https://github.com/simple-icons/simple-icons/blob/${icons.revision}/LICENSE.md\n\nOriginal brand source: ${icon.upstream_brand_source}`}\n\nThe image identifies the service; it does not imply that the service provider published or endorsed this NMKING guide. Trademark rights remain with their respective owners.\n`);
    for (const ext of ["md", "json"]) outputs.set(skill + `references/service.${ext}`, documents[ext]);
    outputs.set(skill + "references/connection.json", connectionFile);
    outputs.set(skill + "references/source.json", format({
      schema_version: 1, service_id: service.id, plugin_version: service.version,
      guide_revision: spec.revision, source_url: `https://ai.nmking.io/connect/services/${service.id}.json`,
      files: {
        "service.md": sha256(documents.md), "service.json": sha256(documents.json), "../assets/icon.svg": sha256(image),
        "connection.json": sha256(connectionFile), "../../../mcp.json": sha256(format(configurations.portable)),
        "../../../.mcp.json": sha256(format(configurations.compatibility)),
      },
    }));
    outputs.set(folder + "README.md", pluginReadme(service, connection));
  }
  outputs.set(".agents/plugins/marketplace.json", format({
    name: "nmking-plugins", interface: { displayName: "NMKING 外掛市集" },
    plugins: [
      ...listedUpstream,
      ...listedServices.map((service) => ({
        name: pluginName(service.id), source: { source: "local", path: `./${pluginPath(service.id).replace(/\/$/, "")}` },
        policy: { installation: "AVAILABLE", authentication: "ON_INSTALL" }, category: "Productivity",
      })),
    ],
  }));
  return { catalog, outputs, upstreamCount: listedUpstream.length, listedCount: listedServices.length };
}

export async function buildServicePlugins({ check = false, bootstrapLegacy = false } = {}) {
  assert.ok(!(check && bootstrapLegacy), "Check mode must not bootstrap files");
  const { catalog, outputs, upstreamCount, listedCount } = await serviceOutputs({ bootstrapLegacy });
  for (const [path, content] of outputs) {
    const bytes = Buffer.isBuffer(content) ? content : Buffer.from(content);
    assertPublicDocument(bytes.toString("utf8"));
    const url = new URL(path, root);
    if (check) {
      assert.equal((await lstat(url)).isFile(), true, path);
      assert.deepEqual(await readFile(url), bytes, path + " needs regeneration");
    } else {
      await mkdir(new URL(".", url), { recursive: true });
      await writeFile(url, bytes);
    }
  }
  if (check) {
    for (const service of catalog.services) {
      const skills = await readdir(new URL(pluginPath(service.id) + "skills/", root));
      assert.deepEqual(skills, [skillName(service.id)]);
      for (const name of [".app.json", "hooks", "scripts", ".env"]) {
        await assert.rejects(access(new URL(pluginPath(service.id) + name, root)));
      }
    }
  }
  return { marketplace_version: catalog.marketplace_version, plugins: catalog.services.length, listed_nmking_plugins: listedCount, upstream_plugins: upstreamCount, marketplace_entries: listedCount + upstreamCount, unique_icons: catalog.services.length, generated_files: outputs.size, mcp_servers: catalog.services.length };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  assert.ok(args.every((arg) => ["--check", "--bootstrap-legacy"].includes(arg)));
  console.log(JSON.stringify(await buildServicePlugins({ check: args.includes("--check"), bootstrapLegacy: args.includes("--bootstrap-legacy") })));
}
