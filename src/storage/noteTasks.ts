import type { BelkiTask } from "../types";
import { dedupeLabels } from "../labels";
import { isIsoDate } from "../dateUtils";
import { applyRepeatCompletion } from "../repeatUtils";

export interface Layout {
  folder: string;
  inbox: string;
  metadata: string;
}
type Meta = Omit<BelkiTask, "title" | "id" | "completed" | "due" | "labels" | "sourcePath">;
interface Index {
  version: 1;
  byId: Record<string, Meta>;
  // Only pre-existing Paper Planner placeholders, never new user entries.
  slots: Record<string, string>;
}
interface Line {
  path: string;
  index: number;
  raw: string;
  task: BelkiTask;
  pinned: boolean;
}
export interface Snapshot {
  notes: Map<string, string>;
  layout: Layout;
  today: string;
  index: Index;
  rows: Map<string, Line>;
  tasks: BelkiTask[];
  advance: boolean;
}

export function dateAt(path: string, layout: Layout): string | undefined {
  const prefix = layout.folder ? layout.folder + "/" : "";
  const name = path.slice(prefix.length, -3);
  return path.startsWith(prefix) && path.endsWith(".md") && isIsoDate(name) ? name : undefined;
}

export function parseLine(raw: string) {
  const match = /^([-*+]) \[([ xX])\]\s+(.+?)\s*$/.exec(raw);
  if (!match) return;
  const id = / \^([a-zA-Z0-9-]+)$/.exec(match[3])?.[1];
  const body = id ? match[3].slice(0, -id.length - 2) : match[3];
  const labels: string[] = [];
  const title = body
    .replace(
      /\[\[[^\]]*\]\]|[^\s]*\[[^\]]*\]\([^)]+\)|\x60[^\x60]*\x60|(?:^|\s)#([\p{L}\p{N}_/-]+)/gu,
      (token, label) => {
        if (!label || /^\d+$/.test(label)) return token;
        labels.push(label);
        return "";
      }
    )
    .trim();
  if (!title && !labels.length) return;
  return { id, title, labels: dedupeLabels(labels), completed: match[2] !== " " };
}

function lineKey(value: string) {
  let n = 0;
  for (const ch of value) n = (Math.imul(n, 31) + ch.codePointAt(0)!) >>> 0;
  return "note-" + n.toString(36);
}

function scan(text: string, visit: (line: string, index: number) => void) {
  let fence = "",
    yaml = false,
    comment = false;
  text.split(/\r?\n/).forEach((line, i) => {
    if (!i && line === "---") {
      yaml = true;
      return;
    }
    if (yaml) {
      if (/^(---|\.\.\.)\s*$/.test(line)) yaml = false;
      return;
    }
    if (fence) {
      if (line.trim().startsWith(fence) && !line.trim().slice(fence.length).replaceAll(fence[0], ""))
        fence = "";
      return;
    }
    const start = /^ {0,3}(\x60{3,}|~{3,})/.exec(line);
    if (start) {
      fence = start[1];
      return;
    }
    if (comment || line.trimStart().startsWith("<!--")) {
      comment = !line.includes("-->");
      return;
    }
    visit(line, i);
  });
}

