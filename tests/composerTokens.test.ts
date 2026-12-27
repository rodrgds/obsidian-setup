import { test } from "node:test";
import * as assert from "node:assert/strict";
import { TitleDate } from "../src/naturalDate";
import { parseQuickAddTokens, removeTitleLabel, removeTitleProject, resolveTaskTitle } from "../src/views/quickAddAutocomplete";

test("the composer previews one chip per label and keeps dates independent of labels and projects", () => {
  const draft = parseQuickAddTokens(`Review notes @Work amanhã @work #"Design team" @ação`);
  assert.deepEqual(draft.labels, ["work", "ação"]);
  assert.equal(draft.project, "Design team");
  assert.deepEqual(new TitleDate().resolve(draft.title, "2026-12-27"), { title: "Review notes", due: "2026-12-28" });
});

test("clearing a chip removes only its tokens including duplicate spellings", () => {
  const title = `@Work Call @workshop [[PR #work notes]] @work tomorrow @WORK #"Docs #work team"`;
  const cleared = removeTitleLabel(title, "work");
  assert.equal(cleared, `Call @workshop [[PR #work notes]] tomorrow #"Docs #work team"`);
  assert.deepEqual(parseQuickAddTokens(cleared), {
    title: "Call [[PR #work notes]] tomorrow",
    labels: ["workshop"],
    project: "Docs #work team"
  });
});

test("issue numbers, hashtags in links and lone prefixes stay in the title", () => {
  const title = "Fix #123 https://example.com/#test # #";
  assert.deepEqual(parseQuickAddTokens(title), { title, labels: [], project: null });
});

test("the keyboard shortcut and board resolve the same date, project, and label previews", () => {
  const titleDate = new TitleDate();
  const raw = "Send draft 2027-01-03 @team #design";
  const projects = ["Design", "Engineering"];
  assert.deepEqual(resolveTaskTitle(raw, titleDate, projects), {
    title: "Send draft", due: "2027-01-03", labels: ["team"], project: "Design"
  });
  titleDate.pick("");
  const cleared = removeTitleProject(raw);
  assert.deepEqual(resolveTaskTitle(cleared, titleDate, projects), {
    title: "Send draft 2027-01-03", due: "", labels: ["team"], project: null
  });
});

test("task shortcuts distinguish projects, labels, issue numbers and email addresses", () => {
  const title = "Email alex@example.org about #574 [[Roadmap#v2]]";
  assert.deepEqual(resolveTaskTitle(title + " #mONtra @ação @home", new TitleDate(), ["Montra"]), {
    title, due: undefined, project: "Montra", labels: ["ação", "home"]
  });
});
