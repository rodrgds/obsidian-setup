import * as assert from "node:assert/strict";
import { test } from "node:test";
import { parseNaturalDate, parseTaskDate, TitleDate } from "../src/naturalDate";
import { parseQuickAddTokens } from "../src/views/quickAddAutocomplete";

const today = "2026-12-27"; // Sunday

test("relative days and weeks roll over the year and use calendar days", () => {
  for (const [phrase, due] of [
    ["in two days", "2026-12-29"], ["daqui a duas semanas", "2027-01-10"], ["today", today], ["Tomorrow", "2026-12-28"], ["day after tomorrow", "2026-12-29"],
    ["in 3 days", "2026-12-30"], ["next week", "2027-01-03"], ["in 2 weeks", "2027-01-10"],
    ["daqui a 3 dias", "2026-12-30"], ["depois de amanhã", "2026-12-29"],
    ["semana que vem", "2027-01-03"], ["amanha", "2026-12-28"]
  ]) assert.equal(parseNaturalDate(phrase, today), due, phrase);
  assert.equal(parseNaturalDate("tomorrow", "2026-03-29"), "2026-03-30");
  assert.equal(parseNaturalDate("next month", "2027-01-31"), "2027-02-28");
  assert.equal(parseNaturalDate("29 February", "2027-06-01"), "2028-02-29");
  assert.equal(parseNaturalDate("daqui a um mês", "2027-12-01"), "2028-01-01");
});

test("weekdays mean the nearest matching date, next always moves forward", () => {
  assert.equal(parseNaturalDate("Sunday", today), today);
  assert.equal(parseNaturalDate("next Sunday", today), "2027-01-03");
  assert.equal(parseNaturalDate("next Friday", today), "2027-01-01");
  assert.equal(parseNaturalDate("próxima segunda-feira", today), "2026-12-28");
  assert.equal(parseNaturalDate("sexta", today), "2027-01-01");
});

test("specific dates accept calendar names and day-first numbers without overflow", () => {
  for (const phrase of ["Jan 2", "January 2nd, 2027", "2 January", "2 de janeiro de 2027", "02/01", "2027-01-02"]) {
    assert.equal(parseNaturalDate(phrase, today), "2027-01-02", phrase);
  }
  assert.equal(parseNaturalDate("29 February 2028", today), "2028-02-29");
  for (const phrase of ["2026-02-29", "31 April", "13/13", "tomorrow at noon", "January", "a week ago", ""]) {
    assert.equal(parseNaturalDate(phrase, today), undefined, phrase);
  }
});

test("quick-add tokens surrounding date expressions stay independent", () => {
  const tokens = parseQuickAddTokens("Call Mum #home next Friday //family");
  assert.deepEqual(parseTaskDate(tokens.title, today), { title: "Call Mum", due: "2027-01-01" });
  assert.equal(tokens.project, "family");
  assert.deepEqual(tokens.labels, ["home"]);
  assert.deepEqual(parseTaskDate("Comprar pão amanhã", today), { title: "Comprar pão", due: "2026-12-28" });
  assert.deepEqual(parseTaskDate("Pack in 3 days", today), { title: "Pack", due: "2026-12-30" });
  assert.deepEqual(parseTaskDate("Call on Wednesday", today), { title: "Call", due: "2026-12-30" });
});

test("a title must remain and unrecognized times, repeat phrases and links survive", () => {
  for (const title of ["Tomorrow", "next Friday", "Every Monday", "Pay rent every other Friday", "Review [[Monday]]", "Call tomorrow 9am", "Check July", "Do it tomorrow please", "Inbox #tomorrow", "Read https://example.org/today"]) {
    assert.deepEqual(parseTaskDate(title, today), { title });
  }
});

test("picker overrides a suggestion and clearing keeps the phrase literal", () => {
  const draft = new TitleDate();
  const raw = "Call Mum tomorrow";
  assert.deepEqual(draft.resolve(raw, today), { title: "Call Mum", due: "2026-12-28" });
  draft.pick("2027-01-02");
  assert.deepEqual(draft.resolve(raw, today), { title: "Call Mum", due: "2027-01-02" });
  draft.pick("");
  assert.deepEqual(draft.resolve(raw, today), { title: raw, due: "" });
  assert.deepEqual(draft.resolve("Call Mum Friday", today), { title: "Call Mum", due: "2027-01-01" });
});

test("repeat suggestions work with labels, weekdays, intervals and a literal opt-out", () => {
  const { title } = parseQuickAddTokens("Climb every mon, wed, fri #gym //training");
  const draft = new TitleDate();
  const result = draft.resolve(title, today);
  assert.equal(result.title, "Climb");
  assert.equal(result.due, "2026-12-28");
  assert.deepEqual(result.repeat?.weekdays, [1, 3, 5]);
  draft.pick("");
  assert.equal(draft.resolve(title, today).title, title);
  assert.equal(draft.resolve(title, today).repeat, undefined);
  assert.equal(parseTaskDate("Water plants every! 3 days", today).repeat?.mode, "completedDate");
  assert.equal(parseTaskDate("Water plants every! 3 days", today).repeat?.interval, 3);
  assert.equal(parseTaskDate("Ler todas as sextas-feiras", today).due, "2027-01-01");
  assert.equal(parseTaskDate("Ler a cada 2 semanas", today).title, "Ler");
  assert.equal(parseTaskDate("Plan every weekday", today).due, "2026-12-28");
  assert.equal(parseTaskDate("Rent every 1st", today).due, "2027-01-01");
  assert.equal(parseTaskDate("Rent every 31st", "2027-02-01").due, "2027-02-28");
  assert.equal(parseTaskDate("Call every Tuesday at 4", today).due, undefined);
});
