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
