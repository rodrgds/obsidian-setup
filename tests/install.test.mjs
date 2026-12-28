import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { install } from "../scripts/install.mjs";

test("migration keeps unrelated settings, LiveSync, and later customizations", t => {
  const vault = mkdtempSync(join(tmpdir(), "setup-"));
  t.after(() => rmSync(vault, { recursive: true, force: true }));
  const path = file => join(vault, ".obsidian", file);
  const put = (file, data) => writeFileSync(path(file), JSON.stringify(data));
  const read = file => JSON.parse(readFileSync(path(file), "utf8"));
  for (const id of ["belki-today", "sectioned-sidebar", "obsidian-livesync"]) {
    mkdirSync(path("plugins/" + id), { recursive: true });
  }
  put("plugins/obsidian-livesync/data.json", { local: true });
  put("community-plugins.json", ["obsidian-livesync", "third-party", "rgo-site", "sectioned-sidebar", "enchanted-animations", "obsidian-minimal-settings"]);
  put("appearance.json", { cssTheme: "Minimal", enabledCssSnippets: ["rgo", "other"] });
  put("plugins/sectioned-sidebar/data.json", { language: "pt" });
  const settings = "plugins/belki-today/data.json";
  put(settings, { settings: { defaultProject: "Work" } });
  install(vault);
  assert.deepEqual(read(settings), { settings: { defaultProject: "Work" }, modules: { navigation: { language: "pt" } } });
  put(settings, { ...read(settings), modules: { navigation: { language: "en" } } });
  install(vault);
  assert.equal(read(settings).modules.navigation.language, "en");
  assert.deepEqual(read("community-plugins.json"), ["obsidian-livesync", "third-party", "belki-today"]);
  assert.deepEqual(read("appearance.json"), { cssTheme: "", enabledCssSnippets: ["other"] });
  assert.deepEqual(read("plugins/obsidian-livesync/data.json"), { local: true });
  assert.equal(read("plugins/sectioned-sidebar/data.json").language, "pt");
});

test("sync takeover installs an embedded engine before retiring the configured standalone copy", t => {
  const vault = mkdtempSync(join(tmpdir(), "setup-sync-"));
  t.after(() => rmSync(vault, { recursive: true, force: true }));
  const file = p => join(vault, ".obsidian", p);
  const registry = file("community-plugins.json");
  const config = file("plugins/obsidian-livesync/data.json");
  mkdirSync(file("plugins/obsidian-livesync"), { recursive: true });
  writeFileSync(registry, JSON.stringify(["third-party", "obsidian-livesync"]));
  assert.throws(() => install(vault, { takeOverSync: true }), /configured/);
  assert.deepEqual(JSON.parse(readFileSync(registry)), ["third-party", "obsidian-livesync"]);
  const privateData = JSON.stringify({ isConfigured: true, localOnly: "keep-on-device" });
  writeFileSync(config, privateData);
  install(vault, { takeOverSync: true });
  assert.match(readFileSync(file("plugins/belki-today/main.js"), "utf8"), /function __setupRequireLiveSync/);
  assert.deepEqual(JSON.parse(readFileSync(registry)), ["third-party", "belki-today"]);
  const saved = readFileSync(file("plugins/belki-today/data.json"), "utf8");
  assert.equal(JSON.parse(saved).modules.sync.enabled, true);
  assert.ok(!saved.includes("keep-on-device"));
  assert.equal(readFileSync(config, "utf8"), privateData);
});
