import { test } from "node:test";
import * as assert from "node:assert/strict";
import { createDeleteTaskPlan } from "../src/taskDeletion";
import {
  getDirectSubTaskCount,
  taskDeleteConfirmationDescription
} from "../src/views/tasks/deleteTaskConfirmationText";
import type { BelkiTask } from "../src/types";

test("task delete confirmation copy handles tasks without sub-tasks", () => {
  assert.equal(getDirectSubTaskCount(task("parent"), [task("parent")]), 0);
  assert.match(taskDeleteConfirmationDescription(0), /undo/i);
});

test("task-only deletion warns that the direct children become independent tasks", () => {
  const parent = task("parent");
  const tasks = [parent, task("child-a", { parentId: "parent" }), task("grandchild", { parentId: "child-a" })];
  const single = taskDeleteConfirmationDescription(getDirectSubTaskCount(parent, tasks));
  assert.match(single, /1 sub-task .*separate task/);
  tasks.push(task("child-b", { parentId: "parent" }));
  const multiple = taskDeleteConfirmationDescription(getDirectSubTaskCount(parent, tasks));
  assert.match(multiple, /2 sub-tasks .*separate tasks/);
});

test("only active series warn about future occurrences, while ended series still lose history", () => {
  const active = task("series", {
    repeat: { frequency: "daily", interval: 1, mode: "scheduledDate", ends: "never" },
    completedOccurrences: ["2026-12-26"]
  });
  const series = taskDeleteConfirmationDescription(1, active);
  assert.match(series, /future/i);
  assert.match(series, /completion history/i);
  assert.match(series, /1 sub-task/);
  const ended = taskDeleteConfirmationDescription(0, { ...active, repeat: undefined, completed: true });
  assert.doesNotMatch(ended, /future/i);
  assert.match(ended, /completion history/i);
  assert.doesNotMatch(taskDeleteConfirmationDescription(0, task("normal")), /future|completion history/i);
});

test("deleting task only promotes direct sub-tasks to top-level tasks", () => {
  const tasks = [
    task("parent", { order: 0, sourcePath: "_belki_files/Data/2026-07.md" }),
    task("child-a", { parentId: "parent", order: 1, sourcePath: "_belki_files/Data/2026-07.md" }),
    task("child-b", { parentId: "parent", order: 2, sourcePath: "_belki_files/Data/2026-08.md" }),
    task("after", { order: 3, sourcePath: "_belki_files/Data/2026-08.md" })
  ];

  const plan = createDeleteTaskPlan(tasks, "parent");
  assert.ok(plan);
  assert.deepEqual(plan.deletedTaskIds, ["parent"]);
  assert.deepEqual(plan.promotedSubTaskIds, ["child-a", "child-b"]);
  assert.deepEqual(plan.tasks.map((candidate) => candidate.id), ["child-a", "child-b", "after"]);
  assert.equal(plan.tasks.find((candidate) => candidate.id === "child-a")?.parentId, undefined);
  assert.equal(plan.tasks.find((candidate) => candidate.id === "child-b")?.parentId, undefined);
  assert.deepEqual(plan.tasks.map((candidate) => candidate.order), [0, 1, 2]);
  assert.deepEqual(plan.changedSourcePaths, [
    "_belki_files/Data/2026-07.md",
    "_belki_files/Data/2026-08.md"
  ]);
});

test("deleting with sub-tasks removes direct sub-tasks but not nested descendants", () => {
  const tasks = [
    task("parent", { order: 0 }),
    task("child-a", { parentId: "parent", order: 1 }),
    task("child-b", { parentId: "parent", order: 2 }),
    task("grandchild", { parentId: "child-a", order: 3 })
  ];

  const plan = createDeleteTaskPlan(tasks, "parent", { includeSubtasks: true });
  assert.ok(plan);
  assert.deepEqual(plan.deletedTaskIds, ["parent", "child-a", "child-b"]);
  assert.deepEqual(plan.promotedSubTaskIds, []);
  assert.deepEqual(plan.tasks.map((candidate) => candidate.id), ["grandchild"]);
  assert.equal(plan.tasks[0].parentId, "child-a");
  assert.equal(plan.tasks[0].order, 0);
});

test("delete task plan returns undefined for missing tasks", () => {
  assert.equal(createDeleteTaskPlan([task("existing")], "missing"), undefined);
});

function task(id: string, overrides: Partial<BelkiTask> = {}): BelkiTask {
  return {
    id,
    title: id,
    completed: false,
    priority: "P4",
    labels: [],
    attachments: [],
    extraProperties: [],
    order: 0,
    sourcePath: "_belki_files/Data/2026-07.md",
    ...overrides
  };
}
