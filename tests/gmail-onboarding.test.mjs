import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { readCatalog, skillPath } from "../scripts/build-service-plugins.mjs";
import { onboardingMarkdown, readConnections } from "../scripts/mcp-connections.mjs";
import { root } from "../scripts/sync-connect.mjs";

const { services } = await readCatalog();
const { services: profiles } = await readConnections();
const skill = await readFile(new URL(skillPath("gmail") + "SKILL.md", root), "utf8");

test("the installed Gmail skill comes from the maintained generator and uses only its own connection", () => {
  const gmail = services.find(({ id }) => id === "gmail");
  assert.equal(skill, onboardingMarkdown(gmail, profiles.gmail));
  assert.equal(profiles.gmail.server, "nmking-gmail");
  assert.equal(profiles.gmail.toolkit, "gmail");
  assert.equal(profiles.gmail.url, "https://connect.composio.dev/mcp");
  assert.match(skill, /nmking-gmail/);
  assert.doesNotMatch(skill, /codex mcp add|cua\.createBrowserTab/);
});

test("the Gmail account check never substitutes reading a message for proof of identity", () => {
  assert.match(skill, /GMAIL_GET_PROFILE/);
  assert.match(skill, /GMAIL_WHO_AM_I/);
  assert.match(skill, /ACCOUNT_ID|connected_account_id/i);
  assert.match(skill, /信箱/);
  assert.doesNotMatch(skill, /GMAIL_(?:LIST_MESSAGES|FETCH_EMAILS|GET_MESSAGE|SEND_EMAIL|CREATE_EMAIL_DRAFT|DELETE_MESSAGE)/);
});

test("the published package distinguishes historical checks from this user's OAuth and API results", async () => {
  const info = JSON.parse(await readFile(new URL(skillPath("gmail") + "references/connection.json", root)));
  assert.equal(info.service_id, "gmail");
  assert.equal(info.authentication, "oauth_and_toolkit");
  assert.equal(info.packaged_verification.account_authorization, "not_tested");
  assert.equal(info.packaged_verification.resource_operations, "not_tested");
});