export function readNotes(notes: Map<string, string>, layout: Layout, today: string): Snapshot {
  const data = notes.get(layout.metadata);
  const index: Index = data?.trim() ? JSON.parse(data) : { version: 1, byId: {}, slots: {} };
  if (index.version !== 1 || !index.byId || !index.slots)
    throw Error("Unrecognized task metadata. Nothing was changed.");
  const rows = new Map<string, Line>();
  const tasks: BelkiTask[] = [];
  let advance = false;
  for (const [path, text] of notes) {
    const due = dateAt(path, layout);
    if (!due && path !== layout.inbox) continue;
    scan(text, (raw, i) => {
      const entry = parseLine(raw);
      if (!entry || (entry.completed && entry.id?.startsWith("setup-done-"))) return;
      let id = entry.id ?? lineKey(path + "\n" + entry.title);
      if (rows.has(id)) {
        const base = lineKey(path + "\n" + raw);
        id = base;
        let n = 1;
        while (rows.has(id)) id = base + "-" + n++;
      }
      const meta = Object.hasOwn(index.byId, id) ? index.byId[id] : undefined;
      const task: BelkiTask = {
        created: due || today,
        priority: "P4",
        attachments: [],
        extraProperties: [],
        order: rows.size,
        ...meta,
        ...entry,
        id,
        due,
        sourcePath: path,
        completedDate: entry.completed ? meta?.completedDate || due || today : undefined
      };
      rows.set(id, { path, index: i, raw, task, pinned: !!entry.id });
      if (Object.hasOwn(index.slots, id) && !entry.completed && !entry.labels.length && !entry.id) return;
      if (task.repeat && entry.completed) {
        const completion = applyRepeatCompletion(
          { ...task, completed: false },
          { completed: true, completedDate: today },
          today
        );
        tasks.push({ ...task, ...completion });
        advance = true;
      } else tasks.push(task);
    });
  }
  return { notes, layout, today, index, rows, tasks, advance };
}

function checkbox(t: BelkiTask, id: string, bullet = "-") {
  const text = [t.title, ...t.labels.map((label) => "#" + label), "^" + id]
    .join(" ")
    .replace(/[\r\n]+/g, " ");
  return bullet + " [" + (t.completed ? "x" : " ") + "] " + text;
}

