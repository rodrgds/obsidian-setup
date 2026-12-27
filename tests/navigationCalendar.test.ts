import { test } from "node:test";
import * as assert from "node:assert/strict";
import { calendarDays, isoWeek, pageDate } from "../src/navigation/dates";

const day = (date: Date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

test("compact calendar includes this week and next from Monday to Sunday", () => {
  const days = calendarDays(new Date(2026, 11, 27), false);
  assert.equal(days.length, 14);
  assert.deepEqual(day(days[0]), [2026, 12, 21]);
  assert.deepEqual(day(days[13]), [2027, 1, 3]);
  assert.deepEqual([isoWeek(days[0]), isoWeek(days[7]), isoWeek(days[13])], [52, 53, 53]);
  assert.equal(isoWeek(new Date(2027, 0, 4)), 1);
});

test("calendar covers whole months including leap day and partial weeks", () => {
  const leap = calendarDays(new Date(2024, 1, 15), true);
  assert.deepEqual(day(leap[0]), [2024, 1, 29]);
  assert.deepEqual(day(leap[31]), [2024, 2, 29]);
  assert.deepEqual(day(leap[34]), [2024, 3, 3]);
  assert.equal(leap.length, 35);
  assert.equal(calendarDays(new Date(2021, 1, 1), true).length, 28);
  assert.equal(calendarDays(new Date(2026, 2, 29), true).length, 42);
});

test("paging preserves adjacent weeks across DST and never skips shorter months", () => {
  const first = new Date(2026, 2, 23);
  assert.deepEqual(day(pageDate(first, 1, false)), [2026, 4, 6]);
  assert.deepEqual(day(pageDate(new Date(2026, 2, 31), -1, true)), [2026, 2, 1]);
  assert.deepEqual(day(pageDate(new Date(2026, 11, 31), 1, true)), [2027, 1, 1]);
  assert.deepEqual(day(first), [2026, 3, 23]);
});
