import { test } from "node:test";
import * as assert from "node:assert/strict";
import { menuPosition } from "../src/views/tasks/menuPosition";

test("opening the month grid switches sides when it no longer fits below", () => {
  const button = { top: 534, bottom: 560 };
  assert.equal(menuPosition(button, 178, 844).top, 566);
  const expanded = menuPosition(button, 386, 844);
  assert.ok(expanded.top >= 12 && expanded.top + 386 < button.top);
  assert.ok(expanded.maxHeight >= 386);
});

test("a keyboard-sized viewport keeps the menu reachable and scrollable", () => {
  const { top, maxHeight } = menuPosition({ top: 120, bottom: 150 }, 420, 290, 40);
  assert.ok(top >= 52 && top + maxHeight <= 318);
});
