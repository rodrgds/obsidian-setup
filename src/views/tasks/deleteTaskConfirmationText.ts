import type { BelkiTask } from "../../types";

export function getDirectSubTaskCount(task: BelkiTask, tasks: BelkiTask[]): number {
  return tasks.filter((candidate) => candidate.parentId === task.id).length;
}

export function taskDeleteConfirmationDescription(subTaskCount: number, task?: BelkiTask): string {
  const warnings: string[] = [];
  if (task?.repeat && !task.completed) {
    warnings.push("Deleting this series removes all future occurrences and its completion history.");
  } else if (task?.completedOccurrences?.length) {
    warnings.push("This also removes the task’s completion history.");
  }
  if (subTaskCount === 1) {
    warnings.push("Deleting only this task keeps 1 sub-task as a separate task.");
  } else if (subTaskCount > 1) {
    warnings.push(`Deleting only this task keeps ${subTaskCount} sub-tasks as separate tasks.`);
  }
  warnings.push("You can undo this for a few seconds after deleting.");
  return warnings.join(" ");
}
