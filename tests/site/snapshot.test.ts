import { describe, expect, test } from "bun:test";

import { checkNote } from "../../src/site/check";
import {
  localStamp,
  notePathOf,
  parseSnapshot,
  publication,
  serializeSnapshot,
  snapshotPath,
} from "../../src/site/snapshot";

describe("snapshot paths", () => {
  test("a note maps to a .published.json beside it, and back", () => {
    expect(snapshotPath("site/posts/fonts.md")).toBe(
      "site/posts/fonts.published.json",
    );
    expect(notePathOf("site/posts/fonts.published.json")).toBe(
      "site/posts/fonts.md",
    );
  });

  test("nothing outside the site's notes has one", () => {
    expect(snapshotPath("notes/x.md")).toBeUndefined();
    expect(snapshotPath("site/assets/x.md")).toBeUndefined();
    expect(snapshotPath("site/bases/Posts.base")).toBeUndefined();
    expect(snapshotPath("site/posts/x.json")).toBeUndefined();
    expect(notePathOf("notes/x.published.json")).toBeUndefined();
    expect(notePathOf("site/posts/x.md")).toBeUndefined();
    expect(notePathOf("site/assets/media.json")).toBeUndefined();
  });
});

describe("snapshot file", () => {
  test("serializes with two spaces and a trailing newline", () => {
    const raw = serializeSnapshot("hello\n", new Date("2026-12-14T10:00:00Z"));
    expect(raw).toBe(
      '{\n  "version": 1,\n  "publishedAt": "2026-12-14T10:00:00.000Z",\n  "text": "hello\\n"\n}\n',
    );
    expect(parseSnapshot(raw)).toEqual({
      version: 1,
      publishedAt: "2026-12-14T10:00:00.000Z",
      text: "hello\n",
    });
  });

  test("anything else does not parse", () => {
    expect(parseSnapshot("not json")).toBeUndefined();
    expect(parseSnapshot("{}")).toBeUndefined();
    expect(
      parseSnapshot('{"version":2,"publishedAt":"x","text":""}'),
    ).toBeUndefined();
    expect(parseSnapshot('{"version":1,"publishedAt":"x"}')).toBeUndefined();
  });

  test("the stamp is local time to the minute", () => {
    expect(localStamp(new Date(2026, 0, 5, 7, 3, 59))).toBe("2026-01-05T07:03");
  });
});

describe("publication state", () => {
  test("no snapshot is a draft", () => {
    expect(publication("a", undefined)).toBe("draft");
  });
  test("an equal snapshot is published, a different one has changes", () => {
    expect(publication("a", "a")).toBe("published");
    expect(publication("a", "b")).toBe("changed");
    expect(publication("", "")).toBe("published");
  });
});

describe("note check", () => {
  const post =
    "---\nslug: x\ntitle: X\ndescription: d\npublishedAt: 2026-01-01\n---\nBody\n";

  test("states follow the snapshot, issues follow the schema", () => {
    expect(checkNote("site/posts/x.md", post)).toMatchObject({
      state: "draft",
      issues: [],
    });
    expect(checkNote("site/posts/x.md", post, post).state).toBe("published");
    expect(checkNote("site/posts/x.md", `${post}more`, post).state).toBe(
      "changed",
    );
  });

  test("a draft with a missing field cannot pass", () => {
    const result = checkNote("site/posts/x.md", "---\ntitle: X\n---\n");
    expect(result.state).toBe("draft");
    expect(result.issues.length).toBeGreaterThan(0);
  });

  test("the published property is accepted", () => {
    expect(
      checkNote(
        "site/posts/x.md",
        post.replace("slug", "published: 2026-01-01T10:00\nslug"),
      ).issues,
    ).toEqual([]);
  });

  test("outside the site's folders is outside", () => {
    expect(checkNote("elsewhere/x.md", post).state).toBe("outside");
  });
});
