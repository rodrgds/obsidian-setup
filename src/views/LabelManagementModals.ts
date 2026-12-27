import { App, Modal } from "obsidian";
import { displayLabel, normalizeLabelName } from "../labels";
import { createBelkiButton } from "../ui";

export class RenameLabelModal extends Modal {
  constructor(
    app: App,
    private currentLabel: string,
    private existingLabels: string[],
    private onSubmit: (newLabel: string) => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-label-prompt");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Rename label");

    const input = contentEl.createEl("input", {
      cls: "belki-label-prompt-input",
      attr: {
        type: "text",
        "aria-label": "Label name",
        enterkeyhint: "done",
        value: displayLabel(this.currentLabel)
      }
    });

    const errorEl = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    input.addEventListener("input", () => errorEl.empty());
    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });

    createBelkiButton(actions, { text: "Cancel" })
      .addEventListener("click", () => this.close());

    const submitButton = createBelkiButton(actions, { text: "Rename", variant: "primary" });

    const submit = () => {
      if (submitButton.disabled) return;
      const current = normalizeLabelName(this.currentLabel);
      const next = normalizeLabelName(input.value);
      if (!next) {
        errorEl.setText("Label name cannot be empty.");
        return;
      }
      if (next === current) {
        this.close();
        return;
      }
      if (
        this.existingLabels.some(
          (label) => normalizeLabelName(label) === next && normalizeLabelName(label) !== current
        )
      ) {
        errorEl.setText("A label with that name already exists.");
        return;
      }

      submitButton.disabled = true;
      void this.onSubmit(next).then(() => this.close(), () => {
        submitButton.disabled = false;
        errorEl.setText("Couldn’t rename this label. Try again.");
        input.focus();
      });
    };

    submitButton.addEventListener("click", submit);
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) {
        event.preventDefault();
        submit();
      }
    });
    input.focus();
    input.select();
  }
}

export class DeleteLabelModal extends Modal {
  constructor(
    app: App,
    private label: string,
    private taskCount: number,
    private onConfirm: () => Promise<void>
  ) {
    super(app);
  }

  onOpen(): void {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("belki-label-prompt");
    this.modalEl.addClass("setup-task-dialog");
    this.setTitle("Delete label?");
    contentEl.createEl("p", { cls: "setup-dialog-subject", text: displayLabel(this.label) });

    const desc =
      this.taskCount > 0
        ? `Only the label will be removed from ${this.taskCount} task${this.taskCount === 1 ? "" : "s"}.`
        : "No tasks use this label.";
    contentEl.createEl("p", { text: desc, cls: "belki-modal-desc" });

    const error = contentEl.createDiv({ cls: "belki-modal-error", attr: { role: "alert" } });
    const actions = contentEl.createDiv({ cls: "belki-label-prompt-actions" });
    const cancel = createBelkiButton(actions, { text: "Cancel" });
    cancel.onclick = () => this.close();
    const remove = createBelkiButton(actions, { text: "Delete label", variant: "destructive" });
    remove.onclick = async () => {
      remove.disabled = true;
      try {
        await this.onConfirm();
        this.close();
      } catch {
        error.setText("Couldn’t delete this label. Try again.");
        remove.disabled = false;
        cancel.focus();
      }
    };
    cancel.focus();
  }
}
