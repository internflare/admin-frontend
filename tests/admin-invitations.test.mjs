import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);
const compile = async (path) => ts.transpileModule(await readFile(new URL(path, import.meta.url), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const roles = { exports: {} };
runInNewContext(await compile("../src/polymet/data/admin-roles.tsx"), { exports: roles.exports });
const settings = await compile("../src/polymet/pages/settings.tsx");
const passthrough = new Proxy({}, { get: () => (props) => props.children });

function invitationOptions(roleId) {
  const module = { exports: {} };
  runInNewContext(settings, {
    exports: module.exports,
    require(id) {
      if (id === "react") return { useState: (initial) => [initial, () => {}], useCallback: (callback) => callback };
      if (id === "@/polymet/data/admin-roles") return roles.exports;
      if (id === "@/polymet/components/admin-auth-provider") return { useAdminAuth: () => ({ admin: { id: "admin-1", roleId } }) };
      if (id === "@/polymet/lib/use-admin-query") return { useAdminQuery: () => ({ data: [], loading: false }) };
      if (id === "@/polymet/lib/use-admin-mutation") return { useAdminMutation: () => ({ submitting: false, error: null, run: async (fn) => fn() }) };
      if (id === "@/polymet/lib/admin-service") return { resources: { admins: {}, features: {} } };
      if (id.startsWith("@/components/ui/") || id.endsWith("/section-card") || id.endsWith("/permission-controls")) return passthrough;
      if (id.startsWith("@/")) return new Proxy({}, { get: () => () => null });
      return require(id);
    },
  });
  const options = new Map();
  function visit(node) {
    if (Array.isArray(node)) return node.forEach(visit);
    if (!node || typeof node !== "object") return;
    if (typeof node.type === "function") return visit(node.type(node.props));
    if (node.type === "option") options.set(node.props.value, node.props.children);
    visit(node.props?.children);
  }
  visit(module.exports.default({ initialTab: "admins" }));
  return options;
}

test("full-access administrators can select Developer and Super administrator when inviting", () => {
  for (const actor of ["super_admin", "developer"]) {
    const options = invitationOptions(actor);
    assert.equal(options.get("super_admin"), "Super administrator");
    assert.equal(options.get("developer"), "Developer");
    assert.ok(options.has("support"));
  }
});

test("other system managers cannot select full-access invitation roles", () => {
  const options = invitationOptions("support");
  assert.equal(options.has("super_admin"), false);
  assert.equal(options.has("developer"), false);
  assert.ok(options.has("finance"));
});
