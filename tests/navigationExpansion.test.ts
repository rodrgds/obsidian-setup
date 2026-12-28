import * as assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { transformSync } from "esbuild";

// Load the actual JS sidebar controller without mounting an Obsidian workspace.
const moduleShim = { exports: {} };
runInNewContext(transformSync(readFileSync("src/navigation/sidebar.js", "utf8"), { format: "cjs" }).code, {
  module: moduleShim,
  require: (id: string) => id === "obsidian"
    ? { FuzzySuggestModal: class {}, ItemView: class {}, Modal: class {} }
    : {},
});
const { SectionedSidebar } = moduleShim.exports as any;

function fixture() {
  let shared = {
    expandedFolders: ["Notes/Books"],
    sections: [{ id: "pinned", name: "Pinned", collapsed: true, items: ["Notes"] }],
  };
  let writes = 0;
  function device() {
    const local = new Map<string, unknown>();
    return async () => {
      const app = {
        workspace: { getLeavesOfType: () => [] },
        loadLocalStorage: (key: string) => structuredClone(local.get(key)),
        saveLocalStorage: (key: string, value: unknown) => local.set(key, structuredClone(value)),
      };
      const sidebar = new SectionedSidebar({ app }, {
        load: () => structuredClone(shared),
        save: (settings: typeof shared) => { shared = structuredClone(settings); writes++; },
      });
      await sidebar.loadSettings();
      return sidebar;
    };
  }
  return { device, get shared() { return shared; }, get writes() { return writes; } };
}

test("navigation opens locally while pin edits still sync across devices", async () => {
  const vault = fixture();
  const desktop = vault.device();
  const phone = vault.device();
  const left = await desktop();
  const right = await phone();
  assert.ok(left.isFolderExpanded("Notes/Books"));
  await left.toggleFolder("Notes/Books");
  await left.toggleSection("pinned");
  assert.equal(vault.writes, 0);
  await left.addItemToSection("pinned", "Sketches");
  assert.equal(vault.writes, 1);
  assert.deepEqual(vault.shared.expandedFolders, ["Notes/Books"]);
  assert.equal(vault.shared.sections[0].collapsed, true);
  await right.onExternalSettingsChange();
  assert.deepEqual([...right.getSection("pinned").items], ["Notes", "Sketches"]);
  assert.ok(right.isFolderExpanded("Notes/Books"));
  assert.ok(right.isSectionCollapsed(right.getSection("pinned")));
  const reopened = await desktop();
  assert.equal(reopened.isFolderExpanded("Notes/Books"), false);
  assert.equal(reopened.isSectionCollapsed(reopened.getSection("pinned")), false);
});

test("renaming and deleting unpinned folders only updates local expansion", async () => {
  const vault = fixture();
  const desktop = vault.device();
  const sidebar = await desktop();
  await sidebar.toggleFolder("Other/Child");
  await sidebar.handleRename("Archive", "Other");
  await sidebar.onExternalSettingsChange();
  assert.ok(sidebar.isFolderExpanded("Archive/Child"));
  assert.equal(sidebar.isFolderExpanded("Other/Child"), false);
  await sidebar.handleDelete("Archive");
  assert.equal((await desktop()).isFolderExpanded("Archive/Child"), false);
  assert.equal(vault.writes, 0);
  await sidebar.handleRename("Journal", "Notes");
  assert.equal(vault.writes, 1);
  assert.deepEqual(vault.shared.sections[0].items, ["Journal"]);
  assert.ok((await desktop()).isFolderExpanded("Journal/Books"));
});
