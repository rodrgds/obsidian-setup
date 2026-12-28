import * as assert from "node:assert/strict";
import { test } from "node:test";
import { applyPreferenceChanges } from "../src/preferenceChanges";

test("a stale form saves only the changes made on this device", () => {
  const base = {
    projectColors: { Studio: "blue", Personal: "green" },
    labelRegistry: ["old", "reading"],
    defaultProject: "Studio"
  };
  const edited = { ...base, projectColors: { Studio: "blue" }, labelRegistry: ["old", "desktop"] };
  const synced = {
    projectColors: { Studio: "orange", Personal: "green", School: "red" },
    labelRegistry: ["reading", "phone"],
    defaultProject: "School"
  };
  assert.deepEqual(applyPreferenceChanges(base, edited, synced), {
    projectColors: { Studio: "orange", School: "red" },
    labelRegistry: ["phone", "desktop"],
    defaultProject: "School"
  });
  assert.equal(synced.projectColors.Personal, "green");
});

test("normalizing a sparse file or adding the same project twice needs no rewrite", () => {
  const loaded = { sidebarCollapsed: false, projectRegistry: ["Studio"] };
  const synced = { projectRegistry: ["Personal", "Studio"] };
  assert.deepEqual(applyPreferenceChanges(loaded, loaded, synced), synced);
  assert.deepEqual(applyPreferenceChanges(loaded, { ...loaded, ...synced }, synced), synced);
});
