import { test } from "node:test";
import * as assert from "node:assert/strict";
import type { App } from "obsidian";
import { standaloneEnabled } from "../src/startup/pluginOwnership";

test("standalone view and sync owners are respected in either plugin startup order", () => {
  const enabledPlugins = new Set(["sectioned-sidebar", "obsidian-livesync"]);
  const plugins: Record<string, unknown> = { "rgo-site": {} };
  const app = { plugins: { enabledPlugins, plugins } } as unknown as App;
  for (const id of ["sectioned-sidebar", "obsidian-livesync", "rgo-site"]) {
    assert.equal(standaloneEnabled(app, id), true);
    enabledPlugins.delete(id);
    delete plugins[id];
    assert.equal(standaloneEnabled(app, id), false);
  }
});
