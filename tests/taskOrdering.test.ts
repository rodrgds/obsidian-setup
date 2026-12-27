import { test } from "node:test";
import * as assert from "node:assert/strict";
import { parseTaskDocument, parseTasks } from "../src/parser";
import { serializeTaskDocument, serializeTasks } from "../src/serializer";
import { applyRepeatCompletion } from "../src/repeatUtils";
import { createDayMovePlan, orderDayTasks } from "../src/taskOrdering";
import { createTaskDueDateUpdatePlan } from "../src/taskBulkActions";
import type { BelkiTask } from "../src/types";

const day = "2027-01-03";
const first = "# Tasks\n- [ ] First\n  id:: a\n  due:: 2027-01-03\n  priority:: P1\n\nKeep this.";
const second = "- [ ] Second\n  id:: b\n  due:: 2027-01-03\n  priority:: P4";
const daily = "- [ ] Third\n  id:: c\n  due:: 2027-01-02\n  repeat:: daily\n  priority:: P2";

function ids(tasks: BelkiTask[]): string[] {
  return orderDayTasks(tasks).map(task => task.id);
}

test("a cross-day drop persists across monthly documents while leaving other dates alone", () => {
  const december = parseTaskDocument(first);
  const january = parseTaskDocument(second + "\n\n" + daily);
  const [unrelated] = parseTasks("- [ ] Other\n  id:: other\n  due:: 2027-02-01");
  const tasks = [...december.tasks, ...january.tasks, unrelated];
  const move = createDayMovePlan(tasks, "c", day, ["a", "b"], "b");
  assert.deepEqual(move.changedIds.sort(), ["a", "b", "c"]);
  assert.equal(move.tasks[3], unrelated);
  assert.equal(tasks[2].due, "2027-01-02");
  const left = serializeTaskDocument(december, move.tasks.slice(0, 1));
  const right = serializeTaskDocument(january, move.tasks.slice(1, 3));
  assert.ok(left.startsWith("# Tasks\n") && left.endsWith("Keep this."));
  const reloaded = [...parseTasks(left), ...parseTasks(right)];
  assert.deepEqual(ids(reloaded), ["a", "c", "b"]);
  assert.equal(reloaded[2].repeat?.frequency, "daily");
  assert.equal(reloaded[2].due, day);
  assert.equal(reloaded[2].priority, "P2");
});

test("same-day reordering supports first and last, preserving smart order among new tasks", () => {
  const tasks = parseTasks(first + "\n\n" + second);
  const front = createDayMovePlan(tasks, "b", day, ["a", "b"], "a");
  assert.deepEqual(ids(front.tasks), ["b", "a"]);
  assert.deepEqual(ids([{ ...tasks[0], id: "new" }, ...front.tasks, { ...tasks[1], id: "later" }]),
    ["b", "a", "new", "later"]);
  const end = createDayMovePlan(front.tasks, "b", day, ["b", "a"], null);
  assert.deepEqual(ids(end.tasks), ["a", "b"]);
});

test("rescheduling or advancing a repeat drops its old day position", () => {
  const tasks = parseTasks(first + "\n\n" + daily);
  const moved = createDayMovePlan(tasks, "c", day, ["a"], "a").tasks;
  const recurring = moved[1];
  const next = { ...recurring, ...applyRepeatCompletion(recurring, { completed: true }, day) };
  assert.equal(next.due, "2027-01-04");
  const bulk = createTaskDueDateUpdatePlan(moved, ["a"], next.due!).tasks[0];
  assert.doesNotMatch(serializeTasks([next, bulk]), /dayOrder::/);
  const manual = serializeTasks([recurring]).replace("due:: 2027-01-03", "due:: 2027-01-05");
  assert.doesNotMatch(serializeTasks(parseTasks(manual)), /dayOrder::/);
});

test("empty targets work and stale targets, invalid dates and no-op moves write nothing", () => {
  const tasks = parseTasks(first + "\n\n" + second + "\n\n" + daily);
  const moved = createDayMovePlan(tasks, "a", "2027-02-01", [], null);
  assert.deepEqual(moved.changedIds, ["a"]);
  assert.equal(moved.tasks[0].due, "2027-02-01");
  const cases: [string, string, string[], string | null][] = [
    ["a", day, ["a", "b"], "b"],
    ["b", day, ["a", "b"], null],
    ["a", day, ["a", "b"], "a"],
    ["a", day, ["a", "b"], "missing"],
    ["c", day, ["a", "b", "b"], null],
    ["c", day, ["a"], null],
    ["c", day, ["a", "missing"], null],
    ["c", "2027-02-29", [], null],
    ["missing", day, ["a", "b"], "a"]
  ];
  for (const args of cases) assert.deepEqual(createDayMovePlan(tasks, ...args).changedIds, []);
  for (const patch of [{ completed: true }, { parentId: "a" }]) {
    const hidden = [...tasks.slice(0, 2), { ...tasks[2], ...patch }];
    assert.deepEqual(createDayMovePlan(hidden, "c", day, ["a", "b"], null).changedIds, []);
  }
});

test("archived tasks stay untouched, and ambiguous IDs cannot update hidden tasks", () => {
  const tasks = parseTasks(first + "\n\n" + second + "\n\n" + daily);
  const hidden = { ...tasks[0], project: "Old" };
  const moved = createDayMovePlan([hidden, ...tasks.slice(1)], "c", day, ["b"], "b", ["Old"]);
  assert.equal(moved.tasks[0], hidden);
  assert.deepEqual(moved.changedIds.sort(), ["b", "c"]);
  const ambiguous = [{ ...hidden, id: "c" }, ...tasks.slice(1)];
  assert.deepEqual(createDayMovePlan(ambiguous, "c", day, ["b"], "b", ["Old"]).changedIds, []);
});
