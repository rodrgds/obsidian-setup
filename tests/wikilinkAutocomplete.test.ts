import { test } from "node:test";
import * as assert from "node:assert/strict";
import { TitleDate } from "../src/naturalDate";
import { parseQuickAddTokens, resolveTaskTitle } from "../src/views/quickAddAutocomplete";
import { wikilinkQuery, completeWikilink } from "../src/views/wikilinkQuery";

test("selecting a note keeps surrounding text and the caret immediately after the link", () => {
  const title = "Read [[Proj tomorrow #work";
  const result = completeWikilink(title, title.indexOf(" tomorrow"), "Work/Project");
  assert.deepEqual(result, { value: "Read [[Work/Project]] tomorrow #work", caret: "Read [[Work/Project]]".length });
  assert.deepEqual(completeWikilink("See [[A]] then [[Pro]]", 20, "Project|Pro"), {
    value: "See [[A]] then [[Project|Pro]]", caret: "See [[A]] then [[Project|Pro]]".length
  });
});

test("edit an existing target without duplicating brackets or eating the heading or alias", () => {
  const text = "See [[Meeting#Topics|Notes]] first";
  assert.equal(completeWikilink(text, 9, "Client review")?.value, "See [[Client review#Topics|Notes]] first");
  assert.equal(completeWikilink(text, 16, "Meeting#Agenda")?.value, "See [[Meeting#Agenda|Notes]] first");
  assert.equal(completeWikilink("Read [[Book", 11, "Books/Title", "Book")?.value, "Read [[Books/Title|Book]]");
  assert.equal(completeWikilink(text, 9, "Client review", "Draft")?.value, "See [[Client review#Topics|Notes]] first");
  assert.equal(wikilinkQuery(text, text.indexOf("Notes") + 2), null);
  assert.equal(wikilinkQuery("Read [[A]]", 10), null);
  assert.equal(wikilinkQuery("[[A\nB", 5), null);
  assert.equal(wikilinkQuery("Read [[", 7)?.query, "");
});

test("link text cannot create a schedule, labels or projects while typing", () => {
  const raw = "Plan [[Launch #team //notes every Monday";
  assert.deepEqual(parseQuickAddTokens(raw), { title: raw, project: null, labels: [] });
  assert.equal(resolveTaskTitle(raw, new TitleDate(), []).due, undefined);
});

test("punctuation and markdown around links survive task controls", () => {
  const title = "Read ([[One  day #team //notes]]), [[two every week]]!";
  const parsed = resolveTaskTitle(title + " every Friday #go //Writing", new TitleDate(), []);
  assert.equal(parsed.title, title);
  assert.equal(parsed.repeat?.frequency, "weekly");
  assert.deepEqual(parsed.labels, ["go"]);
  assert.equal(parsed.project, "Writing");
  assert.equal(resolveTaskTitle(title + " tomorrow", new TitleDate(), []).title, title);
});
