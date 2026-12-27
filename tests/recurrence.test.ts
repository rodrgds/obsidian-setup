import { test } from "node:test";
import * as assert from "node:assert/strict";
import { buildActivityData, getActivityDataSignature } from "../src/activityData";
import { parseTasks } from "../src/parser";
import { applyRepeatCompletion, getRepeatLabel, nextOccurrence, normalizeRepeatRule } from "../src/repeatUtils";
import { serializeTasks } from "../src/serializer";
import type { RepeatRule } from "../src/types";

const daily: RepeatRule = { frequency: "daily", mode: "scheduledDate", interval: 1, ends: "never" };

test("monthly and yearly schedules return to their original day after a shorter month", () => {
  const monthly: RepeatRule = { ...daily, frequency: "monthly", dayOfMonth: 31 };
  assert.equal(nextOccurrence(monthly, "2027-01-31"), "2027-02-28");
  assert.equal(nextOccurrence(monthly, "2027-02-28"), "2027-03-31");
  const yearly: RepeatRule = { ...daily, frequency: "yearly", month: 2, dayOfMonth: 29 };
  assert.equal(nextOccurrence(yearly, "2024-02-29"), "2025-02-28");
  assert.equal(nextOccurrence(yearly, "2027-02-28"), "2028-02-29");
});

test("weekday intervals count workdays across weekends", () => {
  const rule: RepeatRule = { ...daily, frequency: "weekdays", interval: 2 };
  assert.equal(nextOccurrence(rule, "2026-12-25"), "2026-12-29");
  assert.equal(nextOccurrence(rule, "2026-12-27"), "2026-12-29");
  assert.equal(getRepeatLabel(rule), "Every 2 weekdays");
});

test("the default After 1 option ends after one completion", () => {
  assert.equal(normalizeRepeatRule({ ...daily, ends: "afterOccurrences" }).endsCount, 1);
});

test("activity counts recurring completions and links back to the current task", () => {
  const [task] = parseTasks("- [ ] Read\n  due:: 2027-01-04\n  completedOccurrences:: 2027-01-02, 2027-01-03");
  const activity = buildActivityData([task]);
  assert.equal(activity.allTimeCount, 2);
  assert.equal(activity.byDate.get("2027-01-02")?.[0], task);
  const completed = { ...task, completed: true, completedDate: "2027-01-04",
    completedOccurrences: [...task.completedOccurrences!, "2027-01-04"] };
  assert.equal(buildActivityData([completed]).allTimeCount, 3);
  assert.notEqual(getActivityDataSignature([task]), getActivityDataSignature([completed]));
});

test("late completions preserve the scheduled cadence or start from completion, as selected", () => {
  const [task] = parseTasks("- [ ] Read\n  due:: 2026-12-01");
  const rule = { ...daily, interval: 3 };
  const draft = { completed: true, title: "Read a book", completedDate: "2026-12-09" };
  const scheduled = applyRepeatCompletion({ ...task, repeat: rule }, draft, "2026-12-09");
  assert.equal(scheduled.due, "2026-12-10");
  assert.equal(scheduled.title, draft.title);
  assert.equal(scheduled.completed, false);
  assert.equal(scheduled.completedDate, undefined);
  assert.deepEqual(scheduled.completedOccurrences, ["2026-12-09"]);
  const relative = applyRepeatCompletion(task, {
    ...draft, repeat: { ...rule, mode: "completedDate" }
  }, "2026-12-09");
  assert.equal(relative.due, "2026-12-12");
  const permanent = { ...draft, repeat: undefined };
  assert.deepEqual(applyRepeatCompletion({ ...task, repeat: rule }, permanent, "2026-12-09"), permanent);
});

test("multi-day repeats skip off weeks and include the final scheduled day", () => {
  const [task] = parseTasks("- [ ] Read\n  due:: 2026-12-07");
  task.repeat = { ...daily, frequency: "weekly", interval: 2, weekdays: [1, 3, 5],
    ends: "onDate", endsDate: "2026-12-23" };
  const patch = { completed: true };
  const first = applyRepeatCompletion(task, patch, "2026-12-15");
  assert.equal(first.due, "2026-12-21");
  const second = applyRepeatCompletion({ ...task, ...first }, patch, "2026-12-21");
  assert.equal(second.due, "2026-12-23");
  const last = applyRepeatCompletion({ ...task, ...second }, patch, "2026-12-23");
  assert.equal(last.completed, true);
  assert.equal(last.repeat, undefined);
  assert.deepEqual(last.completedOccurrences, ["2026-12-15", "2026-12-21", "2026-12-23"]);
});

test("custom monthly rules retain their day and completion limit through Markdown saves", () => {
  let [task] = parseTasks("- [ ] Read\n  due:: 2027-01-31");
  task.repeat = { ...daily, frequency: "monthly", ends: "afterOccurrences", endsCount: 3 };
  for (const due of ["2027-01-31", "2027-02-28", "2027-03-31"]) {
    assert.equal(task.due, due);
    assert.equal(task.completed, false);
    const patch = applyRepeatCompletion(task, { completed: true }, due);
    [task] = parseTasks(serializeTasks([{ ...task, ...patch }]));
  }
  assert.equal(task.completed, true);
  assert.equal(task.repeat, undefined);
  assert.equal(task.completedDate, "2027-03-31");
  assert.equal(buildActivityData([task]).allTimeCount, 3);
});

test("moving an anchored calendar task across a month or year keeps the next future date", () => {
  assert.equal(nextOccurrence({ ...daily, frequency: "yearly", month: 12, dayOfMonth: 10 }, "2027-01-15"), "2027-12-10");
  assert.equal(nextOccurrence({ ...daily, frequency: "monthly", dayOfMonth: 28 }, "2027-01-02"), "2027-01-28");
  assert.equal(nextOccurrence({ ...daily, frequency: "monthly", dayOfMonth: 31 }, "2027-02-28"), "2027-03-31");
});
