import type { App } from "obsidian";
import { Modal } from "obsidian";
import type { BelkiTask } from "../../types";
import { getDirectSubTaskCount, duplicateTaskModalDescription } from "./duplicateTaskText";
import { createBelkiButton } from "../../ui";

interface DuplicateTaskModalOptions {
  task: BelkiTask;
  tasks: BelkiTask[];
  onDuplicateTaskOnly: () => Promise<void>;
  onDuplicateWithSubtasks: () => Promise<void>;
}

export class DuplicateTaskModal extends Modal {
  constructor(
    app: App,
    private options: DuplicateTaskModalOptions
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-task-duplicate-modal");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Duplicate task?");

    contentEl.createEl("p", { cls: "setup-dialog-subject", text: this.options.task.title });
    const subTaskCount = getDirectSubTaskCount(this.options.task, this.options.tasks);
    contentEl.createEl("p", {
      cls: "belki-modal-desc",
      text: duplicateTaskModalDescription(subTaskCount)
    });

    const error = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    const cancelButton = createBelkiButton(actions, { text: "Cancel" });
    const taskOnlyButton = createBelkiButton(actions, { text: "Task only" });
    const includeSubtasksButton = createBelkiButton(actions, { text: "Include sub-tasks", variant: "primary" });
    const buttons = [cancelButton, taskOnlyButton, includeSubtasksButton];

    const submit = async (action: () => Promise<void>) => {
      error.empty();
      buttons.forEach(button => { button.disabled = true; });
      try {
        await action();
        this.close();
      } catch {
        error.setText("Couldn’t duplicate this task. Try again.");
        buttons.forEach(button => { button.disabled = false; });
        cancelButton.focus();
      }
    };
    cancelButton.addEventListener("click", () => this.close());
    taskOnlyButton.addEventListener("click", () => {
      void submit(this.options.onDuplicateTaskOnly);
    });
    includeSubtasksButton.addEventListener("click", () => {
      void submit(this.options.onDuplicateWithSubtasks);
    });

    cancelButton.focus();
  }
}
