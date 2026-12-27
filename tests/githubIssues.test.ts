import { test } from "node:test";
import * as assert from "node:assert/strict";
import {
  fetchOpenIssues, isValidRepository, issueUrl, newIssueUrl, parseCachedIssues
} from "../src/githubIssues";

const repo = "example-team/sample.app";
const updatedAt = "2026-01-03T10:00:00Z";
const row = (number: number) => ({
  number,
  title: "Handle sync & reload",
  user: { login: "contributor" },
  labels: [{ name: "bug" }, "mobile"],
  updated_at: updatedAt,
  comments: 3,
  body: "Excluded from the cache",
  html_url: "https://example.com/untrusted"
});
const issue = {
  number: 42, title: "Handle sync & reload", author: "contributor",
  labels: ["bug", "mobile"], updatedAt, comments: 3
};

test("continues after a full page of pull requests and includes other authors", async () => {
  const calls: string[] = [];
  const issues = await fetchOpenIssues(repo, async url => {
    calls.push(url);
    const json = calls.length === 1
      ? Array.from({ length: 100 }, (_, i) => ({ ...row(142 - i), pull_request: {} }))
      : [row(42), { ...row(41), user: { login: "another" } }];
    return { status: 200, json };
  });
  assert.equal(calls.length, 2);
  calls.forEach((url, i) => {
    const { origin, pathname, searchParams } = new URL(url);
    assert.equal(origin, "https://api.github.com");
    assert.equal(pathname, "/repos/" + repo + "/issues");
    assert.equal(searchParams.get("state"), "open");
    assert.equal(searchParams.get("per_page"), "100");
    assert.equal(searchParams.get("page"), String(i + 1));
    assert.equal(searchParams.has("creator"), false);
    assert.equal(searchParams.has("assignee"), false);
  });
  assert.deepEqual(issues, [issue, { ...issue, number: 41, author: "another" }]);
});

test("deduplicates across shifting page boundaries and rejects a repeated full page", async () => {
  const firstPage = Array.from({ length: 100 }, (_, i) => row(101 - i));
  const result = await fetchOpenIssues(repo, async url => ({
    status: 200, json: new URL(url).searchParams.get("page") === "1" ? firstPage : [row(2), row(1)]
  }));
  assert.equal(result.length, 101);
  assert.equal(result[100].number, 1);
  await assert.rejects(fetchOpenIssues(repo, async () => ({ status: 200, json: firstPage })), /page/i);
});

test("rejects incomplete refreshes so the previous cache survives errors", async () => {
  for (const status of [403, 429]) {
    const firstPage = Array.from({ length: 100 }, (_, i) => row(101 - i));
    await assert.rejects(fetchOpenIssues(repo, async url =>
      new URL(url).searchParams.get("page") === "1"
        ? { status: 200, json: firstPage }
        : { status, json: null }
    ), /limit/i);
  }
  for (const json of [null, {}, [row(1), { ...row(2), title: 12 }]]) {
    await assert.rejects(fetchOpenIssues(repo, async () => ({ status: 200, json })), /invalid/i);
  }
  assert.deepEqual(await fetchOpenIssues(repo, async () => ({ status: 200, json: [] })), []);
});

test("URLs stay on GitHub and draft fields cannot inject other parameters", async () => {
  assert.equal(isValidRepository("Example/repo_1"), true);
  for (const bad of ["org/..", "org/.", "org/issue?x", "org/repo#x", "a/b/c", "org/%2e", "https://evil.org/repo", "org/repo\n"]) {
    assert.equal(isValidRepository(bad), false);
    assert.throws(() => issueUrl(bad, 42));
    assert.throws(() => newIssueUrl(bad, "Title", "Body"));
    await assert.rejects(fetchOpenIssues(bad, () => assert.fail("unexpected request")), /repository/i);
  }
  assert.throws(() => issueUrl(repo, -1));
  assert.equal(issueUrl(repo, 42), "https://github.com/" + repo + "/issues/42");
  const title = "A&B #1";
  const body = "Olá\n&labels=private? #+";
  const url = new URL(newIssueUrl(repo, title, body));
  assert.equal(url.origin + url.pathname, "https://github.com/" + repo + "/issues/new");
  assert.equal(url.searchParams.get("title"), title);
  assert.equal(url.searchParams.get("body"), body);
  assert.equal(url.searchParams.has("labels"), false);
});

test("cache accepts empty results and rejects a corrupt snapshot as a whole", () => {
  const fetchedAt = Date.now();
  assert.deepEqual(parseCachedIssues({ fetchedAt, issues: [] }), { fetchedAt, issues: [] });
  assert.deepEqual(parseCachedIssues({ fetchedAt, issues: [issue] }), { fetchedAt, issues: [issue] });
  for (const bad of [null, {}, { fetchedAt: NaN, issues: [] }, { fetchedAt, issues: [issue, issue] }]) {
    assert.equal(parseCachedIssues(bad), null);
  }
  for (const patch of [{ number: 0 }, { updatedAt: "oops" }, { labels: [1] }, { comments: -1 }, { author: null }]) {
    assert.equal(parseCachedIssues({ fetchedAt, issues: [issue, { ...issue, number: 43, ...patch }] }), null);
  }
});
