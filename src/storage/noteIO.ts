import type { TFile, Vault } from "obsidian";

async function ensureParents(vault: Vault, path: string): Promise<void> {
  let folder = "";
  for (const part of path.split("/").slice(0, -1)) {
    folder = folder ? folder + "/" + part : part;
    if (vault.getFolderByPath(folder)) continue;
    try {
      await vault.createFolder(folder);
    } catch (error) {
      // Another device may have synced the same folder during creation.
      if (!vault.getFolderByPath(folder)) throw error;
    }
  }
}

function changed(path: string): Error {
  return new Error(`"${path}" changed. Reload tasks and try again.`);
}

function replaceExact(vault: Vault, file: TFile, path: string, expected: string, next: string) {
  return vault.process(file, current => {
    if (file.path !== path || current !== expected) throw changed(path);
    return next;
  });
}

// Vault.process is atomic per file. Keep the same compare-and-swap protection
// when undoing a partial move, including edits that arrived while rolling back.
export async function commitNotes(
  vault: Vault,
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
  writing: Set<string>
): Promise<() => Promise<void>> {
  const changes = [];
  for (const [path, next] of after) {
    const previous = before.get(path);
    if (next === previous) continue;
    if (writing.has(path)) throw changed(path);
    const file = vault.getFileByPath(path);
    if (Boolean(file) !== (previous !== undefined)) throw changed(path);
    changes.push({ path, next, previous, file });
  }

  for (const { path } of changes) writing.add(path);
  const undo: Array<() => Promise<string>> = [];
  try {
    for (const { path, file } of changes) {
      if (!file) await ensureParents(vault, path);
    }
    for (const { path, next, previous, file } of changes) {
      const written = file ?? await vault.create(path, next);
      if (file) await replaceExact(vault, file, path, previous!, next);

      // Vault has no atomic compare-and-delete. Leave an empty file instead of
      // risking deletion of text someone added to a newly created note.
      undo.push(() => replaceExact(vault, written, path, next, previous ?? ""));
    }
  } catch (error) {
    const failures: unknown[] = [];
    for (const restore of undo.reverse()) {
      try {
        await restore();
      } catch (failure) {
        failures.push(failure);
      }
    }
    if (failures.length) {
      throw new AggregateError([error, ...failures], "Could not undo every task change. Check the affected notes.");
    }
    throw error;
  } finally {
    for (const { path } of changes) writing.delete(path);
  }

  // The reverse write uses the same atomic guards as the original move.
  const previous = new Map(changes.map(({ path, previous }) => [path, previous ?? ""]));
  const written = new Map(changes.map(({ path, next }) => [path, next]));
  return async () => {
    await commitNotes(vault, written, previous, writing);
  };
}