function append(text: string, items: string[]): string {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  if (text.trim() && lines.every((line) => !line.trim() || parseLine(line))) {
    return text + (text.endsWith("\n") ? "" : eol) + items.join(eol) + eol;
  }
  let at = -1;
  scan(text, (line, i) => {
    if (/^## Tasks\s*$/i.test(line) && at === -1) at = i + 1;
  });
  if (at >= 0) {
    while (at < lines.length && lines[at].trim() && !/^#/.test(lines[at])) at++;
    lines.splice(at, 0, ...items);
    return lines.join(eol);
  }
  const gap = text ? (text.endsWith("\n") ? eol : eol + eol) : "";
  return text + gap + "## Tasks" + eol + items.join(eol) + eol;
}

export function planNotes(s: Snapshot, tasks: BelkiTask[], migrating = false) {
  const { layout, rows, notes } = s;
  const changed = new Map<string, string>();
  const edits = new Map<string, Map<number, string | null>>();
  const additions = new Map<string, string[]>();
  const index: Index = { version: 1, byId: { ...s.index.byId }, slots: { ...s.index.slots } };
  function edit(row: Line, value: string | null) {
    if (!edits.has(row.path)) edits.set(row.path, new Map());
    edits.get(row.path)!.set(row.index, value);
  }
  const wanted = new Set(tasks.map((t) => t.id));
  for (const old of s.tasks) {
    if (wanted.has(old.id)) continue;
    const row = rows.get(old.id);
    if (row) edit(row, null);
    delete index.byId[old.id];
  }
  const ids = new Set<string>();
  for (const t of tasks) {
    if (!/^[a-zA-Z0-9-]+$/.test(t.id) || ids.has(t.id)) throw Error("Invalid or duplicate task ID.");
    ids.add(t.id);
    const { id, title, labels, completed, sourcePath, due, ...meta } = t;
    if (due && !isIsoDate(due)) throw Error("Invalid due date.");
    const path = due ? [layout.folder, due + ".md"].filter(Boolean).join("/") : layout.inbox;
    const row = rows.get(id);
    const prior = row?.task;
    // Removing another task can renumber the list. Never annotate unrelated notes.
    if (
      prior &&
      JSON.stringify({ ...prior, order: t.order }) === JSON.stringify(t) &&
      (!t.parentId || prior.order === t.order)
    )
      continue;
    const advanced =
      prior?.repeat &&
      (t.completedOccurrences?.length || 0) > (prior.completedOccurrences?.length || 0) &&
      !completed;
    if (advanced && row) {
      edit(
        row,
        checkbox({ ...prior, completed: true }, "setup-done-" + id + "-" + t.completedOccurrences!.length)
      );
    } else if (row && row.path !== path) edit(row, null);

    index.byId[id] = meta;
    if (row && prior && row.path === path && !advanced) {
      if (
        prior.title !== title ||
        prior.completed !== completed ||
        !row.pinned ||
        JSON.stringify(prior.labels) !== JSON.stringify(labels)
      ) {
        const onlyCheck = prior.title === title && JSON.stringify(prior.labels) === JSON.stringify(labels);
        edit(
          row,
          onlyCheck
            ? row.raw.replace(/\[[ xX]\]/, completed ? "[x]" : "[ ]") + (row.pinned ? "" : " ^" + id)
            : checkbox(t, id, row.raw[0])
        );
      }
      continue;
    }
    const slot = Array.from(rows.values()).find(
      (r) =>
        r.path === path &&
        index.slots[r.task.id] === id &&
        !r.task.completed &&
        !r.pinned &&
        !r.task.labels.length
    );
    if (slot) {
      edit(slot, checkbox(t, id, slot.raw[0]));
      delete index.slots[slot.task.id];
    } else {
      if (!additions.has(path)) additions.set(path, []);
      additions.get(path)!.push(checkbox(t, id));
    }
  }
  // Write new destinations first, so even an app shutdown mid-move keeps a copy.
  for (const [path, items] of additions) changed.set(path, append(notes.get(path) ?? "", items));
  for (const [path, replacements] of edits) {
    const original = notes.get(path)!;
    const eol = original.includes("\r\n") ? "\r\n" : "\n";
    const lines = original.split(/\r?\n/);
    for (const [i, value] of [...replacements].sort(([a], [b]) => b - a)) {
      if (value === null) lines.splice(i, 1);
      else lines[i] = value;
    }
    const edited = lines.join(eol);
    changed.set(path, additions.has(path) ? append(edited, additions.get(path)!) : edited);
  }
  if (migrating || JSON.stringify(index) !== JSON.stringify(s.index))
    changed.set(layout.metadata, JSON.stringify(index, null, 2) + "\n");
  return changed;
}

export function migrateNotes(s: Snapshot, legacy: BelkiTask[]) {
  const rules = s.notes.get(s.layout.folder + "/Recurring.md")?.split(/\r?\n/) ?? [];
  const slots = { ...s.index.slots };
  const history: Line[] = [];
  for (const t of legacy) {
    const planner = t.repeat && rules.some((l) => l.startsWith("- [ ] " + t.title + " @ "));
    const dates = new Set<string>();
    for (const [id, row] of s.rows) {
      const r = row.task;
      if (
        row.pinned ||
        r.title !== t.title ||
        r.labels.length ||
        r.completed ||
        !r.due ||
        dates.has(r.due) ||
        slots[id]
      )
        continue;
      if (!planner && r.due !== t.due) continue;
      dates.add(r.due);
      slots[id] = t.id;
      if (t.completedOccurrences?.includes(r.due) && r.due !== t.due) history.push(row);
    }
  }
  const tasks = s.tasks.filter((t) => !slots[t.id] && !legacy.some((l) => l.id === t.id));
  const snapshot = { ...s, tasks, index: { ...s.index, slots } };
  const changes = planNotes(snapshot, [...tasks, ...legacy], true);
  for (const row of history) {
    const text = changes.get(row.path) ?? s.notes.get(row.path)!;
    const lines = text.split(/\r?\n/);
    if (lines[row.index] !== row.raw) throw Error("Planner entry changed during migration.");
    lines[row.index] = checkbox(
      { ...row.task, completed: true },
      "setup-done-" + slots[row.task.id] + "-" + row.task.due
    );
    changes.set(row.path, lines.join(text.includes("\r\n") ? "\r\n" : "\n"));
  }
  return changes;
}

// Reserve only the IDs generated by createId, lineKey and repeat history.
export function taskMarkerStart(raw: string): number {
  if (!/^[-*+] \[[ xX]\] /.test(raw)) return -1;
  return raw.search(
    / \^(?:setup-done-[a-zA-Z0-9-]+|task-[a-z0-9]{8,}-[a-z0-9]{6}|note-[a-z0-9]{1,7}(?:-\d+)?)\s*$/
  );
}
