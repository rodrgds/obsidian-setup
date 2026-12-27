import { isIsoDate } from "./dateUtils";
import type { TaskDueDateUpdatePlan } from "./taskBulkActions";
import type { BelkiTask } from "./types";

// The date is part of the stored position so an edited due date or a repeat
// advancing to its next occurrence cannot carry its old rank into another day.
export function dayRank(task: BelkiTask): number | undefined {
  return task.dayOrder && task.dayOrder.date === task.due ? task.dayOrder.rank : undefined;
}

export function parseDayOrder(value?: string): BelkiTask["dayOrder"] {
  const match = /^(\d{4}-\d{2}-\d{2}) ([1-9]\d*)$/.exec(value ?? "");
  if (!match || !Number.isSafeInteger(Number(match[2]))) return;
  return { date: match[1], rank: Number(match[2]) };
}

// Input is already sorted by the board. Stable sorting keeps new tasks in that order.
export function orderDayTasks(tasks: BelkiTask[]): BelkiTask[] {
  const last = Number.MAX_SAFE_INTEGER;
  return [...tasks].sort((a, b) => (dayRank(a) ?? last) - (dayRank(b) ?? last));
}

export function createDayMovePlan(
  tasks: BelkiTask[],
  id: string,
  due: string,
  orderedIds: string[],
  beforeId: string | null,
  archivedProjects: string[] = []
): TaskDueDateUpdatePlan {
  const unchanged = { tasks, changedIds: [] };
  if (!isIsoDate(due) || beforeId === id) return unchanged;
  const date = new Date(due + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== due) return unchanged;

  const archived = new Set(archivedProjects);
  const visible = tasks.filter(task => !task.completed && !task.parentId && !archived.has(task.project || ""));
  if (!visible.some(task => task.id === id)) return unchanged;

  // A sync or edit may have changed the visible group since drag start.
  const day = visible.filter(task => task.due === due);
  const targetIds = new Set(orderedIds);
  if (day.length !== orderedIds.length || targetIds.size !== day.length ||
      day.some(task => !targetIds.has(task.id))) return unchanged;

  const result = orderedIds.filter(taskId => taskId !== id);
  const index = beforeId === null ? result.length : result.indexOf(beforeId);
  if (index < 0 || orderedIds.indexOf(id) === index) return unchanged;
  result.splice(index, 0, id);

  const ranks = new Map(result.map((taskId, i) => [taskId, i + 1]));
  // Hand-edited task files may reuse an ID on an unrelated task.
  if (tasks.filter(task => ranks.has(task.id)).length !== ranks.size) return unchanged;

  const changedIds: string[] = [];
  const updated = tasks.map(task => {
    const rank = ranks.get(task.id);
    if (!rank || (task.due === due && dayRank(task) === rank)) return task;
    changedIds.push(task.id);
    return { ...task, due, dayOrder: { date: due, rank } };
  });
  return { tasks: updated, changedIds };
}
