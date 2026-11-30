import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compiled = ts.transpileModule(await readFile(new URL("../src/polymet/lib/platform-settings.ts", import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const configuration = {
  success: true,
  settings: {
    platform: { name: "Backend Platform", supportEmail: "help@example.test", maintenanceEnabled: false, maintenanceMessage: "Scheduled maintenance" },
    security: { adminSessionMinutes: 30, passwordMinLength: 16 },
    revision: 7, updatedAt: "2026-11-29T00:00:00.000Z",
  },
  authentication: { emailVerificationRequired: true, adminSignIn: "email_otp", otpLength: 6, otpExpiresSeconds: 300, otpAttempts: 5 },
};
function harness(reply = configuration) {
  const exports = {}, calls = [];
  runInNewContext(compiled, { exports, require: (name) => {
    if (name === "@/polymet/lib/api-client") return { apiClient: { get: async (...args) => { calls.push(args); return reply; } } };
    if (name === "@/polymet/lib/admin-service") return {
      invalidResponse: (endpoint) => { throw new Error(`Invalid response: ${endpoint}`); },
      mutateAdmin: async (...args) => { calls.push(args); return reply; },
    };
    return require(name);
  } });
  return { ...exports, calls };
}
test("settings read backend values and save the loaded revision without inventing defaults", async () => {
  const api = harness();
  const signal = new AbortController().signal;
  const data = await api.fetchConfiguration(signal);
  assert.equal(data.settings.security.passwordMinLength, 16);
  assert.equal(api.calls[0][1].signal, signal);
  await api.savePlatform(data.settings.platform, data.settings.revision, "Approved platform change");
  await api.saveSecurity(data.settings.security, data.settings.revision, "Approved security change");
  assert.equal(api.calls[1][0], "/settings/platform");
  assert.equal(api.calls[2][0], "/settings/security");
  assert.equal(api.calls[1][1].expectedRevision, 7);
  assert.equal(api.calls[2][1].expectedRevision, 7);
  assert.equal(api.calls[2][2], "patch");
});
test("malformed configuration or weakened authentication policy is rejected explicitly", () => {
  for (const reply of [
    { ...configuration, settings: { ...configuration.settings, revision: undefined } },
    { ...configuration, settings: { ...configuration.settings, security: { adminSessionMinutes: 10.5, passwordMinLength: 16 } } },
    { ...configuration, authentication: { ...configuration.authentication, emailVerificationRequired: false } },
  ]) assert.throws(() => harness().readConfiguration(reply), /Invalid response/);
});
test("session revocation sends explicit audience and acknowledgement and requires a confirmed count", async () => {
  const api = harness({ success: true, audience: "users", revokedCount: 3 });
  assert.equal(await api.revokeSessions("users", "Investigate session incident"), 3);
  assert.equal(api.calls[0][1].acknowledged, true);
  for (const response of [
    { success: true, audience: "admins", revokedCount: 3 },
    { success: true, audience: "users", revokedCount: -1 },
    { success: true, audience: "users" },
  ]) await assert.rejects(harness(response).revokeSessions("users", "Investigate session incident"), /Invalid response/);
});
