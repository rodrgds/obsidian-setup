import * as assert from "node:assert/strict";
import { test } from "node:test";
import { appendGoal, quarterAt, readGoals, toggleGoal } from "../src/quarters";

test("quarters use local dates and step across year boundaries", () => {
  assert.equal(quarterAt(new Date(2026, 11, 31, 23, 59), 1), "2027-Q1");
  assert.equal(quarterAt(new Date(2027, 0, 1), -1), "2026-Q4");
  assert.equal(quarterAt(new Date(2027, 3, 1)), "2027-Q2");
});

test("only goal checkboxes count and an exact toggle preserves the rest", () => {
  const note = "---\r\n- [ ] hidden\r\n---\r\n# Goals\r\n- [X] First\r\n~~~md\r\n- [ ] example\r\n~~~\r\n- [ ] Next\r\n- [ ] Next\r\n";
  const goals = readGoals(note);
  assert.deepEqual(goals.map(g => [g.text, g.done]), [["First", true], ["Next", false], ["Next", false]]);
  assert.equal(toggleGoal(note, goals[2]), note.slice(0, -12) + "- [x] Next\r\n");
  assert.throws(() => toggleGoal("# New\n" + note, goals[2]));
});

test("adding a goal preserves prose and creates a single checklist row", () => {
  assert.equal(appendGoal("Plan\r\n\r\nText", "One\ntwo"), "Plan\r\n\r\nText\r\n- [ ] One two\r\n");
  assert.equal(appendGoal("", "First"), "- [ ] First\n");
});
