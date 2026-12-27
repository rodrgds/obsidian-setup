import { test } from "node:test";
import * as assert from "node:assert/strict";
import { bindTitleSubmit } from "../src/views/task-detail/titleSubmit";

test("title Enter saves once after autocomplete has accepted its suggestion", () => {
  const title = new EventTarget();
  let saves = 0;
  title.addEventListener("keydown", event => event.preventDefault(), { once: true });
  bindTitleSubmit(title as HTMLInputElement, () => saves++);
  const enter = (options = {}) => title.dispatchEvent(
    Object.assign(new Event("keydown", { cancelable: true }), { key: "Enter", ...options })
  );
  enter();
  assert.equal(saves, 0);
  assert.equal(enter({ isComposing: true }), true);
  assert.equal(enter({ key: "ArrowDown" }), true);
  // A modified Enter must not generate a line break that looks like a soft-keyboard submit.
  assert.equal(enter({ shiftKey: true }), false);
  assert.equal(saves, 0);
  assert.equal(enter(), false);
  enter({ repeat: true });
  assert.equal(saves, 1);
});
