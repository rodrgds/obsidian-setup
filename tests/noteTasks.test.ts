import { test } from "node:test";
import * as assert from "node:assert/strict";
import {
  taskMarkerStart,
  readNotes,
  planNotes,
  parseLine,
  migrateNotes,
  type Layout
} from "../src/storage/noteTasks";
import type { BelkiTask } from "../src/types";

const layout: Layout = { folder: "daily", inbox: "inbox/Tasks.md", metadata: "_setup/tasks.json" };
const today = "2026-12-27",
  tomorrow = "2026-12-28";
const a = "daily/" + today + ".md",
  b = "daily/" + tomorrow + ".md";
const task: BelkiTask = {
  id: "task-sample",
  title: "Read [[Book#Part|chapter]]",
  due: today,
  created: today,
  priority: "P2",
  project: "School",
  labels: ["study"],
  attachments: [],
  extraProperties: [],
  order: 0,
  completed: false
};
function reload(notes: Map<string, string>) {
  return readNotes(notes, layout, today);
}
function save(notes: Map<string, string>, tasks: BelkiTask[]) {
  return new Map([...notes, ...planNotes(reload(notes), tasks)]);
}

test("plain daily checkboxes including tags are authoritative, fenced examples and prose survive", () => {
  const raw =
    "---\ntags: [personal]\n---\n# Day\n~~~md\n- [ ] Example\n~~~\n- [ ] Finish [[A #B|C]] #study/math\n  My details\n";
  const notes = new Map([
    [a, raw],
    ["daily/Recurring.md", "- [ ] Ignore"],
    ["elsewhere/2026-12-27.md", "- [ ] Test"]
  ]);
  const { tasks } = reload(notes);
  assert.equal(tasks.length, 1);
  assert.equal(tasks[0].title, "Finish [[A #B|C]]");
  assert.deepEqual(tasks[0].labels, ["study/math"]);
  assert.equal(tasks[0].due, today);
  const updated = save(notes, [{ ...tasks[0], completed: true, completedDate: today }]);
  assert.match(updated.get(a)!, /- \[x\] Finish \[\[A #B\|C\]\] #study\/math/);
  assert.ok(updated.get(a)!.endsWith("  My details\n"));
  assert.equal(reload(updated).tasks[0].completed, true);
  assert.equal(parseLine("- [ ] [[Work#Heading]]! #health")?.title, "[[Work#Heading]]!");
});

test("reschedule, edit in Markdown, move to Inbox and delete preserve unrelated lines and metadata", () => {
  const raw = "## Tasks\r\n- [ ] Existing\r\n\r\n## Journal\r\nBody\r\n";
  const notes = new Map([
    [a, raw],
    [b, "My writing"]
  ]);
  const first = save(notes, [...reload(notes).tasks, task]);
  assert.ok(first.get(a)!.includes("- [ ] Read [[Book#Part|chapter]] #study ^task-sample\r\n"));
  assert.ok(!first.get(layout.metadata)!.includes("Read [[Book"));
  const moved = save(
    first,
    reload(first).tasks.map((t) => (t.id === task.id ? { ...t, due: tomorrow } : t))
  );
  assert.equal(moved.get(a), raw);
  moved.set(b, moved.get(b)!.replace("[ ] Read", "[x] Study").replace("#study", "#learn"));
  const edited = reload(moved).tasks.find((t) => t.id === task.id)!;
  assert.equal(edited.completed, true);
  assert.equal(edited.project, "School");
  assert.equal(edited.title, "Study [[Book#Part|chapter]]");
  assert.deepEqual(edited.labels, ["learn"]);
  const inbox = save(moved, [reload(moved).tasks[0], { ...edited, due: undefined }]);
  assert.match(inbox.get(layout.inbox)!, /Study/);
  assert.ok(!inbox.get(b)!.includes("Study"));
  const deleted = save(
    inbox,
    reload(inbox).tasks.filter((t) => t.id !== task.id)
  );
  assert.equal(reload(deleted).tasks.length, 1);
});

test("migration adopts planner checkboxes and completing a series in a note reuses the next one exactly once", () => {
  const series: BelkiTask = {
    ...task,
    title: "Run",
    labels: [],
    repeat: { frequency: "daily", interval: 1, mode: "scheduledDate", ends: "never" }
  };
  const notes = new Map([
    [a, "- [ ] Run\n- [ ] Extra\n"],
    [b, "- [ ] Run\n"],
    ["daily/Recurring.md", "- [ ] Run @ daily\n"]
  ]);
  const migrated = new Map([...notes, ...migrateNotes(reload(notes), [series])]);
  assert.equal(reload(migrated).tasks.length, 2);
  assert.equal(migrated.get(b), notes.get(b));
  migrated.set(a, migrated.get(a)!.replace("[ ] Run", "[x] Run"));
  const checked = reload(migrated);
  const next = new Map([...migrated, ...planNotes(checked, checked.tasks)]);
  assert.match(next.get(a)!, /\[x\] Run/);
  assert.equal(next.get(b)!.match(/Run/g)?.length, 1);
  const active = reload(next).tasks.find((t) => t.id === series.id)!;
  assert.deepEqual(active.completedOccurrences, [today]);
  assert.equal(active.due, tomorrow);
  assert.equal(active.completed, false);
  assert.equal(planNotes(reload(next), reload(next).tasks).size, 0);
});

test("live preview conceals only generated task suffixes, including past occurrences", () => {
  const visible = "- [x] [[Book]] #read";
  for (const suffix of [
    " ^task-my5mumsi-g9fvm6",
    " ^setup-done-task-my5mumsi-g9fvm6-2026-12-27",
    " ^note-1j6d002"
  ]) {
    assert.equal(taskMarkerStart(visible + suffix), visible.length);
  }
  for (const line of ["Text ^task-my5mumsi-g9fvm6", visible + " ^my-id", visible + " ^task-list", visible]) {
    assert.equal(taskMarkerStart(line), -1);
  }
});

test("adding to a checklist-only day continues its list", () => {
  const original = new Map([[a, "- [ ] Existing\n"]]);
  const notes = save(original, [...reload(original).tasks, task]);
  assert.equal(notes.get(a), "- [ ] Existing\n- [ ] Read [[Book#Part|chapter]] #study ^task-sample\n");
});
