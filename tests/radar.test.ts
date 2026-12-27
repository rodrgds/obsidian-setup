import * as assert from "node:assert/strict";
import { test } from "node:test";
import { parseRadarFeed, radarConfig, radarSnoozes } from "../src/radar";

test("Radar accepts the planner feed and prioritizes critical then oldest warnings", () => {
  const feed = parseRadarFeed({
    version: 1,
    generatedAt: "2026-03-01T10:00:00Z",
    items: [
      { title: "Later", severity: "warning", since: "2026-03-01" },
      { title: "Info", severity: "unknown" },
      { title: "Important", severity: "critical" },
      { title: "Earlier", severity: "warning", since: "2026-02-02" },
      null, { title: "  " }
    ]
  }, 0);
  assert.equal(feed?.updated, Date.UTC(2026, 2, 1, 10));
  assert.deepEqual(feed?.items.map(i => i.title), ["Important", "Earlier", "Later", "Info"]);
  assert.equal(feed?.items[3].severity, "info");
});

test("Radar distinguishes a quiet feed from malformed data and uses fetch time for arrays", () => {
  assert.deepEqual(parseRadarFeed([], 123), { updated: 123, items: [] });
  assert.equal(parseRadarFeed({ items: "oops" }, 123), null);
  assert.equal(parseRadarFeed([{}], 123), null);
});

test("feed links cannot run commands, inject credentials or execute script", () => {
  const links = ["https://example.org/a", "obsidian://open?file=Home", "obsidian://new?file=x",
    "javascript:alert(1)", "https://x@example.org", "file:///etc/hosts"];
  const feed = parseRadarFeed(links.map(url => ({ title: url, url })), 0);
  assert.deepEqual(feed?.items.filter(i => i.url).map(i => i.url).sort(), links.slice(0, 2));
});

test("Public feed credentials require HTTPS and a single token", () => {
  assert.equal(radarConfig({ url: "http://example.org", token: "secret" }), null);
  assert.equal(radarConfig({ url: "https://example.org", token: "a\nb" }), null);
  assert.equal(radarConfig({ url: "obsidian://open" }), null);
  assert.equal(radarConfig({ url: " https://example.org ", token: " abc " })?.token, "abc");
});

test("snoozes expire at the local date boundary", () => {
  const saved = { day: "2027-01-01", ids: ["one", "__proto__"] };
  assert.deepEqual([...radarSnoozes(saved, "2027-01-01")], saved.ids);
  assert.equal(radarSnoozes(saved, "2027-01-02").size, 0);
});

test("only literal addresses in the Tailscale IPv4 range can use HTTP with a token", () => {
  for (const host of ["100.64.0.0", "100.127.255.255"]) {
    assert.ok(radarConfig({ url: "http://" + host + ":8080/feed", token: "abc" }));
  }
  for (const host of ["100.63.255.255", "100.128.0.0", "100.66.0.2.example.org", "0x64400000", "100.64.1"]) {
    assert.equal(radarConfig({ url: "http://" + host + "/feed", token: "abc" }), null);
  }
});
