import type { App } from "obsidian";
import { Modal, Notice } from "obsidian";
import type { BelkiTask } from "../../types";
import {
  getDirectSubTaskCount,
  taskDeleteConfirmationDescription
} from "./deleteTaskConfirmationText";

interface DeleteTaskConfirmationModalOptions {
  task: BelkiTask;
  tasks: BelkiTask[];
  onDeleteTaskOnly: () => Promise<void>;
  onDeleteWithSubtasks?: () => Promise<void>;
}

export class DeleteTaskConfirmationModal extends Modal {
  constructor(
    app: App,
    private options: DeleteTaskConfirmationModalOptions
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-task-delete-modal");
    const { task, tasks, onDeleteTaskOnly, onDeleteWithSubtasks } = this.options;
    const subTaskCount = getDirectSubTaskCount(task, tasks);
    contentEl.createEl("h2", { text: task.repeat && !task.completed ? "Delete recurring task?" : "Delete task?" });
    contentEl.createEl("p", { cls: "belki-delete-title", text: task.title });
    contentEl.createEl("p", {
      cls: "belki-modal-desc",
      text: taskDeleteConfirmationDescription(subTaskCount, task)
    });
    const error = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    const cancelButton = actions.createEl("button", {
      cls: "belki-button",
      text: "Cancel",
      attr: { type: "button" }
    });
    cancelButton.onclick = () => this.close();

    const addDeleteButton = (text: string, remove: () => Promise<void>) => {
      const button = actions.createEl("button", {
        cls: "belki-button mod-warning",
        text,
        attr: { type: "button" }
      });
      button.onclick = async () => {
        if (button.disabled) return;
        error.empty();
        const buttons = actions.querySelectorAll("button");
        buttons.forEach(action => { action.disabled = true; });
        try {
          await remove();
        } catch {
          const message = "Couldn’t delete this task. Check your vault and try again.";
          if (!contentEl.isConnected) {
            new Notice(message);
            return;
          }
          error.setText(message);
          buttons.forEach(action => { action.disabled = false; });
          cancelButton.focus();
          return;
        }
        this.close();
      };
    };

    if (subTaskCount > 0 && onDeleteWithSubtasks) {
      addDeleteButton("Delete task only", onDeleteTaskOnly);
      addDeleteButton("Delete task and sub-tasks", onDeleteWithSubtasks);
    } else {
      addDeleteButton("Delete task", onDeleteTaskOnly);
    }
    cancelButton.focus();
  }
}
