import { addDaysIso } from "../../dateUtils";
import type { BelkiTask } from "../../types";

type Target =
  | { project: string }
  | { due: string }
  | { due: string; orderedIds: string[]; beforeId: string | null };

// Only the grip captures the pointer. Touch scrolling on the rest of the row stays native.
export function startTaskDrag(
  start: PointerEvent,
  root: HTMLElement,
  row: HTMLElement,
  task: BelkiTask,
  drop: (target: Target) => Promise<void>
): () => void {
  const grip = start.currentTarget as HTMLElement;
  const doc = grip.ownerDocument;
  const win = doc.defaultView!;
  const main = root.querySelector<HTMLElement>(".belki-main")!;
  const controller = new AbortController();
  const options = { signal: controller.signal };
  let preview: HTMLElement | undefined;
  let days: HTMLElement | undefined;
  let highlight: HTMLElement | null = null;
  let insertion: HTMLElement | null = null;
  let frame = 0;
  let x = start.clientX;
  let y = start.clientY;

  function begin() {
    row.addClass("is-dragging");
    preview = doc.body.createDiv({ cls: "belki-moving-task", text: task.title });
    const bounds = main.getBoundingClientRect();
    days = doc.body.createDiv({ cls: "belki-drop-days" });
    days.setCssStyles({
      left: bounds.left + "px", top: bounds.top + "px", width: bounds.width + "px"
    });
    for (let i = 0; i < 7; i++) {
      const due = addDaysIso(i);
      const date = new Date(due + "T12:00:00");
      const cell = days.createDiv();
      cell.dataset.due = due;
      cell.createSpan({ text: i === 0 ? "Today" : date.toLocaleDateString(undefined, { weekday: "short" }) });
      cell.createEl("strong", { text: String(date.getDate()) });
    }
  }

  function clearTarget() {
    highlight?.removeClass("is-drop-target");
    insertion?.removeClass("belki-insert-before", "belki-insert-after");
    highlight = insertion = null;
  }

  function targetAtPointer(): Target | undefined {
    clearTarget();
    const el = doc.elementFromPoint(x, y);
    const zone = el?.closest<HTMLElement>("[data-due], .belki-project-drop-zone");
    if (!zone || (!root.contains(zone) && !days?.contains(zone))) return;
    const { project, due } = zone.dataset;
    if (project === task.project && project !== undefined) return;
    highlight = zone;
    zone.addClass("is-drop-target");
    if (project !== undefined) return { project };
    if (!due) return;
    if (days?.contains(zone)) return due === task.due ? undefined : { due };

    const rows = Array.from(zone.querySelectorAll<HTMLElement>(".belki-task-row[data-task-id]"));
    const others = rows.filter(candidate => candidate !== row);
    const before = others.find(candidate => {
      const box = candidate.getBoundingClientRect();
      return y < box.top + box.height / 2;
    });
    insertion = before ?? others[others.length - 1] ?? null;
    insertion?.addClass(before ? "belki-insert-before" : "belki-insert-after");
    return { due, orderedIds: rows.map(r => r.dataset.taskId!), beforeId: before?.dataset.taskId ?? null };
  }

  function update() {
    if (!preview || !days) return;
    preview.setCssStyles({
      left: Math.max(4, Math.min(x - 24, win.innerWidth - preview.offsetWidth - 4)) + "px",
      top: (y < 90 ? y + 28 : y - 60) + "px"
    });
    targetAtPointer();
    const bounds = main.getBoundingClientRect();
    const top = days.getBoundingClientRect().bottom;
    if (x < bounds.left || x > bounds.right || y < top || y > bounds.bottom) return;
    const delta = y < top + 36 ? -9 : y > bounds.bottom - 56 ? 9 : 0;
    if (!delta) return;
    const previous = main.scrollTop;
    main.scrollTop += delta;
    if (previous !== main.scrollTop) frame = win.requestAnimationFrame(update);
  }

  function cancel() {
    controller.abort();
    win.cancelAnimationFrame(frame);
    if (grip.hasPointerCapture(start.pointerId)) grip.releasePointerCapture(start.pointerId);
    row.removeClass("is-dragging");
    clearTarget();
    preview?.remove();
    days?.remove();
  }

  grip.setPointerCapture(start.pointerId);
  grip.addEventListener("pointermove", e => {
    if (e.pointerId !== start.pointerId) return;
    x = e.clientX;
    y = e.clientY;
    if (!preview) {
      if (Math.hypot(x - start.clientX, y - start.clientY) < 5) return;
      begin();
    }
    win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(update);
  }, options);
  grip.addEventListener("pointerup", e => {
    if (e.pointerId !== start.pointerId) return;
    x = e.clientX;
    y = e.clientY;
    const target = preview && targetAtPointer();
    cancel();
    if (target) void drop(target);
  }, options);
  grip.addEventListener("pointercancel", cancel, options);
  grip.addEventListener("lostpointercapture", cancel, options);
  win.addEventListener("blur", cancel, options);
  doc.addEventListener("keydown", e => {
    if (e.key === "Escape") cancel();
  }, options);
  return cancel;
}
