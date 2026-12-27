import { test } from "node:test";
import * as assert from "node:assert/strict";
import type { Vault } from "obsidian";
import { commitNotes } from "../src/storage/noteIO";

function fixture(initial: Record<string, string>) {
  const before = new Map(Object.entries(initial));
  const disk = new Map(before);
  const folders = new Set<string>();
  const writing = new Set<string>();
  const writes: string[] = [];
  const parent = (path: string) => path.split("/").slice(0, -1).join("/");
  const io = {
    onProcess: (_path: string) => {},
    getFileByPath: (path: string) => disk.has(path) ? { path } : null,
    getFolderByPath: (path: string) => folders.has(path) ? { path } : null,
    async createFolder(path: string) {
      if (parent(path)) assert.ok(folders.has(parent(path)));
      folders.add(path);
    },
    async create(path: string, value: string) {
      assert.ok(writing.has(path));
      if (parent(path)) assert.ok(folders.has(parent(path)));
      if (disk.has(path)) throw new Error("File already exists");
      writes.push(path);
      disk.set(path, value);
      return { path };
    },
    async process({ path }: { path: string }, update: (text: string) => string) {
      assert.ok(writing.has(path));
      io.onProcess(path);
      const next = update(disk.get(path)!);
      writes.push(path);
      disk.set(path, next);
      return next;
    }
  };
  const save = (after: Record<string, string>) =>
    commitNotes(io as unknown as Vault, before, new Map(Object.entries(after)), writing);
  return { disk, writes, writing, io, save };
}

test("only changed notes are written and nested folders are created in order", async () => {
  const { disk, save, writing, writes } = fixture({ "Inbox.md": "task", "Notes.md": "memo" });
  await save({ "Inbox.md": "", "Notes.md": "memo", "daily/2027/01/01.md": "task" });
  assert.equal(disk.get("daily/2027/01/01.md"), "task");
  assert.equal(disk.get("Inbox.md"), "");
  assert.equal(writes.length, 2);
  assert.ok(!writes.includes("Notes.md"));
  assert.equal(writing.size, 0);
});

test("a concurrent edit at the atomic write boundary aborts the move and restores prior content", async () => {
  const { disk, save, writing, io } = fixture({ "a.md": "one\r\n", "b.md": "two" });
  io.onProcess = path => {
    if (path === "b.md") disk.set(path, "two plus an edit");
  };
  await assert.rejects(save({ "a.md": "", "b.md": "one and two" }), /b\.md/);
  assert.equal(disk.get("a.md"), "one\r\n");
  assert.equal(disk.get("b.md"), "two plus an edit");
  assert.equal(writing.size, 0);
});

test("rollback leaves edits to a newly created note intact and still restores other notes", async () => {
  const { disk, save, writing, io } = fixture({ "daily.md": "task", "metadata.json": "{}" });
  io.onProcess = path => {
    if (path === "metadata.json") {
      disk.set("Inbox.md", "task\nnew writing");
      throw new Error("Disk full");
    }
  };
  await assert.rejects(save({ "daily.md": "", "Inbox.md": "task", "metadata.json": "new" }));
  assert.equal(disk.get("daily.md"), "task");
  assert.equal(disk.get("Inbox.md"), "task\nnew writing");
  assert.equal(disk.get("metadata.json"), "{}");
  assert.equal(writing.size, 0);
});

test("an interrupted move rolls back the new task in a previously absent file", async () => {
  const { disk, save, writing, io } = fixture({ "source.md": "old" });
  io.onProcess = path => {
    if (path === "source.md") throw new Error("Disk full");
  };
  await assert.rejects(save({ "new.md": "new", "source.md": "" }), /Disk full/);
  assert.equal(disk.get("new.md") ?? "", "");
  assert.equal(disk.get("source.md"), "old");
  assert.equal(writing.size, 0);
});

test("a missing note or an unexpected creation does not get overwritten", async () => {
  const { disk, save, writing } = fixture({ "deleted.md": "old" });
  disk.delete("deleted.md");
  disk.set("new.md", "another device");
  await assert.rejects(save({ "deleted.md": "replacement" }));
  await assert.rejects(save({ "new.md": "replacement" }));
  assert.deepEqual([...disk], [["new.md", "another device"]]);
  assert.equal(writing.size, 0);
});

test("undo restores the exact note, repeat history and next date together", async () => {
  const { disk, save } = fixture({ "day.md": "- [ ] Run #gym", "index.json": "before", "next.md": "Journal" });
  const undo = await save({ "day.md": "- [x] Run #gym", "index.json": "after", "next.md": "Journal + Run" });
  await undo();
  assert.deepEqual(Object.fromEntries(disk), { "day.md": "- [ ] Run #gym", "index.json": "before", "next.md": "Journal" });
});

test("undo never overwrites a newer edit, including on another device", async () => {
  const { disk, save } = fixture({ "day.md": "Task", "next.md": "Journal" });
  const undo = await save({ "day.md": "", "next.md": "Task" });
  disk.set("next.md", "Task and new writing");
  await assert.rejects(undo(), /next\.md/);
  assert.deepEqual(Object.fromEntries(disk), { "day.md": "", "next.md": "Task and new writing" });
});
