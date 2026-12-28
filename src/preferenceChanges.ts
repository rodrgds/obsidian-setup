type Preferences = Record<string, unknown>;

function record(value: unknown): value is Preferences {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

// A form can still hold stale settings when a synced file lands. Apply
// only its edits to the latest file, including individual icon/color changes.
export function applyPreferenceChanges(base: Preferences, edited: Preferences, disk: Preferences): Preferences {
  const result: Preferences = { ...disk };
  for (const key of new Set([...Object.keys(base), ...Object.keys(edited)])) {
    if (key === "__proto__") continue;
    const before = base[key];
    const after = edited[key];
    const current = result[key];
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    if (after === undefined) {
      delete result[key];
    } else if (record(after) && record(current) && (record(before) || before === undefined)) {
      result[key] = applyPreferenceChanges(before ?? {}, after, current);
    } else if (["labelRegistry", "projectRegistry", "archivedProjects"].includes(key)
        && Array.isArray(before) && Array.isArray(after) && Array.isArray(current)) {
      // Registries are sets. Respect removals on either device and keep new entries.
      const kept = current.filter(name => !before.includes(name) || after.includes(name));
      const added = after.filter(name => !before.includes(name));
      result[key] = [...new Set([...kept, ...added])];
    } else {
      result[key] = after;
    }
  }
  return result;
}
